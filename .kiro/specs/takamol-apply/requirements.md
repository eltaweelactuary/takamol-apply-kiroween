# Requirements: Takamol Apply

Takamol Apply writes a CV and cover letter tailored to one job posting, after a three-expert review (recruiter, hiring manager, domain expert) of the candidate's CV against that posting.

## Personas
- **Mona, fresh graduate (Egypt):** price-sensitive, applies to many jobs, one generic CV.
- **Karim, 4-10 years, targeting the Gulf:** time-poor, needs Gulf-recruiter-ready English documents. Primary paying persona.
- **Career centre / trainer (B2B):** many trainees, no time to review each CV. Later phase.

## User stories and acceptance criteria (EARS)

### R1. Sign-up
As a job seeker, I want to sign in with Google or an email link, so that my credits and history are tied to me.
- WHEN a user signs in, THE SYSTEM SHALL create an account record with 0 paid credits and 1 unused free trial.
- THE SYSTEM SHALL grant the free trial only to an account whose email is verified.
- IF the email domain is a known disposable-email domain, THEN THE SYSTEM SHALL refuse the free trial.

### R2. Free trial
- WHEN a verified user with an unused free trial generates an application, THE SYSTEM SHALL mark the trial used and not charge a credit.
- WHILE the daily free-trial cap (default 100) is reached, THE SYSTEM SHALL refuse new free trials and tell the user to try again tomorrow or buy a package.

### R3. Generate an application
- WHEN a user submits a job posting (text and/or up to 4 images) and a CV (text), THE SYSTEM SHALL return: fit score 0-100, top gaps, the expert panel's notes, a tailored CV, and a tailored cover letter.
- THE SYSTEM SHALL deduct exactly one credit (or the free trial) per successful generation.
- IF generation fails, THEN THE SYSTEM SHALL refund the credit or trial.
- THE SYSTEM SHALL NOT invent employers, degrees, dates, certificates or numbers that are not in the user's CV.
- IF a model times out, THEN THE SYSTEM SHALL try the next model in the fallback list.

### R4. Credits and payment
- THE SYSTEM SHALL offer: Starter 149 EGP / 5 credits / 60 days, Job Hunt 349 EGP / 15 credits / 90 days, Pro 599 EGP per month / 40 credits.
- WHEN a user submits an InstaPay transfer reference for a package, THE SYSTEM SHALL record a pending payment.
- WHEN an admin approves a pending payment, THE SYSTEM SHALL add the package credits and expiry to the user's account exactly once.
- THE SYSTEM SHALL change credit balances only on the server.

### R5. Privacy
- THE SYSTEM SHALL keep the Gemini API key only on the server.
- THE SYSTEM SHALL delete stored CV text and generated documents 30 days after creation.
- WHEN a user requests account deletion, THE SYSTEM SHALL delete their account, history and documents.
- THE SYSTEM SHALL use a paid Gemini tier so user data is not used for model training.

### R6. Export
- WHEN a generation completes, THE SYSTEM SHALL let the user copy, download a real Word file (.docx) and print to PDF.

### R7. Send from the user's Gmail
- WHEN the user enters a recipient and confirms, THE SYSTEM SHALL send the email from the user's own Gmail (scope `gmail.send` only) with the tailored CV and cover letter attached as .docx.
- THE SYSTEM SHALL keep the Gmail access token in the browser tab only and never send it to the Worker.
- THE SYSTEM SHALL limit each user to 50 sent emails per 24 hours.

### R8. Open and click tracking
- THE SYSTEM SHALL add a 1x1 image and route every link in the email body and the attached documents through the Worker.
- WHEN the image loads more than 30 s after sending, THE SYSTEM SHALL count an open. WHEN a tracked link is opened, THE SYSTEM SHALL count a click for that link and redirect only to the URL stored for that email.
- THE SYSTEM SHALL show the user each sent email with opens and clicks per link, and delete tracking data after 90 days or on account deletion.

### R9. Job search with owner approval
- WHEN a signed-in user searches for jobs, THE SYSTEM SHALL return up to 20 remote jobs from the Remotive API with title, company, location, date and a link to the original posting, and credit Remotive as the source.
- WHEN the user chooses a job, THE SYSTEM SHALL copy the posting into the application form and SHALL NOT send anything until the user reviews the documents and presses Send.
- THE SYSTEM SHALL NOT charge a credit for a search, and SHALL cache search results for 30 minutes.

### R10. Gap learning plan
- WHEN the panel lists a gap, THE SYSTEM SHALL suggest 1-2 learning topics with a kind (course, certificate, practice) and an estimated number of weeks.
- THE SYSTEM SHALL build course links as search links on known platforms (Coursera, edX, Maharah Tech, YouTube) and SHALL NOT show a course URL written by the model.
- THE SYSTEM SHALL NOT add a gap item (skill, language, section) to the tailored CV unless the CV already states it.

### R11. Approved sending from the Takamol mail domain, disclosed tracking, PDF output
- THE SYSTEM SHALL send an application only after the user presses "Approve and send" and confirms; the Worker SHALL refuse a delivery without `approved: true`.
- WHEN direct sending is configured, THE SYSTEM SHALL send from the Takamol mail domain with the user's name in the From label and the user's verified email as Reply-To, and only to the recipient registered for that send.
- WHEN direct sending is not configured, THE SYSTEM SHALL fall back to the user's own Gmail (R7).
- THE SYSTEM SHALL add a visible disclosure to every tracked email and to every tracked PDF stating that opens and link clicks are recorded.
- WHEN a document has no Arabic text, THE SYSTEM SHALL attach a text-based PDF with clickable links; Arabic documents SHALL be attached as Word.

## Out of scope for v1
Job-board scraping, B2B dashboard, card payment gateway (after company registration).
