// Runs one version of the shop on your own computer: node run/serve.mjs found | repaired
// MAIL_DIR=folder saves every mail there. While that folder holds a file named "refuse", the mail program refuses.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, openSite } from './site.mjs';
const site = await openSite(path.resolve(HOME, 'sites', process.argv[2] ?? 'found'), { port: Number(process.env.PORT || 0) });
const mailDir = process.env.MAIL_DIR;
if (mailDir) {
  let saved = 0;
  setInterval(() => {
    site.breakMail(fs.existsSync(path.join(mailDir, 'refuse')));
    while (saved < site.mails.length) { fs.writeFileSync(path.join(mailDir, `${String(saved + 1).padStart(3, '0')}.txt`), site.mails[saved]); saved++; }
  }, 20);
}
console.log(`${site.url}  (sign in at /wp-login.php as owner, demo-pass-1)`);
