// ADR 模板「守它的测试」栏（#1166 第 5 条）：模板有这一栏；0027 起的 ADR 都有这一栏且写了内容（之前的不追溯）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'docs/adr');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const FROM = 27, H = /^## 守它的测试[ \t]*$/m;
// 这一栏下面（到下一个 ## 为止）有没有实质内容：至少一行列表或一段文字
export function guardBody(md) {
  const m = H.exec(md); if (!m) return null;
  const rest = md.slice(m.index + m[0].length); const end = rest.search(/^## /m);
  return (end < 0 ? rest : rest.slice(0, end)).trim();
}
const tpl = fs.readFileSync(path.join(DIR, '0000-模板.md'), 'utf8');
T('模板有「## 守它的测试」一栏', guardBody(tpl) !== null);
T('模板这一栏在「决定」之后、「否决的方案」之前', tpl.indexOf('## 决定') < tpl.search(H) && tpl.search(H) < tpl.indexOf('## 否决的方案'));
T('判定函数：空栏算没写', guardBody('## 守它的测试\n\n## 否决的方案\n') === '' && guardBody('# x\n## 决定\n') === null);
const late = fs.readdirSync(DIR).filter(f => /^\d{4}-.*\.md$/.test(f) && +f.slice(0, 4) >= FROM);
for (const f of late) {
  const b = guardBody(fs.readFileSync(path.join(DIR, f), 'utf8'));
  T(`${f} 有「守它的测试」且写了内容`, !!b && !/^-\s*决定 \d+ →（`tests\/…`）断言：…$/m.test(b), b === null ? '缺这一栏' : '只有模板占位');
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
