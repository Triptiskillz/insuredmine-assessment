const json = (schema) => ({ content: { 'application/json': { schema } } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const error = (description) => ({ description, ...json(ref('Error')) });
const paging = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
];
const string = { type: 'string' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const object = (properties) => ({ type: 'object', properties });
const array = (items) => ({ type: 'array', items });
const page = (item) => object({ page: integer, limit: integer, total: integer, data: array(item) });
const policy = { _id: string, policyNumber: string, startDate: dateTime, endDate: dateTime };

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'InsuredMine Assessment API', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/upload': {
      post: {
        tags: ['Upload'],
        summary: 'Import a CSV or XLSX file using a worker thread',
        description: 'Adds new policies only. Policies already saved keep their old data. Rows that were not added are listed with the reason.',
        parameters: [{
          name: 'uploadId', in: 'query', description: 'Any unique id of 8 to 64 letters, digits, _ or -. Use it to follow progress', schema: string,
        }],
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { ...object({ file: { type: 'string', format: 'binary' } }), required: ['file'] } } },
        },
        responses: {
          200: { description: 'Import summary', ...json(ref('ImportSummary')) },
          400: error('Missing, unsupported or unreadable file, or missing columns'),
          413: error('File is too large'),
        },
      },
    },
    '/upload/progress/{id}': {
      get: {
        tags: ['Upload'],
        summary: 'Progress of a running upload, or null if none is saving rows',
        parameters: [{ name: 'id', in: 'path', required: true, schema: string }],
        responses: {
          200: {
            description: 'Progress',
            ...json(object({ progress: { ...object({ done: integer, total: integer }), nullable: true } })),
          },
          400: error('Invalid id'),
        },
      },
    },
    '/policies/search': {
      get: {
        tags: ['Policies'],
        summary: 'Find policies by username',
        parameters: [
          { name: 'username', in: 'query', required: true, description: 'Full or partial name, any case', schema: { ...string, maxLength: 100 }, example: 'Asha Demo' },
          ...paging,
        ],
        responses: { 200: { description: 'Matching policies', ...json(page(ref('Policy'))) }, 400: error('Invalid query') },
      },
    },
    '/policies/aggregate': {
      get: {
        tags: ['Policies'],
        summary: 'Policies grouped by user',
        parameters: paging,
        responses: { 200: { description: 'Users with their policies', ...json(page(ref('UserPolicies'))) }, 400: error('Invalid query') },
      },
    },
    '/stats': {
      get: {
        tags: ['Policies'],
        summary: 'Totals and policy counts by category, agent and start month',
        responses: { 200: { description: 'Statistics', ...json(ref('Stats')) } },
      },
    },
    '/messages': {
      post: {
        tags: ['Messages'],
        summary: 'Schedule a message to be inserted at a day and time',
        requestBody: { required: true, ...json(ref('NewMessage')) },
        responses: { 201: { description: 'Scheduled', ...json(ref('Scheduled')) }, 400: error('Invalid or past day and time') },
      },
      get: {
        tags: ['Messages'],
        summary: 'List waiting and inserted messages, up to 50 of each',
        responses: {
          200: {
            description: 'Messages',
            ...json(object({ timezone: string, pending: array(ref('Scheduled')), inserted: array(ref('Inserted')) })),
          },
        },
      },
    },
    '/messages/{id}/insert': {
      post: {
        tags: ['Messages'],
        summary: 'Insert a waiting message now instead of at its scheduled time',
        parameters: [{ name: 'id', in: 'path', required: true, schema: string }],
        responses: {
          200: { description: 'Inserted', ...json(object({ _id: string })) },
          400: error('Invalid id'),
          404: error('Not found, or already due or inserted'),
        },
      },
    },
    '/messages/{id}': {
      delete: {
        tags: ['Messages'],
        summary: 'Cancel a message that is still waiting',
        parameters: [{ name: 'id', in: 'path', required: true, schema: string }],
        responses: {
          200: { description: 'Cancelled', ...json(object({ _id: string })) },
          400: error('Invalid id'),
          404: error('Not found, or already due or inserted'),
        },
      },
    },
    '/system/cpu': {
      get: {
        tags: ['System'],
        summary: 'Latest CPU reading and restart history',
        responses: { 200: { description: 'CPU status', ...json(ref('Cpu')) } },
      },
    },
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Health check',
        responses: { 200: { description: 'Healthy' }, 503: { description: 'Database unavailable' } },
      },
    },
  },
  components: {
    schemas: {
      Stats: object({
        totals: object({ policies: integer, users: integer, carriers: integer, categories: integer, agents: integer }),
        byCategory: array(object({ name: string, count: integer })),
        byAgent: array(object({ name: string, count: integer })),
        byMonth: array(object({ month: { ...string, example: '2019-01' }, count: integer })),
      }),
      Error: object({
        error: string,
        fields: { type: 'object', description: 'The problem with each invalid field', additionalProperties: string },
      }),
      ImportSummary: object({
        rowsProcessed: integer,
        rowsAdded: integer,
        rowsDuplicate: integer,
        rowsInvalid: integer,
        created: object({ agents: integer, users: integer, accounts: integer, categories: integer, carriers: integer, policies: integer }),
        invalidRows: array(ref('SkippedRow')),
        duplicateRows: array(ref('SkippedRow')),
      }),
      SkippedRow: object({ line: integer, policyNumber: string, reasons: array(string) }),
      Policy: object({
        ...policy,
        user: object({ _id: string, firstName: string, email: string, phone: string, dob: dateTime, state: string, zip: string }),
        category: object({ _id: string, categoryName: string }),
        company: object({ _id: string, companyName: string }),
        agent: object({ _id: string, name: string }),
        account: object({ _id: string, name: string }),
      }),
      UserPolicies: object({
        userId: string, firstName: string, email: string, policyCount: integer,
        policies: array(object({ ...policy, category: string, company: string })),
      }),
      NewMessage: {
        ...object({
          message: { ...string, maxLength: 1000, example: 'Call the client' },
          day: { ...string, example: '2030-01-15' },
          time: { ...string, example: '10:30' },
        }),
        required: ['message', 'day', 'time'],
      },
      Scheduled: object({ _id: string, message: string, scheduledFor: dateTime }),
      Inserted: object({ _id: string, message: string, scheduledFor: dateTime, insertedAt: dateTime }),
      Cpu: object({
        cpu: { type: 'number', nullable: true }, threshold: { type: 'number' }, pid: integer,
        checkedAt: { ...dateTime, nullable: true }, restarts: integer,
        lastRestart: { ...object({ at: dateTime, cpu: { type: 'number' } }), nullable: true },
      }),
    },
  },
};
