// tools/lib/token_guard.mjs（省 token 自动护栏）+ overlap_check --dup 的纯函数。反例来自 11-11~17 的真实重复劳动。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const G = await import(pathToFileURL(path.join(DIR, 'tools/lib/token_guard.mjs'))), O = await import(pathToFileURL(path.join(DIR, 'tools/overlap_check.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
// 手写轮询 / gh pr view 拦；正规脚本放行
T('gh pr view 拦', !!G.pollingBlock('gh pr view 314 --json state'));
T('手写 until 轮询拦', !!G.pollingBlock('until gh api repos/a/b/pulls/1 --jq .merged; do sleep 20; done'));
T('while sleep gh run 拦', !!G.pollingBlock('while true; do gh run list; sleep 30; done'));
T('ci_wait.sh / pr_state.sh / pr_merge.sh 放行', !G.pollingBlock('bash tools/ci_wait.sh 314') && !G.pollingBlock('bash tools/pr_state.sh 314 status') && !G.pollingBlock('bash tools/pr_merge.sh --check 314'));
T('普通 gh api / git 命令放行', !G.pollingBlock('gh api repos/acme/widgets/pulls/314') && !G.pollingBlock('git status && git log -3'));
// 01-02 误拦：只是提到、或逐条处理的读循环放行；藏在 -c / $( ) / heredoc 喂 shell 里的照拦
const PB = G.pollingBlock;
T('heredoc 正文提到 gh pr view 放行', !PB("cat > /tmp/a.md <<'EOF'\n别用 gh pr view，也别 while true; do sleep 1; done\nEOF\ngit status"));
T('引号里 / 注释里提到放行', !PB('grep -n "gh pr view" tools/x.mjs') && !PB("git commit -m '不再用 gh issue list'") && !PB('echo ok # gh pr view 1'));
T('while read 逐条读取（无 sleep）放行', !PB('git branch | while read n; do gh api "repos/a/b/pulls?head=$n"; done'));
T('while read 带 sleep 仍拦', !!PB('cat l | while read n; do gh api repos/a/b/pulls/$n; sleep 5; done'));
T('无 sleep 的忙等仍拦', !!PB('until gh api repos/a/b/pulls/1 --jq .merged; do :; done'));
T('bash -c / sh -lc 里照拦', !!PB('bash -c "gh pr view 1"') && !!PB("sh -lc 'while true; do sleep 9; done'"));
T('$( ) / heredoc 喂 shell 照拦', !!PB('echo "状态 $(gh pr view 1 --json state)"') && !!PB("bash <<'EOF'\ngh pr view 1\nEOF"));
T('do / 环境变量 / xargs 后面照拦', !!PB('for n in 1 2; do gh pr view $n; done') && !!PB('cd x && GH_PAGER= gh pr list') && !!PB('echo 1 | xargs -I {} gh pr view {}'));
T('ghDirectNote：heredoc 里提到放行', !G.ghDirectNote('cat > n.md <<EOF\ngh run list\nEOF'));
T('ghDirectNote：--paginate 统计读取放行，单次读仍提示', !G.ghDirectNote('gh api --paginate "repos/a/b/actions/runs?per_page=100" --jq .total_count') && !!G.ghDirectNote('gh api repos/a/b/actions/runs'));
// 11-29：没有 --help 的脚本被传 --help = 真跑
const NH = (c) => G.noHelpBlock(c, DIR);
T('没有 --help 的脚本传 --help 拦（actions_usage.mjs 11-29 真跑了 5 分钟）', !!NH('node tools/lib/actions_usage.mjs --help') && !!NH('node tools/lib/actions_usage.mjs --since=2026-11-01 --help') && /head -20 tools\/lib\/actions_usage\.mjs/.test(NH('node tools/lib/actions_usage.mjs -h')));
T('自己处理 --help 的脚本 / 没传 --help / 文件不存在 → 放行', (() => { const r = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-nh-')); fs.mkdirSync(path.join(r, 'tools')); fs.writeFileSync(path.join(r, 'tools/h.mjs'), "if (process.argv.includes('--help')) console.log('用法')"); return !G.noHelpBlock('node tools/h.mjs --help', r) })() && !NH('node tools/lib/actions_usage.mjs --since=2026-11-28') && !NH('node tools/nope_not_here.mjs --help') && !NH('git log --help'));
process.env.CLAUDE_PROJECT_DIR = DIR;
T('preDecision：Bash 里无 --help 脚本传 --help → deny 并带 [nbq:nohelp] 标签（12-29 起单独记数，台账行末尾追加键）', JSON.stringify(G.preDecision({ tool_name: 'Bash', tool_input: { command: 'node tools/lib/actions_usage.mjs --help' } }) || {}).includes('[nbq:nohelp]'));
T('非 Bash 工具不管；Bash 命中给 deny', G.preDecision({ tool_name: 'Read', tool_input: {} }) === null && G.preDecision({ tool_name: 'Bash', tool_input: { command: 'gh pr view 1' } }).hookSpecificOutput.permissionDecision === 'deny');
// 12-25：硬线以上的会话里跑落地 → 提示交给小会话
T('≥160K 跑 land_pr 提示；小会话 / --dry / 只是提到 → 不提示', !!G.landNote('NBQ_LOCAL_VIA_CI=1 bash tools/land_pr.sh 12 > log', 170000) && !G.landNote('bash tools/land_pr.sh 12', 90000) && !G.landNote('bash tools/land_pr.sh 12 --dry', 170000) && !G.landNote('grep -n x tools/land_pr.sh', 170000));
// 同一文件反复改
const ev = (f, n) => Array.from({ length: n }, () => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: f } }] } })).join('\n');
const jl = ev('/x/a.css', 4) + '\n' + ev('/x/b.js', 2) + '\nnot json "tool_use"\n';
T('同一文件 ≥4 次才算；坏行不崩', JSON.stringify(G.repeatedEdits(jl)) === JSON.stringify([['/x/a.css', 4]]), G.repeatedEdits(jl));
T('提醒：长会话 / 反复改各一条，done 的不再出', G.stopNudges({ bytes: 5e6, edits: [['/x/a.css', 4]] }).length === 2 && G.stopNudges({ bytes: 5e6, edits: [['/x/a.css', 4]], done: new Set(['long', 'edits']) }).length === 0 && G.stopNudges({ bytes: 1000, edits: [] }).length === 0);
// Stop：只出一次
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-')), tr = path.join(tmp, 't.jsonl'); fs.writeFileSync(tr, jl);
const i = { transcript_path: tr, session_id: 's1' };
T('第一次 Stop 提醒、第二次放行', /反复|同一文件/.test(G.stopReason(i, { dir: tmp }) || '') && G.stopReason(i, { dir: tmp }) === null);
// 命令行按钩子方式：PreToolUse deny；坏输入不崩不拦
const run = j => spawnSync('node', [path.join(DIR, 'tools/role_guard.mjs')], { input: j, encoding: 'utf8', env: { ...process.env, NBQ_GUARD_DIR: tmp } });
T('钩子：PreToolUse gh pr view → deny JSON', /"deny"/.test(run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'gh pr view 3' } })).stdout));
T('钩子：垃圾输入 → 退出 0 无输出', (r => r.status === 0 && !r.stdout)(run('{bad')));
// 查重
const items = [{ tag: '开着 #281', text: 'ci_wait 提示 修复 fix-ci-wait' }, { tag: 'main abc1234', text: '头像上传' }];
T('12-24 L7：分支名前缀（claude、feat…）不算关键词', O.dupHits(['claude', 'feat'], [{ tag: 'x', text: 'claude/abc feat(x)' }]).length === 0 && O.dupHits(['claude', '引导条'], [{ tag: 'x', text: 'claude/a 首页引导条' }]).length === 1);
{ const now = Date.parse('2026-12-24T00:00:00Z'), ago = d => new Date(now - d * 864e5).toISOString();
  T('12-24 L7：草稿等了几天写进标签', /草稿·3 天没动/.test(O.dupTag({ number: 1591, draft: true, updated_at: ago(3) }, now)) && O.dupTag({ number: 2, draft: true, updated_at: ago(0.2) }, now) === '开着 #2[草稿]' && O.dupTag({ number: 3, draft: false, updated_at: ago(9) }, now) === '开着 #3'); }
