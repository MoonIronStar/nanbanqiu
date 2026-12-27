// 分支落后 main 的一句话（tools/lib/behind_main.mjs）：没落后 / 落后并列出缺的 PR / 超过 8 个截断 / 标题里没有 PR 号
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { behindLine } from '../../tools/lib/behind_main.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
T('没落后 → 已含最新 main', /已含最新 main/.test(behindLine(0, [])));
T('落后 2 个：列出 PR 号并给修法', (s => /落后 main 2 个提交/.test(s) && /#693 #695/.test(s) && /sync_main\.sh/.test(s))(behindLine(2, ['发布页工具条 (#693)', '照片卡片横排 (#695)'])));
T('同一个 PR 的多个提交只列一次', (s => (s.match(/#693/g) || []).length === 1)(behindLine(2, ['a (#693)', 'b (#693)'])));
T('标题里没有 PR 号 → 只说落后个数，不编号', (s => /落后 main 1 个提交，预览里看不到（修/.test(s))(behindLine(1, ['直接推 main 的小修'])));
T('超过 8 个 PR → 截断并加「等」', (s => /等（修/.test(s) && !/#9\b/.test(s))(behindLine(9, Array.from({ length: 9 }, (_, i) => `x (#${i + 1})`))));
T('Ready 等待中落后：说「不要同步」，不给修法命令当默认动作', (s => /不要为追 main 去同步/.test(s) && /作废/.test(s) && !/⚠️/.test(s))(behindLine(3, ['a (#1)'], true)));
T('Ready 但没落后：照旧说已含最新', /已含最新 main/.test(behindLine(0, [], true)));
T('草稿落后：照旧给修法', /（修：bash tools\/sync_main\.sh --always）/.test(behindLine(3, ['a (#1)'], false)));
// #1362：手拼 file:// 在中文 / 空格路径下永远不相等，脚本静默退出 0
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), '南伴球 copy '));
  try { fs.copyFileSync(path.join(ROOT, 'tools/lib/behind_main.mjs'), path.join(d, 'behind_main.mjs'));
    const out = execFileSync(process.execPath, [path.join(d, 'behind_main.mjs'), '0', '-'], { encoding: 'utf8' });
    T('中文 / 空格路径下直接运行有输出', /已含最新 main/.test(out), out);
  } finally { fs.rmSync(d, { recursive: true, force: true }) } }
{ const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' || e.name === 'reports' ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : /\.[cm]?js$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const bad = ['tools', 'tests'].flatMap(x => walk(path.join(ROOT, x))).filter(f => fs.readFileSync(f, 'utf8').includes('`file://' + '${process.argv'));
  T('tools/、tests/ 里没有手拼的 file:// 直接运行判断（用 pathToFileURL）', bad.length === 0, bad.map(f => path.relative(ROOT, f))); }
console.log(`behind_main: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
