# OfferCheck

A web app that tells a student how risky an internship or job posting looks, and explains every reason in plain language.

Students in India get internship offers over WhatsApp, Telegram and email that ask for a "registration fee", promise a guaranteed placement, or use a free Gmail address for a company that claims to be large. OfferCheck takes the posting text plus a few optional details (company, website, contact email, stipend) and returns a 0 to 100 risk score, a verdict, and a list of the specific signals that matched. Other students can also report a company, and those reports raise the score on later checks.

Every point of the score comes from a named rule with a stated weight, so a user can see exactly why a posting scored the way it did. Nothing is hidden inside a model.

## Features

- Rule engine with 13 signals: fee requests, "pay after selection" wording, guaranteed placement, free email domains, email/website domain mismatch, WhatsApp or Telegram-only contact, unrealistic pay for an intern, high pay for an intern, urgency pressure, missing company identity, risky domain endings, lookalike brand domains, and vague postings.
- Explainable results: each flag shows the rule title, its weight, the exact text or value that matched, why it matters, and what to do next.
- Community reports: users report a company under a category (asked for a fee, fake job, no response, harassment, other). Reports add up to 30 points to later checks for that company. The summary endpoint returns counts only, never names or free text.
- Accounts with JWT auth, bcrypt password hashing, and a login rate limit.
- Saved check history with paging, reopen and delete. Each user only ever sees their own checks.
- Server-side validation on every endpoint with field-level error messages, and unknown fields rejected instead of silently ignored.
- Structured JSON logs with a request id on every response, so a bug report can be traced to one line.
- Responsive React UI with a result panel, history table, report dialog and inline error states.

## Screenshots

| Check form and a high-risk result | A normal posting |
| --- | --- |
| ![High risk result](docs/screenshots/04-result-high.png) | ![Low risk result](docs/screenshots/05-result-low.png) |

| Report dialog | Check history |
| --- | --- |
| ![Report dialog](docs/screenshots/06-report-dialog.png) | ![History](docs/screenshots/07-history.png) |

Login and register screens are in `docs/screenshots/01-login.png` and `docs/screenshots/02-register.png`. The mobile layout is in `docs/screenshots/09-mobile.png`.

Demo: replace this line with a link to a short screen recording (30 to 60 seconds) if you record one.

## Technologies

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React 18 with Vite | Fast dev server with hot reload, small production bundle, no framework overhead for a six component app. |
| Styling | Plain CSS with CSS variables | One stylesheet, no build step, easy to explain and change. |
| Backend | Node.js with Express 5 | Small and explicit: routes, middleware and one error handler. Express 5 forwards rejected promises to the error handler, so routes need no wrapper. |
| Database | MongoDB with Mongoose | The rule result is a document with a nested array of flags, which maps directly to a document store. |
| Validation | Zod | One schema per request validates, documents the shape, strips or rejects unknown fields, and gives field-level messages. |
| Auth | JWT with bcrypt | Stateless tokens keep the API simple, bcrypt keeps passwords out of reach. |
| Abuse control | express-rate-limit | A tight bucket for login and register, a wider one for the rest of the API. |
| Logging | Small JSON logger, no dependency | One line per event with a request id, easy to read and easy to explain. |
| Quality | ESLint, Prettier, GitHub Actions | Lint and formatting are enforced, and CI runs lint, format check, both test suites and the client build on every push. |
| Packaging | Docker and docker compose | One command runs the API, the built client and MongoDB together. |

## Architecture

```
offercheck/
  server/
    src/
      app.js                 builds the express app: middleware, routes, static client, 404, error handler
      server.js              reads config, connects to Mongo, starts listening, shuts down cleanly
      config.js              reads and validates every environment variable once, then freezes it
      lib/logger.js          JSON logger with levels and child context
      models/User.js         name, email, passwordHash
      models/Check.js        the posting input plus the stored score, level, verdict, flags
      models/Report.js       one report per user, company and category (unique index)
      middleware/auth.js     verifies the Bearer token, sets req.userId
      middleware/requestLogger.js  request id, response header, one log line per request
      middleware/rateLimit.js      the two rate limit buckets
      middleware/errorHandler.js   one place that maps errors to JSON responses
      routes/auth.js         register and login
      routes/checks.js       create a check, paged history, read one, delete one
      routes/reports.js      create a report, counts-only summary
      engine/rules.js        pure rule engine, no database and no network
    tests/
      engine.test.js         13 unit tests for the rule engine (Jest)
      config.test.js          6 tests for configuration parsing and failure messages (Jest)
      logger.test.js          5 tests for log levels, output stream and child context (Jest)
      api.node.test.js       17 integration tests over HTTP (node:test + Supertest)
      rate-limit.node.test.js 2 tests that the limiter returns 429 (node:test)
  client/
    src/
      api.js                 fetch wrapper: token, JSON, error messages
      App.jsx                auth gate, tabs, state
      components/Auth.jsx, CheckForm.jsx, Result.jsx, History.jsx, ReportDialog.jsx
      styles.css
  .github/workflows/ci.yml   lint, format check, tests, client build
  Dockerfile                 multi-stage: build the client, then serve API and client together
  docker-compose.yml         api plus MongoDB, with a named volume
```

