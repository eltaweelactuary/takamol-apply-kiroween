import assert from "node:assert/strict";
import { test } from "node:test";
import { validateDelivery, senderName, directSendEnabled } from "../src/mailer.js";

const ok = { approved: true, subject: "Application", text: "Hi", html: "<p>Hi</p>", attachments: [{ filename: "CV.pdf", content: "QUJD" }] };

test("delivery needs explicit approval", () => {
  assert.throws(() => validateDelivery({ ...ok, approved: false }));
  assert.throws(() => validateDelivery({ ...ok, approved: "yes" }));
  assert.equal(validateDelivery(ok).attachments.length, 1);
});

test("delivery only accepts pdf/docx attachments, at most 3", () => {
  assert.throws(() => validateDelivery({ ...ok, attachments: [{ filename: "x.exe", content: "QUJD" }] }));
  assert.throws(() => validateDelivery({ ...ok, attachments: Array(4).fill(ok.attachments[0]) }));
});

test("sender name is sanitised and labelled", () => {
  assert.equal(senderName("Mona <evil@x.com>"), "Mona evilx.com via Takamol Apply");
  assert.equal(senderName(""), "Takamol Apply");
});

test("direct send is off without key and sender", () => {
  assert.equal(directSendEnabled({}), false);
  assert.equal(directSendEnabled({ RESEND_API_KEY: "k", MAIL_FROM: "apply@send.takamol.uk" }), true);
});
