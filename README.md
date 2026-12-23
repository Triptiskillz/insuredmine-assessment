# InsuredMine Node.js Assessment

Uploads policy data from CSV or XLSX into MongoDB, searches and groups policies by user, restarts itself under high CPU, and inserts messages at a scheduled time.

**Stack:** Node.js, Express, MongoDB with Mongoose, React, Swagger, Docker

## Live demo

- Web app: https://server-production-ae2bbd92.up.railway.app
- Swagger API docs: https://server-production-ae2bbd92.up.railway.app/api/docs

The demo has made-up data and no login, so please don't upload real personal data to it. The root `Dockerfile` builds the web app and API as one image for this kind of hosting.

## Run it

You need Docker.

```bash
docker compose up --build
```

| What | URL |
|---|---|
| Web app | http://localhost:8090 |
| Swagger API docs | http://localhost:8090/api/docs |
| API | http://localhost:4000/api |
| MongoDB | mongodb://localhost:27018/insuredmine |

To change ports or other settings, copy `.env.example` to `.env`. The defaults work without it.

The sample sheet is not in the repository because it contains names, emails and dates of birth. Upload your copy from the web app, or try `sample/demo-policies.csv`. It has made-up data, including one duplicate and three rows with problems to show how they are reported.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload` | Import a file sent in the `file` form field |
| GET | `/api/upload/progress/:id` | Progress of a running upload |
| GET | `/api/policies/search?username=` | Find policies by full or partial username |
| GET | `/api/policies/aggregate` | Policies grouped by user |
| GET | `/api/stats` | Totals and counts for the dashboard |
| POST | `/api/messages` | Schedule a message |
| GET | `/api/messages` | List waiting and inserted messages |
| POST | `/api/messages/:id/insert` | Insert a waiting message now |
| DELETE | `/api/messages/:id` | Cancel a waiting message |
| GET | `/api/system/cpu` | Current CPU usage and restart history |

Search and aggregate accept `page` and `limit` (up to 100).

```bash
curl -F "file=@data.csv" http://localhost:4000/api/upload

curl "http://localhost:4000/api/policies/search?username=Asha%20Demo"

curl -X POST http://localhost:4000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"message": "Call the client", "day": "2030-01-15", "time": "10:30"}'
```

## How it works

### Upload

Each upload runs in its own worker thread, which parses the file and writes to MongoDB, so the API keeps responding. The worker saves rows in batches of 500 and reports progress after each one, which the web app shows as a progress bar.

Only new policies are added:

- **Duplicates:** a policy number that is already saved, or repeated within the file, is not added. The saved record keeps its old data.
- **Missing or wrong data:** the row is not added. The rest of the file still is.

The response lists every row that was not added, with its row number and the reason (up to 2,000 of each kind).

### Validation

The API validates every request, and the web forms apply the same rules before sending. Invalid requests get a 400 response that names each problem field:

```json
{ "error": "Day is required", "fields": { "day": "Day is required" } }
```

| Input | Rules |
|---|---|
| File | `.csv` or `.xlsx`, up to 20 MB, with all expected columns and at least one data row |
| Each row | Names, policy number and valid dates are required. Email, phone, state, ZIP and date of birth can be blank, but must be valid if present. |
| Username | Required, up to 100 characters |
| Message | Required, up to 1,000 characters, with a real day and time in the future |

### Collections

`agents`, `users`, `accounts`, `policy_categories`, `policy_carriers` and `policies`. Each policy references its category, carrier, user, agent and account by ObjectId.

Users are matched on first name, email and date of birth together, because the sample data has different people sharing an email.

### CPU restart

`supervisor.js` runs the API as a child process and measures its CPU every 2 seconds. After 3 readings in a row at 70% or above, it replaces the process. Because the check runs outside the API process, it works even when the API is completely blocked.

The percentage is of one CPU core for the API process, including its worker threads. An upload cut off by a restart can safely be sent again.

To see it happen, start with the test endpoint enabled, then call it:

```bash
ENABLE_CPU_TEST=true docker compose up -d --build
curl -X POST http://localhost:4000/api/system/cpu-test
docker compose logs -f server
```

### Scheduled messages

A new message is saved in `scheduled_messages`, and is inserted into `messages` within about a second of its time. Waiting messages survive restarts. Any that came due while the server was down are inserted when it returns.

`day` is `YYYY-MM-DD` and `time` is 24-hour `HH:mm`, in the `APP_TIMEZONE` timezone (default `Asia/Kolkata`).

## Development

Requires Node.js 22.12 or later.

```bash
docker compose up -d mongo
cd server && npm install && npm run dev    # http://localhost:4000
cd client && npm install && npm run dev    # http://localhost:5173, in a second terminal
cd server && npm test                      # unit tests
cd server && npm run test:api              # API tests, using a temporary database in the MongoDB above
```

## Limitations

The API has no login, so the ports only accept connections from your own machine. Add authentication before exposing it.
