#!/usr/bin/env node
// #1398 ①（#1395 复盘第 1 层「测试环境 ≠ 运行环境」）：在本地 Workers 运行时（wrangler pages dev = workerd）里启动打包后的 functions/，请求 /api/version。
//   过：拿到接口自己的回应（无库 → 503 + {"error":"db_…"}，有库 → 200）。红：Worker 启动抛错（Uncaught …）、500 异常页、90 秒内拿不到回应。
//   用法：node tests/boot/worker_boot.mjs     （tests-fast 的一步；本机同样能跑，需能访问 npm）
//   依赖：wrangler 版本钉在 tests/boot/package.json；站点运行依赖（jpeg-js、pg…）读根目录 package.json，一起装进 $NBQ_CACHE/boot（内容变了才重装）。
//   根目录没有 node_modules 就临时链到缓存（打包要解析得到 jpeg-js 等），结束后删掉这个链接；已有就照用。
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execSync, spawn } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const CACHE = path.resolve(process.env.NBQ_CACHE || path.join(os.homedir(), '.cache', 'nbq-tests')), BD = path.join(CACHE, 'boot');
let pass = 0, fail = 0; const T = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' → ' + String(x).replace(/\x1b\[[0-9;]*m/g, '').slice(0, 1500) : '')); ok ? pass++ : fail++ };
const done = () => { console.log(`worker_boot: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0) };

// ① 依赖：固定版本 wrangler + 根目录运行依赖
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const want = JSON.stringify({ private: true, dependencies: { ...rd('package.json').dependencies, ...rd('tests/boot/package.json').dependencies } }, null, 1);
const cur = fs.existsSync(path.join(BD, 'package.json')) ? fs.readFileSync(path.join(BD, 'package.json'), 'utf8') : '';
if (cur !== want || !fs.existsSync(path.join(BD, 'node_modules', '.bin', 'wrangler'))) {
  fs.mkdirSync(BD, { recursive: true }); fs.writeFileSync(path.join(BD, 'package.json'), want);
  console.log('安装 wrangler + 运行依赖到 ' + BD + ' …');
  try { execSync('npm install --no-audit --no-fund', { cwd: BD, stdio: 'inherit' }) } catch { T('装依赖（需要能访问 npm）', false); done() }
}
const NM = path.join(ROOT, 'node_modules'); let linked = false;
if (!fs.existsSync(NM)) { fs.symlinkSync(path.join(BD, 'node_modules'), NM, 'dir'); linked = true }
const unlink = () => { if (linked) try { fs.unlinkSync(NM) } catch {} };
process.on('exit', unlink);

// ② 和 Cloudflare 一样先生成 site/（构建命令 node tools/site.mjs），再在 workerd 里起 functions/
execSync('node tools/site.mjs', { cwd: ROOT, stdio: 'inherit' });
const port = 8700 + Math.floor(Math.random() * 200);
const wr = spawn(path.join(BD, 'node_modules', '.bin', 'wrangler'), ['pages', 'dev', 'site', '--ip', '127.0.0.1', '--port', String(port), '--show-interactive-dev-session=false'],
  { cwd: ROOT, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; wr.stdout.on('data', d => { log += d }); wr.stderr.on('data', d => { log += d });
const stop = () => { try { process.kill(-wr.pid, 'SIGTERM') } catch {} };
process.on('exit', stop);
let res = null;
for (let i = 0; i < 90 && !res && wr.exitCode === null; i++) {
  await new Promise(r => setTimeout(r, 1000));
  if (!/Ready on/.test(log)) continue;
  try { const r = await fetch(`http://127.0.0.1:${port}/api/version`); res = { s: r.status, t: await r.text() } } catch {}
}
const crash = (log.match(/^.*(Uncaught|Worker threw exception|Build failed|Could not resolve).*$/m) || [])[0];
T('wrangler 在 90 秒内起好并回应 /api/version', !!res, res ? '' : 'wrangler 退出码 ' + wr.exitCode + '\n' + log.slice(-1500));
T('Worker 启动 / 打包没有抛错（#1395：import.meta.url 在打包后是 undefined）', !crash, crash);
let j = null; try { j = JSON.parse(res?.t || '') } catch {}
T('/api/version 是接口自己的回应（无库 503 db_…，有库 200）', !!res && !!j && (res.s === 200 || (res.s === 503 && /^db_/.test(j.error || ''))), res && `${res.s} ${res.t.slice(0, 300)}`);
stop(); done();
