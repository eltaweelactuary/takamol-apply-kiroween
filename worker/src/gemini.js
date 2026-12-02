// Two-call pipeline: expert panel -> writer. JSON mode, timeout + model fallback.

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/";
export const DEFAULT_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];
const TIMEOUT_MS = 60000;

async function callJson(env, parts, { temperature, maxOutputTokens }) {
  const models = (env.GEMINI_MODELS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = models.length ? models : DEFAULT_MODELS;
  let lastError = "no_model";
  for (const model of list) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(ENDPOINT + model + ":generateContent", {
          method: "POST",
          signal: ctrl.signal,
          headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json", temperature, maxOutputTokens },
          }),
        });
        if (res.status === 401 || res.status === 403) throw Object.assign(new Error("gemini_auth"), { fatal: true });
        if (res.status === 429 || res.status >= 500) {
          lastError = `${model}:${res.status}`;
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (!res.ok) { lastError = `${model}:${res.status}`; break; }
        const body = await res.json();
        const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("");
        if (!text) { lastError = `${model}:empty`; break; }
        return { model, data: parseLoose(text) };
      } catch (e) {
        if (e.fatal) throw e;
        lastError = `${model}:${e.name === "AbortError" ? "timeout" : "error"}`;
        if (e.name === "AbortError") break; // slow model: move on, do not retry
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw Object.assign(new Error("gemini_failed"), { detail: lastError });
}

function parseLoose(text) {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) return JSON.parse(m[0]);
  throw new Error("bad_json");
}

const PANEL_PROMPT = `You are a hiring panel of three reviewers:
1. A senior recruiter who screens CVs for this exact role and region.
2. The hiring manager who will own this hire.
3. A domain expert in the job's field.

Read the JOB POSTING (text and/or images) and the CANDIDATE CV. Work only from what is written.
If the images contain several postings, use the first complete one.

Return JSON:
{
 "job": {"title": "", "company": "", "location": "", "language": "en|ar", "must_haves": [""], "nice_to_haves": [""], "keywords": [""]},
 "fit_score": 0-100,
 "fit_summary": "two sentences",
 "gaps": [{"requirement": "", "status": "missing|weak", "advice": "how to address honestly, or say it cannot be covered",
           "learn": [{"topic": "short search phrase for a course or practice that closes this gap", "kind": "course|certificate|practice", "weeks": 1}]}],
 "experts": [{"role": "Recruiter|Hiring manager|Domain expert", "verdict": "", "notes": [""]}],
 "strategy": {
   "headline": "CV headline for this job",
   "lead_with": ["CV evidence to put first, quoted from the CV"],
   "keywords_to_use": ["only keywords the CV can honestly support"],
   "cut_or_shorten": [""],
   "cover_letter_angle": ""
 }
}
Rules: never assume skills, employers, dates or numbers that the CV does not state. Keep notes short and concrete.
For each gap give 1-2 "learn" items: a short topic to search for (no URLs, no provider names), the kind, and a realistic number of weeks.`;

const WRITER_PROMPT = `You are a professional CV writer. Follow the PANEL STRATEGY to tailor the CANDIDATE CV to the JOB.

Hard rules:
- Use only facts present in the CV. Do not add employers, titles, dates, degrees, certificates, tools, languages or numbers.
- The GAPS list is for the candidate to work on. Never add a gap item (skill, language, section) to the CV unless the CV already states it.
- You may reorder, merge, shorten and rephrase. Use strong verbs and the job's keywords where the CV supports them.
- One page to two pages of content. ATS-friendly Markdown: headings, bullet points, no tables, no images.
- Cover letter: 220-320 words, addressed to the hiring team (or the named recipient), specific to this company and role, no clichés.
- Write in the posting's language (English unless the posting is Arabic).

Return JSON:
{"cv_markdown": "", "cover_letter": "", "email_subject": "", "email_body": "3-4 sentence application email"}`;

/** Runs the panel then the writer. Returns { model, panel, documents }. */
export async function generate(env, { cvText, postingText, images }) {
  const jobParts = [];
  if (postingText) jobParts.push({ text: "JOB POSTING (text):\n" + postingText });
  for (const img of images) jobParts.push({ inline_data: { mime_type: img.mimeType, data: img.data } });

  const panelRes = await callJson(env, [
    { text: PANEL_PROMPT },
    ...jobParts,
    { text: "CANDIDATE CV:\n" + cvText },
  ], { temperature: 0.2, maxOutputTokens: 6000 });

  const panel = panelRes.data;
  const writerRes = await callJson(env, [
    { text: WRITER_PROMPT },
    { text: "JOB:\n" + JSON.stringify(panel.job || {}) },
    { text: "PANEL STRATEGY:\n" + JSON.stringify(panel.strategy || {}) + "\nGAPS:\n" + JSON.stringify(panel.gaps || []) },
    { text: "CANDIDATE CV:\n" + cvText },
  ], { temperature: 0.4, maxOutputTokens: 8000 });

  return { model: writerRes.model, panel, documents: writerRes.data };
}
