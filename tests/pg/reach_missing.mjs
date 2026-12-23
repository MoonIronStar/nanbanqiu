// 触达监控「应发没发」两向验证（方案 §4 §5）：用真实业务函数 / 定时任务造出每一种事件 → ① 提醒都在时漏发 = 0（不误报）→ ② 把提醒删光，每条规则都报出来（不漏报）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };

const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20270151_reach_monitor_gaps.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = async (s, p) => (await pool.query(s, p)).rows, one = async (s, p) => (await q(s, p))[0];
  // 前台身份调函数：每次一个事务（和线上一样）
  const as = async (uid, sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]); const r = await cl.query(sql, params); await cl.query('commit'); return r.rows[0] && Object.values(r.rows[0])[0] }
    catch (e) { await cl.query('rollback').catch(() => { }); T('业务函数：' + sql, false, [e.message, e.detail]) } finally { cl.release() } };

  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('核对场','核对场','Brighton','3186','POINT(145 -37.9)','{hard}','active') returning id`)).id;
  let un = 0; const mk = async () => (await one(`insert into users(phone_e164, nickname, utr, gender, pact_accepted_at) values ($1, 'u' || $2, 5, 'm', now()) returning id`, ['+614300000' + String(100 + ++un), un])).id;
  let sc = 0; const game = async (host, start, o = {}) => (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,join_mode,created_at) values ($1,$2,$3,${start},60,$4,$5,3,8,$6,now() - interval '3 days') returning id`,
    ['mm' + (++sc), host, V, o.type || 'doubles', o.cap || 4, o.mode || 'approve'])).id;
  const tomorrow = n => `date_trunc('day', now() at time zone 'Australia/Melbourne') at time zone 'Australia/Melbourne' + interval '${n} days 10 hours'`;
  const host = await mk(), a = await mk(), b = await mk(), d = await mk(), e = await mk();

  // 申请 → 通过 / 婉拒 / 满员 / 有人退出 / 空出位置
  const G1 = await game(host, tomorrow(2), { type: 'singles', cap: 2 });
  await as(a, `select api_apply($1)`, [G1]); await as(b, `select api_apply($1)`, [G1]);
  await as(host, `select api_approve($1,$2)`, [G1, a]);   // b 满员自动结束
  await as(a, `select api_leave($1)`, [G1]);               // 发起人收到退出，b 收到「有空位」
  const G2 = await game(host, tomorrow(3));
  await as(a, `select api_apply($1)`, [G2]); await as(host, `select api_decline($1,$2,'pass')`, [G2, a]);
  // 直接加入 → 改时间 → 顺延 → 取消（取消时还有一个待确认的人）
  const G3 = await game(host, tomorrow(4), { mode: 'instant' });
  await as(a, `select api_join($1)`, [G3]);
  await as(host, `select api_game_edit($1, jsonb_build_object('starts_at', (select starts_at + interval '1 hour' from games where id = $1)))`, [G3]);
  const G4 = await game(host, `now() + interval '90 minutes'`);
  await q(`insert into game_participants(game_id,user_id,role,status,via,approved_at,decided_at) values ($1,$2,'player','approved','request',now() - interval '1 day',now() - interval '1 day')`, [G4, d]);
  await q(`insert into notifications(user_id,kind,game_id,actor_id) values ($1,'request',$2,$3), ($3,'approved',$2,$1)`, [host, G4, d]);
  await q(`update games set starts_at = starts_at + interval '1 hour', postponed_at = now(), time_set_at = now() where id = $1`, [G4]);   // 顺延接口只在开打前很短的窗口能用：按它写的两样东西造
  await q(`with x as (insert into game_changes(game_id,changed_by,fields,is_major) values ($1,$2,'{"starts_at":[1,2]}',true) returning 1) insert into notifications(user_id,kind,game_id,actor_id) select $3,'postponed',$1,$2 from x`, [G4, host, d]);
  await q(`update games set postponed_at = (select created_at from game_changes where game_id = $1) where id = $1`, [G4]);
  const G5 = await game(host, tomorrow(5));
  await as(a, `select api_apply($1)`, [G5]); await as(host, `select api_approve($1,$2)`, [G5, a]); await as(b, `select api_apply($1)`, [G5]);
  await as(host, `select api_game_cancel($1)`, [G5]);
  // 申请超时
  const G6 = await game(host, `now() + interval '5 hours'`);
  await as(e, `select api_apply($1)`, [G6]);
  await q(`update game_participants set created_at = now() - interval '2 days' where game_id = $1`, [G6]);
  await q(`select job_expire_applications((select application_deadline(p.created_at, g.starts_at) + interval '1 minute' from game_participants p join games g on g.id = p.game_id where p.game_id = $1 and p.user_id = $2))`, [G6, e]);
  // 开打前：还缺人 → 快开打 → 没凑齐收场
  const G7 = await game(host, `now() - interval '40 minutes'`);
  await q(`insert into game_participants(game_id,user_id,role,status,via,created_at,approved_at,decided_at) values ($1,$2,'player','approved','request',now() - interval '2 days',now() - interval '2 days',now() - interval '2 days')`, [G7, b]);
  await q(`insert into notifications(user_id,kind,game_id,actor_id) values ($1,'request',$2,$3), ($3,'approved',$2,$1)`, [host, G7, b]);
  await q(`select job_unfilled_reminders(now() - interval '100 minutes')`);
  await q(`select job_soon_reminders(now() - interval '50 minutes')`);
  await q(`select job_start_checks(now())`);
  // 赛后回顾 + 爽约
  const G8 = await game(host, `now() - interval '15 hours'`, { type: 'singles', cap: 2 });
  await q(`insert into game_participants(game_id,user_id,role,status,via,created_at,approved_at,decided_at) values ($1,$2,'player','approved','request',now() - interval '2 days',now() - interval '2 days',now() - interval '2 days')`, [G8, d]);
  await q(`insert into notifications(user_id,kind,game_id,actor_id,created_at) values ($1,'request',$2,$3,now() - interval '2 days'), ($3,'approved',$2,$1,now() - interval '2 days'), ($1,'soon',$2,null,now() - interval '15 hours 10 minutes'), ($3,'soon',$2,null,now() - interval '15 hours 10 minutes')`, [host, G8, d]);
  for (let k = 1; k <= 14; k++) await q(`select job_recap_notices((select starts_at + make_interval(mins => duration_min) + make_interval(hours => $2) from games where id = $1))`, [G8, k]);
  const G9 = await game(host, `now() - interval '5 hours'`);
  await q(`insert into game_participants(game_id,user_id,role,status,via,created_at,approved_at,decided_at) values ($1,$2,'player','approved','invite',now() - interval '2 days',now() - interval '2 days',now() - interval '2 days')`, [G9, e]);
  await q(`insert into notifications(user_id,kind,game_id,created_at) values ($1,'soon',$2,now() - interval '5 hours 10 minutes'), ($3,'soon',$2,now() - interval '5 hours 10 minutes')`, [host, G9, e]);
  await as(host, `select api_attendance($1,$2,'no_show')`, [G9, e]);
  // 邀约：发出 → 换时间 → 接受 / 婉拒 / 过期
  const inv = async to => as(host, `select api_invite(jsonb_build_object('to_user', $1::text, 'starts_at', ${tomorrow(4)}, 'ends_at', ${tomorrow(4)} + interval '1 hour', 'venue_id', $2::text))`, [to, V]);
  const i1 = await inv(a); await as(a, `select api_invite_counter($1, jsonb_build_object('starts_at', ${tomorrow(5)}, 'ends_at', ${tomorrow(5)} + interval '1 hour'))`, [i1]); await as(host, `select api_invite_accept($1)`, [i1]);
  const i2 = await inv(b); await as(b, `select api_invite_decline($1)`, [i2]);
  const i3 = await inv(d); await q(`update invites set expires_at = now() - interval '2 hours' where id = $1`, [i3]); await q(`select job_expire_invites(now())`);
  // 球友
  const br = await as(a, `select api_buddy_request($1) v`, [b]); await as(b, `select api_buddy_respond($1,'accept')`, [br.id]);
  // 消息：私信 + 球局群聊
  const dm = (await one(`insert into threads(kind,user_a,user_b) values ('dm', least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid)) returning id`, [a, b])).id;
  await as(a, `select api_message_send($1,'hi')`, [dm]); await as(a, `select api_message_send($1,'again')`, [dm]);   // 5 分钟内合并成一条提醒
  const gt = (await one(`select id from threads where kind = 'game' and game_id = $1`, [G3]))?.id; T('直接加入后有群聊', !!gt);
  await as(a, `select api_message_send($1,'到时见')`, [gt]);
  // 账号状态：到期自动恢复
  const s = await mk(); await q(`update users set status = 'suspended', status_since = now() - interval '1 day', status_until = now() where id = $1`, [s]).catch(async () => q(`update users set status = 'suspended', status_since = now(), status_until = now() + interval '1 day' where id = $1`, [s]));
  await q(`select job_restore_suspended(now() + interval '2 days')`);
  // 场边：点网球、回复
  const post = (await one(`insert into sb_posts(user_id, city, body) values ($1,'melb','帖') returning id`, [host])).id;
  await q(`insert into sb_balls(post_id,user_id) values ($1,$2)`, [post, a]); await q(`select sb_notify_ball($1,$2,true)`, [post, a]);
  const rid = (await one(`insert into sb_replies(post_id,user_id,to_user,body) values ($1,$2,$3,'回') returning id`, [post, a, b])).id; await q(`select sb_notify_reply($1)`, [rid]);
  // 下面四类的入口要过场边 / 约看 / 后台的门：按它们写的数据造
  await q(`insert into watch_post(post_id, event_id, session_key, capacity, meet_at, meet_place) values ($1,'ao2027','2027-01-20:d',4,'10:00','门口')`, [post]);
  await q(`insert into watch_member(post_id,user_id) values ($1,$2)`, [post, d]); await q(`insert into notifications(user_id,kind,actor_id,sb_post_id) values ($1,'watch_join',$2,$3)`, [host, d, post]);
  await q(`insert into server_events(event,user_id,game_id,props) values ('follow_notify',$1,$2,'{"suppressed":false}'), ('follow_notify',$3,$2,'{"suppressed":true}')`, [d, G2, e]);
  await q(`insert into notifications(user_id,kind,game_id,actor_id) values ($1,'follow_game',$2,$3)`, [d, G2, host]);
  for (const [st, k, u] of [['verified', 'map_ok', a], ['rejected', 'map_no', b]]) {
    await q(`insert into map_places(layer,kind,location,city,status,submitted_by,reviewed_at,reject_reason) select l.key, 'wall', 'POINT(145 -37.9)', 'melb', $1, $2, now(), $3 from map_layers l order by l.key limit 1`, [st, u, st === 'rejected' ? 'dup' : null]);
    await q(`insert into notifications(user_id,kind) values ($1,$2)`, [u, k]) }

  // 约看组聊天：加入时的打招呼只发「有人加入」，不单独算一条应发消息；之后的消息照算
  const [wt] = await q(`insert into threads(kind) values ('watch') returning id`); await q(`update watch_post set thread_id = $1 where post_id = $2`, [wt.id, post]);
  await q(`update watch_member set joined_at = now() - interval '2 hours' where post_id = $1 and user_id = $2`, [post, d]);
  await q(`insert into messages(thread_id,sender_id,body,created_at) select $1, $2, '大家好', joined_at from watch_member where post_id = $3 and user_id = $2`, [wt.id, d, post]);
  await q(`insert into watch_member(post_id,user_id,is_host,joined_at) values ($1,$2,true,now() - interval '1 day')`, [post, host]);
  await as(d, `select api_message_send($1,'门口见')`, [wt.id]);
  // 同一个人第二场打完的球：用来验「回顾按场核对」
  const G10 = await game(host, `now() - interval '20 hours'`, { type: 'singles', cap: 2 });
  await q(`insert into game_participants(game_id,user_id,role,status,via,created_at,approved_at,decided_at) values ($1,$2,'player','approved','invite',now() - interval '2 days',now() - interval '2 days',now() - interval '2 days')`, [G10, d]);
  await q(`insert into notifications(user_id,kind,game_id,created_at) values ($1,'soon',$2,now() - interval '20 hours 10 minutes'), ($3,'soon',$2,now() - interval '20 hours 10 minutes')`, [host, G10, d]);
  await q(`insert into notifications(user_id,kind,game_id) select x, 'recap', $1 from unnest($2::uuid[]) x`, [G10, [host, d]]);

  const miss = async () => q(`select * from reach_missing(now() - interval '30 days', now() + interval '1 day')`);
  let m = await miss();
  T('34 种通知各有一行（其中 2 种写明不能反推）', m.length === 34 && m.filter(r => r.expected === null).length === 2, m.map(r => r.rule));
  const live = m.filter(r => r.expected !== null);
  const none = live.filter(r => +r.expected === 0).map(r => r.rule);
  T('每条能反推的规则都真的造出了事件（防空跑）', !none.length, none);
  T('① 提醒都在：漏发全是 0（不误报）', live.every(r => +r.missing === 0), live.filter(r => +r.missing > 0));
  await q(`delete from notifications where kind = 'recap' and game_id = $1 and user_id = $2`, [G8, d]);
  T('只漏了一场的回顾也看得出来', (await miss()).find(r => r.rule.startsWith('赛后回顾')).missing === '1');
  await q(`delete from notifications`);
  m = (await miss()).filter(r => r.expected !== null);
  const quiet = m.filter(r => +r.missing !== +r.expected).map(r => [r.rule, r.expected, r.missing]);
  T('② 提醒删光：每条规则的漏发 = 应发（不漏报）', !quiet.length, quiet);
  T('自检跟着变红', (await one(`select level from reach_health(now()) where code = 'missing'`)).level === 'crit');

  // ---- 按「做了事」算达成的三类 ----
  const nid = async (u, k, extra) => (await one(`insert into notifications(user_id,kind,game_id,sb_post_id) values ($1,$2,$3,$4) returning id`, [u, k, extra.game ?? null, extra.post ?? null])).id;
  const acted = async k => +(await one(`select acted from reach_notif_report(now() - interval '1 day', now() + interval '1 day') where kind = $1`, [k])).acted;
  const P = await nid(d, 'postponed', { game: G4 }); await q(`update notifications set read_at = now() where id = $1`, [P]);
  await q(`update game_participants set change_ack = 'pending' where game_id = $1 and user_id = $2`, [G4, d]);
  T('顺延：只看过、没点照常来 = 没达成', await acted('postponed') === 0);
  await as(d, `select api_change_ack($1,'ok')`, [G4]); T('顺延：点了照常来 = 达成', await acted('postponed') === 1);
  await q(`update games set starts_at = now() + interval '2 days' where id = $1`, [G3]);
  const C = await nid(a, 'changed', { game: G2 }); await q(`update notifications set read_at = now() where id = $1`, [C]);
  T('没改时间的改动：看过就算', await acted('changed') === 1);
  {
    const W = await nid(host, 'watch_join', { post }); await q(`update notifications set read_at = now() where id = $1`, [W]);
    T('加入约看：只看过提醒、没进组聊天 = 没达成', await acted('watch_join') === 0);
    await q(`insert into thread_reads(thread_id,user_id,last_read_at) select thread_id, $2::uuid, now() from watch_post where post_id = $1 on conflict (thread_id,user_id) do update set last_read_at = now()`, [post, host]);
    T('加入约看：进过组聊天 = 达成', await acted('watch_join') === 1);
  }
  const lbl = (await q(`select kind, label from reach_notif_report(now() - interval '1 day', now() + interval '1 day') where kind in ('approved','request')`)).map(r => r.label);
  T('看板名称写明按什么算达成', lbl.some(x => x.endsWith('·看过')) && lbl.some(x => x.endsWith('·做事')), lbl);
} catch (e) { fail++; console.log('FAIL 异常 ' + String(e.stack || e).slice(0, 1200)) } finally { try { await pool?.end() } catch (_) { } c.stop() }
console.log(`reach_missing: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
