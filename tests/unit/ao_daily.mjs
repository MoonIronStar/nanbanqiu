// 澳网每日同步的核对规则（docs/design/ao2027/daily_sync.mjs）：纯函数 + 数据文件不变量。每条都是「坏数据红、好数据绿」。
import fs from 'fs'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || path.join(HERE, '..', '..');
const AO = path.join(DIR, 'docs/design/ao2027');
const { verifyMatches, applyEvidence, parseAoLive, parsePractice, pageText } = await import(pathToFileURL(path.join(AO, 'daily_sync.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const sched = { start: '2027-01-10', end: '2027-01-31' };
const m = (id, o = {}) => ({ match_id: id, date: '2027-01-17', venue_id: 'RLA', session: 'Night session', session_start_iso: '2027-01-17T19:00:00+11:00', status: 'Scheduled', teams: [{ players: [{ name: 'P' + id }] }], ...o });
const pv = (prev, next) => verifyMatches({ matches: prev }, { matches: next }, sched);
const ids = (n) => Array.from({ length: n }, (_, i) => m('M' + i));

T('好数据通过', pv([], ids(10)).problems.length === 0);
T('RLA 夜场 18:45 合理（2027 官网公布提前）', pv([], [m('A', { session_start_iso: '2027-01-17T18:45:00+11:00' })]).problems.length === 0);
T('夜场 18:30 被拦', pv([], [m('A', { session_start_iso: '2027-01-17T18:30:00+11:00' })]).problems.some((p) => p.includes('夜场')));
T('JCA 夜场 17:00 合理', pv([], [m('A', { venue_id: 'JCA', session_start_iso: '2027-01-17T17:00:00+11:00' })]).problems.length === 0);
T('日期不在赛期被拦', pv([], [m('A', { date: '2027-02-02' })]).problems.length === 1);
T('时间格式不是 +11:00 被拦', pv([], [m('A', { session_start_iso: '2027-01-17T19:00:00Z' })]).problems.length === 1);
T('场次数突降 30% 被拦', pv(ids(10), ids(6)).problems.some((p) => p.includes('突降')) && pv(ids(10), ids(8)).problems.length === 0);
T('match_id 重复被拦', pv([], [m('A'), m('A')]).problems.some((p) => p.includes('重复')));
T('球员消失：少量只提示，多于 5 人拦', pv(ids(10), ids(9)).warnings.length === 1 && pv(ids(10), ids(10).slice(0, 3).concat(ids(10).slice(3).map((x) => ({ ...x, teams: [{ players: [{ name: 'new' + x.match_id }] }] })))).problems.some((p) => p.includes('球员消失')));
T('已打完的比赛球员不算消失', pv(ids(10).map((x) => ({ ...x, status: 'Complete' })), ids(10).slice(0, 5)).warnings.length === 0);

const corpus = pageText('<p>Kids Tennis Day Sunday 10 January</p><div data-vue-component-props="&#x7B;&quot;t&quot;&#x3A;&quot;Girls Don&#x27;t Sync&quot;&#x7D;"></div>');
const items = [{ id: 'a', confidence: 'confirmed', evidence: ['Kids Tennis Day'] }, { id: 'b', confidence: 'confirmed', evidence: ['Alcaraz'] }, { id: 'c', confidence: 'reported', evidence: ["Girls Don't Sync"] }, { id: 'd', confidence: 'confirmed' }];
const log = applyEvidence(items, corpus, '2026-12-17');
T('官网页面已无原文 → 降为 reported，重新出现 → 升回 confirmed，无 evidence 不动', items.map((x) => x.confidence).join() === 'confirmed,reported,confirmed,confirmed' && log.length === 2, items);

const live = parseAoLive('<p>FRI 29 JAN 2027</p><p>TOPCOURT | 5:30-11:00pm AEDT Tickets from $69*</p><p>RuPaul DJ set</p><p>SUN 31 JAN 2027</p><p>ohn Cain Arena | 2:00-7:00pm AEDT</p><p>Benassi</p>');
T('AO LIVE 官方页：日期、场馆（含官网笔误）、24 小时制', live.length === 2 && live[0].start_time === '17:30' && live[0].end_time === '23:00' && live[1].location === 'John Cain Arena' && live[1].start_time === '14:00' && live[1].date === '2027-01-31', live);
{ const { mergeLive, SOURCES: S } = await import('../../docs/design/ao2027/daily_sync.mjs');
  const L = (id, t) => ({ id, title: t, source_url: S.aolive }), base = [L('live-0117', 'a'), { id: 'rla', title: 'x' }, L('live-0118', 'b'), L('live-0120', 'gone')];
  const m = mergeLive(base, [L('live-0118', 'B'), L('live-0117', 'A'), L('live-0125', 'new')], '2026-12-31');
  T('AO LIVE 原位更新：顺序不变、新的接最后、官网撤掉的删掉', m.map(x => x.id + ':' + x.title).join(',') === 'live-0117:A,rla:x,live-0118:B,live-0125:new' && m[0].fetched_at === '2026-12-31', m.map(x => x.id)); }
const pr = parsePractice({ timeblocks: [{ sessions: [{ court: { court_id: '9', uuid: 'u', name: 'Court 19' }, session_label: '9:30am - 10:00am', session_start_time: 1, session_end_time: 2, players: [{ full_name: 'A B', nationality: { iso_code: 'CHN' } }] }] }] }, '2027-01-11');
T('练习场解析', pr.length === 1 && pr[0].players[0].ioc === 'CHN' && pr[0].confidence === 'confirmed' && parsePractice({ timeblocks: [] }, 'x').length === 0, pr);

// 官方公告提醒：只挑赛事安排类、只认官网链接、看过的不再报、标题里的 @ 和语法挡掉
const { pickNews, newsBody, checkNews } = await import(pathToFileURL(path.join(AO, 'news.mjs')).href);
const N = (id, topic = 'AO 2027', o = {}) => ({ id, field_news_topic: topic, created: '2026-12-22T00:00:00+00:00', title: 'T' + id, path: 'https://ausopen.com/articles/news/a-' + id, ...o });
let nw = pickNews([N(1), N(2, 'Feature'), N(3, 'Media release', { title: 'Hi @SMG562 [x](y)\n#12 <b>' }), N(4, 'AO Hacks', { path: 'https://evil.example/a' })], { seen: [1] });
T('公告：专访类、看过的、非官网链接不报', nw.fresh.map((x) => x.id).join() === '3' && nw.next.seen.join() === '3,1', nw);
T('公告：标题挡掉 @ 提醒、链接语法、换行和 #编号', !/[@\[\]<>`\n]|#\d/.test(nw.fresh[0].title) && newsBody(nw.fresh).includes('https://ausopen.com/articles/news/a-3'), nw.fresh[0].title);
T('公告：再跑一次没有新的', pickNews([N(3, 'Media release')], nw.next).fresh.length === 0);
const bad = await checkNews(AO, async () => { throw new Error('HTTP 500') }), empty = await checkNews(AO, async () => ({ json: async () => ({ rows: [] }) }));
T('公告：接口坏了 / 返回空只提示，不抛错', bad.fresh.length === 0 && /500/.test(bad.warn) && /没返回/.test(empty.warn), [bad, empty]);

// 数据文件不变量
const ev = JSON.parse(fs.readFileSync(path.join(AO, 'events.json'), 'utf8'));
T('events：id 唯一', new Set(ev.items.map((x) => x.id)).size === ev.items.length);
T('events：confirmed 必须来自 ausopen.com 且有 fetched_at', ev.items.filter((x) => x.confidence === 'confirmed').every((x) => new URL(x.source_url).hostname.endsWith('ausopen.com') && x.fetched_at));
T('events：官网已无原文的慈善赛对阵不是 confirmed 就必须有 evidence', ev.items.filter((x) => /^ow-011[2-5]/.test(x.id) && /vs/.test(x.title) && x.confidence === 'confirmed').every((x) => x.evidence?.length));
T('events：版本号与最后一条 changelog 一致', ev.version === ev.changelog.at(-1).version);
fs.existsSync(path.join(AO, 'editorial.json')) && T('editorial.json 没被同步写过（保持示例态）', JSON.parse(fs.readFileSync(path.join(AO, 'editorial.json'), 'utf8'))._example_only === true);
// 同步窗口：GitHub 定时常晚一小时以上，不能按运行时刻判断（12-29 查到：赛前每天都被跳过，任务还显示成功）
const gate = fs.readFileSync(path.join(DIR, '.github/workflows/metrics.yml'), 'utf8').match(/\n  ao-sync:[\s\S]*?id: when\n {8}run: \|\n([\s\S]*?)\n {6}- /)[1];
const goes = (day, schedule, event = 'schedule') => /go=1/.test(spawnSync('bash', ['-c', `date() { case "$1" in +%F) echo ${day};; +%H) echo 01;; esac; }\nGITHUB_OUTPUT=$(mktemp)\nCRON='${schedule}'\n` + gate.replace(/\$\{\{ github\.event_name \}\}/g, event) + '\ncat "$GITHUB_OUTPUT"; rm -f "$GITHUB_OUTPUT"'], { encoding: 'utf8' }).stdout);
T('赛前：零点那次定时晚到 1 点也照跑', goes('2026-12-28', '0 13 * * *'));
T('赛前：18 点那次不跑；赛期两次都跑；02-01 起停；手动随时跑', !goes('2027-01-05', '0 7 * * *') && goes('2027-01-15', '0 7 * * *') && !goes('2027-02-01', '0 13 * * *') && goes('2027-03-01', '', 'workflow_dispatch'));
console.log(`ao_daily: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
