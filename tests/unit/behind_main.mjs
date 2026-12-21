// 分支落后 main 的一句话（tools/lib/behind_main.mjs）：没落后 / 落后并列出缺的 PR / 超过 8 个截断 / 标题里没有 PR 号
import { behindLine } from '../../tools/lib/behind_main.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
T('没落后 → 已含最新 main', /已含最新 main/.test(behindLine(0, [])));
T('落后 2 个：列出 PR 号并给修法', (s => /落后 main 2 个提交/.test(s) && /#693 #695/.test(s) && /sync_main\.sh/.test(s))(behindLine(2, ['发布页工具条 (#693)', '照片卡片横排 (#695)'])));
T('同一个 PR 的多个提交只列一次', (s => (s.match(/#693/g) || []).length === 1)(behindLine(2, ['a (#693)', 'b (#693)'])));
T('标题里没有 PR 号 → 只说落后个数，不编号', (s => /落后 main 1 个提交，预览里看不到（修/.test(s))(behindLine(1, ['直接推 main 的小修'])));
T('超过 8 个 PR → 截断并加「等」', (s => /等（修/.test(s) && !/#9\b/.test(s))(behindLine(9, Array.from({ length: 9 }, (_, i) => `x (#${i + 1})`))));
T('Ready 等待中落后：说「不要同步」，不给修法命令当默认动作', (s => /不要为追 main 去同步/.test(s) && /作废/.test(s) && !/⚠️/.test(s))(behindLine(3, ['a (#1)'], true)));
T('Ready 但没落后：照旧说已含最新', /已含最新 main/.test(behindLine(0, [], true)));
T('草稿落后：照旧给修法', /（修：bash tools\/sync_main\.sh）/.test(behindLine(3, ['a (#1)'], false)));
console.log(`behind_main: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
