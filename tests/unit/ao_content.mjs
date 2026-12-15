// 看球配置校验（ADR 0028 决定 3、4）：后台发布前用它拦住坏数据。
// 查：键格式与重复、引用不存在、删掉已被用户数据引用的键、比赛缺来源、大卡超限、链接域名。查不到：内容是否属实。
import { checkContent, sessionKeyOk, diffContent, releaseProblems, hasNul } from '../../server/watch/content.mjs';

let pass = 0, fail = 0;
const ok = (name, cond) => { cond ? pass++ : (fail++, console.log('✗ ' + name)); };
const base = () => ({
  event: { id: 'ao27', tz: 'Australia/Melbourne', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮' }],
  slots: [{ player: 'zhe', dates: ['2027-01-18'], sure: 'maybe' }],
  matches: [{ id: 'm1', session: '2027-01-18:d', a: 'zhe', b: '待定', status: 'set', source: 'https://ausopen.com/schedule' }],
  places: [{ key: 'gs', label: 'Garden Square 入口' }],
  polls: [{ id: 'p1', title: '男单冠军是谁？', options: ['甲', '乙'] }],
  cards: [{ id: 'c1', title: '澳网正赛开打', tone: 1, big: { kind: 'countdown', value: '2027-01-17' }, body: { kind: 'line', text: '墨尔本公园' }, buttons: [{ label: '看赛程', to: { kind: 'day', value: '2027-01-18' } }] }],
});
const errs = (edit, used) => { const d = base(); edit(d); return checkContent(d, used); };
const has = (name, edit, part, used) => { const e = errs(edit, used); ok(name + ' → ' + JSON.stringify(e), e.some(x => x.includes(part))); };

ok('好数据没有错误', checkContent(base()).length === 0);
ok('不是对象', checkContent(null).length > 0);
ok('场次键格式', sessionKeyOk('2027-01-18:d') && sessionKeyOk('2027-01-18:n') && !sessionKeyOk('18-0') && !sessionKeyOk('2027-02-30:d'));
has('缺赛事 id', d => { delete d.event.id; }, 'event.id');
has('场次键错', d => { d.sessions[0].key = '2027-1-18:d'; }, 'sessions[0].key');
has('场次超出赛期', d => { d.sessions.push({ key: '2027-03-01:d', stage: 'x' }); }, '赛期');
has('球员键重复', d => { d.players.push({ key: 'zhe', name: '重' }); }, '重复');
has('球员键含中文', d => { d.players[0].key = '郑'; }, 'players[0].key');
has('slot 指向不存在的球员', d => { d.slots[0].player = 'nobody'; }, 'slots[0].player');
has('slot 把握度', d => { d.slots[0].sure = 'yes'; }, 'slots[0].sure');
has('比赛缺来源', d => { delete d.matches[0].source; }, 'matches[0].source');
has('来源不是官网', d => { d.matches[0].source = 'https://example.com/x'; }, 'matches[0].source');
has('冒充官网的域名', d => { d.matches[0].source = 'https://ausopen.com.evil.example/x'; }, 'matches[0].source');
has('javascript 链接', d => { d.cards[0].buttons[0].to = { kind: 'url', value: 'javascript:alert(1)' }; }, 'buttons[0]');
has('比赛场次不存在', d => { d.matches[0].session = '2027-01-19:d'; }, 'matches[0].session');
has('三个按钮', d => { const b = d.cards[0].buttons[0]; d.cards[0].buttons = [b, b, b]; }, '最多 2 个');
has('配色超范围', d => { d.cards[0].tone = 5; }, 'tone');
has('中间内容类型', d => { d.cards[0].body = { kind: 'html' }; }, 'body.kind');
has('按钮指向不存在的球员', d => { d.cards[0].buttons[0].to = { kind: 'player', value: 'nobody' }; }, 'buttons[0]');
for (const v of [5, {}, 'ab']) has('按钮不是列表 ' + JSON.stringify(v), d => { d.cards[0].buttons = v; }, 'buttons：应该是列表');
for (const kind of ['toString', 'constructor', '__proto__'])
  has('按钮去向类型是对象自带的名字 ' + kind, d => { d.cards[0].buttons[0].to = { kind, value: 'javascript:alert(1)' }; }, 'buttons[0]');
has('投票卡指向不存在的投票', d => { d.cards[0].body = { kind: 'poll', poll: 'zz' }; }, 'body.poll');
has('删掉有人关注的球员', d => { d.players = []; d.slots = []; d.matches = []; }, '还有用户数据', { players: ['zhe'] });
has('删掉有人要去的场次', d => { d.sessions = []; d.matches = []; }, '还有用户数据', { sessions: ['2027-01-18:d'] });

// 发布前摘要与「有变 / 录错」
const clone = o => JSON.parse(JSON.stringify(o)), after = edit => { const d = clone(base()); edit(d); return d; };
ok('第一次发布没有必选项', diffContent(null, base()).need.length === 0 && diffContent(null, base()).lines[0] === '第一次发布');
ok('没改动没有摘要', diffContent(base(), base()).lines.length === 0);
const moved = after(d => { d.matches[0].notBefore = '14:00'; });
ok('改时间要说明', releaseProblems(base(), moved).length === 1 && releaseProblems(base(), moved)[0].includes('m1'));
ok('勾了录错就放行', releaseProblems(base(), moved, ['m1']).length === 0);
ok('选有变但没填原时间不放行', releaseProblems(base(), after(d => { d.matches[0].notBefore = '14:00'; d.matches[0].status = 'moved'; })).length === 1);
ok('选有变并填原时间放行', releaseProblems(base(), after(d => { d.matches[0].notBefore = '14:00'; d.matches[0].status = 'moved'; d.matches[0].was = '12:00'; })).length === 0);
ok('改备注不用说明', releaseProblems(base(), after(d => { d.matches[0].note = '加一句'; })).length === 0);
ok('新增比赛不用说明', releaseProblems(base(), after(d => { d.matches.push({ ...d.matches[0], id: 'm2' }); })).length === 0);
ok('摘要写出新增和修改', diffContent(base(), after(d => { d.matches.push({ ...d.matches[0], id: 'm2' }); d.players[0].name = '改'; })).lines.join('|') === '球员：修改 1（zhe）|比赛：新增 1（m2）');
ok('键顺序不同不算改', diffContent(base(), after(d => { d.players = [{ name: '郑钦文', key: 'zhe' }]; })).lines.length === 0);
ok('NUL 字符', hasNul('a\0b') && hasNul({ x: [{ y: 'a\0' }] }) && hasNul({ 'k\0': 1 }) && !hasNul({ a: '\\u0000', b: [1, null] }));
ok('已有变的比赛再改时间，原时间没更新不放行', releaseProblems(after(d => { d.matches[0].status = 'moved'; d.matches[0].was = '12:00'; }), after(d => { d.matches[0].status = 'moved'; d.matches[0].was = '12:00'; d.matches[0].notBefore = '16:00'; })).length === 1);
ok('已有变的比赛再改时间，原时间更新了放行', releaseProblems(after(d => { d.matches[0].status = 'moved'; d.matches[0].was = '12:00'; }), after(d => { d.matches[0].status = 'moved'; d.matches[0].was = '14:00'; d.matches[0].notBefore = '16:00'; })).length === 0);
ok('删已发布比赛要勾录错', releaseProblems(base(), after(d => { d.matches = []; })).length === 1 && releaseProblems(base(), after(d => { d.matches = []; }), ['m1']).length === 0);
ok('换编号重建也要说明', releaseProblems(base(), after(d => { d.matches[0].id = 'm9'; })).length === 1);
{ let deep = 1; for (let i = 0; i < 200000; i++) deep = { a: deep }; ok('极深嵌套不抛错', hasNul(deep) === false); }

console.log(`ao_content: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
