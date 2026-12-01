---
inclusion: always
---
# Security rules
- Secrets only via `wrangler secret put`. Never in code, `wrangler.toml`, or the frontend.
- Credit balances change only inside the Worker, with atomic conditional SQL updates.
- CVs are personal data (Egypt Law 151/2020): store the minimum, delete after 30 days, support account deletion.
- Do not log CV text, posting text or tokens.
