// 仓库官方数据 → 看球配置文档候选（server/watch/content.mjs 的形状）。只用 confirmed 的活动做首页大卡；场次 / 比赛官方没发布前保持空。
// 用法：node docs/design/ao2027/to_content.mjs [输出文件]  → 默认写 content_candidate.json；在后台「看球内容」粘贴 / 载入后保存、发布（测试库先）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const rd = f => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));
// 大卡标题：去掉括号里的补充；还超过 20 字就去掉英文名后的中文译名，再按整段取舍。宁可长一点也不切出半截词。
export function shortTitle(title, max = 20) {
  let t = title.replace(/\s*[（(][^（）()]*[）)]/g, '').trim();
  if (t.length > max) t = t.replace(/^([\x20-\x7e]+?)\s+[\u4e00-\u9fff].*$/, '$1');
  if (t.length <= max) return t;
  const parts = t.split(/(\s*[：:，、]\s*|\s+\+\s+)/); let out = parts[0];
  for (let i = 2; i < parts.length && (out + parts[i - 1] + parts[i]).length <= max; i += 2) out += parts[i - 1] + parts[i];
  return out;
}
// 活动最后一天过完（墨尔本时间次日 0 点）就下首页。不写 from：开赛前要能提前看到。
const dayAfter = d => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10) + 'T00:00';
// 日历：赛期每天一个日场、正赛每天一个夜场（官方对阵没发布，不写 matches），阶段来自 daily_schedule，活动全部进「当天还有」。
// reported（媒体转述）也列出但标「待官方确认」；推算的轮次写「预计」；多日活动每天都出现。
const kindOf = t => /演出|AO LIVE/.test(t) ? '音乐' : /慈善赛|Showdown|Slam|斯维托丽娜|传奇赛|Challenge/.test(t) ? '表演' : /开幕式|抽签/.test(t) ? '仪式' : /Day|儿童/.test(t) ? '主题日' : /青少年|轮椅|双打|混双/.test(t) ? '赛事' : '活动';
// 首版看球内容是 12-17 按当时的数据发布的：这天之后才加进来的活动（added_at），自动更新第一次跑也要补上页面
const PUBLISHED = '2026-12-17';
// 某一天「当天还有」的条目（带来源编号，自动更新按编号认）
export function extrasOf(events, d) {
  const clock = e => e.start_time ? e.start_time + (e.end_time ? '–' + e.end_time : '') + ' ' : '';
  const out = events.items.filter(e => e.date <= d.date && (e.end_date || e.date) >= d.date).map(e => ({
    id: e.id, date: d.date, fresh: e.added_at > PUBLISHED, kind: kindOf(e.title), title: (clock(e) + e.title + (e.confidence === 'confirmed' ? '' : '（待官方确认）')).slice(0, 60),
  }));
  if (d.other_events_inferred) out.push({ id: 'inferred', date: d.date, kind: '赛事', title: d.other_events_inferred.replace('(推算)', '') + '（预计）' });
  return out;
}
export function buildSessions(events = rd('events.json'), sched = rd('daily_schedule.json')) {
  return sched.days.map(d => {
    const stage = d.qualifying_round ? '资格赛 ' + d.qualifying_round.replace('(决胜轮)', '') : d.phase === 'main_draw' || /^正赛/.test(d.phase_cn || '') ? '正赛' + (d.round_cn ? ' · 预计' + d.round_cn : '') : d.phase_cn.includes('儿童') ? '儿童网球日' : '热身周';
    const extra = extrasOf(events, d).map(({ kind, title }) => ({ kind, title }));
    const day = { key: d.date + ':d', stage, ...(extra.length ? { extra } : {}) };
    // 正赛每天加一个夜场（2026 官方结构：第 1–15 天都有夜场，女单 / 男单决赛都在夜场）。2027 时间没公布 → 不写 nightTime，前台写「待官方公布」；
    // 赛期自动同步（server/watch/sync_schedule.mjs）按同一个键补时间，不会多出一个。附加活动只挂日场，免得「当天还有」列两遍。
    return d.date >= sched.main_draw_start ? [day, { key: d.date + ':n', stage }] : [day];
  }).flat();
}
export function buildContent(seed = rd('preview_seed.json'), events = rd('events.json'), today = '0000-00-00') {
  const kick = seed.cards.find(c => c.big?.kind === 'countdown');
  const evs = events.items.filter(e => e.confidence === 'confirmed' && (e.end_date || e.date) >= today).sort((a, b) => a.date < b.date ? -1 : 1);   // 全赛期都写进配置，首页只画最近几张（aoCards）
  const cards = [kick, ...evs.map((e, i) => ({
    id: 'e' + e.id.replace(/[^a-z0-9]/g, '').slice(0, 20), order: i + 2, tone: (i % 4) + 1, eyebrow: e.date.slice(5), title: shortTitle(e.title), to: dayAfter(e.end_date || e.date),
    big: { kind: 'text', value: e.date.slice(5) }, unit: '', body: { kind: 'line', text: (e.location || 'Melbourne Park').slice(0, 40) },
    buttons: [{ label: '看这天', to: { kind: 'day', value: e.date } }],
  }))].filter(Boolean).map((c, i) => ({ ...c, order: i + 1 }));
  return { ...seed, cards, sessions: buildSessions(events) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || path.join(HERE, 'content_candidate.json');
  fs.writeFileSync(out, JSON.stringify(buildContent(undefined, undefined, new Date().toISOString().slice(0, 10)), null, 1) + '\n'); console.log('写入', out);
}
