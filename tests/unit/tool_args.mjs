// 会改东西的脚本遇到不认识的旗标 / 多余参数，必须在任何写操作和网络请求之前退出 2（01-02，#2231：pr_merge.sh --dry 被忽略、真合并了；11-24 land_pr.sh 同类）。
// 两层：① 行为——在临时目录的副本里跑真脚本，gh / git / psql / npx / fetch 全是桩，断言退出 2、没调过任何外部命令、没改文件；
//       ② 登记——扫 tools/ 里会写东西的脚本，没进 CASES 也没在 EXEMPT 写理由的 → 红（新脚本必须当场回答「参数写错会怎样」）。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// bad = 必须退出 2 的写法；good = 正在用的写法，不能被当成写错（在桩里会因别的原因停下，只看有没有报参数错）
const CASES = {
  'sync_main.sh': { bad: [['--bogus'], ['--check', '--bogus'], ['--always', '9'], ['9']], good: [[], ['--check'], ['--dry'], ['--always']] },
  'integration_preview.sh': { bad: [['9', '--bogus'], ['--dry', '9', '-n'], ['9', 'dry'], ['9', ''], ['--dry'], []], good: [['9', '10'], ['--dry', '9'], ['9', '--dry']] },
  'pr_state.sh': { bad: [['9', 'ready', '--dry'], ['9', 'draft', '--check'], ['9', 'take', '--dry'], ['9', 'take', '原因', '--dry'], ['9', '--dry'], ['9', 'bogus'], ['--dry', '9']], good: [['9'], ['9', 'status'], ['9', 'mine'], ['9', 'ready'], ['9', 'draft'], ['9', 'take', '批量收尾']] },
  'new_branch.sh': { bad: [['feat-x', '--dry'], ['feat-x', '球拍', '--check'], ['--dry', 'feat-x']], good: [['feat-x'], ['feat-x', '球拍', '赛后卡']] },
  'pr_say.sh': { bad: [['9', '收尾', '-', '正文', '--dry'], ['9', '收尾', '-', '没加', '引号'], ['--dry', '9', '收尾', '-'], ['9', '--dry', '-', '正文']], good: [['9', '收尾', '-', '- 列表开头的正文'], ['9', '接手 PR', 'abcdef1', '--dry 是什么']] },
  'db_apply.sh': { bad: [['--apply', '--dry'], ['--apply', '--check'], ['--dry']], good: [[], ['--check'], ['--apply']] },
  'sync_files.sh': { bad: [['--dry'], ['HEAD~1', '--dry'], ['--branch=']], good: [] },   // good 会真往 /mnt 写、再等 6 秒，不在这里跑
  'setup_env.sh': { bad: [['--dry'], ['--check', '--bogus']], good: [] },                  // good 会真去查本机环境
  'ci_wait.sh': { bad: [['9', '--dry'], ['--local', '9', '--check']], good: [['9', '--no-wait']] },
  'land_pr.sh': { bad: [['9', '--bogus'], ['9', '10'], []], good: [] },                     // 正常路径由 unit/land_pr 守
  'collab_board.mjs': { bad: [['--check'], ['--dry', '--bogus'], ['9']], good: [[], ['--dry']] },
  'proposal_tick.mjs': { bad: [['--check'], ['--dry', '9']], good: [[], ['--dry']] },
  'staging_sync.mjs': { bad: [['--check'], ['--dry', '--bogus'], ['9']], good: [[], ['--dry']] },
  'branch_prune.mjs': { bad: [['--apply', '--dry'], ['--apply', '--check'], ['--archive'], ['a,b']], good: [[], ['--apply', '--archive=a,b'], ['--json'], ['--summary']] },
  'action_audit.mjs': { bad: [['--seed', '--dry'], ['--check']], good: [[], ['--list']] },
  'migrate_bundle.mjs': { bad: [['--dry'], ['--fold-schema', '--dry'], ['--check']], good: [['--all']] },
  'doc_budget.mjs': { bad: [['--weekly', '--dry'], ['--spill', 'a.md', '标题', '--dry']], good: [['--counts'], ['--m1', '--list'], ['--base=HEAD'], ['--spill-plan', 'a.md']] },
  'staging_push_setup.mjs': { bad: [['--dry'], ['--check']], good: [] },
  'mail_test.mjs': { bad: [['a@b.co', '--dry'], ['--dry']], good: [['a@b.co', 'bounced@resend.dev']] },
  'admin_create.mjs': { bad: [['--email=a@b.co', '--name=Han', 'Liu'], ['--email=a@b.co', '--name=H', '--rol=viewer'], ['--email=a@b.co', '--name=H', '--dry']], good: [['--email=a@b.co', '--name=H', '--role=viewer', '--no-qr']] },
  'lib/collab_feed.mjs': { bad: [['note', '已完成', '正文', '--check'], ['--check'], ['bogus']], good: [['note', '已完成', '正文', '--dry']] },
  'lib/owner_todo.mjs': { bad: [['--done', 'vonage-sender-id', '依据', '--dry'], ['--done', 'vonage-sender-id', '--dry']], good: [] },
};
const EXEMPT = {
  'pr_merge.sh': '参数由 unit/gh_read_fail 逐个测（#2258）',
  'deploy_notify.mjs': '欠：改它的提交一进 main 就自动部署正式发送程序（deploy-notify.yml 的 paths），要所有者合；--expect 闸门照旧',
  'gate.sh': '只读，认不出的写法退出 1', 'db_parity.sh': '只读查询，输出写临时目录', 'handoff_check.sh': '只读', 'precommit.sh': '由 git 钩子调用，不收参数；只读暂存区',
  'build.mjs': '只重拼生成文件', 'site.mjs': '只重拼生成文件', 'og_demo.mjs': '只出本机图片', 'geocode_venues.mjs': '只写本机产物', 'osm_tennis.mjs': '只写本机产物', 'venues_seed.mjs': '只写本机产物',
  'review_carry.mjs': '只读，多抓一次远端', 'role_guard.mjs': '钩子调用，从标准输入取数，不收参数', 'smoke_prod.mjs': '只读冒烟', 'weekly_metrics.mjs': '只读，写 Actions 摘要',
  'staging_migrate_check.mjs': '只做检查，写 Actions 摘要和临时文件', 'worker_version.mjs': '只读',
  'lib/actions_usage.mjs': '只读', 'lib/admin_lite.mjs': '只读，写 Actions 输出', 'lib/lessons_digest.mjs': '只读查询', 'lib/token_guard.mjs': '钩子里的库，不是命令',
  'lib/courts_verify.mjs': '只写本机产物',
  'lib/escapes.mjs': '只在本机新建一个文件，已存在就不写', 'lib/migrate_backup.mjs': '只由 staging-migrate.yml 调用；默认只打印 SQL，--drill 只在测试库',
};
const WRITES = /git push|'push'|-X (POST|PATCH|PUT|DELETE)|'-X'|'(issue|pr)', *'(close|edit|create|comment)|gh (pr|issue) (comment|ready|create|edit|close|merge)|(writeFile|appendFile|rm|unlink)(Sync)?\(|wrangler|git (checkout|merge|reset|commit) |psql|method: *'(POST|PUT|PATCH|DELETE)'|resend\(|workflow run/;
const SCRIPT = /\.(sh|mjs)$/, all = ['', 'lib/'].flatMap(d => fs.readdirSync(path.join(ROOT, 'tools', d)).filter(f => SCRIPT.test(f)).map(f => d + f));
const writers = all.filter(f => WRITES.test(fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8')));
T('扫描没有空跑（会写东西的脚本至少 25 个）', writers.length >= 25, writers.length);
for (const f of writers) T(`tools/${f} 会改东西：要在本文件 CASES 加「参数写错就退出 2」的用例，或在 EXEMPT 写明为什么不用`, !!(CASES[f] || EXEMPT[f]));
for (const f of [...Object.keys(CASES), ...Object.keys(EXEMPT)]) T(`登记的 tools/${f} 还在，且只登记一处`, all.includes(f) && !(CASES[f] && EXEMPT[f]));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-toolargs-')), bin = path.join(tmp, 'bin'), w = path.join(tmp, 'w');
try {
  fs.mkdirSync(bin); const skip = new Set(['out', 'proto', 'node_modules'].map(d => path.join(ROOT, 'tools', d)));
  for (const d of ['tools', 'server', 'tests/lib', 'tests/spec', 'docs/owner_todos', 'src', 'schema.sql', 'schema.d', 'package.json', '.github/CO_OWNERS'])
    if (fs.existsSync(path.join(ROOT, d))) fs.cpSync(path.join(ROOT, d), path.join(w, d), { recursive: true, filter: s => !skip.has(s) });
  // 桩：只记下被调过，什么都不做、什么都不输出
  for (const c of ['gh', 'git', 'psql', 'npx', 'npm', 'curl', 'sudo', 'apt-get', 'apt', 'pip', 'pip3']) fs.writeFileSync(path.join(bin, c), `#!/bin/sh\n[ "$1 $2" = "remote get-url" ] || echo "${c} $*" >> "$LOG"\n`, { mode: 0o755 });
  const noNet = path.join(tmp, 'nonet.mjs'); fs.writeFileSync(noNet, "import fs from 'node:fs'; globalThis.fetch = async u => { fs.appendFileSync(process.env.LOG, 'fetch ' + u + '\\n'); throw new Error('no net') };\n");
  const env = { ...cleanGitEnv(), PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`, NODE_OPTIONS: `--import=${noNet}`, NBQ_REPO: 'o/r', NBQ_DB_URL: 'postgresql://stub', RESEND_KEY: 're_stub', TMPDIR: tmp, GH_TOKEN: '', GITHUB_TOKEN: '', GITHUB_STEP_SUMMARY: '', GITHUB_ACTIONS: '' };
  const snap = () => { const o = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const s = fs.statSync(p); o.push(p + s.size + ':' + s.mtimeMs) } } }; walk(w); return o.sort().join('\n') };
  let n = 0; const run = (f, a) => new Promise(res => { const log = path.join(tmp, 'log' + n++); fs.writeFileSync(log, ''); let out = '';
    const p = spawn(f.endsWith('.sh') ? 'bash' : process.execPath, [path.join(w, 'tools', f), ...a], { cwd: w, env: { ...env, LOG: log }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15e3 });
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', st => res({ st, out: out.slice(-500), calls: fs.readFileSync(log, 'utf8') })) });
  const each = async (jobs, fn) => { const q = [...jobs]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await fn(...q.shift()) })) };
  const list = k => Object.entries(CASES).flatMap(([f, c]) => c[k].map(a => [f, a])), s0 = snap();
  await each(list('bad'), async (f, a) => { const r = await run(f, a); T(`${f} ${JSON.stringify(a)}：退出 2、说明原因、没调任何外部命令`, r.st === 2 && /❌|用法/.test(r.out) && r.calls === '', r) });
  T('参数写错的那些跑完，一个文件都没动', snap() === s0);
  await each(list('good'), async (f, a) => { const r = await run(f, a); T(`${f} ${JSON.stringify(a)}：正在用的写法没被拦`, !/不认识的|参数不对|多余参数|用法：/.test(r.out), r); if (f === 'new_branch.sh') T('对照：桩真的记得到外部命令（上面的「没调过」不是空跑）', /git fetch/.test(r.calls), r) });
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`tool_args: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
