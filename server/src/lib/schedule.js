import { DateTime } from 'luxon';
import { z } from 'zod';
import { validate } from './validate.js';

const FORMAT = 'yyyy-MM-dd HH:mm';
export const MAX_MESSAGE_LENGTH = 1000;

const requiredText = (name, wrongType) => z
  .string({ error: ({ input }) => (input === undefined || input === null ? `${name} is required` : wrongType) })
  .regex(/\S/, `${name} is required`);

const DAY_FORMAT = 'Day must be in YYYY-MM-DD format';
const TIME_FORMAT = 'Time must be in 24-hour HH:mm format';

const messageSchema = z.object({
  message: requiredText('Message', 'Message must be text')
    .trim()
    .max(MAX_MESSAGE_LENGTH, `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`),
});

const dayTimeSchema = z.object({
  day: requiredText('Day', DAY_FORMAT)
    .regex(/^\d{4}-\d{2}-\d{2}$/, DAY_FORMAT)
    .refine((day) => DateTime.fromISO(day).isValid, 'Day is not a real date'),
  time: requiredText('Time', TIME_FORMAT).regex(/^([01]\d|2[0-3]):[0-5]\d$/, TIME_FORMAT),
});

// Runs only when day and time are each valid, and turns them into the exact moment to insert.
const toMoment = (timezone, now) => ({ day, time }, ctx) => {
  const fail = (field, message) => {
    ctx.addIssue({ code: 'custom', path: [field], message });
    return z.NEVER;
  };
  const at = DateTime.fromFormat(`${day} ${time}`, FORMAT, { zone: timezone });
  // The round trip catches times skipped by a daylight-saving change.
  if (!at.isValid || at.toFormat(FORMAT) !== `${day} ${time}`) return fail('time', 'Time does not exist on that day');
  if (day < DateTime.fromJSDate(now, { zone: timezone }).toISODate()) return fail('day', 'Day must not be in the past');
  if (at.toJSDate() <= now) return fail('time', 'Time must be in the future');
  return { scheduledFor: at.toJSDate() };
};

// Turns { message, day, time } into a trimmed message and the exact moment to insert it.
// The two halves are joined with `and` so a bad message does not hide a bad day or time.
export function parseSchedule(body, timezone, now = new Date()) {
  return validate(messageSchema.and(dayTimeSchema.transform(toMoment(timezone, now))), body);
}
