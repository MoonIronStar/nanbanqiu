// 球场 social 活动 · 后台接口（ADR 0034，S2b / S2c）：GET /admin/api/social/queue · POST /admin/api/social/review · GET /admin/api/social/sessions · POST /admin/api/social/verify。
//   库里的规则在 pg/venue_social；这里测接口层：登录 / 防跨站 / 权限、参数检查、通过后球场档案生效、别人处理过 409、版本冲突 409 venue_stale 和 force。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_social'), { T, call, as, q, one } = K;
try {
  const Q = '/admin/api/social/queue', R = '/admin/api/social/review';
  await K.guards('GET', Q); await K.guards('POST', R, { id: '00000000-0000-4000-8000-000000000000', action: 'apply' });
  const V = (await one(`insert into venues(name, short_name, suburb, location, status, city) values ('Queue Test TC','Queue TC','Kew', st_setsrid(st_makepoint(145.03, -37.80), 4326)::geography, 'active', 'melb') returning id`)).id;
  const sug = async (target, tid, changes, base) => (await one(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
      values ($1, '{"v":2}', 'import', $2, $3, 'update', $4::jsonb, '{"kind":"clubspark","url":"https://example.org/x"}', $5) returning id`, [V, target, tid, JSON.stringify(changes), base])).id;
  const G1 = await sug('venue', V, { website_url: { old: null, new: 'https://example.org/club' }, social_state: { old: null, new: 'none_listed' } }, null);

  let r = await call('GET', Q, { cookie: as.operator });
  T('运营能看队列，导入的那条在', r.s === 200 && r.j.items.some(x => x.id === G1 && x.origin === 'import'), r);
  T('只读管理员没有 venue.review → 403', (await call('GET', Q, { cookie: as.viewer })).s === 403);
  T('status 不在词表 → 422', (await call('GET', Q + '?status=maybe', { cookie: as.operator })).s === 422);
  T('venue 不是 uuid → 422', (await call('GET', Q + '?venue=abc', { cookie: as.operator })).s === 422);
  T('limit 超范围 → 422', (await call('GET', Q + '?limit=500', { cookie: as.operator })).s === 422);
  T('只看一个球场 → 200', (await call('GET', Q + '?venue=' + V + '&limit=10', { cookie: as.operator })).s === 200);

  T('action 不对 → 422', (await call('POST', R, { body: { id: G1, action: 'approve' }, cookie: as.operator })).s === 422);
  T('changes 不是对象 → 422', (await call('POST', R, { body: { id: G1, action: 'apply', changes: [] }, cookie: as.operator })).s === 422);
  T('只读管理员不能审 → 403', (await call('POST', R, { body: { id: G1, action: 'apply' }, cookie: as.viewer })).s === 403);
  r = await call('POST', R, { body: { id: G1, action: 'apply' }, cookie: as.operator });
  T('通过 → 200 applied', r.s === 200 && r.j.status === 'applied', r);
  const v = await one(`select website_url, social_state from venues where id = $1`, [V]);
  T('通过后球场档案生效', v.website_url === 'https://example.org/club' && v.social_state === 'none_listed', v);
  T('再处理一次 → 409 state_changed', (r = await call('POST', R, { body: { id: G1, action: 'reject', reason: 'wrong' }, cookie: as.operator })).s === 409 && r.j.error === 'state_changed', r);
  T('操作留痕', +(await one(`select count(*)::int n from admin_audit_log where detail->>'suggestion' = $1`, [G1])).n >= 1);

  const S = (await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Tuesday Social', 'social', 'drop_in', 'yes') returning id`, [V])).id;
  const G2 = await sug('session', S, { fee_visitor: { old: null, new: 8 } }, 1);
  await q(`update venue_sessions set rev = 2, fee_note = '后台刚改过' where id = $1`, [S]);
  r = await call('POST', R, { body: { id: G2, action: 'apply' }, cookie: as.operator });
  T('活动提交后被改过 → 409 venue_stale', r.s === 409 && r.j.error === 'venue_stale', r);
  r = await call('POST', R, { body: { id: G2, action: 'apply', force: true }, cookie: as.operator });
  T('确认后带 force → 200', r.s === 200 && r.j.status === 'applied' && +(await one(`select fee_visitor from venue_sessions where id = $1`, [S])).fee_visitor === 8, r);
  const G3 = await sug('venue', V, { parking_note: { old: null, new: '后面' } }, null);
  T('驳回带原因 → 200', (r = await call('POST', R, { body: { id: G3, action: 'reject', reason: 'unclear' }, cookie: as.operator })).s === 200 && r.j.status === 'rejected', r);
  T('驳回原因不在词表 → 422', (await call('POST', R, { body: { id: await sug('venue', V, { parking_note: { old: null, new: 'x' } }, null), action: 'reject', reason: 'meh' }, cookie: as.operator })).s === 422);

  // ---- 活动待核对：按状态列、上线 / 季节停 / 结束 ----
  const SS = '/admin/api/social/sessions', SV = '/admin/api/social/verify';
  await K.guards('GET', SS); await K.guards('POST', SV, { no: 1, status: 'active' });
  const D = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Friday Night Social', 'social', 'drop_in', 'yes') returning id, no::int as no`, [V]);
  const U = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Mystery Social', 'social', 'unknown', 'unknown') returning id, no::int as no`, [V]);
  await q(`with x as (insert into venue_sources(venue_id, url, kind) values ($1, 'https://club.example.org/social', 'club_site') returning id)
    update venue_sessions set source_id = x.id from x where venue_sessions.id in ($2, $3)`, [V, D.id, U.id]);
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time, end_time) values ($1, 'weekly', '{5}', '19:00', '21:00'), ($2, 'weekly', '{3}', '18:00', null)`, [D.id, U.id]);
  r = await call('GET', SS, { cookie: as.operator });
  T('列草稿：总数、带时间规则', r.s === 200 && r.j.total >= 2 && r.j.items.some(x => x.no === D.no && x.times.length === 1 && x.venue.name === 'Queue Test TC'), r);
  T('状态不在词表 → 422', (await call('GET', SS + '?status=live', { cookie: as.operator })).s === 422);
  T('limit 超范围 → 422', (await call('GET', SS + '?limit=0', { cookie: as.operator })).s === 422);
  T('只读管理员看不了 → 403', (await call('GET', SS, { cookie: as.viewer })).s === 403);
  T('编号不是正整数 → 422', (await call('POST', SV, { body: { no: '1', status: 'active' }, cookie: as.operator })).s === 422);
  T('next 格式不对 → 422', (await call('POST', SV, { body: { no: D.no, status: 'active', next: 'soon' }, cookie: as.operator })).s === 422);
  T('不知道怎么参加的不能上线 → 422', (r = await call('POST', SV, { body: { no: U.no, status: 'active' }, cookie: as.operator })).s === 422 && r.j.error === 'invalid', r);
  // TA 页面当来源（20270217）：默认 422，带 seen 才放行
  const TA = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Platform Social', 'social', 'drop_in', 'yes') returning id, no::int as no`, [V]);
  await q(`with x as (insert into venue_sources(venue_id, url, kind) values ($1, 'https://play.tennis.com.au/demo/social', 'clubspark') returning id) update venue_sessions set source_id = x.id from x where venue_sessions.id = $2`, [V, TA.id]);
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{2}', '18:00')`, [TA.id]);
  T('TA 页面来源：不带 seen → 422', (await call('POST', SV, { body: { no: TA.no, status: 'active' }, cookie: as.operator })).s === 422);
  T('TA 页面来源：带 seen → 放行', (r = await call('POST', SV, { body: { no: TA.no, status: 'active', seen: true }, cookie: as.operator })).s === 200, r);
  await q(`update venue_sessions set status = 'draft' where id = $1`, [TA.id]);
  T('TA 页面来源：带 read（程序读原页）→ 放行', (r = await call('POST', SV, { body: { no: TA.no, status: 'active', read: true }, cookie: as.operator })).s === 200, r);
  await q(`delete from venue_sessions where id = $1`, [TA.id]);
  // 程序读到一致 + 整批通过（20270225）
  const RM = '/admin/api/social/read_matches', VB = '/admin/api/social/verify_batch';
  const RD = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors, status) values ($1, 'Read Batch', 'social', 'drop_in', 'yes', 'draft') returning id, no::int, rev`, [V]);
  await q(`with x as (insert into venue_sources(venue_id, url, kind) values ($1, 'https://play.tennis.com.au/demo/batch', 'clubspark') returning id) update venue_sessions set source_id = x.id from x where venue_sessions.id = $2`, [V, RD.id]);
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{4}', '19:00')`, [RD.id]);
  await q(`insert into venue_session_reads(session_id, source_id, rev, rule, level, line) select id, source_id, rev, social_read_rule(), 'match', 'Thursday 7pm social' from venue_sessions where id = $1`, [RD.id]);
  await K.guards('GET', RM); await K.guards('POST', VB, { nos: [1] });
  r = await call('GET', RM, { cookie: as.operator });
  T('程序读到一致：列出读到且吻合的草稿', r.s === 200 && r.j.some(x => x.no === RD.no && x.line === 'Thursday 7pm social' && x.when === '每周四 19:00'), r);
  T('整批通过：参数不对 → 422', (await call('POST', VB, { body: { nos: [] }, cookie: as.operator })).s === 422 && (await call('POST', VB, { body: { nos: ['1'] }, cookie: as.operator })).s === 422);
  T('只读管理员不能整批通过 → 403', (await call('POST', VB, { body: { nos: [RD.no] }, cookie: as.viewer })).s === 403);
  r = await call('POST', VB, { body: { nos: [RD.no, 999999] }, cookie: as.operator });
  T('整批通过 → 200，证据成立的上线、不存在的跳过', r.s === 200 && r.j.applied.includes(RD.no) && !r.j.applied.includes(999999), r);
  T('上线了', (await one(`select status from venue_sessions where id = $1`, [RD.id])).status === 'active');
  await q(`delete from venue_sessions where id = $1`, [RD.id]);
  const SR = '/admin/api/social/source';
  await K.guards('POST', SR, { no: 1, kind: 'phone' });
  T('补来源：第三方网址 → 422', (await call('POST', SR, { body: { no: D.no, kind: 'club_site', url: 'https://www.playsport.com/x' }, cookie: as.operator })).s === 422);
  T('补来源：参数不对 → 422', (await call('POST', SR, { body: { no: D.no, kind: 3 }, cookie: as.operator })).s === 422);
  r = await call('POST', SR, { body: { no: D.no, kind: 'club_site', url: 'https://club.example.org/social' }, cookie: as.operator });
  T('补来源 → 200', r.s === 200 && r.j.no === D.no && r.j.rev >= 2, r);
  r = await call('POST', SV, { body: { no: D.no, status: 'active' }, cookie: as.operator });
  T('上线 → 200，核对日今天、下次核对错开在 75–105 天', r.s === 200 && r.j.status === 'active' && +(await one(`select (next_check_at - verified_at)::int d from venue_sessions where id = $1`, [D.id])).d === 75 + D.no % 31, r);
  T('上线后球场结论跟着变成有、外人能去（官网没写 → has_open）', (await one(`select social_state from venues where id = $1`, [V])).social_state === 'has_open');
  T('上线后不在草稿列表里', !(await call('GET', SS, { cookie: as.operator })).j.items.some(x => x.no === D.no));
  T('结束 → 200', (await call('POST', SV, { body: { no: U.no, status: 'ended' }, cookie: as.operator })).s === 200);
  T('只读管理员不能核对 → 403', (await call('POST', SV, { body: { no: D.no, status: 'paused' }, cookie: as.viewer })).s === 403);
  T('编号不存在 → 404', (await call('POST', SV, { body: { no: 999999, status: 'active' }, cookie: as.operator })).s === 404);

  // ---- 保鲜与维护（ADR 0036）：停一次、改球场档案、该复核了、质量指标 ----
  const SD = '/admin/api/social/date', SP = '/admin/api/social/venue', SH = '/admin/api/social/health';
  await K.guards('POST', SD, { no: D.no, date: '2030-01-01', change: 'cancel' }); await K.guards('POST', SP, { venue_id: V, changes: { contact_phone: '03 9000 1111' } }); await K.guards('GET', SH);
  const today = (await one(`select mel_today()::text d`)).d;
  T('停一次 → 200', (r = await call('POST', SD, { body: { no: D.no, date: today, change: 'cancel', note: '下雨' }, cookie: as.operator })).s === 200 && +(await one(`select count(*)::int n from venue_session_dates where session_id = $1`, [D.id])).n === 1, r);
  T('撤掉 → 200', (await call('POST', SD, { body: { no: D.no, date: today, change: 'remove' }, cookie: as.operator })).s === 200);
  T('日期格式 / 类型 / 备注类型不对 → 422', (await call('POST', SD, { body: { no: D.no, date: 'x', change: 'cancel' }, cookie: as.operator })).s === 422
    && (await call('POST', SD, { body: { no: D.no, date: today, change: 'drop' }, cookie: as.operator })).s === 422 && (await call('POST', SD, { body: { no: D.no, date: today, change: 'cancel', note: 5 }, cookie: as.operator })).s === 422);
  T('只读管理员不能停 → 403', (await call('POST', SD, { body: { no: D.no, date: today, change: 'cancel' }, cookie: as.viewer })).s === 403);
  r = await call('POST', SP, { body: { venue_id: V, changes: { contact_phone: '03 9000 1111' } }, cookie: as.operator });
  T('改球场电话 → 200、生效', r.s === 200 && r.j.status === 'applied' && (await one(`select contact_phone from venues where id = $1`, [V])).contact_phone === '03 9000 1111', r);
  T('手机号 → 422', (await call('POST', SP, { body: { venue_id: V, changes: { contact_phone: '0412 345 678' } }, cookie: as.operator })).s === 422);
  T('球场编号不对 → 422', (await call('POST', SP, { body: { venue_id: 'x', changes: {} }, cookie: as.operator })).s === 422);
  T('该复核了 → 200', (r = await call('GET', SS + '?status=due', { cookie: as.operator })).s === 200 && Array.isArray(r.j.items), r);
  T('质量指标 → 200', (r = await call('GET', SH, { cookie: as.operator })).s === 200 && r.j.sessions && typeof r.j.pending === 'number', r);
  // ---- 直接改场次（#1988 §12.5 第 1 项）：草稿和上线都能改，走同一审核记录、能撤回 ----
  const SE = '/admin/api/social/session';
  await K.guards('POST', SE, { no: D.no, rev: 1, changes: { fee_visitor: 9 } });
  const cur = async no => one(`select id, rev, status, fee_visitor::float fee, access, verified_at from venue_sessions where no = $1`, [no]);
  let c0 = await cur(D.no);
  const edit = (changes, extra) => call('POST', SE, { body: { no: D.no, rev: c0.rev, changes, ...extra }, cookie: as.operator });
  T('只读管理员不能改 → 403', (await call('POST', SE, { body: { no: D.no, rev: c0.rev, changes: { fee_visitor: 9 } }, cookie: as.viewer })).s === 403);
  T('参数不对 → 422', (await edit([])).s === 422 && (await edit({})).s === 422 && (await call('POST', SE, { body: { no: D.no, changes: { fee_visitor: 9 } }, cookie: as.operator })).s === 422);
  T('不许改的字段 → 422', (await edit({ status: 'active' })).s === 422 && (await edit({ source_id: null })).s === 422 && (await edit({ verified_at: today })).s === 422);
  T('值不对（超范围、词表外、时间规则）→ 422', (await edit({ fee_visitor: 9999 })).s === 422 && (await edit({ kind: 'party' })).s === 422 && (await edit({ times: [] })).s === 422);
  T('没有任何变化 → 422', (await edit({ title: 'Friday Night Social' })).s === 422);
  r = await edit({ fee_visitor: 9, access: 'booking', times: [{ repeat: 'weekly', dow: [5], start: '19:30', end: '21:30' }] });
  let c1 = await cur(D.no);
  T('改费用、参加方式、时间 → 200 且生效', r.s === 200 && r.j.status === 'applied' && c1.fee === 9 && c1.access === 'booking' && c1.rev === c0.rev + 1
    && (await one(`select to_char(start_time, 'HH24:MI') t from venue_session_times where session_id = $1`, [c1.id])).t === '19:30', r);
  const g = await one(`select * from venue_suggestions where id = $1`, [r.j.id]);
  T('记成一条后台来源的修改：原值、新值、版本号、谁审的', g.origin === 'admin' && g.target === 'session' && g.target_id === c1.id && g.status === 'applied' && g.changes.fee_visitor.new === 9 && g.changes.access.old === 'drop_in' && g.base_rev === c0.rev && !!g.reviewed_by, g);
  T('没勾「已核对」：核对日不动', String(c1.verified_at) === String(c0.verified_at), c1);
  T('带旧版本号 → 409 venue_stale', (r = await edit({ fee_visitor: 11 })).s === 409 && r.j.error === 'venue_stale', r);
  r = await call('POST', R, { body: { id: g.id, action: 'revert' }, cookie: as.operator });
  T('能撤回：费用、参加方式、时间都回原样', r.s === 200 && (c1 = await cur(D.no)).access === 'drop_in' && c1.fee === c0.fee
    && (await one(`select to_char(start_time, 'HH24:MI') t from venue_session_times where session_id = $1`, [c1.id])).t === '19:00', r);
  c0 = await cur(D.no);
  await q(`update venue_sessions set verified_at = mel_today() - 100 where id = $1`, [c0.id]);
  r = await edit({ fee_note: '含球' }, { verified: true });
  T('勾了「已核对」：核对日记今天', r.s === 200 && (await one(`select verified_at = mel_today() x from venue_sessions where id = $1`, [c0.id])).x, r);
  c0 = await cur(D.no);
  await call('POST', SV, { body: { no: D.no, status: 'active' }, cookie: as.operator }); c0 = await cur(D.no);
  T('上线场次改成缺开始时间 → 发布闸门拦住 422', (r = await edit({ times: [{ repeat: 'weekly', dow: [5] }] })).s === 422 && (await cur(D.no)).rev === c0.rev, r);
  T('拦下来的不留半条记录', +(await one(`select count(*)::int n from venue_suggestions where origin = 'admin' and target = 'session' and status = 'pending'`)).n === 0);
  T('结束了的场次不能改 → 404', (await call('POST', SE, { body: { no: U.no, rev: (await cur(U.no)).rev, changes: { fee_note: 'x' } }, cookie: as.operator })).s === 404);
  T('编号不存在 → 404', (await call('POST', SE, { body: { no: 999999, rev: 1, changes: { fee_note: 'x' } }, cookie: as.operator })).s === 404);
} catch (e) { await K.done(e) }
await K.done();
