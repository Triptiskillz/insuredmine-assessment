import { z } from 'zod';
import { validate } from './validate.js';

const MAX_LIMIT = 100;
const MAX_PAGE = 1_000_000;
export const MAX_USERNAME_LENGTH = 100;

// Query values arrive as text, so check the digits before converting to a number.
const wholeNumber = (name, max, fallback) => {
  const problem = `${name} must be a whole number from 1 to ${max}`;
  return z.string(problem)
    .regex(/^[1-9]\d{0,8}$/, problem)
    .refine((value) => Number(value) <= max, problem)
    .transform(Number)
    .default(fallback);
};

const pagingSchema = z.object({
  page: wholeNumber('page', MAX_PAGE, 1),
  limit: wholeNumber('limit', MAX_LIMIT, 20),
});

const searchSchema = pagingSchema.extend({
  username: z.string({ error: ({ input }) => (input === undefined ? 'Username is required' : 'Username must be given once') })
    .trim()
    .min(1, 'Username is required')
    .max(MAX_USERNAME_LENGTH, `Username must be ${MAX_USERNAME_LENGTH} characters or fewer`)
    .refine((value) => !/\p{Cc}/u.test(value), 'Username contains characters that are not allowed'),
});

const toPaging = ({ page, limit }) => ({ page, limit, skip: (page - 1) * limit });

export const parsePaging = (query) => toPaging(validate(pagingSchema, query));

export function parseSearch(query) {
  const { username, ...paging } = validate(searchSchema, query);
  return { username, paging: toPaging(paging) };
}