T('--dup 按关键词命中（不分大小写、短词忽略）', O.dupHits(['CI_WAIT'], items).length === 1 && O.dupHits(['x'], items).length === 0 && O.dupHits(['头像'], items)[0].tag.startsWith('main'));
// 用量统计（自动出 §十 第 1 步的数）+ 按上下文大小提醒
const R = await import(pathToFileURL(path.join(DIR, 'tools/lib/token_report.mjs')));
const u = (id, read) => JSON.stringify({ type: 'assistant', uuid: id, message: { id, content: [{ type: 'text', text: id === 'a3' ? '要我现在开始吗？' : '好' }], usage: { input_tokens: 1, cache_read_input_tokens: read, cache_creation_input_tokens: 0, output_tokens: 10 } } });
const hu = k => JSON.stringify({ type: 'user', origin: k ? { kind: k } : undefined, message: { role: 'user', content: 'x' } });
const rep = R.analyze([hu('human'), u('a1', 100000), u('a1', 100000), hu('task-notification'), u('a2', 200000), hu('human'), u('a3', 160000)].join('\n'));
T('统计：流式重复按 id 去重；人 / 通知回合分开；收尾提问计数', rep.calls === 3 && rep.human === 2 && rep.notif === 1 && rep.asks === 1 && rep.read === 460000 && rep.notifRead === 200000 && rep.ctxNow === 160001, rep);
T('摘要 ≤5 行、不含对话内容', R.summary(rep).split('\n').length <= 5 && !/要我现在/.test(R.summary(rep)));
T('上下文 > 150K 就提醒（哪怕文件不大），并带自动统计', (h => h.length === 1 && /自动统计/.test(h[0][1]))(G.stopNudges({ bytes: 1000, edits: [], ctx: 130000, report: 'r' })) && G.stopNudges({ bytes: 1000, edits: [], ctx: 100000 }).length === 0);
// 11-17 第二批：大会话拒绝订阅 / 唤醒、整读大文件、收尾提问（协作者用量记录：通知回合空转 0.23–0.42M、「要我…吗」每次一个整段重读回合）
T('大会话（≥60K）拒绝订阅 PR / send_later / 唤醒；小会话放行；NBQ_NOSUB_K=0 关闭', !!G.wakeBlock('mcp__github__subscribe_pr_activity', 80000) && !!G.wakeBlock('mcp__claude-code-remote__send_later', 60000) && !G.wakeBlock('mcp__github__subscribe_pr_activity', 30000) && !G.wakeBlock('Bash', 200000) && (() => { process.env.NBQ_NOSUB_K = '0'; const r = G.wakeBlock('ScheduleWakeup', 200000); delete process.env.NBQ_NOSUB_K; return r === null })());
T('大图（>250KB 的 png / jpg / webp）拒绝并指向预览图；小图、pdf 放行（11-22 每日球局海报会话教训）', !!G.bigReadBlock('Read', { file_path: '/a/D01@2x.png' }, 600000) && /-看\.jpg/.test(G.bigReadBlock('Read', { file_path: '/a/x.jpg' }, 300000)) && !G.bigReadBlock('Read', { file_path: '/a/x-看.jpg' }, 60000) && !G.bigReadBlock('Read', { file_path: '/a/x.pdf' }, 900000));
T('预览图（-看.jpg）自己超限时：提示再缩，不叫人去读「-看.jpg」（12-28 复盘：一周 14 次）', (() => { const r = G.bigReadBlock('Read', { file_path: '/a/sheet-看.jpg' }, 300000); return !!r && /已经是预览图/.test(r) && !/读同目录/.test(r) })());
T('开场规矩提到两类高频被拦写法：查 PR / Issue 列表、手写 sleep 轮询（12-28 复盘：一周 188 次）', /gh api/.test(G.START_NOTE) && /view\|list/.test(G.START_NOTE) && /sleep/.test(G.START_NOTE));
T('整读 >20KB 文件拒绝；带 limit / offset、小文件、图片放行', !!G.bigReadBlock('Read', { file_path: '/a/进度记录.md' }, 30000) && !G.bigReadBlock('Read', { file_path: '/a/b.md', limit: 50 }, 30000) && !G.bigReadBlock('Read', { file_path: '/a/b.md' }, 5000) && !G.bigReadBlock('Read', { file_path: '/a/x.png' }, 90000) && !G.bigReadBlock('Edit', { file_path: '/a/b.md' }, 90000));
const big = path.join(tmp, 'big.md'); fs.writeFileSync(big, 'x'.repeat(30000));
T('钩子：Read 大文件 → deny；带 limit → 放行', /"deny"/.test(run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: big } })).stdout) && !run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: big, limit: 40 } })).stdout);
const tc = path.join(tmp, 'ctx.jsonl'); fs.writeFileSync(tc, [u('c1', 90000), u('c2', 120000)].join('\n'));
T('ctxNowOf 取最后一次调用；坏路径 → 0', G.ctxNowOf(tc) === 120001 && G.ctxNowOf('/no/such') === 0);
T('钩子：大会话订阅 → deny；小会话 → 放行', /"deny"/.test(run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'mcp__github__subscribe_pr_activity', tool_input: {}, transcript_path: tc, session_id: 'wk1' })).stdout) && !run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'mcp__github__subscribe_pr_activity', tool_input: {}, transcript_path: path.join(tmp, 'nope') })).stdout);
T('收尾「要我…吗」提醒一次，done 后不再出', G.stopNudges({ bytes: 1, edits: [], ask: true }).some(h => h[0] === 'ask') && !G.stopNudges({ bytes: 1, edits: [], ask: true, done: new Set(['ask']) }).length);
const sr = G.stopReason({ transcript_path: tr, session_id: 's2', last_assistant_message: '做完了。要我现在合并吗？' }, { dir: tmp });
T('Stop：收尾提问被提醒', /要我/.test(sr || ''), sr);
// 11-17 第三批：命中打标签 + 机器台账（两侧互相检验闸门有效性 / 时效性的数据来源）
T('deny / 提醒都带 [nbq:种类] 标签（台账靠它数命中）', /\[nbq:poll\]/.test(G.preDecision({ tool_name: 'Bash', tool_input: { command: 'gh pr view 1' } }).hookSpecificOutput.permissionDecisionReason) && /\[nbq:bigread\]/.test(G.preDecision({ tool_name: 'Read', tool_input: { file_path: big } }).hookSpecificOutput.permissionDecisionReason) && /\[nbq:wake\]/.test(run(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'mcp__x__send_later', tool_input: {}, transcript_path: tc, session_id: 'wk2' })).stdout) && /\[nbq:ask\]/.test(G.stopReason({ transcript_path: tr, session_id: 's3', last_assistant_message: '要我现在合并吗？' }, { dir: tmp })));
// 11-29（#879）：只数真被拦下的。记录形状取自真实会话 JSONL：钩子拒绝 = is_error 的 tool_result；Stop 提醒 = isMeta 的 user；脚本拦下 = Bash 输出行
let nid = 0; const J = JSON.stringify;
const tool = (name, out, err = false) => { const id = 't' + ++nid; return [J({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input: {} }] } }), J({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: out, is_error: err }] } })].join('\n') };
const denied = r => tool('Bash', 'PreToolUse:Bash hook error: ' + r, true), stopped = r => J({ type: 'user', isMeta: true, message: { role: 'user', content: 'Stop hook feedback:\n' + r } });
const wk = '[nbq:wake] 上下文已约 80K', lj = [hu('human'), u('l1', 100000), hu('human'), u('l2', 120000), hu('task-notification'), u('l3', 130000), hu('human'), u('l4', 140000), denied(wk), denied(wk), tool('Read', '[nbq:bigread] z', true)].join('\n');
const ll = G.ledgerLine(lj, 'MDD1102', new Date('2026-11-18T01:00:00Z'));
T('台账行：固定格式、含登录名 / 日期 / 回合 / 各闸门命中；不含对话内容', /^NBQ-LEDGER v1 \| MDD1102 \| 2026-11-18 \| human=3 notif=1 \| readPerHuman=\d+ \| notifShare=\d+ \| ctxMax=140K \| ctx0=\d+K \| callsPerHuman=\d+ \| asks=\d \| hits=long:0,edits:0,poll:0,wake:2,bigread:1,ask:0,newtask:0,ghdirect:0,nohelp:0,prbody:0,longturn:0,fulltests:0 \| blocks=-$/.test(ll) && !/好|要我/.test(ll), ll);
const OUT = {   // 各脚本闸门拦下 / 提醒时实际打印的行
  pr_say_review: '❌ [nbq:block:pr_say_review] 正文里有复核结论句式', precommit: '提交被拦下[nbq:block:precommit]。修好再提交', sync_main: '❌ [nbq:block:sync_main] 合并冲突：a b', pr_merge: '→ 有没满足的项，没有合并。 [nbq:block:pr_merge]',
  pr_state_branch: '   如果这个 PR 就是你这个会话开的：先切分支，再重跑本命令。[nbq:block:pr_state_branch]', overlap: '⚠️ [nbq:warn:overlap] 上面的 PR 和本 PR 改了同一批文件', repush: '推送被拦下[nbq:block:repush]：这个分支的 PR 已转 Ready', ready_untested: '❌ [nbq:block:ready_untested] 不转 Ready：没有全绿记录', pre_push: '推送被拦下[nbq:block:pre_push]：这次会强推', doc_budget: 'doc_budget: 40 份文档, 1 份超预算, 0 份缺失, 0 份接近上限 [nbq:block:doc_budget]' };
