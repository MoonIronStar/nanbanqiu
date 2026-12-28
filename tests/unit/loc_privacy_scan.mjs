// 定位不变量 I2（docs/定位方案.md §2）：精确坐标只在本机算距离——不进埋点、不进接口请求
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + ' ' + JSON.stringify(x || '').slice(0, 300)) };
// 调用的整段实参（按括号配对截取），里面不许出现坐标：LOC 整个对象、LOC.lat / LOC.lng、coords
const CALL = /\b(?:track|sbRpc|fetch|nbqWrite|sendBeacon|admApi|scPost)\(|\b(?:NBQ_NET|net|n)\.(?:get|post|put|patch|del)\(/g, BAD = /\bLOC\b(?!\??\.(label|source|asked))|\bcoords\b/;
const args = (s, i) => { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && !--d) return s.slice(i, j + 1) } return s.slice(i) };
const hits = s => [...s.matchAll(CALL)].map(m => args(s, m.index + m[0].length - 1)).filter(a => BAD.test(a));
T('样例：坐标进埋点会红', hits("track('x',{lat:LOC.lat})").length === 1 && hits('sbRpc("a",{p:LOC})').length === 1);
T('样例：坐标进接口层会红', hits("NBQ_NET.post('/x',{lat:LOC.lat})").length === 1 && hits('n.patch(p,{p:LOC})').length === 1);
T('样例：只带区名不红', hits("track('x',{s:LOC.label})").length === 0);
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.js$/.test(e.name)) files.push(p) } })(path.join(ROOT, 'src'));
const bad = files.flatMap(f => hits(fs.readFileSync(f, 'utf8')).map(a => path.relative(ROOT, f) + ' ' + a.slice(0, 80)));
T('src 里没有把坐标发出去的调用', files.length > 50 && bad.length === 0, bad);
console.log(`loc_privacy_scan: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
