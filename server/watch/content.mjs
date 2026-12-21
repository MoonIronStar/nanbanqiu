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

// ---------- 发布前改动摘要，和「改了已发布比赛必须说明」（方案 §6）----------
// diffContent(旧, 新) → { lines: 给人看的摘要, need: [{id, text}] }。need = 已发布比赛的场次 / 时间 / 球场 / 顺序 / 对阵变了，必须二选一：
// 状态选「有变」且填了原时间（前台才会显示「时间改了」），或者发布时勾「录错」。旧版本是 null（从没发布过）时全是新增，没有 need。
const SECS = [['players', 'key', '球员'], ['sessions', 'key', '场次'], ['slots', 'player', '出场预测'], ['matches', 'id', '比赛'], ['cards', 'id', '大卡'], ['polls', 'id', '投票'], ['places', 'key', '碰头点']];
const MATCH_WHEN = ['session', 'notBefore', 'court', 'order', 'a', 'b'];
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
export function diffContent(oldDoc, newDoc) {
  const lines = [], need = [], rows = (d, n) => (d && Array.isArray(d[n]) ? d[n] : []).filter(x => x && typeof x === 'object');
  if (!oldDoc) return { lines: ['第一次发布'], need };
  if (stable(oldDoc.event) !== stable(newDoc?.event)) lines.push('赛期有改');
  for (const [name, id, zh] of SECS) {
    const o = new Map(rows(oldDoc, name).map(x => [x[id], x])), n = new Map(rows(newDoc, name).map(x => [x[id], x]));
    const add = [...n.keys()].filter(k => !o.has(k)), del = [...o.keys()].filter(k => !n.has(k)), chg = [...n.keys()].filter(k => o.has(k) && stable(o.get(k)) !== stable(n.get(k)));
    const part = [add.length && `新增 ${add.length}`, del.length && `删除 ${del.length}`, chg.length && `修改 ${chg.length}`].filter(Boolean);
    if (part.length) lines.push(`${zh}：${part.join('，')}（${[...add, ...del, ...chg].slice(0, 6).join('、')}${add.length + del.length + chg.length > 6 ? '…' : ''}）`);
    if (name === 'matches') for (const k of chg) {
      const a = o.get(k), b = n.get(k);
      // 已经是「有变」的比赛再改，原时间也得跟着更新，否则算没说明
      if (MATCH_WHEN.some(f => stable(a[f]) !== stable(b[f]))) need.push({ id: k, moved: b.status === 'moved' && !!b.was && !(a.status === 'moved' && a.was === b.was) });
    }
    if (name === 'matches') for (const k of del) need.push({ id: k, moved: false, del: true });   // 删掉已发布的比赛（含换编号重建）也要勾「录错」
  }
  return { lines, need };
}
// 发布前的拦截：need 里没满足的（没选「有变」填原时间、也没勾「录错」）→ 错误说明数组
export const releaseProblems = (oldDoc, newDoc, fix = []) =>
  diffContent(oldDoc, newDoc).need.filter(x => !x.moved && !fix.includes(x.id))
    .map(x => `比赛 ${x.id}：${x.del ? '已发布的比赛被删了（换编号重建也算）。要确认的话发布时勾「录错」' : '场次 / 时间 / 球场 / 顺序 / 对阵改了。状态要选「有变」并填原时间，或者发布时勾「录错」'}`);
// Postgres 的文本和 jsonb 都不收 NUL 字符，进了库会回 500，在接口层挡成 422
// 迭代遍历，不怕极深嵌套把调用栈撑爆（递归会 RangeError → 500）
export const hasNul = v => {
  const st = [v];
  while (st.length) {
    const x = st.pop();
    if (typeof x === 'string') { if (x.includes('\0')) return true; }
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { if (k.includes('\0')) return true; st.push(y); }
  }
  return false;
};
