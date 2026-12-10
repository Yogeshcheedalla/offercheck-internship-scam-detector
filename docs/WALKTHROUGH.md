# OfferCheck: how to explain it

This is for you, not for the repo. Read it until you can answer the interview questions at the bottom without looking. If any sentence here does not match the code, the code is right and this file is out of date.

## The problem in one paragraph

Students get internship offers on WhatsApp and email that ask for a fee, promise a guaranteed placement, or come from a free Gmail address for a company that claims to be big. Most students judge these by gut feel. OfferCheck turns that gut feel into a score with named reasons, so the student can see why a posting looks wrong and can argue it with a friend or a parent.

## What the app does, step by step

1. The student registers or logs in. The server stores the name, email and a bcrypt hash of the password, and returns a JWT.
2. The student pastes the posting text and optionally fills company, role, website, contact email and stipend.
3. The server validates the input, counts how many other students reported that company, runs the rule engine, saves the result, and returns it.
4. The UI shows the score, a level (low, medium, high), and one card per matched rule with the exact evidence, an explanation and advice.
5. The student can open History to see past checks, or report the company.

## The engine, rule by rule

Every rule is an object with an `id`, a `title`, a `weight`, an `explain`, an `advice`, and a `test` function. `test` receives the input and returns either a short evidence string or `null`. Returning `null` means the rule did not match.

| Rule | Weight | What it looks for |
| --- | --- | --- |
| `FEE_REQUESTED` | 40 | A registration, security, training, kit, processing, onboarding or refundable fee or deposit, or "pay Rs X to confirm" |
| `PAY_AFTER_SELECTION` | 15 | "pay after selection / placement / joining" |
| `GUARANTEED_OUTCOME` | 20 | "100% / guaranteed / assured job, placement, offer, PPO, selection" |
| `FREE_EMAIL_CONTACT` | 15 | Contact email on gmail, yahoo, outlook, hotmail, rediffmail, proton |
| `EMAIL_DOMAIN_MISMATCH` | 12 | Contact email domain differs from the website domain |
| `OFF_PLATFORM_CONTACT` | 12 | "WhatsApp only", "message us on Telegram" |
| `UNREALISTIC_PAY` | 20 | Rs 100000 or more a month for an intern, trainee or fresher |
| `HIGH_PAY_FOR_INTERN` | 8 | Rs 60000 to 99999 a month for the same roles |
| `URGENCY_PRESSURE` | 8 | "limited seats", "apply immediately", "last chance", "today only" |
| `NO_COMPANY_IDENTITY` | 15 | Neither a company name nor a website given |
| `SUSPICIOUS_TLD` | 10 | Website ending in .xyz, .top, .click, .buzz, .icu, .work, .shop and similar |
| `LOOKALIKE_DOMAIN` | 25 | A domain containing a known brand name that is not that brand's real domain |
| `VAGUE_POSTING` | 8 | Under 200 characters, or no duties described |
| `COMMUNITY_REPORTS` | 10 per report, max 30 | Added by the route, not by a rule: other students reported this company |

The weights are not random. The fee request is the heaviest single signal because a genuine employer never asks a candidate for money. A free email is heavy because a real company writes from its own domain. The pay bands are the lightest of the big ones because some good companies really do pay interns well.

Score: sum the weights, cap at 100. Level: 0 to 24 low, 25 to 54 medium, 55 and above high.

## Why each choice was made

**Why a rule engine and not machine learning?** A student who cannot explain why their posting scored 80 will not trust it, and an interviewer will not trust a project that hides its logic. Every point is traceable to a rule with a weight. It also means the whole thing is unit testable without a dataset.

**Why is the engine a separate module?** `src/engine/rules.js` imports nothing from Express or Mongoose. That is what lets `tests/engine.test.js` call `evaluate()` directly with plain objects, 13 times, in a few milliseconds.

**Why MongoDB?** A saved check is one document: the input, the score, and a nested array of flags. In SQL that nested array would be a second table with a join for every read. Here it is a single insert and a single read.

**Why Zod on top of Mongoose schema validation?** Mongoose validates when you write to the database, which is too late to give the user a clean list of field errors, and it does not check things like "is this a valid email" or "is this a valid URL". Zod runs first, in the route, and its `ZodError` carries one issue per field. The error handler turns those into `{ error, details: [{ field, message }] }`.

