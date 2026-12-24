// 打包后的页面脚本能不能解析。
// 起因（#1654）：两个源文件各声明了同名的 snGo（一个 const、一个 function），
// 单个文件 node --check 都过，拼成一页后整段脚本 SyntaxError，页面上所有全局都没了。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PAGES = ['南伴球_PWA.html', '南伴球_Web.html', '南伴球_后台.html'];
let pass = 0, fail = 0; const T = (n, ok, d) => { if (ok) { pass++; console.log('PASS ' + n) } else { fail++; console.log('FAIL ' + n + (d ? '  ' + d : '')) } };
for (const f of PAGES) {
  const p = path.join(DIR, f); if (!fs.existsSync(p)) { T(f + ' 存在', false); continue }
  const h = fs.readFileSync(p, 'utf8');
  const ss = [...h.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?!module|text\/javascript)[^"]*")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.trim());
  T(f + ' 有内联脚本', ss.length > 0);
  ss.forEach((s, i) => { let err = ''; try { new Function(s) } catch (e) { err = e.message } T(f + ' 第 ' + (i + 1) + ' 段脚本能解析', !err, err) });
}
console.log(`built_syntax: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
