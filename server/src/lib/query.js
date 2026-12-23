import { throwIfInvalid } from './httpError.js';

const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;
export const MAX_USERNAME_LENGTH = 100;

const isPositiveInt = (value) => typeof value === 'string' && /^[1-9]\d{0,8}$/.test(value);

function checkPaging({ page = '1', limit = '20' }, fields) {
  if (!isPositiveInt(page) || Number(page) > MAX_PAGE) fields.page = `page must be a whole number from 1 to ${MAX_PAGE}`;
  if (!isPositiveInt(limit) || Number(limit) > MAX_LIMIT) fields.limit = `limit must be a whole number from 1 to ${MAX_LIMIT}`;
  return { page: Number(page), limit: Number(limit), skip: (Number(page) - 1) * Number(limit) };
}

export function parsePaging(query) {
  const fields = {};
  const paging = checkPaging(query, fields);
  throwIfInvalid(fields);
  return paging;
}

export function parseSearch(query) {
  const fields = {};
  const paging = checkPaging(query, fields);
  const { username } = query;
  if (username === undefined || (typeof username === 'string' && !username.trim())) fields.username = 'Username is required';
  else if (typeof username !== 'string') fields.username = 'Username must be given once';
  else if (username.trim().length > MAX_USERNAME_LENGTH) {
    fields.username = `Username must be ${MAX_USERNAME_LENGTH} characters or fewer`;
  } else if (/\p{Cc}/u.test(username.trim())) fields.username = 'Username contains characters that are not allowed';
  throwIfInvalid(fields);
  return { username: username.trim(), paging };
}
