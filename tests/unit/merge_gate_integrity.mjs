// tools/pr_merge.sh 闸门自检（11-12）：.claude/settings.json 免确认放行 pr_merge.sh，前提是它执行的每个检查脚本都只认 origin/main 上的版本。
// ① 静态：pr_merge.sh 执行到的 tools/ 脚本（含它们 import 的本地模块）都在 GATE 名单里——以后加检查忘了加名单就红
// ② 行为：临时仓库里，工作区改过闸门脚本 → 直接拒绝、不碰 GitHub；和 main 一致 → 过了自检往下走
// 用法：node tests/unit/merge_gate_integrity.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn, spawnSync, execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SRC = fs.readFileSync(path.join(ROOT, 'tools/pr_merge.sh'), 'utf8');
const GATE = (SRC.match(/^GATE="([^"]+)"/m) || [, ''])[1].split(/\s+/).filter(Boolean);
T('pr_merge.sh 有 GATE 名单且包含自己和 CODEOWNERS', GATE.includes('tools/pr_merge.sh') && GATE.includes('.github/CODEOWNERS'), GATE);
// 执行到的脚本：$(node|bash tools/x) 或 | node tools/x（echo 里提示用的命令不算）
const run = [...SRC.matchAll(/(?:\$\(|\|\s*)(?:node|bash) (tools\/[\w.\/-]+)/g)].map(m => m[1]);
const deps = new Set(run), todo = [...run];
while (todo.length) { const f = todo.pop(); if (!f.endsWith('.mjs')) continue;
  for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/from '(\.\.?\/[\w.\/-]+\.mjs)'/g)) { const d = path.posix.join(path.posix.dirname(f), m[1]); if (!deps.has(d)) { deps.add(d); todo.push(d) } } }
const miss = [...deps].filter(f => !GATE.includes(f));
T('执行到的检查脚本（含 import）都在 GATE 名单里', run.length >= 5 && !miss.length, { run, miss });
T('自检在第一个检查脚本执行之前', SRC.indexOf('GD=$(git diff') > 0 && SRC.indexOf('GD=$(git diff') < SRC.indexOf('bash tools/merge_drift.sh "$SHA"'));

