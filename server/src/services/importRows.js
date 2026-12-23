import mongoose from 'mongoose';
import { Account, Agent, Carrier, Category, Policy, User } from '../models/index.js';
import { classifyRows } from '../lib/classifyRows.js';

const MAX_REPORTED_ROWS = 2000;
const BATCH = 500;
const userKey = (u) => JSON.stringify([u.firstName, u.email, u.dob?.getTime() ?? null]);
const accountKey = (name, userId) => JSON.stringify([name, String(userId)]);

// Inserts records that do not exist yet and leaves existing ones exactly as they are.
async function upsert(Model, operations) {
  const ops = operations.map(({ filter, values }) => ({
    updateOne: { filter, update: { $setOnInsert: { ...filter, ...values } }, upsert: true },
  }));
  const write = () => Model.bulkWrite(ops, { ordered: false });
  try {
    return (await write()).upsertedCount;
  } catch (error) {
    // Two uploads at once can both try to insert the same record. The second try finds it.
    if (error.code !== 11000) throw error;
    return (error.result?.upsertedCount ?? 0) + (await write()).upsertedCount;
  }
}

// Saves a collection that has one unique name field and returns a name -> _id lookup.
async function saveNames(Model, field, names) {
  const unique = [...new Set(names)];
  const created = await upsert(Model, unique.map((name) => ({ filter: { [field]: name } })));
  const docs = await Model.find({ [field]: { $in: unique } }).lean();
  return { created, ids: new Map(docs.map((doc) => [doc[field], doc._id])) };
}

// Adds new policies only. Anything already saved keeps its old data, and every row that
// was not added is reported with the reason.
export async function importRows(rows, onProgress = () => {}) {
  const { valid, invalid, duplicates } = classifyRows(rows);
  const alreadySaved = ({ line, policy }) => duplicates.push({
    line, policyNumber: policy.policyNumber, reasons: ['This policy number is already saved'],
  });

  const saved = new Set(await Policy.find({ policyNumber: { $in: valid.map((r) => r.policy.policyNumber) } })
    .distinct('policyNumber'));
  const fresh = valid.filter((row) => !saved.has(row.policy.policyNumber));
  valid.filter((row) => saved.has(row.policy.policyNumber)).forEach(alreadySaved);

  const created = { agents: 0, users: 0, accounts: 0, categories: 0, carriers: 0, policies: 0 };
  const checked = rows.length - fresh.length; // rows that need no saving are already done
  onProgress({ done: checked, total: rows.length });
  for (let start = 0; start < fresh.length; start += BATCH) {
    const batch = fresh.slice(start, start + BATCH);
    const result = await saveNew(batch);
    for (const [name, count] of Object.entries(result.created)) created[name] += count;
    result.lostRace.forEach(alreadySaved);
    onProgress({ done: checked + start + batch.length, total: rows.length });
  }

  duplicates.sort((a, b) => a.line - b.line);
  return {
    rowsProcessed: rows.length,
    rowsAdded: created.policies,
    rowsDuplicate: duplicates.length,
    rowsInvalid: invalid.length,
    created,
    invalidRows: invalid.slice(0, MAX_REPORTED_ROWS),
    duplicateRows: duplicates.slice(0, MAX_REPORTED_ROWS),
  };
}

async function saveNew(valid) {
  const users = new Map(valid.map(({ user }) => [userKey(user), user]));
  const [agents, categories, carriers, usersCreated] = await Promise.all([
    saveNames(Agent, 'name', valid.map((r) => r.agent)),
    saveNames(Category, 'categoryName', valid.map((r) => r.category)),
    saveNames(Carrier, 'companyName', valid.map((r) => r.carrier)),
    upsert(User, [...users.values()].map((user) => ({
      filter: { firstName: user.firstName, email: user.email, dob: user.dob },
      values: user,
    }))),
  ]);

  const userDocs = await User.find({ firstName: { $in: [...users.values()].map((u) => u.firstName) } })
    .select('firstName email dob').lean();
  const userIds = new Map(userDocs.map((doc) => [userKey(doc), doc._id]));

  const accounts = new Map(valid.map(({ account, user }) => {
    const userId = userIds.get(userKey(user));
    return [accountKey(account, userId), { name: account, userId }];
  }));
  const accountsCreated = await upsert(Account, [...accounts.values()].map((filter) => ({ filter })));
  const accountDocs = await Account.find({ userId: { $in: [...userIds.values()] } }).lean();
  const accountIds = new Map(accountDocs.map((doc) => [accountKey(doc.name, doc.userId), doc._id]));

  const policies = valid.map((row) => {
    const userId = userIds.get(userKey(row.user));
    return {
      _id: new mongoose.Types.ObjectId(),
      ...row.policy,
      userId,
      categoryId: categories.ids.get(row.category),
      companyId: carriers.ids.get(row.carrier),
      agentId: agents.ids.get(row.agent),
      accountId: accountIds.get(accountKey(row.account, userId)),
    };
  });
  await upsert(Policy, policies.map(({ policyNumber, ...values }) => ({ filter: { policyNumber }, values })));

  // If another upload saved the same policy number a moment earlier, its _id is there instead of ours.
  const ours = new Set((await Policy.find({ _id: { $in: policies.map((p) => p._id) } }).distinct('_id')).map(String));
  const lostRace = valid.filter((row, i) => !ours.has(String(policies[i]._id)));

  return {
    lostRace,
    created: {
      agents: agents.created,
      users: usersCreated,
      accounts: accountsCreated,
      categories: categories.created,
      carriers: carriers.created,
      policies: ours.size,
    },
  };
}
