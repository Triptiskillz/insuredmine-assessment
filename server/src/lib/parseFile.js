import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { HttpError } from './httpError.js';

export const REQUIRED_COLUMNS = [
  'agent', 'userType', 'policy_number', 'company_name', 'category_name', 'policy_start_date',
  'policy_end_date', 'account_name', 'email', 'gender', 'firstname', 'phone', 'address', 'state', 'zip', 'dob',
];

const cellToString = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
};

// Reads a CSV or XLSX file into [{ line, values }], with every value as a trimmed string.
export async function parseFile(path, extension) {
  let table;
  try {
    table = extension === '.csv'
      ? parse(await readFile(path), { bom: true, relax_column_count: true })
      : await readSheet(path);
  } catch (error) {
    throw new HttpError(400, `The file could not be read: ${error.message}`);
  }

  if (!table.length) throw new HttpError(400, 'The file is empty');
  const header = (table[0] ?? []).map(cellToString);
  const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) throw new HttpError(400, `Missing columns: ${missing.join(', ')}`);

  const rows = table.slice(1)
    .map((cells, i) => ({
      line: i + 2,
      values: Object.fromEntries(header.map((column, c) => [column, cellToString(cells[c])])),
    }))
    .filter(({ values }) => Object.values(values).some(Boolean));
  if (!rows.length) throw new HttpError(400, 'The file has no data rows');
  return rows;
}
