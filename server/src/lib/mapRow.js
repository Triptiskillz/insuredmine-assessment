const parseDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejects dates such as 2024-02-31, which JavaScript would roll into March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
};

const MAX_LENGTH = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZIP = /^\d{5}(-\d{4})?$/;
const TEXT_COLUMNS = [
  'agent', 'firstname', 'account_name', 'category_name', 'company_name', 'policy_number',
  'email', 'address', 'phone', 'state', 'gender', 'userType',
];

// Validates one sheet row and splits it into the parts stored in each collection.
export function mapRow(row) {
  const errors = [];
  for (const column of ['agent', 'firstname', 'account_name', 'category_name', 'company_name', 'policy_number']) {
    if (!row[column]) errors.push(`${column} is empty`);
  }
  for (const column of TEXT_COLUMNS) {
    if (row[column].length > MAX_LENGTH) errors.push(`${column} is longer than ${MAX_LENGTH} characters`);
  }
  // Blank contact details are allowed, but a value that is present has to make sense.
  const zip = row.zip.replace(/-_+$/, ''); // "27028-____" is a ZIP with an unfilled +4
  if (row.email && !EMAIL.test(row.email)) errors.push('email is not a valid email address');
  if (row.phone && row.phone.replace(/\D/g, '').length < 10) errors.push('phone must have at least 10 digits');
  if (row.state && !/^[a-z]{2}$/i.test(row.state)) errors.push('state must be a 2-letter code');
  if (zip && !ZIP.test(zip)) errors.push('zip must be 5 digits or ZIP+4');
  const startDate = parseDate(row.policy_start_date);
  const endDate = parseDate(row.policy_end_date);
  const dob = row.dob ? parseDate(row.dob) : null;
  if (!startDate) errors.push('policy_start_date is not a valid YYYY-MM-DD date');
  if (!endDate) errors.push('policy_end_date is not a valid YYYY-MM-DD date');
  if (row.dob && !dob) errors.push('dob is not a valid YYYY-MM-DD date');
  if (dob && dob > new Date()) errors.push('dob is in the future');
  if (startDate && endDate && endDate < startDate) errors.push('policy_end_date is before policy_start_date');
  if (errors.length) return { errors };

  return {
    errors,
    agent: row.agent,
    category: row.category_name,
    carrier: row.company_name,
    account: row.account_name,
    user: {
      firstName: row.firstname,
      email: row.email.toLowerCase() || null,
      dob,
      address: row.address,
      phone: row.phone,
      state: row.state.toUpperCase(),
      zip,
      gender: row.gender,
      userType: row.userType,
    },
    policy: { policyNumber: row.policy_number, startDate, endDate },
  };
}
