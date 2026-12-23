// Runs the real API against MongoDB, in a throwaway database that is dropped at the end.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const server = process.env.TEST_MONGO_SERVER || 'mongodb://localhost:27018';
process.env.MONGO_URI = `${server}/insuredmine_test_${process.pid}`;
const { default: mongoose } = await import('mongoose');
const { app } = await import('../src/app.js');
const { allModels, Message, Policy, ScheduledMessage, User } = await import('../src/models/index.js');
const { deliverDue } = await import('../src/services/scheduler.js');

let http;
let base;
const call = async (path, options) => {
  const response = await fetch(base + path, options);
  return { status: response.status, body: await response.json() };
};
const post = (path, body) => call(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const upload = (text, name = 'data.csv') => {
  const form = new FormData();
  form.append('file', new Blob([text]), name);
  return call('/upload', { method: 'POST', body: form });
};
const demo = await readFile(new URL('../../sample/demo-policies.csv', import.meta.url), 'utf8');

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await Promise.all(allModels.map((Model) => Model.init()));
  await new Promise((resolve) => { http = app.listen(0, resolve); });
  base = `http://localhost:${http.address().port}/api`;
});

after(async () => {
  http?.close();
  http?.closeAllConnections();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('upload adds new rows, explains the others, and keeps old data', async () => {
  const first = await upload(demo);
  assert.equal(first.status, 200);
  assert.deepEqual([first.body.rowsAdded, first.body.rowsDuplicate, first.body.rowsInvalid], [7, 1, 3]);
  assert.deepEqual(first.body.created, { agents: 2, users: 4, accounts: 4, categories: 6, carriers: 3, policies: 7 });
  assert.deepEqual(first.body.invalidRows.map((row) => row.line), [10, 11, 12]);

  const again = await upload(demo.replaceAll('1 Sample St', 'CHANGED'));
  assert.deepEqual([again.body.rowsAdded, again.body.rowsDuplicate], [0, 8]);
  assert.equal((await User.findOne({ firstName: 'Asha Demo' })).address, '1 Sample St');
});

test('upload reports progress while it runs', async () => {
  const [header, row] = demo.split('\r\n');
  const rows = Array.from({ length: 6000 }, (_, i) => row.replace('DEMO-001', `BULK-${i}`));
  const form = new FormData();
  form.append('file', new Blob([[header, ...rows].join('\r\n')]), 'bulk.csv');
  const seen = [];
  let running = true;
  const upload = call('/upload?uploadId=test-upload-1', { method: 'POST', body: form }).finally(() => { running = false; });
  while (running) {
    const { progress } = (await call('/upload/progress/test-upload-1')).body;
    if (progress) seen.push(progress.done);
    await sleep(5);
  }
  assert.equal((await upload).body.rowsAdded, 6000);
  assert.ok(new Set(seen).size > 2, `saw ${seen}`);
  assert.deepEqual(seen, seen.toSorted((a, b) => a - b));
  assert.equal((await call('/upload/progress/test-upload-1')).body.progress, null);
  assert.equal((await call('/upload/progress/x')).status, 400);
  await Policy.deleteMany({ policyNumber: /^BULK-/ });
});

test('upload rejects unusable files', async () => {
  assert.equal((await upload('x', 'data.txt')).status, 400);
  assert.equal((await upload('')).status, 400);
  assert.match((await upload('a,b\n1,2')).body.error, /Missing columns/);
  assert.match((await upload('x', 'data.xlsx')).body.error, /could not be read/);
});

test('search finds policies by partial username in any case', async () => {
  const { body } = await call('/policies/search?username=ASHA');
  assert.equal(body.total, 3);
  assert.equal(body.data[0].user.firstName, 'Asha Demo');
  assert.ok(body.data[0].category.categoryName && body.data[0].company.companyName);
  assert.equal((await call('/policies/search?username=.*')).body.total, 0);
  assert.equal((await call('/policies/search')).status, 400);
});

test('aggregate groups policies by user', async () => {
  const { body } = await call('/policies/aggregate');
  assert.deepEqual(body.data.map((u) => [u.firstName, u.policyCount, u.policies.length]), [
    ['Asha Demo', 3, 3], ['Ben Test', 2, 2], ['Cara Example', 1, 1], ['Dev Placeholder', 1, 1],
  ]);
});

test('stats add up', async () => {
  const { body } = await call('/stats');
  assert.equal(body.totals.policies, 7);
  for (const group of [body.byCategory, body.byAgent, body.byMonth]) {
    assert.equal(group.reduce((sum, item) => sum + item.count, 0), 7);
  }
});

test('a message is inserted at its time and not before', async () => {
  const { status, body } = await post('/messages', { message: 'later', day: '2090-01-15', time: '10:30' });
  assert.equal(status, 201);
  await deliverDue(new Date('2090-01-15T04:59:59Z'));
  assert.equal(await Message.countDocuments(), 0);
  await deliverDue(new Date('2090-01-15T05:00:00Z')); // 10:30 in Kolkata
  assert.equal((await Message.findById(body._id)).message, 'later');
  assert.equal(await ScheduledMessage.countDocuments(), 0);
});

test('waiting messages can be inserted now or cancelled, once', async () => {
  const add = async () => (await post('/messages', { message: 'x', day: '2090-01-15', time: '10:30' })).body._id;
  const [a, b] = [await add(), await add()];
  assert.equal((await post(`/messages/${a}/insert`)).status, 200);
  assert.equal((await post(`/messages/${a}/insert`)).status, 404);
  assert.equal((await call(`/messages/${b}`, { method: 'DELETE' })).status, 200);
  assert.equal(await Message.findById(b), null);
  assert.ok(await Message.findById(a));
});

test('high CPU makes the supervisor replace the server', { timeout: 60_000 }, async () => {
  const port = 4900;
  const supervisor = spawn(process.execPath, [fileURLToPath(new URL('../src/supervisor.js', import.meta.url))], {
    env: { ...process.env, PORT: port, CPU_CHECK_MS: 500, ENABLE_CPU_TEST: 'true' }, stdio: 'ignore',
  });
  const cpu = () => fetch(`http://localhost:${port}/api/system/cpu`, { signal: AbortSignal.timeout(1000) })
    .then((r) => r.json(), () => null);
  const until = async (ready) => {
    const deadline = Date.now() + 25_000;
    while (Date.now() < deadline) {
      const reading = await cpu();
      if (reading && ready(reading)) return reading;
      await sleep(250);
    }
    throw new Error('The server did not reach the expected state in time');
  };
  try {
    const { pid } = await until((r) => r.cpu !== null);
    await fetch(`http://localhost:${port}/api/system/cpu-test`, { method: 'POST' });
    const later = await until((r) => r.restarts === 1);
    assert.notEqual(later.pid, pid);
    assert.ok(later.lastRestart.cpu >= 70);
  } finally {
    const exited = new Promise((resolve) => { supervisor.once('exit', resolve); });
    supervisor.kill('SIGTERM');
    await exited;
  }
});
