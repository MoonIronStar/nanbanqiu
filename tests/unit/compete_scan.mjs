// 读网页比对（server/compete/scan.mjs）：允许名单、每站间隔、重试、熔断、断网 / 改版 / 停办演练。假网络，不联网。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..'), at = p => pathToFileURL(path.join(DIR, p)).href;
const { scan, guard } = await import(at('server/compete/scan.mjs')), { rows, print } = await import(at('server/compete/extract.mjs')), { blank, report } = await import(at('server/compete/report.mjs')), { base } = await import(at('tests/fixtures/compete/base.mjs')), { load } = await import(at('server/compete/data.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const res = (status, body = '', h = {}) => ({ status, ok: status >= 200 && status < 300, headers: new Headers({ 'content-type': 'text/html', ...h }), body: (async function* () { yield Buffer.from(body) })() });
const html = (d = '25th March, 2027') => `<p>Entries close</p><p>${d}</p><p>Team fee $55</p>`, resolve = async () => [{ address: '93.184.216.34' }];
// n 个来源，每个一页；map 覆盖某个网址的回应
const world = (n, map = {}) => {
  const d = base(), ids = [...Array(n).keys()], url = i => `https://s${i}.example.org/dates`, seen = [], waits = []; let clock = 0;
  d.sources = [...ids.map(i => ({ id: 's' + i, mode: 'program', why: 'x', hosts: [`s${i}.example.org`], pages: [{ url: url(i), expect: 1 }] })), ...d.sources.slice(1)];
  d.seasons[0].evidence.h.source = 's0';
  const b = Object.fromEntries(ids.map(i => [url(i), { on: '2027-01-02', prints: rows(html()).map(print) }]));
  const fetchImpl = async u => { seen.push(u); clock += 100; const v = map[u]; return typeof v === 'function' ? v(seen.filter(x => x === u).length) : u.endsWith('/robots.txt') ? res(404) : res(200, html()) };
  return { d, b, url, seen, waits, run: (today = '2027-01-04', o = {}) => scan(d, b, o.prev || blank(), today, { on: true, fetchImpl, resolve, now: () => clock, wait: async ms => { waits.push(ms); clock += ms }, ...o }) };
};
const U = i => `https://s${i}.example.org/dates`, set = (i, v) => ({ [U(i)]: () => v() });

let w = world(4), r = await w.run();
T('都没变：没有提醒，状态记下样子', r.alerts.length === 0 && Object.keys(r.state.sig).length === 4 && !r.broken, r.alerts);
T('只请求允许程序读的站；只由人看的、线索站一次都不碰', w.seen.every(u => /^https:\/\/s\d\.example\.org\//.test(u)) && !w.seen.some(u => /\/\/[bc]\.example/.test(u)), w.seen);
w = world(4, set(1, () => res(200, html('18th March, 2027')))); r = await w.run();
T('改了一页：提醒里有标签和新的那行', r.alerts.length === 1 && /s1.*Entries close · 18th March, 2027/.test(r.alerts[0]) && !r.broken, r.alerts);
T('空跑：只计数不提醒', (x => x.alerts.length === 0 && /1 页和基准不同（空跑中/.test(x.note))(await w.run('2027-01-04', { on: false })));
T('没人处理：下周还在', (await w.run('2027-01-11', { prev: { ...blank(), sig: r.state.sig } })).alerts.length === 1);
T('网页里的字不能在 Issue 里 @ 人、插链接、关注释', (x => !/@someone|\]\(http|-->|<img/.test(x.alerts[0].replace(/^.*?\)：/, '')))(await world(4, set(1, () => res(200, html('3 May 2027 @someone [x](http://e.org) --> &lt;img&gt;')))).run()));

const twoBad = { ...set(1, () => res(200, html('1 May 2027'))), ...set(2, () => res(200, html('2 May 2027'))) };
w = world(5, twoBad); r = await w.run();
T('熔断：超过三成同时变，只报一条程序异常，整批不提醒', r.alerts.length === 1 && /检查程序异常：2 \/ 5/.test(r.alerts[0]) && r.broken, r.alerts);
T('熔断后状态不吞掉变化：下周照样认得出', (await world(5, twoBad).run('2027-01-11', { prev: { ...blank(), sig: r.state.sig } })).alerts[0].includes('检查程序异常'));
{ const one = await world(5, set(1, twoBad[U(1)])).run(), two = await world(5, twoBad).run('2027-01-11', { prev: { ...blank(), sig: one.state.sig } });
  T('分两周各变一页：积压的旧变化不触发熔断，两条都在', !two.broken && two.alerts.length === 2, two.alerts) }

const down = () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }) };
w = world(4, set(2, down)); r = await w.run();
T('断网：当次重试一次；第一周不提醒，第二周提醒', w.seen.filter(u => u === U(2)).length === 2 && !r.alerts.length && r.state.fail[U(2)] === 1 && /连续 2 次/.test((await w.run('2027-01-11', { prev: { ...blank(), fail: r.state.fail } })).alerts[0]), r.alerts);
T('断网：30 天内有日子的来源第一次就提醒', (await world(4, set(0, down)).run('2027-03-01')).alerts.length === 1 && !(await world(4, set(0, down)).run('2027-01-04')).alerts.length);
T('偶发一次 500：重试读到，不算失败', (x => !x.alerts.length && !Object.keys(x.state.fail).length)(await world(4, { [U(1)]: n => n === 1 ? res(500) : res(200, html()) }).run()));
T('robots.txt 偶发读不到：重试也要重新读 robots', (x => x.pages[1].status === 'ok')(await world(4, { 'https://s1.example.org/robots.txt': n => n === 1 ? res(503) : res(404) }).run()));
T('恢复以后失败次数清零', !Object.keys((await world(4).run('2027-01-11', { prev: { ...blank(), fail: { [U(2)]: 3 } } })).state.fail).length);
T('403：第一次就报停读、改成人看', /停读.*human/.test((await world(4, set(1, () => res(403))).run()).alerts[0]));
T('robots 变严：同样停读，页面不请求', (x => /robots 不允许/.test(x.r.alerts[0]) && !x.w.seen.includes(U(1)))(await (async () => { const w = world(4, { 'https://s1.example.org/robots.txt': () => res(200, 'User-agent: *\nDisallow: /') }); return { w, r: await w.run() } })()));
T('停办演练：404 提醒核实，写明先改 unsure', /停办.*unsure/.test((await world(4, set(1, () => res(404))).run()).alerts[0]));
{ const w = world(4, set(1, () => res(200, '<h1>Dates</h1><img src="/autumn.png">'))), a = await w.run(), b = await w.run('2027-01-11', { prev: { ...blank(), fail: a.state.fail } });
  T('改版演练：日期行全没了当失败处理，不写成「变了」', !a.alerts.length && a.pages[1].status === 'lost' && /读不到了/.test(b.alerts[0]), [a.alerts, b.alerts]) }
{ const w = world(4, set(1, () => res(302, '', { location: 'https://b.example.org/x' }))), a = await w.run();
  T('跳到名单外的站：不跟过去，提醒停读', !w.seen.some(u => u.includes('b.example.org')) && /名单外的站 b\.example\.org/.test(a.alerts[0]), a.alerts) }
