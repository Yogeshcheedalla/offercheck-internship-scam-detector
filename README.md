# OfferCheck

A web app that tells a student how risky an internship or job posting looks, and explains every reason in plain language.

Students in India get internship offers over WhatsApp, Telegram and email that ask for a "registration fee", promise a guaranteed placement, or use a free Gmail address for a company that claims to be large. OfferCheck takes the posting text plus a few optional details (company, website, contact email, stipend) and returns a 0 to 100 risk score, a verdict, and a list of the specific signals that matched. Other students can also report a company, and those reports raise the score on later checks.

Every point of the score comes from a named rule with a stated weight, so a user can see exactly why a posting scored the way it did. Nothing is hidden inside a model.

## Features

- Rule engine with 14 signals: fee requests, pre-offer Aadhaar/PAN/bank-detail requests, "pay after selection" wording, guaranteed placement, free email domains, email/website domain mismatch, WhatsApp or Telegram-only contact, unrealistic pay for an intern, high pay for an intern, urgency pressure, missing company identity, risky domain endings, lookalike brand domains, and vague postings.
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
      engine.test.js         20 unit tests for the rule engine (Jest)
      config.test.js          6 tests for configuration parsing and failure messages (Jest)
      logger.test.js          5 tests for log levels, output stream and child context (Jest)
      api.node.test.js       21 integration tests over HTTP (node:test + Supertest)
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

All `/api/checks` and `/api/reports` routes need `Authorization: Bearer <token>`. See [docs/API.md](docs/API.md) for the full endpoint-by-endpoint request, response, and error reference.

Every error response has the same shape: `{ "error": "message" }`, and validation failures add `"details": [{ "field": "...", "message": "..." }]`. Status codes in use: 400 for bad input or bad JSON, 401 for a missing or invalid token, 404 for a missing record or unknown route, 409 for a duplicate, 413 for an oversized body, 429 for rate limiting, 500 for anything unexpected.

## Setup and installation

Requirements: Node.js 20.19 or newer (CI uses Node 20), and MongoDB (a local `mongod`, a Docker container, or a MongoDB Atlas connection string).

```bash
git clone https://github.com/Yogeshcheedalla/offercheck-internship-scam-detector.git
cd offercheck-internship-scam-detector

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

59 automated tests, all runnable offline:

- 20 unit tests on the rule engine: a clean posting scores zero, each rule fires on text that should trigger it (including `PROFILE_ASK` for Aadhaar/PAN/bank requests before an offer) and stays quiet on text that should not (such as an Aadhaar-linked salary account after joining), the two pay bands, the score cap at 100, the report cap at 30, flag ordering, 8000-character input, unicode text, `stipend: 0`, negative `reportCount`, and empty input.
- 5 unit tests on `parsePagination`: defaults, positive integer parsing, clamping `limit` over 50 down to 50 while leaving `page` uncapped, and `ZodError` on non-numeric, zero, negative, or fractional values.
- 6 tests on configuration: defaults, a short JWT secret, a missing `MONGO_URI` outside tests, `"false"` parsing as false rather than true, an out of range port, and the frozen result.
- 5 tests on the logger: JSON shape, level filtering, warnings and errors on stderr, silence, and child context.
- 21 integration tests over real HTTP with Supertest against a real in-memory MongoDB: register, duplicate email, field-level validation, login, auth rejection (missing, wrong-secret, and expired tokens), create/read/delete, paging with the long text excluded, cross-user isolation, report deduplication, counts-only summary, health, request id header, JSON 404, malformed JSON, unknown fields rejected, the 8000 character limit, `100kb` body limit (413), the page size cap (50), invalid `page` query (400 naming `page`), and an empty report summary.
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
- Report counts are not rate limited beyond one report per user, company and category, so a single account can file up to five reports (one per category) and reach the full 30-point cap on its own.
- Rate limiting is per IP and held in memory, so it resets on restart and does not coordinate across several server instances. A shared store such as Redis would be the next step.

A web app that tells a student how risky an internship or job posting looks, and explains every reason in plain language.

Students in India get internship offers over WhatsApp, Telegram and email that ask for a "registration fee", promise a guaranteed placement, or use a free Gmail address for a company that claims to be large. OfferCheck takes the posting text plus a few optional details (company, website, contact email, stipend) and returns a 0 to 100 risk score, a verdict, and a list of the specific signals that matched. Other students can also report a company, and those reports raise the score on later checks.

Every point of the score comes from a named rule with a stated weight, so a user can see exactly why a posting scored the way it did. Nothing is hidden inside a model.

## Features

- Rule engine with 14 signals: fee requests, pre-offer Aadhaar/PAN/bank-detail requests, "pay after selection" wording, guaranteed placement, free email domains, email/website domain mismatch, WhatsApp or Telegram-only contact, unrealistic pay for an intern, high pay for an intern, urgency pressure, missing company identity, risky domain endings, lookalike brand domains, and vague postings.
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
      engine.test.js         20 unit tests for the rule engine (Jest)
      config.test.js          6 tests for configuration parsing and failure messages (Jest)
      logger.test.js          5 tests for log levels, output stream and child context (Jest)
      api.node.test.js       21 integration tests over HTTP (node:test + Supertest)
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

All `/api/checks` and `/api/reports` routes need `Authorization: Bearer <token>`. See [docs/API.md](docs/API.md) for the full endpoint-by-endpoint request, response, and error reference.

Every error response has the same shape: `{ "error": "message" }`, and validation failures add `"details": [{ "field": "...", "message": "..." }]`. Status codes in use: 400 for bad input or bad JSON, 401 for a missing or invalid token, 404 for a missing record or unknown route, 409 for a duplicate, 413 for an oversized body, 429 for rate limiting, 500 for anything unexpected.

## Setup and installation

Requirements: Node.js 20.19 or newer (CI uses Node 20), and MongoDB (a local `mongod`, a Docker container, or a MongoDB Atlas connection string).

```bash
git clone https://github.com/Yogeshcheedalla/offercheck-internship-scam-detector.git
cd offercheck-internship-scam-detector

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

