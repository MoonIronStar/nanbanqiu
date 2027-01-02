// 俱乐部资料候选（迁移 20270304，#1988）：坐标 / 场地数 / 座机只进待审核；通过才写、能撤回；认错的 Brighton 提「不办了」
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const mig = () => loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270304_club_profile_candidates.sql'));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const venue = async (name, suburb, lng, lat, extra = {}) => { const cols = { name, short_name: name, suburb, location: `SRID=4326;POINT(${lng} ${lat})`, surfaces: '{hard}', status: 'active', city: 'melb', ...extra }, k = Object.keys(cols);
    return (await one(`insert into venues(${k.join(', ')}) values (${k.map((_, i) => '$' + (i + 1)).join(', ')}) returning id`, Object.values(cols))).id };
  const cob = await venue('Coburg Tennis Club', 'Coburg', 144.972265, -37.741227, { geo_source: 'admin' });
  const dig = await venue('Diggers Rest Tennis Club', 'Diggers Rest', 144.6826, -37.6164);
  const bun = await venue('Bundoora Tennis Club', 'Bundoora', 145.05, -37.7, { courts: 9 });   // 已有场地数：不提
  const yam = await venue('Yamala Park Tennis Club', 'Frankston South', 145.104465, -38.165803, { geo_source: 'admin' });   // 已经在对的位置：不提坐标
  const other = await venue('Coburg Tennis Club', 'Elsewhere', 144.9, -37.7);
  const bri = await venue('Brighton Tennis Club', 'Brighton', 145.0051, -37.9064);
  const sess = async (v, url, status) => { const s = (await one(`insert into venue_sources(venue_id, url, kind) values ($1, $2, 'clubspark') on conflict (venue_id, url) where url is not null do update set kind = excluded.kind returning id`, [v, url])).id;
    return (await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status, source_id) values ($1, $2 || $3, 'open_day', 'booking', 'yes', $3, $4) returning id`, [v, url, status, s])).id };
  const sa = await sess(bri, 'https://play.tennis.com.au/brightontennisclub/EventsV2', 'draft');
  await sess(bri, 'https://play.tennis.com.au/brightontennisclub/EventsV2', 'ended'); const keep = await sess(bri, 'https://brighton-vic.example/social', 'draft');
  const snap = async () => (await one(`select md5(string_agg(t::text, '|' order by t::text)) h from (select v::text t from venues v union all select s::text from venue_sessions s) t`)).h;
  // 01-02 正式库：包在 do 块里被当成「改写数据」→ 整库备份 200MB 超上限，迁移停了。只新增的候选要让检查看得懂
  const plan = JSON.parse(execFileSync(process.execPath, [path.join(HERE, '..', '..', 'tools/staging_migrate_check.mjs'), '--backup-plan', path.join(DIR, 'server/migrations/20270304_club_profile_candidates.sql')], { encoding: 'utf8' }));
  T('只新增候选：执行前不用备份任何表', plan.all === false && !plan.tables.length, plan);
  const before = await snap(), e1 = mig();
  T('迁移执行无错误，球场和活动一个字没改', !e1.length && await snap() === before, e1);
  const sug = async (v, f) => (await q(`select id, changes->$2 as ch, evidence, origin, status from venue_suggestions where venue_id = $1 and changes ? $2`, [v, f])).rows;
  const g = (await sug(cob, 'geo'))[0];
  T('坐标候选：旧值带来源，机器提、待审、有网址和核对日', g && g.ch.old.source === 'admin' && g.ch.old.lng === 144.972265 && g.ch.new.lng === 144.954117 && g.origin === 'machine' && g.status === 'pending' && /^https:/.test(g.evidence.url) && /核对日 2027-01-02/.test(g.evidence.note), g);
  T('场地数候选是数字', (await sug(dig, 'courts'))[0]?.ch.new === 4);
  T('已有场地数、坐标已经对、别的区同名 → 不提', !(await sug(bun, 'courts')).length && !(await sug(yam, 'geo')).length && !(await q(`select 1 from venue_suggestions where venue_id = $1`, [other])).rows.length);
  T('座机候选（空着才提）', (await sug(bun, 'contact_phone'))[0]?.ch.new === '03 9467 6769');
  const close = (await q(`select target_id, status from venue_suggestions where op = 'close'`)).rows;
  T('Brighton：只给来源是南澳页面、没结束的那场提「不办了」', close.length === 1 && close[0].target_id === sa && close[0].status === 'pending' && keep !== sa, close);
  T('待审里没有手机号、邮箱', !(await q(`select 1 from venue_suggestions where (changes::text || evidence::text) ~ '(\\m04[0-9]{2}|@)'`)).rows.length);
  const n = async () => (await one(`select count(*)::int n from venue_suggestions`)).n, n1 = await n();
  T('再跑一遍不重复提', !mig().length && await n() === n1);

  // 清单里的名字 + 区都在名录里（写错一个字 = 正式库静默跳过）
  const rows = [...fs.readFileSync(path.join(DIR, 'server/migrations/20270304_club_profile_candidates.sql'), 'utf8').matchAll(/^  \('([^']+)', '([^']+)', '(geo|courts|contact_phone)'/gm)];
  const book = fs.readFileSync(path.join(DIR, 'server/seed/social/俱乐部总表.csv'), 'utf8').split(/\r?\n/).map(l => l.split(','));
  T('清单 34 条，球场名和区都在名录里', rows.length === 34 && rows.every(r => book.some(b => b[1] === r[1] && b[3] === r[2])), [rows.length, ...rows.filter(r => !book.some(b => b[1] === r[1] && b[3] === r[2])).map(r => r[1])]);

  // 写入口：通过 / 撤回走同一个 venue_social_write
  const write = async (v, ch) => { try { await q(`select venue_social_write($1, $2)`, [v, ch]); return 'ok' } catch (e) { return e.message } };
  const now = async v => one(`select round(st_y(location::geometry)::numeric, 6)::float8 lat, round(st_x(location::geometry)::numeric, 6)::float8 lng, geo_source, courts, website_url from venues where id = $1`, [v]);
  T('通过：写坐标并标已核对', await write(cob, { geo: g.ch.new }) === 'ok' && (x => x.lng === 144.954117 && x.geo_source === 'admin')(await now(cob)), await now(cob));
  T('撤回：坐标和原来源都回去', await write(dig, { geo: (await sug(dig, 'geo'))[0].ch.new }) === 'ok' && await write(dig, { geo: (await sug(dig, 'geo'))[0].ch.old }) === 'ok' && (x => x.lng === 144.6826 && x.geo_source === 'suburb_centroid')(await now(dig)), await now(dig));
  T('场地数能写、能撤回成空；别的字段不动', await write(dig, { courts: 4 }) === 'ok' && (await now(dig)).courts === 4 && await write(dig, { website_url: 'https://d.example/' }) === 'ok' && (await now(dig)).courts === 4 && await write(dig, { courts: null }) === 'ok' && (await now(dig)).courts === null);
  const keep1 = await now(dig);
  T('坏值一律拒绝，不留半截', (await Promise.all([{ geo: null }, { geo: { lat: 144, lng: -37 } }, { geo: { lat: '-37', lng: 144 } }, { geo: { lat: -37, lng: 144, source: 'x' } }, { courts: 0 }, { courts: 41 }].map(ch => write(dig, ch)))).every(x => x !== 'ok') && JSON.stringify(await now(dig)) === JSON.stringify(keep1));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e.message)) } finally { await pool?.end(); c.stop() }
console.log(`club_profile_candidates: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
