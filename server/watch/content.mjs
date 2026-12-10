// 看球配置文档的校验（ADR 0028）：赛程、球员、大卡是一份 JSON，发布前过这里。纯函数，服务端与测试共用。
// checkContent(doc, used) → 错误说明数组，空 = 可以发布。used = 已被用户数据引用的键 { players:[], sessions:[] }。
const SOURCES = ['ausopen.com', 'atptour.com', 'wtatennis.com', 'tennis.com.au'];
const SURE = ['maybe', 'expected', 'confirmed'], STATUS = ['set', 'moved', 'over'];
const BIG = ['text', 'countdown', 'sessionGoing', 'playerFans'], BODY = ['line', 'quote', 'poll'];
const KEY = /^[a-z][a-z0-9_-]{0,31}$/;

const dayOk = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'))
  && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);
export const sessionKeyOk = k => typeof k === 'string' && /:[dn]$/.test(k) && dayOk(k.slice(0, -2));

// 只认 https + 官方域名（含子域）
function officialUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && SOURCES.some(d => x.hostname === d || x.hostname.endsWith('.' + d));
  } catch { return false; }
}

export function checkContent(doc, used = {}) {
  const errs = [], bad = (where, why) => errs.push(`${where}：${why}`);
  if (!doc || typeof doc !== 'object') return ['配置：不是对象'];
  const list = name => Array.isArray(doc[name]) ? doc[name] : (bad(name, '应该是列表'), []);
  const keys = (name, field, valid) => {
    const seen = new Set();
    list(name).forEach((x, i) => {
      const k = x?.[field];
      if (!valid(k)) bad(`${name}[${i}].${field}`, '格式不对');
      else if (seen.has(k)) bad(`${name}[${i}].${field}`, `重复 ${k}`);
      seen.add(k);
    });
    return seen;
  };

  const ev = doc.event || {};
  if (!KEY.test(ev.id || '')) bad('event.id', '缺少或格式不对');
  for (const f of ['start', 'mainStart', 'end']) if (!dayOk(ev[f])) bad(`event.${f}`, '应为 YYYY-MM-DD');

  const isKey = k => KEY.test(k || '');
  const players = keys('players', 'key', isKey), sessions = keys('sessions', 'key', sessionKeyOk);
  const polls = keys('polls', 'id', isKey);
  keys('matches', 'id', isKey); keys('cards', 'id', isKey); keys('places', 'key', isKey);
  for (const k of sessions) if (sessionKeyOk(k) && (k.slice(0, 10) < ev.start || k.slice(0, 10) > ev.end)) bad(`场次 ${k}`, '不在赛期内');

  list('slots').forEach((s, i) => {
    if (!players.has(s?.player)) bad(`slots[${i}].player`, '没有这个球员');
    if (!SURE.includes(s?.sure)) bad(`slots[${i}].sure`, '只能是 ' + SURE.join(' / '));
    if (!Array.isArray(s?.dates) || !s.dates.every(dayOk)) bad(`slots[${i}].dates`, '应为日期列表');
  });
  list('matches').forEach((m, i) => {
    if (!sessions.has(m?.session)) bad(`matches[${i}].session`, '没有这个场次');
    if (!STATUS.includes(m?.status)) bad(`matches[${i}].status`, '只能是 ' + STATUS.join(' / '));
    if (!officialUrl(m?.source)) bad(`matches[${i}].source`, '要填官方来源链接（https）');
  });

  const TARGETS = {
    day: v => dayOk(v), session: v => sessions.has(v), player: v => players.has(v),
    post: v => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v), url: officialUrl,
  };
  const target = to => Object.hasOwn(TARGETS, to?.kind) && TARGETS[to.kind](to.value);   // 只认上面列的类型，toString 之类对象自带的名字不算
  list('cards').forEach((c, i) => {
    const at = `cards[${i}]`;
    if (!c?.title) bad(`${at}.title`, '不能空');
    if (![1, 2, 3, 4].includes(c?.tone)) bad(`${at}.tone`, '配色只有 1–4');
    if (!BIG.includes(c?.big?.kind)) bad(`${at}.big.kind`, '只能是 ' + BIG.join(' / '));
    if (!BODY.includes(c?.body?.kind)) bad(`${at}.body.kind`, '只能是 ' + BODY.join(' / '));
    if (c?.body?.kind === 'poll' && !polls.has(c.body.poll)) bad(`${at}.body.poll`, '没有这个投票');
    let buttons = c?.buttons || [];
    if (!Array.isArray(buttons)) { bad(`${at}.buttons`, '应该是列表'); buttons = []; }
    if (buttons.length > 2) bad(`${at}.buttons`, '最多 2 个');
    buttons.forEach((b, j) => { if (!b?.label || !target(b.to)) bad(`${at}.buttons[${j}]`, '缺文字，或去向不存在'); });
  });

  // 键一旦被帖子、关注、场次引用就不能消失
  for (const k of used.players || []) if (!players.has(k)) bad(`球员 ${k}`, '还有用户数据挂在上面，不能删');
  for (const k of used.sessions || []) if (!sessions.has(k)) bad(`场次 ${k}`, '还有用户数据挂在上面，不能删');
  return errs;
}
