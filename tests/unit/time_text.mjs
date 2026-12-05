// 相对时间唯一实现 nbqAgo（11 月逃逸：通知显示「70 小时前」）。规则见 业务规则.md「时间显示」。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0040-工具.js'), 'utf8');
const load = tz => { const c = vm.createContext({ CITY: { tz } }); vm.runInContext(src + '\n;globalThis.__x={ago,nbqAgo:typeof nbqAgo==="function"?nbqAgo:null,nbqByMonth:typeof nbqByMonth==="function"?nbqByMonth:null}', c); return c.__x };
const { ago, nbqAgo } = load('Australia/Melbourne');
T('有 nbqAgo', !!nbqAgo);
const at = s => +new Date(s), NOW = at('2026-12-03T16:17:00+11:00'), S = 1e3, M = 60 * S, H = 60 * M, D = 24 * H;
const eq = (n, t, want, now = NOW) => { const got = nbqAgo ? nbqAgo(t, now) : null; T(n, got === want, { got, want }) };
eq('0 秒', NOW, '刚刚'); eq('59 秒', NOW - 59 * S, '刚刚'); eq('设备时钟偏慢（未来）', NOW + 5 * M, '刚刚');
eq('60 秒', NOW - M, '1 分钟前'); eq('59 分 59 秒', NOW - H + S, '59 分钟前'); eq('1 小时', NOW - H, '1 小时前');
eq('23 小时 59 分（不进位成 24 小时）', NOW - D + M, '23 小时前');
eq('满 24 小时', NOW - D, '昨天'); eq('截图：70 小时', NOW - 70 * H, '3 天前'); eq('截图：72 小时', NOW - 72 * H, '3 天前');
eq('日历差 2 天', at('2026-12-01T23:00:00+11:00'), '2 天前'); eq('日历差 6 天', at('2026-11-27T00:01:00+11:00'), '6 天前');
eq('日历差 7 天', at('2026-11-26T23:59:00+11:00'), '11月26日');
eq('跨年带年份', at('2025-12-20T10:00:00+11:00'), '2025年12月20日');
eq('跨年但不足 7 天', at('2026-12-31T10:00:00+11:00'), '2 天前', at('2027-01-02T11:00:00+11:00'));
// 夏令时：开始日只有 23 小时，结束日有 25 小时
eq('夏令时开始：差 2 个日历日但只有 47 小时', at('2026-10-03T12:00:00+10:00'), '2 天前', at('2026-10-05T12:00:00+11:00'));
eq('夏令时结束日：同一天里超过 24 小时也不再按小时说', at('2027-04-04T00:00:00+11:00'), '昨天', at('2027-04-04T23:30:00+10:00'));
eq('ISO 字符串', '2026-12-03T04:17:00Z', '1 小时前'); eq('Date 对象', new Date(NOW - 2 * H), '2 小时前');
for (const bad of [undefined, null, '', 'abc', NaN]) eq('无法解析 → 空白 ' + String(bad), bad, '');
// 天数按城市时区算，与手机 / 跑测试的机器时区无关
const t = at('2026-11-26T13:30:00Z');   // 墨尔本 11/27 00:30；珀斯 11/26 21:30
T('按城市时区算日历日', nbqAgo && nbqAgo(t, NOW) === '6 天前' && load('Australia/Perth').nbqAgo(t, NOW) === '11月26日');
T('旧名 ago 走同一实现', ago(Date.now() - 3 * D) === '3 天前', ago(Date.now() - 3 * D));
// 场边相册按城市当地的「年 + 月」分组（12-03：只按月份号分，明年 1 月会排到今年 12 月下面）
const { nbqByMonth } = load('Australia/Melbourne');
const P = ['2026-12-02T10:00:00+11:00', '2027-01-05T10:00:00+11:00', '2025-12-20T10:00:00+11:00', '2026-12-31T13:30:00Z' /* 墨尔本已是 2027-01-01 */, '2026-12-30T10:00:00+11:00'].map(at);
const G = nbqByMonth ? nbqByMonth(P.map(t => ({ t })), at('2027-01-06T12:00:00+11:00')) : [];
const got = G.map(g => [g.y, g.m, g.items.map(x => P.indexOf(x.t))]);
T('分组：跨年不混、新的组在前、组内新的在前', JSON.stringify(got) === JSON.stringify([[2027, 1, [1, 3]], [2026, 12, [4, 0]], [2025, 12, [2]]]), got);
T('空列表', !!nbqByMonth && nbqByMonth([]).length === 0);
// 守卫：前台不许再另写一套相对时间
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
const dup = ['shared', 'pwa', 'web'].flatMap(d => walk(path.join(DIR, 'src', d))).filter(f => !f.endsWith('0040-工具.js') && /['`] ?(分钟|小时)前['`]/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(DIR, f));
T('「N 分钟前 / 小时前」只在 0040-工具.js 里拼', dup.length === 0, dup);
console.log(`time_text: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