59 automated tests, all runnable offline:

- 20 unit tests on the rule engine: a clean posting scores zero, each rule fires on text that should trigger it (including `PROFILE_ASK` for Aadhaar/PAN/bank requests before an offer) and stays quiet on text that should not (such as an Aadhaar-linked salary account after joining), the two pay bands, the score cap at 100, the report cap at 30, flag ordering, 8000-character input, unicode text, `stipend: 0`, negative `reportCount`, and empty input.
- 5 unit tests on `parsePagination`: defaults, positive integer parsing, clamping `limit` over 50 down to 50 while leaving `page` uncapped, and `ZodError` on non-numeric, zero, negative, or fractional values.
- 6 tests on configuration: defaults, a short JWT secret, a missing `MONGO_URI` outside tests, `"false"` parsing as false rather than true, an out of range port, and the frozen result.
- 5 tests on the logger: JSON shape, level filtering, warnings and errors on stderr, silence, and child context.
- 21 integration tests over real HTTP with Supertest against a real in-memory MongoDB: register, duplicate email, field-level validation, login, auth rejection (missing, wrong-secret, and expired tokens), create/read/delete, paging with the long text excluded, cross-user isolation, report deduplication, counts-only summary, health, request id header, JSON 404, malformed JSON, unknown fields rejected, the 8000 character limit, `100kb` body limit (413), the page size cap (50), invalid `page` query (400 naming `page`), and an empty report summary.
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
- Report counts are not rate limited beyond one report per user, company and category, so a single account can file up to five reports (one per category) and reach the full 30-point cap on its own.
- Rate limiting is per IP and held in memory, so it resets on restart and does not coordinate across several server instances. A shared store such as Redis would be the next step.
- Logs go to stdout as JSON and are not shipped anywhere. A production deployment would forward them to a log service.
- No email verification, no password reset, and no way to revoke a token before it expires.
- There is no browser-level end to end test in the repo; the UI was verified by driving the built app in a headless browser and checking the screenshots in `docs/screenshots`.

## AI development experience

CodeZero (`frigga.code0`) was installed in VS Code and used to plan all five tasks below and draft initial snippets. On Windows, CodeZero's local checkout write-guard blocked direct file edits before repository indexing completed (and the free-tier OpenRouter quota was exhausted mid-session), so each change was reviewed, refined where needed, applied, and verified with `npm test`, `npm run lint`, and `npm run format:check`.

### 1. Add `PROFILE_ASK` rule to the engine

