#!/usr/bin/env node
// 纯海报 PR 的唯一检查（CI posters 任务，也可本地跑）：node marketing/check_manifest.mjs
// 只看文件对不对得上：posters.json ↔ posters/pNN_slug.py ↔ img / thumb（尺寸按 size 预设）；元素库登记表 ↔ 文件。和 tests/frontend/site.js 的物料项同一套规则，不装依赖、不开浏览器。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const M = path.dirname(fileURLToPath(import.meta.url)), errs = [];
const SZ = { '4:5': [1080, 1350], '3:4': [1080, 1440], '2:3': [1080, 1620], '9:16': [1080, 1920], '2.35:1': [1080, 460] };   // 同 marketing/lib.py SIZES
const list = JSON.parse(fs.readFileSync(path.join(M, 'posters.json'), 'utf8'));
const nn = p => String(p.id).padStart(2, '0');
const want = list.map(p => `p${nn(p)}_${p.slug.replace(/-/g, '_')}.py`), have = fs.readdirSync(path.join(M, 'posters')).filter(f => /^p\d+_.*\.py$/.test(f));
for (const f of have.filter(f => !want.includes(f))) errs.push(`posters/${f} 没登记进 posters.json`);
for (const f of want.filter(f => !have.includes(f))) errs.push(`posters.json 里有、源文件缺：posters/${f}`);
if (new Set(list.map(p => p.id)).size !== list.length) errs.push('posters.json 编号重复');
const dim = f => { const x = fs.readFileSync(f); return x.slice(0, 4).toString() === 'RIFF' && x.slice(8, 12).toString() === 'WEBP' ? [x.readUInt16LE(26) & 0x3fff, x.readUInt16LE(28) & 0x3fff] : null };
for (const p of list) {
  if (!(p.lines?.length && p.concept && p.use && p.title)) errs.push(`${nn(p)}：缺文案 / 创意 / 用途 / 标题`);
  const s = SZ[p.size || '4:5'];
  if (!s) { errs.push(`${nn(p)}：不认识的尺寸 ${p.size}`); continue }
  for (const [d, w, h] of [['img', s[0], s[1]], ['thumb', 360, Math.round(360 * s[1] / s[0])]]) {
    const rel = `${d}/${nn(p)}-${p.slug}.webp`, f = path.join(M, rel);
    if (!fs.existsSync(f)) { errs.push(`缺图：${rel}`); continue }
    const g = dim(f);
    if (!g || g[0] !== w || g[1] !== h) errs.push(`${rel} 应为 ${w}×${h} 的 webp，实际 ${g ? g.join('×') : '不是 webp'}`);
  }
}
// 元素库登记表（elements/README.md，el.py 和物料页都读它）：编号不重复、指向的文件 / 函数存在、标志与头像矢量都登记了
const reg = fs.readFileSync(path.join(M, 'elements', 'README.md'), 'utf8');
const rows = [...reg.matchAll(/^\| \*\*([A-Z]-\d\d(?:-v\d+)?)\*\* \| .+? \| `(.+?)` \| .+? \| .+? \|$/gm)].map(m => ({ id: m[1], ref: m[2] }));
if (!rows.length || rows.length !== (reg.match(/^\| \*\*/gm) || []).length) errs.push('元素库：有行没读出来（要 5 栏：**编号** | 名称 | `文件或函数` | 规则 | 出处，格子里别用竖线）');
for (const { id, ref } of rows) {
  if (rows.filter(r => r.id === id).length > 1) errs.push(`元素库编号重复：${id}`);
  if (ref.includes('/')) { if (!fs.existsSync(path.join(M, ref))) errs.push(`元素库 ${id}：文件不存在 ${ref}`); continue }
  const parts = ref.split('.'), fn = parts.pop(), f = path.join(M, ...parts) + '.py';
  if (!fs.existsSync(f) || !new RegExp(`^def ${fn}\\(`, 'm').test(fs.readFileSync(f, 'utf8'))) errs.push(`元素库 ${id}：找不到函数 ${ref}`);
}
const shots = fs.readdirSync(path.join(M, 'elements'));
for (const { id, ref } of rows) if (!/\.(svg|webp)$/.test(ref) && !shots.some(f => f === `${id}.webp` || (f.startsWith(id[0] + '-') && f.endsWith('.webp') && !/^[A-Z]-\d\d/.test(f)))) errs.push(`元素库 ${id}：缺预览图 elements/${id}.webp`);
for (const d of ['logos', 'avatar']) for (const f of fs.readdirSync(path.join(M, d)).filter(f => f.endsWith('.svg'))) if (!rows.some(r => r.ref === `${d}/${f}`)) errs.push(`${d}/${f} 没登记进元素库（elements/README.md 加一行）`);
// 公共网球场海报（wallmap/海报索引.md，find.py 读它）：编号不重复、缩略图都在、没有漏登记的缩略图
{
  const W = path.join(M, 'wallmap'), refs = [...fs.readFileSync(path.join(W, '海报索引.md'), 'utf8').matchAll(/!\[\]\(索引图\/([^)]+)\)/g)].map(m => m[1]), dir = fs.readdirSync(path.join(W, '索引图'));
  for (const f of new Set(refs)) { if (!dir.includes(f)) errs.push(`海报索引：缺图 wallmap/索引图/${f}`); if (refs.filter(x => x === f).length > 1) errs.push(`海报索引：${f} 登记了两次`) }
  for (const f of dir) if (!refs.includes(f)) errs.push(`海报索引：wallmap/索引图/${f} 没登记`);
}
// 推广稿编号（topics/xhs-*/topic.json，promo.py 查询）：编号全局唯一、格式 <活动>-<版本>-<序>、状态在表里、图 / 缩略图 / 高清版都在
const ST = ['定稿', '主推', '推荐留', '备选', '待改', '上一版', '早期稿', '停用'], seen = new Set(); let promos = 0;
for (const d of fs.readdirSync(path.join(M, 'topics')).filter(d => d.startsWith('xhs-'))) {
  for (const it of JSON.parse(fs.readFileSync(path.join(M, 'topics', d, 'topic.json'), 'utf8')).items || []) {
    promos++; const c = it.code || '(无编号)';
    if (!/^[A-Z]{2,4}-[A-Za-z0-9]+(-[A-Za-z0-9]+)?$/.test(c)) errs.push(`推广稿 ${d}/${it.f}：编号 ${c} 不合格式（<活动>-<版本>-<序>）`);
    if (seen.has(c)) errs.push(`推广稿编号重复：${c}`); seen.add(c);
    if (!ST.includes(it.status)) errs.push(`推广稿 ${c}：状态「${it.status}」不在 ${ST.join('/')} 里`);
    for (const f of [it.f, `thumb/${it.f}`]) if (!fs.existsSync(path.join(M, 'topics', d, f))) errs.push(`推广稿 ${c}：缺图 topics/${d}/${f}`);
    if (it.hires && !fs.existsSync(path.join(M, it.hires))) errs.push(`推广稿 ${c}：缺高清版 ${it.hires}`);
  }
}
if (errs.length) { console.error(errs.map(e => '❌ ' + e).join('\n')); process.exit(1) }
console.log(`✅ 海报文件一致：${list.length} 张，元素库 ${rows.length} 个，推广稿 ${promos} 张`);
