import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import writeXlsxFile from 'write-excel-file/node';
import { classifyRows } from '../src/lib/classifyRows.js';
import { createCpuGuard } from '../src/lib/cpuGuard.js';
import { createCpuMeter } from '../src/lib/cpuMeter.js';
import { mapRow } from '../src/lib/mapRow.js';
import { parsePaging, parseSearch } from '../src/lib/query.js';
import { openapi } from '../src/openapi.js';
import { parseFile, REQUIRED_COLUMNS } from '../src/lib/parseFile.js';
import { parseSchedule } from '../src/lib/schedule.js';

const row = {
  agent: 'Agent A', userType: 'Active Client', policy_number: 'P1', company_name: 'Carrier', category_name: 'Auto',
  policy_start_date: '2024-01-01', policy_end_date: '2025-01-01', account_name: 'Account', email: 'A@B.com',
  gender: '', firstname: 'Test Person', phone: '(677) 356-5590 Ext.1234', address: '', state: '', zip: '27028-____', dob: '1990-02-03',
};

test('mapRow accepts blank optional fields and tidies values', () => {
  const mapped = mapRow(row);
  assert.deepEqual(mapped.errors, []);
  assert.equal(mapped.user.zip, '27028');
  assert.equal(mapped.user.email, 'a@b.com');
  assert.equal(mapped.user.dob.toISOString(), '1990-02-03T00:00:00.000Z');
});

test('mapRow reports missing and impossible values', () => {
  assert.equal(mapRow({ ...row, policy_number: '' }).errors.length, 1);
  assert.equal(mapRow({ ...row, policy_start_date: '2024-02-31' }).errors.length, 1);
  assert.equal(mapRow({ ...row, policy_end_date: '2023-01-01' }).errors.length, 1);
});

test('CSV and XLSX give the same rows, including real Excel dates', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'parse-'));
  try {
    const cells = REQUIRED_COLUMNS.map((c) => row[c]);
    await writeFile(join(dir, 'a.csv'), `\uFEFF${REQUIRED_COLUMNS.join(',')}\r\n${cells.join(',')}\r\n`);
    const excelCells = REQUIRED_COLUMNS.map((c) => (c === 'dob'
      ? { value: new Date('1990-02-03T00:00:00Z'), type: Date, format: 'yyyy-mm-dd' }
      : { value: row[c] || null }));
    await writeXlsxFile([REQUIRED_COLUMNS.map((value) => ({ value })), excelCells]).toFile(join(dir, 'a.xlsx'));
    const csv = await parseFile(join(dir, 'a.csv'), '.csv');
    assert.deepEqual(csv, [{ line: 2, values: row }]);
    assert.deepEqual(await parseFile(join(dir, 'a.xlsx'), '.xlsx'), csv);
    await writeFile(join(dir, 'bad.csv'), 'a,b\n1,2\n');
    await assert.rejects(parseFile(join(dir, 'bad.csv'), '.csv'), { status: 400, message: /Missing columns/ });
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('parseSchedule uses the configured timezone', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const result = parseSchedule({ message: ' hi ', day: '2026-01-01', time: '10:30' }, 'Asia/Kolkata', now);
  assert.equal(result.message, 'hi');
  assert.equal(result.scheduledFor.toISOString(), '2026-01-01T05:00:00.000Z');
});

test('parseSchedule rejects bad input', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const good = { message: 'hi', day: '2026-03-08', time: '02:30' };
  for (const bad of [{ message: ' ' }, { day: '2026-02-30' }, { day: 'Monday' }, { time: '24:00' }, { time: '9:00' }, { day: '2025-01-01' }]) {
    assert.throws(() => parseSchedule({ ...good, ...bad }, 'Asia/Kolkata', now), { status: 400 });
  }
  assert.throws(() => parseSchedule(good, 'America/New_York', now), { status: 400 }); // skipped by DST
  assert.throws(() => parseSchedule(undefined, 'Asia/Kolkata', now), { status: 400 });
});

