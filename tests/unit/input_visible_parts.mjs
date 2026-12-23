// #1743：frontend/input_visible 分两份并行跑。守：两份都注册、分法是 1/2 + 2/2、两臂（@aria）都在表里——少注册一份 = 一半输入框静悄悄不测。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const parts = src => [...src.matchAll(/add\('frontend', '(frontend\/input_visible[\w]*)'.*?NBQ_IV_PART: '(\d\/\d)'/g)].map(m => [m[1], m[2]]);
const ok = src => JSON.stringify(parts(src)) === JSON.stringify([['frontend/input_visible', '1/2'], ['frontend/input_visible_2', '2/2']]);
const RUN = rd('tests/run_all.mjs'), aria = JSON.parse(rd('tests/spec/kb_two_arm.json')).aria;
T('run_all 注册了 1/2 和 2/2 两份', ok(RUN), parts(RUN));
T('两份都进 aria 臂', ['frontend/input_visible', 'frontend/input_visible_2'].every(id => aria.includes(id)), aria);
T('自测红：删掉第 2 份', !ok(RUN.split('\n').filter(l => !l.includes("'frontend/input_visible_2'")).join('\n')));
T('自测红：两份写成同一半', !ok(RUN.replace("NBQ_IV_PART: '2/2'", "NBQ_IV_PART: '1/2'")));
console.log(`input_visible_parts: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
