# Takamol Apply

**Paste a job post and your CV. A three-expert AI panel reviews your fit, then writes a tailored CV and cover letter in Arabic or English, ready to send from your own Gmail.**

Live app: **https://takamol-apply.pages.dev** · Kiroween 2026 · Category: **Frankenstein** · License: MIT

---

## The problem

Job seekers in Egypt and the Gulf send one generic CV to dozens of postings. Recruiters screen each CV in seconds, so a generic CV is filtered out. A career coach who rewrites a CV per job is out of reach for a fresh graduate. Most CV tools are English-only and invent achievements the candidate does not have.

## Who it is for

- **Fresh graduates** who apply to many jobs on a small budget.
- **Mid-career professionals targeting the Gulf** who need recruiter-ready English documents fast.

## What it does

1. **Find a job** in the built-in search (remote jobs from Remotive, open to applicants worldwide), or paste any job post as text or up to 4 screenshots.
2. **Paste your CV.**
3. **A three-expert panel reviews the fit:** a recruiter, a hiring manager and a domain expert each give notes. You get a fit score (0-100) and a gap report.
4. **A learning plan for every gap:** a topic, the kind (course, certificate, practice) and the weeks it takes, with search links to Coursera, edX, Maharah Tech and YouTube. The model never writes course URLs.
5. **You get a tailored CV and cover letter.** They only rephrase and reorder what is in your CV. Skills you lack stay in the gap report and are never added to the CV.
6. **Export:** copy, download a real Word file (.docx), or print to PDF.
7. **Approve, then send.** Nothing is sent until you press "Approve and send" and confirm. The email goes out in your name from the Takamol mail domain with replies to your own address, or from your own Gmail as a fallback. Attachments are text-based PDFs with clickable links (Word for Arabic documents).
8. **Track it, openly:** see if the email was opened and which links were clicked. Every tracked email and PDF carries a visible line telling the recipient that opens and clicks are recorded.

The interface is Arabic-first (right-to-left) with a full English version.

## The Frankenstein stitch

One app joins parts that do not usually meet:

| Part | Role |
|---|---|
| Cloudflare Pages (static HTML/CSS/JS) | Bilingual RTL/LTR frontend |
| Cloudflare Worker + D1 (SQLite) | API, atomic credit ledger, daily cleanup cron |
| Remotive public jobs API + Workers cache | Job search, cached 30 minutes |
| Firebase Auth | Google sign-in; the Worker verifies every ID token |
| Gemini (JSON mode, model fallback) | Three-expert panel and document writer |
| Hand-built OOXML + ZIP writer (`web/docx.js`) | Real .docx files built in the browser with no library |
| Resend API from the Worker | Approved sends from the Takamol mail domain, Reply-To the candidate |
| Gmail API (`gmail.send` scope only) | Fallback: sends from the user's own mailbox |
| pdf-lib in the browser (`web/pdf.js`) | Text-based PDF attachments with clickable, tracked links |
| Tracking pixel + link redirects | Open and click tracking, per email and per link |
| Android Trusted Web Activity (`android/`) | The same app as an Android package |
| InstaPay reference + admin approval | Local payment without a stored card |

## How Kiro was used

The whole app was built with Kiro, starting on 11 November 2026, inside the Kiroween submission period.

- **Spec-driven development** (`.kiro/specs/takamol-apply/`). `requirements.md` writes every behaviour as an EARS acceptance criterion (for example: "IF generation fails, THEN THE SYSTEM SHALL refund the credit or trial"). `design.md` sets the architecture, the atomic credit reservation, the generation pipeline and the D1 data model. `tasks.md` tracks the build task by task, with each task tagged to the requirement it satisfies (R1-R8).
- **Steering docs** (`.kiro/steering/`), all set to `inclusion: always`:
  - `product.md`: never invent candidate facts, never claim unmeasured outcomes, bilingual copy, pricing.
  - `tech.md`: one Worker, plain ES modules, free plans only, JSON mode with a 60 s timeout and model fallback on every Gemini call.
  - `security.md`: secrets only through `wrangler secret put`, credits change only in the Worker with atomic SQL, CVs are personal data under Egypt's Law 151/2020.
  These rules kept generated code consistent across sessions. For example, every credit change uses a conditional `UPDATE ... WHERE` so a credit cannot be spent twice.
- **Agent hooks** (`.kiro/hooks/`):
  - `worker-tests-on-save`: runs the unit tests and checks the change against requirements R2-R5.
  - `secret-scan-on-config`: scans config and frontend files for keys, emails and phone numbers before they reach this public repo.
  - `bilingual-ui-check`: flags any UI string that exists in Arabic only or English only.
- **Kiro Crew** ran the build as an agent: it wrote the spec, implemented the tasks, deployed the Worker and Pages site, and ran the live end-to-end checks in `worker/test/`.

## Run it yourself

Requirements: Node 20+, a Cloudflare account (free plan), a Firebase project with Google sign-in, and a Gemini API key.

```bash
cd worker
npm install
npx wrangler d1 create takamol-apply          # put the id in wrangler.toml
npx wrangler d1 execute takamol-apply --remote --file=schema.sql
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ADMIN_EMAILS          # comma-separated
npx wrangler secret put INSTAPAY_HANDLE
npx wrangler deploy
npm test                                       # unit tests
```

Then edit `web/config.js` (Firebase web config and your Worker URL) and deploy `web/` to Cloudflare Pages:

```bash
npx wrangler pages deploy web --project-name your-app
```

The Firebase web config in `web/config.js` identifies the project and is public by design. The Worker verifies every ID token, and all secrets live in Worker secrets.

## Repository layout

```
.kiro/       specs, steering, hooks
web/         frontend (Cloudflare Pages)
functions/   Pages function that proxies Firebase auth
worker/      API (Cloudflare Worker), D1 schema, tests
android/     Trusted Web Activity wrapper
.github/     Android build workflow
```

## Privacy

- CV text and generated documents are deleted 30 days after creation.
- Users can delete their account and all their data at any time.
- Tracking data is deleted after 90 days or on account deletion.
- CV text, posting text and tokens are never logged.

## License

MIT, see [LICENSE](LICENSE).
