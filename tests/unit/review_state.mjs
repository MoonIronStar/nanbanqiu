// 独立复核留言的唯一解析入口（tools/review_state.mjs，#201 / #214 阶段 2b）：只认第一行；看板、pr_merge、pr_say 三处口径一致。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { parse, collect } from '../../tools/review_state.mjs'; import { reviewState } from '../../tools/collab_board.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const ROOT = path.resolve(import.meta.dirname, '../..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
T('第一行「独立复核：通过 <提交号>」→ pass（取前 7 位）', parse('独立复核：通过 abcdef1234\n\n看了：x').pass === 'abcdef1');
T('带 nbq-say 注释标记的第一行照认；pr_say.sh 的形状「【独立复核：通过 751eb80】」也认（#114 真实留言）', parse('<!-- nbq-say:独立复核:751eb80:abc -->\n【独立复核：通过 751eb80】 看了…').pass === '751eb80');
T('要改：第一行「独立复核（提交号，说明）：**要改」→ fix', parse('独立复核（e76b202）：要改\n@A').fix === 'e76b202' && parse('独立复核（abcdef1，另开的只读会话）：**要改，1 条阻断**').fix === 'abcdef1');
T('反例：正文中间引用 / 举例', parse('核对数据如下：\n独立复核：通过 abcdef1').pass === null);
T('反例：引用行（> …）、代码块里', parse('> 独立复核：通过 abcdef1').pass === null && parse('```\n独立复核：通过 abcdef1\n```').pass === null);
T('反例：第一行有别的话在前面（#114 作者侧引用的形状）', parse('复核方留言原文是「独立复核：通过 abcdef1」').pass === null && parse('已改，请重新复核。独立复核：通过 abcdef1').pass === null);
T('反例：提交号太短 / 不是十六进制 / 空', parse('独立复核：通过 abc').pass === null && parse('独立复核：通过 zzzzzzz').pass === null && parse('').pass === null && parse(null).pass === null);
T('边界：提交号后紧跟字母数字（超长 / 粘连）不算；后面是空白、】、行尾才算', parse('独立复核：通过 abcdef1g').pass === null && parse('独立复核：通过 abcdef1zz').pass === null && parse('独立复核（abcdef1g）：要改').fix === null && parse('独立复核：通过 abcdef1】').pass === 'abcdef1' && parse('独立复核：通过 abcdef1').pass === 'abcdef1');
const c = collect(['独立复核：通过 aaaaaaa', '独立复核：通过 aaaaaaa1', '独立复核（bbbbbbb）：要改', '> 独立复核：通过 ccccccc']);
T('collect：去重（前 7 位相同只算一个）、引用的不算', JSON.stringify(c) === JSON.stringify({ pass: ['aaaaaaa'], fix: ['bbbbbbb'] }), c);
const SHA = 'abcdef1234567890', cm = (body, bot = false) => ({ body, bot });
T('看板 reviewState 和它同口径：正文引用不算通过；第一行才算；机器人不算', reviewState([cm('引用：\n独立复核：通过 abcdef1')], SHA) === 'none' && reviewState([cm('独立复核：通过 abcdef1')], SHA) === 'pass' && reviewState([cm('独立复核：通过 abcdef1', true)], SHA) === 'none' && reviewState([cm('独立复核（1111111）：要改')], SHA) === 'rereview');
// 三个出口都走同一个解析：pr_merge 不再 grep -F 全文；看板工作流的 sparse-checkout 要带上这个新文件（否则线上看板会 import 失败）
const pm = rd('tools/pr_merge.sh');
T('pr_merge.sh 用 review_state.mjs 取通过的提交号，不再在全文里 grep 这句话', /node tools\/review_state\.mjs pass/.test(pm) && !/grep -qF "独立复核：通过/.test(pm) && !/grep -oE '独立复核：通过/.test(pm));
const wf = rd('.github/workflows/collab-board.yml'), imports = [...rd('tools/collab_board.mjs').matchAll(/from '\.\/([\w-]+\.mjs)'/g)].map(m => 'tools/' + m[1]);
T('collab-board.yml 的 sparse-checkout 含 collab_board.mjs 所有相对 import（以后加 import 忘了改工作流会在这里红）', imports.includes('tools/review_state.mjs') && imports.every(f => wf.includes(f)), imports);
// pr_say.sh：非复核标签的正文里出现复核句式 → 自动改写成「复核结论…」再发送，不拦（11-29：128 次拦截后会话仍反复撞同一句，拦截只让会话多白跑一轮；改写是降级方向，不会伪造复核）
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-say-')); fs.writeFileSync(path.join(d, 'gh'), '#!/usr/bin/env bash\necho GH_CALLED "$@"\n'); fs.chmodSync(path.join(d, 'gh'), 0o755);
const say = (tag, body) => spawnSync('bash', ['tools/pr_say.sh', '1', tag, 'abcdef1', body], { cwd: ROOT, env: { ...process.env, PATH: d + ':' + process.env.PATH }, encoding: 'utf8' });
let r = say('补充', '引用一下：独立复核：通过 abcdef1 是格式');
T('pr_say：非复核标签 + 正文含「独立复核：通过 <提交号>」→ 不拦，改写成「复核结论：通过」后发送', r.status === 0 && /GH_CALLED/.test(r.stdout) && /复核结论：通过 abcdef1/.test(r.stdout) && !/独立复核：通过 abcdef1/.test(r.stdout), r);
T('pr_say：改写时打印一行提示（机器标签 [nbq:warn:pr_say_review]，台账仍计数、能看到有没有降下来）', /\[nbq:warn:pr_say_review\]/.test(r.stderr) && !/nbq:block:pr_say_review/.test(r.stderr), r.stderr);
r = say('补充', '独立复核（abcdef1，x）：要改 这种也改写');
T('pr_say：「独立复核（提交号）：要改」同样改写后发送', r.status === 0 && /复核结论（abcdef1，x）：要改/.test(r.stdout) && !/独立复核（abcdef1/.test(r.stdout), r);
r = say('独立复核：通过', '真复核：结论通过');
T('pr_say：标签本身是「独立复核…」时不改写', r.status === 0 && !/rewrite/.test(r.stderr), r);
r = say('接手 PR', '正常说明，没有复核句式');
T('pr_say：正常正文不拦（走到 gh）', r.status !== 3 && /GH_CALLED/.test(r.stdout), r);
r = say('说明', '独立复核（abcdef1 见上）已沿用；另（说明）：无');
T('pr_say：括号被隔开的正常句子不误拦（旧守卫的 .* 会跨括号匹配）', r.status !== 3 && /GH_CALLED/.test(r.stdout), r);
// 12-27（#1912）：仓库公开，外部账号也能留言——只认协作身份（OWNER / MEMBER / COLLABORATOR，或所有者 / 共同所有者账号）的复核结论
const who = (assoc, login = 'stranger', type = 'User') => ({ body: '独立复核：通过 abcdef1', user: { login, type }, author_association: assoc });
const cli = cs => spawnSync(process.execPath, [path.join(ROOT, 'tools/review_state.mjs'), 'pass'], { input: JSON.stringify(cs), encoding: 'utf8' }).stdout.trim();
for (const a of ['NONE', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', 'FIRST_TIMER', undefined]) T(`外部账号（${a}）留的「通过」不认`, cli([who(a)]) === '', cli([who(a)]));
for (const a of ['OWNER', 'MEMBER', 'COLLABORATOR']) T(`${a} 的「通过」认`, cli([who(a)]) === 'abcdef1');
T('机器人身份即使是 MEMBER 也不认', cli([who('MEMBER', 'x[bot]', 'Bot')]) === '');
T('所有者 / 共同所有者账号：组织成员身份不公开时接口给 CONTRIBUTOR，仍认', cli([who('CONTRIBUTOR', 'SMG562')]) === 'abcdef1' && cli([who('CONTRIBUTOR', 'MDD1102')]) === 'abcdef1');
T('只给正文（没有身份）的旧输入不认（失败即关闭）', cli(['独立复核：通过 abcdef1']) === '');
T('看板 reviewState：outsider 的留言不算', reviewState([{ body: '独立复核：通过 abcdef1', outsider: true }], SHA) === 'none');
T('看板取评论时按身份标 outsider', /outsider: !trusted\(c\)/.test(rd('tools/collab_board.mjs')));
for (const f of ['tools/pr_merge.sh', 'tools/land_pr.sh', 'tools/merge_gate.mjs']) T(`${f}：取评论带上身份字段交给 review_state`, /\{body, user: \{login: \.user\.login, type: \.user\.type\}, author_association\}/.test(rd(f)) && !/select\(\.user\.type!="Bot"\)\|\.body/.test(rd(f)));
T('spot_check 判「已复核」也按身份', /trusted\(c\)/.test(rd('tools/spot_check.mjs')));
console.log(`review_state: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
