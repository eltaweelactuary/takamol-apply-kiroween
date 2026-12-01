// Open pixel + click redirects for application emails sent from the user's own Gmail.
import { codeError } from "./credits.js";

const SEND_RETENTION_MS = 90 * 86400000;
const OPEN_GRACE_MS = 30000; // ignore image loads in the first 30 s (sender's own Sent view)
const MAX_LINKS = 20;
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const isEmail = (s) => typeof s === "string" && s.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(s);

function cleanLinks(links) {
  if (!Array.isArray(links) || links.length > MAX_LINKS) throw codeError("bad_request");
  return links.map((u) => {
    if (typeof u !== "string" || u.length > 500) throw codeError("bad_request");
    let url;
    try { url = new URL(u); } catch { throw codeError("bad_request"); }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw codeError("bad_request");
    return url.toString();
  });
}

/** POST /api/sends — register an email before it is sent; returns tracking URLs. */
export async function prepareSend(db, uid, body, origin) {
  const to = typeof body.to === "string" ? body.to.trim() : "";
  if (!isEmail(to)) throw codeError("bad_request");
  const subject = typeof body.subject === "string" ? body.subject.slice(0, 300) : "";
  const links = cleanLinks(body.links || []);
  let runId = null;
  if (body.runId) {
    const run = await db.prepare(`SELECT id FROM runs WHERE id = ?1 AND uid = ?2`).bind(String(body.runId), uid).first();
    if (!run) throw codeError("not_found");
    runId = run.id;
  }
  const recent = await db.prepare(`SELECT COUNT(*) AS n FROM sends WHERE uid = ?1 AND created_at > ?2`)
    .bind(uid, Date.now() - 86400000).first();
  if (recent.n >= 50) throw codeError("send_cap_reached");

  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO sends (id, uid, run_id, to_email, subject, links_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
  ).bind(id, uid, runId, to, subject, JSON.stringify(links), Date.now()).run();
  return {
    id,
    pixel: `${origin}/t/o/${id}.gif`,
    links: links.map((_, i) => `${origin}/t/c/${id}/${i}`),
  };
}

/** POST /api/sends/:id/result — the browser reports whether Gmail accepted the message. */
export async function markSend(db, uid, id, ok) {
  const r = await db.prepare(
    `UPDATE sends SET status = ?1, sent_at = ?2 WHERE id = ?3 AND uid = ?4 AND status = 'prepared'`
  ).bind(ok ? "sent" : "failed", ok ? Date.now() : null, id, uid).run();
  if (!r.meta.changes) throw codeError("not_found");
  return { id, status: ok ? "sent" : "failed" };
}

/** GET /api/sends — the user's sent emails with opens and clicks per link. */
export async function listSends(db, uid) {
  const rows = (await db.prepare(
    `SELECT s.id, s.run_id, s.to_email, s.subject, s.links_json, s.status, s.sent_at, s.created_at,
            s.open_count, s.first_open_at, s.last_open_at, s.click_count, s.last_click_at,
            r.job_title, r.company
     FROM sends s LEFT JOIN runs r ON r.id = s.run_id
     WHERE s.uid = ?1 AND s.status = 'sent' ORDER BY s.created_at DESC LIMIT 50`
  ).bind(uid).all()).results;
  if (!rows.length) return [];
  const clicks = (await db.prepare(
    `SELECT c.send_id, c.link_index, COUNT(*) AS n, MAX(c.at) AS last_at
     FROM send_clicks c JOIN sends s ON s.id = c.send_id
     WHERE s.uid = ?1 GROUP BY c.send_id, c.link_index`
  ).bind(uid).all()).results;
  return rows.map(({ links_json, ...s }) => {
    const links = JSON.parse(links_json || "[]");
    return {
      ...s,
      links: links.map((url, i) => {
        const c = clicks.find((x) => x.send_id === s.id && x.link_index === i);
        return { url, clicks: c ? c.n : 0, lastAt: c ? c.last_at : null };
      }),
    };
  });
}

/** Public tracking routes: /t/o/:id.gif and /t/c/:id/:n. Returns null if the path is not a tracking path. */
export async function handleTrackingHit(request, env, ctx) {
  const path = new URL(request.url).pathname;
  const open = path.match(new RegExp(`^/t/o/(${UUID})\\.gif$`));
  if (open) {
    const now = Date.now();
    ctx.waitUntil(env.DB.prepare(
      `UPDATE sends SET open_count = open_count + 1, first_open_at = COALESCE(first_open_at, ?1), last_open_at = ?1
       WHERE id = ?2 AND status = 'sent' AND sent_at < ?3`
    ).bind(now, open[1], now - OPEN_GRACE_MS).run());
    return new Response(GIF, {
      headers: { "content-type": "image/gif", "cache-control": "no-store, no-cache, must-revalidate, max-age=0" },
    });
  }
  const click = path.match(new RegExp(`^/t/c/(${UUID})/(\\d{1,2})$`));
  if (click) {
    const row = await env.DB.prepare(`SELECT links_json, status FROM sends WHERE id = ?1`).bind(click[1]).first();
    const links = row ? JSON.parse(row.links_json || "[]") : [];
    const target = links[Number(click[2])];
    // Only redirect to a URL stored for this email: no open redirect.
    if (!target) return new Response("Link not found", { status: 404 });
    if (row.status === "sent") {
      const now = Date.now();
      ctx.waitUntil(env.DB.batch([
        env.DB.prepare(`INSERT INTO send_clicks (send_id, link_index, at) VALUES (?1, ?2, ?3)`).bind(click[1], Number(click[2]), now),
        env.DB.prepare(`UPDATE sends SET click_count = click_count + 1, last_click_at = ?1 WHERE id = ?2`).bind(now, click[1]),
      ]));
    }
    return Response.redirect(target, 302);
  }
  return null;
}

/** Daily cleanup: tracking data older than 90 days, and sends that never went out. */
export async function cleanupSends(db) {
  const cutoff = Date.now() - SEND_RETENTION_MS;
  await db.batch([
    db.prepare(`DELETE FROM send_clicks WHERE send_id IN (SELECT id FROM sends WHERE created_at < ?1)`).bind(cutoff),
    db.prepare(`DELETE FROM sends WHERE created_at < ?1`).bind(cutoff),
    db.prepare(`DELETE FROM sends WHERE status = 'prepared' AND created_at < ?1`).bind(Date.now() - 86400000),
  ]);
}

/** Account deletion. */
export async function deleteSends(db, uid) {
  await db.batch([
    db.prepare(`DELETE FROM send_clicks WHERE send_id IN (SELECT id FROM sends WHERE uid = ?1)`).bind(uid),
    db.prepare(`DELETE FROM sends WHERE uid = ?1`).bind(uid),
  ]);
}
