import { Message, ScheduledMessage } from '../models/index.js';

const POLL_MS = 1000;
const BATCH = 100;

// Reusing _id means a crash between these two steps cannot insert the message twice.
async function deliver({ _id, message, scheduledFor }) {
  await Message.updateOne(
    { _id },
    { $setOnInsert: { message, scheduledFor, insertedAt: new Date() } },
    { upsert: true },
  );
  await ScheduledMessage.deleteOne({ _id });
}

// Inserts a waiting message straight away. Returns false if it is no longer waiting.
export async function deliverNow(_id) {
  const now = new Date();
  // Making it due first is atomic, so it cannot be cancelled halfway through. If the server
  // stops here, the next poll finishes the job.
  const original = await ScheduledMessage.findOneAndUpdate(
    { _id, scheduledFor: { $gt: now } },
    { $set: { scheduledFor: now } },
    { returnDocument: 'before' },
  ).lean();
  if (!original) return false;
  await deliver(original);
  return true;
}

// Moves due messages into `messages`. Pending ones live in MongoDB, so a restart loses
// nothing, and anything that came due while the server was down goes in on the next poll.
export async function deliverDue(now = new Date()) {
  const due = await ScheduledMessage.find({ scheduledFor: { $lte: now } })
    .sort({ scheduledFor: 1 }).limit(BATCH).lean();
  for (const item of due) await deliver(item);
}

export function startScheduler() {
  let timer;
  let stopped = false;
  const tick = async () => {
    try {
      await deliverDue();
    } catch (error) {
      console.error('[scheduler]', error.message);
    }
    if (!stopped) timer = setTimeout(tick, POLL_MS);
  };
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
