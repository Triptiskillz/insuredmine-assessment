import { HttpError } from './httpError.js';

// Checks a request body or query against a Zod schema and returns the cleaned values.
// Problems become a 400 that carries the first message for each field.
export function validate(schema, input) {
  // A missing body or a JSON array has none of the fields, so each one is reported as required.
  const result = schema.safeParse(Array.isArray(input) ? {} : input ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const { path, message } of result.error.issues) fields[path[0]] ??= message;
  throw new HttpError(400, Object.values(fields).join('. '), fields);
}
