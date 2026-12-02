// Job search (R9): remote jobs from the public Remotive API, normalised and cached for 30 minutes.
// Remotive's terms ask for a link back to the original posting and credit to Remotive; the UI shows both.

import { codeError } from "./credits.js";

const REMOTIVE = "https://remotive.com/api/remote-jobs";
const CACHE_SECONDS = 1800;

const strip = (html) => String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

/** Validates the query. Returns { q } or throws Error('bad_request'). */
export function validateJobQuery(url) {
  const q = (url.searchParams.get("q") || "").trim();
  if (q.length < 2 || q.length > 80) throw codeError("bad_request");
  return { q };
}

/** Maps one Remotive job to our shape. Exported for tests. */
export function normaliseJob(j) {
  const text = strip(j.description);
  return {
    id: String(j.id),
    title: String(j.title || "").slice(0, 160),
    company: String(j.company_name || "").slice(0, 120),
    location: String(j.candidate_required_location || "Remote").slice(0, 120),
    type: String(j.job_type || ""),
    published: String(j.publication_date || "").slice(0, 10),
    url: /^https:\/\//.test(j.url || "") ? j.url : "",
    source: "Remotive",
    snippet: text.slice(0, 280),
    posting: text.slice(0, 6000),
  };
}

export async function searchJobs({ q }, ctx) {
  const api = `${REMOTIVE}?search=${encodeURIComponent(q)}&limit=30`;
  const cache = caches.default;
  const key = new Request(api);
  let res = await cache.match(key);
  if (!res) {
    const upstream = await fetch(api, { headers: { "user-agent": "TakamolApply/1.0 (+https://takamol-apply.pages.dev)" } });
    if (!upstream.ok) throw codeError("upstream_error");
    res = new Response(upstream.body, { headers: { "content-type": "application/json", "cache-control": `max-age=${CACHE_SECONDS}` } });
    ctx.waitUntil(cache.put(key, res.clone()));
  }
  const body = await res.json();
  return (body.jobs || []).map(normaliseJob).filter((j) => j.url && j.title).slice(0, 20);
}
