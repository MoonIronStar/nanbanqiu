// 球局时间按城市时区（#997）：手机在上海选 19:00，发出去必须是球场当地 19:00。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const city = rd('src/shared/script/0030-城市.js').split('\n'), pick = p => city.slice(city.findIndex(l => l.startsWith(p)));
const core = [city.find(l => l.startsWith('const cityOffset=')), ...pick('const cwOf=').slice(0, 5)].join('\n');
const dayLine = ['let NOW=', 'const dayAt=', 'const hm=', 'const dOff='];
const load = (on, now) => { const tools = rd('src/pwa/script/0030-工具.js').split('\n');
  const code = `const NBQ_CITYTZ_ON=${on};const CITY={tz:'Australia/Melbourne'};\n${core}\n` + dayLine.map(p => tools.find(l => l.startsWith(p))).join('\n').replace('NOW=new Date()', `NOW=new Date('${now}')`) + '\n;({dayAt,hm,dOff,cwAt,cwOf,T0})';
  return vm.runInNewContext(code, { Intl, Date, Math, String }) };
const iso = d => new Date(+d).toISOString();
const tz0 = process.env.TZ;
for (const phone of ['Australia/Melbourne', 'Australia/Perth', 'Asia/Shanghai', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
  process.env.TZ = phone;
  const m = load(true, '2026-12-02T20:00:00Z');   // 墨尔本 12/3 07:00
  T(`${phone} 今天 19:00 = 墨尔本 19:00`, iso(m.dayAt(0, '19:00')) === '2026-12-03T08:00:00.000Z', iso(m.dayAt(0, '19:00')));
  T(`${phone} 读回仍是 19:00、第 0 天`, m.hm(m.dayAt(0, '19:00')) === '19:00' && m.dOff(m.dayAt(0, '19:00')) === 0);
  T(`${phone} 跨月第 40 天`, m.dOff(m.dayAt(40, '00:00')) === 40 && m.hm(m.dayAt(40, '23:30')) === '23:30');
  // 夏令时：2026-10-04 02:00 跳到 03:00（跳过）；2027-04-04 03:00 退回 02:00（重复）
  T(`${phone} 跳过的 02:30 顺延到 03:30`, iso(m.cwAt(2026, 9, 4, 2, 30)) === '2026-10-03T16:30:00.000Z', iso(m.cwAt(2026, 9, 4, 2, 30)));
  T(`${phone} 重复的 02:30 取第一次`, iso(m.cwAt(2027, 3, 4, 2, 30)) === '2027-04-03T15:30:00.000Z', iso(m.cwAt(2027, 3, 4, 2, 30)));
  T(`${phone} 切换日当天 19:00`, iso(m.cwAt(2026, 9, 4, 19, 0)) === '2026-10-04T08:00:00.000Z' && iso(m.cwAt(2027, 3, 4, 19, 0)) === '2027-04-04T09:00:00.000Z');
}
// 日期行 / 相对日期两端同一结果：开关开时按城市日历日（上海手机看墨尔本 12/4 00:30 的局 = 「明天 · 12月4日 周五」）
process.env.TZ = 'Asia/Shanghai';
for (const end of ['pwa', 'web']) {
  const L = rd(`src/${end}/script/0030-工具.js`).split('\n'), line = p => L.find(l => l.startsWith(p));
  const x = vm.runInNewContext(`const NBQ_CITYTZ_ON=true;const CITY={tz:'Australia/Melbourne'};\n${core}\n` + ['let NOW=', 'const WD=', 'const dOff=', 'const mdText=', 'const relDay=', 'const dateLine='].map(line).join('\n').replace('NOW=new Date()', "NOW=new Date('2026-12-02T20:00:00Z')") + '\n;({dateLine,relDay})', { Intl, Date, Math, String });
  const d = new Date('2026-12-03T13:30:00Z');
  T(`${end} 日期行按城市`, x.dateLine(d) === '明天 · 12月4日 周五' && x.relDay(d) === '明天', [x.dateLine(d), x.relDay(d)]);
}
process.env.TZ = 'Asia/Shanghai';
const off = load(false, '2026-12-02T20:00:00Z');   // 上海 12/3 04:00
T('开关关：照旧按手机时区', iso(off.dayAt(0, '19:00')) === '2026-12-03T11:00:00.000Z' && off.hm(off.dayAt(0, '19:00')) === '19:00', iso(off.dayAt(0, '19:00')));
// 12-13 所有者拍板上线：两个环境都默认开；本机 nbq_ff_citytz=0 / 1 强制关 / 开
const flag = city.find(l => l.startsWith('const NBQ_CITYTZ_ON='));
const flagAt = (env, ls = null) => vm.runInNewContext(flag + ';NBQ_CITYTZ_ON', { nbqFF: (k, v) => v, nbqEnvOf: () => env, location: { hostname: 'x' }, localStorage: { getItem: () => ls } });
T('开关：staging、prod 都默认开', flagAt('staging') === true && flagAt('prod') === true);
T('开关：本机 nbq_ff_citytz=0 关、=1 开', flagAt('prod', '0') === false && flagAt('prod', '1') === true);
process.env.TZ = tz0;
// 性能与等价（12-22 切页签卡顿）：整页重画问几千次偏移，格式器只许按时区建一次；记住的结果要和现算一致（含夏令时、半小时时区）
{ let made = 0; const F = Intl.DateTimeFormat; const spy = { DateTimeFormat: function (...a) { made++; return new F(...a) } };
  const m = vm.runInNewContext(`${core};({cityOffset,cwDayStart})`, { Intl: spy, Date, Math, String });
  for (let i = 0; i < 3000; i++) m.cwDayStart(new Date(Date.UTC(2026, 11, 1) + i * 36e5 * 7), 0, 'Australia/Melbourne', true);
  T('3000 次日期计算只建 1 个格式器', made === 1, made);
  const naive = (d, tz) => { const p = Object.fromEntries(new F('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(x => [x.type, x.value])); return Math.round((Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(+d / 6e4) * 6e4) / 6e4) };
  const bad = []; for (const tz of ['Australia/Melbourne', 'Australia/Adelaide', 'Australia/Lord_Howe', 'Asia/Kolkata', 'Asia/Kathmandu'])
    for (const day of ['2026-10-03', '2027-04-03']) for (let t = Date.parse(day + 'T00:00:00Z'), e = t + 48 * 36e5; t < e; t += 5 * 6e4)
      for (const x of [t - 1, t, t + 1]) if (m.cityOffset(new Date(x), tz) !== naive(new Date(x), tz)) bad.push([tz, new Date(x).toISOString()]);
  T('偏移和现算一致', bad.length === 0, bad.slice(0, 3)); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
