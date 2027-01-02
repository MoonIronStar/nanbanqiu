// 省 token 的自动护栏（11-17）：把「一会话一件事 / 别手写轮询 / 同一处改两次没好就停手」从靠人记变成脚本管。
// 由 tools/role_guard.mjs 按钩子事件分发（Stop 已接线；PreToolUse 已接线：Bash / Read / 订阅与唤醒类工具）。
// 安全阀：任何出错 / 读不到 → 放行；每种提醒每个会话只出一次（标记文件），绝不卡死会话。
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { analyze, summary, ASK } from './token_report.mjs';
import { REPO } from './repo.mjs'; import { createDecision, key } from './trigger_policy.mjs'; import { createHash } from 'node:crypto'; import { checkBody } from '../pr_body_check.mjs';
export const PRE_SNIPPET = '"PreToolUse": [{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "node \\"$CLAUDE_PROJECT_DIR/tools/role_guard.mjs\\"", "timeout": 10 }] }]';
const NOSUB = () => process.env.NBQ_NOSUB_K !== undefined ? +process.env.NBQ_NOSUB_K : 60, BIGREAD = () => (+process.env.NBQ_BIGREAD_KB || 20) * 1024, BIGIMG = () => (+process.env.NBQ_BIGIMG_KB || 250) * 1024;   // NBQ_NOSUB_K=0 关掉「大会话拒绝订阅/唤醒」
const WAKE = /subscribe_pr_activity|send_later|ScheduleWakeup|CronCreate/, TRIG = /create_trigger$/;   // create_trigger 单独判：只有每次开新会话的才不重读历史（#346），默认是绑本会话
const GDIR = () => process.env.NBQ_GUARD_DIR || os.tmpdir();
export function ctxNowOf(file) {   // 只读记录尾部 512KB，取最后一次模型调用的上下文大小（token）；出错 → 0（放行）
  try { const st = fs.statSync(file), n = Math.min(st.size, 512 << 10), fd = fs.openSync(file, 'r'); try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, st.size - n);
    const ls = b.toString('utf8').split('\n'); for (let i = ls.length - 1; i >= 0; i--) { if (!ls[i].includes('"usage"')) continue; try { const u = JSON.parse(ls[i]).message?.usage; if (u) return (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) } catch { } } } finally { fs.closeSync(fd) } } catch { }
  return 0;
}
const KB = () => +process.env.NBQ_SESSION_KB || 1024, MIN_EDITS = () => +process.env.NBQ_EDIT_MIN || 4, CTX = () => +process.env.NBQ_CTX_K || 120;   // 上下文超 120K token 就该收尾换会话（比看文件大小准；12-08 由 150 降到 120，与效率工程 §七-4 一致）
const TURN_M = () => +process.env.NBQ_TURN_M || 1;   // 单回合（一条用户消息起）cache 读超 1M token 也提示交接（#1116 第 5 条：工具调用多的回合每步都重读全段）
const HARD = () => process.env.NBQ_HARD_K !== undefined ? +process.env.NBQ_HARD_K : 160, HANDOFF = /【新会话起手】|已开(了|好)?新会话/;   // 12-10 硬线：≥160K 的回合，收尾回复没有「【新会话起手】」就每回合退回（不再只出一次）；NBQ_HARD_K=0 关
const NEWTASK = () => process.env.NBQ_NEWTASK_K !== undefined ? +process.env.NBQ_NEWTASK_K : 150;   // NBQ_NEWTASK_K=0 关掉「大会话里来新请求先判是否新任务」
// ①c 12-08（影子：只提示不拦）：超 150K 的会话里 45% 仍在接新请求、占 cache 读 84%。用户每发一条新消息，上下文 ≥ NEWTASK K 就注入一句：新任务开新会话，延续照做
export function promptNote(input) {
  const k = NEWTASK(); if (!k || !input.transcript_path) return null; const ctx = ctxNowOf(input.transcript_path); if (ctx < k * 1000) return null;
  if (ctx >= HARD() * 1000 && HARD()) return `[nbq:newtask] 本会话上下文已约 ${Math.round(ctx / 1000)}K，超过硬线 ${HARD()}K：每一轮约重读 ${Math.round(ctx / 1000)}K。默认把这条消息当新任务：先 start_session（initiation "offer"）开新会话，brief ≤ 5 行（现状 / 下一步 / 坑；有 Issue 用 \`bash tools/handoff_check.sh --draft <Issue号>\` 出草稿），不在这里做。只有「同一 PR / Issue 的小修或追问」才照做。无论哪种，本轮最终回复末尾必须有一段「【新会话起手】」（≤5 行，可整段复制到新会话），否则 Stop 钩子会退回。（NBQ_HARD_K=0 可关）`;
  return `[nbq:newtask] 本会话上下文已约 ${Math.round(ctx / 1000)}K，每一轮都要整段重读。先判断这条用户消息：①是新任务（不依赖本会话已做 / 已查 / 已定的东西）→ 不在这里做，用 start_session（initiation "offer"）开新会话，brief ≤ 5 行（现状 / 下一步 / 坑；有 Issue 用 \`bash tools/handoff_check.sh --draft <Issue号>\` 出草稿）；②是本会话的延续、小修或追问 → 照常做，不用提这条。（NBQ_NEWTASK_K=0 可关）`;
}