T('blocks=：脚本输出行按闸门累加（含失败退出的输出）；没有则 -（#410 #879）', G.blockCounts([tool('Bash', 'Exit code 1\n' + OUT.pre_push, true), tool('Bash', 'ok\n' + OUT.repush + '\n' + OUT.pre_push)].join('\n')) === 'pre_push:2,repush:1' && G.blockCounts('') === '-' && /blocks=pre_push:1$/.test(G.ledgerLine(lj + '\n' + tool('Bash', OUT.pre_push), 'x')));
T('blocks= 认得每个闸门的输出行', Object.entries(OUT).every(([g, l]) => G.blockCounts(tool('Bash', l)) === `${g}:1`), Object.entries(OUT).map(([g, l]) => G.blockCounts(tool('Bash', l))));
const SRC = ['tools/pr_say.sh', 'tools/precommit.sh', 'tools/sync_main.sh', 'tools/pr_merge.sh', 'tools/pr_state.sh', 'tools/doc_budget.mjs', '.githooks/pre-push', 'tools/lib/token_guard.mjs', 'tests/unit/token_guard.mjs', '.claude/skills/collaborator-pitfalls/省token.md', 'docs/效率工程.md'].map(x => fs.readFileSync(path.join(DIR, x), 'utf8'));
T('脚本里的闸门名都有输出样例（新增闸门漏认会红）', J([...new Set(SRC.slice(0, 7).join('\n').match(/(?<=nbq:(?:block|warn):)\w+/g))].sort()) === J(Object.keys(OUT).sort()));
const noise = SRC.flatMap(t => [tool('Bash', t), tool('Bash', t.split('\n').map((l, i) => `${i + 1}:${l}`).join('\n')), tool('Read', t), tool('Read', t, true), J({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } }), J({ type: 'user', message: { content: t } })])
  .concat(tool('Read', Object.values(OUT).join('\n')), tool('Bash', '背景：按全文匹配 [nbq:poll]、[nbq:block:pre_push] 会虚高'), J({ type: 'api-request-blob', message: { role: 'user', content: [{ type: 'tool_result', is_error: true, content: 'PreToolUse:Bash hook error: [nbq:poll] x' }] } }), J({ type: 'attachment', attachment: { blockingError: '· [nbq:long] x' } })).join('\n');
