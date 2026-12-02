import { verifyIdToken } from "./auth.js";
import {
  PACKAGES, upsertUser, getAccount, reserve, refund,
  createPayment, approvePayment, rejectPayment, deleteAccount, codeError,
} from "./credits.js";
import { generate } from "./gemini.js";
import { prepareSend, markSend, listSends, handleTrackingHit, cleanupSends, deleteSends } from "./tracking.js";
import { validateJobQuery, searchJobs } from "./jobs.js";
import { deliverSend, directSendEnabled } from "./mailer.js";

const LIMITS = { cvChars: 30000, postingChars: 20000, images: 4, imageBytes: 4 * 1024 * 1024 };
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const RETENTION_MS = 30 * 86400000;

const STATUS = {
  unauthorized: 401, forbidden: 403, no_credits: 402, trial_cap_reached: 429,
  bad_request: 400, bad_package: 400, payment_not_pending: 409, not_found: 404,
  gemini_failed: 502, gemini_auth: 500, send_cap_reached: 429, upstream_error: 502,
  direct_send_off: 503, send_failed: 502,
};

function cors(env) {
  return {
    "access-control-allow-origin": env.ALLOWED_ORIGIN || "",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
    "vary": "origin",
  };
}

function json(env, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...cors(env) },
  });
}

async function readJson(request, maxBytes = 20 * 1024 * 1024) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > maxBytes) throw codeError("bad_request");
  try { return await request.json(); } catch { throw codeError("bad_request"); }
}