**Why one error handler?** Without it every route repeats the same try/catch shape. With it, a route just calls `next(err)` and the handler decides: Zod error means 400 with field details, a bad ObjectId means 400, a duplicate key means 409, anything else means 500 with a generic message and a server-side log. The client never sees a stack trace.

**Why is ownership checked inside the query?** `findOne({ _id: req.params.id, user: req.userId })` cannot return someone else's record. A separate `if (item.user !== req.userId)` check works too, but it is one forgotten line away from a bug.

**Why is the report summary counts only?** The report text can contain personal details. Aggregating with `$group` on the category and returning only counts means the free text never leaves the database, which the tests assert.

**Why a unique index on user, companyKey and category?** So one student cannot inflate a company's report count by clicking five times. The duplicate key error is caught and returned as 409.

**Why normalize company names?** "Acme Technologies Pvt Ltd" and "ACME" have to land on the same key or reports never match. `normalizeCompany` lowercases, strips legal suffixes and punctuation, and collapses spaces.

**Why a regex escape in the search filter?** Because the search box passes user text into a RegExp. Without escaping, `.*` would match everything and a crafted pattern could be slow. There is a test for exactly that.

**Why JWT and not a session?** Stateless tokens mean the API does not need a session store, and the same server can serve the built React app. The tradeoff is that a token cannot be revoked before it expires, which is listed as a limitation.

## How to demo it in two minutes

1. Register with any email.
2. Paste a scam-style posting: "Registration fee Rs 999 required. 100% placement guaranteed. Pay only after selection. WhatsApp only. Limited seats, apply immediately."
3. Set the stipend to 90000 and the contact email to something@gmail.com.
4. Show the score of 100 and point at the fee rule being worth 40.
5. Change the text to a normal posting with a matching company email and a 40000 stipend, and show the score drop to 0.
6. Open History, then report the first company and run a new check for it to show the community flag.

## Likely interview questions and how to answer

**"Walk me through what happens when I click Check."**
The form posts JSON to `/api/checks` with the token in the Authorization header. The auth middleware verifies the JWT and sets `req.userId`. The route parses the body with the Zod schema and returns 400 with field details if it fails. It counts reports for the normalized company name. Then it calls `evaluate()`, which loops over the rules and collects the ones that match. The result is saved with the user id, and the saved document goes back as 201. The React component puts it into state and the Result component renders it.

**"Where would this break at scale?"**
The engine is pure and cheap, so the cost is the report count query on every check. At scale I would cache the count per company key for a minute, or move it to a counter document updated with `$inc`. The other cost is the history query, which is already paged.

**"How do you know the rules work?"**
`tests/engine.test.js` has 13 tests. They cover a clean posting scoring zero, each major rule firing on text that should trigger it, the same rule not firing on text that should not trigger it, the pay bands, the score cap, the report cap, and flag ordering. `tests/api.node.test.js` has 17 integration tests against a real in-memory MongoDB: auth, validation, paging, ownership isolation, report deduplication, the counts-only summary, malformed JSON, unknown fields, the size limits and the JSON 404. Two more files cover configuration parsing and the logger, and `tests/rate-limit.node.test.js` checks that login returns 429 after too many attempts. 43 tests in total.

**"What is the difference between the two test files?"**
The engine tests are pure unit tests. The API tests go over real HTTP with Supertest and a real MongoDB started by `mongodb-memory-server`, so they cover the middleware chain, the error handler and the database indexes, which unit tests cannot.

**"Why is there a `syncIndexes()` in the API test setup?"**
The unique index on reports is what enforces one report per user, company and category. Mongoose builds indexes in the background when the model is first used, so the test calls `syncIndexes()` once at the start to be sure the index exists before the deduplication test runs. Without it the test would be flaky.

**"What would you add next?"**
Fetch the posting URL server-side and check the domain's registration age, add a per-user rate limit on reports, add email verification, and let users vote on whether a flag was useful so the weights can be tuned from real feedback.

**"What is the weakest part of the project?"**
The rules are phrase based, so a careful scammer can avoid them, and the pay bands are guesses. I say that in the README limitations rather than pretending the score is a verdict.

