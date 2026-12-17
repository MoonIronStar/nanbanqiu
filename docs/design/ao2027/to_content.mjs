// 仓库官方数据 → 看球配置文档候选（server/watch/content.mjs 的形状）。只用 confirmed 的活动做首页大卡；场次 / 比赛官方没发布前保持空。
// 用法：node docs/design/ao2027/to_content.mjs [输出文件]  → 默认写 content_candidate.json；在后台「看球内容」粘贴 / 载入后保存、发布（测试库先）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const rd = f => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));
export function buildContent(seed = rd('preview_seed.json'), events = rd('events.json'), today = '0000-00-00', max = 6) {
  const kick = seed.cards.find(c => c.big?.kind === 'countdown');
  const evs = events.items.filter(e => e.confidence === 'confirmed' && e.date >= today).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, max);
  const cards = [kick, ...evs.map((e, i) => ({
    id: 'e' + e.id.replace(/[^a-z0-9]/g, '').slice(0, 20), order: i + 2, tone: (i % 4) + 1, eyebrow: e.date.slice(5), title: e.title.slice(0, 20),
    big: { kind: 'text', value: e.date.slice(5) }, unit: '', body: { kind: 'line', text: (e.location || 'Melbourne Park').slice(0, 40) },
    buttons: [{ label: '看这天', to: { kind: 'day', value: e.date } }],
  }))].filter(Boolean).map((c, i) => ({ ...c, order: i + 1 }));
  return { ...seed, cards };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || path.join(HERE, 'content_candidate.json');
  fs.writeFileSync(out, JSON.stringify(buildContent(undefined, undefined, new Date().toISOString().slice(0, 10)), null, 1) + '\n'); console.log('写入', out);
}
