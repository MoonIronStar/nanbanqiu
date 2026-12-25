// 演示模式测试棘轮（#1339）：tests/frontend 里跑演示模式（NBQ_NET 为空：nanbanqiu.test / file:// / 预览站打开页面）的文件只许减不许增。
// 现有的在文件里带标记（下面 MARK 那一行）；迁到真实模式（tests/lib/side_net_mock.js，页面开在 nanbanqiu.app + 假 /api/*）后删掉标记。
// 规则：跑演示模式 ⇔ 带标记；标记只许删不许加（和 origin/main 比；读不到时用 LIMIT 兜底）。新测试一律走真实模式。
// 盲区（文本扫描）：拼接出来的域名、经 tests/lib 里的辅助模块间接开页面。
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import { blank } from '../lib/src_scan.mjs';
const DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 900))) };
export const MARK = 'nbq-allow: demo-mode';
export const isDemo = t => /nanbanqiu\.test\b|\.pages\.dev|file:\/\//.test(blank(t));
const marked = t => t.includes(MARK);
const LIMIT = 80;
// 立守卫时已在排队 PR 里的新测试（它们合进来时不带标记也放行）：只许删不许加；合并并迁走 / 补标记后删行
const IN_FLIGHT = ['ao_events.js', 'ao_wall.js', 'badge_wall.js', 'celebrate_48h.js', 'helpers/ux.js', 'moment_fx.js', 'moment_history.js', 'moments.js', 'recap_expired.js', 'report_noshow.js', 'server_stats.js', 'social.js', 'two_player_noshow.js'].map(f => 'tests/frontend/' + f);

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : /\.(c|m)?js$/.test(e.name) ? [path.join(d, e.name)] : []);
const files = walk(path.join(DIR, 'tests/frontend')).map(f => [path.relative(DIR, f).split(path.sep).join('/'), fs.readFileSync(f, 'utf8')]);
const bare = files.filter(([f, t]) => isDemo(t) && !marked(t) && !IN_FLIGHT.includes(f)).map(([f]) => f);
T('没有新的演示模式测试（新测试走真实模式：tests/lib/side_net_mock.js，页面开在 https://nanbanqiu.app/）', !bare.length, bare);
const stale = files.filter(([, t]) => marked(t) && !isDemo(t)).map(([f]) => f);
T('不再跑演示模式的文件已删掉标记（只降不升）', !stale.length, stale);

const git = a => execFileSync('git', ['-C', DIR, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
let base = null;
try { base = git(['grep', '-l', MARK, 'origin/main', '--', 'tests/frontend']).split('\n').filter(Boolean).map(l => l.slice('origin/main:'.length)) } catch (_) {}   // 一个都没有 / 读不到 origin/main
const now = files.filter(([, t]) => marked(t)).map(([f]) => f);
if (base) { const added = now.filter(f => !base.includes(f)); T('没有新加的标记（只许删不许加）', !added.length, added) }
else { console.log(`  提示：origin/main 上读不到标记（首次引入或浅克隆），按上限 ${LIMIT || '（不比）'} 处理`); if (LIMIT) T(`标记数不超过 ${LIMIT}`, now.length <= LIMIT, now.length) }

T('自测：识别演示模式写法', isDemo("goto('https://nanbanqiu.test/')") && isDemo("'file://' + p") && isDemo('https://x.nanbanqiu-preview.pages.dev/') && !isDemo("goto('https://nanbanqiu.app/')") && !isDemo('// https://nanbanqiu.test/'));
console.log(`当前演示模式测试文件 ${files.filter(([, t]) => isDemo(t)).length} / ${files.length}`);
console.log(`demo_mode_ratchet: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
