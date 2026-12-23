// #1398 ⑤：交接 / 回帖附证据（tools/lib/say_evidence.mjs 的纯函数 annotate + 两个调用点）
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { annotate } from '../../tools/lib/say_evidence.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(x))) };
const DB = { 1383: { title: '场边照片上传', state: 'open' }, 1397: { title: '照片 JPEG 校验在 Pages 打包环境启动即崩', state: 'merged' } };
let asked = 0; const lookup = n => (asked++, DB[n] || { title: '读不到这个编号', state: '？' }), live = () => '线上证据：deploy-20261214-abc1234';
let r = annotate('修好了 #1397，#1383 还开着；再提一次 #1397', { lookup, live });
T('#编号补上标题和状态，同号只查一次', r.includes('#1397（照片 JPEG 校验在 Pages 打包环境启动…，merged）') && r.includes('#1383（场边照片上传，open）') && asked === 2, r);
T('没提上线 / 部署 → 不附线上证据', !r.includes('线上证据'), r);
T('写错的编号一眼看得出（读不到）', annotate('见 #42', { lookup, live }).includes('#42（读不到这个编号，？）'));
T('已带括号的不重复补；网址片段 / 锚点不补', annotate('#1383（已写） a/b#1383 &#1383 ##12', { lookup, live }) === '#1383（已写） a/b#1383 &#1383 ##12');
T('提到「已上线」→ 末尾附线上证据', /\n\n线上证据：deploy-/.test(annotate('一期已上线', { lookup, live })));
T('提到「部署」也附', /线上证据/.test(annotate('部署失败了', { lookup, live })));
const say = fs.readFileSync(path.join(ROOT, 'tools/pr_say.sh'), 'utf8');
T('pr_say：去重哈希在补证据之前算，补完才发', say.indexOf('KEY="nbq-say') < say.indexOf('say_evidence.mjs') && say.indexOf('say_evidence.mjs') < say.indexOf('gh api -X POST'));
T('handoff_check --draft 整段过 say_evidence', /\} \| node tools\/lib\/say_evidence\.mjs\n  exit 0/.test(fs.readFileSync(path.join(ROOT, 'tools/handoff_check.sh'), 'utf8')));
console.log(`say_evidence: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