T('读源码 / 文档、助手引用、记录副本里的标签都不计数（#879）', / hits=long:0,edits:0,poll:0,wake:0,bigread:0,ask:0,newtask:0,ghdirect:0,nohelp:0,prbody:0,longturn:0,fulltests:0 \| blocks=-$/.test(G.ledgerLine(noise, 'x')), G.ledgerLine(noise, 'x'));
const real = [denied(G.preDecision({ tool_name: 'Bash', tool_input: { command: 'gh pr view 1' } }).hookSpecificOutput.permissionDecisionReason), tool('Read', G.preDecision({ tool_name: 'Read', tool_input: { file_path: big } }).hookSpecificOutput.permissionDecisionReason, true), stopped(G.stopReason({ transcript_path: tr, session_id: 's4', last_assistant_message: '要我现在合并吗？' }, { dir: tmp }))].join('\n');
T('钩子真拒绝 / Stop 真提醒各记一次（含不带 PreToolUse 前缀的写法）', /hits=long:0,edits:1,poll:1,wake:0,bigread:1,ask:1,newtask:0,ghdirect:0,nohelp:0,prbody:0,longturn:0,fulltests:0 /.test(G.ledgerLine(real, 'x')), G.ledgerLine(real, 'x'));
T('gh pr list / gh issue view|list 会 403：手写拒绝并给 REST 替代（11-19）；gh api 放行', ['gh pr list --state open', 'gh issue view 12', 'gh issue list -l x'].every(c => /REST|gh api/.test(G.pollingBlock(c) || '')) && G.pollingBlock('gh api repos/acme/widgets/pulls?state=open') === null);
{ // ①f gh 直调（#1103 第 2 项；12-27 影子升级成拦）：同会话同种只拦第一次；写操作 / 取文件列表 / 正文 / 失败日志放行
  const k = c => G.ghDirectNote(c)?.k || null;
  T('ghDirectNote：整份 PR JSON / 只取状态字段 → pr；读 actions/runs、gh run list → ci', k('gh api repos/a/b/pulls/12') === 'pr' && k('gh api "repos/$R/pulls/$n" --jq "[.state,.merged]|@tsv"') === 'pr' && k('NBQ_X=1 gh api repos/a/b/pulls/3 -q .merged') === 'pr' && k('gh api repos/a/b/actions/runs?head_sha=abc') === 'ci' && k('gh run list -L 5') === 'ci');
  T('ghDirectNote 放行：写操作、files、正文、jobs、--log-failed、Issue、grep 里提到、NBQ_GHDIRECT=0', [null].concat(['gh api repos/a/b/pulls/12 -X PATCH -f draft=false', 'gh api repos/a/b/pulls/12/files --jq ".[].filename"', 'gh api repos/a/b/pulls/12 --jq .body', 'gh api repos/a/b/actions/runs/1/jobs', 'gh run view 123 --log-failed', 'gh api repos/a/b/issues/1103 --jq .body', 'git log | grep "gh api repos/a/b/pulls/1"'].map(k)).every(x => x === null) && (() => { process.env.NBQ_GHDIRECT = '0'; const r = G.ghDirectNote('gh api repos/a/b/pulls/12'); delete process.env.NBQ_GHDIRECT; return r === null })());
  const gd = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-gh-')); process.env.NBQ_GUARD_DIR = gd;
  const in1 = { tool_name: 'Bash', session_id: 'gh1', tool_input: { command: 'gh api repos/a/b/pulls/12' } }, d1 = G.preDecision(in1), d2 = G.preDecision(in1), d3 = G.preDecision({ ...in1, tool_input: { command: 'gh run list' } });
  delete process.env.NBQ_GUARD_DIR;
  T('preDecision：ghdirect 拦第一次（deny + 给替代脚本），同种第二次放行，另一种照拦', d1?.hookSpecificOutput?.permissionDecision === 'deny' && /^\[nbq:ghdirect\] .*pr_state\.sh/.test(d1.hookSpecificOutput.permissionDecisionReason) && d2 === null && d3?.hookSpecificOutput?.permissionDecision === 'deny' && /ci_wait\.sh/.test(d3.hookSpecificOutput.permissionDecisionReason), [d1, d2, d3]);
  const at = (e, t) => J({ type: 'attachment', attachment: { type: 'hook_additional_context', hookEvent: e, content: [t] } });
  const dn = [J({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: d1.hookSpecificOutput.permissionDecisionReason }] } }), at('UserPromptSubmit', '[nbq:ghdirect] x')].join('\n');
  T('台账 ghdirect：拦下的记一次（UserPromptSubmit 里同样文字不计）；旧记录里的 PreToolUse 注入照认', / hits=.*,ghdirect:1,/.test(G.ledgerLine(dn, 'x')) && / hits=.*,ghdirect:1,/.test(G.ledgerLine(at('PreToolUse', '[nbq:ghdirect] x'), 'x')), G.ledgerLine(dn, 'x'));
}
{ const f = x => fs.readFileSync(path.join(DIR, x), 'utf8');   // 闸门接线：脚本里真有这些标签（漂移会红）
  T('11-19 批次闸门已接线：pr_state（报错带修复命令 / 重叠提醒）与 pre-push（重推拦截）', /nbq:block:pr_state_branch/.test(f('tools/pr_state.sh')) && /git checkout -B/.test(f('tools/pr_state.sh')) && /nbq:warn:overlap/.test(f('tools/pr_state.sh')) && /nbq:block:repush/.test(f('.githooks/pre-push')) && /nbq:block:ready_untested/.test(f('tools/pr_state.sh')) && ['pr_state_branch', 'warn:overlap', 'block:repush', 'block:ready_untested'].every(k => ['SKILL.md', '日常.md', '复盘与标准.md', '省token.md', '分支与PR.md'].map(n => f('.claude/skills/collaborator-pitfalls/' + n)).join('\n').includes(k))); }
