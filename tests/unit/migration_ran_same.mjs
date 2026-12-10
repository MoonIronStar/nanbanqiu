// 迁移在正式库执行过以后又改内容（#1274 第 1 条；实例：20261203_a2hs_events 补的三条 update 没进正式库）。
//   版本号记过就不会再执行，db-parity 也看不出数据类改动。合并闸门（merge_drift --db-parity）拿「最早一次成功的正式库运行」里的文件和 PR 头比对。
// 临时仓库 + 假 gh，不接库、不连网。用法：node tests/unit/migration_ran_same.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync, execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/staging-migrate.yml'), 'utf8');
T('工作流的运行名带 target / ref / sha（检查靠它认出正式库执行过哪个提交）', /^run-name: .*format\('staging-migrate \{0\} \{1\}@\{2\}', inputs\.target, inputs\.ref, inputs\.sha\)/m.test(wf));

const env = cleanGitEnv(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-ran-')), bin = path.join(tmp, 'bin'), repo = path.join(tmp, 'repo');
const fxMig = path.join(tmp, 'mig.json'), fxPar = path.join(tmp, 'par.json');
fs.mkdirSync(path.join(repo, 'tools'), { recursive: true }); fs.mkdirSync(bin);
for (const f of ['merge_drift.sh', 'staging_migrate_check.mjs']) fs.copyFileSync(path.join(ROOT, 'tools', f), path.join(repo, 'tools', f));
fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\ncase "$*" in *staging-migrate.yml*) cat "${fxMig}";; *) cat "${fxPar}";; esac\n`, { mode: 0o755 });
const G = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...a], { cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const M = 'server/migrations/20990101_a.sql';
const cm = (f, body) => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), body); G('add', '-A'); G('commit', '-qm', f); return G('rev-parse', 'HEAD') };
G('init', '-q', '-b', 'main'); cm('a.js', '1\n'); G('checkout', '-q', '-b', 'db');
const v1 = cm(M, 'create table t (id int);\n');
const note = cm(M, '-- 补一句注释\ncreate table t (id int);\n\n');
const v2 = cm(M, "create table t (id int);\nupdate t set id = 1;\n");
const runs = (...a) => fs.writeFileSync(fxMig, JSON.stringify({ workflow_runs: a.map(([title, at], i) => ({ id: 200 + i, display_title: title, created_at: at })) }));
fs.writeFileSync(fxPar, JSON.stringify({ workflow_runs: [{ id: 100, created_at: '2999-01-01T00:00:00Z', status: 'completed', conclusion: 'success' }] }));
const at = sha => { const r = spawnSync('bash', ['tools/merge_drift.sh', '--db-parity', sha], { cwd: repo, env: { ...env, PATH: bin + ':' + process.env.PATH }, encoding: 'utf8' }); return { code: r.status, out: (r.stdout + r.stderr).trim() } };
const prod = (sha, when) => [`staging-migrate production db@${sha.slice(0, 7)}`, when];

runs(prod(v1, '2099-01-01T00:00:00Z'));
let r = at(v2); T('正式库执行过以后加了语句 → 不算，点名文件', r.code === 1 && /^changed 20990101_a\.sql /.test(r.out), r);
r = at(note); T('只改注释和空行 → 照常算数', r.code === 0 && /^ok 100/.test(r.out), r);
r = at(v1); T('执行的就是这一版 → 算数', r.code === 0, r);
runs(prod(v2, '2099-01-02T00:00:00Z'), prod(v1, '2099-01-01T00:00:00Z'));
r = at(v2); T('改完又跑一次（记过的会跳过）仍不算：以最早一次为准', r.code === 1 && /^changed/.test(r.out), r);
runs([`staging-migrate staging db@${v1.slice(0, 7)}`, '2099-01-01T00:00:00Z'], ['staging-migrate', '2099-01-01T00:00:00Z'], ['staging-migrate production gone@0000000', '2099-01-01T00:00:00Z']);
r = at(v2); T('测试库运行 / 旧运行名 / 找不到的提交 → 不拦', r.code === 0, r);
fs.writeFileSync(fxMig, 'not json'); r = at(v2); T('正式库运行记录读不懂 → 不算（宁严）', r.code === 1, r);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`migration_ran_same: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
