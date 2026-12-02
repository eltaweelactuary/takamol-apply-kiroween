import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseJob, validateJobQuery } from "../src/jobs.js";

test("normaliseJob strips HTML and keeps only https links", () => {
  const j = normaliseJob({ id: 7, title: "Data Analyst", company_name: "Acme", candidate_required_location: "Worldwide",
    url: "https://remotive.com/x", description: "<p>Use <b>SQL</b> &amp; Python</p>", publication_date: "2026-11-30T10:00:00" });
  assert.equal(j.snippet, "Use SQL & Python");
  assert.equal(j.published, "2026-11-30");
  assert.equal(j.url, "https://remotive.com/x");
  assert.equal(normaliseJob({ url: "javascript:alert(1)" }).url, "");
});

test("validateJobQuery rejects too short and too long queries", () => {
  assert.throws(() => validateJobQuery(new URL("https://x/api/jobs?q=a")));
  assert.throws(() => validateJobQuery(new URL("https://x/api/jobs?q=" + "a".repeat(81))));
  assert.deepEqual(validateJobQuery(new URL("https://x/api/jobs?q=%20data%20")), { q: "data" });
});
