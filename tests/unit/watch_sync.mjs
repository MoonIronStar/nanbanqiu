// 官方场次 → 看球配置的 sessions / matches（server/watch/sync_schedule.mjs，#1419）：每条都是「坏输入红、好输入绿」。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || path.join(HERE, '..', '..');
const { planSync, dbBytes, sampleOfficial, sessionKey, matchId, configGap, inWindow, rehearseGate, rehearseShift, withPreset } = await import(pathToFileURL(path.join(DIR, 'server/watch/sync_schedule.mjs')).href);
const { checkContent } = await import(pathToFileURL(path.join(DIR, 'server/watch/content.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const live = () => ({ event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'sinner', name: '辛纳', latin: 'Sinner' }, { key: 'zheng', name: '郑钦文', latin: 'Zheng' }],
  sessions: [], matches: [], slots: [{ player: 'sinner', dates: ['2027-01-18'], sure: 'maybe' }], cards: [], polls: [], places: [], guide: ['手写指南'] });
const M = (id, o = {}) => ({ match_id: id, date: '2027-01-18', venue_id: 'RLA', court_id: 'c1', session: 'Day session', session_start_iso: '2027-01-18T11:00:00+11:00', not_before: null, order: 1, event: "Men's Singles", round: '1st Round', status: 'Scheduled',
  teams: [{ players: [{ name: 'Jannik Sinner' }] }, { players: [{ name: 'Some Player' }] }], link: 'https://ausopen.com/match/x', ...o });
const courts = [{ court_id: 'c1', name: 'Rod Laver Arena' }];
const many = n => Array.from({ length: n }, (_, i) => M('MS' + (100 + i), { order: i + 1 }));
const run = (l, ms, o) => planSync(l, { matches: ms }, courts, { today: '2027-01-18', ...o });

let p = run(live(), [M('MS101'), M('WS201', { session: 'Night session', session_start_iso: '2027-01-18T19:00:00+11:00', not_before: 'Not before 7:30pm AEDT', event: "Women's Singles" })]);
T('第一次：生成日 / 夜场 + 比赛，能过发布校验', !p.stop && checkContent(p.doc).length === 0 && p.doc.sessions.map(s => s.key).join() === '2027-01-18:d,2027-01-18:n' && p.doc.matches.length === 2, p);
T('球员姓氏对上 → 用球员键；认不出 → 写全名', p.doc.matches[0].a === 'sinner' && p.doc.matches[0].b === 'Some Player');
T('场次时间、球场、不早于、中文项目', p.doc.sessions[0].dayTime === '11:00' && p.doc.matches[0].court === 'Rod Laver Arena' && p.doc.matches[1].notBefore === '19:30' && p.doc.matches[1].round === '女单 1st Round');
T('手工内容（球员、预测、指南）原样保留', JSON.stringify(p.doc.players) === JSON.stringify(live().players) && p.doc.guide[0] === '手写指南' && p.doc.slots.length === 1);
T('官方来源统一指到官方赛程页（不信接口里的链接）', run(live(), [M('MS101', { link: 'https://evil.example/x' })]).doc.matches[0].source === 'https://ausopen.com/match-schedule');
T('编号转成合法键、夜场判断', matchId({ match_id: 'MS-108' }) === 'ms-108' && sessionKey(M('a', { session: '', session_start_iso: '2027-01-18T17:00:00+11:00' })) === '2027-01-18:n');

const base = run(live(), many(10)).doc;
T('没有变化 → 不发布', run(base, many(10)).skip === '没有变化');
T('官方没数据 → 不动', planSync(base, { matches: [] }, courts).skip && planSync(base, undefined, courts).skip);
const moved = many(10); moved[0] = M('MS100', { date: '2027-01-19', session_start_iso: '2027-01-19T11:00:00+11:00', order: 3 });
p = run(base, moved);
T('已发布的比赛改期 → 状态「有变」+ 原时间，可以发布', !p.stop && p.doc.matches[0].status === 'moved' && p.doc.matches[0].was === '01-18 11:00' && p.moved.join() === 'ms100', p);
const noted = structuredClone(base); noted.matches[1].note = '手写备注'; noted.matches[1].court = '手改球场';
p = run(noted, many(10));
T('matches[].note 保留；其余字段以官方为准', p.doc.matches[1].note === '手写备注' && p.doc.matches[1].status === 'moved' && p.doc.matches[1].court === 'Rod Laver Arena');
const done = many(10); done[2] = M('MS102', { order: 3, status: 'Complete' });
p = run(base, done); T('打完 → over', p.doc.matches[2].status === 'over' && !p.stop, p);
T('场次数相差超过 30% → 停（只存草稿）', run(base, many(6)).stop?.some(x => x.includes('30%')) && run(base, many(14)).stop?.some(x => x.includes('30%')));
const gone = many(10).map(m => ({ ...m, date: '2027-01-20', session_start_iso: '2027-01-20T11:00:00+11:00' }));
T('官方缺已入库日期且有没打完的 → 停', run(base, gone).stop?.some(x => x.includes('缺已入库日期')));
T('编号重复 → 停', run(live(), [M('MS1'), M('MS1')]).stop?.some(x => x.includes('重复')));
T('赛期外的场次不进文档', run(live(), [M('MS1'), M('MS2', { date: '2027-02-05', session_start_iso: '2027-02-05T11:00:00+11:00' })]).doc.matches.length === 1);
T('文档过大 → 停', run(live(), many(10), { max: 500 }).stop?.some(x => x.includes('256KB')));
const keep = structuredClone(base); keep.sessions.push({ key: '2027-01-12:d', stage: '资格赛', extra: [{ type: 'x', title: '附加活动' }] });
p = run(keep, many(10).concat(M('MS300', { order: 20 })));
T('已有场次（含附加活动）不被删、不被改', p.doc.sessions.some(s => s.key === '2027-01-12:d' && s.extra?.length === 1 && s.stage === '资格赛'), p.doc?.sessions);
// A1：配置里先放了没时间的夜场（候选文件生成，前台写「待官方公布」），官方公布后按同一个键合并：补上时间、阶段和人工字段不动、不出第二个
const pre = live(); pre.sessions = [{ key: '2027-01-18:d', stage: '正赛 · 预计R1 第一轮', extra: [{ kind: '活动', title: '球迷日' }] }, { key: '2027-01-18:n', stage: '正赛 · 预计R1 第一轮' }, { key: '2027-01-19:n', stage: '正赛 · 预计R1 第一轮' }];
const nightM = M('WS201', { session: 'Night session', session_start_iso: '2027-01-18T19:00:00+11:00', event: "Women's Singles" });
p = run(pre, [M('MS101'), nightM]);
const keys = (p.doc?.sessions || []).map(s => s.key), n18 = p.doc?.sessions.find(s => s.key === '2027-01-18:n');
T(':n 合并：每个键只有一个，没公布的 19 日夜场原样留着', !p.stop && keys.join() === '2027-01-18:d,2027-01-18:n,2027-01-19:n' && JSON.stringify(p.doc.sessions[2]) === JSON.stringify(pre.sessions[2]), p.stop || keys);
T(':n 合并：补上夜场时间，阶段、附加活动不被官方覆盖', n18?.nightTime === '19:00' && n18.stage === '正赛 · 预计R1 第一轮' && p.doc.sessions[0].dayTime === '11:00' && p.doc.sessions[0].extra?.length === 1 && p.doc.matches.find(m => m.id === 'ws201')?.session === '2027-01-18:n', p.doc?.sessions);
T(':n 合并：再跑一次 → 没有变化、不重复发布', run(p.doc, [M('MS101'), nightM]).skip === '没有变化');
T(':n 合并：只有日场比赛 → 预置夜场不动、不补时间', run(pre, [M('MS101')]).doc?.sessions.find(s => s.key === '2027-01-18:n')?.nightTime === undefined);
// A4：跳过要看得见。哪个库没设变量 → 报告第一行写明跳过了哪一库、缺什么；赛期内算失败（工作流标红 + 开 Issue），赛期外只是提示
const sched = { start: '2027-01-10', end: '2027-01-31' };
T('赛期窗口：01-10 到决赛次日 02-01', !inWindow('2027-01-09', sched) && inWindow('2027-01-10', sched) && inWindow('2027-02-01', sched) && !inWindow('2027-02-02', sched) && !inWindow('2026-12-24', sched));
T('都设了 → 不跳过', configGap({ NBQ_DB_URL: 'postgres://x', NBQ_WATCH_ADMIN: '7' }, 'prod', true) === null);
let g = configGap({ NBQ_DB_URL: '', NBQ_WATCH_ADMIN: '' }, 'prod', true);
T('赛期内正式库两样都没设 → 失败，写明库名和两个变量名', g?.fail === true && /^❌ 跳过正式库：没设 Secret NBQ_WATCH_DB_URL_PROD、仓库变量 NBQ_WATCH_ADMIN_PROD/.test(g.line) && /赛期内/.test(g.line), g);
g = configGap({ NBQ_DB_URL: 'postgres://x' }, 'staging', false);
T('赛期外测试库没设后台账号 → 不算失败，照样写明', g?.fail === false && /^⏭️ 跳过测试库：没设 仓库变量 NBQ_WATCH_ADMIN_STAGING/.test(g.line) && !/NBQ_DB_URL/.test(g.line), g);
T('只缺连接串 → 只点名连接串', /^❌ 跳过测试库：没设 Secret NBQ_DB_URL_STAGING（/.test(configGap({ NBQ_WATCH_ADMIN: '7' }, 'staging', true)?.line || ''));
T('认不出是哪个库 → 当失败，不静默跑', configGap({ NBQ_DB_URL: 'x', NBQ_WATCH_ADMIN: '7' }, '', false)?.fail === true);
// A3：演练参数（NBQ_WATCH_REHEARSE=往年年份）——只对测试库生效：把往年官方真数据平移到今年日期写测试库，量文档大小与用时
T('没设演练 → 照常', rehearseGate({ NBQ_WATCH_DB: 'staging' }) === null && rehearseGate({ NBQ_WATCH_DB: 'prod' }) === null);
T('测试库 + 2026 → 演练 2026', rehearseGate({ NBQ_WATCH_DB: 'staging', NBQ_WATCH_REHEARSE: '2026' })?.year === '2026');
g = rehearseGate({ NBQ_WATCH_DB: 'prod', NBQ_WATCH_REHEARSE: '2026' });
T('正式库带演练参数 → 整个跳过、不碰正式库，第一行写明', g?.skip === true && !g.year && /^⏭️ 跳过正式库：演练.*只对测试库/.test(g.line), g);
T('没说是哪个库也不演练', rehearseGate({ NBQ_WATCH_REHEARSE: '2026' })?.skip === true && !rehearseGate({ NBQ_WATCH_REHEARSE: '2026' }).year);
T('年份不对 → 报错不跑', rehearseGate({ NBQ_WATCH_DB: 'staging', NBQ_WATCH_REHEARSE: '2027; drop' })?.error && rehearseGate({ NBQ_WATCH_DB: 'staging', NBQ_WATCH_REHEARSE: '1' })?.error);
const y26 = { matches: [{ match_id: 'q1', period: 'Q', date: '2026-01-12', session_start_iso: '2026-01-12T10:00:00+11:00' }, { match_id: 'a', period: 'MD', date: '2026-01-18', session_start_iso: '2026-01-18T19:00:00+11:00' },
  { match_id: 'f', period: 'MD', date: '2026-02-01', session_start_iso: '2026-02-01T19:30:00+11:00' }, { match_id: 'n', period: 'MD', date: '2026-01-19', session_start_iso: null }] };
const sh = rehearseShift(y26, '2027-01-17');
T('平移：往年正赛首日对到今年正赛首日（同为周日），时间不变、日期跨月也对', sh.days === 364 && sh.matches.map(m => m.date).join() === '2027-01-11,2027-01-17,2027-01-31,2027-01-18' && sh.matches[1].session_start_iso === '2027-01-17T19:00:00+11:00' && sh.matches[2].session_start_iso === '2027-01-31T19:30:00+11:00' && sh.matches[3].session_start_iso === null, sh);
T('平移不改原数据', y26.matches[0].date === '2026-01-12');
T('往年没有正赛数据 → 报错', (() => { try { rehearseShift({ matches: [y26.matches[0]] }, '2027-01-17'); return false } catch { return true } })());
// 预置场次自动补进线上版（夜场不用再人手粘贴）：只加线上没有的键，已有场次一个字不动，赛期外的不加，补完能过发布校验、再补一次没有变化
const { buildSessions } = await import(pathToFileURL(path.join(DIR, 'docs/design/ao2027/to_content.mjs')).href);
const preset = buildSessions(), onlineDay = live(); onlineDay.sessions = preset.filter(x => x.key.endsWith(':d') && x.key >= '2027-01-11').map(x => ({ ...x, dayTime: x.key === '2027-01-18:d' ? '11:00' : undefined }));
onlineDay.sessions[8].stage = '手改阶段';
const wp = withPreset(onlineDay, preset.concat({ key: '2027-02-05:n', stage: 'x' }));
T('预置：补上线上缺的 15 个夜场，赛期外的不加', wp.added.length === 15 && wp.added.every(k => k.endsWith(':n')) && !wp.added.includes('2027-02-05:n'), wp.added);
T('预置：已有场次原样（手改的阶段、时间不动），按键排序，能过发布校验', wp.doc.sessions.find(x => x.key === onlineDay.sessions[8].key).stage === '手改阶段' && wp.doc.sessions.find(x => x.key === '2027-01-18:d').dayTime === '11:00' && wp.doc.sessions.map(x => x.key).join() === [...wp.doc.sessions.map(x => x.key)].sort().join() && checkContent(wp.doc).length === 0, checkContent(wp.doc));
T('预置：不改原文档；再补一次 → 没有要加的', onlineDay.sessions.length === 21 && withPreset(wp.doc, preset).added.length === 0 && withPreset(wp.doc, preset).doc === wp.doc);
T('预置：补完再走官方同步，夜场按键合并补时间', run(wp.doc, [M('MS101'), M('WS201', { session: 'Night session', session_start_iso: '2027-01-18T19:00:00+11:00' })]).doc?.sessions.filter(x => x.key === '2027-01-18:n').map(x => x.nightTime).join() === '19:00');
// 活动 / 大卡自动进页面（auto_events.mjs）：只动自动放进去、没人手改过的
const { applyAuto, practiceItems } = await import(pathToFileURL(path.join(DIR, 'server/watch/auto_events.mjs')).href);
const X = (id, title, date = '2027-01-12') => ({ id, date, kind: '表演', title }), C = (id, title, order) => ({ id, title, order });
const base2 = () => ({ sessions: [{ key: '2027-01-12:d', extra: [{ kind: '表演', title: 'A' }, { kind: '活动', title: '手写' }] }], cards: [C('c1', '手工卡', 1), C('ea', '卡A', 2)] });
const g0 = { extras: [X('a', 'A'), X('old', '以前删过的')], cards: [C('ea', '卡A', 9), C('eb', '没发过的卡', 3)] };
let a = applyAuto(base2(), g0);
T('第一次：只认领和记基线，页面内容一个字不变，不新增大卡', a.changed && JSON.stringify([a.doc.sessions, a.doc.cards]) === JSON.stringify([base2().sessions, base2().cards]) && Object.keys(a.doc.auto.ext).length === 2 && !a.doc.auto.cards.eb, a.doc.auto);
T('再跑一次没有变化', !applyAuto(a.doc, g0).changed);
let b = applyAuto(a.doc, { extras: [X('a', 'A（改时间）'), X('old', '以前删过的'), X('n', '新活动')], cards: [C('ea', '卡A2', 9)] });
T('来源改了 → 跟着改；新活动加上；手工的不动；删过的不补回；大卡内容跟着改、顺序保留', b.doc.sessions[0].extra.map(x => x.title).join() === 'A（改时间）,手写,新活动' && b.doc.cards[1].title === '卡A2' && b.doc.cards[1].order === 2 && !b.stop.length, b.doc);
const hand = structuredClone(a.doc); hand.sessions[0].extra[0].title = '后台改的 A'; hand.cards[1].title = '后台改的卡';
b = applyAuto(hand, { extras: [X('a', 'A（改时间）')], cards: [C('ea', '卡A2', 9)] });
T('后台改过的条目和大卡永不覆盖', b.doc.sessions[0].extra[0].title === '后台改的 A' && b.doc.sessions[0].extra.length === 2 && b.doc.cards[1].title === '后台改的卡' && !b.lines.length, b);
b = applyAuto(a.doc, { extras: [], cards: [] });
T('来源没了 → 撤下自动的（手工的留着）', b.doc.sessions[0].extra.map(x => x.title).join() === '手写' && b.doc.cards.map(c => c.id).join() === 'c1' && !b.stop.length, b);
const many2 = Array.from({ length: 8 }, (_, i) => X('m' + i, '活动' + i)), big = applyAuto({ sessions: [{ key: '2027-01-12:d', extra: many2.map(({ kind, title }) => ({ kind, title })) }] }, { extras: many2 }).doc;
T('一次撤太多 → 停（只存草稿）', applyAuto(big, { extras: many2.slice(0, 4) }).stop.length === 1 && !applyAuto(big, { extras: many2.slice(0, 6) }).stop.length);
const pr = practiceItems({ items: [{ date: '2027-01-12', players: [{ name: 'Jannik Sinner' }, { name: 'Nobody Known' }] }, { date: '2027-01-12', players: [{ name: 'Qinwen Zheng' }] }] }, live().players);
T('练习场：每天一行，只点名配置里的球员，带时段数', pr.length === 1 && pr[0].title === '球员公开训练：辛纳、郑钦文（2 个时段，以官网为准）' && pr[0].title.length <= 60, pr);
b = applyAuto(a.doc, { extras: [X('a', 'A'), X('old', '以前删过的'), ...pr], cards: g0.cards });
T('练习场开关打开就能加上（不受首次基线限制），关掉就撤下', b.doc.sessions[0].extra.some(x => x.kind === '训练') && !applyAuto(b.doc, g0).doc.sessions[0].extra.some(x => x.kind === '训练'));
T('文档大小按数据库量法（字节 + jsonb 空格）', dbBytes({ a: '中', b: [1, 2] }) === Buffer.byteLength('{"a": "中", "b": [1, 2]}'), dbBytes({ a: '中', b: [1, 2] }));
const { verifyMatches } = await import(pathToFileURL(path.join(DIR, 'docs/design/ao2027/daily_sync.mjs')).href);
const sm = rehearseShift(sampleOfficial('2026'), '2027-01-17'), smP = planSync(live(), sm, sm.courts);
T('模拟数据：约 920 场、过官方核对、能过发布校验、大小在库限内', sm.matches.length > 880 && sm.matches.length < 960 && !verifyMatches({ matches: [] }, sm, { start: '2027-01-10', end: '2027-01-31' }).problems.length && !smP.stop && dbBytes(smP.doc) < 250_000, [sm.matches.length, dbBytes(smP.doc || {}), smP.stop]);
const fr = applyAuto(base2(), { extras: [...g0.extras, { ...X('late', '后来公布的'), fresh: true }] });
T('首版之后才收录的活动：第一次跑也补上页面', fr.doc.sessions[0].extra.some(x => x.title === '后来公布的') && !fr.doc.sessions[0].extra.some(x => x.title === '以前删过的'), fr.doc.sessions);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
