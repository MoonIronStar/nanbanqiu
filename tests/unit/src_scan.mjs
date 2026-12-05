// tests/lib/src_scan.mjs 的单元测试（Issue #951）：共用扫描工具写错 = 所有静态守卫一起变瞎，所以它自己要有「会红」的自测。
import fs from 'fs'; import os from 'os'; import path from 'path';
import { blank, argsOf, firstArg, norm, ctxAt, findCalls, srcJsFiles } from '../lib/src_scan.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };

// blank：盖掉注释，长度与换行位置不变（登记键、位置都靠它）
T('blank：行注释 / 块注释 / 跨行块注释被盖掉，长度不变', ['a(); // x()', '/* a() */ b()', 'a;\n/*\n a()\n*/\nb'].every(s => blank(s).length === s.length && !/a\(\)/.test(blank(s).replace('a();', ''))));
T('blank：多行文本里列 0 的 // 注释也盖掉（不能只认整段开头）；行内 a//b 仍不算', blank('x=1;\n// a.go()\ny=2;\n  // b.go()\nz') === 'x=1;\n' + ' '.repeat(9) + '\ny=2;\n' + ' '.repeat(11) + '\nz' && blank('x\na//b') === 'x\na//b');
T('blank：换行数不变（行号相关的报错位置不漂）', blank('a\n/*\n\n*/\nb // c\nd').split('\n').length === 6);
T('blank：字符串里的 // 不当注释（https://、协议头）', blank('u="https://x/y";f()') === 'u="https://x/y";f()');
T('blank：注释在行首 / 空白 / ; { } ( ) , 后才算；a//b、https://、"//cdn" 不算', blank('a//b') === 'a//b' && blank('a //b') === 'a    ' && blank('x;//c') === 'x;   ' && blank('if(a){//c\nb') === 'if(a){   \nb' && blank('f("//cdn/x")') === 'f("//cdn/x")' && blank('f(`//c`)') === 'f(`//c`)');
// argsOf：括号配对
T('argsOf：简单 / 空参数', argsOf('f(a,b)', 2) === 'a,b' && argsOf('f()', 2) === '');
T('argsOf：嵌套括号', argsOf('f(g(1,(2)),3)x', 2) === 'g(1,(2)),3');
T('argsOf：字符串里的括号不算（单 / 双 / 模板，含转义）', argsOf("f('a)b',\"c)\",`d)`)x", 2) === "'a)b',\"c)\",`d)`" && argsOf("f('a\\')b')x", 2) === "'a\\')b'");
T('argsOf：没闭合时最多看 max 个字符，不死循环', argsOf('f(' + 'a'.repeat(1000), 2, 50).length === 50);
// firstArg：顶层逗号
T('firstArg：取第一个顶层参数（嵌套逗号 / 字符串 / 数组 / 对象里的逗号不算）', firstArg("'a'+id,n=>1") === "'a'+id" && firstArg('f(1,2),x') === 'f(1,2)' && firstArg("'a,b',x") === "'a,b'" && firstArg('[1,2],x') === '[1,2]' && firstArg('{a:1,b:2},x') === '{a:1,b:2}' && firstArg('only') === 'only');
// ctxAt：登记键不靠行号
T('ctxAt：前面加几行 / 换行，键不变；改到自己前 28 字符内的代码才变', (() => { const pad = 'abcdefghijklmnopqrstuvwxyz0123;q&&', mk = pre => { const s = pre + pad + 'q.focus(', at = s.indexOf('.focus('); return ctxAt(s, at, at + 7) };
  return mk('x=1;\n') === mk('\n\n\n\ny=2;\n\n') && mk('') !== ctxAt(pad.replace('q&&', 'z&&') + 'q.focus(', (pad + 'q').length, (pad + 'q.focus(').length) })());
T('norm：空白归一', norm('  a \n\t b  ') === 'a b');
// findCalls
{ const r = findCalls('a.go(1);// b.go(2)\n/* c.go(3) */\nd.go(4,(5))', [/\.go\(/g]);
  T('findCalls：注释里的不算、按位置排序、取到参数', r.hits.length === 2 && r.hits[0].args === '1' && r.hits[1].args === '4,(5)' && r.hits[0].at < r.hits[1].at, r.hits); }
T('findCalls：多个正则命中同一位置只算一次', findCalls('a.go(1)', [/\.go\(/g, /go\(/g, /\.g/g].slice(0, 2).map(r => new RegExp(r.source.replace('go\\(', 'go\\('), 'g'))).hits.length >= 1 && findCalls('a.go(1)', [/\.go\(/g, /\.go\(/g]).hits.length === 1);
T('findCalls：正则可重复使用（lastIndex 被重置）', (() => { const re = /\.go\(/g; return findCalls('a.go(1)', [re]).hits.length === 1 && findCalls('a.go(1)', [re]).hits.length === 1 })());
T('findCalls：ctx 含调用前文，供登记', findCalls('const nbqJoin=id=>nbqWrite(k)', [/nbqWrite\(/g]).hits[0].ctx === 'const nbqJoin=id=>nbqWrite(');
// srcJsFiles
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'srcscan-')); fs.mkdirSync(path.join(d, 'src/a/b'), { recursive: true }); fs.writeFileSync(path.join(d, 'src/a/b/x.js'), ''); fs.writeFileSync(path.join(d, 'src/y.js'), ''); fs.writeFileSync(path.join(d, 'src/z.css'), '');
  T('srcJsFiles：只列 .js，相对路径用 / 分隔，递归', JSON.stringify(srcJsFiles(d).sort()) === JSON.stringify(['src/a/b/x.js', 'src/y.js']), srcJsFiles(d)); fs.rmSync(d, { recursive: true, force: true }); }
console.log(`\nsrc_scan: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
