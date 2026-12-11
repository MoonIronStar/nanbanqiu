// 场边演示夹具棘轮（#369 D2c 总原则 5）：往页面注入演示夹具（addInitScript(SB_FIXTURE_JS)）的测试文件只许减不许增，D2c-3 归零后删演示代码。
// 新测试一律走真实模式：tests/lib/side_net_mock.js（M.install + M.signIn，数据可用 M.fixtureToApi(SB_FIXTURE_JS) 转成 feed 形状）。
// 迁完一个文件 → 从下面名单删掉那一行（名单里的文件不再注入也会红，逼着名单跟着变短）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))) };
const ALLOW = [   // 剩下的（12-12）：迁一个删一行
  'tests/e2e/sb_publish.mjs',
  'tests/frontend/side_notif.js',
  'tests/frontend/side_write.js',
  'tests/frontend/web_side.js',
  'tests/visual/shots.js',
  'tests/场边/lib.cjs',
];
export const INJECT = /addInitScript\(\s*SB_FIXTURE_JS\b/;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'reports' || e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : /\.(c|m)?js$/.test(e.name) ? [path.join(d, e.name)] : []);
const hits = walk(path.join(DIR, 'tests')).map(f => path.relative(DIR, f).split(path.sep).join('/')).filter(f => f !== 'tests/lib/side_fixture.js' && f !== 'tests/unit/sb_fixture_ratchet.mjs' && INJECT.test(fs.readFileSync(path.join(DIR, f), 'utf8'))).sort();
const extra = hits.filter(f => !ALLOW.includes(f)), gone = ALLOW.filter(f => !hits.includes(f));
T('没有新的测试文件注入场边演示夹具（新测试走 side_net_mock 真实模式）', !extra.length, extra);
T('名单里已迁完的文件已从名单删掉（棘轮只降不升）', !gone.length, gone);
T('自测：识别注入写法', INJECT.test('await ctx.addInitScript(SB_FIXTURE_JS);') && !INJECT.test("M.fixtureToApi(SB_FIXTURE_JS)"));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
