---
inclusion: always
---
# Tech rules
- Backend: one Cloudflare Worker (`worker/`), plain JavaScript ES modules, no framework. Data in D1.
- Frontend: static HTML/CSS/JS on Cloudflare Pages (`web/`), Firebase Auth web SDK only.
- Free plans only. No service needs a stored card, except the Gemini paid tier that the owner manages.
- Every Gemini call: JSON response mode, 60 s timeout, fallback to the next model on timeout/429/5xx.
- Validate all input at the Worker. Return JSON errors `{ error: code, message }`.
