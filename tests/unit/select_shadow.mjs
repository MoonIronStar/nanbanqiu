// tools/lib/select_shadow.mjs：选测影子对照（#2210）——红项怎么读、漏检怎么数、哪些运行不算、周报检出带齐文件
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { redItems, shadow, renderShadow, fetchShadow, prNo } from '../../tools/lib/select_shadow.mjs'; import { compute, render, pool } from '../../tools/weekly_metrics.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };

T('红项：「测试结果」列全，和失败注解去重', redItems([{ annotation_level: 'notice', title: '测试结果', message: '9 项，失败 2 项：frontend/a、visual/shots' }, { annotation_level: 'failure', title: 'frontend/a' }]).join() === 'frontend/a,visual/shots');
T('红项：环境没起来 / 退出码那条不算测试名', !redItems([{ annotation_level: 'failure', title: '测试没跑起来' }, { annotation_level: 'failure', title: '' }, { annotation_level: 'notice', title: '测试结果', message: '9 项，失败 0 项' }]).length);
T('PR 号：合并后 pull_requests 是空的，从标题取', prNo({ pull_requests: [], display_title: 'PR #12 x' }) === 12 && prNo({ pull_requests: [{ number: 3 }], display_title: 'PR #12' }) === 3);

const run = (id, pr, conclusion, o) => ({ id, event: 'pull_request', path: '.github/workflows/tests.yml', conclusion, pull_requests: [{ number: pr }], ...o }), f = n => [{ filename: n }];
const all = ['frontend/side', 'frontend/map', 'frontend/e2e_growth', 'visual/shots', 'admin/data'];
const runs = [
  run(1, 1, 'success'), run(2, 1, 'failure'), run(3, 1, 'failure'),   // 同一 PR 同一项红两次：运行算 2 次，项只算 1 个
  run(4, 2, 'failure'),                                                 // 一漏一中：不算「选测绿」
  run(5, 3, 'success'), run(6, 4, 'failure'), run(7, 5, 'success'),     // 轻量 / 读不出红项 / 没有文件
  run(8, 1, 'cancelled'), run(9, 1, 'skipped'), run(10, 1, 'failure', { event: 'schedule' }), run(11, 1, 'failure', { path: '.github/workflows/tests-fast.yml' }),
];
const s = shadow({ runs, all, weights: { 'frontend/side': 45 }, liteRe: /\.md$/,
  files: { 1: f('tests/frontend/side.js'), 2: f('tests/frontend/side.js'), 3: f('a.md'), 4: f('tests/frontend/side.js') },
  reds: { 2: ['frontend/map'], 3: ['frontend/map'], 4: ['frontend/side', 'frontend/map'], 6: [] } });
T('只算 PR 上跑出结果的 tests 运行；不算的各自计数', s.runs === 4 && s.redRuns === 3 && s.lite === 1 && s.unread === 1 && s.noFiles === 1, s);
T('选测绿、全量红：红的全没选上才算', s.modes.normal.blind === 2, s.modes);
T('测红的项按「PR + 测试名」去重', s.items === 3 && s.modes.normal.caught === 1 && s.modes.normal.missed.join() === '#1 frontend/map,#2 frontend/map', s.modes);
T('用时：登记的按权重，没登记的 15 秒', s.full === 4 * (45 + 4 * 15) && s.modes.normal.sec === 4 * 45, s);
{ const x = shadow({ runs: [run(1, 1, 'success')], all, files: { 1: f('src/pwa/script/0100-x.js') }, reds: {} });
  T('公共层：冒烟比普通选测少', x.modes.smoke.sec < x.modes.normal.sec, x.modes);
  const h = shadow({ runs: [run(1, 1, 'failure')], all, files: { 1: f('tests/run_all.mjs') }, reds: { 1: ['frontend/map'] } });
  T('改测试入口 = 全量，不会漏', h.modes.normal.sec === h.full && h.modes.normal.caught === 1, h);
  const a = shadow({ runs: [run(1, 1, 'success')], all, files: { 1: [{ filename: 'tests/unit/admin_x.mjs', status: 'modified' }] }, reds: {} });
  T('L 档：全量基数只算后台相关', a.full === 15, a) }

const md = renderShadow(s);
T('报告写明漏了哪些、占运行和占测红两个比例', /#1 frontend\/map、#2 frontend\/map/.test(md) && /2（占运行 50%，占测红的 66\.7%）/.test(md), md);
T('没有数据不除以 0', !/NaN|Infinity/.test(renderShadow(shadow({ runs: [], all, files: {}, reds: {} }))));
const week = sh => render(compute({ runs: [], pulls: [], now: '2027-01-02T00:00:00Z', shadow: sh }));
T('周报带上这一节；算不出来写原因；没给就不写', week(s).includes('选测影子对照') && /没算出来：坏了/.test(week({ err: '坏了' })) && !week().includes('影子对照'));

// 取数：一个接口坏了只少那一个；测试清单、权重、轻量正则都从仓库现读
const get = async u => { if (/runs\/2\/jobs/.test(u)) return { jobs: [{ id: 20, name: 'test (1/4)', conclusion: 'failure' }, { id: 21, name: 'test (2/4)', conclusion: 'success' }, { id: 22, name: 'scope', conclusion: 'failure' }] };
  if (/check-runs\/20\//.test(u)) return [{ annotation_level: 'failure', title: 'frontend/map' }];
  if (/pulls\/1\/files.*page=1$/.test(u)) return Array.from({ length: 100 }, (_, i) => ({ filename: i + '.js' })); if (/pulls\/1\/files.*page=2$/.test(u)) return f('last.js');
  throw new Error('404') };
const d = await fetchShadow('o/r', [run(2, 1, 'failure'), run(4, 2, 'failure')], get, pool);
T('取数：只读失败分片的注解、文件翻页取全、坏的跳过', d.reds[2].join() === 'frontend/map' && !(4 in d.reds) && d.files[1].length === 101 && !(2 in d.files), d.reds);
T('取数：清单是 PR 全量那一套', d.all.length > 100 && d.all.includes('frontend/map') && !d.all.some(x => /^(unit|static|pg|schema|regression)\//.test(x)), d.all.length);
T('取数：轻量正则能用（文档算、页面源码不算）', d.liteRe.test('docs/a.md') && !d.liteRe.test('src/pwa/script/1.js'));
const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/metrics.yml'), 'utf8'), report = yml.slice(yml.indexOf('\n  report:'), yml.indexOf('\n  docs:'));
T('周报工作流的检出带齐用到的文件', ['tools/lib/select_shadow.mjs', 'tools/lib/admin_lite.mjs', '.github/workflows/tests.yml', 'tests/'].every(x => report.split('\n').some(l => l.trim() === x)), report);
console.log(`\nselect_shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
