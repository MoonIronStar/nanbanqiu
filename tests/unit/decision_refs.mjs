// 决定被取代后找出还在引用它的地方（tools/lib/decision_refs.mjs；12-31 逃逸缺陷「照旧决定建议删数据」）
import path from 'path'; import fs from 'fs'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { parseLedger, staleIds, findRefs, findDecisions } = await import(pathToFileURL(path.join(DIR, 'tools/lib/decision_refs.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const L = `# 决定台账
| 日期 | 拍板 | 决定 | 不做什么 | 来源 | 状态 |
|---|---|---|---|---|---|
| 12-28 | A | D:ta-letters 先发 TA 授权申请 | 不抓 TA | #1 | 被 D:no-letters 取代 |
| 12-29 | B | D:ta-read TA 来源程序读过原页可放行 | 不换 UA | #2123 | 生效 |
| 12-31 | C | D:no-letters 不发信，读页程序也读 TA 页面 | 不清草稿 | 对话 | 生效 |
| 01-02 | D | D:old-x 某条 | — | #3 | 作废 |
| 01-03 | D | D:old-x 又恢复了 | — | #4 | 生效 |
不是表格的行 | 12-01 |`;
const rows = parseLedger(L);
T('只认日期开头的表格行，编号和状态读对', rows.length === 5 && rows[0].ids.join() === 'ta-letters' && rows[0].superseded && !rows[1].superseded, rows);
T('已取代的编号；后来又生效的不算', staleIds(rows).join() === 'ta-letters', staleIds(rows));
const files = { 'docs/owner_todos/x.json': '{"premise":["D:ta-letters"]}', 'server/social/fetch.mjs': '// 依据 D:ta-read\n// 旧：D:ta-letters', 'docs/决定台账.md': 'D:ta-letters',
  'server/migrations/2027_x.sql': '-- D:ta-letters', 'docs/历史/a.md': 'D:ta-letters', 'docs/design/a.md': '见 D:no-letters', 'docs/design/b.png': 'D:ta-letters' };
const hit = findRefs(Object.keys(files), staleIds(rows), f => files[f]);
T('状态写「生效（取代旧行）」的是取代别人，本身现行', !parseLedger('| 12-31 | C | D:new-one 某决定 | — | 对话 | 生效（取代 12-29 方案两行） |')[0].superseded);
T('待办和代码注释里引用旧编号的都找出来，带行号', hit.map(h => `${h.file}:${h.line}`).join() === 'docs/owner_todos/x.json:1,server/social/fetch.mjs:2', hit);
T('台账、历史档、迁移、非文字文件不扫；引用现行编号不报', !hit.some(h => /决定台账|历史|migrations|png|design\/a/.test(h.file)));
T('没有已取代编号 → 一个都不报', findRefs(Object.keys(files), [], f => files[f]).length === 0);
const f = findDecisions(rows, ['TA']);
T('关键词查决定：全部匹配、最新在前（12 月早于 1 月）', f.map(r => r.date).join() === '12-31,12-29,12-28', f.map(r => r.date));
T('英文按整词：TA 不匹配 staging', findDecisions(parseLedger('| 12-01 | A | 测试库 staging 迁移 | — | #9 | 生效 |'), ['TA']).length === 0);
T('多个词都要出现', findDecisions(rows, ['ta', '原页']).map(r => r.date).join() === '12-29');
// 真实台账能解析，且现在没有引用已取代编号的地方（新 PR 引入了就红）
const real = parseLedger(fs.readFileSync(path.join(DIR, 'docs/决定台账.md'), 'utf8'));
T('真实台账能解析出行', real.length > 50, real.length);
const { execFileSync } = await import('child_process');
const all = execFileSync('git', ['ls-files'], { cwd: DIR, encoding: 'utf8' }).split('\n').filter(Boolean);
const live = findRefs(all, staleIds(real), p => { try { return fs.readFileSync(path.join(DIR, p), 'utf8') } catch { return '' } });
T('仓库里没有引用已取代决定的地方', !live.length, live.slice(0, 5));
console.log(`decision_refs: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
