# Design: Takamol Apply

## Architecture
```
Browser (static site, Cloudflare Pages)
  ├─ Firebase Auth (Google sign-in, email link)  -> ID token
  └─ fetch /api/* with Authorization: Bearer <ID token>
Cloudflare Worker (takamol-apply-api)
  ├─ verifies Firebase ID token (RS256, Google JWKS, aud/iss/exp)
  ├─ D1 database: users, runs, payments, daily_counters
  ├─ reserves credit -> calls Gemini -> refunds on failure
  └─ secrets: GEMINI_API_KEY ; vars: FIREBASE_PROJECT_ID, ADMIN_UIDS
Cron trigger (daily): delete runs older than 30 days
```
Why D1 instead of Firestore: the Worker owns the data directly, with no service-account key to store, and credit changes are atomic SQL updates. All services used are on free plans; the only variable cost is Gemini.

## Credit reservation (atomic)
1. `UPDATE users SET credits = credits - 1 WHERE uid = ? AND credits > 0 AND (credits_expire_at IS NULL OR credits_expire_at > now)` -> if 1 row changed, source = paid.
2. Else trial: increment the daily counter only if below the cap, then `UPDATE users SET free_used = 1 WHERE uid = ? AND free_used = 0 AND email_verified = 1 AND disposable = 0`.
3. On Gemini failure: give the credit (or trial and daily slot) back.

## Generation pipeline
1. **Panel call** (JSON): reads posting (text + images) and CV, returns job summary, fit score, gaps, three expert notes, and a writing strategy.
2. **Writer call** (JSON): follows the strategy, returns tailored CV (Markdown) and cover letter.
Model list: `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-flash-latest`; 60 s timeout per call; a timeout or 429/5xx moves to the next model.

## Data model (D1)
See `worker/schema.sql`.

## Security
- Key never in client code. CORS limited to the site origin.
- Input limits: CV ≤ 30k chars, posting text ≤ 20k chars, ≤ 4 images ≤ 4 MB each.
- Admin endpoints require the caller's uid in `ADMIN_UIDS`.
- Payment approval is idempotent (status must be `pending`).

## Brand
Takamol navy `#043361`, gold `#EBAB41`, Arabic RTL + English.
