// Runs the real credit SQL against SQLite through a tiny D1-compatible wrapper.
// Usage: node --test test/credits.test.mjs   (Node 22.5+ for node:sqlite)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  upsertUser, getAccount, reserve, refund, createPayment, approvePayment, rejectPayment, isDisposable,
} from "../src/credits.js";

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}

const verified = { uid: "u1", email: "karim@gmail.com", emailVerified: true };

test("free trial is used once, then no_credits", async () => {
  const db = d1();
  await upsertUser(db, verified);
  assert.equal(await reserve(db, "u1", 100), "trial");
  await assert.rejects(reserve(db, "u1", 100), { code: "no_credits" });
});

test("unverified and disposable emails get no trial", async () => {
  const db = d1();
  await upsertUser(db, { uid: "u2", email: "a@gmail.com", emailVerified: false });
  await assert.rejects(reserve(db, "u2", 100), { code: "no_credits" });
  await upsertUser(db, { uid: "u3", email: "a@mailinator.com", emailVerified: true });
  await assert.rejects(reserve(db, "u3", 100), { code: "no_credits" });
  assert.equal(isDisposable("x@sub.yopmail.com"), true);
});

test("daily trial cap is enforced and released on refund", async () => {
  const db = d1();
  await upsertUser(db, verified);
  await upsertUser(db, { uid: "u4", email: "b@gmail.com", emailVerified: true });
  assert.equal(await reserve(db, "u1", 1), "trial");
  await assert.rejects(reserve(db, "u4", 1), { code: "trial_cap_reached" });
  await refund(db, "u1", "trial");
  assert.equal((await getAccount(db, "u1")).freeTrialAvailable, true);
  assert.equal(await reserve(db, "u4", 1), "trial");
});

test("paid credits are used before the trial and refunded on failure", async () => {
  const db = d1();
  await upsertUser(db, verified);
  const pay = await createPayment(db, "u1", "starter", "IPN-12345");
  await approvePayment(db, pay);
  assert.equal((await getAccount(db, "u1")).credits, 5);
  assert.equal(await reserve(db, "u1", 100), "paid");
  assert.equal((await getAccount(db, "u1")).credits, 4);
  await refund(db, "u1", "paid");
  assert.equal((await getAccount(db, "u1")).credits, 5);
  assert.equal((await getAccount(db, "u1")).freeTrialAvailable, true);
});

test("a payment is approved only once", async () => {
  const db = d1();
  await upsertUser(db, verified);
  const pay = await createPayment(db, "u1", "jobhunt", "IPN-999");
  await approvePayment(db, pay);
  await assert.rejects(approvePayment(db, pay), { code: "payment_not_pending" });
  await assert.rejects(rejectPayment(db, pay), { code: "payment_not_pending" });
  assert.equal((await getAccount(db, "u1")).credits, 15);
});

test("expired credits do not count and are replaced on a new purchase", async () => {
  const db = d1();
  await upsertUser(db, verified);
  await db.prepare("UPDATE users SET credits = 3, credits_expire_at = ?1 WHERE uid = 'u1'").bind(Date.now() - 1000).run();
  assert.equal((await getAccount(db, "u1")).credits, 0);
  assert.equal(await reserve(db, "u1", 100), "trial");
  const pay = await createPayment(db, "u1", "starter", "IPN-777");
  await approvePayment(db, pay);
  assert.equal((await getAccount(db, "u1")).credits, 5);
});

test("unknown package is rejected", async () => {
  const db = d1();
  await upsertUser(db, verified);
  await assert.rejects(createPayment(db, "u1", "gold", "x1234"), { code: "bad_package" });
});

test("deleting the account and rejoining does not give a second trial", async () => {
  const { deleteAccount } = await import("../src/credits.js");
  const db = d1();
  await upsertUser(db, verified);
  assert.equal(await reserve(db, "u1", 100), "trial");
  await deleteAccount(db, "u1");
  assert.equal(await getAccount(db, "u1"), null);
  await upsertUser(db, { ...verified, email: "KARIM@gmail.com" });
  assert.equal((await getAccount(db, "u1")).freeTrialAvailable, false);
  await assert.rejects(reserve(db, "u1", 100), { code: "no_credits" });
});

test("deleting an account that never used the trial keeps no record", async () => {
  const { deleteAccount } = await import("../src/credits.js");
  const db = d1();
  await upsertUser(db, verified);
  await deleteAccount(db, "u1");
  await upsertUser(db, verified);
  assert.equal((await getAccount(db, "u1")).freeTrialAvailable, true);
});
