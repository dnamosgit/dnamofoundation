// The Dnamo FC page definitions are needed by both projects: the admin (here) edits them,
// the FC project shows them. These files must be identical in both. Run this after
// changing any of them:
//     node tools/check-shared.mjs [path to the dnamofc project]
// The FC project is the master: make the change there, then copy the file here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const other = path.resolve(process.argv[2] || path.join(here, '..', 'dnamofc'));
const SHARED = ['server/club.js', 'server/club-content.js', 'server/club-pages.js', 'server/instagram.js', 'server/video.js', 'server/valid.js', 'server/time.js', 'server/track.js', 'public/t.js'];
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

let bad = 0;
for (const f of SHARED) {
  let same = false;
  try { same = read(here, f) === read(other, f); } catch (e) { /* missing */ }
  if (!same) bad++;
  console.log((same ? 'same     ' : 'DIFFERENT ') + f);
}
if (bad) { console.log('\n' + bad + ' shared file(s) differ. Copy the FC project\'s version over this one.'); process.exit(1); }
console.log('\nAll shared files match.');