T('台账登录名被清洗（防注入）', !/[|\n<]/.test(G.ledgerLine(lj, 'a|b\n<x>').split(' | ')[1]));
// postLedger：注入假 gh，不碰网络
const calls = [], fake = (c, a) => { calls.push(a.join(' ')); return a[1] === 'user' ? { status: 0, stdout: 'MDD1102\n' } : { status: 0, stdout: '777\n' } };
const tl = path.join(tmp, 'led.jsonl'); fs.writeFileSync(tl, lj);
const L1 = G.postLedger({ transcript_path: tl, session_id: 'L1' }, { dir: tmp, run: fake });
T('postLedger：首次 POST 到台账 Issue，记下评论号；5 分钟内不重复；之后 PATCH 同一条', /^NBQ-LEDGER/.test(L1 || '') && calls.some(c => /POST repos\/[^/]+\/nanbanqiu\/issues\/349\/comments/.test(c)) && G.postLedger({ transcript_path: tl, session_id: 'L1' }, { dir: tmp, run: fake }) === null && (G.postLedger({ transcript_path: tl, session_id: 'L1' }, { dir: tmp, run: fake, now: Date.now() + 600e3 }), calls.some(c => /PATCH repos\/[^/]+\/nanbanqiu\/issues\/comments\/777/.test(c))), calls);
T('postLedger：NBQ_LEDGER=0 / 会话太短 / gh 失败 → 静默不写', (() => { process.env.NBQ_LEDGER = '0'; const a = G.postLedger({ transcript_path: tl, session_id: 'L2' }, { dir: tmp, run: fake }); delete process.env.NBQ_LEDGER; const sh = path.join(tmp, 'short.jsonl'); fs.writeFileSync(sh, [hu('human'), u('s1', 1000)].join('\n')); const b = G.postLedger({ transcript_path: sh, session_id: 'L3' }, { dir: tmp, run: fake }); const c = G.postLedger({ transcript_path: tl, session_id: 'L4' }, { dir: tmp, run: () => ({ status: 1, stdout: '' }) }); return a === null && b === null && c === null })());
T('唤醒类只拦第一次（用户明确要就放行）；create_trigger（每次开新会话的）不拦', (() => { const w = { hook_event_name: 'PreToolUse', tool_name: 'mcp__github__subscribe_pr_activity', tool_input: {}, transcript_path: tc, session_id: 'wk3' }; const a = run(JSON.stringify(w)).stdout, b = run(JSON.stringify(w)).stdout, c = run(JSON.stringify({ ...w, tool_name: 'mcp__claude-code-remote__create_trigger', tool_input: { create_new_session_on_fire: true }, session_id: 'wk4' })).stdout; return /"deny"/.test(a) && !b && !c })());
// 防漂移：护栏已接线、经验文档点名了它（改了一边忘另一边会红）
const st = JSON.parse(fs.readFileSync(path.join(DIR, '.claude/settings.json'), 'utf8')), sk = ['SKILL.md', '省token.md'].map(n => fs.readFileSync(path.join(DIR, '.claude/skills/collaborator-pitfalls', n), 'utf8')).join('\n');   // E1a：§十 搬到了 省token.md
T('settings.json 的 PreToolUse 匹配得到 create_trigger（不接上，定时任务护栏等于没装）', st.hooks.PreToolUse.some(h => new RegExp(h.matcher).test('mcp__claude-code-remote__create_trigger')));
T('settings.json 的 PreToolUse 还接了 Read / 订阅 / 唤醒类工具',/subscribe_pr_activity/.test(JSON.stringify(st.hooks.PreToolUse)) && /Read/.test(JSON.stringify(st.hooks.PreToolUse)));
T('settings.json 接了 PreToolUse（手写轮询拦截）和 Stop', !!(st.hooks.PreToolUse && JSON.stringify(st.hooks.PreToolUse).includes('role_guard.mjs')) && JSON.stringify(st.hooks.Stop).includes('role_guard.mjs'));
T('技能 §十 点名 token_report.mjs 与 NBQ_CTX_K', /token_report\.mjs/.test(sk) && /NBQ_CTX_K|150K/.test(sk));
T('钩子：SessionStart 注入常驻规矩', /不订阅/.test(run(JSON.stringify({ hook_event_name: 'SessionStart' })).stdout));
T('settings.json 接了 SessionStart 注入', JSON.stringify(st.hooks.SessionStart).includes('role_guard.mjs'));
const L = await import(pathToFileURL(path.join(DIR, 'tools/lib/lessons_digest.mjs')));
const LG = n => `NBQ-LEDGER v1 | a | 2026-11-19 | human=3 notif=1 | readPerHuman=1 | notifShare=0 | ctxMax=1K | asks=0 | hits=long:0 | blocks=${n}`;
T('③b 闸门命中：跨会话累加，同一闸门 ≥2 次才进升级候选；「-」与单次不进', JSON.stringify(L.gateHits([LG('pr_say_review:1,pre_push:1'), LG('pr_say_review:2'), LG('-'), 'x'])) === '[["pr_say_review",3]]' && L.gateHits([LG('a:1')]).length === 0);
T('经验收集：只抓踩坑 / 教训行并去标记；重复的识别出来', (p => p.length === 2 && !/\*/.test(p[0]) && L.dupes([...p, p[0]]).length === 1)(L.pitfalls(['**踩过的坑**：A 别重踩\n无关行', '第二次出现 B'])));
T('规则体检：取 #号 / 脚本名为证据；老且没用到才算候选删除；取 #216 最近一条【规则体检】', JSON.stringify(L.ruleKeys('1. 见 #333 与 `ci_wait.sh`')) === JSON.stringify(['#333', 'ci_wait.sh']) && L.stale(40, 0) && !L.stale(40, 1) && !L.stale(10, 0) && L.latestCheck(['x', '【规则体检】旧', '闲聊', '【规则体检】新']) === '【规则体检】新' && L.latestCheck(['x']) === '' && L.latestCheck(['<!-- k -->\n【规则体检】甲', '说明：周任务会发「【规则体检】」']).endsWith('甲'));
T('④ 采纳成本：只认带数字的「成本」行，ΣN÷ΣM；待填不计；全 0 采纳 → null（#1116）', (c => c.rows.length === 2 && c.sessions === 5 && c.kept === 4 && c.cost === 1.25)(L.adoptCost(['**成本**：本段会话数 3 / 留下的编号意见数 1\n无关', '成本：本段会话数：2／留下的编号意见数：3', '**成本**：本段会话数 （待填） / 留下的编号意见数 （待填）'])) && L.adoptCost(['本段会话数 2 / 留下的编号意见数 0']).cost === null);
{ let a; const r = L.fetchBodies('issues/comments', [], (c, x) => { a = x; return '"甲\\n乙"\n"丙"\n' });
  T('经验收集：评论翻页取全，多行正文不拆；取数失败是 null 不是空', a.includes('--paginate') && r.length === 2 && r[0] === '甲\n乙' && L.fetchBodies('x', [], () => { throw new Error('403') }) === null, r); }
