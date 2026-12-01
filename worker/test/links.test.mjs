// Which strings become links (and get tracked).
import assert from "node:assert/strict";
import { URL_RE } from "../../web/docx.js";

const find = (s) => s.match(URL_RE) || [];
assert.deepEqual(find("see https://mona.dev/work."), ["https://mona.dev/work"]);
assert.deepEqual(find("www.takamol.uk, then"), ["www.takamol.uk"]);
assert.deepEqual(find("linkedin.com/in/mona-test · github.com/mona"), ["linkedin.com/in/mona-test", "github.com/mona"]);
assert.deepEqual(find("mail mona@example.com now"), []);
assert.deepEqual(find("ASP.NET and Node.js, e.g. Vue.js"), []);
assert.deepEqual(find("(https://x.io/a)"), ["https://x.io/a"]);
console.log("links.test: all passed");
