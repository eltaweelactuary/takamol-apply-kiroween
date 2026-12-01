// Account records, atomic credit/trial reservation, refunds, payments.

export const PACKAGES = {
  starter: { credits: 5,  amountEgp: 149, days: 60 },
  jobhunt: { credits: 15, amountEgp: 349, days: 90 },
  pro:     { credits: 40, amountEgp: 599, days: 30 },
};

// Small built-in list; extend via the DISPOSABLE_DOMAINS var (comma-separated).
const DISPOSABLE = [
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "yopmail.com", "trashmail.com", "getnada.com",
  "sharklasers.com", "dispostable.com", "maildrop.cc", "throwawaymail.com",
];

export function isDisposable(email, extra = "") {
  const domain = (email.split("@")[1] || "").toLowerCase();
  const list = DISPOSABLE.concat(
    extra.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  return list.some((d) => domain === d || domain.endsWith("." + d));
}

export const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Creates the account on first sight and keeps email/verification in sync. */
export async function upsertUser(db, user, extraDisposable) {
  const disposable = isDisposable(user.email, extraDisposable) ? 1 : 0;
  await db.prepare(
    `INSERT INTO users (uid, email, email_verified, disposable, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(uid) DO UPDATE SET
       email = excluded.email,
       email_verified = excluded.email_verified,
       disposable = excluded.disposable`
  ).bind(user.uid, user.email, user.emailVerified ? 1 : 0, disposable, Date.now()).run();
  // A trial already used by this email (e.g. before an account deletion) stays used.
  await db.prepare(
    `UPDATE users SET free_used = 1
     WHERE uid = ?1 AND free_used = 0 AND EXISTS (SELECT 1 FROM used_trials WHERE email_hash = ?2)`
  ).bind(user.uid, await emailHash(user.email)).run();
  return getAccount(db, user.uid);
}

export async function emailHash(email) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Deletes the account and its data; remembers (hashed) that the trial was used. */
export async function deleteAccount(db, uid) {
  const row = await db.prepare(`SELECT email, free_used FROM users WHERE uid = ?1`).bind(uid).first();
  const stmts = [];
  if (row && row.free_used === 1) {
    stmts.push(db.prepare(`INSERT OR IGNORE INTO used_trials (email_hash) VALUES (?1)`).bind(await emailHash(row.email)));
  }
  stmts.push(
    db.prepare(`DELETE FROM runs WHERE uid = ?1`).bind(uid),
    db.prepare(`DELETE FROM payments WHERE uid = ?1 AND status = 'pending'`).bind(uid),
    db.prepare(`DELETE FROM users WHERE uid = ?1`).bind(uid),
  );
  await db.batch(stmts);
}

export async function getAccount(db, uid) {
  const row = await db.prepare(
    `SELECT uid, email, email_verified, disposable, credits, credits_expire_at, free_used
     FROM users WHERE uid = ?1`
  ).bind(uid).first();
  if (!row) return null;
  const now = Date.now();
  const expired = row.credits_expire_at !== null && row.credits_expire_at <= now;
  return {
    email: row.email,
    credits: expired ? 0 : row.credits,
    creditsExpireAt: expired ? null : row.credits_expire_at,
    freeTrialAvailable:
      row.free_used === 0 && row.email_verified === 1 && row.disposable === 0,
  };
}

/**
 * Reserves one paid credit, else the free trial. Returns 'paid' | 'trial'.
 * Throws Error with code: no_credits | trial_cap_reached.
 */
export async function reserve(db, uid, dailyCap) {
  const now = Date.now();
  const paid = await db.prepare(
    `UPDATE users SET credits = credits - 1
     WHERE uid = ?1 AND credits > 0
       AND (credits_expire_at IS NULL OR credits_expire_at > ?2)`
  ).bind(uid, now).run();
  if (paid.meta.changes === 1) return "paid";

  const acct = await getAccount(db, uid);
  if (!acct || !acct.freeTrialAvailable) throw codeError("no_credits");

  const day = todayUtc();
  await db.prepare(
    `INSERT INTO daily_counters (day, free_runs) VALUES (?1, 0) ON CONFLICT(day) DO NOTHING`
  ).bind(day).run();
  const slot = await db.prepare(
    `UPDATE daily_counters SET free_runs = free_runs + 1 WHERE day = ?1 AND free_runs < ?2`
  ).bind(day, dailyCap).run();
  if (slot.meta.changes !== 1) throw codeError("trial_cap_reached");

  const trial = await db.prepare(
    `UPDATE users SET free_used = 1
     WHERE uid = ?1 AND free_used = 0 AND email_verified = 1 AND disposable = 0`
  ).bind(uid).run();
  if (trial.meta.changes !== 1) {
    await releaseDailySlot(db, day);
    throw codeError("no_credits");
  }
  return "trial";
}

export async function refund(db, uid, source) {
  if (source === "paid") {
    await db.prepare(`UPDATE users SET credits = credits + 1 WHERE uid = ?1`).bind(uid).run();
  } else if (source === "trial") {
    await db.prepare(`UPDATE users SET free_used = 0 WHERE uid = ?1`).bind(uid).run();
    await releaseDailySlot(db, todayUtc());
  }
}

async function releaseDailySlot(db, day) {
  await db.prepare(
    `UPDATE daily_counters SET free_runs = free_runs - 1 WHERE day = ?1 AND free_runs > 0`
  ).bind(day).run();
}

export async function createPayment(db, uid, pkg, reference) {
  const p = PACKAGES[pkg];
  if (!p) throw codeError("bad_package");
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO payments (id, uid, package, amount_egp, method, reference, status, created_at)
     VALUES (?1, ?2, ?3, ?4, 'instapay', ?5, 'pending', ?6)`
  ).bind(id, uid, pkg, p.amountEgp, reference, Date.now()).run();
  return id;
}

/** Approves a pending payment exactly once and grants its credits. */
export async function approvePayment(db, paymentId) {
  const now = Date.now();
  const pay = await db.prepare(
    `UPDATE payments SET status = 'approved', reviewed_at = ?2
     WHERE id = ?1 AND status = 'pending' RETURNING uid, package`
  ).bind(paymentId, now).first();
  if (!pay) throw codeError("payment_not_pending");
  const p = PACKAGES[pay.package];
  const expires = now + p.days * 86400000;
  // Expired leftovers are dropped; unexpired leftovers are kept and the later expiry wins.
  await db.prepare(
    `UPDATE users SET
       credits = CASE WHEN credits_expire_at IS NOT NULL AND credits_expire_at <= ?2
                      THEN ?3 ELSE credits + ?3 END,
       credits_expire_at = MAX(COALESCE(credits_expire_at, 0), ?4)
     WHERE uid = ?1`
  ).bind(pay.uid, now, p.credits, expires).run();
  return { uid: pay.uid, credits: p.credits };
}

export async function rejectPayment(db, paymentId) {
  const r = await db.prepare(
    `UPDATE payments SET status = 'rejected', reviewed_at = ?2 WHERE id = ?1 AND status = 'pending'`
  ).bind(paymentId, Date.now()).run();
  if (r.meta.changes !== 1) throw codeError("payment_not_pending");
}

export function codeError(code) {
  const e = new Error(code);
  e.code = code;
  return e;
}