**"Why does the client have its own `api.js`?"**
So the token handling, the JSON parsing and the error message extraction live in one place. Components call `api.createCheck(body)` and catch a normal `Error` with a readable message.

**"How does the app run in production with one command?"**
`npm run build` produces `client/dist`. `app.js` checks whether that folder exists, and if it does, serves it with `express.static` plus a catch-all that returns `index.html` for any non-API path. So one Express process serves both the API and the React app.

## Things to be careful about when talking about this project

- Say the rule engine is deterministic and explainable. Do not call it AI.
- Do not claim the app checks a company automatically. The user pastes the text.
- Do not claim it is production ready. Say what the limitations are before you are asked.
- Only describe Code0 work you actually did.


## The hardening layer, in plain words

Six things were added on top of the working app. Each one is small enough to explain in a sentence.

**Config (`server/src/config.js`).** Every environment variable is read in one place, checked with a Zod schema, and frozen. If `JWT_SECRET` is missing or too short, the server stops at startup with `Invalid configuration: JWT_SECRET must be at least 16 characters` instead of crashing later when someone tries to log in. One trap worth mentioning in an interview: `z.coerce.boolean()` turns the string `"false"` into `true`, so the schema parses `"true"` and `"false"` explicitly.

**Logger (`server/src/lib/logger.js`).** About forty lines, no dependency. Each line is JSON with a time, a level, a message and any extra fields. Levels are debug, info, warn, error and silent. Warnings and errors go to stderr, everything else to stdout, which is what log collectors expect. `child()` adds fields to every line, so a request can carry its id.

**Request id and request log (`server/src/middleware/requestLogger.js`).** Every request gets a UUID (or reuses the caller's `x-request-id`), the id goes back in the response header, and one line is logged when the response finishes with the method, path, status and duration. When a user reports a problem, the id in their response header points at the exact log line.

**Rate limiting (`server/src/middleware/rateLimit.js`).** Two buckets from express-rate-limit: 10 requests per 15 minutes for login and register, which is where password guessing happens, and 300 per 15 minutes for the rest of the API. Limits are configuration, and tests switch them off so a test run does not trip them.

**Error handler (`server/src/middleware/errorHandler.js`).** Now also catches the two errors `express.json()` throws before any route runs: malformed JSON becomes a 400 and an oversized body becomes a 413. Everything else maps as before, and unexpected errors are logged with the request id and a stack, while the client only ever sees `{ "error": "Internal server error" }`.

**Lint, format, CI and Docker.** ESLint with the recommended rules plus `eqeqeq`, `prefer-const` and `no-var`; Prettier for formatting; a GitHub Actions workflow that runs lint, the format check, both test suites and the client build on every push. A two stage Dockerfile builds the React app, copies `dist` into the API image, and `docker-compose.yml` adds MongoDB with a named volume, so a reviewer can run the whole thing with one command.

## Extra interview questions about the hardening

**"Why validate configuration instead of reading process.env directly?"** Because a missing variable then fails once, at startup, with a clear message, instead of at the moment a request happens to need it. It also means the rest of the code receives typed, defaulted values, so no route has to think about `parseInt` or fallbacks.

**"Why write your own logger instead of using pino or winston?"** The requirement was one JSON line per event with a request id. That is forty lines of code I can explain completely. If the app needed transports, redaction or sampling I would use pino, and I say that rather than pretending the hand-rolled version scales.

**"What does the rate limiter not protect against?"** It is per IP and held in memory. It resets on restart, it does not coordinate across several instances, and a distributed attacker with many IPs gets many budgets. Behind a proxy you also have to set `TRUST_PROXY`, otherwise every request looks like it comes from the proxy address. A shared store such as Redis and an account based limit would be the next step.

**"How would you debug a 500 in production?"** Ask the user for the `x-request-id` in their response header, then grep the logs for it. The 500 log line carries the same id plus the message and stack, and the client never received the stack.

**"What does the CI workflow prove?"** That a fresh clone installs with `npm ci`, passes lint and the format check, passes all 43 tests, and that the client builds. It does not deploy anything, and it does not run the Docker image.
