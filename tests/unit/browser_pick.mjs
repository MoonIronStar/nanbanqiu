// 浏览器路径的挑选顺序（tests/lib/browser.js）：环境变量 > CI 固定路径 > Mac 系统 Chrome；Linux 不受影响
import fs from 'node:fs';
import browser from '../lib/browser.js';
const { chromiumPath, DEFAULT, MAC } = browser;
let ok = 0, bad = 0;
const eq = (name, got, want) => { if (got === want) ok++; else { bad++; console.log(`❌ ${name}：得到 ${got}，应为 ${want}`) } };
const has = (...l) => p => l.includes(p);
eq('设了 NBQ_CHROMIUM 就用它', chromiumPath({ NBQ_CHROMIUM: '/x' }, 'darwin', has(DEFAULT, MAC)), '/x');
eq('固定路径存在优先', chromiumPath({}, 'darwin', has(DEFAULT, MAC)), DEFAULT);
eq('Mac 没固定路径 → 系统 Chrome', chromiumPath({}, 'darwin', has(MAC)), MAC);
eq('Mac 没装 Chrome → 默认', chromiumPath({}, 'darwin', has()), DEFAULT);
eq('Linux 行为不变', chromiumPath({}, 'linux', has(MAC)), DEFAULT);
// 启动检查不能在 CI 里提前退出：那时没有失败名单，--failed 重跑会假绿
eq('启动检查只在本机做', /if \(!process\.env\.CI && [^\n]*\{\n\s*const exe = browser\.chromiumPath\(\)/.test(fs.readFileSync(new URL('../run_all.mjs', import.meta.url), 'utf8')), true);
console.log(`${ok} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
