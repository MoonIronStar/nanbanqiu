#!/usr/bin/env node
// 逃逸缺陷条目：每条一个文件 docs/escapes/<日期>_<主题>.md（12-21：原来共用一张表，多个 PR 同时追加必撞）。
//   node tools/lib/escapes.mjs                      列表：按根因类别计数 + 最近 14 天条目
//   node tools/lib/escapes.mjs --new <主题> --类别 <根因类别> [--日期 YYYY-MM-DD]   生成模板
//   node tools/lib/escapes.mjs --check              格式检查（前置信息齐全、文件名日期与内容一致）
import fs from 'node:fs'; import path from 'node:path';
const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'docs', 'escapes');
export const parse = txt => { const m = /^---\n([\s\S]*?)\n---\n/.exec(txt); const o = {}; if (m) for (const l of m[1].split('\n')) { const k = /^([^:：]+)[:：]\s*(.*)$/.exec(l); if (k) o[k[1].trim()] = k[2].trim() } return o };
export const load = (dir = DIR) => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort().map(f => { const t = fs.readFileSync(path.join(dir, f), 'utf8'); return { file: f, meta: parse(t), title: (/^# (.+)$/m.exec(t) || [])[1] || f } }) : [];
export const check = items => items.flatMap(it => { const e = []; if (!/^\d{4}-\d{2}-\d{2}$/.test(it.meta['日期'] || '')) e.push(`${it.file}：缺「日期」`); else if (!it.file.startsWith(it.meta['日期'] + '_')) e.push(`${it.file}：文件名日期和「日期」不一致`); if (!it.meta['根因类别']) e.push(`${it.file}：缺「根因类别」`); return e });
const a = process.argv.slice(2);
if (import.meta.url === 'file://' + process.argv[1]) {
  const arg = n => { const i = a.indexOf(n); return i < 0 ? null : a[i + 1] };
  if (a[0] === '--new') {
    const topic = a[1], cat = arg('--类别') || '其他', date = arg('--日期') || new Date().toISOString().slice(0, 10);
    if (!topic || topic.startsWith('--') || /[\/\\]/.test(topic)) { console.error('用法：--new <主题> --类别 <根因类别>'); process.exit(2) }
    fs.mkdirSync(DIR, { recursive: true }); const f = path.join(DIR, `${date}_${topic}.md`);
    if (fs.existsSync(f)) { console.error('已存在：' + f); process.exit(1) }
    fs.writeFileSync(f, `---\n日期: ${date}\n根因类别: ${cat}\n---\n\n# ${topic}\n\n**现象（用户看到的）**：\n\n**为什么漏**：\n\n**拦截（做成了什么）**：\n`); console.log(f);
  } else if (a[0] === '--check') { const e = check(load()); if (e.length) { console.error(e.join('\n')); process.exit(1) } console.log(`✅ ${load().length} 条格式都对`) }
  else { const items = load(), by = {}; for (const it of items) by[it.meta['根因类别'] || '?'] = (by[it.meta['根因类别'] || '?'] || 0) + 1;
    console.log('按类别（仅 docs/escapes 里的，更早的看 逃逸缺陷.md 表头和归档）：'); for (const [k, v] of Object.entries(by).sort((x, y) => y[1] - x[1])) console.log(`  ${v}  ${k}`);
    const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10); console.log('\n近 14 天：'); for (const it of items.filter(i => (i.meta['日期'] || '') >= since)) console.log(`  ${it.meta['日期']} ${it.title}`) }
}
