// 静态守卫（#1280）：前台测试不许把 page.settle 改写成自己的实现（多半是纯睡眠）——公共版会等在途接口请求，改写后慢一点就红。
//   要等某个条件用 page.until；一定要固定等（要看「请求还在路上」的画面）直接写 waitForTimeout。
//   不拦固定等待本身：两百多处里大多是合法的（动画、要看中间态），按行判断误报太多。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const d = path.join(DIR, 'tests', 'frontend'), bad = [];
for (const f of fs.readdirSync(d).filter(f => f.endsWith('.js'))) fs.readFileSync(path.join(d, f), 'utf8').split('\n').forEach((l, i) => { if (/\.settle\s*=(?![=>])/.test(l)) bad.push(f + ':' + (i + 1)) });
if (bad.length) console.log('FAIL 前台测试改写了 settle（用 page.until / waitForTimeout）：' + bad.join(' '));
console.log(`settle_guard: ${bad.length ? 0 : 1} passed, ${bad.length ? 1 : 0} failed`); process.exit(bad.length ? 1 : 0);
