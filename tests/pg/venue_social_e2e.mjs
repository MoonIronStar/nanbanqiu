// Club Social 金标准端到端（ClubSocial_数据与运营方案 §12.5 第 2 项）：假网页 → 抓取脚本（createFetcher + run）→ 真 PostgreSQL（最小权限角色 nbq_collector）
//   → 后台接口审核 → 公开接口读到。只有网络和 DNS 是假的；脚本、函数、两个接口都是线上那份。
import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
import { adminKit } from './admin_kit.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const K = await adminKit('venue_social_e2e'), { T, call, as, q, one, dir } = K;
const load = f => import(pathToFileURL(path.join(dir, f)));
let col = null;
try {
  const { run, beat, changeRun } = await load('server/social/watch.mjs'), { createFetcher } = await load('server/social/fetch.mjs');
  const { handleApi } = await load('server/api/handler.mjs'), { makeDb } = await load('server/api/db.mjs');
  const URL1 = 'https://golden.example.org/social';
  let time = '6pm - 8pm', fee = '$10', phone = '', down = false;
  const page = () => `<html><body><h2>Social Tennis</h2><p>Every day ${time}</p><p>Visitors ${fee}</p>${phone}</body></html>`;
  const fetchImpl = async u => u.endsWith('/robots.txt') ? new Response('', { status: 404 })
    : down ? new Response('', { status: 404 }) : new Response(page(), { headers: { 'content-type': 'text/html' } });
  const get = createFetcher({ fetchImpl, resolve: async () => [{ address: '93.184.216.34' }] });
  const V = (await one(`insert into venues(name, short_name, suburb, location, status, city) values ('Golden TC', 'Golden', 'Kew', st_setsrid(st_makepoint(145.03, -37.80), 4326)::geography, 'active', 'melb') returning id`)).id;
  await q(`select svc_social_import($1::jsonb)`, [JSON.stringify({ venue_id: V, sources: [{ url: URL1, kind: 'club_site' }],
    sessions: [{ title: 'Social', kind: 'social', access: 'drop_in', visitors: 'yes', source_url: URL1, times: [{ repeat: 'weekly', dow: [1, 2, 3, 4, 5, 6, 7], start: '18:00', end: '20:00' }] }] })]);
  const no = +(await one(`select no from venue_sessions where venue_id = $1`, [V])).no;
  T('导入后上线', (await call('POST', '/admin/api/social/verify', { body: { no, status: 'active' }, cookie: as.operator })).s === 200);

  // 抓取作业用正式库那个最小权限角色
  const cl = await K.su.connect(); await cl.query('set role nbq_collector'); col = cl;
  const watch = async () => { await q(`update venue_sources set next_fetch_at = null`); return run(cl, { page: get, wait: async () => {}, runId: 'e2e-run' }) };
  const queue = async () => (await call('GET', '/admin/api/social/queue', { cookie: as.operator })).j.items;
  await q(`create role nbq_api login in role nbq_user, nbq_service`).catch(() => {});
  const cfg = K.su.options, connect = async () => { const c = new pg.Client({ host: cfg.host, port: cfg.port, user: 'nbq_api', database: 'nbq' }); await c.connect(); return c };
  const pub = async (p = '/api/social?city=melb&days=1') => { const r = await handleApi(new Request('https://x.test' + p), { verify: async () => null, db: makeDb(connect) }); return { s: r.status, j: await r.json() } };

  let out = await watch();
  T('第一次：读到、记基线、不进队列', out.ok === 1 && !out.changed.length && beat(out) === 'ok' && !(await queue()).length, out);
  out = await watch();
  T('没变：不进队列', !out.changed.length && !(await queue()).length, out);

  // 俱乐部改了时间和价格，页面上多了座机
  time = '7pm - 9pm'; fee = '$12'; phone = '<p>Phone (03) 9000 1234</p>';
  await q(`update venue_sessions set next_check_at = mel_today() + 80`);
  out = await watch();
  let items = await queue();
  const flag = items.find(x => x.op === 'flag'), tel = items.find(x => x.changes?.contact_phone);
  T('变了：一条页面有变化（带新时间）、一条座机建议', out.changed.length === 1 && flag && /7pm/.test(flag.evidence.note) && flag.evidence.url === URL1 && tel, items);
  T('这场的下次核对日提到今天', (await one(`select next_check_at = mel_today() x from venue_sessions where no = $1`, [no])).x);
  let p = await pub();
  T('审核前公开接口还是旧时间', p.s === 200 && p.j.items[0]?.start === '18:00', p);

  T('后台看过提醒', (await call('POST', '/admin/api/social/review', { body: { id: flag.id, action: 'apply' }, cookie: as.operator })).s === 200);
  T('后台通过座机', (await call('POST', '/admin/api/social/review', { body: { id: tel.id, action: 'apply' }, cookie: as.operator })).s === 200);
  const today = (await one(`select mel_today()::text d`)).d;
  T('后台改今天的时间', (await call('POST', '/admin/api/social/date', { body: { no, date: today, change: 'moved', start: '19:00', end: '21:00' }, cookie: as.operator })).s === 200);
  p = await pub();
  T('公开接口读到新时间', p.s === 200 && p.j.items[0]?.start === '19:00' && p.j.items[0]?.change === 'moved', p);
  p = await pub(`/api/venues/${V}/social`);
  T('公开接口读到通过后的座机', p.s === 200 && JSON.stringify(p.j).includes('9000 1234'), p);
  out = await watch();
  T('处理过的同一版页面不再进队列', !out.changed.length && !(await queue()).length, out);

  // 到期 → 复核 → 恢复（§12.3）：超过 120 天没核对就不列，后台点「核对过」后回来
  const listed = async () => (await pub()).j.items.length;
  await q(`update venue_sessions set verified_at = mel_today() - 121 where no = $1`, [no]);
  T('过期：公开接口不列', await listed() === 0);
  T('后台点「核对过」', (await call('POST', '/admin/api/social/verify', { body: { no, status: 'active' }, cookie: as.operator })).s === 200);
  T('复核后恢复列出', await listed() === 1);

  // 俱乐部资料同一条链（§12.4）：页面上出现公共邮箱 → 队列 → 通过 → 球场档案
  phone += '<a href="mailto:info@golden.example.org">mail</a>';
  await q(`update venue_sources set next_fetch_at = null`);
  out = await run(cl, { page: get, wait: async () => {}, runId: 'e2e-run', club: true });
  const mail = (await queue()).find(x => x.changes?.contact_email);
  T('俱乐部邮箱进审核队列', out.club === 1 && mail, { out, q: await queue() });
  T('通过后写进球场', (await call('POST', '/admin/api/social/review', { body: { id: mail?.id, action: 'apply' }, cookie: as.operator })).s === 200
    && (await one(`select contact_email e from venues where id = $1`, [V])).e === 'info@golden.example.org');

  // 三项演练（§12.7）：停抓开关从后台拨、改页演练走到公开接口、改回去那一批整批驳回。脚本用真库的 metrics watch=social-change
  const sw = on => call('POST', '/admin/api/switches/set', { body: { key: 'off_social_watch', on, reason: '停抓演练' }, cookie: as.owner });
  await q(`update venue_sources set next_fetch_at = null`);
  T('后台打开停抓：到期的也不抓', (await sw(true)).s === 200 && (await run(cl, { page: get, wait: async () => {} })).due === 0);
  T('后台关掉停抓：照常抓', (await sw(false)).s === 200 && (await run(cl, { page: get, wait: async () => {} })).due === 1);
  const others = (await queue()).length;
  let d = await changeRun(K.su, { page: get, runId: 'drill-a' });
  items = (await queue()).filter(x => x.evidence.run === 'drill-a');
  T('改页演练：多出的一行进待审核，带批次号', !d.undo && d.out.changed.length === 1 && d.no === no && items.length === 1 && /6pm - 8pm/.test(JSON.stringify(items[0].evidence.new)), { d, items });
  T('照着改时间后公开接口读到', (await call('POST', '/admin/api/social/date', { body: { no, date: today, change: 'moved', start: '18:30', end: '20:30' }, cookie: as.operator })).s === 200 && (await pub()).j.items[0]?.start === '18:30');
  d = await changeRun(K.su, { page: get, runId: 'drill-b' });
  T('再跑一次：页面改回原样，同一条提醒换成新批次', d.undo && d.out.changed.length === 1 && (await queue()).length === others + 1, d);
  const rj = await call('POST', '/admin/api/social/reject_run', { body: { run: 'drill-b' }, cookie: as.operator });
  T('后台整批驳回：只驳这一批，别的不动', rj.s === 200 && rj.j.rejected === 1 && (await queue()).length === others, rj);
  await K.su.query(`update venue_sources set next_fetch_at = null`);
  T('演练后再抓：和原来一样，没有残留', !(await watch()).changed.length);

  down = true; out = await watch();
  T('第一次打不开：这次运行记失败', beat(out) === 'failed', out);
  for (let i = 0; i < 2; i++) out = await watch();
  items = await queue();
  T('连续 3 次打不开进队列；之后的重试不再让运行算失败', items.some(x => x.op === 'flag' && /打不开/.test(x.evidence.note)) && beat(out) === 'ok', { out, items });
} catch (e) { await K.done(e) }
col?.release();
await K.done();
