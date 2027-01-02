#!/usr/bin/env node
// 决定被取代后找出还在引用它的地方（12-31 逃逸缺陷「照旧决定建议删数据」：决定改了，待办 / 注释 / 文档还按旧的写，会话照旧结论建议删数据）。
// 约定：决定台账（docs/决定台账.md）一行可带编号 `D:<短名>`（小写字母、数字、连字符）；被取代就在「状态」写「被 D:<新编号> 取代」或「作废」。
//   待办（docs/owner_todos/*.json）、文档、代码注释只写编号，不抄决定内容；待办可写 "premise": ["D:..."] 表示它建立在哪条决定上。
// 本工具：列出引用了已取代 / 作废编号的文件和行（开工自检 handoff_check 调用，只提示不拦）；也能按编号或关键词查现行决定。
//   node tools/lib/decision_refs.mjs                 查引用了旧决定的地方（有 → 退出码 1）
//   node tools/lib/decision_refs.mjs --find <词>      按关键词列台账里的决定，最新在前（会话下「不能 / 删数据」类结论前先查）
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ID = /\bD:([a-z0-9][a-z0-9-]{1,40})\b/g;
const cells = line => line.split('|').slice(1, -1).map(s => s.trim());

// 台账 → [{ date, id, text, status, superseded }]；表头、分隔行、非表格行跳过
export function parseLedger(md) {
  return String(md).split('\n').filter(l => /^\| \d{2}-\d{2} \|/.test(l)).map(l => {
    const c = cells(l), ids = [...(c[2] || '').matchAll(ID)].map(m => m[1]), status = c[c.length - 1] || '';
    return { date: c[0], by: c[1], text: c[2] || '', not: c[3] || '', source: c[4] || '', status, ids, superseded: /作废|被[^；（）()]*取代/.test(status) };   // 「生效（取代旧行）」是它取代别人，不算
  });
}
// 已取代 / 作废的编号（同一编号后来又出现在生效行里 = 恢复，不算）
export function staleIds(rows) {
  const live = new Set(rows.filter(r => !r.superseded).flatMap(r => r.ids));
  return [...new Set(rows.filter(r => r.superseded).flatMap(r => r.ids))].filter(id => !live.has(id));
}
// 扫的范围：文档、待办、服务端和工具代码、技能。台账本身、历史档、迁移（只往前、不改）不扫
export const SCAN = /^(docs\/|\.claude\/skills\/|server\/(?!migrations\/)|tools\/|src\/|[^/]+\.md$)/;
export const SKIP = /^(docs\/决定台账\.md|docs\/历史\/|docs\/escapes\/|进度记录_历史\.md|tools\/lib\/decision_refs\.mjs)$|^docs\/历史\//;
export function findRefs(files, stale, read) {
  if (!stale.length) return [];
  const hit = [];
  for (const f of files) {
    if (!SCAN.test(f) || SKIP.test(f) || !/\.(md|json|mjs|js|sh|sql|ya?ml)$/.test(f)) continue;
    String(read(f)).split('\n').forEach((l, i) => { for (const m of l.matchAll(ID)) if (stale.includes(m[1])) hit.push({ file: f, line: i + 1, id: m[1] }) });
  }
  return hit;
}
// 关键词查决定：每个词都要出现（不分大小写），最新在前
export function findDecisions(rows, words) {
  const ws = words.map(w => /^[\x20-\x7e]+$/.test(w) ? new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i') : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));   // 英文按整词（TA 不配 staging）
  const md = s => { const [m, d] = s.split('-').map(Number); return (m >= 10 ? 0 : 100) + m * 31 + d };   // 台账只写月-日：10–12 月算上一年
  return rows.filter(r => ws.every(w => w.test([r.text, r.not, r.source, r.by].join(' ')))).sort((a, b) => md(b.date) - md(a.date));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = parseLedger(fs.readFileSync(path.join(ROOT, 'docs/决定台账.md'), 'utf8'));
  const i = process.argv.indexOf('--find');
  if (i > 0) {
    const r = findDecisions(rows, process.argv.slice(i + 1));
    console.log(r.length ? r.map(x => `${x.date}｜${x.by}｜${x.text}｜不做：${x.not}｜${x.source}｜${x.status}`).join('\n') : '台账里没有匹配的决定（再查 docs/adr/、git log --grep、近期合并 PR 描述）');
    process.exit(0);
  }
  const { execFileSync } = await import('node:child_process');
  const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const hit = findRefs(files, staleIds(rows), f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8') } catch { return '' } });
  if (!hit.length) { console.log('  没有引用已取代决定的地方'); process.exit(0); }
  for (const h of hit) console.log(`  ⚠ ${h.file}:${h.line} 引用的 D:${h.id} 已被取代：照台账现行行改写`);
  process.exit(1);
}
