// 活动 / 演出 / 大卡 / 练习场：仓库官方数据 → 线上看球内容，只动「自动放进去、之后没人手改过」的部分。
// 账本 doc.auto = { ext: { "<条目>@<日期>": "类型|标题" }, cards: { "<卡编号>": 内容指纹 } } 记自动放过什么：
//   现在的内容和账本一致 → 可以随来源改 / 删；对不上（后台改过或删过）→ 当手工内容，永不覆盖、永不补回。
// 第一次跑（还没账本）只认领一模一样的、记下基线，不新增（练习场和首版之后才收录的活动 `fresh` 除外）。大卡只改 / 撤已经发过的，不新增（首发是后台的事）。
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
// 官方球员名 → 配置里的球员键（姓氏和 latin 一致且只有一人才认），认不出就直接写全名
export function sideName(team, players) {
  const names = (team?.players || []).map(p => p.name).filter(Boolean);
  if (!names.length) return '待定';
  const hit = names.length === 1 ? players.filter(p => p.latin && fold(names[0]).split(/\s+/).pop() === fold(p.latin)) : [];
  return hit.length === 1 ? hit[0].key : names.join(' / ');
}

const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
const print = ({ order, ...c }) => stable(c);
const MAX_REMOVE = 3;   // 一次撤掉超过这么多（或超过账本三成）当来源异常：只存草稿转人工

// 练习场：每天一行。只点名配置里已有的球员（中文名），名单之外只报时段数
export function practiceItems(practice, players = []) {
  const days = new Map();
  for (const s of practice?.items || []) (days.get(s.date) || days.set(s.date, []).get(s.date)).push(s);
  return [...days].map(([date, list]) => {
    const names = [...new Set(list.flatMap(s => (s.players || []).map(p => sideName({ players: [p] }, players))))];
    const known = names.map(k => players.find(p => p.key === k)?.name).filter(Boolean);
    const tail = `（${list.length} 个时段，以官网为准）`;
    let head = '球员公开训练';
    for (const n of known) { const next = head + (head.includes('：') ? '、' : '：') + n; if ((next + tail).length > 60) break; head = next }
    return { id: 'practice', date, kind: '训练', title: head + tail };
  });
}

// gen = { extras: [{ id, date, kind, title, fresh? }], cards: [大卡] } → { doc, lines, stop, changed }
export function applyAuto(live, { extras = [], cards = [] }) {
  const doc = JSON.parse(JSON.stringify(live)), first = !doc.auto, lines = [], stop = [];
  const L = { ext: { ...(doc.auto?.ext || {}) }, cards: { ...(doc.auto?.cards || {}) } };
  const before = Object.keys(L.ext).filter(k => !k.startsWith('practice@')).length + Object.keys(L.cards).length;
  let removed = 0;
  const sessions = new Map((doc.sessions || []).map(s => [s.key, s]));
  const gen = new Map(extras.map(e => [`${e.id}@${e.date}`, e]));
  for (const key of new Set([...gen.keys(), ...Object.keys(L.ext)])) {
    const date = key.slice(key.lastIndexOf('@') + 1), s = sessions.get(date + ':d'), practice = key.startsWith('practice@');
    if (!s) continue;
    const g = gen.get(key), text = g && `${g.kind}|${g.title}`, old = L.ext[key], list = s.extra || [];
    const at = t => list.findIndex(x => `${x.kind}|${x.title}` === t);
    if (g && at(text) >= 0 && old !== text && (old === undefined || at(old) < 0)) { L.ext[key] = text; continue }   // 一模一样的已经在：认领
    if (old === undefined) {
      if (!g) continue;
      L.ext[key] = text;
      if (first && !practice && !g.fresh) { lines.push(`${date} 保留现状，不补：${g.title}`); continue }
      s.extra = [...list, { kind: g.kind, title: g.title }]; lines.push(`${date} 新增活动：${g.title}`);
    } else if (at(old) < 0) { if (!g) delete L.ext[key] }   // 后台改过 / 删过：不碰
    else if (!g) { list.splice(at(old), 1); delete L.ext[key]; if (!practice) removed++; lines.push(`${date} 撤下活动：${old.split('|')[1]}`) }
    else if (old !== text) { list[at(old)] = { kind: g.kind, title: g.title }; L.ext[key] = text; lines.push(`${date} 更新活动：${g.title}`) }
  }
  const byId = new Map(cards.map(c => [c.id, c]));
  doc.cards = (doc.cards || []).flatMap(c => {
    const g = byId.get(c.id), old = L.cards[c.id];
    if (old === undefined) { if (g && print(c) === print(g)) L.cards[c.id] = print(g); return [c] }
    if (print(c) !== old) return [c];
    if (!g) { delete L.cards[c.id]; removed++; lines.push(`撤下大卡：${c.title}`); return [] }
    if (print(g) === old) return [c];
    L.cards[c.id] = print(g); lines.push(`更新大卡：${g.title}`); return [{ ...g, order: c.order }];
  });
  if (removed > MAX_REMOVE || (before >= 5 && removed > before * 0.3)) stop.push(`自动内容一次要撤 ${removed} 条（账本 ${before} 条），像是来源页面变了`);
  doc.auto = L;
  return { doc, lines, stop, changed: stable(doc) !== stable(live) };
}