T('技能 §十一 点名 lessons_digest.mjs 与「净增 ≤ 0」', /lessons_digest\.mjs/.test(sk) && /净增行数必须 ≤ 0/.test(sk));
T('每周复盘做法在、入口能找到、台账在', /每周复盘\.md/.test(sk) && /lessons_digest\.mjs/.test(fs.readFileSync(path.join(DIR, '.claude/skills/collaborator-pitfalls/每周复盘.md'), 'utf8')) && fs.existsSync(path.join(DIR, 'docs/历史/复盘/台账.md')));
// 12-10 硬线（澳网数据会话 108K→181K 仍接新任务，long 只出一次）：≥160K 收尾没有「【新会话起手】」每回合都退回；有了 / 已开新会话 / 已退回过一次（stop_hook_active）/ NBQ_HARD_K=0 / <160K 放行
{ const hf = path.join(tmp, 'hard.jsonl'); fs.writeFileSync(hf, u('hd1', 170000));
  const sr = (m, x = {}) => G.stopReason({ transcript_path: hf, session_id: 'hd', last_assistant_message: m, ...x }, { dir: tmp });
  const a = sr('做完了'), b = sr('做完了');
  T('硬线：≥160K 收尾没起手段 → 退回，且每回合都出（不是只一次）、带 [nbq:long] 与起手要求', /\[nbq:long\].*170K.*【新会话起手】/s.test(a || '') && /硬线/.test(a) && /\[nbq:long\]/.test(b || ''), a);
  T('硬线放行：回复含「【新会话起手】」/ 已开新会话 / stop_hook_active', sr('完成。\n【新会话起手】\n现状…') === null && sr('已开新会话，见侧栏') === null && sr('做完了', { stop_hook_active: true }) === null);
  T('硬线放行：<160K（125K 只走一次性 long）、NBQ_HARD_K=0', G.stopNudges({ bytes: 1, edits: [], ctx: 125000, lastMsg: 'x' }).every(h => !h[2]) && (() => { process.env.NBQ_HARD_K = '0'; const n = G.stopNudges({ bytes: 1, edits: [], ctx: 170000, lastMsg: 'x' }).filter(h => h[2]).length; delete process.env.NBQ_HARD_K; return n === 0 })());
  const hb = path.join(tmp, 'hard2.jsonl'); fs.writeFileSync(hb, u('hd2', 170000));
  const pn = G.promptNote({ transcript_path: hb });
  T('promptNote ≥160K 升级：默认当新任务、先 start_session、本轮必须附【新会话起手】；150–160K 仍是旧提示', /默认.*新任务/.test(pn) && /start_session/.test(pn) && /【新会话起手】/.test(pn) && /^\[nbq:newtask\]/.test(pn) && !/硬线/.test(G.promptNote({ transcript_path: (f => (fs.writeFileSync(f, u('hd3', 155000)), f))(path.join(tmp, 'hard3.jsonl')) })));
  const hk = run(JSON.stringify({ hook_event_name: 'Stop', transcript_path: hf, session_id: 'hdk', last_assistant_message: '好了' }));
  T('钩子：Stop 超硬线 → decision block', /"block"/.test(hk.stdout) && /【新会话起手】/.test(hk.stdout), hk.stdout); }
// 12-08 ①c 大会话来新请求：≥150K 注入「新任务开新会话」提示（只提示不拦），台账按 UserPromptSubmit 注入计 newtask
T('单回合 cache 读 > 1M 也出 long（带数字），≤1M 不出；NBQ_TURN_M 可调', (h => h.length === 1 && h[0][0] === 'long' && /1\.3M/.test(h[0][1]))(G.stopNudges({ bytes: 1000, edits: [], ctx: 50000, turnRead: 1.3e6 })) && G.stopNudges({ bytes: 1000, edits: [], ctx: 50000, turnRead: 9e5 }).length === 0 && (() => { process.env.NBQ_TURN_M = '2'; const n = G.stopNudges({ bytes: 1000, edits: [], turnRead: 1.3e6 }).length; delete process.env.NBQ_TURN_M; return n === 0 })());
{ const f = path.join(tmp, 'turn-heavy.jsonl'); fs.writeFileSync(f, [JSON.stringify({ type: 'user', userType: 'external', message: { content: '做事' } }), ...Array.from({ length: 10 }, (_, i) => u('h' + i, 110000))].join('\n'));
  const r = G.stopReason({ transcript_path: f, session_id: 'th1' }, { dir: tmp });
  T('端到端：上下文 110K 但本回合 10 次×110K=1.1M → 提示交接', /\[nbq:long\]/.test(r || '') && /1\.1M/.test(r), r); }
