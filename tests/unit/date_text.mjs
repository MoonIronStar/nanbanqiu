// 球局日期文字、跨年年份、「我的 UTR」今天更新（#997 §6 第 6 项；规则 §3 B）。pwa、web 两端都跑，手机时区矩阵。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const eq = (n, got, want) => { got === want ? pass++ : (fail++, console.log('FAIL ' + n, JSON.stringify({ got, want }))) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n');
const city = rd('src/shared/script/0030-城市.js'), from = p => city.slice(city.findIndex(l => l.startsWith(p)));
const core = [city.find(l => l.startsWith('const cityOffset=')), ...from('const cwOf=').slice(0, 5)].join('\n');
const shared = [['src/shared/script/0190-消息.js', 'const cxTime='], ['src/shared/script/0410-账号状态.js', 'const acctDate='], ['src/shared/script/0499-我的UTR.js', 'function utAgo']];
const load = (end, now) => {
  const L = rd(`src/${end}/script/0030-工具.js`), own = ['let NOW=', 'const WD=', 'const hm=', 'const dOff=', 'const mdText=', 'const relDay=', 'const dateLine='].map(p => L.find(l => l.startsWith(p)));
  const code = [`const NBQ_CITYTZ_ON=true;const CITY={tz:'Australia/Melbourne'};`, core, ...own, ...shared.map(([f, p]) => rd(f).find(l => l.startsWith(p)))].join('\n').replace('NOW=new Date()', `NOW=new Date('${now}')`);
  return vm.runInNewContext(code + '\n;({relDay,dateLine,cxTime,acctDate,utAgo})', { Intl, Date, Math, String });
};
const at = s => new Date(s);   // 带偏移的墨尔本时间
const tz0 = process.env.TZ;
for (const phone of ['Australia/Melbourne', 'Australia/Perth', 'Asia/Shanghai', 'America/Los_Angeles']) for (const end of ['pwa', 'web']) {
  process.env.TZ = phone; const tag = n => `${end} ${phone} ${n}`;
  const m = load(end, '2026-12-03T07:00:00+11:00');   // 周四
  const rel = s => m.relDay(at(s + '+11:00'));
  for (const [s, want] of [['2026-11-30T18:00:00', '11月30日 周一'], ['2026-12-01T10:00:00', '12月1日 周二'], ['2026-12-02T10:00:00', '昨天'], ['2026-12-03T10:00:00', '今天'], ['2026-12-03T18:00:00', '今晚'],
    ['2026-12-04T18:00:00', '明晚'], ['2026-12-05T10:00:00', '后天'], ['2026-12-06T00:30:00', '周日'], ['2026-12-09T23:30:00', '周三'], ['2026-12-10T00:30:00', '12月10日 周四'], ['2027-01-03T10:00:00', '2027年1月3日 周日']]) eq(tag('relDay ' + s), rel(s), want);
  eq(tag('relDay 去年'), m.relDay(at('2025-12-20T10:00:00+11:00')), '2025年12月20日 周六');
  eq(tag('relDay 夏令时开始日（已过）'), m.relDay(at('2026-10-04T10:00:00+11:00')), '10月4日 周日');
  eq(tag('relDay 夏令时结束日（明年）'), m.relDay(at('2027-04-04T23:30:00+10:00')), '2027年4月4日 周日');
  eq(tag('dateLine 今年'), m.dateLine(at('2026-12-03T18:00:00+11:00')), '今天 · 12月3日 周四');
  eq(tag('dateLine 明年'), m.dateLine(at('2027-01-03T10:00:00+11:00')), '2027年1月3日 周日');
  const eve = load(end, '2026-12-31T12:00:00+11:00');
  eq(tag('跨年的明天带年份'), eve.dateLine(at('2027-01-01T10:00:00+11:00')), '明天 · 2027年1月1日 周五');
  eq(tag('跨年的第 3 天仍写星期'), eve.relDay(at('2027-01-03T10:00:00+11:00')), '周日');
  eq(tag('聊天列表 今年'), m.cxTime(+at('2026-11-30T18:00:00+11:00')), '11/30');
  eq(tag('聊天列表 跨年'), m.cxTime(+at('2025-12-20T18:00:00+11:00')), '2025/12/20');
  eq(tag('账号到期 今年'), m.acctDate(+at('2026-12-31T23:30:00+11:00')), '12月31日');
  eq(tag('账号到期 明年'), m.acctDate(+at('2027-05-01T10:00:00+10:00')), '2027年5月1日');
  eq(tag('UTR 今天凌晨更新'), m.utAgo(+at('2026-12-03T00:30:00+11:00')), '今天更新');
  eq(tag('UTR 昨晚更新（不足 24 小时）'), m.utAgo(+at('2026-12-02T22:00:00+11:00')), '1 天前更新');
  eq(tag('UTR 设备时钟偏慢'), m.utAgo(+at('2026-12-04T00:05:00+11:00')), '今天更新');
  eq(tag('UTR 3 周'), m.utAgo(+at('2026-11-12T07:00:00+11:00')), '3 周前更新');
  eq(tag('UTR 缺时间'), m.utAgo(0), '');
}
process.env.TZ = tz0;
console.log(`date_text: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