T('过半没读到 = 这次运行失败', (await world(4, { ...set(0, down), ...set(1, down), ...set(2, down) }).run()).broken && !(await world(4, set(1, down)).run()).broken);
T('新来源还没有基准：提示，不当成变化', /还没有基准/.test((await (() => { const w = world(4); delete w.b[U(3)]; return w.run() })()).alerts[0]));

{ const waits = []; let clock = 0; const g = guard([{ id: 'x', mode: 'program', hosts: ['x.example.org'], gap_s: 10 }], { fetchImpl: async () => res(200), wait: async ms => { waits.push(ms); clock += ms }, now: () => clock });
  await g.fetch('https://x.example.org/robots.txt'); clock += 400; await g.fetch('https://x.example.org/a'); clock += 20000; await g.fetch('https://x.example.org/b');
  T('每站间隔：robots 和页面之间也等满 10 秒，过了就不等', waits.length === 1 && waits[0] === 9600, waits);
  T('名单外的域名在最底层就被拒', await g.fetch('https://app.utrsports.net/').then(() => false, () => true) && g.refused[0] === 'app.utrsports.net') }

// 真数据：名单里没有不该读的站，每个程序页都有基准
const real = load(path.join(DIR, 'data/compete')), prog = real.sources.filter(s => s.mode === 'program'), B = JSON.parse(fs.readFileSync(path.join(DIR, 'data/compete/baseline.json'), 'utf8'));
T('允许名单里没有 Tennis Australia、UTR、TROLS、TryBooking、RallyHub、Seniors', !prog.some(s => s.hosts.some(h => /(^|\.)(tennis\.com\.au|utrsports\.net|universaltennis\.com|trols\.org\.au|trybooking\.com|rallyhub\.au|tennisseniorsvic\.org\.au)$/.test(h))), prog.flatMap(s => s.hosts));
T('Tennis World 间隔 10 秒', prog.find(s => s.id === 'tennis-world').gap_s >= 10);
T('每个程序页都有基准，基准只有指纹', prog.flatMap(s => s.pages).every(p => B[p.url]?.prints.length) && Object.values(B).every(b => b.prints.every(x => /^[0-9a-f]{16}$/.test(x))));
T('报告带上读网页的结果', /## 程序看到的\n- ⚠️ x/.test(report(base(), '2027-01-04', blank(), { alerts: ['⚠️ x'], note: '读网页：1 / 2 页读到', state: { sig: { a: 'b' } } }).text));
const src = fs.readdirSync(path.join(DIR, 'server/compete')).map(f => fs.readFileSync(path.join(DIR, 'server/compete', f), 'utf8')).join('\n');
T('不写信：比赛代码里没有 mailto、剪贴板', !/mailto:|clipboard/.test(src));
console.log(`compete_scan: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