The rule engine is deliberately separated from Express. `evaluate(input)` takes plain data and returns `{ score, level, verdict, flags }`, so it can be unit tested without a server or a database. The route layer only validates input, looks up the report count for the company, calls the engine, and saves the result.

Request flow for a new check:

1. `POST /api/checks` with the posting text and optional fields.
2. The rate limiter checks the caller's budget for this window.
3. The request logger assigns a request id and starts the timer.
4. `auth` middleware verifies the JWT and sets `req.userId`.
5. Zod validates the body, rejects unknown fields, and returns field-level errors on failure.
6. The route counts existing reports for the normalized company name.
7. `evaluate()` runs all rules, collects the flags, sums their weights, caps the score at 100 and picks a verdict.
8. The check is saved with the score and flags, and returned to the client.
9. The logger writes one line with the method, path, status, duration and request id.

### Scoring

Each rule has a fixed weight. Weights add up, the total is capped at 100, and community reports add 10 points each up to 30.

| Score | Level | Meaning |
| --- | --- | --- |
| 0 to 24 | low | Looks fine, still verify the company yourself |
| 25 to 54 | medium | Be careful |
| 55 to 100 | high | Likely a scam |

### API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Health check: ok, uptime and database state |
| POST | `/api/auth/register` | Create an account, returns a token |
| POST | `/api/auth/login` | Log in, returns a token |
| POST | `/api/checks` | Score a posting |
| GET | `/api/checks?page=1&limit=10` | Paged history without the long posting text |
| GET | `/api/checks/:id` | One saved check |
| DELETE | `/api/checks/:id` | Delete a saved check |
| POST | `/api/reports` | Report a company |
| GET | `/api/reports/summary?company=Name` | Report counts per category |

All `/api/checks` and `/api/reports` routes need `Authorization: Bearer <token>`.

Every error response has the same shape: `{ "error": "message" }`, and validation failures add `"details": [{ "field": "...", "message": "..." }]`. Status codes in use: 400 for bad input or bad JSON, 401 for a missing or invalid token, 404 for a missing record or unknown route, 409 for a duplicate, 413 for an oversized body, 429 for rate limiting, 500 for anything unexpected.

## Setup and installation

Requirements: Node.js 18 or newer, and MongoDB (a local `mongod`, a Docker container, or a MongoDB Atlas connection string).

```bash
git clone <your-repo-url>
cd offercheck

# install both apps
npm run install:all

# configure the server
cp server/.env.example server/.env
# then edit server/.env and set MONGO_URI and a long random JWT_SECRET
```

### Configuration

Every variable is read once in `server/src/config.js`, validated with Zod, and frozen. If something is missing or malformed the server refuses to start and names the variable, for example `Invalid configuration: JWT_SECRET must be at least 16 characters`.

| Variable | Required | Default | Meaning |
| --- | --- | --- | --- |
| `MONGO_URI` | yes (except in tests) | none | MongoDB connection string |
| `JWT_SECRET` | yes | none | Signing key, at least 16 characters |
| `PORT` | no | `4000` | Port the API listens on |
| `NODE_ENV` | no | `development` | `development`, `test` or `production` |
| `JWT_EXPIRES_IN` | no | `7d` | Token lifetime |
| `CLIENT_ORIGIN` | no | `http://localhost:5173` | Allowed CORS origin |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, `error` or `silent` |
| `RATE_LIMIT_ENABLED` | no | `true` | Switch the limiters off if needed |
| `RATE_LIMIT_WINDOW_MINUTES` | no | `15` | Window for both buckets |
| `RATE_LIMIT_AUTH_MAX` | no | `10` | Login and register requests per window per IP |
| `RATE_LIMIT_API_MAX` | no | `300` | Other API requests per window per IP |
| `TRUST_PROXY` | no | `false` | Set true behind nginx or a cloud load balancer |
| `BODY_LIMIT` | no | `100kb` | Maximum JSON body size |

## Run instructions

Development, two terminals:

```bash
npm run dev:server     # http://localhost:4000
npm run dev:client     # http://localhost:5173, proxies /api to the server
```

Open http://localhost:5173, create an account, paste a posting and check it.

Production build, one server:

```bash
npm run build          # builds client/dist
npm start              # Express serves the API and client/dist on PORT
```

With Docker (API, built client and MongoDB together):

```bash
JWT_SECRET=some-long-random-string docker compose up --build
# then open http://localhost:4000
```

### Scripts

