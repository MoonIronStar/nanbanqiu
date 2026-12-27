// 现场墙纯规则（ADR 0035，src/shared/script/0618-看球_墙规则.js）：天色、赛时段文案、分段、轮询合并与间隔、拍摄时间。时间一律按墨尔本，换设备时区结果不变。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const read = f => fs.readFileSync(path.join(DIR, 'src/shared/script', f), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const load = () => { const c = vm.createContext({ CITIES: [{ zh: '墨尔本', tz: 'Australia/Melbourne' }], nbqFF: (_, v) => v, location: { search: '' }, localStorage: { getItem: () => null, setItem() {} } });
  vm.runInContext(read('0600-看球_规则.js') + 'const nbqAgo=(t,now)=>{const s=now-t;return s<6e4?"刚刚":s<36e5?Math.floor(s/6e4)+" 分钟前":Math.floor(s/36e5)+" 小时前"};' + read('0618-看球_墙规则.js') + ';this.R={NBQ_AO_WALL_ON,aoSky,aoEventDay,aoSkyText,aoWallPrompt,aoAgo,aoWallGroups,aoWallMerge,aoPollMs,aoShotEarly,aoExifTime}', c); return c.R; };
const at = s => Date.parse(s + '+11:00');
for (const tz of ['Australia/Melbourne', 'Asia/Shanghai', 'America/Los_Angeles']) {
  process.env.TZ = tz; const R = load(), now = at('2027-01-18T15:00');
  T(tz + '：开关默认关', R.NBQ_AO_WALL_ON === false);
  const g = R.aoWallGroups(['2027-01-18T14:30', '2027-01-18T00:10', '2027-01-17T23:50'].map(s => ({ publish_at: new Date(at(s)).toISOString() })), now);
  T(tz + '：按墨尔本日期分段', g.map(x => x[0] + x[1].length).join() === '刚刚这一小时1,今天早些时候1,更早1', g);
  T(tz + '：多久以前', R.aoAgo(now - 30e3, now) === '刚刚' && R.aoAgo(now - 120e3, now) === '2 分钟前' && R.aoAgo(at('2027-01-18T01:00'), now) === '14 小时前' && R.aoAgo(at('2027-01-17T23:00'), now) === '1月17日');
}
const R = load();
T('天色三段', [R.aoSky('05:59'), R.aoSky('06:00'), R.aoSky('16:59'), R.aoSky('17:00'), R.aoSky('19:00')].join() === 'night,day,day,dusk,night');
T('赛期外不说「进行中」；跨零点仍是夜场', R.aoSkyText('2027-03-01', '12:00') === '' && R.aoSkyText('2027-01-18', '00:30') === '夜场进行中' && R.aoSkyText('2027-01-18', '02:00') === '');
T('今日一拍：配置优先、截 30 字、空串回默认', R.aoWallPrompt({ prompts: { day: '看' } }, 'day') === '看' && R.aoWallPrompt({ prompts: { day: '长'.repeat(50) } }, 'day').length === 30 && R.aoWallPrompt({ prompts: { day: ' ' } }, 'day').length > 3);
const P = (id, m, balls) => ({ id, balls, publish_at: new Date(at('2027-01-18T12:00') + m * 6e4).toISOString() });
let m = R.aoWallMerge([P('b', 2, 0), P('a', 1)], [P('c', 3), P('b', 2, 5)], false);
T('合并：新帖攒着、删掉的撤下、网球数跟新', m.added.map(x => x.id).join() === 'c' && m.keep.map(x => x.id + x.balls).join() === 'b5', m);
m = R.aoWallMerge([P('b', 2), P('z', -9)], [P('c', 3), P('b', 2)], true);
T('合并：比第一页更早的不动', m.keep.map(x => x.id).join() === 'b,z', m);
T('轮询间隔：赛时更勤、出错退避封顶、带抖动', R.aoPollMs(true, 0, .5) === 20000 && R.aoPollMs(false, 0, .5) === 60000 && R.aoPollMs(true, 9, .5) === 320000 && R.aoPollMs(true, 0, 0) === 16000);
T('早拍：超过 3 小时；读不到不算', R.aoShotEarly(1, 4 * 36e5) && !R.aoShotEarly(0, 4 * 36e5) && !R.aoShotEarly(36e5, 2 * 36e5));
const exif = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE1, 0, 27]), Buffer.from('Exif\0\0' + '2027:01:18 14:05:06')]);
process.env.TZ = 'Australia/Melbourne';
T('拍摄时间', load().aoExifTime(exif) === at('2027-01-18T14:05:06') && load().aoExifTime(Buffer.from('nope nope nope nope nope')) === 0);
// 天色三档的正文对比度 ≥ 4.5（方案 §10 验收）：日 / 黄昏沿用全站 --ink / --ink2 / --mut，只换底色；夜场整套换。--dim 只有 3.3，墙上不许用来写字。
{
  const css = fs.readFileSync(path.join(DIR, 'src/shared/style/0382-看球_墙.css'), 'utf8'), base = fs.readFileSync(path.join(DIR, 'src/pwa/style/0010-开头.css'), 'utf8');
  const vars = t => Object.fromEntries([...t.matchAll(/--([a-z0-9]+):\s*(#[0-9a-fA-F]{3,6})\b/g)].map(m => [m[1], m[2]]));
  const hex = h => h.length === 4 ? '#' + [...h.slice(1)].map(c => c + c).join('') : h;
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(hex(h).slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
  const root = vars((/:root\s*\{[^}]*\}/.exec(base) || [''])[0]), sky = k => ({ ...root, ...vars((new RegExp('\\.ao-page\\[data-sky=' + k + '\\]\\{[^}]*\\}').exec(css) || [''])[0]) });
  const low = [];
  for (const k of ['day', 'dusk', 'night']) { const v = sky(k); for (const t of ['ink', 'ink2', 'mut']) for (const bg of ['bg', 'card']) if (v[t] && v[bg] && (k === 'night' || bg === 'bg')) { const r = ratio(v[t], v[bg]); if (!(r >= 4.5)) low.push([k, t, bg, +r.toFixed(2)]) } }
  T('天色三档：正文（ink / ink2 / mut）对底色 ≥ 4.5', low.length === 0 && Object.keys(sky('night')).includes('card'), low);
  T('天色：读到了三档的底色（防正则失效）', ['day', 'dusk', 'night'].every(k => /^#/.test(sky(k).bg || '')) && sky('night').ink !== root.ink);
  T('现场墙样式不用 --dim 写字（日间对比只有 3.3）', !/var\(--dim\)/.test(css));
}
console.log(`ao_wall: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
