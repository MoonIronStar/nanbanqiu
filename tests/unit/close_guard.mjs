// tools/close_guard.mjs（收尾闭环，Stop 钩子）。反例来自 11-19 真实事故：推完分支没有 @ 所有者，被用户追问才补发。
// 覆盖：未推送 / 无 PR / 没落地也没交接 → 拦，并给出命令（11-23：收尾命令是 land_pr.sh 一条龙，不是「@所有者等审批」）· 已合并 / 已有交接 → 放 · main / 无新提交 / 已退回过一次 / 关闭开关 → 放。
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const G = await import(pathToFileURL(path.join(DIR, 'tools/lib/close_guard.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const base = { branch: 'feat-x', sha: 'abc1234', ahead: 2, pushed: true, pr: { number: 9, draft: false }, comments: [] };
const d = o => G.decide({ ...base, ...o });
T('已推送、有 PR、没落地也没交接 → 拦并给 land_pr 一条龙命令', /land_pr\.sh 9/.test(d({})), d({}));
T('拦截文案不再把「待所有者」当默认收尾，并写明只有红线 / 单向门才停', !/待所有者什么/.test(d({})) && /红线/.test(d({})), d({}));
T('草稿 PR 同样给 land_pr（它会先转 Ready）', /land_pr\.sh 9/.test(d({ pr: { number: 9, draft: true } })));
T('交接留言带别的提交号 → 仍拦', !!d({ comments: ['<!-- nbq-say:交接:zzz9999:aaaaaa -->'] }));
T('交接留言带本提交号 → 放行', d({ comments: ['<!-- nbq-say:交接:abc1234:aaaaaa --> x'] }) === null);
const ok = '<!-- nbq-say:交接:abc1234:aaaaaa --> x';
T('改了经验文档、交接留言没有「经验更新：」→ 拦并说明要补什么', /经验更新/.test(d({ lessons: true, comments: [ok] }) || ''), d({ lessons: true, comments: [ok] }));
T('改了经验文档、交接留言带「经验更新：」→ 放行', d({ lessons: true, comments: [ok + '\n经验更新：预览要写含/不含，已加提案'] }) === null);
T('没改经验文档、交接留言没有「经验更新」→ 仍放行（不误报）', d({ lessons: false, comments: [ok] }) === null);
T('改了经验文档但根本没有交接留言 → 仍按原提示（先落地）', /land_pr\.sh 9/.test(d({ lessons: true }) || ''));
T('PR 已合并（分支还在本地）→ 放行，不误报「没有 PR」', d({ pr: { number: 9, merged: true } }) === null);
T('没有 PR → 拦并提示先开草稿 PR，再 land_pr', /草稿 PR/.test(d({ pr: null })) && /land_pr\.sh/.test(d({ pr: null })), d({ pr: null }));
T('有未推送的提交 → 拦并提示先推送', /先推送/.test(d({ pushed: false })));
T('已落地（land_pr 回帖「已合并」带本提交号）→ 放行', d({ comments: ['<!-- nbq-say:已合并:abc1234:aaaaaa --> x'] }) === null);
T('在 main 上 → 放行', d({ branch: 'main' }) === null);
T('没有比 main 多的提交 → 放行', d({ ahead: 0 }) === null);
T('同一次停止已退回过一次 → 放行', d({ stopHookActive: true }) === null);
T('NBQ_CLOSE_GUARD=0 → 放行', d({ off: true }) === null);
console.log(`\nclose_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
