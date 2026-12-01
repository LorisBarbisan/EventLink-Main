// ============================================================
// Write the four freelancer onboarding emails (welcome + the three
// profile/Books nudges) to HTML files, plus an index that previews each at
// phone width (375px) — so they can be eyeballed in a browser without signing
// anyone up. No DB, no network: it just renders the templates.
//
// Usage:
//   npx tsx server/scripts/preview-onboarding-emails.ts [outDir]
// Then open the printed index.html. Default outDir: ./email-previews (gitignored).
// ============================================================

import { mkdirSync, writeFileSync } from "fs";
import { join, resolve } from "path";
import {
  freelancerWelcomeEmail,
  profileNudgeEmail1,
  profileNudgeEmail2,
  profileNudgeEmail3,
} from "../api/utils/emailTemplates";

const unsubscribeUrl = "https://eventlink.one/unsubscribe?token=PREVIEW";
const firstName = "Alex";

const emails = [
  { file: "1-welcome.html", ...freelancerWelcomeEmail({ firstName, unsubscribeUrl }) },
  { file: "2-nudge-books.html", ...profileNudgeEmail1({ unsubscribeUrl }) },
  { file: "3-nudge-profile.html", ...profileNudgeEmail2({ unsubscribeUrl }) },
  { file: "4-nudge-direct.html", ...profileNudgeEmail3({ unsubscribeUrl }) },
];

const outDir = resolve(process.argv[2] || join(process.cwd(), "email-previews"));
mkdirSync(outDir, { recursive: true });

for (const e of emails) {
  writeFileSync(join(outDir, e.file), e.html, "utf8");
}

// Index: each email in a 375px-wide iframe (phone width) with its subject above,
// so the bullet lists can be checked where most of these are actually read.
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const index = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Onboarding email previews</title>
  <style>
    body { font-family: Arial, sans-serif; background:#f3f4f6; margin:0; padding:24px; color:#111827; }
    h1 { font-size:18px; }
    .row { display:flex; flex-wrap:wrap; gap:24px; align-items:flex-start; }
    .card { background:#fff; border:1px solid #e5e7eb; border-radius:8px; padding:12px; }
    .card .subj { font-weight:bold; font-size:13px; margin:0 0 8px; }
    iframe { width:375px; height:820px; border:1px solid #d1d5db; border-radius:6px; background:#fff; }
  </style>
</head>
<body>
  <h1>Freelancer onboarding emails — previewed at 375px (phone width)</h1>
  <div class="row">
    ${emails
      .map(
        (e) => `<div class="card">
      <p class="subj">${esc(e.subject)}</p>
      <iframe src="./${e.file}" title="${esc(e.file)}"></iframe>
    </div>`
      )
      .join("\n    ")}
  </div>
</body>
</html>`;
writeFileSync(join(outDir, "index.html"), index, "utf8");

console.log(`Wrote ${emails.length} email previews + index to:`);
console.log(`  ${outDir}`);
console.log(`Open: ${join(outDir, "index.html")}`);
