// 发布暂停标记（ADR 0016 修订 2 第 5–8 条）：纯函数表驱动 + 真 HTTP（本地假服务器）+ 真 CLI + 临时仓库里真的 git push 看 pre-push 拦不拦。
// 查不到：后台界面点击、GitHub 网页合并（不经过任何钩子，设计上就拦不住）；读 prod 的真实网络（只在 smoke 里看）。
// 注意：服务器在本进程里，所以所有子进程都用异步 spawn（spawnSync 会堵死事件循环、服务器永远不回包）。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { parseHold, readHold, decide, HOLD_KEY, BLOCK_CODE } from '../../tools/lib/release_hold.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const run = (cmd, args, { cwd = ROOT, env = {} } = {}) => new Promise(res => { const c = spawn(cmd, args, { cwd, env: { ...process.env, ...env } }); let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); c.on('close', code => res({ code, out })) });

// 纯函数
const on = { switches: { off_release_hold: true } };
T('parse：开', parseHold(on) === 'on' && HOLD_KEY === 'off_release_hold');
T('parse：没有这个键 = 关（app_switches_get 只返回已开的 off_*）', parseHold({ switches: {} }) === 'off' && parseHold({ switches: { maintenance: true, off_x: true } }) === 'off');
T('parse：值是 false = 关', parseHold({ switches: { off_release_hold: false } }) === 'off');
T('parse：只认 === true（"true" / 1 / "1" 都不算开）', ['true', 1, '1', {}].every(v => parseHold({ switches: { off_release_hold: v } }) === 'off'));
T('parse：结构不对 = 未知', [null, undefined, 1, 'x', {}, { switches: null }, { switches: 1 }, { switches: [] }, [], { switches: ['off_release_hold'] }].every(b => parseHold(b) === 'unknown'));
T('decide：关 → 放行、不说话', JSON.stringify(decide('off')) === JSON.stringify({ level: 'ok', msg: '' }));
T('decide：未知 → 放行但提示（读不到 = 不暂停）', decide('unknown', '', 'HTTP 503').level === 'warn' && /不拦/.test(decide('unknown').msg) && /HTTP 503/.test(decide('unknown', '', 'HTTP 503').msg));
T('decide：开 + 没原因 → 拦，并说清怎么放行 / 谁来关', (d => d.level === 'block' && /NBQ_HOLD_OVERRIDE/.test(d.msg) && /所有者/.test(d.msg))(decide('on')));
T('decide：开 + 原因太短 / 全空白 = 没原因，仍拦', ['', ' ', '  ', 'x', ' x '].every(w => decide('on', w).level === 'block'));
T('decide：开 + 有原因 → 放行但打印原因', (d => d.level === 'warn' && /热修 S0/.test(d.msg))(decide('on', '热修 S0')));

