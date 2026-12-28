// 发布时删掉页面内联脚本的注释（ADR 0040，#2071）：只给 tools/site.mjs 用，src/ 和本地拼出的 HTML 不变。
//   注释位置由解析器（acorn）给出，不用正则：字符串、模板、正则字面量里都有 // 和 /*。
//   注释里的换行留着 → 行号不变，client_errors 仍能对回源码。删完再解析一次，语法树不一样就用原文。
import { createRequire } from 'node:module';
const O = { ecmaVersion: 'latest', sourceType: 'script' };
export const loadAcorn = () => { try { return createRequire(import.meta.url)('acorn') } catch { return null } };   // 走 require：测试环境的依赖在 NODE_PATH 里

/** 两棵语法树除了位置以外一样 */
export function sameTree(a, b) {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Object.is(a, b);
  if (a instanceof RegExp) return String(a) === String(b);
  const ks = Object.keys(a).filter(k => k !== 'start' && k !== 'end');
  return ks.length === Object.keys(b).filter(k => k !== 'start' && k !== 'end').length && ks.every(k => k in b && sameTree(a[k], b[k]));
}

/** 一段脚本去掉注释；解析不了或语法树变了就抛错 */
export function stripJs(code, acorn) {
  const cs = [], tree = acorn.parse(code, { ...O, onComment: cs }); let out = '', at = 0;
  for (const c of cs) { out += code.slice(at, c.start) + (code.slice(c.start, c.end).replace(/[^\n]/g, '') || ' '); at = c.end }
  out += code.slice(at);
  if (!sameTree(tree, acorn.parse(out, O))) throw new Error('删注释后语法树变了');
  return out;
}

/** 整页：只处理没有 src、没写别的 type 的 <script>；哪段不行就保留哪段的原文，并交给 warn */
export function stripHtml(html, acorn, warn = console.warn) {
  return html.replace(/(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi, (all, open, attrs, code, close) => {
    if (/\bsrc\s*=|\btype\s*=/i.test(attrs)) return all;
    try { return open + stripJs(code, acorn) + close } catch (e) { warn('⚠️ 有一段脚本没删注释，按原文发布：' + e.message); return all }
  });
}
