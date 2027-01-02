// 南伴球 · 通知发送规则（第四批 4h）。纯函数，不碰数据库和网络，前台原型 nrDeliver / emQueue / emFlush 的同一套规则。
// 规则来源：进度记录 §3.6、schema.sql「路由规则 ①–⑧」与「邮件发送规则 ①–⑦」。
//   ① 收件箱只有一份；② 有设备正在用 → 只在这台设备的页面里提醒；③ 都没在用 → 有手机推送推手机，没有才推电脑；
//   ④ 出发类在电脑上看到时也推手机；⑤ 夜间（按收件人常用城市，默认 22:00–08:00）不紧急的顺延到当地 8 点，8 点同时到期的合成一条；
//   ⑥ 推送前再检查是否已过时；⑦ 同一局的申请 10 分钟内只推一次；⑧ 只推到电脑或推不到的，5 分钟后仍未读补发邮件。

export const LATE_JOIN_MS = 30 * 60e3;   // 开打后仍可申请 / 加入的时长（和数据库 nbq_join_checks 一致）
export const LATE_KINDS = new Set(['request', 'joined', 'approved', 'rejected', 'expired', 'full', 'player_left', 'removed']);
export const URGENT = new Set(['soon', 'game_cancelled', 'changed', 'postponed', 'unfilled', 'unfilled_end']);   // 推送的 Urgency: high（Web Push 头）+ 夜里照常发
// 11-02 你定的：像短信一样，申请 / 同意 / 婉拒 / 邀约这类人对人的提醒夜里也立刻推（但不算 Urgency high）；只有 LOW（赛后回顾、徽章、等级…）夜里才顺延到 8 点
export const ANYTIME = new Set(['request', 'approved', 'rejected', 'full', 'player_left', 'removed', 'joined', 'expired', 'invite', 'invite_counter', 'invite_accepted', 'invite_declined', 'chat', 'buddy_request', 'buddy_accepted', 'watch_join', 'avail_game']);   // chat = 新消息：像短信一样夜里也立刻推（11-04 你定的：消息要及时推送）
export const LOW = new Set(['recap', 'follow_game', 'badge', 'levelup', 'reopen', 'invite_expired', 'noshow', 'noshow_result', 'account_status', 'sb_ball', 'sb_reply', 'sb_reply_to', 'map_ok', 'map_no', 'social_fixed', 'avail_hit', 'avail_intro', 'watch_player']);   // watch_player = 关注的球员明天有比赛（澳网梳理 E4）；场边互动（第七批 S2b+）、地图审核结果（ADR 0033）：夜里顺延到 8 点
export const GO = new Set(['soon', 'game_cancelled', 'changed', 'postponed']);
// 邮件只发三类
export const EMAIL_KIND = { request: 'request', avail_game: 'result', approved: 'result', rejected: 'result', removed: 'result', full: 'result', expired: 'result', changed: 'change', game_cancelled: 'change', postponed: 'change' };
export const EMAIL_RANK = { change: 0, result: 1, request: 2 };
// 推送服务那边攒着的最长时间（秒）：手机关机 / 没信号时，推送服务会等设备上线再投；过了这个时间就别再送了（「30 分钟后开打」第二天才响就是笑话）
export const TTL_DEFAULT = 6 * 3600, TTL_BY_KIND = { soon: 25 * 60, unfilled: 3600 };
export const ttlFor = kind => TTL_BY_KIND[kind] || TTL_DEFAULT;
// 发送程序停摆 / 积压后恢复：到期时间已过这么久的提醒不再推（收件箱照常保留）。账号状态、爽约反馈这类「有后果」的不受限
// 表态：这些通知种类除通用规则（注销/封禁 user_gone、超 24 小时 too_old、球局取消 / 已开打）外没有按状态作废的规则（事实陈述，过了就过了）。新增种类必须进 staleReason、这里或 STALE_BY_CTX（tests/static/notif_kind_cover 会拦）
// 应用自己想叫你回来的几种（不是别人对你做了什么、也不是球局有变）：可设每人每天推送上限（发送端默认不限）
export const PROACTIVE = new Set(['recap', 'follow_game', 'badge', 'levelup', 'reopen', 'watch_player']);
export const NO_STATE_STALE = new Set(['avail_game', 'invite_accepted', 'invite_declined', 'invite_expired', 'postponed', 'buddy_request', 'buddy_accepted', 'map_ok', 'map_no', 'social_fixed', 'noshow_result']);
// 地图审核结果（ADR 0033）：sb_post_id 只是「点开去哪」，不按那条感受的状态作废（驳回时感受本来就藏着），发送端不查场边上下文
export const MAP_KINDS = new Set(['map_ok', 'map_no']);
// 按 ctx 里的状态作废、但 staleReason 不按种类名判：场边三种由数据库 sb_notif_stale（发布 / 回复被删或隐藏）经 ctx.sb.stale 作废
export const STALE_BY_CTX = new Set(['sb_ball', 'sb_reply', 'sb_reply_to']);
// 留个时间（#1676）：引荐提醒在发出前按库里现状作废（结束 / 过期 / 本人已答）；「有现成的局」满员或已加入就不发；avail_game 只受通用规则约束
export const MAX_AGE_MS = 24 * 36e5, NO_AGE_CAP = new Set(['account_status', 'noshow', 'noshow_result']);
// 推送服务临时故障（5xx / 429 / 网络）：10 分钟内每分钟重试一次，之后放弃（改走邮件 / 只进消息列表）
export const RETRY_WINDOW_MS = 10 * 60e3, RETRY_GAP_MS = 60e3;
export const transientStatus = s => s === 0 || s === 408 || s === 429 || (s >= 500 && s < 600);
export const ACTIVE_MS = 60e3, MERGE_REQ_MS = 10 * 60e3, EMAIL_DELAY_MS = 5 * 60e3, EMAIL_MERGE_MS = 60 * 60e3, EMAIL_DAILY_CAP = 5;