// 真 HTTP
let mode = 'on', hits = 0;
const srv = http.createServer((q, r) => { hits++;
  if (q.url !== '/api/switches') { r.writeHead(404); return r.end() }
  if (mode === 'slow') return setTimeout(() => { try { r.writeHead(200); r.end('{}') } catch {} }, 3000);
  if (mode === '500') { r.writeHead(500); return r.end('boom') }
  if (mode === 'html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<html>维护中</html>') }
  r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(mode === 'on' ? { switches: { maintenance: false, off_release_hold: true } } : { switches: { maintenance: false } })) });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${srv.address().port}`;
const st = async m => { mode = m; return (await readHold({ base: BASE, timeoutMs: 600 })).state };
T('http：开 → on', await st('on') === 'on');
T('http：关 → off', await st('off') === 'off');
T('http：500 → unknown', await st('500') === 'unknown');
T('http：返回 HTML（维护页 / 被拦截）→ unknown', await st('html') === 'unknown');
{ const t0 = Date.now(); const s = await st('slow'); T('http：不响应 → 600ms 超时后 unknown（不会卡住合并）', s === 'unknown' && Date.now() - t0 < 2500, Date.now() - t0) }
T('http：连不上 → unknown（不抛）', (await readHold({ base: 'http://127.0.0.1:1', timeoutMs: 600 })).state === 'unknown');

// 真 CLI
const cli = (m, extra = {}, args = ['--gate']) => { mode = m; return run('node', ['tools/lib/release_hold.mjs', ...args], { env: { NBQ_HOLD_BASE: BASE, NBQ_HOLD_OVERRIDE: '', ...extra } }) };
{ let r = await cli('on'); T('cli：暂停中 → 退出码 3 + 怎么办', r.code === BLOCK_CODE && /NBQ_HOLD_OVERRIDE/.test(r.out), r);
  r = await cli('on', { NBQ_HOLD_OVERRIDE: '热修 S0 登录坏了' }); T('cli：带原因 → 退出码 0 + 原因被打印', r.code === 0 && /热修 S0 登录坏了/.test(r.out), r);
  r = await cli('off'); T('cli：没暂停 → 退出码 0、不输出', r.code === 0 && r.out === '', r);
  r = await cli('500'); T('cli：读不到 → 退出码 0 + 「未能核对」', r.code === 0 && /未能核对/.test(r.out), r);
  r = await cli('on', {}, ['--line']); T('cli --line：暂停中打一行 🛑 且退出码 0', r.code === 0 && /🛑 发布暂停中/.test(r.out), r);
  r = await cli('off', {}, ['--line']); T('cli --line：没暂停 → 静默', r.code === 0 && r.out === '', r);
  r = await cli('500', {}, ['--line']); T('cli --line：读不到 → 静默（离线开工不被噪音打扰）', r.code === 0 && r.out === '', r); }

// 真 pre-push：临时仓库 + 本地裸库；钩子和读取脚本都复制自本仓库
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-hold-')), repo = path.join(tmp, 'r'), bare = path.join(tmp, 'o.git'), hooks = path.join(tmp, 'hooks');
  fs.mkdirSync(hooks); fs.copyFileSync(path.join(ROOT, '.githooks/pre-push'), path.join(hooks, 'pre-push')); fs.chmodSync(path.join(hooks, 'pre-push'), 0o755);
  const withLib = () => { fs.mkdirSync(path.join(repo, 'tools/lib'), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'tools/lib/release_hold.mjs'), path.join(repo, 'tools/lib/release_hold.mjs')) };
  const gx = (env, ...a) => run('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=' + hooks, ...a], { cwd: repo, env: { NBQ_HOLD_BASE: BASE, NBQ_HOLD_OVERRIDE: '', NBQ_REPUSH_CHECK: '0', ...env } }), g = (...a) => gx({}, ...a);
  const commit = async n => { fs.writeFileSync(path.join(repo, n + '.md'), n); await g('add', '-A'); await g('commit', '-qm', n) };   // 只改 .md：不触发「改了代码要有测试戳」那条
  await run('git', ['init', '-q', '--bare', bare]); fs.mkdirSync(repo); await g('init', '-q', '-b', 'main'); withLib(); await g('remote', 'add', 'origin', bare);
  mode = 'off'; await commit('a'); let r = await g('push', 'origin', 'main'); T('pre-push：没暂停 → 推 main 通过', r.code === 0, r);
  mode = 'on'; await commit('b'); r = await g('push', 'origin', 'main'); T('pre-push：暂停中 → 推 main 被拦（nbq:block:pre_push + 怎么办）', r.code !== 0 && /nbq:block:pre_push/.test(r.out) && /off_release_hold/.test(r.out), r);
  const remote = async () => (await run('git', ['--git-dir', bare, 'rev-parse', 'main'])).out.trim(), local = async () => (await g('rev-parse', 'HEAD')).out.trim();
  T('pre-push：被拦时远端没动', await remote() !== await local());
  r = await g('push', 'origin', 'HEAD:refs/heads/feature'); T('pre-push：暂停中推别的分支不受影响（只管 main）', r.code === 0, r);
  r = await gx({ NBQ_HOLD_OVERRIDE: '热修 S0 回滚后补一个文档' }, 'push', 'origin', 'main'); T('pre-push：暂停中 + NBQ_HOLD_OVERRIDE → 放行并打印原因', r.code === 0 && /热修 S0/.test(r.out) && await remote() === await local(), r);
  mode = '500'; await commit('c'); r = await g('push', 'origin', 'main'); T('pre-push：读不到 → 不拦（只提醒）', r.code === 0 && /未能核对/.test(r.out), r);
  mode = 'on'; await commit('d'); fs.rmSync(path.join(repo, 'tools'), { recursive: true }); await g('add', '-A'); await g('commit', '-qm', 'old checkout');
  r = await gx({ NBQ_UNTESTED: '测试：删了脚本的提交会触发另一条「要有测试戳」规则，这里只看暂停标记' }, 'push', 'origin', 'main');   // NBQ_UNTESTED 只放行那条规则；暂停标记那条是否生效看有没有读取脚本
  T('pre-push：旧检出里没有读取脚本 → 不拦（不能因为缺文件把人堵死）', r.code === 0, r);
  fs.rmSync(tmp, { recursive: true, force: true }); }

srv.close(); console.log(`release_hold: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
