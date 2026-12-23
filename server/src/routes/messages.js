import { Router } from 'express';
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';
import { parseSchedule } from '../lib/schedule.js';
import { Message, ScheduledMessage } from '../models/index.js';
import { deliverNow } from '../services/scheduler.js';

export const messagesRouter = Router();

messagesRouter.post('/', async (req, res) => {
  const { _id, message, scheduledFor } = await ScheduledMessage.create(parseSchedule(req.body, config.timezone));
  res.status(201).json({ _id, message, scheduledFor, timezone: config.timezone });
});

messagesRouter.get('/', async (req, res) => {
  const [pending, inserted] = await Promise.all([
    ScheduledMessage.find().sort({ scheduledFor: 1 }).limit(50).lean(),
    Message.find().sort({ insertedAt: -1 }).limit(50).lean(),
  ]);
  res.json({ timezone: config.timezone, pending, inserted });
});

messagesRouter.param('id', (req, res, next, id) => {
  next(/^[a-f\d]{24}$/i.test(id) ? undefined : new HttpError(400, 'Message id is not valid'));
});
const notWaiting = () => new HttpError(404, 'This message is no longer waiting');

messagesRouter.post('/:id/insert', async (req, res) => {
  if (!(await deliverNow(req.params.id))) throw notWaiting();
  res.json({ _id: req.params.id });
});

messagesRouter.delete('/:id', async (req, res) => {
  // Due messages are left alone because the scheduler may already be inserting them.
  const cancelled = await ScheduledMessage.findOneAndDelete({ _id: req.params.id, scheduledFor: { $gt: new Date() } });
  if (!cancelled) throw notWaiting();
  res.json({ _id: req.params.id });
});