// ② 行为：假 gh 返回一个打开的 PR；临时仓库 + 本地裸库当 origin
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), NBQ_REPO: 'acme/widgets' };   // 假仓库名：不依赖运行环境（迁到组织前后都一样）
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-gate-')), repo = path.join(tmp, 'r'), bare = path.join(tmp, 'o.git'), bin = path.join(tmp, 'bin');
const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', ...a], { cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
fs.mkdirSync(path.join(repo, 'tools'), { recursive: true }); fs.mkdirSync(path.join(repo, '.github')); fs.mkdirSync(bin);
for (const f of GATE) { const s = path.join(ROOT, f); fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), fs.existsSync(s) ? fs.readFileSync(s) : '') }
fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\ncase "$*" in *"repos/acme/widgets/pulls/9 "*|*"pulls/9 --jq"*) echo "open main feat 0000000000000000000000000000000000000000 false acme/widgets $FAKE_TITLE";; *commits/0000000000000000000000000000000000000000/check-runs*) [ -n "$FAKE_CF_PR" ] && echo "$FAKE_CF_PR" || { echo "HTTP 404" >&2; exit 1; };; *commits/*/check-runs*) [ -n "$FAKE_CF_MAIN" ] && echo "$FAKE_CF_MAIN" || { echo "HTTP 404" >&2; exit 1; };; *issues/65/labels*) [ -n "$FAKE_HOLD_LABEL" ] && echo \'["发布暂停"]\' || exit 1;; *) echo "gh: Not Found (HTTP 404)" >&2; exit 1;; esac\n', { mode: 0o755 });   // 标签读取：默认失败（= 读不到），FAKE_HOLD_LABEL 时返回挂了「发布暂停」
execFileSync('git', ['init', '-q', '--bare', bare], { env }); git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'base'); git('remote', 'add', 'origin', bare); git('push', '-q', 'origin', 'main'); git('fetch', '-q', 'origin');
const go = (x = {}) => spawnSync('bash', ['tools/pr_merge.sh', '9', '--check'], { cwd: repo, env: { ...env, PATH: bin + ':' + process.env.PATH, NBQ_HOLD_BASE: 'http://127.0.0.1:1', NBQ_HOLD_OVERRIDE: '', ...x }, encoding: 'utf8', timeout: 30e3 });   // 默认连不上暂停标记接口 = 不拦，测试不依赖真网络
fs.appendFileSync(path.join(repo, 'tools/review_carry.mjs'), '\n// 放宽\n');
let r = go(); T('工作区改了闸门脚本（没提交）→ 拒绝，退出码 2，点名文件', r.status === 2 && /review_carry\.mjs/.test(r.stdout) && /checkout --detach origin\/main/.test(r.stdout), r.stdout + r.stderr);
git('commit', '-qam', 'weaken'); r = go(); T('分支上提交了闸门改动 → 同样拒绝', r.status === 2 && /和 origin\/main 不一致/.test(r.stdout), r.stdout);
git('reset', '-q', '--hard', 'origin/main'); r = go(); T('和 main 一致 → 自检通过、继续往下核对', !/和 origin\/main 不一致/.test(r.stdout) && /PR #9 打开着/.test(r.stdout) && /快进|main 前进了/.test(r.stdout), r.stdout + r.stderr);
// 发布暂停标记（ADR 0016 修订 2）：pr_merge 在子进程里起一个假的 /api/switches（本进程用 spawnSync，服务器必须在别的进程）
{ const holdSrv = spawn(process.execPath, ['-e', "const s=require('http').createServer((q,r)=>{r.setHeader('content-type','application/json');r.end(JSON.stringify({switches:process.env.HOLD==='1'?{off_release_hold:true}:{}}))});s.listen(0,'127.0.0.1',()=>console.log(s.address().port))"], { env: { ...env, HOLD: '1' } });
  const port = await new Promise(res => holdSrv.stdout.once('data', d => res(String(d).trim()))), B = `http://127.0.0.1:${port}`;
  r = go({ NBQ_HOLD_BASE: B }); T('暂停中 → pr_merge 不合并：❌ 点名 off_release_hold 并说明放行办法', /❌ 发布暂停中[^\n]*off_release_hold/.test(r.stdout) && /NBQ_HOLD_OVERRIDE/.test(r.stdout) && /没有合并/.test(r.stdout), r.stdout);
  r = go({ NBQ_HOLD_BASE: B, NBQ_HOLD_OVERRIDE: '热修 S0 回滚后补文档' }); T('暂停中 + 带原因 → 不因暂停而拦，原因被打印', !/❌ 发布暂停中/.test(r.stdout) && /热修 S0 回滚后补文档/.test(r.stdout), r.stdout);
  r = go(); T('暂停标记读不到 → 不拦、提示未能核对', !/❌ 发布暂停中/.test(r.stdout) && /未能核对暂停标记/.test(r.stdout), r.stdout);
  r = go({ FAKE_HOLD_LABEL: '1' }); T('云端场景：正式站读不到、#65 挂了「发布暂停」标签 → pr_merge 不合并，点名标签', /❌ 发布暂停中[^\n]*标签「发布暂停」/.test(r.stdout) && /没有合并/.test(r.stdout), r.stdout);
  holdSrv.kill(); const off = spawn(process.execPath, ['-e', "const s=require('http').createServer((q,r)=>{r.setHeader('content-type','application/json');r.end('{\"switches\":{}}')});s.listen(0,'127.0.0.1',()=>console.log(s.address().port))"], { env });
  const p2 = await new Promise(res => off.stdout.once('data', d => res(String(d).trim()))); r = go({ NBQ_HOLD_BASE: `http://127.0.0.1:${p2}` }); off.kill();
  T('没暂停 → ✅ 发布没有暂停', /✅ 发布没有暂停/.test(r.stdout), r.stdout); }
// Cloudflare 部署检查（#1398 ②）：假 gh 按 FAKE_CF_PR / FAKE_CF_MAIN 回「状态 结论」（gh --jq 之后的形状）
{ const ok = 'completed success', bad = 'completed failure';
  r = go({ FAKE_CF_PR: bad, FAKE_CF_MAIN: ok }); T('PR 头提交 Cloudflare 红 → ❌ 不合并', /❌ Cloudflare Pages：completed failure/.test(r.stdout) && /没有合并/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_MAIN: ok }); T('PR 头提交还没有 Cloudflare 检查 → ❌「还没有运行记录」（land_pr 认作要等）', /❌ Cloudflare Pages：这个提交还没有运行记录/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: 'in_progress ', FAKE_CF_MAIN: ok }); T('部署还在跑 → ❌ 带 in_progress（land_pr 认作要等）', /❌ Cloudflare Pages：in_progress/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: ok, FAKE_CF_MAIN: ok }); T('PR 与 main 部署都绿 → ✅ 且不提停线', /✅ Cloudflare Pages 部署通过/.test(r.stdout) && !/停线|fix\(部署\)/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: ok, FAKE_CF_MAIN: bad, FAKE_TITLE: 'feat: 新功能' }); T('main 部署红 + 普通 PR → ❌ 停线', /❌ 停线：main 最新提交 \w{7} 的 Cloudflare 部署是红的/.test(r.stdout) && /没有合并/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: ok, FAKE_CF_MAIN: bad, FAKE_TITLE: 'fix(部署): 打包环境 require' }); T('main 部署红 + 标题带 fix(部署) → ✅ 作为修复放行', /✅ main 部署是红的[^\n]*fix\(部署\)：作为修复放行/.test(r.stdout) && !/❌ 停线/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: ok, FAKE_CF_MAIN: 'in_progress ' }); T('main 部署还在跑 → 不停线', !/停线/.test(r.stdout), r.stdout);
  // 12-18（复盘）：检查卡在 in_progress 不结束（#1546 头提交）——超过 30 分钟不永久挡合并；刚开始的照旧等
  const ago = m => new Date(Date.now() - m * 60e3).toISOString().replace(/\.\d+Z$/, 'Z');
  r = go({ FAKE_CF_PR: 'in_progress  ' + ago(5), FAKE_CF_MAIN: ok }); T('部署跑了 5 分钟 → ❌ in_progress（照旧等）', /❌ Cloudflare Pages：in_progress/.test(r.stdout) && !/卡在进行中/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: 'in_progress  ' + ago(240), FAKE_CF_MAIN: ok }); T('部署卡在 in_progress 4 小时 → ✅ 卡住不拦，说明原因', /✅ Cloudflare Pages：检查卡在进行中 \d+ 分钟/.test(r.stdout) && !/❌ Cloudflare/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: 'completed failure ' + ago(240), FAKE_CF_MAIN: ok }); T('早就红了的部署不因「时间久」放行 → ❌', /❌ Cloudflare Pages：completed failure/.test(r.stdout), r.stdout);
  r = go({ FAKE_CF_PR: ok + ' ' + ago(3), FAKE_CF_MAIN: 'completed failure ' + ago(3), FAKE_TITLE: 'feat: x' }); T('带开始时间的 main 红 → 仍停线', /❌ 停线/.test(r.stdout), r.stdout); }
// 12-27（#1912）：真合并时头提交须等于之前 --check 过的那个
{ r = go({ NBQ_EXPECT_SHA: '1111111111111111111111111111111111111111' }); T('NBQ_EXPECT_SHA 和 PR 头不一致 → 不合并', r.status === 1 && /❌ PR 头提交变了/.test(r.stdout), r.stdout);
  r = go({ NBQ_EXPECT_SHA: '0000000000000000000000000000000000000000' }); T('NBQ_EXPECT_SHA 一致 → 照常往下核对', !/PR 头提交变了/.test(r.stdout) && /PR #9 打开着/.test(r.stdout), r.stdout); }
// 级别判定脚本崩了 / 没输出 / 输出别的（#1283②）：一律不放行
for (const [name, body] of [['崩了', 'process.exit(1)'], ['没输出', ''], ['输出别的', "console.log('unknown')"]]) {
  fs.writeFileSync(path.join(repo, 'tools/decision_card.mjs'), body + '\n'); git('commit', '-qam', 'dc'); git('push', '-qf', 'origin', 'main'); git('fetch', '-q', 'origin');
  r = go({ FAKE_CF_PR: 'completed success', FAKE_CF_MAIN: 'completed success' });
  T(`decision_card ${name} → ❌ 判不出级别、不合并`, /❌ 判不出改动级别/.test(r.stdout) && !/自助合并：无红线/.test(r.stdout) && r.status === 1, r.stdout + r.stderr) }
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`merge_gate_integrity: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
