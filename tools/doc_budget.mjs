// 文档体量预算（11-06；11-24 ADR 0020 改为分档 + 只拦变大）：助手开工要读的文档越大越贵，但「按字节卡死每一份」只会逼出反复精简。
// 分档：热（每会话必读：CLAUDE.md / AGENTS.md，单文件上限 + M1 总量）· 温（按需读：软线 soft，硬线 soft×hard_factor）· 冷（查才读：只查存在）。
// 闸门只拦「比 origin/main 变大」且越线；历史欠账、缩小、没变大都不拦；软线内变大不出声（12-29 #2082：只进每周一汇总 Issue）。超线的处理是「搬不删」：--spill-plan 给候选，--spill 一条命令搬。
// 用法：node tools/doc_budget.mjs [--list] [--m1] [--counts] [--base=<ref>] [--brief] [--spill-plan [文件]] [--spill <文件> "<标题>"] [--weekly]
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVE = 'docs/历史/文档归档.md', ISSUE_TITLE = '【自动】文档体量超软线';
// sizes: { 文件: 字节 }, budgets: { 文件: 上限 } → { over: [...], near: [...], missing: [...] }（脚本数 / 工作流数的件数检查仍用它）
export function check(sizes, budgets) {
  const over = [], near = [], missing = [];
  for (const [f, max] of Object.entries(budgets)) {
    if (!(f in sizes)) { missing.push(f); continue }
    if (sizes[f] > max) over.push({ f, size: sizes[f], max });
    else if (sizes[f] > max * 0.9) near.push({ f, size: sizes[f], max });
  }
  return { over, near, missing };
}
// E0/M1（#523）：开工必读字节 = CLAUDE.md + AGENTS.md + 各技能入口（SKILL.md）；sizes 为 { 文件: 字节 }，返回 { total, rows }（rows 按大小降序）
export function m1(sizes) {
  const rows = Object.entries(sizes).map(([f, size]) => ({ f, size })).sort((a, b) => b.size - a.size || (a.f < b.f ? -1 : 1));
  return { total: rows.reduce((t, r) => t + r.size, 0), rows };
}
// 闸门：base = { 文件: 基线字节 }（origin/main）或 null（没有基线 = 绝对模式，一律算「变大」）。返回 { block, warn, missing }
export function gate(spec, sizes, base, m1Total = 0, m1Base = 0) {
  const hf = spec.hard_factor || 1.15, block = [], warn = [], missing = [];
  const grew = (f, sz) => !base || sz > (base[f] ?? 0);
  const hit = (f, size, max, kind) => { const o = { f, size, max, kind }; (grew(f, size) ? block : warn).push(o) };
  for (const [f, cap] of Object.entries(spec.hot || {})) { if (!(f in sizes)) missing.push(f); else if (sizes[f] > cap) hit(f, sizes[f], cap, '热档上限') }
  for (const [f, soft] of Object.entries(spec.warm || {})) {
    if (!(f in sizes)) { missing.push(f); continue }
    const hard = Math.floor(soft * hf);
    if (sizes[f] > hard) hit(f, sizes[f], hard, '温档硬线');
  }
  for (const f of spec.cold || []) if (!(f in sizes)) missing.push(f);
  const M = spec.m1;
  if (M && m1Total) {
    const g = !base || m1Total > m1Base;
    if (m1Total > M.hard) (g ? block : warn).push({ f: 'M1', size: m1Total, max: M.hard, kind: 'M1 硬线' });
  }
  return { block, warn, missing };
}
// 绝对状态（不看基线）：谁现在超了软线 / 热档上限；每周 Issue 全用，--brief 只取 hard 的；空 = 没事
export function status(spec, sizes, m1Total = 0) {
  const out = [], hf = spec.hard_factor || 1.15;
  for (const [f, cap] of Object.entries(spec.hot || {})) if (sizes[f] > cap) out.push({ f, size: sizes[f], max: cap, hard: true });
  for (const [f, soft] of Object.entries(spec.warm || {})) if (sizes[f] > soft) out.push({ f, size: sizes[f], max: soft, hard: sizes[f] > Math.floor(soft * hf) });
  if (spec.m1 && m1Total > spec.m1.soft) out.push({ f: 'M1', size: m1Total, max: spec.m1.soft, hard: m1Total > spec.m1.hard });
  return out;
}
// Markdown 分节：标题行（代码块内的 # 不算）→ [{ title, level, start, end }]，end 为不含的行号，父节包含子节
export function sections(md) {
  const L = md.split('\n'), hs = []; let fence = false;
  L.forEach((l, i) => { if (/^\s*```/.test(l)) { fence = !fence; return } const m = !fence && /^(#{1,6})\s+(.*\S)\s*$/.exec(l); if (m) hs.push({ title: m[2], level: m[1].length, start: i }) });
  return hs.map((h, k) => { let e = L.length; for (let j = k + 1; j < hs.length; j++) if (hs[j].level <= h.level) { e = hs[j].start; break } return { ...h, end: e } });
}
// 搬一节：整节（含子节）原样移走，原处保留标题 + 一行指针；找不到 / 已是指针 → null。纯函数，不碰文件
export function spill(md, heading, dest) {
  const L = md.split('\n'), ss = sections(md), s = ss.find(x => x.title === heading) || ss.find(x => x.title.includes(heading));
  if (!s || /^> 已归档/.test(L[s.start + 1] || '')) return null;
  const moved = L.slice(s.start, s.end).join('\n').replace(/\n+$/, '\n');
  const rest = [...L.slice(0, s.start + 1), `> 已归档：本节原文在 ${dest}（搜「${s.title}」）；规则没变，要看细节再读。`, '', ...L.slice(s.end)].join('\n');
  return { rest, moved, title: s.title };
}
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }) } catch { return null } };
const sizeAt = (ref, f) => { const o = git('cat-file', '-s', `${ref}:${f}`); return o === null ? 0 : Number(o) };
const m1Files = ref => { const sk = ref ? (git('ls-tree', '-r', '--name-only', ref, '.claude/skills') || '').split('\n') : (() => { try { return fs.readdirSync(path.join(ROOT, '.claude/skills')).map(d => `.claude/skills/${d}/SKILL.md`) } catch { return [] } })(); return ['CLAUDE.md', 'AGENTS.md', ...sk.filter(x => /SKILL\.md$/.test(x))] };
const fsize = f => { try { return fs.statSync(path.join(ROOT, f)).size } catch { return undefined } };
// 候选：最久没动的节先搬（git blame 取节内最新改动时间），累计够用就停；附被别处引用的文件数（>0 搬完要看一眼）
function plan(spec, f, size) {
  const need = size - (spec.warm?.[f] ?? spec.hot?.[f] ?? size), md = fs.readFileSync(path.join(ROOT, f), 'utf8'), L = md.split('\n');
  const times = []; for (const l of (git('blame', '--line-porcelain', '--', f) || '').split('\n')) { const m = /^author-time (\d+)/.exec(l); if (m) times.push(+m[1]) }
  const cs = sections(md).filter(s => s.level > 1 && !/^> 已归档/.test(L[s.start + 1] || '')).map(s => {
    const bytes = Buffer.byteLength(L.slice(s.start, s.end).join('\n')), t = Math.max(0, ...times.slice(s.start, s.end));
    const num = (/^\d+/.exec(s.title) || [])[0], base = path.basename(f);   // 只算「同一行既有文档名、又有本节标题或 §章节号」的文件，通用标题（如「来源」）不会误报
    const refs = (git('grep', '-n', '-F', '--', base) || '').split('\n').filter(l => l && !l.startsWith(f + ':') && !l.startsWith(ARCHIVE + ':') && (l.includes(s.title) || (num && new RegExp('§\\s*' + num + '(?!\\d)').test(l)))).map(l => l.split(':')[0]).filter((x, i, a) => a.indexOf(x) === i).length;
    return { title: s.title, bytes, t, refs };
  }).filter(c => c.bytes >= 300).sort((a, b) => a.t - b.t || b.bytes - a.bytes);
  const pick = []; let got = 0; for (const c of cs) { if (got >= need && pick.length) break; pick.push(c); got += c.bytes }
  return { need, pick };
}
const planLines = (spec, f, size) => { const { need, pick } = plan(spec, f, size); return [`${f}：${size} 字节，超软线 ${need} 字节` + (pick.length ? '，建议搬：' : '（没有 ≥300 字节的可搬节，才考虑精简措辞）'), ...pick.map(c => `  - 「${c.title}」${c.bytes} 字节${c.refs ? `，别处有 ${c.refs} 个文件提到它（搬完 git grep 看一眼）` : ''}：node tools/doc_budget.mjs --spill "${f}" "${c.title}"`)] };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  { const bad = process.argv.slice(2).find(a => !/^([^-].*|--(list|m1|counts|brief|weekly|spill-plan|spill|base=.+))$/.test(a)); if (bad !== undefined) { console.error(`❌ 不认识的参数：${bad}（旗标只有 --list --m1 --counts --base= --brief --weekly --spill-plan --spill）。没有写任何东西。`); process.exit(2) } }   // 01-02：认不出就停，不当默认动作往下走；守卫 unit/tool_args
  const A = process.argv.slice(2), has = x => A.includes(x), spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/spec/doc_budget.json'), 'utf8'));
  const files = [...Object.keys(spec.hot || {}), ...Object.keys(spec.warm || {}), ...(spec.cold || [])], sizes = {};
  for (const f of files) { const s = fsize(f); if (s !== undefined) sizes[f] = s }
  const ms = {}; for (const f of m1Files()) { const s = fsize(f); if (s !== undefined) ms[f] = s }
  const M = m1(ms);
  const doSpill = i => { const f = A[i + 1], h = A[i + 2]; if (!f || !h) { console.log('用法：node tools/doc_budget.mjs --spill <文件> "<标题>"'); process.exit(2) }
    const p = path.join(ROOT, f), r = spill(fs.readFileSync(p, 'utf8'), h, ARCHIVE); if (!r) { console.log(`❌ ${f} 里找不到可搬的「${h}」（标题不对，或已经是指针）`); process.exit(1) }
    const ap = path.join(ROOT, ARCHIVE), old = fs.existsSync(ap) ? fs.readFileSync(ap, 'utf8').replace(/\n*$/, '\n\n') : '# 文档归档（冷档）：从核心文档搬出的整节原文，只许 grep，不通读\n\n';
    fs.writeFileSync(ap, `${old}<!-- 来自 ${f} · ${new Date().toISOString().slice(0, 10)} -->\n${r.moved}\n`); fs.writeFileSync(p, r.rest);
    console.log(`✅ 已把「${r.title}」从 ${f} 搬到 ${ARCHIVE}（${Buffer.byteLength(r.moved)} 字节）；${f} 现 ${fs.statSync(p).size} 字节。提交前 git grep -F "${r.title}" 看别处有没有按章节号引用`) };
  if (has('--spill')) { doSpill(A.indexOf('--spill')); process.exit(0) }
  if (has('--spill-plan')) { const only = A[A.indexOf('--spill-plan') + 1]; const st = status(spec, sizes, M.total).filter(x => x.f !== 'M1' && (!only || only.startsWith('--') || x.f === only)); st.forEach(x => planLines(spec, x.f, x.size).forEach(l => console.log(l))); if (!st.length) console.log('没有超软线的文档，不用搬'); process.exit(0) }
  if (has('--brief')) { const st = status(spec, sizes, M.total).filter(x => x.hard); if (st.length) console.log(`📚 文档体量超硬线：${st.map(x => `${x.f} ${x.size} 字节`).join('、')}。搬不删、一条命令：node tools/doc_budget.mjs --spill-plan（M1 ${M.total}/目标 ${spec.m1?.target ?? '-'}）`); process.exit(0) }
  if (has('--weekly')) {   // 每周一（metrics.yml）：有事开 / 更新一个 Issue（按标题去重），没事且有旧的就关掉；摘要页写 M1 趋势
    const st = status(spec, sizes, M.total), sum = `M1 开工必读 ${M.total} 字节（软线 ${spec.m1?.soft}，目标 ${spec.m1?.target}）`;
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 文档体量\n${sum}；超软线 ${st.length} 项\n`);
    const gh = (...a) => { try { return execFileSync('gh', a, { cwd: ROOT, encoding: 'utf8' }).trim() } catch (e) { console.log('gh 失败：' + String(e.message).split('\n')[0]); return null } };
    const n = gh('issue', 'list', '--state', 'open', '--search', `${ISSUE_TITLE} in:title`, '--json', 'number', '--jq', '.[0].number');
    if (!st.length) { console.log('doc_budget weekly：都在软线内。' + sum); if (n) gh('issue', 'close', n, '--comment', '已回到软线内，自动关闭。' + sum); process.exit(0) }
    const body = [`${sum}。以下超过软线（软线内不影响任何提交；硬线才拦「变大」的提交）：`, '', ...st.flatMap(x => x.f === 'M1' ? [`- M1 现 ${x.size}，软线 ${x.max}：看 \`node tools/doc_budget.mjs --m1\` 里最大的技能入口，把细则拆到按需读的引用文件`] : planLines(spec, x.f, x.size).map((l, i) => i ? l : `- ${l}`)), '', '处理：每周集中搬一次，平时提交和 `handoff_check --brief` 不提示软线；搬完回到软线内，下周一本 Issue 自动关闭。ADR 0020。'].join('\n');
    const f = '/tmp/doc_budget_issue.md'; fs.writeFileSync(f, body);
    if (n) gh('issue', 'edit', n, '--body-file', f); else gh('issue', 'create', '--title', `${ISSUE_TITLE}（${st.length} 项）`, '--body-file', f);
    console.log(body); process.exit(0)
  }
  // 闸门：基线 = --base=<ref>，默认 origin/main，再退 HEAD，都没有 = 绝对模式
  const ref = (A.find(x => x.startsWith('--base=')) || '').slice(7) || ['origin/main', 'HEAD'].find(r => git('rev-parse', '--verify', '-q', r) !== null), base = {}, mb = {};
  if (ref) { for (const f of files) base[f] = sizeAt(ref, f); for (const f of m1Files(ref)) mb[f] = sizeAt(ref, f) }
  const g = gate(spec, sizes, ref ? base : null, M.total, ref ? m1(mb).total : 0);
  if (has('--m1')) { M.rows.forEach(x => console.log(String(x.size).padStart(7), x.f)); console.log(`M1 开工必读字节：${M.total}（${M.rows.length} 个文件，CLAUDE.md + AGENTS.md + 技能入口；软线 ${spec.m1?.soft}，目标 ${spec.m1?.target}）`) }
  if (has('--list')) for (const f of files) console.log(String(sizes[f] ?? '缺').padStart(7), '/', String(spec.hot?.[f] ?? spec.warm?.[f] ?? '冷档').padEnd(7), f);
  const hint = f => f === 'M1' ? '把技能入口的细则拆到按需读的引用文件' : `搬不删：node tools/doc_budget.mjs --spill-plan ${f}`;
  g.block.forEach(o => console.log(`❌ ${o.f} 已 ${o.size} 字节，超过${o.kind} ${o.max} 且比 ${ref || '基线'} 大：${hint(o.f)}（不是调高上限，更不要靠删规则）`));
  g.missing.forEach(f => console.log(`❌ 预算里的 ${f} 不存在（改名或删除后同步改 tests/spec/doc_budget.json）`));
  g.warn.forEach(o => console.log(`⚠ ${o.f} ${o.size}/${o.max}（${o.kind}）：已超线但没变大，不拦；${hint(o.f)}`));
  // 11-13（ADR 0012）：流程件数也有上限，只降不升——新增一个脚本 / 工作流，先删一个
  const cnt = spec.counts || {}, cs = {};
  for (const [k, v] of Object.entries(cnt)) { try { cs[k] = fs.readdirSync(path.join(ROOT, v.dir)).filter(n => new RegExp(v.ext).test(n)).length } catch { cs[k] = 0 } }
  const cr = check(cs, Object.fromEntries(Object.entries(cnt).map(([k, v]) => [k, v.max])));
  cr.over.forEach(o => { console.log(`❌ ${o.f} 现有 ${o.size} 个，超过上限 ${o.max}：新增一个先删一个（上限只降不升）`); g.block.push(o) });
  if (has('--counts')) { console.log('余量：' + Object.entries(cnt).map(([k, v]) => `${k} ${cs[k]}/${v.max}`).join('、') + (Object.entries(cnt).some(([k, v]) => cs[k] >= v.max) ? '（已满：新增前先并入现有文件，见 ADR 0012）' : '')); process.exit(0) }   // #410 试点 ⑥：开分支时就知道还能不能加新脚本 / 工作流
  console.log(`doc_budget: ${files.length} 份文档, ${g.block.length} 份超预算, ${g.missing.length} 份缺失, ${g.warn.length} 份接近上限${g.block.length || g.missing.length ? ' [nbq:block:doc_budget]' : ''}`);
  process.exit(g.block.length || g.missing.length ? 1 : 0);
}