// ①d 12-28 开场自动核对：会话第一条消息点名的 #编号，先查状态再开工（#1865 已做完，仍有 3 个会话开工重跑）。只提示不拦；没编号不联网；查不到 / 超时（约 5 秒）静默
export const issueRefs = s => [...new Set([...String(s || '').matchAll(/(?<![\w&/#])#(\d{1,5})(?!\w)/g)].map(m => +m[1]))].filter(Boolean);
const ghLook = ns => {   // 并发查，总共最多 5 秒；issues 接口同时认 Issue 和 PR
  const r = spawnSync('bash', ['-c', 'for n in "$@"; do gh api "repos/$0/issues/$n" --jq "{number,state,pull_request}" 2>/dev/null & done; wait', REPO, ...ns.map(String)], { encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL' }), out = {};
  for (const l of (r.stdout || '').split('\n')) try { const o = JSON.parse(l); out[o.number] = o } catch { }
  return out;
};
export function openNote(prompt, look = ghLook) {
  try {
    const all = issueRefs(prompt), ns = all.slice(0, 5); if (!ns.length) return null;
    const got = look(ns), st = ns.filter(n => got[n]).map(n => { const o = got[n], pr = o.pull_request; return o.state === 'open' ? [n, '开着', 0] : pr && !pr.merged_at ? [n, '未合并就关闭', 0] : [n, pr ? '已合并' : '已关闭', 1] });
    if (!st.length) return null;
    return `[nbq:done] ${st.map(([n, t]) => `#${n} ${t}`).join(' · ')}` + (st.length === all.length && st.every(x => x[2]) ? '。点名的都已完成：先核对是否已做完，做完就说明并结束，不重跑测试。' : '');
  } catch { return null }
}
const answered = f => { try { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 20); try { return b.toString('utf8', 0, fs.readSync(fd, b, 0, b.length, 0)).includes('"type":"assistant"') } finally { fs.closeSync(fd) } } catch { return false } };   // 记录里已有回复 = 续接的会话，不是第一条
export const firstNote = input => once(input, 'open') || answered(input.transcript_path) ? null : openNote(input.prompt);

// 只留「会被执行的文字」再匹配（01-02 两次误拦）：heredoc 正文与引号里的话去掉；bash/sh/zsh 的 -c、eval、喂给 shell 的 heredoc、双引号里的 $( ) 照样认，防绕过
export function stripHeredoc(cmd) {
  const out = [], want = [];
  for (const line of String(cmd).split('\n')) {
    const h = want[0];
    if (h) { if (line.replace(/^\t+/, '') === h.end) want.shift(); else if (h.run) out.push(line); else if (!h.quoted) out.push(...(line.match(/\$\([^()]*\)/g) || [])); continue }
    out.push(line);
    for (const m of line.matchAll(/(?<!<)<<-?\s*(['"]?)([A-Za-z_]\w*)\1/g)) want.push({ end: m[2], quoted: !!m[1], run: /(^|[;&|(]\s*)(bash|sh|zsh)\b[^;&|]*$/.test(line.slice(0, m.index)) });
  }
  return out.join('\n');
}
const subs = s => { const out = []; for (let i = 0; i < s.length; i++) { if (s[i] === '`') { const j = s.indexOf('`', i + 1); if (j > 0) { out.push(s.slice(i, j + 1)); i = j } } else if (s.startsWith('$(', i)) { let d = 1, j = i + 2; for (; j < s.length && d; j++) d += s[j] === '(' ? 1 : s[j] === ')' ? -1 : 0; out.push(s.slice(i, j)); i = j - 1 } } return out };
function unquote(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\') { out += c + (s[++i] ?? ''); continue }
    if (c === '#' && (!i || /[\s;&|(]/.test(s[i - 1]))) { const j = s.indexOf('\n', i); i = (j < 0 ? s.length : j) - 1; continue }
    if (c !== '"' && c !== "'") { out += c; continue }
    let j = i + 1; while (j < s.length && s[j] !== c) j += c === '"' && s[j] === '\\' ? 2 : 1;
    const q = s.slice(i + 1, j); i = j;
    if (/(\b(bash|sh|zsh)\s+(-\w+\s+)*-\w*c|\beval)\s*$/.test(out)) out += '\n' + unquote(q) + '\n';
    else if (!/[\s;&|]/.test(q)) out += q;   // 单个词（网址、秒数、子命令）保留
    else out += c === '"' ? `"${subs(q).map(unquote).join(' ')}"` : "''";
  }
  return out;
}
export const codeOnly = cmd => unquote(stripHeredoc(cmd));
// 命令位置：行首 / ; & | ( { ` 之后，或 do then timeout xargs 这类前缀词之后
const GH_Q = /(?:^|[\n;&|({`]|\b(?:do|then|else|elif|if|while|until|time|exec|command|nohup|env)\s|\bxargs\b[^|;&\n]*\s|\btimeout\s+\S+\s)[ \t]*(?:!\s*)?(?:\w+=\S*\s+)*gh\s+(pr\s+(view|checks|status|list)|issue\s+(view|list))\b/;

// ① 手写轮询 / 会 403 重试的命令 → 直接拒绝并给替代品（PreToolUse）
export function pollingBlock(cmd) {
  if (typeof cmd !== 'string' || /tools\/(ci_wait|pr_state|pr_merge|gate)\.sh/.test(cmd.split(/[;&|\n]/)[0])) return null;
  const code = codeOnly(cmd);
  if (GH_Q.test(code)) return '`gh pr view/checks/list`、`gh issue view/list` 在云会话里走 GraphQL 会 403 并白白重试（11-19 又踩）。查状态用 `bash tools/pr_state.sh <PR号> status`；列表 / 详情用 REST：`gh api "repos/' + REPO + '/pulls?state=open"`、`gh api repos/' + REPO + '/issues/<号>`；等 CI 用 `bash tools/ci_wait.sh <PR号>`。';
  // 读输入的 while read 循环（没有 sleep）是逐条处理，不算轮询
  if (/\b(while|until)\b[\s\S]*\bsleep\b[\s\S]*\bdone\b/.test(code) || /\b(while|until)\b(?!\s+(?:\w+=\S*\s+)*read\b)[\s\S]*\b(gh|curl)\b[\s\S]*\bdone\b/.test(code) || /\bsleep\s+\d+[\s\S]*\bgh\s+(api|run)\b/.test(code) || /\bgh\s+(api|run)\b[\s\S]*\bsleep\s+\d+/.test(code)) return '别手写轮询循环：等 CI 用 `bash tools/ci_wait.sh [提交号|PR号]`；有 PR 订阅就推完结束本轮，事件会唤醒你。';
  return null;
}
// ①f gh 直调有现成脚本的高频项 → 拦一次（12-09 影子提示，#1103 第 2 项实测没降，12-27 升级；本机 7 天 Bash 7024 次里一段命令以 gh 开头的 1821 次，读 PR 详情 312 次、其中不带 --jq 整份 JSON 110 次，读 CI 运行约 170 次）
//   写操作（-X / -f / -F / --input）、取 PR 文件列表 / 评论 / 正文、看失败日志（--log）放行；同一会话同一种只提示一次（见 preDecision）
export function ghDirectNote(cmd) {
  if (typeof cmd !== 'string' || process.env.NBQ_GHDIRECT === '0') return null;
  for (const seg of stripHeredoc(cmd).split(/\n|;|&&|\|\|/)) {
    const m = /^\s*(?:\w+=\S*\s+)*gh\s+(api|run)\s+(.*)$/.exec(seg); if (!m) continue;
    const a = m[2], q = /(?:--jq|-q)[\s=]+(?:(['"])(.*?)\1|(\S+))/.exec(a), jq = q ? q[2] ?? q[3] : undefined;
    if (/(^|\s)(-X|--method|-f|-F|--field|--raw-field|--input)(\s|=|$)/.test(a)) continue;
    if (m[1] === 'run') { if (/^(list|view|watch)\b/.test(a) && !/--log/.test(a)) return { k: 'ci', r: '`gh run list/view/watch` 查 CI → 用 `bash tools/ci_wait.sh [提交号|PR号]`（一次等到出结果，只打印结论和失败项）；看失败日志 `gh run view <id> --log-failed` 不提示。' }; continue }
    if (/\/actions\/(runs|workflows\/[^/\s'"]+\/runs)\b(?!\/\S*\/(logs|jobs\/\S*\/logs))/.test(a) && !/\/(jobs|timing|artifacts)\b/.test(a) && !/(^|\s)--paginate\b/.test(a)) return { k: 'ci', r: '直接读 `actions/runs` 查 CI 状态 → 用 `bash tools/ci_wait.sh [提交号|PR号]`；核上线用 `bash tools/gate.sh <提交号>`。做 CI 统计 / 复盘（jobs、耗时）不用管这条。' };
    if (/\/pulls\/(\d+|\$\{?\w+\}?)(['"\s?]|$)/.test(a) && (jq === undefined || /^[\s\[\]().,"|@\w\\=:${}-]*$/.test(jq) && !/\b(body|title|labels|user|requested_reviewers|base)\b/.test(jq) && /\b(state|merged|draft|head|mergeable\w*|merge_commit_sha)\b/.test(jq)))
      return { k: 'pr', r: jq === undefined ? '`gh api …/pulls/<号>` 不带 --jq 会整份 PR JSON（约 20KB）进上下文，之后每轮重读。查状态用 `bash tools/pr_state.sh <PR号> status`（分支 / 头提交 / 草稿 / 是否合并 / 落后 main）；要别的字段加 `--jq`。' : '查 PR 状态 / 是否合并 / 头提交 → `bash tools/pr_state.sh <PR号> status` 一行全给；合不合得了用 `bash tools/pr_merge.sh <PR号> --check`。' };
  }
  return null;
}
// ①g2 对非 main 分支手动触发整套 tests → 拦下（01-01 分钟核对：12-21~27 手动 full 71 次、6123 分钟、每次约 86；几乎都是草稿 / 集成分支拿它当本机测试，冒烟代跑约十几分钟就够）
//   放行：main、visual-baseline（重拍截图）、命令里写了 NBQ_FULL="原因"。只认命令位置上的 gh，grep / echo 里提到不算
export function fullTestsBlock(cmd) {
  if (typeof cmd !== 'string') return null;
  for (const seg of cmd.replace(/\\\n/g, ' ').split(/\n|;|&&|\|\|/)) {
    const m = /^\s*(?:(?:do|then|else)\s+)?((?:\w+=(?:"[^"]*"|'[^']*'|\S*)\s+)*)gh\s+(api|workflow\s+run)\s+(.*)$/.exec(seg); if (!m) continue;
    const api = m[2] === 'api', a = m[3];
    if (!(api ? /\/workflows\/tests\.yml\/dispatches/ : /(^|\s)['"]?tests(\.yml)?['"]?(\s|$)/).test(a)) continue;
    const ref = /(?:\bref=|--ref[\s=]+|-r\s+)['"]?([^\s'"]+)/.exec(a)?.[1] ?? (api ? '' : 'main');
    if (ref === 'main' || /mode\]?=['"]?visual-baseline/.test(a) || /\bNBQ_FULL=(?:"[^"]+"|'[^']+'|[^\s"']+)/.test(m[1])) continue;
    return '对分支手动触发整套 tests 每次约 86 分钟机器时间。要测草稿 / 集成分支用 `bash tools/ci_wait.sh --local <PR号|提交号>`（按改动选测，公共层自动只跑冒烟集；绿了转 Ready 也认）；只查一两项加 `--grep=<名字>`。完整浏览器测试转 Ready 后自动跑。确实要整套（如一年数据量性能）：命令前加 NBQ_FULL="原因"。';
  }
  return null;
}
// ①d 对「没有 --help 的脚本」传 --help / -h = 脚本会被真跑（11-29：actions_usage.mjs --help 真跑了 5 分钟全量报表）→ 先拒绝，叫去读文件头注释；脚本自己处理 --help 的放行
export function noHelpBlock(cmd, root = process.cwd()) {
  if (typeof cmd !== 'string') return null;
  const m = cmd.match(/(?:node|bash)\s+((?:\.\/)?tools\/[\w./-]+\.(?:mjs|sh|py))((?:\s+[^\s;&|]+)*?)\s+(?:--help|-h)(?=\s|$|[;&|])/);
  if (!m) return null;
  let src = ''; try { src = fs.readFileSync(path.join(root, m[1]), 'utf8') } catch { return null }   // 读不到 → 放行
  if (/--help|\[ *"\$\{?1[:-]*\}?" *= *-h|-h\)/.test(src)) return null;
  return `\`${m[1]}\` 没有 --help，传了会被当普通参数真跑（11-29 实例：跑了 5 分钟全量报表）。先看文件头注释：\`head -20 ${m[1]}\`；重活先用小窗口，后台跑、输出写文件。`;
}
// ①e 开 PR 那一刻就核描述（12-08，同类第二次：12-06 经验 + #1118 被 land_pr 退回）：规则全用 pr_body_check.mjs 的 checkBody，不另写；
//   正文取 --body-file / -F 文件（gh api 的 body=@文件），内联 --body 就拿整条命令当正文（只会少拦不会误拦）；改动文件 = origin/main...HEAD。出错 / 读不到 → 放行；NBQ_PRBODY=0 可关
// 12-09 影子（#1103 4e：#1132 / #1133 漏过）：loose 多认两种写法——`gh api …/pulls … -X POST`（POST 写在后面）、正文路径带 `$变量`（取同一条命令里的赋值或环境变量展开）、正文文件由同一条命令的 `cat > 文件 <<EOF` 现写；
//   loose 命中只提示（preDecision 注入 [nbq:prgap]），不拦；12-16 看误报再决定转拦
const expandVars = (p, cmd) => { const v = {}; for (const m of cmd.matchAll(/(?:^|[\s;&|(])(\w+)=("[^"]*"|'[^']*'|[^\s;&|]+)/g)) v[m[1]] = m[2].replace(/^['"]|['"]$/g, ''); return p.replace(/\$\{?(\w+)\}?/g, (m, k) => v[k] ?? process.env[k] ?? m) };
export function prBodyBlock(cmd, root = process.cwd(), files = null, { loose = false } = {}) {
  if (typeof cmd !== 'string' || process.env.NBQ_PRBODY === '0' || /NBQ_PRBODY=0/.test(cmd)) return null;
  const at = re => new RegExp('(?:^|[;&|\\n(]\\s*)(?:\\w+=\\S*\\s+)*gh\\s+' + re).test(cmd);   // 只认一段命令开头的 gh（grep / echo 里提到不算）
  const api = at('api\\b[^\\n]*-X\\s*POST\\b[^\\n]*/pulls\\b(?!/)') || (loose && at('api\\b[^\\n]*/pulls\\b(?!/)[^\\n]*-X\\s*POST\\b'));
  if (!api && !at('pr\\s+create\\b')) return null;
  const f = api ? /\bbody=@(\S+)/.exec(cmd) : /(?:--body-file|-F)[\s=]+(['"]?)([^\s'"]+)\1/.exec(cmd);
  let body = '';
  if (f) { let p = f[api ? 1 : 2]; if (loose) p = expandVars(p, cmd);
    try { body = fs.readFileSync(path.resolve(root, p), 'utf8') } catch {   // loose：正文文件常由同一条命令的 heredoc 现写，钩子时还不存在 → 从命令里取
      const h = loose && [...cmd.matchAll(/cat\s*>\s*(\S+)\s*<<-?\s*(['"]?)(\w+)\2\n([\s\S]*?)\n\3(?=\n|$)/g)].find(m => expandVars(m[1], cmd) === p); if (!h) return null; body = h[4] } }
  else if (api ? /\bbody=/.test(cmd) : /(^|\s)(--body|-b)[\s=]/.test(cmd)) body = cmd;
  if (!files) { const r = spawnSync('git', ['diff', '--name-only', 'origin/main...HEAD'], { cwd: root, encoding: 'utf8', timeout: 4000 }); if (r.status !== 0) return null; files = r.stdout.split('\n').filter(Boolean) }
  if (!files.length) return null;
  let bad; try { bad = checkBody(body, files, { created: new Date().toISOString() }) } catch { return null }
  return bad.length ? `PR 描述过不了 tools/pr_body_check.mjs（land_pr.sh 转 Ready 时会退回）：${bad.join('；')}。按 .github/pull_request_template.md 补齐再开（风险类别写成 \`- [x] 小修小补\` / \`- [x] 较大风险\`）；确认无关可在命令前加 NBQ_PRBODY=0。` : null;
}
const hint = (k, r) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `[nbq:${k}] ${r}` } });   // 影子：只提示
const deny = (k, r) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: `[nbq:${k}] ${r}` } });   // [nbq:种类] 标签 = 台账数命中用（只认真实记录位置，见 gateHitsOf）
// ①b 大会话里订阅 PR / 设兜底唤醒 → 每个通知回合都整段重读历史（实测 0.23–0.42M，输出只有几百 token）。大会话（≥NOSUB K）直接拒绝，给替代
export function wakeBlock(tool, ctx) {
  const k = NOSUB(); if (!k || !WAKE.test(String(tool)) || ctx < k * 1000) return null;
  return `上下文已约 ${Math.round(ctx / 1000)}K：大会话里订阅 PR / 设唤醒，每次事件都要整段重读。等 CI 用 \`bash tools/ci_wait.sh <PR号>\`（在 shell 里等，不占回合）；等复核的 PR 推完就结束本轮，复核后开小会话合并。（NBQ_NOSUB_K=0 可关）`;
}
// ①b2 硬线以上的会话里跑落地：等待结束时整段重读，之后每次补救都一样贵 → 提示交给小会话（只提示，--dry 不管）
export function landNote(cmd, ctx) {
  const k = HARD(); if (!k || ctx < k * 1000 || !/(^|[;&|\n]\s*)(\w+=\S*\s+)*bash\s+tools\/land_pr\.sh\s+\d+(?![^\n;&|]*--(dry|check))/.test(String(cmd || ''))) return null;
  return `上下文已约 ${Math.round(ctx / 1000)}K（硬线 ${k}K）：别在这个会话里等落地。推完交给小会话（brief：PR 号 + bash tools/land_pr.sh <号>；接手用 pr_state.sh <号> take "原因"），本会话结束本轮。`;
}
// ①b3 回合内超长（复盘 12-29：超 200K 的会话两周 12 → 85 个、占 token 73%）：回合末和新消息的提醒管不到长自主回合 → 跑命令前拦一次（01-02：只提示没降），并在本地写好交接草稿；再跑即放行
const LONGK = () => process.env.NBQ_LONG_K !== undefined ? +process.env.NBQ_LONG_K : 180;
export function longTurnNote(ctx) {
  const k = LONGK(); if (!k || ctx < k * 1000) return null;
  return `上下文已约 ${Math.round(ctx / 1000)}K：每一步都重读整段。把手上这一件做完就收尾——写交接（做到哪、下一步、PR 号），剩下的开新会话做。（只拦这一次，再跑一次即放行；NBQ_LONG_K=0 可关）`;
}
const sidOf = input => String(input.session_id || path.basename(input.transcript_path || 'x')).replace(/[^\w-]/g, '').slice(0, 64) || 'x';
export function handoffDraft(input) {   // 只用本机 git，不联网；写不成返回 null
  try {
    const git = (...a) => spawnSync('git', a, { cwd: input.cwd || process.cwd(), encoding: 'utf8', timeout: 3000 }), br = git('rev-parse', '--abbrev-ref', 'HEAD'); if (br.status !== 0) return null;
    const out = a => git(...a).stdout.trimEnd(), dirty = out(['status', '--porcelain']).split('\n').filter(Boolean), f = path.join(GDIR(), `nbq-handoff-${sidOf(input)}.md`);
    fs.writeFileSync(f, `# 交接草稿\n- 分支：${br.stdout.trim()}\n- 头提交：${out(['rev-parse', '--short', 'HEAD'])}\n- 未提交（${dirty.length}）：\n${dirty.slice(0, 20).join('\n') || '无'}\n- 近 3 个提交：\n${out(['log', '-3', '--oneline'])}\n- 做到哪：\n- 下一步：\n- PR 号：\n`);
    return f;
  } catch { return null }
}
// ①c 整读大文件（进度记录.md 等）→ 先 grep 定位，再 offset / limit 读几十行
export function bigReadBlock(tool, inp, size) {
  if (tool !== 'Read' || !inp) return null;
  // 11-22：读一张 600KB 的图 = 以后每一轮都重带它（每日球局海报会话读了几十张）→ 大图拦下，读预览图 / 拼图
  if (/-看\.jpe?g$/i.test(inp.file_path || '') && size > BIGIMG()) return `${path.basename(inp.file_path)} 有 ${Math.round(size / 1024)}KB：已经是预览图但仍超限。再缩一档再读：python3 -c "from PIL import Image;i=Image.open('原图');i.thumbnail((400,540));i.convert('RGB').save('/tmp/小看.jpg',quality=70)"。`;
  if (/\.(png|jpe?g|gif|webp)$/i.test(inp.file_path || '')) return size > BIGIMG() ? `${path.basename(inp.file_path)} 有 ${Math.round(size / 1024)}KB：别读原图。看效果读同目录的「-看.jpg」预览（540 宽）或拼图；没有就先缩：python3 -c "from PIL import Image;i=Image.open('原图');i.thumbnail((540,720));i.save('/tmp/看.jpg',quality=80)"。真要看细节用 PIL 裁一小块再读。` : null;
  if (inp.limit || inp.offset || /\.pdf$/i.test(inp.file_path || '') || !(size > BIGREAD())) return null;
  return `${path.basename(inp.file_path)} 有 ${Math.round(size / 1024)}KB：别整读。先 grep 定位，再用 offset / limit 读相关几十行。`;
}
const once = (input, kind) => {   // 已提示过 → true；否则记下并返回 false（标记文件，出错当没提示过）
  const m = path.join(GDIR(), `nbq-guard-${sidOf(input)}-${kind}`);
  if (fs.existsSync(m)) return true; try { fs.writeFileSync(m, '1') } catch { return true } return false;   // 标记写不下去 → 当提示过（否则每次都拦，卡死）
};
export function preDecision(input) {
  const tool = input.tool_name, inp = input.tool_input || {};
  if (tool === 'Bash') {
    const r = pollingBlock(inp.command); if (r) return deny('poll', r); const root = process.env.CLAUDE_PROJECT_DIR || process.cwd(), nh = noHelpBlock(inp.command, root); if (nh) return deny('nohelp', nh); const pb = prBodyBlock(inp.command, root); if (pb) return deny('prbody', pb); const ft = fullTestsBlock(inp.command); if (ft) return deny('fulltests', ft);   // 12-29：原来三类都记 poll，台账数不出哪类在拦（拦的范围没变）
    const q = prBodyBlock(inp.command, root, null, { loose: true }); if (q) return hint('prgap', q + '（影子：这次只提示不拦）');   // 12-09 #1103 4e 三处漏口
    const n = landNote(inp.command, input.transcript_path ? ctxNowOf(input.transcript_path) : 0); if (n && !once(input, 'land')) return hint('landctx', n);
    const lt = longTurnNote(input.transcript_path ? ctxNowOf(input.transcript_path) : 0); if (lt && !once(input, 'longturn')) { const f = handoffDraft(input); return deny('longturn', lt + (f ? ` 交接草稿已写到 ${f}（补上做到哪、下一步、PR 号）。` : '')) }   // R051：长自主回合碰不到回合末硬线
    const g = ghDirectNote(inp.command); if (!g || once(input, 'gh-' + g.k)) return null;   // 12-27 影子没降 → 升级成拦（#1103 4b）：同会话同种只拦第一次，确实要原始数据就再调一次，不会死锁
    return deny('ghdirect', g.r + '（只拦这一次：确实要原始数据，再跑一次即放行；NBQ_GHDIRECT=0 可关）');
  }
  if (tool === 'Read') { let size = 0; try { size = fs.statSync(inp.file_path).size } catch { } const r = bigReadBlock(tool, inp, size); return r ? deny('bigread', r) : null }
  if (TRIG.test(String(tool))) return triggerDecision(input);
  if (WAKE.test(String(tool))) {   // 只拦第一次（协作者 #346 的设计：用户明确要就再调一次放行，不会死锁）；命中数进台账，由周体检判这样够不够
    const r = wakeBlock(tool, input.transcript_path ? ctxNowOf(input.transcript_path) : 0); if (!r) return null;
    if (once(input, 'wake')) return null;
    return deny('wake', r + '（只拦这一次：用户明确要订阅 / 唤醒，再调一次即放行）');
  }
  return null;
}

// ①g 建定时任务（12-28）：判据在 trigger_policy.mjs；同一个任务只拦一次。出错放行，但让人看见。NBQ_TRIG=0 关
function triggerDecision(input) {
  if (process.env.NBQ_TRIG === '0') return null;
  try {
    const d = createDecision(input.tool_input, input.transcript_path ? ctxNowOf(input.transcript_path) : 0, NOSUB() * 1000); if (!d) return null;
    if (once(input, 'trig-' + createHash('sha1').update(key(input.tool_input)).digest('hex').slice(0, 12))) return null;
    return d.deny ? deny('wake', d.deny + '（这个任务只拦这一次：确有需要，原样再调一次即放行；NBQ_TRIG=0 可关）') : hint('trig', d.hint);
  } catch (e) { return { systemMessage: `[nbq:trig] 定时任务护栏出错已放行：${e?.message || e}` } }
}

// ② 对话记录里同一文件被 Edit / Write 的次数（≥ min 的）
export function repeatedEdits(jsonl, min = 4) {
  const c = new Map(); for (const l of jsonl.split('\n')) { if (!l.includes('"tool_use"')) continue; let o; try { o = JSON.parse(l) } catch { continue }
    const m = o.message && o.message.content; if (!Array.isArray(m)) continue;
    for (const b of m) if (b && b.type === 'tool_use' && /^(Edit|Write|MultiEdit)$/.test(b.name) && b.input && b.input.file_path) c.set(b.input.file_path, (c.get(b.input.file_path) || 0) + 1) }
  return [...c].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]);
}

// ③ Stop 时的提醒（返回理由或 null）：会话太长 → 交接换新会话；同一文件改了 ≥ N 次 → 先停手取证
export function stopNudges({ bytes, edits, done = new Set(), ctx = 0, report = '', ask = false, turnRead = 0, lastMsg = '', stopActive = false }) {
  const out = [];
  // 硬线（12-10）：108K→181K 的澳网会话里 [nbq:long] 只出一次、之后再无约束。超线后每个回合收尾都要有「【新会话起手】」；stop_hook_active 时放行（一次退回后不再循环）
  if (HARD() && ctx >= HARD() * 1000 && !HANDOFF.test(lastMsg) && !stopActive) out.push(['long', `本会话上下文已约 ${Math.round(ctx / 1000)}K（硬线 ${HARD()}K）：每轮要整段重读，越往后越贵。本回合收尾必须：① 在最终回复末尾写一段「【新会话起手】」——≤5 行（现状 / 下一步 / 坑；有 Issue 号 + \`bash tools/handoff_check.sh --draft <号>\`），可整段复制；② 有未做的事就用 start_session 开好新会话。之后别在本会话接新任务。（这条每回合都出，直到回复里有「【新会话起手】」或已开新会话；NBQ_HARD_K=0 可关）`, true]);
  if (out.length) return out;
  const heavy = turnRead > TURN_M() * 1e6;
  if ((bytes > KB() * 1024 || ctx > CTX() * 1000 || heavy) && !done.has('long') && !(HARD() && ctx >= HARD() * 1000)) out.push(['long', `${report ? '本会话用量（自动统计）：\n' + report + '\n' : ''}${heavy ? `这一回合 cache 读已约 ${(turnRead / 1e6).toFixed(1)}M token（> ${TURN_M()}M）；` : ''}本会话上下文已约 ${Math.round(ctx / 1000)}K token、记录 ${Math.round(bytes / 1024)} KB：长会话每一轮都要重读全部历史，越往后越贵。把这件事收尾，然后用 ≤ 5 行写「现状 / 下一步 / 踩过的坑」（有 Issue 先跑 \`bash tools/handoff_check.sh --draft <Issue号>\` 出草稿；贴到对应 Issue 或 PR 评论，不另建文件），建议用户新开会话只读这段，别在这个会话里接着做下一件事。`]);
  if (edits.length && !done.has('edits')) out.push(['edits', `同一文件已改 ${edits.slice(0, 3).map(([f, n]) => `${path.basename(f)}×${n}`).join('、')} 次。如果是在排查同一个问题而它还没好：先停手，不再改——① 全局 grep 同名 / 同类写法 ② 沿祖先链往上查（根因常在祖先容器上，不在出问题的元素上）③ 列 2–3 个假设并写明怎么证伪 ④ 一次性取证（一条只读 SQL / 一张截图 / 一行日志），再动手。若只是在写新功能，忽略本条。`]);
  if (ask && !done.has('ask')) out.push(['ask', '收尾在问「要我…吗」：每问一次 = 多一个整段历史重读的回合（约 0.4–0.5M）。不是红线 / 单向门（ADR 0012）就直接做完再汇报，别问；真要所有者定的，一次问清并给推荐。']);
  return out;
}
export function stopReason(input, { dir = os.tmpdir() } = {}) {
  const f = input.transcript_path; if (!f) return null; const sid = String(input.session_id || path.basename(f)).replace(/[^\w-]/g, '').slice(0, 64) || 'x';
  const mark = k => path.join(dir, `nbq-guard-${sid}-${k}`), done = new Set(['long', 'edits', 'ask'].filter(k => fs.existsSync(mark(k))));
  const st = fs.statSync(f); let tail = ''; if (done.size < 3) { const n = Math.min(st.size, 32 << 20), fd = fs.openSync(f, 'r'); try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, st.size - n); tail = b.toString('utf8') } finally { fs.closeSync(fd) } }
  const r = done.has('long') || !tail ? null : analyze(tail), ctxHard = ctxNowOf(f);
  const hits = stopNudges({ lastMsg: String(input.last_assistant_message || ''), stopActive: !!input.stop_hook_active, bytes: st.size, edits: done.has('edits') ? [] : repeatedEdits(tail, MIN_EDITS()), done, ctx: r ? r.ctxNow : ctxHard, report: r ? summary(r) : '', turnRead: r ? r.lastRead : 0, ask: !done.has('ask') && ASK.test(String(input.last_assistant_message || '').trim()) }); if (!hits.length) return null;
  for (const [k, , again] of hits) if (!again) try { fs.writeFileSync(mark(k), '1') } catch { }
  return (hits.some(h => h[2]) ? '【省 token 硬线提醒，超线每回合都出】\n' : '【省 token 提醒，只出一次】\n') + hits.map(h => `· [nbq:${h[0]}] ` + h[1]).join('\n');
}

// ④ 机器台账（11-17）：每个会话一行纯数字（无对话内容）写进 Issue #349，所有者与协作者两侧同一份代码；每周一定时任务读它，判每条闸门「有没有效 / 过没过时」。NBQ_LEDGER=0 不上报。
export const LEDGER_ISSUE = 349, HIT_KINDS = ['long', 'edits', 'poll', 'wake', 'bigread', 'ask', 'newtask', 'ghdirect', 'nohelp', 'prbody', 'longturn', 'fulltests'];
// 11-29（#879）改口径：以前全文匹配标签，读源码 / 文档、记录里的副本也计数（虚高，此日之前的 hits= / blocks= 不可比）。现在只认三处：
//   钩子拒绝 = is_error 的工具结果以拒绝信息开头；Stop 提醒 = isMeta 的「Stop hook …」消息里「· [nbq:种类]」行；
//   脚本闸门 = Bash 输出里以脚本实际打印格式出现的行（新增闸门照这个格式写，单测按脚本里的闸门名核对）
const DENIED = /^(?:PreToolUse:\S+ hook (?:blocking )?error[^\n]*?)?\[nbq:(poll|wake|bigread|ghdirect|nohelp|prbody|fulltests)\]/, STOPPED = /^· \[nbq:(long|edits|ask)\]/gm;
const PRINTED = [/^\s*(?:推送被拦下|提交被拦下|提醒|❌ |⚠️ )\[nbq:(?:block|warn):([\w-]+)\]/, /^\s*(?:如果这个 PR 就是你这个会话开的|→ 有没满足的项，没有合并|doc_budget: \d+ 份文档).*\[nbq:block:([\w-]+)\]\s*$/];
const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => typeof x === 'string' ? x : x?.text || '').join('\n') : '';
export function gateHitsOf(jsonl) {
  const hits = {}, blocks = {}, bash = new Set(), add = (m, k) => { m[k] = (m[k] || 0) + 1 };
  for (const l of String(jsonl).split('\n')) {
    if (!l.includes('"tool_use"') && !l.includes('[nbq:')) continue; let o; try { o = JSON.parse(l) } catch { continue }
    const c = o.message?.content;
    if (o.type === 'assistant' && Array.isArray(c)) for (const x of c) if (x?.type === 'tool_use' && x.name === 'Bash') bash.add(x.id);
    if (o.type === 'attachment' && o.attachment?.type === 'hook_additional_context') { const t = textOf(o.attachment.content), e = o.attachment.hookEvent;   // 钩子注入的提示（12-08 newtask、12-09 ghdirect）
      if (e === 'UserPromptSubmit' && /^\[nbq:newtask\]/m.test(t)) add(hits, 'newtask'); else if (e === 'PreToolUse') for (const k of ['ghdirect', 'longturn']) if (new RegExp(`^\\[nbq:${k}\\]`, 'm').test(t)) add(hits, k) }
    if (o.type !== 'user') continue;
    if (o.isMeta && /^Stop hook (feedback|blocking error)/.test(textOf(c))) for (const [, k] of textOf(c).matchAll(STOPPED)) add(hits, k);
    if (Array.isArray(c)) for (const x of c) {
      if (x?.type !== 'tool_result') continue; const t = textOf(x.content), d = x.is_error && DENIED.exec(t);
      if (d) add(hits, d[1]); else if (bash.has(x.tool_use_id)) for (const line of t.split('\n')) { const g = PRINTED.map(re => re.exec(line)).find(Boolean); if (g) add(blocks, g[1]) }
    }
  }
  return { hits, blocks };
}
export const blockCounts = jsonl => Object.entries(gateHitsOf(jsonl).blocks).map(([g, n]) => `${g}:${n}`).join(',') || '-';   // 台账末尾 blocks=（#410）
export function ledgerLine(jsonl, login, now = new Date()) {   // 格式固定，周任务按它解析；只含数字和登录名
  const r = analyze(jsonl), n = gateHitsOf(jsonl).hits, hits = HIT_KINDS.map(k => `${k}:${n[k] || 0}`).join(',');
  return `NBQ-LEDGER v1 | ${String(login).replace(/[^\w-]/g, '')} | ${now.toISOString().slice(0, 10)} | human=${r.human} notif=${r.notif} | readPerHuman=${r.readPerHuman} | notifShare=${r.read ? Math.round(r.notifRead * 100 / r.read) : 0} | ctxMax=${Math.round(r.ctxMax / 1000)}K | ctx0=${Math.round(r.ctx0 / 1000)}K | callsPerHuman=${r.callsPerHuman} | asks=${r.asks} | hits=${hits} | blocks=${blockCounts(jsonl)}`;
}
export function postLedger(input, { dir = os.tmpdir(), run = spawnSync, now = Date.now() } = {}) {
  try {
    if (process.env.NBQ_LEDGER === '0' || !input.transcript_path) return null;
    const sid = String(input.session_id || path.basename(input.transcript_path)).replace(/[^\w-]/g, '').slice(0, 64) || 'x', mark = path.join(dir, `nbq-guard-${sid}-ledger`);
    let id = ''; try { const st = fs.statSync(mark); if (now - st.mtimeMs < 300e3) return null; id = fs.readFileSync(mark, 'utf8').trim() } catch { }   // 每会话至多每 5 分钟写一次（同一条评论原地更新）
    const sz = fs.statSync(input.transcript_path).size, n = Math.min(sz, 32 << 20), fd = fs.openSync(input.transcript_path, 'r'); let tail; try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, sz - n); tail = b.toString('utf8') } finally { fs.closeSync(fd) }
    if (analyze(tail).human < 3) return null;   // 太短的会话不记，免噪音
    const who = run('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8', timeout: 6000 }); if (who.status !== 0) return null;
    const body = ledgerLine(tail, who.stdout.trim()), base = `repos/${REPO}/issues`;
    const r = id ? run('gh', ['api', '-X', 'PATCH', `${base}/comments/${id}`, '-f', `body=${body}`, '--jq', '.id'], { encoding: 'utf8', timeout: 8000 }) : run('gh', ['api', '-X', 'POST', `${base}/${LEDGER_ISSUE}/comments`, '-f', `body=${body}`, '--jq', '.id'], { encoding: 'utf8', timeout: 8000 });
    if (r.status === 0 && /^\d+$/.test(String(r.stdout).trim())) { fs.writeFileSync(mark, String(r.stdout).trim()); return body }
  } catch { }
  return null;
}
// 开会话时自动注入的常驻规矩（不放 CLAUDE.md，不占规则预算；每个会话、每个人拉到仓库就得到同一份；协作者 #346）
export const START_NOTE = '省 token 常驻规矩：①授权前置——被点名的任务按交接一路做到合并，只在红线 / 单向门才停，不以「要我开始吗/是否继续」收尾；②等复核或等 CI 的 PR：推完就结束本轮，不订阅、不设兜底唤醒；③一件事一个会话，合并或交接后换新会话；④查状态只用 pr_state.sh / ci_wait.sh / pr_merge.sh <号> --check；列 PR / Issue 用 gh api REST，别写 gh pr|issue view|list，也别手写 sleep 轮询（会被拦，白费一轮）。';
