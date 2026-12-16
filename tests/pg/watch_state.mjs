// 一月看球 #12（#1006，ADR 0028）：关注 / 我要去 / 投票函数 + summary + 开关服务端拦。接口层在 tests/pg/api_write 的写法之外，这里直接以 nbq_user 身份调函数。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261216_watch_api_state.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const as = (role, uid) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  const mkUser = async n => (await one(`insert into users(nickname, phone_e164, utr, gender, pact_accepted_at) values ($1, $2, 5, 'm', now()) returning id`, [n, '+6140000' + String(Math.random()).slice(2, 6)])).id;
  const A = await mkUser('A'), B = await mkUser('B'); const a = as('nbq_user', A), b = as('nbq_user', B), anon = as('nbq_user', null);
  const fn = (u, f, ...args) => u(`select ${f}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args).then(r => r.ok ? { ok: true, r: r.rows[0].r } : r);
  const sw = (key, on) => pool.query(`insert into app_switches(key, is_on) values ($1,$2) on conflict (key) do update set is_on = excluded.is_on`, [key, on]);

  const future = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), past = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10);
  const doc = { event: { id: 'ao27' }, players: [{ key: 'sinner' }, { key: 'sabalenka' }], sessions: [{ key: future + ':n' }, { key: past + ':d' }],
    polls: [{ id: 'champ', options: ['a', 'b', 'c'] }, { id: 'old', options: ['a', 'b'], closes: '2020-01-01T00:00:00Z' }] };
  T('没发布配置：球员键不认', (await fn(a, 'api_watch_follow', 'ao27', 'sinner', true)).err === 'watch_bad_key');
  await pool.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't')`, [doc]);

  let r = await fn(a, 'api_watch_follow', 'ao27', 'sinner', true); T('关注', r.ok && r.r.on && r.r.fans === 1, r);
  r = await fn(a, 'api_watch_follow', 'ao27', 'sinner', true); T('重复关注幂等', r.ok && r.r.fans === 1, r);
  r = await fn(b, 'api_watch_follow', 'ao27', 'sinner', true); T('另一人关注，计数 2', r.ok && r.r.fans === 2, r);
  r = await fn(a, 'api_watch_follow', 'ao27', 'sinner', false); T('取消关注', r.ok && r.r.fans === 1 && !r.r.on, r);
  r = await fn(a, 'api_watch_follow', 'ao27', 'sinner', false); T('重复取消幂等', r.ok && r.r.fans === 1, r);
  T('未知球员 watch_bad_key', (await fn(a, 'api_watch_follow', 'ao27', 'nobody', true)).err === 'watch_bad_key');
  T('on 缺失 invalid', (await fn(a, 'api_watch_follow', 'ao27', 'sinner', null)).err === 'invalid');
  T('事件名格式 invalid', (await fn(a, 'api_watch_follow', 'AO 27', 'sinner', true)).err === 'invalid');
  T('未登录不能关注', !(await fn(anon, 'api_watch_follow', 'ao27', 'sinner', true)).ok);

  r = await fn(a, 'api_watch_attend', 'ao27', future + ':n', true); T('我要去', r.ok && r.r.going === 1, r);
  r = await fn(a, 'api_watch_attend', 'ao27', future + ':n', true); T('重复我要去幂等', r.ok && r.r.going === 1, r);
  T('已结束场次拒绝', (await fn(a, 'api_watch_attend', 'ao27', past + ':d', true)).err === 'watch_session_past');
  T('已结束场次连取消也拒绝', (await fn(a, 'api_watch_attend', 'ao27', past + ':d', false)).err === 'watch_session_past');
  T('配置里没有的场次', (await fn(a, 'api_watch_attend', 'ao27', future + ':d', true)).err === 'watch_bad_key');
  const t = await one(`select watch_session_over('2027-01-17:d','2027-01-17 18:00+11') b, watch_session_over('2027-01-17:n','2027-01-18 01:59+11') c, watch_session_over('2027-01-17:n','2027-01-18 02:00+11') d`); T('边界', t.b && !t.c && t.d, t);

  r = await fn(a, 'api_watch_vote', 'ao27', 'champ', 1); T('投票', r.ok && r.r.choice === 1, r);
  r = await fn(a, 'api_watch_vote', 'ao27', 'champ', 2); T('改票', r.ok && (await one(`select choice from watch_vote where user_id=$1`, [A])).choice === 2, r);
  T('选项越界 invalid', (await fn(a, 'api_watch_vote', 'ao27', 'champ', 3)).err === 'invalid');
  T('截止后拒绝', (await fn(a, 'api_watch_vote', 'ao27', 'old', 0)).err === 'watch_poll_closed');
  T('没有这个投票', (await fn(a, 'api_watch_vote', 'ao27', 'nope', 0)).err === 'watch_bad_key');
  T('选项为空 invalid', (await fn(a, 'api_watch_vote', 'ao27', 'champ', null)).err === 'invalid');

  await fn(b, 'api_watch_vote', 'ao27', 'champ', 2);
  r = await fn(anon, 'api_watch_summary', 'ao27'); const s = r.r;
  T('summary 匿名：聚合数字、无 me', r.ok && s.going[future + ':n'] === 1 && s.fans.sinner === 1 && s.votes.champ['2'] === 2 && s.me === null && Array.isArray(s.hot), s);
  r = await fn(a, 'api_watch_summary', 'ao27');
  T('summary 登录：只带自己的', r.ok && r.r.me.follows.length === 0 && r.r.me.attends.join() === future + ':n' && r.r.me.votes.champ === 2, r.r?.me);
  r = await fn(b, 'api_watch_summary', 'ao27'); T('summary 别人看不到我的关注', r.r.me.follows.length === 1 && r.r.me.attends.length === 0, r.r?.me);

  // 开关：服务端拦（前台开关只能藏界面）
  await sw('off_ao', true);
  for (const [n, p] of [['关注', fn(a, 'api_watch_follow', 'ao27', 'sinner', true)], ['我要去', fn(a, 'api_watch_attend', 'ao27', future + ':n', true)], ['投票', fn(a, 'api_watch_vote', 'ao27', 'champ', 1)], ['summary', fn(anon, 'api_watch_summary', 'ao27')]])
    T(`off_ao 开：${n} → watch_off`, (await p).err === 'watch_off');
  await sw('off_ao', false); await sw('off_ao_social', true);
  T('只开 off_ao_social 不影响关注 / 投票', (await fn(a, 'api_watch_follow', 'ao27', 'sinner', true)).ok && (await fn(a, 'api_watch_vote', 'ao27', 'champ', 1)).ok);
  T('watch_gate(true) 认 off_ao_social', (await fn(a, 'watch_gate', true)).err === 'watch_off' && (await fn(a, 'watch_gate', false)).ok);
  await sw('off_ao_social', false); T('开关关回去恢复', (await fn(a, 'watch_gate', true)).ok);

  // 权限
  for (const f of ['api_watch_follow(text,text,boolean)', 'api_watch_attend(text,text,boolean)', 'api_watch_vote(text,text,int)', 'api_watch_summary(text)'])
    T(`${f}：nbq_user 可执行、nbq_viewer / nbq_admin 不可`, (await one(`select has_function_privilege('nbq_user','${f}','execute') u, has_function_privilege('nbq_viewer','${f}','execute') v, has_function_privilege('nbq_admin','${f}','execute') m`)).u && !(await one(`select has_function_privilege('nbq_viewer','${f}','execute') v`)).v && !(await one(`select has_function_privilege('nbq_admin','${f}','execute') m`)).m);

  // 限频：投票每分钟 10 次，第 11 次 watch_vote_limit
  let last; for (let i = 0; i < 12; i++) { last = await fn(b, 'api_watch_vote', 'ao27', 'champ', i % 3); if (!last.ok) break }
  T('投票第 N+1 次被拦 watch_vote_limit', last.err === 'watch_vote_limit', last);
  for (let i = 0; i < 40; i++) { last = await fn(b, 'api_watch_follow', 'ao27', 'sabalenka', i % 2 === 0); if (!last.ok) break }
  T('关注每分钟 30 次，超了 watch_follow_limit', last.err === 'watch_follow_limit', last);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`watch_state: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
