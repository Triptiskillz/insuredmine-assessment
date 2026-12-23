const json = (schema) => ({ content: { 'application/json': { schema } } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const error = (description, message, fields) => ({
  description,
  content: { 'application/json': { schema: ref('Error'), example: { error: message, ...(fields && { fields }) } } },
});
const fieldError = (description, field, message) => error(description, message, { [field]: message });
const messageId = [{ name: 'id', in: 'path', required: true, description: 'The _id of a waiting message', schema: { type: 'string' } }];
const invalidId = error('Invalid id', 'Message id is not valid');
const notWaiting = error('Not found, already inserted or cancelled', 'This message is no longer waiting');
const paging = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
];
const string = { type: 'string' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const object = (properties) => ({ type: 'object', properties });
const array = (items) => ({ type: 'array', items });
const page = (item) => object({ page: { type: 'integer', example: 1 }, limit: { type: 'integer', example: 20 }, total: { type: 'integer', example: 1 }, data: array(item) });
const text = (example) => ({ type: 'string', example });
const number = (example) => ({ type: 'integer', example });
const id = text('6b2c08d25e49a8f7771f4061');
const date = (example) => ({ type: 'string', format: 'date-time', example });
const policy = {
  _id: id, policyNumber: text('DEMO-001'),
  startDate: date('2025-01-10T00:00:00.000Z'), endDate: date('2026-01-10T00:00:00.000Z'),
};

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'InsuredMine Assessment API',
    version: '1.1.0',
    description: [
      'Imports policy data into MongoDB, searches it, and inserts messages at a scheduled time.',
      '',
      '**Try it in this order**',
      '',
      '1. `POST /upload` with `sample/demo-policies.csv` from the repository.',
      '2. `GET /policies/search` with the username `Asha`.',
      '3. `GET /policies/aggregate` to see the policies of each user.',
      '4. `POST /messages` with a time a minute or two from now, then `GET /messages` to see it inserted.',
      '',
      'An invalid request gets a 400 response. `error` says what is wrong and, for form and query inputs, `fields` names each one.',
    ].join('\n'),
  },
  tags: [
    { name: 'Task 1: Upload', description: 'Import a CSV or XLSX file in a worker thread' },
    { name: 'Task 1: Policies', description: 'Search policies and group them by user' },
    { name: 'Task 2: CPU', description: 'Server CPU use and automatic restarts' },
    { name: 'Task 2: Messages', description: 'Insert a message at a chosen day and time' },
    { name: 'Extras', description: 'Dashboard numbers and health check' },
  ],
  servers: [{ url: '/api' }],
  paths: {
    '/upload': {
      post: {
        tags: ['Task 1: Upload'],
        summary: 'Import a CSV or XLSX file using a worker thread',
        description: [
          'Adds new policies only. Every row that was not added is listed with its row number and the reason.',
          '',
          '- **Duplicates** are found by policy number, in the file or already saved. Saved data is never changed.',
          '- **Required in each row:** agent, firstname, account_name, category_name, company_name, policy_number, policy_start_date and policy_end_date.',
          '- **Checked if present:** email, phone, state, zip and dob.',
          '- **File:** `.csv` or `.xlsx`, up to 20 MB.',
        ].join('\n'),
        parameters: [{
          name: 'uploadId', in: 'query', description: 'Any unique id of 8 to 64 letters, digits, _ or -. Use it to follow progress', schema: string,
        }],
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { ...object({ file: { type: 'string', format: 'binary' } }), required: ['file'] } } },
        },
        responses: {
          200: { description: 'Import summary', ...json(ref('ImportSummary')) },
          400: error('Missing, unsupported or unreadable file, or missing columns', 'Only .csv and .xlsx files are supported'),
          413: error('File is too large', 'The file must be 20 MB or smaller'),
        },
      },
    },
    '/upload/progress/{id}': {
      get: {
        tags: ['Task 1: Upload'],
        summary: 'Progress of a running upload',
        description: 'Use the `uploadId` that was sent with the upload. `progress` is null when that upload is not saving rows.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: string }],
        responses: {
          200: {
            description: 'Progress',
            ...json(object({ progress: { ...object({ done: number(3000), total: number(6000) }), nullable: true } })),
          },
          400: error('Invalid id', 'Upload id is not valid'),
        },
      },
    },
    '/policies/search': {
      get: {
        tags: ['Task 1: Policies'],
        summary: 'Find policies by username',
        parameters: [
          { name: 'username', in: 'query', required: true, description: 'Full or partial name, any case', schema: { ...string, maxLength: 100 }, example: 'Asha Demo' },
          ...paging,
        ],
        responses: { 200: { description: 'Matching policies', ...json(page(ref('Policy'))) }, 400: fieldError('Invalid query', 'username', 'Username is required') },
      },
    },
    '/policies/aggregate': {
      get: {
        tags: ['Task 1: Policies'],
        summary: 'Policies grouped by user',
        description: 'Users with the most policies come first.',
        parameters: paging,
        responses: { 200: { description: 'Users with their policies', ...json(page(ref('UserPolicies'))) }, 400: fieldError('Invalid query', 'limit', 'limit must be a whole number from 1 to 100') },
      },
    },
    '/stats': {
      get: {
        tags: ['Extras'],
        summary: 'Totals and policy counts by category, agent and start month',
        responses: { 200: { description: 'Statistics', ...json(ref('Stats')) } },
      },
    },
    '/messages': {
      post: {
        tags: ['Task 2: Messages'],
        summary: 'Schedule a message to be inserted at a day and time',
        description: 'The message is saved as waiting, and is inserted into the `messages` collection within about a second of its time. `day` is YYYY-MM-DD and `time` is 24-hour HH:mm, in the timezone given in the response (India time by default). It must be in the future.',
        requestBody: { required: true, ...json(ref('NewMessage')) },
        responses: { 201: { description: 'Scheduled', ...json({ allOf: [ref('Scheduled'), object({ timezone: { ...string, example: 'Asia/Kolkata' } })] }) }, 400: fieldError('Invalid input, or a time in the past', 'time', 'Time must be in the future') },
      },
      get: {
        tags: ['Task 2: Messages'],
        summary: 'List waiting and inserted messages, up to 50 of each',
        responses: {
          200: {
            description: 'Messages',
            ...json(object({ timezone: { ...string, example: 'Asia/Kolkata' }, pending: array(ref('Scheduled')), inserted: array(ref('Inserted')) })),
          },
        },
      },
    },
    '/messages/{id}/insert': {
      post: {
        tags: ['Task 2: Messages'],
        summary: 'Insert a waiting message now instead of at its scheduled time',
        parameters: messageId,
        responses: {
          200: { description: 'Inserted', ...json(object({ _id: id })) },
          400: invalidId,
          404: notWaiting,
        },
      },
    },
    '/messages/{id}': {
      delete: {
        tags: ['Task 2: Messages'],
        summary: 'Cancel a message that is still waiting',
        parameters: messageId,
        responses: {
          200: { description: 'Cancelled', ...json(object({ _id: id })) },
          400: invalidId,
          404: notWaiting,
        },
      },
    },
    '/system/cpu': {
      get: {
        tags: ['Task 2: CPU'],
        summary: 'Latest CPU reading and restart history',
        description: 'CPU is measured every 2 seconds as a percentage of one core. The server restarts after 3 readings in a row at 70% or above.',
        responses: { 200: { description: 'CPU status', ...json(ref('Cpu')) } },
      },
    },
    '/health': {
      get: {
        tags: ['Extras'],
        summary: 'Health check',
        responses: { 200: { description: 'Healthy' }, 503: { description: 'Database unavailable' } },
      },
    },
  },
  components: {
    schemas: {
      Stats: object({
        totals: object({ policies: number(7), users: number(4), carriers: number(3), categories: number(6), agents: number(2) }),
        byCategory: array(object({ name: text('Personal Auto'), count: number(2) })),
        byAgent: array(object({ name: text('Agent One'), count: number(4) })),
        byMonth: array(object({ month: text('2025-02'), count: number(2) })),
      }),
      Error: object({
        error: string,
        fields: { type: 'object', description: 'The problem with each invalid field', additionalProperties: string },
      }),
      ImportSummary: object({
        rowsProcessed: number(11),
        rowsAdded: number(7),
        rowsDuplicate: number(1),
        rowsInvalid: number(3),
        created: object({ agents: number(2), users: number(4), accounts: number(4), categories: number(6), carriers: number(3), policies: number(7) }),
        invalidRows: { ...array(ref('SkippedRow')), example: [{ line: 10, policyNumber: 'DEMO-008', reasons: ['email is not a valid email address'] }] },
        duplicateRows: { ...array(ref('SkippedRow')), example: [{ line: 9, policyNumber: 'DEMO-007', reasons: ['Same policy number as row 8 in this file'] }] },
      }),
      SkippedRow: object({ line: integer, policyNumber: string, reasons: array(string) }),
      Policy: object({
        ...policy,
        user: object({
          _id: id, firstName: text('Asha Demo'), email: text('asha.demo@example.com'), phone: text('2025550101'),
          dob: date('1985-04-12T00:00:00.000Z'), state: text('NC'), zip: text('27028'),
        }),
        category: object({ _id: id, categoryName: text('Personal Auto') }),
        company: object({ _id: id, companyName: text('Demo Mutual') }),
        agent: object({ _id: id, name: text('Agent One') }),
        account: object({ _id: id, name: text('Demo Household') }),
      }),
      UserPolicies: object({
        userId: id, firstName: text('Asha Demo'), email: text('asha.demo@example.com'), policyCount: number(3),
        policies: array(object({ ...policy, category: text('Personal Auto'), company: text('Demo Mutual') })),
      }),
      NewMessage: {
        ...object({
          message: { ...string, maxLength: 1000, example: 'Call the client' },
          day: { ...string, example: '2030-01-15' },
          time: { ...string, example: '10:30' },
        }),
        required: ['message', 'day', 'time'],
      },
      Scheduled: object({ _id: id, message: text('Call the client'), scheduledFor: date('2030-01-15T05:00:00.000Z') }),
      Inserted: object({
        _id: id, message: text('Call the client'),
        scheduledFor: date('2030-01-15T05:00:00.000Z'), insertedAt: date('2030-01-15T05:00:00.412Z'),
      }),
      Cpu: object({
        cpu: { type: 'number', nullable: true, example: 1.5 }, threshold: number(70), pid: number(14),
        checkedAt: { ...dateTime, nullable: true }, restarts: number(0),
        lastRestart: { ...object({ at: dateTime, cpu: { type: 'number' } }), nullable: true },
      }),
    },
  },
};
