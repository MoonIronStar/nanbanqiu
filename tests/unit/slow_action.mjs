// #1212 B2：默认动作超时想缩到 5 秒前，先记一周「没写超时、却超过 5 秒」的动作（tests/lib/preload.js 记，run_all 打在结果行下面）。
import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url); const { watchSlow, SLOW } = require('../lib/slow_action.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
let now = 0; const clock = () => now;
const o = { click: async (sel, opt) => { now += sel === '.slow' ? 6000 : 100; if (sel === '.bad') { now += 7000; throw new Error('x') } return 'ok:' + sel }, waitForFunction: async (f, arg, opt) => { now += 9000 } };
watchSlow(o, ['click', 'waitForFunction', 'nothere'], clock);
T('原样返回结果', await o.click('.fast') === 'ok:.fast' && SLOW.length === 0, SLOW);
await o.click('.slow');
T('超过 5 秒且没写超时：记下', SLOW.length === 1 && /^click 6\.1?s|^click 6\.0s/.test(SLOW[0]) && SLOW[0].includes('.slow'), SLOW);
await o.click('.slow', { timeout: 30000 }); await o.waitForFunction('f', null, { timeout: 20000 });
T('自己写了超时的不记（改默认值影响不到它）', SLOW.length === 1, SLOW);
let threw = false; await o.click('.bad').catch(() => { threw = true });
T('超时抛错的照抛，也记下', threw && SLOW.length === 2, SLOW);
T('preload 给页面和定位器都装上了', /watchSlow\(page,/.test(fs.readFileSync(new URL('../lib/preload.js', import.meta.url), 'utf8')) && /watchSlow\(Object\.getPrototypeOf\(page\.locator/.test(fs.readFileSync(new URL('../lib/preload.js', import.meta.url), 'utf8')));
T('run_all 把记录打在结果行下面（CI 日志里留得住）', /\\\[slow-action\\\]/.test(fs.readFileSync(new URL('../run_all.mjs', import.meta.url), 'utf8')));
const loc = { fill: async function (v) { now += 6000; return this.tag + v }, tag: 'T', toString: () => "locator('#a')" };
SLOW.length = 0; watchSlow(loc, ['fill'], clock); watchSlow(loc, ['fill'], clock);
T('this 原样传下去', await loc.fill('密码') === 'T密码');
T('定位器记选择器、不记输入的值；重复安装只记一次', SLOW.length === 1 && SLOW[0] === "fill 6.0s locator('#a')", SLOW);
// 这些行不能进回归快照比对和判定（否则慢一次就红）
const ra = fs.readFileSync(new URL('../run_all.mjs', import.meta.url), 'utf8'), noise = new Function('return ' + /const NOISE = (\/.*\/);/.exec(ra)[1])();
T('run_all 把这些行从输出里滤掉，结果行下面另从原始输出取', noise.test('[slow-action] click 6.0s .x') && !noise.test('PASS click') && /r\.out\.match\(\/\^\\\[slow-action/.test(ra));
SLOW.length = 0;   // 别让这里的假记录在退出时打出来，混进收集到的数据
// #1280：卡住不返回时要留下停在哪一步。假 playwright 的 newContext 永远不返回，像 run_all 超时那样 SIGKILL，日志里要有那一行
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-hang-')), mod = path.join(tmp, 'node_modules', 'playwright'); fs.mkdirSync(mod, { recursive: true });
  fs.writeFileSync(path.join(mod, 'index.js'), 'module.exports = { chromium: { launch: async () => ({ newContext: () => new Promise(() => {}), newPage() {} }) }, devices: {} }');
  fs.writeFileSync(path.join(tmp, 't.js'), "require('playwright').chromium.launch().then(b => b.newContext()); setTimeout(() => {}, 60000)");
  const r = spawnSync(process.execPath, ['-r', fileURLToPath(new URL('../lib/preload.js', import.meta.url)), path.join(tmp, 't.js')], { env: { ...process.env, NODE_PATH: path.join(tmp, 'node_modules'), NBQ_HANG_MS: '100' }, timeout: 3000, killSignal: 'SIGKILL', encoding: 'utf8' });
  T('newContext 卡住、进程被杀：日志里写着停在哪一步', r.signal === 'SIGKILL' && /\[hang\] browser\.newContext \d+s 未返回（负载 \d+）/.test(r.stderr), [r.signal, r.stderr]);
  T('起浏览器正常返回的不写', !/\[hang\] chromium\.launch/.test(r.stderr), r.stderr);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\nslow_action: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
