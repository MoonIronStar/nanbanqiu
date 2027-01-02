// 看球规则纯函数（ADR 0028 决定 4，src/shared/script/0600-看球_规则.js）：时段、场次键、日历橙点、大卡、人数文案。
// 放进空沙盒载入（证明不依赖页面）；换几个设备时区各跑一遍，结果必须一样。查不到：画出来什么样。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const SRC = fs.readFileSync(path.join(DIR, 'src/shared/script/0600-看球_规则.js'), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const load = () => { const c = vm.createContext({ CITIES: [{ zh: '墨尔本', tz: 'Australia/Melbourne' }] }); vm.runInContext(SRC + ';this.R={aoEntryInfo,aoClock,aoDaysTo,aoSessionKey,aoSessionParts,aoPhase,aoDots,aoDotText,aoCountText,aoCards}', c); return c.R; };

const doc = (x = {}) => ({ event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文' }, { key: 'sin', name: '扬尼克·辛纳', short: '辛纳' }, { key: 'alc', name: '阿卡' }], slots: [], matches: [], cards: [], ...x });
const mel = s => s + '+11:00';   // 墨尔本一月是夏令时

for (const tz of ['Australia/Melbourne', 'Asia/Shanghai', 'America/Los_Angeles', 'Pacific/Auckland']) {
  process.env.TZ = tz; const R = load();
  const c = R.aoClock('2027-01-17T13:30:00Z');
  T(tz + '：时钟按墨尔本', c.day === '2027-01-18' && c.at === '2027-01-18T00:30', c);
  const dots = R.aoDots(doc({ matches: [{ session: R.aoSessionKey('2027-01-18', true), a: 'zhe', b: '待定' }] }), ['zhe']);
  T(tz + '：场次键与日历日期一致', Object.keys(dots).join() === '2027-01-18' && R.aoSessionParts('2027-01-18:n').night, dots);
}
const R = load(), D = doc();
const ph = (at, focus, d = D) => R.aoPhase(d, mel(at), focus).phase;
const drawn = doc({ matches: [{ session: '2027-01-18:d', a: 'zhe', b: 'x' }] });
T('赛前 → 签表后（有对阵就算）', ph('2027-01-01T12:00') === 'pre' && ph('2027-01-01T12:00', null, drawn) === 'draw');
T('前一晚从 18:00 起', ph('2027-01-10T17:59') === 'pre' && ph('2027-01-10T18:00') === 'eve');
T('过零点就是当天，赛期里每天都是', ph('2027-01-11T00:00') === 'day' && ph('2027-01-25T23:59') === 'day');
T('决赛日之后是赛后并收官', ph('2027-02-01T00:00') === 'after' && R.aoPhase(D, mel('2027-02-01T00:00')).over && !R.aoPhase(D, mel('2027-01-31T23:59')).over);
T('有我要去的那天：按那天算', ph('2027-01-17T19:00', '2027-01-18') === 'eve' && ph('2027-01-18T09:00', '2027-01-18') === 'day' && ph('2027-01-19T00:00', '2027-01-18') === 'after' && ph('2027-01-15T19:00', '2027-01-18', drawn) === 'draw');

const slot = (player, sure, ...dates) => ({ player, sure, dates });
const d2 = doc({ slots: [slot('zhe', 'maybe', '2027-01-17', '2027-01-18'), slot('sin', 'expected', '2027-01-18'), slot('alc', 'confirmed', '2027-01-18')] });
const dots = R.aoDots(d2, ['zhe', 'sin', 'alc']);
T('可能 / 预计 = 空心', dots['2027-01-17'].sure === false && R.aoDots(d2, ['sin'])['2027-01-18'].sure === false);
T('一天一个点；有确定的就实心且只列确定的', dots['2027-01-18'].sure && dots['2027-01-18'].players.join() === 'alc', dots);
T('公布了对阵 = 实心', R.aoDots(doc({ ...d2, matches: [{ session: '2027-01-17:d', a: 'x', b: 'zhe' }] }), ['zhe'])['2027-01-17'].sure);
T('没关注 → 没有点', Object.keys(R.aoDots(d2, [])).length === 0);
T('点的文字', R.aoDotText(d2, dots['2027-01-17']) === '郑钦文可能出场' && R.aoDotText(d2, dots['2027-01-18']) === '阿卡出场'
  && R.aoDotText(d2, { sure: false, players: ['zhe', 'sin', 'alc'] }) === '郑钦文等 3 人可能出场' && R.aoDotText(d2, { sure: true, players: ['zhe', 'sin'] }) === '郑钦文、辛纳出场' && R.aoDotText(d2) === '');

T('圆圈用的单字 short 不进日历文字，用全名', R.aoDotText(doc({ players: [{ key: 'alc', name: '阿尔卡拉斯', short: '阿' }] }), { sure: true, players: ['alc'] }) === '阿尔卡拉斯出场');
T('人数文案', R.aoCountText(null, '要去') === '' && R.aoCountText(0, '要去') === '还没有人' && R.aoCountText(2, '要去') === '有人要去' && R.aoCountText(3, '要去') === '3 人要去');

const card = (id, x = {}) => ({ id, order: 1, tone: 1, title: id, big: { kind: 'text', value: 'VS' }, ...x });
const ids = (cards, at, counts) => R.aoCards(doc({ cards }), mel(at), counts).map(x => x.id).join();
const timed = [card('b', { order: 2 }), card('a', { from: '2027-01-05T09:00', to: '2027-01-06T09:00' })];
T('大卡：到点出现、到点撤下、按顺序', ids(timed, '2027-01-05T08:59') === 'b' && ids(timed, '2027-01-05T09:00') === 'a,b' && ids(timed, '2027-01-06T09:00') === 'b');
const cd = [card('c', { big: { kind: 'countdown', value: '2027-01-17' } }), card('z', { order: 2 })];
const big = (at, cards = cd) => R.aoCards(doc({ cards }), mel(at))[0].big;
T('倒计时：天数、当天、过期撤下', big('2027-01-14T23:00').text === '3' && big('2027-01-17T08:00').text === '今天' && ids(cd, '2027-01-18T00:00') === 'z');
const going = [card('g', { unit: '人要去', big: { kind: 'sessionGoing', value: '2027-01-18:d' } })];
const num = n => R.aoCards(doc({ cards: going }), mel('2027-01-05T09:00'), { sessionGoing: { '2027-01-18:d': n } })[0].big.text;
T('人数大字：不到 3 人或读不到不显示数字', num(7) === '7' && num(2) === '' && num(undefined) === '' && big('2027-01-05T09:00', going).text === '');
const many = [card('old', { to: '2027-01-02T00:00' }), ...[1, 2, 3, 4, 5, 6, 7].map(i => card('m' + i, { order: i + 1 }))];
T('大卡最多 6 张，过期的不占名额', ids(many, '2027-01-05T09:00') === 'm1,m2,m3,m4,m5,m6', ids(many, '2027-01-05T09:00'));
{ const multi = [card('j', { eyebrow: '01-23', to: '2027-02-01T00:00', big: { kind: 'text', value: '01-23' }, buttons: [{ label: '看这天', to: { kind: 'day', value: '2027-01-23' } }] })];
  const at = t => R.aoCards(doc({ cards: multi }), mel(t))[0];
  const a = at('2027-01-23T09:00'), b = at('2027-01-25T09:00');
  T('多日活动：开始当天照旧', a.big.text === '01-23' && a.eyebrow === '01-23' && a.buttons[0].to.value === '2027-01-23', a);
  T('多日活动进行中：「看这天」指今天、大字「进行中」、眉题写起始日', b.big.text === '进行中' && b.eyebrow === '01-23 起' && b.buttons[0].to.value === '2027-01-25', b);
  T('改写不动原配置', multi[0].buttons[0].to.value === '2027-01-23' && multi[0].eyebrow === '01-23'); }
T('没有可显示的卡 → 正赛倒计时；开打后没有', ids([], '2027-01-14T09:00') === 'sys-countdown' && ids([], '2027-01-17T00:00') === '');

{ const E = t => R.aoEntryInfo(Date.parse(mel(t)));   // 入口：开赛前倒数、明天、进行中、落幕（按墨尔本日期，与设备时区无关）
  const a = E('2026-12-17T10:00'), b = E('2027-01-10T20:00'), c = E('2027-01-20T12:00'), d = E('2027-02-01T09:00');
  T('入口：开赛前倒数天数', a.big === '25' && a.unit === '倒计时' && a.sub === 'AO 观赛，约个人一起去', a);
  T('入口：前一天说「明天」', b.big === '明天' && b.unit === '倒计时' && b.sub === 'AO 时间到，找个搭子明天见', b);
  T('入口：赛期「进行中」带 live', c.big === '进行中' && c.live === true && c.sub === '今天，找人一起看球去。', c);
  T('入口：落幕「回看」', d.big === '回看' && !d.live && d.sub === '澳网落幕，明年再见', d); }
console.log(`ao_rules: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
