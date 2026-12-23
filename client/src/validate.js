// The same rules as the API, so mistakes show up before anything is sent.
// The API still checks everything itself.
export const MAX_MESSAGE_LENGTH = 1000;
const MAX_USERNAME_LENGTH = 100;
const MAX_FILE_MB = 20;

// "en-CA" formats dates as YYYY-MM-DD, which is what date inputs use.
export const today = (timeZone) => new Date().toLocaleDateString('en-CA', { timeZone });
const timeNow = (timeZone) =>
  new Date().toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });

export function validateMessage({ message, day, time }, timeZone) {
  const errors = {};
  if (!message.trim()) errors.message = 'Message is required';
  else if (message.trim().length > MAX_MESSAGE_LENGTH) errors.message = `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer`;
  if (!day) errors.day = 'Day is required';
  else if (day.length !== 10) errors.day = 'Day is not a real date';
  if (!time) errors.time = 'Time is required';
  if (timeZone && !errors.day) {
    if (day < today(timeZone)) errors.day = 'Day must not be in the past';
    else if (time && day === today(timeZone) && time <= timeNow(timeZone)) errors.time = 'Time must be in the future';
  }
  return errors;
}

export function validateUsername(username) {
  if (!username.trim()) return 'Username is required';
  if (username.trim().length > MAX_USERNAME_LENGTH) return `Username must be ${MAX_USERNAME_LENGTH} characters or fewer`;
  return null;
}

export function validateFile(file) {
  if (!file) return 'Choose a file first';
  if (!/\.(csv|xlsx)$/i.test(file.name)) return 'Only .csv and .xlsx files are supported';
  if (file.size === 0) return 'The file is empty';
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `The file must be ${MAX_FILE_MB} MB or smaller`;
  return null;
}