T('long 提醒阈值 120K：125K 出、110K 不出', G.stopNudges({ bytes: 1000, edits: [], ctx: 125000 }).length === 1 && G.stopNudges({ bytes: 1000, edits: [], ctx: 110000 }).length === 0);
{ const big = path.join(tmp, 'np-big.jsonl'), small = path.join(tmp, 'np-small.jsonl'); fs.writeFileSync(big, u('n1', 155000)); fs.writeFileSync(small, u('n2', 90000));
  const nb = G.promptNote({ transcript_path: big }), hk = run(JSON.stringify({ hook_event_name: 'UserPromptSubmit', transcript_path: big, session_id: 'np1' }));
  T('promptNote：≥150K 出 [nbq:newtask] 且给 start_session 与延续照做；<150K / 无记录 / NBQ_NEWTASK_K=0 不出', /^\[nbq:newtask\] .*155K/.test(nb || '') && /start_session/.test(nb) && /延续/.test(nb) && G.promptNote({ transcript_path: small }) === null && G.promptNote({}) === null && (() => { process.env.NBQ_NEWTASK_K = '0'; const r = G.promptNote({ transcript_path: big }); delete process.env.NBQ_NEWTASK_K; return r === null })(), nb);
  T('钩子：UserPromptSubmit 打印提示、退出 0、不出 block', hk.status === 0 && /\[nbq:newtask\]/.test(hk.stdout) && !/"block"/.test(hk.stdout), hk.stdout);
  const att = (ev, t) => J({ type: 'attachment', attachment: { type: 'hook_additional_context', hookEvent: ev, content: [t] } });
  T('台账 newtask：只认 UserPromptSubmit 注入；别的钩子、读到的副本不计', / hits=long:0,edits:0,poll:0,wake:0,bigread:0,ask:0,newtask:1,ghdirect:0,nohelp:0,prbody:0,longturn:0,fulltests:0 \| /.test(G.ledgerLine([att('UserPromptSubmit', nb), att('SessionStart', nb), tool('Read', nb), tool('Bash', nb)].join('\n'), 'x')), G.ledgerLine([att('UserPromptSubmit', nb)].join('\n'), 'x')); }
{ const K = ['.claude/skills/x/a.md', 'tools/foo.mjs'], pc = 'gh pr' + ' create', B = (c, f = K) => G.prBodyBlock(c, DIR, f);   // 12-08：开 PR 就核描述（复用 checkBody）
  T('开 PR 时描述缺勾 / 缺 @ → 拦并给模板路径；齐了、grep 里提到、读不到文件、NBQ_PRBODY=0 → 放行', /pull_request_template/.test(B(pc + ' --draft --body "hi"') || '') && /@SMG562/.test(B('cd x && ' + pc + ' --body "- [x] 小修小补"') || '')
    && /风险类别/.test(B('gh api -X POST repos/a/b/pulls -f body="@MDD1102"') || '') && B(pc + ' --body "- [x] 小修小补 @MDD1102"') === null && B('grep "' + pc + '" x') === null
    && B(pc + ' -F /nonexist/x.md') === null && B('NBQ_PRBODY=0 ' + pc + ' --body x') === null && B(pc + ' --body x', ['docs/a.md']) === null); }
{ const K = ['.claude/skills/x/a.md'], L = (c, f = K) => G.prBodyBlock(c, DIR, f, { loose: true }), S = (c, f = K) => G.prBodyBlock(c, DIR, f), hd = (p, b) => `cat > ${p} <<'EOF'\n${b}\nEOF\n`;   // 12-09 影子：三处漏口
  const api2 = 'gh api repos/a/b/pulls -X POST -F body=@/nx/b.md', var2 = 'S=/nx && ' + hd('$S/b.md', 'hi') + 'gh pr' + ' create --body-file $S/b.md';
  T('漏口：POST 在 /pulls 后、$变量路径、heredoc 现写正文 → 严格放行、loose 命中；正文齐了 loose 也放行', S(hd('/nx/b.md', 'hi') + api2) === null && /风险类别/.test(L(hd('/nx/b.md', 'hi') + api2) || '')
    && S(var2) === null && /@SMG562/.test(L(var2) || '') && L(var2.replace("\nhi\n", "\n- [x] 小修小补 @MDD1102\n")) === null && L('gh api repos/a/b/pulls/1 -X POST -f body=x') === null);
  const d = G.preDecision({ tool_name: 'Bash', tool_input: { command: 'S=/nx && ' + hd('$S/b.md', 'hi') + 'gh api repos/a/b/pulls -X POST -F body=@$S/b.md' } });
  T('preDecision：漏口只注入 [nbq:prgap] 提示、不 deny', !d || (!d.hookSpecificOutput.permissionDecision && /\[nbq:prgap\]/.test(d.hookSpecificOutput.additionalContext)), JSON.stringify(d)); }
