// 派单前查重叠（overlap_check 带文件参数）：热点文件常有二三十个 PR 在改，逐个 PR 打印看不出「哪个文件最挤」。按文件先给一行汇总。
import { byFile } from '../../tools/overlap_check.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const prs = { 1: { head: 'me', draft: false, files: ['schema.sql'] }, 2: { head: 'a', draft: false, files: ['schema.sql', 'x/y.js'] }, 3: { head: 'b', draft: true, files: ['schema.sql', 'tests/run_all.mjs'] } };
const r = byFile(['schema.sql', 'x/', 'free.js', 'tests/run_all.mjs'], prs, new Map([['schema.sql', 79]]), 'me');
T('最挤的排最前；草稿只计数、非草稿点名', r[0] === '📌 schema.sql：热点（近 14 天 79 次） · 开着的 PR 在改 2 个（非草稿 #2）', r);
T('目录前缀展开到具体文件', r[1] === '📌 x/y.js：开着的 PR 在改 1 个（非草稿 #2）', r);
T('没人改的、自动合并的文件不列；自己分支的 PR 不算', r.length === 2, r);
T('只是热点、没人在改也列出来', byFile(['h.js'], {}, new Map([['h.js', 20]]), '')[0] === '📌 h.js：热点（近 14 天 20 次）');
console.log(`overlap_by_file: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