test('CPU guard needs consecutive readings at or above the threshold', () => {
  const guard = createCpuGuard(70, 3);
  assert.deepEqual([70, 90, 10, 70, 71, 72].map(guard), [false, false, false, false, false, true]);
});

test('mapRow validates contact details', () => {
  const problems = { email: 'nope', phone: '12345', state: 'Texas', zip: '12', dob: '2999-01-01', address: 'x'.repeat(201) };
  for (const [column, value] of Object.entries(problems)) {
    const { errors } = mapRow({ ...row, [column]: value });
    assert.equal(errors.length, 1, column);
    assert.ok(errors[0].startsWith(column));
  }
});

test('parseSchedule reports every invalid field at once', () => {
  const now = new Date('2026-01-01T12:00:00Z'); // 17:30 in Kolkata
  const fieldsOf = (body) => {
    try { parseSchedule(body, 'Asia/Kolkata', now); } catch (error) { return Object.keys(error.fields); }
    return [];
  };
  assert.deepEqual(fieldsOf({}), ['message', 'day', 'time']);
  assert.deepEqual(fieldsOf([]), ['message', 'day', 'time']);
  assert.deepEqual(fieldsOf({ message: 5, day: '2025-12-31', time: '10:00' }), ['message', 'day']);
  assert.deepEqual(fieldsOf({ message: 'x', day: '2026-01-01', time: '17:30' }), ['time']);
  assert.deepEqual(fieldsOf({ message: 'x'.repeat(1001), day: '2026-01-01', time: '17:31' }), ['message']);
  assert.deepEqual(fieldsOf({ message: 'x'.repeat(1000), day: '2026-01-01', time: '17:31' }), []);
});

test('query parsing accepts good values and rejects bad ones', () => {
  assert.deepEqual(parsePaging({ page: '3', limit: '100' }), { page: 3, limit: 100, skip: 200 });
  assert.equal(parseSearch({ username: ' Asha ' }).username, 'Asha');
  for (const bad of [{ page: '0' }, { page: '1.5' }, { limit: '101' }, { page: ['1', '2'] }]) {
    assert.throws(() => parsePaging(bad), { status: 400 });
  }
  for (const username of [undefined, '  ', ['a', 'b'], 'x'.repeat(101), 'a\0b']) {
    assert.throws(() => parseSearch({ username }), (error) => error.status === 400 && Boolean(error.fields.username));
  }
});

test('classifyRows keeps the first valid row and explains the others', () => {
  const rows = [{ ...row, email: 'nope' }, row, { ...row, firstname: 'Other' }, { ...row, policy_number: '' }]
    .map((values, i) => ({ line: i + 2, values }));
  const { valid, invalid, duplicates } = classifyRows(rows);
  assert.deepEqual(valid.map((r) => r.line), [3]);
  assert.deepEqual(invalid.map((r) => r.line), [2, 5]);
  assert.deepEqual(duplicates, [{ line: 4, policyNumber: 'P1', reasons: ['Same policy number as row 3 in this file'] }]);
});

test('CPU meter measures use since the previous reading', async () => {
  const cpuMs = [1000, 1500, 1500, 2500];
  const times = [0, 500, 1000, 1500];
  const measure = await createCpuMeter(1, async () => ({ ctime: cpuMs.shift() }), () => times.shift());
  assert.deepEqual([await measure(), await measure(), await measure()], [100, 0, 200]);
});

test('Swagger docs are complete', () => {
  const tags = new Set(openapi.tags.map((tag) => tag.name));
  const refs = [...JSON.stringify(openapi).matchAll(/#\/components\/schemas\/(\w+)/g)].map((match) => match[1]);
  for (const name of refs) assert.ok(openapi.components.schemas[name], name);
  for (const [path, operations] of Object.entries(openapi.paths)) {
    for (const operation of Object.values(operations)) {
      assert.ok(operation.summary && tags.has(operation.tags[0]), path);
      const inPath = (operation.parameters ?? []).filter((p) => p.in === 'path').map((p) => `{${p.name}}`);
      assert.deepEqual(path.match(/\{\w+\}/g) ?? [], inPath, path);
    }
  }
});