T('settings.json 接了 UserPromptSubmit', JSON.stringify(st.hooks.UserPromptSubmit || '').includes('role_guard.mjs'));
// 12-28 开场自动核对：第一条消息点名的 #编号 → 注入状态（#1865 有 3 个会话开工时已做完，白跑）。只提示不拦，查不到就静默
{ const it = (state, merged, pr = merged !== undefined) => ({ state, ...(pr ? { pull_request: { merged_at: merged || null } } : {}) });
  const DB = { 1865: it('closed'), 2054: it('closed', '2026-12-28T02:51:26Z'), 2077: it('open', null), 1700: it('closed', null) }, asked = [], look = ns => { asked.push(ns); return Object.fromEntries(ns.filter(n => DB[n]).map(n => [n, DB[n]])) };
  const D = (p, l = look) => G.openNote ? G.openNote(p, l) : '(没有 openNote)';
  T('issueRefs：去重、保序；颜色值 / 链接锚点 / 单词里的 # 不算', JSON.stringify(G.issueRefs?.('做 #1865、#2054，再看 #1865；色值 #123456 #12ab a#12 /pull/9#3 &#39;')) === '[1865,2054]', G.issueRefs?.('做 #1865'));
  T('全部已完成 → 一行状态 + 先核对', (n => /^\[nbq:done\] #1865 已关闭 · #2054 已合并\n?/.test(n) && /先核对是否已做完/.test(n) && /不重跑测试/.test(n))(D('继续 #1865 和 #2054') || ''), D('继续 #1865 和 #2054'));
  T('有一个还开着、或 PR 没合就关了 → 只报状态，不说已做完', /#2077 开着/.test(D('#1865 #2077')) && !/先核对/.test(D('#1865 #2077')) && /#1700 未合并就关闭/.test(D('#1700')) && !/先核对/.test(D('#1700')));
  T('有一个查不到、或超过 5 个没查全 → 不说全部已做完', /#1865 已关闭/.test(D('#1865 #9999')) && !/先核对|9999/.test(D('#1865 #9999')) && !/先核对/.test(D('#1865 #2054 #1 #2 #3 #4')));
  asked.length = 0; T('没有编号 → 零输出、不联网；超过 5 个只查前 5 个', D('修一下首页') === null && asked.length === 0 && (D('#1 #2 #3 #4 #5 #6'), asked[0].length === 5), asked);
  T('全查不到 / 查询抛错 → 静默', D('#9999') === null && D('#1865', () => { throw new Error('x') }) === null);
  // 真钩子：假 gh 放在 PATH 最前面，数它被叫了几次
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-open-')), log = path.join(w, 'gh.log'); fs.writeFileSync(path.join(w, 'gh'), `#!/bin/bash\necho "$*" >> ${log}\n[ -n "$SLOW" ] && exec sleep 20\ncase "$*" in *issues/1865*) echo '{"number":1865,"state":"closed"}';; *) exit 1;; esac\n`, { mode: 0o755 });
  const calls = () => { try { return fs.readFileSync(log, 'utf8').trim().split('\n').length } catch { return 0 } };
  const hook = (sid, prompt, tp, env = {}) => spawnSync('node', [path.join(DIR, 'tools/role_guard.mjs')], { input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: sid, prompt, transcript_path: tp }), encoding: 'utf8', env: { ...process.env, PATH: w + path.delimiter + process.env.PATH, NBQ_GUARD_DIR: w, ...env } });
  const a = hook('o1', '继续 #1865'), b = hook('o1', '再看 #1865');
  T('钩子：第一条消息出提示、退出 0、不拦；第二条消息不查', a.status === 0 && /^\[nbq:done\] #1865 已关闭/.test(a.stdout) && !/"block"/.test(a.stdout) && b.stdout === '' && calls() === 1, [a.stdout, b.stdout, calls()]);
  const old = path.join(w, 'old.jsonl'); fs.writeFileSync(old, JSON.stringify({ type: 'assistant', message: { content: [] } }) + '\n');
  T('钩子：标记丢了但记录里已有回复（续接的会话）→ 不算第一条；第一条没编号 → 第二条也不查', hook('o2', '#1865', old).stdout === '' && hook('o3', '你好').stdout === '' && hook('o3', '#1865').stdout === '' && calls() === 1, calls());
  const t0 = Date.now(), s = hook('o4', '#1865', undefined, { SLOW: '1' }), ms = Date.now() - t0;
  T('钩子：gh 卡住 → 约 5 秒内放弃、静默放行', s.status === 0 && s.stdout === '' && ms < 7000 && ms > 3000, [s.stdout, ms]); }
// 12-29：拦截按类别记数（原来「没有 --help」「PR 描述」都记成 poll）；回合内超长只提示一次
{ const run = (command, sid) => G.preDecision({ tool_name: 'Bash', tool_input: { command }, session_id: sid + process.pid })?.hookSpecificOutput;
  const nh = run('bash tools/ci_wait.sh --help', 'k1');
  T('没有 --help 的脚本记 nohelp，仍然拦', nh?.permissionDecision === 'deny' && /^\[nbq:nohelp\]/.test(nh.permissionDecisionReason), nh);
  T('手写轮询仍记 poll', /^\[nbq:poll\]/.test(run('while true; do sleep 5; gh api x; done', 'k2')?.permissionDecisionReason || ''));
  const res = k => JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', is_error: true, content: `[nbq:${k}] x` }] } });
  const att = k => JSON.stringify({ type: 'attachment', attachment: { type: 'hook_additional_context', hookEvent: 'PreToolUse', content: [`[nbq:${k}] x`] } });
  const h = G.gateHitsOf([res('nohelp'), res('prbody'), att('longturn'), att('ghdirect')].join('\n')).hits;
  T('台账数得到 nohelp / prbody / longturn / ghdirect', h.nohelp === 1 && h.prbody === 1 && h.longturn === 1 && h.ghdirect === 1, h);
  T('回合内超长：<180K 不拦，≥180K 拦，NBQ_LONG_K=0 关', !G.longTurnNote(179000) && /开新会话/.test(G.longTurnNote(185000)) && (() => { process.env.NBQ_LONG_K = '0'; const r = G.longTurnNote(300000); delete process.env.NBQ_LONG_K; return r === null })());
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-lt-')), tp = path.join(d, 't.jsonl'), old = process.env.NBQ_GUARD_DIR; process.env.NBQ_GUARD_DIR = d;
    fs.writeFileSync(tp, JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 190000, output_tokens: 1 } } }) + '\n');
    const go = () => G.preDecision({ tool_name: 'Bash', tool_input: { command: 'git status' }, transcript_path: tp, session_id: 'lt1', cwd: DIR }), a = go(), b = go(), f = path.join(d, 'nbq-handoff-lt1.md');
    T('超长：首次拦并写交接草稿，再跑放行', a?.hookSpecificOutput.permissionDecision === 'deny' && /\[nbq:longturn\]/.test(a.hookSpecificOutput.permissionDecisionReason) && b === null && /分支：\S+[\s\S]*头提交：\w+[\s\S]*近 3 个提交/.test(fs.readFileSync(f, 'utf8')), [a, b]);
    old === undefined ? delete process.env.NBQ_GUARD_DIR : process.env.NBQ_GUARD_DIR = old; }
}
{ // ①g2 对分支手动触发整套 tests（01-01 分钟核对）：拦；main / 重拍截图 / 写了原因 / 别的工作流 / 只是提到 → 放行
  const D = 'gh api -X POST repos/a/b/actions/workflows/tests.yml/dispatches', b = c => !!G.fullTestsBlock(c);
  const red = [`${D} -f ref=ux/base`, `${D} -f ref=ux/base -f 'inputs[mode]=full'`, `${D} -f ref=x -f "inputs[mode]=quick"`, `for r in a b; do ${D} -f ref=$r; done`, `git push && ${D} \\\n  -f ref=x`, `NBQ_FULL= ${D} -f ref=x`, `${D} --input /tmp/a.json`, 'gh workflow run tests.yml --ref feature/x -f mode=full', 'gh workflow run tests -r x'];
  const ok = [`${D} -f ref=main -f 'inputs[mode]=full'`, `${D} -f ref=x -f 'inputs[mode]=visual-baseline'`, `NBQ_FULL="要测 一年数据量" ${D} -f ref=x`, 'gh workflow run tests.yml --ref main -f mode=quick', 'gh workflow run tests.yml -f mode=full', `${D.replace('tests.yml', 'local-tests.yml')} -f ref=main`, 'gh workflow run tests-fast.yml --ref x', 'gh api repos/a/b/actions/workflows/tests.yml/runs', `echo "${D} -f ref=x"`, `grep -rn "tests.yml/dispatches" docs`, 'bash tools/ci_wait.sh --local 12'];
  T('fullTestsBlock 该拦的都拦', red.every(b), red.filter(c => !b(c)));
  T('fullTestsBlock 该放的都放', !ok.some(b), ok.filter(b));
  const d = G.preDecision({ tool_name: 'Bash', session_id: 'ft1', tool_input: { command: red[0] } })?.hookSpecificOutput;
  T('preDecision：拦下并给出 ci_wait --local，标签进台账', d?.permissionDecision === 'deny' && /^\[nbq:fulltests\] .*ci_wait\.sh --local/.test(d.permissionDecisionReason) && G.gateHitsOf(JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', is_error: true, content: d.permissionDecisionReason }] } })).hits.fulltests === 1, d);
}
console.log(`token_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
