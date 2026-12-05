// 静态守卫共用的源码扫描小工具（Issue #951；从 tests/unit/kb_focus_guard.mjs 抽出，之后 nbq_pend_guard、kb_vv_guard 的收窄版也用它）。
// 只做「文本层」的事：去注释、找调用、括号配对取参数、生成不靠行号的登记键、列文件。不解析 JS（不是 AST），所以每个守卫都要带「扫描器漏掉什么形态」的合成自测。
import fs from 'fs'; import path from 'path';

// 注释盖掉（保持字符位置不变）：块注释可跨行；行注释（m 标志：每行开头的 // 也算，原先只认整段文本开头，列 0 的注释没盖掉）要求 // 前是行首 / 空白 / ; { } ( ) ,（真代码里 `x;// 说明`、`){// 说明` 很常见），不是 : 引号 字母，免得吃掉 "https://" 和 "//cdn"。
export const blank = t => t.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[ \t;{}(),])\/\/[^\n]*/gm, (m, p) => p + ' '.repeat(m.length - p.length));

// 参数文本：i = 开括号之后的位置，返回到配对的 ')' 之前；尊重字符串（含转义）、嵌套括号；最多看 max 个字符，防失控
export const argsOf = (t, i, max = 400) => { let d = 1, j = i, q = ''; for (; j < t.length && j < i + max; j++) { const c = t[j];
  if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue }
  if (c === '"' || c === "'" || c === '`') q = c; else if (c === '(') d++; else if (c === ')' && --d === 0) break }
  return t.slice(i, j) };

// 第一个顶层参数（按顶层逗号切）：登记键里放 key 表达式用
export const firstArg = a => { let d = 0, q = ''; for (let j = 0; j < a.length; j++) { const c = a[j];
  if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue }
  if (c === '"' || c === "'" || c === '`') q = c; else if (c === '(' || c === '[' || c === '{') d++; else if (c === ')' || c === ']' || c === '}') d--; else if (c === ',' && d === 0) return a.slice(0, j) }
  return a };

export const norm = s => s.replace(/\s+/g, ' ').trim();
// 登记键：调用前 before 个字符 + 到调用括号为止，空白归一。不含行号，别的 PR 在同一文件里加减行不会让它失效；改到这段代码本身才会（这是想要的）。
export const ctxAt = (t, at, end, before = 28) => norm(t.slice(Math.max(0, at - before), end));

// 在去注释后的文本里按若干正则找调用（正则必须带 g，且匹配到开括号为止）。同一位置只算一次。
// → { t: 去注释后的文本, hits: [{ at, end, args, ctx }] }，按位置排序
export function findCalls(text, res, before = 28) {
  const t = blank(text), seen = new Set(), hits = [];
  for (const re of res) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const at = m.index, end = at + m[0].length; if (seen.has(at)) continue; seen.add(at);
    hits.push({ at, end, args: argsOf(t, end), ctx: ctxAt(t, at, end, before) }) } }
  return { t, hits: hits.sort((x, y) => x.at - y.at) } }

// src 下全部 .js 的相对路径（用 / 分隔）；调用者自己决定排除哪些（admin 等），并应自测「排除确实存在」
export const srcJsFiles = DIR => { const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  return walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js')).map(f => path.relative(DIR, f).split(path.sep).join('/')) };
