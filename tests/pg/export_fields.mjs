// 「下载我的数据」的字段只增不减：api_export_me 每次整段重写，后写的版本很容易盖掉别人加的字段（时刻记录 / 纠错建议 / 留个时间出过一次）。
//   ① 编号最大的迁移和 schema.sql 里的定义，必须包含任何一版里出现过的字段名（含嵌套）；② 在库里实调一次，返回里要有这些顶层段。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
import { readSchema } from '../lib/schema.mjs';
const K = await adminKit('export_fields'), { T, one, q, user, dir } = K;
const REMOVED = new Set([]);   // 确实要拿掉的字段写在这里，附原因
const defs = sql => [...sql.matchAll(/create or replace function api_export_me\s*\([\s\S]*?\bend\s*\$\$\s*;/gi)].map(m => m[0].replace(/--[^\n]*/g, ''));
const keys = body => new Set([...body.matchAll(/'([a-z][a-z0-9_]*)'\s*,/g)].map(m => m[1]));
try {
  const mdir = path.join(dir, 'server/migrations');
  const vers = fs.readdirSync(mdir).filter(f => /^\d{8}_.*\.sql$/.test(f)).sort().flatMap(f => defs(fs.readFileSync(path.join(mdir, f), 'utf8')).map(b => ({ f, k: keys(b) })));
  const all = new Set(vers.flatMap(v => [...v.k]).filter(k => !REMOVED.has(k)));
  const missing = k => [...all].filter(x => !k.has(x)), last = vers[vers.length - 1];
  T('找得到各版导出函数', vers.length > 5 && all.has('profile'), vers.length);
  T(`编号最大的一版（${last.f}）包含历史全部字段`, missing(last.k).length === 0, missing(last.k));
  const sch = defs(readSchema(dir)), cur = keys(sch[sch.length - 1] || '');
  T('schema.sql 生效的一版包含历史全部字段', missing(cur).length === 0, missing(cur));

  const me = (await user('本人')).id;
  const call = async () => { const c = await K.su.connect(); try { await c.query('begin'); await c.query('set local role nbq_user'); await c.query(`select set_config('nbq.uid',$1,true)`, [me]); const v = (await c.query('select api_export_me() as v')).rows[0].v; await c.query('rollback'); return v } finally { c.release() } };
  const AVAIL = ['avail_slots', 'avail_intros'], has = (await one(`select to_regclass('public.avail_intros') is not null as v`)).v;
  let out = await call();
  const top = ['profile', 'games_hosted', 'messages', 'moments', 'appeals', 'venue_suggestions', 'sideline', 'watch', 'map', 'growth', 'server_events'];
  T('实调返回各段', top.every(k => k in out), top.filter(k => !(k in out)));
  if (!has) {   // 留个时间的表还没进这个库：造最小的两张，验证条件段
    T('没有留个时间的表时导出照常、不带这两段', AVAIL.every(k => !(k in out)));
    await q(`create table avail_slots(user_id uuid, day date, part smallint, city text, lat numeric, lng numeric, created_at timestamptz default now())`);
    await q(`create table avail_intros(user_a uuid, user_b uuid, day date, part smallint, a_answer text, b_answer text, game_id uuid, created_at timestamptz default now())`);
    await q('grant select on avail_slots, avail_intros to nbq_user');
    out = await call();
  }
  T('有留个时间的表时带上这两段', AVAIL.every(k => Array.isArray(out[k])), Object.keys(out));
  // 「没打成 / 我没去」的标记：列由另一条链加，有就带、没有就照常
  const col = (await one(`select 1 as v from information_schema.columns where table_name = 'game_participants' and column_name = 'optout'`));
  if (!col) {
    T('没有 optout 列时不带 optouts', !('optouts' in out));
    await q('alter table game_participants add column optout text, add column optout_at timestamptz');
    out = await call();
  }
  T('有 optout 列时带上 optouts', Array.isArray(out.optouts), Object.keys(out));
  await K.done();
} catch (e) { await K.done(e) }