- **What I asked CodeZero:** Add a `PROFILE_ASK` rule (weight 18, after `FEE_REQUESTED`) for Aadhaar, PAN, bank details, cancelled cheque, or ID photo requests before an offer, plus two tests (positive and negative "after joining" case).
- **What CodeZero produced:** Drafted the rule object and regex, and flagged that the test should assert both `weight: 18` and `score` (not just the flag `id`) so weight changes are caught.
- **What I verified myself:** Checked that the regex excludes `"after joining"` / `"after receiving an offer"` and confirmed `npm test`, `npm run lint`, and `npm run format:check` pass.
- **Outcome:** Kept the design with an explicit pre-offer guard and weight/score assertions.

### 2. Engine edge-case tests

- **What I asked CodeZero:** Add boundary tests in `server/tests/engine.test.js` for 8000-character text, unicode text, `stipend: 0`, negative `reportCount`, and a maximal posting asserting `score === 100` and descending flag weights.
- **What CodeZero produced:** Drafted the five Jest cases.
- **What I verified myself:** Confirmed the unicode case asserts an exact score, level and flag list rather than only that the call does not throw, and ran `npm test`: the five new cases pass with the rest of the file (20 unit tests, 36 Jest tests in total).
- **Outcome:** All five are in `server/tests/engine.test.js` and pass. They run against the pure engine with no server and no database, which keeps them separate from the HTTP cases in task 5.

### 3. Strict Zod pagination (`parsePagination`)

- **What I asked CodeZero:** Create `server/src/lib/pagination.js` using Zod, wire it into `GET /api/checks`, and add unit and integration tests.
- **What CodeZero produced:** Proposed `z.coerce.number().int().positive()` with `.max(50)` on `limit`.
- **What I verified myself:** Caught that `.max(50)` would reject `?limit=500` with `400` instead of clamping to `50` as required by the existing `page size is capped at 50` test.
- **Outcome:** Changed `limit` to `.transform((val) => Math.min(val, 50))` while keeping `ZodError` (400 naming `page`) for `0`, negative, and non-numeric values.

### 4. API reference (`docs/API.md`)

- **What I asked CodeZero:** Generate `docs/API.md` line by line from `server/src/routes/` and `errorHandler.js`, and link it from `README.md`.
- **What CodeZero produced:** An endpoint outline across `auth.js`, `checks.js`, `reports.js` and `app.js`, plus the shared error shape from `errorHandler.js`.
- **What I verified myself:** Checked every field, `.strict()` marker, optional marker, default and status code against the Zod schemas and `Report.CATEGORIES`, and ran the documented requests against a local server so the examples match real responses.
- **Outcome:** `docs/API.md` documents the 9 endpoints (health, 2 auth, 4 checks, 2 reports) with request and response examples, and `README.md` links to it from the API section.

### 5. Auth and body-limit edge-case tests

- **What I asked CodeZero:** Add tests in `server/tests/api.node.test.js` for wrong-secret JWT (`401`), expired JWT (`401`), and a `200000`-character body (`413`).
- **What CodeZero produced:** Drafted the three `node:test` + Supertest cases using `jsonwebtoken`.
- **What I verified myself:** Ran `npm test` and confirmed all 23 integration/rate-limit tests pass.
- **Outcome:** Applied and verified as-is.

### What I learned about working with CodeZero

CodeZero was helpful for scoping the five-task plan, locating the exact files, and drafting test cases, but its local repo-indexing guard blocked writes when the checkout wasn't synced. Reviewing its plan also caught a subtle requirement mismatch (clamping `?limit=500` to `50` vs rejecting it with `.max(50)`), reinforcing why every generated change must be checked against tests.

## Project structure and conventions

- Server code is split by responsibility: routes validate and orchestrate, models hold schema rules, the engine holds logic, middleware holds cross-cutting concerns, and config and logging are their own modules.
- Every endpoint returns JSON. Errors are `{ "error": "message" }`, and validation errors add a `details` array of `{ field, message }`.
- Ownership is enforced in the query itself (`findOne({ _id, user: req.userId })`), not with a separate check after loading.
- The rule engine has no imports from Express or Mongoose, which is what makes it testable in isolation.
- Secrets and settings never appear in code: they are read from the environment, validated at startup, and frozen.

## License

MIT
