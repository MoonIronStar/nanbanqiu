// #906 第 5 项：`typeof 名字==='function'` 引用的名字改名漏改时，整段功能静默失效（#900 改名后 #902 的浮层收起）。
// 要求：名字在 src/ 某个脚本里有定义（两端共用代码引用某一端独有的函数是正常的，所以查全部 src），或是浏览器自带的。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const PLATFORM = new Set(['AbortController', 'ErrorEvent', 'MutationObserver', 'ResizeObserver', 'dispatchEvent', 'setTimeout']);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
export function missing(sources) {
  const all = sources.join('\n'), used = new Set();
  for (const m of all.matchAll(/typeof\s+([A-Za-z_$][\w$]*)\s*(?:===?|!==?)\s*'function'/g)) used.add(m[1]);
  const esc = n => n.replace(/\$/g, '\\$');
  return { used: used.size, miss: [...used].filter(n => !PLATFORM.has(n) && !new RegExp(`(function\\s*\\*?\\s+${esc(n)}(?![\\w$])|(?:const|let|var)\\s+(?:[^;\\n]*?,\\s*)?${esc(n)}\\s*=|window\\.${esc(n)}\\s*=|(?:^|[;{},\\s])${esc(n)}\\s*=\\s*(?:async\\s*)?(?:function|\\()|[{(,]\\s*${esc(n)}\\s*[,)}])`, 'm').test(all)) };
}
const r = missing(walk(path.join(DIR, 'src')).map(f => fs.readFileSync(f, 'utf8')));
T('扫到了引用（正则没失效）', r.used > 50, r.used);
T('typeof 引用的函数在 src 里都有定义', r.miss.length === 0, r.miss);
T('自测：改名漏改会红', missing(["function a2(){} if(typeof a1==='function')a1()"]).miss.join() === 'a1');
T('自测：有定义不红', missing(["function a1(){} if(typeof a1==='function')a1()", "const b=()=>1; typeof b==='function'"]).miss.length === 0);
console.log(`typeof_fn_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