| Where | Command | What it does |
| --- | --- | --- |
| root | `npm run install:all` | Install server and client dependencies |
| root | `npm run dev:server` / `npm run dev:client` | Run either app in watch mode |
| root | `npm run build` / `npm start` | Build the client, then serve everything from Express |
| root | `npm test` | Run the server test suites |
| server | `npm test` | Jest unit tests, then the HTTP integration tests |
| server | `npm run lint` | ESLint over `src` and `tests` |
| server | `npm run format:check` | Prettier check; `npm run format` rewrites files |

## Testing

43 automated tests, all runnable offline:

- 13 unit tests on the rule engine: a clean posting scores zero, each rule fires on text that should trigger it and stays quiet on text that should not, the two pay bands, the score cap at 100, the report cap at 30, flag ordering, and empty input.
- 6 tests on configuration: defaults, a short JWT secret, a missing `MONGO_URI` outside tests, `"false"` parsing as false rather than true, an out of range port, and the frozen result.
- 5 tests on the logger: JSON shape, level filtering, warnings and errors on stderr, silence, and child context.
- 17 integration tests over real HTTP with Supertest against a real in-memory MongoDB: register, duplicate email, field-level validation, login, auth rejection, create/read/delete, paging with the long text excluded, cross-user isolation, report deduplication, counts-only summary, health, request id header, JSON 404, malformed JSON, unknown fields rejected, the 8000 character limit, the page size cap, and an empty report summary.
- 2 tests that the login limiter returns 429 with a JSON message and does not touch the health check.

The first integration run downloads a MongoDB binary for the in-memory server (about 170 MB) and needs a network connection; later runs reuse the cached copy.

## CI and code quality

`.github/workflows/ci.yml` runs on every push and pull request:

- server: `npm ci`, `npm run lint`, `npm run format:check`, `npm test`
- client: `npm ci`, `npm run build`

Locally, `npm run lint` and `npm run format:check` must pass before a commit. Formatting is Prettier with single quotes and a 120 character width; linting is ESLint's recommended set plus `eqeqeq`, `prefer-const` and `no-var`.

## Known limitations

- Rule-based only. A careful scammer who avoids every phrase will score low. The score is a warning, not a verdict.
- The rules are English and India-oriented. The pay bands assume INR per month, and the brand list for lookalike domains is short.
- The app does not fetch or crawl the posting URL, and it does not check whether a domain was registered recently. The user supplies the text.
- Company matching is a normalized string, so "Acme Pvt Ltd" and "ACME" match, but spelling variants do not.
- Report counts are not rate limited beyond one report per user, company and category. A determined user with many accounts could inflate them.
- Rate limiting is per IP and held in memory, so it resets on restart and does not coordinate across several server instances. A shared store such as Redis would be the next step.
- Logs go to stdout as JSON and are not shipped anywhere. A production deployment would forward them to a log service.
- No email verification, no password reset, and no way to revoke a token before it expires.
- There is no browser-level end to end test in the repo; the UI was verified by driving the built app in a headless browser and checking the screenshots in `docs/screenshots`.

## AI development experience

> **TODO: write this section yourself.**
>
> This section must describe your own use of the Code0 VS Code extension
> (https://marketplace.visualstudio.com/items?itemName=frigga.code0). The text
> below is a template with blanks. Fill it with work you actually did in Code0,
> in your own words, and delete any prompt you did not run. Do not describe a
> task you did not do, and do not claim Code0 wrote code you wrote yourself.

Code0 is the AI coding extension I used while building OfferCheck. Below are the tasks where it helped, what I checked myself, and how each one turned out.

### 1. <short task name>

- **What I asked Code0:** <the prompt or request, in one or two sentences>
- **What Code0 produced:** <the code or explanation it gave>
- **What I verified myself:** <what you read, ran or tested to confirm it was correct>
- **Outcome:** <did you keep it as is, change it, or throw it away, and why>

### 2. <short task name>

- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **What I verified myself:** ...
- **Outcome:** ...

### 3. <short task name>

- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **What I verified myself:** ...
- **Outcome:** ...

### 4. <short task name>

- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **What I verified myself:** ...
- **Outcome:** ...

### 5. <short task name>

- **What I asked Code0:** ...
- **What Code0 produced:** ...
- **What I verified myself:** ...
- **Outcome:** ...

### What I learned about working with Code0

<Two or three sentences: when it was useful, when it was wrong, and how you
checked its output.>

## Project structure and conventions

- Server code is split by responsibility: routes validate and orchestrate, models hold schema rules, the engine holds logic, middleware holds cross-cutting concerns, and config and logging are their own modules.
- Every endpoint returns JSON. Errors are `{ "error": "message" }`, and validation errors add a `details` array of `{ field, message }`.
- Ownership is enforced in the query itself (`findOne({ _id, user: req.userId })`), not with a separate check after loading.
- The rule engine has no imports from Express or Mongoose, which is what makes it testable in isolation.
- Secrets and settings never appear in code: they are read from the environment, validated at startup, and frozen.

## License

MIT