function validateGenerate(body) {
  const cvText = typeof body.cvText === "string" ? body.cvText.trim() : "";
  const postingText = typeof body.postingText === "string" ? body.postingText.trim() : "";
  const images = Array.isArray(body.images) ? body.images : [];
  if (cvText.length < 200 || cvText.length > LIMITS.cvChars) throw codeError("bad_request");
  if (postingText.length > LIMITS.postingChars) throw codeError("bad_request");
  if (!postingText && images.length === 0) throw codeError("bad_request");
  if (images.length > LIMITS.images) throw codeError("bad_request");
  const clean = images.map((img) => {
    if (!img || !IMAGE_TYPES.includes(img.mimeType) || typeof img.data !== "string") throw codeError("bad_request");
    if (img.data.length * 0.75 > LIMITS.imageBytes || !/^[A-Za-z0-9+/=]+$/.test(img.data)) throw codeError("bad_request");
    return { mimeType: img.mimeType, data: img.data };
  });
  return { cvText, postingText, images: clean };
}

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
  if (url.pathname === "/api/health") return json(env, 200, { ok: true });
  if (url.pathname.startsWith("/t/") && request.method === "GET") {
    const hit = await handleTrackingHit(request, env, ctx);
    if (hit) return hit;
  }
  if (url.pathname === "/api/packages") {
    return json(env, 200, { packages: PACKAGES, instapay: env.INSTAPAY_HANDLE || "", geminiTier: env.GEMINI_TIER || "paid", directSend: directSendEnabled(env) });
  }

  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const user = await verifyIdToken(token, env.FIREBASE_PROJECT_ID);
  const db = env.DB;
  const isAdmin = user.emailVerified &&
    (env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).includes(user.email);

  // GET /api/me — account, balance, last runs
  if (url.pathname === "/api/me" && request.method === "GET") {
    const account = await upsertUser(db, user, env.DISPOSABLE_DOMAINS || "");
    const runs = await db.prepare(
      `SELECT id, source, status, fit_score, job_title, company, created_at
       FROM runs WHERE uid = ?1 ORDER BY created_at DESC LIMIT 20`
    ).bind(user.uid).all();
    return json(env, 200, { account, runs: runs.results, isAdmin });
  }

  // GET /api/jobs?q= — remote job search (signed-in users only, no credit used)
  if (url.pathname === "/api/jobs" && request.method === "GET") {
    return json(env, 200, { jobs: await searchJobs(validateJobQuery(url), ctx) });
  }

  // POST /api/generate — reserve, run the pipeline, refund on failure
  if (url.pathname === "/api/generate" && request.method === "POST") {
    const input = validateGenerate(await readJson(request));
    await upsertUser(db, user, env.DISPOSABLE_DOMAINS || "");
    const source = await reserve(db, user.uid, Number(env.DAILY_FREE_CAP || 100));
    const id = crypto.randomUUID();
    try {
      const out = await generate(env, input);
      await db.prepare(
        `INSERT INTO runs (id, uid, source, status, model, fit_score, job_title, company, result_json, created_at)
         VALUES (?1, ?2, ?3, 'ok', ?4, ?5, ?6, ?7, ?8, ?9)`
      ).bind(
        id, user.uid, source, out.model,
        Number.isFinite(out.panel.fit_score) ? Math.round(out.panel.fit_score) : null,
        String(out.panel.job?.title || "").slice(0, 200),
        String(out.panel.job?.company || "").slice(0, 200),
        JSON.stringify({ panel: out.panel, documents: out.documents }),
        Date.now()
      ).run();
      return json(env, 200, { id, source, panel: out.panel, documents: out.documents, account: await getAccount(db, user.uid) });
    } catch (e) {
      await refund(db, user.uid, source);
      await db.prepare(
        `INSERT INTO runs (id, uid, source, status, created_at) VALUES (?1, ?2, ?3, 'failed', ?4)`
      ).bind(id, user.uid, source, Date.now()).run();
      console.log("generate_failed", e.message, e.detail || "");
      throw codeError(e.message === "gemini_auth" ? "gemini_auth" : "gemini_failed");
    }
  }

  // GET /api/runs/:id — a stored result (owner only)
  const runMatch = url.pathname.match(/^\/api\/runs\/([0-9a-f-]{36})$/);
  if (runMatch && request.method === "GET") {
    const row = await db.prepare(`SELECT result_json, created_at FROM runs WHERE id = ?1 AND uid = ?2 AND status = 'ok'`)
      .bind(runMatch[1], user.uid).first();
    if (!row || !row.result_json) throw codeError("not_found");
    return json(env, 200, { ...JSON.parse(row.result_json), createdAt: row.created_at });
  }

  // POST /api/payments — InstaPay transfer reference for a package
  if (url.pathname === "/api/payments" && request.method === "POST") {
    const body = await readJson(request, 10000);
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    if (reference.length < 4 || reference.length > 100) throw codeError("bad_request");
    await upsertUser(db, user, env.DISPOSABLE_DOMAINS || "");
    const pending = await db.prepare(`SELECT COUNT(*) AS n FROM payments WHERE uid = ?1 AND status = 'pending'`)
      .bind(user.uid).first();
    if (pending.n >= 3) throw codeError("bad_request");
    const id = await createPayment(db, user.uid, body.package, reference);
    return json(env, 201, { id, status: "pending" });
  }

  // Sent-email tracking
  if (url.pathname === "/api/sends" && request.method === "POST") {
    return json(env, 201, await prepareSend(db, user.uid, await readJson(request, 20000), url.origin));
  }
  if (url.pathname === "/api/sends" && request.method === "GET") {
    return json(env, 200, { sends: await listSends(db, user.uid) });
  }
  const deliverMatch = url.pathname.match(/^\/api\/sends\/([0-9a-f-]{36})\/deliver$/);
  if (deliverMatch && request.method === "POST") {
    return json(env, 200, await deliverSend(env, db, user, deliverMatch[1], await readJson(request, 12 * 1024 * 1024)));
  }
  const sendMatch = url.pathname.match(/^\/api\/sends\/([0-9a-f-]{36})\/result$/);
  if (sendMatch && request.method === "POST") {
    const body = await readJson(request, 1000);
    return json(env, 200, await markSend(db, user.uid, sendMatch[1], body.ok === true));
  }

  // DELETE /api/me — delete account and all data
  if (url.pathname === "/api/me" && request.method === "DELETE") {
    await deleteSends(db, user.uid);
    await deleteAccount(db, user.uid);
    return json(env, 200, { deleted: true });
  }

  // Admin
  if (url.pathname.startsWith("/api/admin/")) {
    if (!isAdmin) throw codeError("forbidden");
    if (url.pathname === "/api/admin/payments" && request.method === "GET") {
      const rows = await db.prepare(
        `SELECT p.id, p.package, p.amount_egp, p.reference, p.created_at, u.email
         FROM payments p JOIN users u ON u.uid = p.uid
         WHERE p.status = 'pending' ORDER BY p.created_at`
      ).all();
      return json(env, 200, { payments: rows.results });
    }
    const m = url.pathname.match(/^\/api\/admin\/payments\/([0-9a-f-]{36})\/(approve|reject)$/);
    if (m && request.method === "POST") {
      if (m[2] === "approve") return json(env, 200, await approvePayment(db, m[1]));
      await rejectPayment(db, m[1]);
      return json(env, 200, { rejected: true });
    }
  }

  throw codeError("not_found");
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx);
    } catch (e) {
      const code = e.code || (e.message === "unauthorized" ? "unauthorized" : "server_error");
      if (code === "server_error") console.log("server_error", e.message);
      return json(env, STATUS[code] || 500, { error: code });
    }
  },

  // Daily: drop stored documents after 30 days (R5).
  async scheduled(event, env, ctx) {
    const cutoff = Date.now() - RETENTION_MS;
    await env.DB.prepare(`UPDATE runs SET result_json = NULL WHERE created_at < ?1 AND result_json IS NOT NULL`)
      .bind(cutoff).run();
    await env.DB.prepare(`DELETE FROM daily_counters WHERE day < ?1`)
      .bind(new Date(cutoff).toISOString().slice(0, 10)).run();
    await cleanupSends(env.DB);
  },
};
