// land_pr.sh：便宜的描述核对放最前面（12-25）——缺 @ / 风险类别的 PR，原来要等本机补测或整轮 CI 跑完才报。临时仓库 + 假 gh。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-precheck-'));
const w = path.join(tmp, 'w'), bin = path.join(tmp, 'bin'), log = path.join(tmp, 'log');
const env = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (...a) => spawnSync('git', a, { cwd: w, env, encoding: 'utf8' });
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
try {
  fs.mkdirSync(w); fs.mkdirSync(bin); git('init', '-q', '-b', 'main');
  for (const f of ['tools/land_pr.sh', 'tools/lib/repo.mjs']) put(f, fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^BOT_LIVE=1\b/m, 'BOT_LIVE=0'));
  put('tools/pr_body_check.mjs', "import fs from 'fs'; fs.appendFileSync(process.env.LOG, 'check ' + process.argv.slice(2).join(' ') + '\\n'); if (process.env.BAD) { console.log('❌ ' + process.env.BAD); process.exit(1) }\n");
  put('tools/pr_state.sh', 'echo "pr_state $*" >> "$LOG"; exit 1\n');
  git('add', '-A'); git('commit', '-qm', 'base');
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "open false true feat abc1234"\n', { mode: 0o755 });
  const land = extra => { fs.writeFileSync(log, ''); const r = spawnSync('bash', ['tools/land_pr.sh', '9'], { cwd: w, encoding: 'utf8', env: { ...env, PATH: bin + path.delimiter + env.PATH, NBQ_REPO: 'o/r', LOG: log, NBQ_PR_OVERRIDE: '', ...extra } }); return { st: r.status, out: r.stdout + r.stderr, log: fs.readFileSync(log, 'utf8') } };
  let r = land({ BAD: '描述里要写 @SMG562' });
  T('描述没过 → 立刻停，原因打出来，不转 Ready、不跑测试', r.st === 1 && /@SMG562/.test(r.out) && !/pr_state/.test(r.log) && !/将合并/.test(r.out), r);
  r = land({}); T('描述过了 → 照常往下（先核对、再转 Ready；核对不带 --merge，未勾真机项不挡开跑）', /^check 9\npr_state 9 ready$/m.test(r.log), r);
  r = land({ BAD: 'x', NBQ_PR_OVERRIDE: '所有者点头' }); T('NBQ_PR_OVERRIDE → 不拦（口径同 pr_state）', /pr_state/.test(r.log), r);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`land_precheck: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