// 时间按城市（地区扩展 R2）：夜间不打扰按「收提醒的人」常用城市的时区和时段；提醒里的开打时间按球局城市当地时间。
//   不给城市 = 墨尔本（与原来完全相同）
export const DEFAULT_TZ = 'Australia/Melbourne', DEFAULT_QUIET = { start: '22:00', end: '08:00' };
const fmt = (t, tz, opt) => new Intl.DateTimeFormat('en-AU', { timeZone: tz || DEFAULT_TZ, hourCycle: 'h23', ...opt }).formatToParts(new Date(t)).reduce((o, p) => (o[p.type] = p.value, o), {});
export function localParts(t, tz) { const p = fmt(t, tz, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute } }
export const localDay = (t, tz) => { const p = localParts(t, tz); return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` };
export const melParts = t => localParts(t, DEFAULT_TZ), melDay = t => localDay(t, DEFAULT_TZ);
const hm = x => { const [h, m] = String(x).split(':'); return +h * 60 + +m };
// 夜间（默认 22:00–08:00）→ 顺延到当地结束时刻（夏令时那夜按墙上时间对齐）。q = { tz, start, end }，start / end 是 'HH:MM'（可带秒）
export function inQuiet(t, q = {}) {
  const { h, mi } = localParts(t, q.tz), m = h * 60 + mi, s = hm(q.start || DEFAULT_QUIET.start), e = hm(q.end || DEFAULT_QUIET.end);
  return s > e ? (m >= s || m < e) : (m >= s && m < e);
}
export function quietUntil(t, q = {}) {
  if (!inQuiet(t, q)) return t;
  const { h, mi } = localParts(t, q.tz), e = hm(q.end || DEFAULT_QUIET.end);
  const u = t + (((e - h * 60 - mi) % 1440 + 1440) % 1440) * 60e3, p = localParts(u, q.tz);
  return u + (e - p.h * 60 - p.mi) * 60e3 - (u % 60e3);
}
// 0 = 紧急（照常发）· 1 = 普通 · 2 = 不紧急；12 小时内开打的球局相关提醒算紧急
export function priority(n, game, now) {
  if (URGENT.has(n.kind) || ANYTIME.has(n.kind)) return 0; if (LOW.has(n.kind)) return 2;
  if (game) { const d = +new Date(game.starts_at) - now; if (d > 0 && d < 12 * 36e5) return 0 } return 1;
}
// ⑥ 推送前再检查：返回过时原因，或 null
export function staleReason(n, ctx, now) {
  if (n.read_at) return 'read';
  // 本人注销 / 被封禁：不再收球局和聊天提醒（业务规则 §3.11）；被封禁的人仍收「账号状态有变化」
  const us = ctx.user && ctx.user.status;
  if (us === 'deleted' || (us === 'banned' && n.kind !== 'account_status')) return 'user_gone';
  // 发送程序停摆 / 积压后恢复：很久以前该发的不补推（取消的、改期的、赛后的…都已经过时）
  if (!NO_AGE_CAP.has(n.kind) && now - +new Date(n.send_after || n.created_at || now) > (ctx.maxAgeMs ?? MAX_AGE_MS)) return 'too_old';
  if (ctx.blocked) return 'blocked';
  if (ctx.chat?.left || (n.kind === 'watch_join' && ctx.joinerLeft)) return 'left_group';   // 看球约看组：已退组 / 被移出
  if (ctx.sb && ctx.sb.stale) return ctx.sb.stale;   // 场边：发布 / 回复被删或被隐藏（数据库 sb_notif_stale）
  if (ctx.avail && ctx.avail.muted) return 'avail_off';   // 熄灭了 / 本人关了推荐提醒：排着队的也不推
  if (n.kind === 'avail_intro' && ctx.avail && ctx.avail.stale) return 'intro_ended';
  if (n.kind === 'avail_hit' && ctx.avail && ctx.avail.barred) return 'avail_barred';
  if (n.kind === 'watch_player' && !(ctx.wp && ctx.wp.players && ctx.wp.players.length)) return (ctx.wp && ctx.wp.stale) || 'removed';   // 看球（E4）：取消关注 / 比赛撤了或改天 / 场次已结束 / off_ao（数据库 watch_player_notif）
  const g = ctx.game;
  if (g) {
    if (g.status === 'cancelled' && n.kind !== 'game_cancelled') return 'cancelled';
    // 开打后 30 分钟内仍可申请（11-04）：申请 / 加入 / 处理结果这几类照常推，别因为「已开打」被吞掉
    const lateOk = LATE_KINDS.has(n.kind) && now < +new Date(g.starts_at) + LATE_JOIN_MS;
    if (+new Date(g.starts_at) <= now && !lateOk && !['unfilled_end', 'recap', 'noshow', 'noshow_result', 'game_cancelled', 'badge', 'levelup'].includes(n.kind)) return 'started';
    if (n.kind === 'request' && ctx.applicantStatus !== 'pending') return 'handled';
    // 推送前才发现已经凑齐 / 不再招人了：别再喊「还缺人」
    if (n.kind === 'unfilled' && (g.status !== 'open' || ctx.spotsLeft <= 0)) return 'full_or_joined';
    // 赛后提醒只给还在名单里的人（打完后才退出名单的、被移出的不提醒）
    if (n.kind === 'recap' && ctx.myStatus !== 'approved') return 'not_in_game';
    if (n.kind === 'avail_hit' && (g.status !== 'open' || ctx.spotsLeft <= 0 || ['pending', 'approved'].includes(ctx.myStatus))) return 'full_or_joined';
    if (n.kind === 'soon' && ctx.myStatus !== 'approved') return 'not_in_game';
    if (n.kind === 'reopen' && (ctx.spotsLeft <= 0 || ['pending', 'approved'].includes(ctx.myStatus))) return 'full_or_joined';
    if (n.kind === 'follow_game' && (g.status !== 'open' || (ctx.myStatus && !['withdrawn', 'left'].includes(ctx.myStatus)))) return 'full_or_joined';
  }
  if (['invite', 'invite_counter'].includes(n.kind) && ctx.invite && (!['pending', 'counter'].includes(ctx.invite.status) || +new Date(ctx.invite.expires_at) <= now)) return 'invite_ended';
  return null;
}
// ②③④ 选设备。devices: [{id, platform, push_endpoint, last_active_at}]；返回 [{channel, device_id, reason}]
export function pickChannels(n, devices, now) {
  const active = devices.filter(d => d.last_active_at && now - +new Date(d.last_active_at) <= ACTIVE_MS).sort((a, b) => +new Date(b.last_active_at) - +new Date(a.last_active_at));
  // 手机订阅可能不止一条（Safari 里开过一次、加到主屏幕后又开一次）：全部都推，最近用过的排前面，最多 3 条
  const mob = devices.filter(d => d.platform === 'mobile' && d.push_endpoint).sort((x, y) => +new Date(y.last_active_at || 0) - +new Date(x.last_active_at || 0)).slice(0, 3);
  const pushM = mob[0];   // 11-03 你定的：提醒只推手机；电脑端不推送（只在页面里提醒）
  if (active.length) {
    const a = active[0], out = [{ channel: 'in_app', device_id: a.id, reason: 'active_device' }];
    for (const m of mob) out.push({ channel: 'push_mobile', device_id: m.id, reason: 'go_kind' });   // 11-02 你定的：手机订阅了推送，不管哪台设备在用，手机都收到系统横幅（像短信）；reason 沿用 go_kind
    return out;
  }
  if (pushM) return mob.map(m => ({ channel: 'push_mobile', device_id: m.id, reason: 'mobile_first' }));
  return [];
}
// ⑧ 要不要排一封补发邮件：推不到手机、用户自己打开了这一类、邮箱可用且没关；开场前 1 小时内的申请 / 结果类不进邮件
export function emailPlan(n, user, game, firstChannel, now) {
  const k = EMAIL_KIND[n.kind]; if (!k) return null;
  if (['in_app', 'push_mobile'].includes(firstChannel)) return null;
  if (!user.email || user.email_status !== 'ok' || (user.email_prefs || {})[k] !== true) return null;   // 11-03 你定的：邮件默认不发，用户在「提醒方式 → 邮件」里自己打开才发
  if (game && k !== 'change' && +new Date(game.starts_at) - now < 36e5) return null;
  const soon = game && k === 'change' && +new Date(game.starts_at) - now < 2 * 36e5;   // 开场前 2 小时内的改动 / 取消：立刻发、不合并
  return { kind: k, mergeKey: `${n.user_id}:${n.game_id || ''}:${k}`, sendAfter: soon ? now : now + EMAIL_DELAY_MS, noMerge: !!soon };
}
// 推送 / 邮件的文字
// 留个时间的时段叫法（day = 'YYYY-MM-DD'，part 0–4），和前台 NBQ_AVAIL_PARTS 一致
export const availWhen = (day, part) => `${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(String(day).slice(0, 10) + 'T00:00:00Z').getUTCDay()]}${['清早', '上午', '下午', '傍晚', '晚上'][part] || ''}`;
// 开打时间按球局城市当地时间；收件人常用城市的时区不同时标「当地」（例：墨尔本的人收到珀斯的局 → 「当地 10/24 07:30」）
const when = (g, userTz) => { if (!g) return ''; const p = localParts(+new Date(g.starts_at), g.tz); return `${g.tz && userTz && g.tz !== userTz ? '当地 ' : ''}${p.mo}/${p.d} ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}${g.venue ? ' · ' + g.venue : ''}` };
// 看球（E4）：「郑钦文 明天有比赛」「郑钦文、辛纳 等 3 位 今天有比赛」；正文：一位写日期 · 日夜场 · 球场，几位写各自的日夜场。不分性别
const aoRel = (day, now) => { const t = melDay(now || Date.now()), x = Date.parse(day + 'T00:00:00Z'), d = Math.round((x - Date.parse(t + 'T00:00:00Z')) / 864e5); return d === 0 ? '今天' : d === 1 ? '明天' : `${+day.slice(5, 7)}月${+day.slice(8, 10)}日` };
function aoPlayerText(wp, now) {
  const ps = (wp && wp.players) || [], dn = p => String(p.session || '').endsWith(':n') ? '夜场' : '日场', names = ps.map(p => p.name || p.key);
  if (!ps.length) return ['你关注的球员有比赛', ''];
  const title = `${names.slice(0, 2).join('、')}${names.length > 2 ? ` 等 ${names.length} 位` : ''} ${aoRel(ps[0].day, now)}有比赛`;
  return [title, ps.length === 1 ? `${+ps[0].day.slice(5, 7)}月${+ps[0].day.slice(8, 10)}日 ${dn(ps[0])}${ps[0].court ? ' · ' + ps[0].court : ''}` : cut(ps.map(p => `${p.name || p.key} ${dn(p)}`).join('；'), 40)];
}
// 场边：引用文字最多 24 个字
const cut = (t, k = 24) => { const a = [...String(t || '').trim()]; return a.length > k ? a.slice(0, k).join('') + '…' : a.join('') };
export function pushText(n, ctx) {
  const a = ctx.actorName || '球友', w = when(ctx.game, ctx.userTz), sb = ctx.sb || {}, k = n.sb_count || 1;
  const T = {
    request: [ctx.applicantEta && ctx.game && +new Date(ctx.game.starts_at) <= (ctx.now || Date.now()) ? `${a} 想加入，预计 ${ctx.applicantEta} 分钟到` : `${a} 申请加入你的球局`, w], joined: [`${a} 加入了你的球局`, w], approved: [`${a} 接受了你的申请 🎾`, w], rejected: ['本次未能加入', w], removed: ['你已被移出球局', w], full: ['球局已满员', w],
    expired: ['发起人未确认，申请已失效', w], player_left: [`${a} 取消了参加`, `${w} · 名额已重新开放`], game_cancelled: [n.actor_id && n.actor_id === n.user_id ? '你的球局被平台取消了' : ctx.game?.called_off_at ? `${a} 说这场没打成` : `${a} 取消了球局`, w],   // 后台取消时发起人自己也收一条（actor = 发起人本人）：不能写成「自己取消了球局」
     changed: ['球局有改动', w], postponed: ['球局顺延了 1 小时', w],
    avail_intro: ['有个小惊喜', '点击查看'], avail_game: [`已约好：${w}`, `与${a}单打 · 场地待定`], avail_hit: ['有可加入的球局', w],
    soon: ['30 分钟后开打', w], unfilled: ['球局尚缺球友', w], unfilled_end: ['这局没有凑齐', w], reopen: ['球局有新空位', w], follow_game: [`${a} 发了新球局`, w], recap: ['打得怎么样？', w],
    invite: [`${a} 约你打球`, ''], invite_counter: [`${a} 想换个时间`, ''], invite_accepted: [`${a} 接受了你的邀约`, w], invite_declined: [`${a} 婉拒了你的邀约`, ''], invite_expired: ['邀约已失效', ''],
    buddy_request: [`${a} 想加你为球友`, '待你确认'], buddy_accepted: [`你和 ${a} 成为球友了`, ''], watch_join: [`${a} 加入了你的约看`, '查看搭子组'],   // 球友（#110）：当面扫码，像邀约一样立刻推
    noshow: ['有球友反馈你没到场', '可以申诉'], noshow_result: ['爽约申诉有结果了', '点开查看'], badge: ['获得新徽章', ''], levelup: ['等级提升', ''], account_status: ['账号状态有变化', '查看详情'],
    // 新消息（11-04，用户要求）：不写发送人和内容，文字直接说清楚是什么消息、去哪看
    chat: [ctx.chat?.kind === 'watch' ? '约看搭子组有新消息' : ctx.chat?.kind === 'game' ? '球局群聊有新消息' : '你收到一条新私信', ''],   // 正文留空：iOS 会在标题下自动加一行「from 南伴球」，有正文就变三行（11-04 用户嫌啰嗦）
    // 场边（第七批 S2b+）：网球合并「Coco 和另外 4 人」；回复带内容，10 分钟内合并「Coco 等 3 人」
    sb_ball: [k > 1 ? `${a} 和另外 ${k - 1} 人给你点了赞` : `${a} 给你点了赞`, sb.post_body ? `「${cut(sb.post_body)}」` : sb.photos ? '你的照片' : ''],
    sb_reply: [k > 1 ? `${a} 等 ${k} 人回复了你` : `${a} 回复了你`, cut(sb.reply_body, 40)],
    sb_reply_to: [`${a} 回复了你`, cut(sb.reply_body, 40)],
    map_ok: ['你标的地点通过审核了', '已显示在地图上'], map_no: ['你标的地点未通过审核', '点开看原因'],   // 地图审核结果（ADR 0033）
    social_fixed: ['你提的更新已经改好了', '下一位球友就不会白跑了'],   // 俱乐部活动更正被采纳（迁移 20270216）
    watch_player: aoPlayerText(ctx.wp, ctx.aoNow),
  };
  const [title, body] = T[n.kind] || ['南伴球', ''];
  return { title, body, data: { notif_id: String(n.id), kind: n.kind, game_id: n.game_id, invite_id: n.invite_id, ...(n.thread_id ? { thread_id: n.thread_id } : {}) } };
}
export function emailSubject(kind, items, ctx) {
  const w = when(ctx.game, ctx.userTz), n = items.length;
  if (kind === 'request') return n > 1 ? `又有 ${n} 位球友申请加入你 ${w} 的球局` : `${ctx.actorName || '有球友'} 申请加入你 ${w} 的球局`;
  if (kind === 'result' && items.some(x => x.kind === 'avail_game')) return `已约好：${w}`;
  if (kind === 'result') return items.some(x => x.kind === 'removed') ? `你已被移出球局：${w}` : items.some(x => x.kind === 'approved') ? `你的申请通过了：${w}` : `本次未能加入：${w}`;
  return items.some(x => x.kind === 'game_cancelled') ? `${ctx.game?.called_off_at ? '这场没打成' : '球局取消了'}：${w}` : items.some(x => x.kind === 'postponed') ? `球局顺延了 1 小时：${w}` : `球局有改动：${w}`;
}
