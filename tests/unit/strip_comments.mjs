// 发布时删脚本注释（ADR 0040）：行数不变、每段能解析、语法树等价、确实变小；字符串 / 模板 / 正则里长得像注释的不动。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { loadAcorn, sameTree, stripJs, stripHtml } from '../../tools/lib/strip_comments.mjs';
const ROOT = path.resolve(process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const A = loadAcorn(), O = { ecmaVersion: 'latest', sourceType: 'script' }; T('根目录依赖里有 acorn，且是构建用的固定版本', A?.version === JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies.acorn, A?.version);
const keep = ["a='http://x//y';", 'b=`/* 样式 */ ${c} // z`;', 'd=/[/*]\\/\\//g;', 'e=f/2/g;'].join('\n');
T('字符串 / 模板 / 正则 / 除号：一个字不动', stripJs(keep, A) === keep);
T('行尾和跨行注释删掉，换行留着', stripJs('a=1; // x\n/* 1\n2 */b=2', A) === 'a=1;  \n\nb=2', stripJs('a=1; // x\n/* 1\n2 */b=2', A));
T('return 后面跨行注释：换行还在，意思不变', sameTree(A.parse('function f(){return /*\n*/1}', O), A.parse(stripJs('function f(){return /*\n*/1}', A), O)));
T('两个词之间的注释：不会粘在一起', stripJs('var/**/a', A) === 'var a');
T('语法树比较分得出不同', !sameTree(A.parse('a=1', O), A.parse('a=2', O)) && !sameTree(A.parse('/a/g', O), A.parse('/a/i', O)));
{ const w = [], bad = '<script>a=(// x\n</script>', other = '<script type="application/json">{"a":"//"}</script><script src="/x.js"></script>';
  T('解析不了的段：原文发布并报出来；带 src / type 的不碰', stripHtml(bad + other, A, m => w.push(m)) === bad + other && w.length === 1, w); }
const segs = h => [...h.matchAll(/<script\b(?![^>]*\b(?:src|type)\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
for (const f of ['南伴球_PWA.html', '南伴球_Web.html', '南伴球_后台.html']) {
  const h = fs.readFileSync(path.join(ROOT, f), 'utf8'), w = [], n = stripHtml(h, A, m => w.push(m)), a = segs(h), b = segs(n), left = [];
  T(`${f}：没有哪一段被放弃`, w.length === 0, w);
  T(`${f}：行数一致，段数一致`, h.split('\n').length === n.split('\n').length && a.length === b.length && a.every((x, i) => x.split('\n').length === b[i].split('\n').length));
  T(`${f}：每段能解析、语法树等价、没有剩下的注释`, a.every((x, i) => sameTree(A.parse(x, O), A.parse(b[i], { ...O, onComment: left }))) && left.length === 0, left.length);
  T(`${f}：变小（${Buffer.byteLength(h) >> 10} → ${Buffer.byteLength(n) >> 10} KB）`, Buffer.byteLength(n) < Buffer.byteLength(h) * .95);
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
