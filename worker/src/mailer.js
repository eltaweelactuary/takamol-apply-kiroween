// R11. Send an approved application from the Takamol mail domain (no Gmail permission needed).
// The browser builds the documents; the Worker sends them through Resend to the address that was
// registered for this send, never to an address chosen at delivery time.
import { codeError } from "./credits.js";
import { markSend } from "./tracking.js";

const RESEND = "https://api.resend.com/emails";
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_B64 = 4 * 1024 * 1024;
const ALLOWED_TYPES = /\.(pdf|docx)$/i;

export const directSendEnabled = (env) => Boolean(env.RESEND_API_KEY && env.MAIL_FROM);

/** Validates the delivery body. Exported for tests. */
export function validateDelivery(body) {
  const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 300) : "";
  const text = typeof body.text === "string" ? body.text.slice(0, 20000) : "";
  const html = typeof body.html === "string" ? body.html.slice(0, 200000) : "";
  const files = Array.isArray(body.attachments) ? body.attachments : [];
  if (!subject || !text || !html || body.approved !== true) throw codeError("bad_request");
  if (files.length > MAX_ATTACHMENTS) throw codeError("bad_request");
  const attachments = files.map((f) => {
    if (!f || typeof f.filename !== "string" || !ALLOWED_TYPES.test(f.filename) || f.filename.length > 120) throw codeError("bad_request");
    if (typeof f.content !== "string" || f.content.length > MAX_ATTACHMENT_B64 || !/^[A-Za-z0-9+/=]+$/.test(f.content)) throw codeError("bad_request");
    return { filename: f.filename.replace(/[^\w.\- ]/g, "_"), content: f.content };
  });
  return { subject, text, html, attachments };
}

/** Display name for the From header: letters, digits, spaces, dots and dashes only. */
export function senderName(name) {
  const clean = String(name || "").replace(/[^\p{L}\p{N} .\-]/gu, "").trim().slice(0, 60);
  return clean ? `${clean} via Takamol Apply` : "Takamol Apply";
}

export async function deliverSend(env, db, user, id, body) {
  if (!directSendEnabled(env)) throw codeError("direct_send_off");
  if (!user.emailVerified) throw codeError("forbidden");
  const input = validateDelivery(body);
  const row = await db.prepare(`SELECT to_email FROM sends WHERE id = ?1 AND uid = ?2 AND status = 'prepared'`)
    .bind(id, user.uid).first();
  if (!row) throw codeError("not_found");

  const res = await fetch(RESEND, {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: `${senderName(user.name)} <${env.MAIL_FROM}>`,
      to: [row.to_email],
      reply_to: user.email,
      subject: input.subject,
      text: input.text,
      html: input.html,
      attachments: input.attachments,
    }),
  });
  if (!res.ok) {
    await markSend(db, user.uid, id, false).catch(() => {});
    console.log("resend_failed", res.status);
    throw codeError("send_failed");
  }
  return markSend(db, user.uid, id, true);
}
