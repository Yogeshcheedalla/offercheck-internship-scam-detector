# OfferCheck API Reference

Base URL: `http://localhost:4000` (or your configured `PORT`).

All JSON error responses share a consistent shape from `server/src/middleware/errorHandler.js`:

```json
{
  "error": "Message",
  "details": [{ "field": "fieldName", "message": "Reason" }]
}
```

`details` is included on `400` Zod validation failures. Unknown fields on `.strict()` schemas are rejected with `400`. Every response includes an `x-request-id` header.

Common error statuses across routes:
- `400` — Validation failed (`ZodError`), invalid JSON (`Invalid JSON body`), or invalid ObjectId (`Invalid id`)
- `401` — Missing or invalid `Authorization: Bearer <token>` header (on protected routes)
- `413` — Request body exceeds `BODY_LIMIT` (`100kb` default; `Request body is too large`)
- `429` — Rate limit exceeded (`10` auth requests / `300` API requests per `15` minutes by default)
- `500` — Unexpected error (`Internal server error`)

---

## Health

### `GET /api/health`
- **Auth:** None
- **Success (`200`):**
```json
{
  "ok": true,
  "uptimeSeconds": 42,
  "db": "up"
}
```
`db` is `"up"` when Mongoose `readyState === 1`, otherwise `"down"`.

---

## Auth

### `POST /api/auth/register`
- **Auth:** None
- **Body** (`.strict()` — unknown fields rejected):
  - `name` (string, required): trimmed, `1..80` chars
  - `email` (string, required): trimmed, lowercased, valid email
  - `password` (string, required): `8..100` chars
- **Example request:**
```json
{
  "name": "Asha",
  "email": "asha@example.com",
  "password": "password123"
}
```
- **Success (`201`):**
```json
{
  "token": "<jwt>",
  "user": { "id": "665f...", "name": "Asha", "email": "asha@example.com" }
}
```
- **Errors:** `400` (validation / invalid JSON), `409` (`Email already registered`), `413`, `429`, `500`

### `POST /api/auth/login`
- **Auth:** None
- **Body** (`.strict()`):
  - `email` (string, required): trimmed, lowercased, valid email
  - `password` (string, required): min `1` char
- **Example request:**
```json
{
  "email": "asha@example.com",
  "password": "password123"
}
```
- **Success (`200`):**
```json
{
  "token": "<jwt>",
  "user": { "id": "665f...", "name": "Asha", "email": "asha@example.com" }
}
```
- **Errors:** `400` (validation / invalid JSON), `401` (`Invalid email or password`), `413`, `429`, `500`

---

## Checks

All `/api/checks` routes require `Authorization: Bearer <token>`.

### `POST /api/checks`
- **Auth:** Bearer token required
- **Body** (`.strict()`):
  - `text` (string, required): trimmed, `20..8000` chars
  - `company` (string, optional): trimmed, max `120` chars (`""` is accepted and stored as an empty string)
  - `role` (string, optional): trimmed, max `120` chars (`""` is accepted and stored as an empty string)
  - `website` (string, optional): trimmed, max `200` chars (`""` is accepted and stored as an empty string)
  - `contactEmail` (string, optional): trimmed, valid email, max `200` chars (`""` treated as omitted)
  - `stipend` (number, optional): `0..10000000`
- **Example request:**
```json
{
  "text": "Registration fee Rs 999 required to confirm your seat. 100% placement guaranteed. WhatsApp only.",
  "company": "Global Tech Hub",
  "contactEmail": "hr.globaltech@gmail.com",
  "stipend": 90000
}
```
- **Success (`201`):** Returns the saved `Check` document with `score`, `level`, `verdict`, `flags`, input fields, and timestamps.
- **Errors:** `400`, `401`, `413`, `429`, `500`

### `GET /api/checks`
- **Auth:** Bearer token required
- **Query params:**
  - `page` (optional, positive integer, default `1`; non-numeric, `0`, or negative values return `400`)
  - `limit` (optional, positive integer, default `10`, values `> 50` clamp to `50`; non-numeric, `0`, or negative values return `400`)
- **Example request:** `GET /api/checks?page=1&limit=10`
- **Success (`200`):**
```json
{
  "items": [{ "_id": "665f...", "company": "Global Tech Hub", "score": 82, "level": "high", "verdict": "Likely a scam", "flags": [] }],
  "page": 1,
  "limit": 10,
  "total": 1
}
```
(`text` is excluded from `items` in the list response.)
- **Errors:** `400`, `401`, `429`, `500`

### `GET /api/checks/:id`
- **Auth:** Bearer token required
- **Success (`200`):** Returns the full saved `Check` document owned by the authenticated user.
- **Errors:** `400` (`Invalid id`), `401`, `404` (`Check not found`), `429`, `500`

### `DELETE /api/checks/:id`
- **Auth:** Bearer token required
- **Success (`204`):** Empty body.
- **Errors:** `400` (`Invalid id`), `401`, `404` (`Check not found`), `429`, `500`

---

## Reports

All `/api/reports` routes require `Authorization: Bearer <token>`.

### `POST /api/reports`
- **Auth:** Bearer token required
- **Body** (`.strict()`):
  - `company` (string, required): trimmed, `2..120` chars
  - `category` (string, required): one of `"asked_for_fee"`, `"fake_job"`, `"no_response"`, `"harassment"`, `"other"`
  - `details` (string, optional): trimmed, max `1000` chars
- **Example request:**
```json
{
  "company": "Shady Co",
  "category": "fake_job",
  "details": "Asked for Rs 1000 registration fee on WhatsApp"
}
```
- **Success (`201`):**
```json
{
  "id": "665f...",
  "company": "Shady Co",
  "category": "fake_job"
}
```
- **Errors:** `400` (validation / `Company name is not usable` / invalid JSON), `401`, `409` (`You already reported this company for that reason`), `413`, `429`, `500`

### `GET /api/reports/summary`
- **Auth:** Bearer token required
- **Query params:**
  - `company` (string, required): company name to normalize and summarize
- **Example request:** `GET /api/reports/summary?company=Shady%20Co`
- **Success (`200`):** Returns counts only (never reporter identities or `details` text):
```json
{
  "company": "Shady Co",
  "total": 2,
  "byCategory": {
    "fake_job": 2
  }
}
```
- **Errors:** `400` (`company query is required`), `401`, `429`, `500`
