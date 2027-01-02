// 分享链接卡片（微信 / iMessage / 小红书等抓取 /g/码、/p/编号 时看到的标题、描述、缩略图）。
// 纯函数，Node 和 Cloudflare Pages Functions 共用；文案规则必须和前台 ogTitle / ogDesc 一致（tests/frontend/og_parity 逐个核对）。
// 数据：预览站用 demo_data.json（演示数据快照，tools/og_demo.mjs 生成）；正式版改成从数据库按分享码读同样的字段。
export const BRAND = { title: '南伴球 · 墨尔本网球约局', desc: '找到同水平的网球搭子，申请加入附近球局', image: '/icons/og-share.jpg' };
const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], TYPE = { singles: '单打', doubles: '双打', rally: '拉球' };
const TZ = 'Australia/Melbourne';

// 墨尔本今天的 [年, 月, 日]
export function melbToday(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
  return [p.year, p.month, p.day];
}
// 分享出去的内容只用绝对日期（#997 §3 D）：聊天软件会缓存链接预览，「今晚 / 明天」过后就是错的。和前台 xhsDate 同一套，跨年带年份。o = 距墨尔本今天几天
export function dayText(o, now = new Date()) {
  const [y, m, d] = melbToday(now), x = new Date(Date.UTC(y, m - 1, d + o));
  return `${x.getUTCFullYear() === y ? '' : x.getUTCFullYear() + '年'}${x.getUTCMonth() + 1}月${x.getUTCDate()}日 ${WD[x.getUTCDay()]}`;
}
export const ogTitle = (g, now) => `${dayText(g.o, now)} ${g.t} · ${g.v} · ${g.closed || (g.spots > 0 ? `缺${g.spots}位球友 · UTR ${g.lvl}` : '已满员')}`;
export const ogDesc = g => `${TYPE[g.type]}｜发起人 ${g.host}${g.hu ? ' UTR ' + g.hu : ''}`;
export const profTitle = u => `${u.name.split(' ')[0]} · UTR ${u.ntrp}`;
export const profDesc = () => '墨尔本网球球友｜点开看看，约我一起打球';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 把页面 <head> 里的卡片信息换成这一条链接自己的（没有的标签补上）
export function rewriteHead(html, m) {
  const set = (h, attr, name, val) => {
    const re = new RegExp(`<meta ${attr}="${name}"[^>]*>`, 'i'), tag = `<meta ${attr}="${name}" content="${esc(val)}">`;
    return re.test(h) ? h.replace(re, () => tag) : h.replace(/<\/head>/i, () => tag + '\n</head>');
  };
  let h = html;
  h = set(h, 'property', 'og:title', m.title); h = set(h, 'property', 'og:description', m.desc);
  h = set(h, 'property', 'og:image', m.image); h = set(h, 'property', 'og:url', m.url);
  h = set(h, 'property', 'og:type', 'website'); h = set(h, 'property', 'og:site_name', '南伴球');
  h = set(h, 'name', 'description', m.desc); h = set(h, 'name', 'twitter:card', 'summary');
  return h.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(m.title)}</title>`);
}

// 接口返回的球局（GET /api/game 匿名版）→ 卡片用的那一套字段；时间按墨尔本算
export function fromApiGame(g, now = new Date()) {
  const f1 = n => (+n).toFixed(1), at = new Date(g.starts_at);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
  const [y, m, d] = melbToday(now), o = Math.round((Date.UTC(parts.year, parts.month - 1, parts.day) - Date.UTC(y, m - 1, d)) / 864e5);
  const lo = +g.utr_min, hi = +g.utr_max, lvl = lo <= 1 && hi >= 16 ? '不限' : lo === hi ? f1(lo) : f1(lo) + '–' + f1(hi);
  return { code: g.share_code, o, t: String(parts.hour).padStart(2, '0') + ':' + String(parts.minute).padStart(2, '0'), v: g.short_name || g.venue_name, type: g.game_type, spots: Math.max(0, g.capacity - (g.filled || 0)), lvl, host: g.host_nickname, hu: g.host_utr == null ? '' : f1(g.host_utr), closed: g.status === 'cancelled' ? '已取消' : g.status === 'completed' ? '已结束' : '' };
}

// 地图图层（ADR 0033）：/melbourne/walls 整张地图、/w/编号 一个地点。只用已验证的点（接口匿名只给已验证的）；感受原文不进卡片（是球友写的，不替他转述）
export const WALLS = { title: '墨尔本网球墙地图 · 南伴球', desc: '球友标出来的网球墙和适合对墙打的地方，看看大家打起来的感受' };
const WALL_KIND = { wall: '正式练习墙', spot: '适合对墙打' };
export const wallTitle = w => `${w.name || WALL_KIND[w.kind] || '网球墙'}${w.suburb ? ' · ' + w.suburb : ''} · 墨尔本网球墙`;
export const wallDesc = w => `${WALL_KIND[w.kind] || '网球墙'}｜${+w.feels > 0 ? `${+w.feels} 位球友写了感受，` : ''}点开看位置和大家的感受`;
export const fromApiWall = p => p && p.status === 'verified' ? { no: p.no, kind: p.kind, name: p.name || '', suburb: p.suburb || '', feels: +p.feels || 0 } : null;
// 第二层：/melbourne/courts 整张地图、/c/编号 一个公共球场。描述里带速览（免费 · 不用约 · 有灯 · 2 片），值按取值表翻，不认识的不写
export const COURTS = { title: '墨尔本公共网球场地图 · 南伴球', desc: '球友标出来的公共网球场：免不免费、要不要预约、有没有灯，还有大家打过的感受' };
const COURT_TXT = { fee: { free: '免费', paid: '收费' }, book: { walkin: '不用约', book: '要预约' }, light: { yes: '有灯', no: '没灯' } };
const courtFacts = a => [...['fee', 'book', 'light'].map(k => COURT_TXT[k][a && a[k]]), /^\d{1,2}$/.test(a && a.courts) && +a.courts >= 1 && +a.courts <= 20 ? +a.courts + ' 片' : ''].filter(Boolean);
export const courtTitle = c => `${c.name || '公共球场'}${c.suburb ? ' · ' + c.suburb : ''} · 墨尔本公共网球场`;
export const courtDesc = c => `${courtFacts(c.attrs).join(' · ') || '公共球场'}｜${+c.feels > 0 ? `${+c.feels} 位球友写了感受，` : ''}点开看位置和大家的感受`;
export const fromApiCourt = p => p && p.status === 'verified' ? { no: p.no, name: p.name || '', suburb: p.suburb || '', feels: +p.feels || 0, attrs: p.attrs || {} } : null;

// 一起看澳网（澳网梳理 E5）：/a/<码> = 一个场次（2027-01-20:n → 20270120n）或一个约看（帖子编号去掉横线）。
//   只写绝对日期（聊天软件会缓存预览）；帖子正文是球友写的，不进卡片；碰头点是后台配置的固定名称
export const AO = { title: '一起看澳网 · 南伴球', desc: '墨尔本华人一起看澳网：赛程、关注球员、约人一起去现场' };
export const aoCodeOf = k => String(k).replace(/[-:]/g, '');
export function aoKeyOf(code) {
  let m = /^(\d{4})(\d{2})(\d{2})([dn])$/.exec(code || ''); if (m) return { t: 's', k: `${m[1]}-${m[2]}-${m[3]}:${m[4]}` };
  m = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/.exec(code || ''); return m ? { t: 't', k: m.slice(1).join('-') } : null;
}
export function aoSesText(k, now = new Date()) {
  const [y] = melbToday(now), x = new Date(k.slice(0, 10) + 'T00:00:00Z');
  return `${x.getUTCFullYear() === y ? '' : x.getUTCFullYear() + '年'}${x.getUTCMonth() + 1}月${x.getUTCDate()}日 ${WD[x.getUTCDay()]} ${k.endsWith(':n') ? '夜场' : '日场'}`;
}
export const aoSesTitle = (s, now) => `${aoSesText(s.key, now)} · 一起看澳网`;
export const aoSesDesc = s => `${s.matches > 0 ? `已公布 ${s.matches} 场比赛 · ` : ''}看赛程、约人一起去｜南伴球整理，非赛事官方`;
export const aoMeetTitle = (m, now) => `约一起看 · ${aoSesText(m.session, now)}${m.cancelled ? ' · 已取消' : m.closed ? ' · 已结束' : m.left === 0 ? ' · 人齐了' : m.left > 0 ? ` · 还差 ${m.left} 人` : ''}`;
export const aoMeetDesc = m => `${m.at ? m.at + ' ' : ''}在${m.place || '场馆入口'}碰头${m.capacity ? ` · ${m.capacity} 人一组` : ''}｜点开加入搭子组`;
// 接口 → 卡片字段：场次要在已发布的配置里；约看要是公开的约看帖（接口匿名只给看得到的）
export const fromApiAoSession = (doc, key) => doc && Array.isArray(doc.sessions) && doc.sessions.some(s => s && s.key === key) ? { key, matches: (Array.isArray(doc.matches) ? doc.matches : []).filter(x => x && x.session === key && x.status !== 'over').length } : null;
export const fromApiAoMeet = r => { const p = r && r.post, m = p && p.meet; if (!m || !/^\d{4}-\d{2}-\d{2}:[dn]$/.test(p.session_key || '')) return null;
  const cap = +m.capacity || 0; return { id: p.id, session: p.session_key, at: /^\d{2}:\d{2}$/.test(m.at || '') ? m.at : '', place: String(m.place || '').slice(0, 24), capacity: cap, left: cap ? Math.max(0, cap - (+m.members || 0)) : null, closed: !!m.closed, cancelled: !!m.cancelled } };

// 本周球局单（#2125）：/b/<码>。标题和前台 bdTitle 同一套（tests/unit/board_card 核对）；描述只写星期、时间、球场，不写缺几位（卡片会被缓存）
export const boardTitle = b => { const base = `${b.host.split(' ')[0]} 约球接龙`, g = b.games;
  if (b.joiner) return `${b.joiner.name.split(' ')[0]} 加入了 ${b.joiner.wd} ${b.joiner.t}｜${base}`;
  if (!g.length) return base; const x = g[0].md, y = g[g.length - 1].md; return `${base}｜${x === y ? x : x + '–' + y}` };
export const boardDesc = b => b.games.length ? b.games.slice(0, 4).map(g => `${g.wd} ${g.t} ${g.v}`).join('；') + (b.games.length > 4 ? ` 等 ${b.games.length} 场` : '') : '这周还没有公开球局';
export function fromApiBoard(r, code) {
  if (!r || !r.host || !Array.isArray(r.games)) return null;
  const when = iso => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
    return { wd: WD[new Date(Date.UTC(+p.year, p.month - 1, +p.day)).getUTCDay()], md: `${+p.month}/${+p.day}`, t: `${p.hour}:${p.minute}` } };
  const games = r.games.map(g => ({ ...when(g.starts_at), v: g.short_name || g.venue_name, code: g.share_code }));
  const j = r.joiner && games.find(g => g.code === r.joiner.share_code);
  return { code, host: r.host.nickname, games, joiner: j ? { name: r.joiner.nickname, wd: j.wd, t: j.t } : null };
}

// 一条分享链接 → 卡片信息。找不到就用品牌通用卡片
export function cardFor(kind, key, data, origin, pathname, now = new Date()) {
  const img = origin + BRAND.image;
  if (kind === 'g') { const g = (data.games || []).find(x => x.code === key); if (g) return { title: ogTitle(g, now), desc: ogDesc(g), image: img, url: origin + pathname } }
  if (kind === 'p') { const u = (data.users || []).find(x => String(x.no) === String(+key)); if (u) return { title: profTitle(u), desc: profDesc(u), image: img, url: origin + pathname } }
  if (kind === 'w' || kind === 'walls') { const w = kind === 'w' && (data.walls || []).find(x => String(x.no) === String(+key));
    return { title: w ? wallTitle(w) : WALLS.title, desc: w ? wallDesc(w) : WALLS.desc, image: img, url: origin + pathname } }
  if (kind === 'c' || kind === 'courts') { const c = kind === 'c' && (data.courts || []).find(x => String(x.no) === String(+key));
    return { title: c ? courtTitle(c) : COURTS.title, desc: c ? courtDesc(c) : COURTS.desc, image: img, url: origin + pathname } }
  if (kind === 'b') { const b = (data.boards || []).find(x => x.code === key); if (b) return { title: boardTitle(b), desc: boardDesc(b), image: img, url: origin + pathname } }
  if (kind === 'a') { const a = aoKeyOf(key), x = a && (data.ao || []).find(y => (a.t === 's' ? y.key : y.id) === a.k);
    return { title: x ? (a.t === 's' ? aoSesTitle(x, now) : aoMeetTitle(x, now)) : AO.title, desc: x ? (a.t === 's' ? aoSesDesc(x) : aoMeetDesc(x)) : AO.desc, image: img, url: origin + pathname } }
  return { title: BRAND.title, desc: BRAND.desc, image: img, url: origin + pathname };
}
