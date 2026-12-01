// Builds sample .docx files with the browser module so they can be opened and checked.
import { writeFileSync } from "node:fs";
import { markdownToDocx } from "../../web/docx.js";

const out = process.argv[2] || ".";
const md = `# Mona Hassan
Data Analyst · Cairo · mona@example.com · linkedin.com/in/mona-test · https://mona.dev

## Experience
### Data Analyst, Nile Retail (2022-2025)
- Built weekly **Power BI** dashboards for 40 stores
- Automated Excel reports with Python & pandas <fast>
---
## ملخص
محللة بيانات بخبرة في **SQL** و Power BI`;

const linkMap = { "https://mona.dev": "https://example.org/t/c/abc/1" };
const blob = markdownToDocx(md, { title: "CV", linkMap });
writeFileSync(out + "/sample_cv.docx", Buffer.from(await blob.arrayBuffer()));
console.log("wrote", out + "/sample_cv.docx", blob.size, "bytes", blob.type);
