import { mapRow } from './mapRow.js';

// Splits sheet rows into ones that can be saved, ones with missing or wrong data, and
// ones that repeat a policy number from an earlier row. The first valid row is kept.
export function classifyRows(rows) {
  const valid = [];
  const invalid = [];
  const duplicates = [];
  const firstLine = new Map();
  for (const { line, values } of rows) {
    const policyNumber = values.policy_number;
    const mapped = mapRow(values);
    if (mapped.errors.length) {
      invalid.push({ line, policyNumber, reasons: mapped.errors });
    } else if (firstLine.has(policyNumber)) {
      duplicates.push({ line, policyNumber, reasons: [`Same policy number as row ${firstLine.get(policyNumber)} in this file`] });
    } else {
      firstLine.set(policyNumber, line);
      valid.push({ line, ...mapped });
    }
  }
  return { valid, invalid, duplicates };
}
