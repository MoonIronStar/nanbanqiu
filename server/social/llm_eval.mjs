// 模型抽取评测（方案 §6）：node server/social/llm_eval.mjs <目录> [--model=…]
// 目录里每页两个文件：<名>.html（网页）和 <名>.json（人工标注 {"sessions":[{title,start,fee_visitor,access}]}）。
// 会花钱、要联网：只有设了 NBQ_SOCIAL_LLM=1 和 ANTHROPIC_API_KEY 才调模型。人工标注不足 50 页只报数字、不下结论。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { extract, MODEL } from './llm.mjs';
export const FIELDS = ['start', 'fee_visitor', 'access'], PASS = 0.95, MIN_PAGES = 50;
const key = s => String(s.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// 按标题对场次：漏掉的场次每个字段都算错；多抽出来的另计
export function score(cases) {
  const n = Object.fromEntries(FIELDS.map(f => [f, [0, 0]])); let extra = 0;
  for (const { want, got } of cases) {
    const left = [...got];
    for (const w of want) {
      const i = left.findIndex(g => key(g) === key(w)), g = i < 0 ? null : left.splice(i, 1)[0];
      for (const f of FIELDS) { n[f][1]++; if (g && (g[f] ?? null) === (w[f] ?? null)) n[f][0]++ }
    }
    extra += left.length;
  }
  const acc = Object.fromEntries(FIELDS.map(f => [f, n[f][1] ? n[f][0] / n[f][1] : 0]));
  const verdict = cases.length < MIN_PAGES ? '样本不足' : FIELDS.every(f => acc[f] >= PASS) && extra <= cases.length * 0.05 ? '过线' : '不过线';
  return { pages: cases.length, acc, extra, verdict };
}
export function load(dir) {
  return fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort().map(f => ({ name: f.slice(0, -5), html: fs.readFileSync(path.join(dir, f), 'utf8'),
    want: JSON.parse(fs.readFileSync(path.join(dir, f.slice(0, -5) + '.json'), 'utf8')).sessions }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv.slice(2).find(a => !a.startsWith('--')), model = process.argv.find(a => a.startsWith('--model='))?.slice(8) || MODEL;
  if (!dir) { console.error('用法：node server/social/llm_eval.mjs <目录> [--model=…]'); process.exit(2) }
  if (process.env.NBQ_SOCIAL_LLM !== '1' || !process.env.ANTHROPIC_API_KEY) { console.log('没开（要设 NBQ_SOCIAL_LLM=1 和 ANTHROPIC_API_KEY），没有调用模型'); process.exit(0) }
  const cases = [], use = { input_tokens: 0, output_tokens: 0 };
  for (const c of load(dir)) {
    let got = [];
    try { const r = await extract(c.html, { model }); got = r.sessions; for (const k in use) use[k] += r.usage?.[k] || 0 }
    catch (e) { console.log(`${c.name}：${e.message}`) }
    cases.push({ want: c.want, got });
  }
  const s = score(cases);
  console.log(`模型 ${model} · ${s.pages} 页 · ${FIELDS.map(f => `${f} ${(s.acc[f] * 100).toFixed(1)}%`).join(' · ')} · 多抽 ${s.extra} 场 · 用量 入 ${use.input_tokens} / 出 ${use.output_tokens} token · ${s.verdict}`);
}
