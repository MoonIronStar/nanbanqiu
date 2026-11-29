// 防再发（11-29 迁到组织时加）：代码、脚本、钩子、工作流里不许再写死「owner/nanbanqiu」。仓库名只在 tools/lib/repo.mjs 的兜底常量里出现一次。
//   为什么：写死的名字在仓库转移 / 改名后，跳转能救 git 和 API，救不了 github.repository 之类的比较——会静默失效（每日海报出图曾因此差点停掉）。
//   要读仓库名：shell 里 R=$(node "$(dirname "$0")/lib/repo.mjs")；mjs 里 import { REPO } from './lib/repo.mjs'；工作流里用 github.repository。
// 白名单（确需字面量的地方）：见 ALLOW；文档（.md / docs/）说的是历史，不查。
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const ALLOW = new Set([
  'tools/lib/repo.mjs',                 // 兜底常量：全仓库唯一一处
  '.claude/settings.json',              // 权限规则按命令文本匹配，必须写字面量；新旧名字并存（迁移期），收尾时删旧的
]);
// 「任意账号/nanbanqiu」形状；owner 部分不限定，所以换组织、改名之后写死的新名字同样会被抓到
const RE = /[\w-]+\/nanbanqiu(?![\w-])/gi;
const files = execFileSync('git', ['ls-files', '-z'], { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
  .filter(f => /\.(mjs|js|sh|yml|yaml|json|jsonc|html|py)$|(^|\/)pre-push$/.test(f))
  .filter(f => !f.startsWith('docs/') && !f.startsWith('vendor/') && !f.startsWith('marketing/assets/') && !/package-lock\.json$/.test(f) && !ALLOW.has(f) && f !== 'tests/unit/no_hardcoded_repo.mjs');
const hits = [];
for (const f of files) { let s; try { s = fs.readFileSync(path.join(DIR, f), 'utf8') } catch { continue } if (s.length > 2e6) continue;
  s.split('\n').forEach((l, i) => { for (const m of l.matchAll(RE)) { if (l[m.index - 1] === '/' || /^(https?:)?\/\/|\.pages\.dev|\.app/.test(l.slice(Math.max(0, m.index - 12), m.index))) continue; /* 前面是 / 的是本机路径（/home/claude/nanbanqiu）不是仓库名 */ hits.push(`${f}:${i + 1} ${m[0]}`) } }) }
T('代码里没有写死的「owner/nanbanqiu」（读 tools/lib/repo.mjs；确需字面量的加进 ALLOW 并写理由）', hits.length === 0, hits.slice(0, 12));
// 白名单本身不许悄悄变长，也不许指向不存在的文件
T('白名单里的文件都存在', [...ALLOW].every(f => fs.existsSync(path.join(DIR, f))), [...ALLOW].filter(f => !fs.existsSync(path.join(DIR, f))));
T('白名单 ≤ 2 个（加新条目要有人批准：改本测试属红线之外的规则变更，需在 PR 里说明）', ALLOW.size <= 2, ALLOW.size);
// settings.json：新旧名字的放行 / 拒绝规则必须成对出现（deny 漏掉新名字 = 安全规则静默失效）
const st = JSON.parse(fs.readFileSync(path.join(DIR, '.claude/settings.json'), 'utf8')), P = st.permissions || {};
const slugs = new Set(); for (const r of [...(P.allow || []), ...(P.deny || [])]) { const m = /repos\/([\w-]+\/nanbanqiu)\b/.exec(r); if (m) slugs.add(m[1]) }
const miss = []; for (const kind of ['allow', 'deny']) { const rules = (P[kind] || []).filter(r => /repos\/[\w-]+\/nanbanqiu\b/.test(r)); const shapes = new Set(rules.map(r => r.replace(/repos\/[\w-]+\/nanbanqiu/, 'repos/<R>'))); for (const sh of shapes) for (const s of slugs) if (!rules.includes(sh.replace('<R>', s))) miss.push(`${kind}: ${sh} 缺 ${s}`) }
T('settings.json：每条带仓库名的 allow / deny 规则，每个出现过的仓库名都有一份', miss.length === 0, miss);
console.log(`no_hardcoded_repo: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
