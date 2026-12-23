import { DateTime } from 'luxon';
import { throwIfInvalid } from './httpError.js';

const FORMAT = 'yyyy-MM-dd HH:mm';
export const MAX_MESSAGE_LENGTH = 1000;

const isBlank = (value) => value === undefined || value === null || (typeof value === 'string' && !value.trim());

function checkMessage(message) {
  if (isBlank(message)) return 'Message is required';
  if (typeof message !== 'string') return 'Message must be text';
  if (message.trim().length > MAX_MESSAGE_LENGTH) return `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`;
  return null;
}

function checkDay(day) {
  if (isBlank(day)) return 'Day is required';
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Day must be in YYYY-MM-DD format';
  return DateTime.fromISO(day).isValid ? null : 'Day is not a real date';
}

function checkTime(time) {
  if (isBlank(time)) return 'Time is required';
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'Time must be in 24-hour HH:mm format';
  return null;
}

// Turns { message, day, time } into a trimmed message and the exact moment to insert it.
export function parseSchedule(body, timezone, now = new Date()) {
  const { message, day, time } = body ?? {};
  const fields = {};
  const check = (name, problem) => { if (problem) fields[name] = problem; };
  check('message', checkMessage(message));
  check('day', checkDay(day));
  check('time', checkTime(time));

  let at;
  if (!fields.day && !fields.time) {
    at = DateTime.fromFormat(`${day} ${time}`, FORMAT, { zone: timezone });
    // The round trip catches times skipped by a daylight-saving change.
    if (!at.isValid || at.toFormat(FORMAT) !== `${day} ${time}`) fields.time = 'Time does not exist on that day';
    else if (day < DateTime.fromJSDate(now, { zone: timezone }).toISODate()) fields.day = 'Day must not be in the past';
    else if (at.toJSDate() <= now) fields.time = 'Time must be in the future';
  }
  throwIfInvalid(fields);
  return { message: message.trim(), scheduledFor: at.toJSDate() };
}
