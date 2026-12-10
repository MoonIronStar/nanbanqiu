// #1212 B3：改过的浏览器测试多跑两次 + 对旧 src 跑一次（tests/lib/rerun.mjs 的纯函数部分；真跑在 run_all 末尾）。
import { pickChanged, addedAsserts, judgeOld } from '../lib/rerun.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };

const list = [{ id: 'frontend/a', suite: 'frontend', cmd: ['node', '-r', '/x/preload.js', '/repo/tests/frontend/a.js'] },
  { id: 'frontend/b', suite: 'frontend', cmd: ['node', '/repo/tests/frontend/b.js'] }, { id: 'unit/a', suite: 'unit', cmd: ['node', '/repo/tests/unit/a.mjs'] }];
const p = pickChanged(list, ['tests/frontend/a.js', 'tests/unit/a.mjs', 'src/x.js'], '/repo');
T('只挑改过的浏览器测试', p.length === 1 && p[0].t.id === 'frontend/a' && p[0].file === 'tests/frontend/a.js', p.map(x => x.t.id));

const diff = ["+++ b/tests/frontend/a.js", "+  T('新断言一', ok);", "+    T(n + '：第二条发出去了', x === 1, x);", "+  T(`场边 ${k} 与主站一致`, ok)", "-  T('删掉的', ok)", "   T('没改的', ok)", "+  const AT = f('不是断言')"].join('\n');
const names = addedAsserts(diff);
T('只取新增行里的断言名（拼接名取字面部分，模板名取最长一段）', JSON.stringify(names) === JSON.stringify(['新断言一', '：第二条发出去了', ' 与主站一致']), names);

const j = judgeOld(names, '面板：xx\nFAIL 面板时序：第二条发出去了 [1]\nFAIL 场边 --bg 与主站一致\nside: 5 passed, 2 failed', 'side: 8 passed, 0 failed');
T('没出现在 FAIL 行里的算没变红', JSON.stringify(j.notRed) === JSON.stringify(['新断言一']), j);
T('旧 src 上执行条数变少要报出来', j.skipped === 1, j);
const c = judgeOld(['甲'], 'FAIL page.click: Timeout 4000ms exceeded', 'x: 3 passed, 0 failed');
T('旧 src 上中途崩掉（没有汇总行）：条数记为不知道', c.skipped === null && c.notRed.length === 1, c);
console.log(`\nrerun_changed: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
