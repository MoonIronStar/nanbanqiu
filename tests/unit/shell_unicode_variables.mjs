// Locale-sensitive shell expansion regression (#1387): an unbraced variable
// immediately followed by Unicode punctuation can be parsed as a different name.
// Check every tracked shell script; this does not validate other shell semantics.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0;
const T = (name, ok, detail) => {
  ok ? pass++ : fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail ? ' ' + JSON.stringify(detail) : ''));
};
const shellFiles = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--', '*.sh'], { encoding: 'utf8' })
  .split('\0').filter(Boolean);
const unbracedUnicode = text => [...text.matchAll(/\$(?!\{)([A-Za-z_][A-Za-z0-9_]*)(?=[^\x00-\x7F])/gu)];
const violations = [];
for (const file of shellFiles) {
  const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const match of unbracedUnicode(line)) violations.push(`${file}:${index + 1}: $${match[1]}`);
  });
}
T('guard catches unbraced but accepts braced variables', unbracedUnicode('"$value）"').length === 1 && unbracedUnicode('"${value}）"').length === 0);
T('all tracked shell variables before Unicode are braced', violations.length === 0, violations);
console.log(`shell_unicode_variables: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
