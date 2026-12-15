// 一月看球 #12（#1006 §4.1）：关注 / 我要去 / 投票写接口 + summary。只测库函数（路由在 handler.mjs，api_spec 登记）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261216_watch_api.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const as = (role, uid) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const mkUser = async n => (await one(`insert into users(nickname, phone_e164, utr, gender) values ($1, $2, 5, 'm') returning id`, [n, '+6140000' + String(Math.random()).slice(2, 6)])).id;
  const A = await mkUser('A'), B = await mkUser('B'); const a = as('nbq_user', A), b = as('nbq_user', B), anon = as('nbq_user', null);
  const day = n => new Date(Date.now() + n * 864e5 + 11 * 36e5).toISOString().slice(0, 10);   // 墨尔本日期（夏令时 +11）
  const past = day(-3) + ':d', today = day(0) + ':d', future = day(5) + ':n';

  // 没发布过配置：键都不存在
  T('没发布配置：关注 → watch_bad_key', (await a(`select api_watch_follow('sinner', true)`)).err === 'watch_bad_key');
  T('没发布配置：summary 仍可读（空）', JSON.stringify((await anon(`select api_watch_summary() s`)).rows[0]?.s?.players) === '{}');

  const doc = { event: { id: 'ao27' }, players: [{ key: 'sinner' }, { key: 'zheng' }], sessions: [{ key: past }, { key: today }, { key: future }], polls: [{ id: 'champ', options: ['甲', '乙', '丙'] }] };
  await pool.query(`insert into watch_content(event_id, version, doc, note) values ('ao27', 1, $1, 't')`, [doc]);

  // 关注
  T('关注：没登录 → login_required', (await anon(`select api_watch_follow('sinner', true)`)).err === 'login_required');
  T('关注：开', (await a(`select api_watch_follow('sinner', true)`)).ok);
  T('关注：重复开幂等', (await a(`select api_watch_follow('sinner', true)`)).ok && +(await one(`select count(*) n from watch_follow where user_id=$1`, [A])).n === 1);
  T('关注：不存在的球员 → watch_bad_key', (await a(`select api_watch_follow('nobody', true)`)).err === 'watch_bad_key');
  T('关注：格式不对 → watch_bad_key', (await a(`select api_watch_follow('A;drop', true)`)).err === 'watch_bad_key' && (await a(`select api_watch_follow(null, true)`)).err === 'watch_bad_key');
  T('关注：on 为空 → watch_bad_key', (await a(`select api_watch_follow('sinner', null)`)).err === 'watch_bad_key');
  T('关注：关', (await a(`select api_watch_follow('sinner', false)`)).ok && +(await one(`select count(*) n from watch_follow where user_id=$1`, [A])).n === 0);
  T('关注：关一个没关注过的也成功', (await a(`select api_watch_follow('zheng', false)`)).ok);

  // 我要去
  T('我要去：未来场次', (await a(`select api_watch_attend($1, true)`, [future])).ok);
  T('我要去：今天的场次可以', (await a(`select api_watch_attend($1, true)`, [today])).ok);
  T('我要去：已过去的场次 → watch_session_past', (await a(`select api_watch_attend($1, true)`, [past])).err === 'watch_session_past');
  T('我要去：配置里没有的场次 → watch_bad_key', (await a(`select api_watch_attend($1, true)`, [day(7) + ':d'])).err === 'watch_bad_key');
  T('我要去：格式不对 → watch_bad_key', (await a(`select api_watch_attend('2027-01-20', true)`)).err === 'watch_bad_key');
  await pool.query(`insert into watch_attend(user_id,event_id,session_key) values ($1,'ao27',$2)`, [A, past]);
  T('我要去：过去场次可以取消', (await a(`select api_watch_attend($1, false)`, [past])).ok && +(await one(`select count(*) n from watch_attend where user_id=$1 and session_key=$2`, [A, past])).n === 0);

  // 投票
  T('投票：投', (await a(`select api_watch_vote('champ', 1)`)).ok);
  T('投票：改票只留一行', (await a(`select api_watch_vote('champ', 2)`)).ok && (await one(`select count(*) n, max(choice) c from watch_vote where user_id=$1`, [A])).c === 2 && +(await one(`select count(*) n from watch_vote where user_id=$1`, [A])).n === 1);
  T('投票：选项越界 → watch_bad_key', (await a(`select api_watch_vote('champ', 3)`)).err === 'watch_bad_key' && (await a(`select api_watch_vote('champ', -1)`)).err === 'watch_bad_key');
  T('投票：没有这个投票 → watch_bad_key', (await a(`select api_watch_vote('nope', 0)`)).err === 'watch_bad_key');
  T('投票：没登录 → login_required', (await anon(`select api_watch_vote('champ', 0)`)).err === 'login_required');

  // summary
  await b(`select api_watch_follow('sinner', true)`); await b(`select api_watch_attend($1, true)`, [future]); await b(`select api_watch_vote('champ', 0)`);
  const sa = (await a(`select api_watch_summary() s`)).rows[0].s, sb = (await anon(`select api_watch_summary() s`)).rows[0].s;
  T('summary：聚合数字', sa.players.sinner === 1 && sa.sessions[future] === 2 && sa.sessions[today] === 1 && sa.polls.champ['0'] === 1 && sa.polls.champ['2'] === 1, sa);
  T('summary：mine 只有自己的', JSON.stringify(sa.mine.follows) === '[]' && JSON.stringify(sa.mine.attend) === JSON.stringify([today, future].sort()) && JSON.stringify(sa.mine.votes) === '{"champ":2}', sa.mine);
  T('summary：没登录没有 mine，数字一样', sb.mine === undefined && sb.sessions[future] === 2, sb);

  // 限频：每分钟投票 10 次
  let lim = null; for (let i = 0; i < 12 && !lim; i++) { const r = await b(`select api_watch_vote('champ', ${i % 3})`); if (!r.ok) lim = r.err }
  T('投票：每分钟超 10 次 → rate_limited', lim === 'rate_limited', lim);

  // 前台不能绕过函数直接写
  T('前台不能直接写关注表', !(await a(`insert into watch_follow(user_id,event_id,player_key) values ('${A}','ao27','zheng')`)).ok);

  // 开关：off_ao 开着，读写都拦
  await pool.query(`insert into app_switches(key, is_on) values ('off_ao', true) on conflict (key) do update set is_on = true`);
  T('开关 off_ao：写被拦 watch_off', (await a(`select api_watch_follow('zheng', true)`)).err === 'watch_off' && (await a(`select api_watch_attend($1, true)`, [future])).err === 'watch_off' && (await a(`select api_watch_vote('champ', 0)`)).err === 'watch_off');
  T('开关 off_ao：summary 也拦', (await anon(`select api_watch_summary()`)).err === 'watch_off');
  await pool.query(`update app_switches set is_on = false where key = 'off_ao'`);
  T('开关关回去：恢复', (await a(`select api_watch_follow('zheng', true)`)).ok);

  // 被封 / 注销的账号不能写
  await pool.query(`update users set status = 'banned' where id = $1`, [B]).catch(() => { });
  const st = (await one(`select status from users where id=$1`, [B])).status;
  if (st === 'banned') T('封禁账号不能写', (await b(`select api_watch_follow('zheng', true)`)).err?.startsWith('account_'));
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`watch_api: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
