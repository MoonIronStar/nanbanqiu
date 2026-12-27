// ci-ok 真值表（ADR 0038 §4 场景 9、「守它的测试」）：失败 / 取消 / 草稿 / 该跑没跑 → 不是 success，只改文档 → success。纯函数，不碰网络。
import { verdict, postStatus } from '../../tools/lib/ci_ok.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const run = (w, conclusion = 'success', o = {}) => ({ path: `.github/workflows/${w}.yml`, status: 'completed', conclusion, created_at: '2026-01-01T00:00:00Z', display_title: 'PR #1', ...o });
const both = (a, b) => [run('tests-fast', a), run('tests', b)];
const v = o => verdict({ draft: false, files: ['src/a.js'], runs: both(), ...o });
const is = (state, o) => v(o).state === state;
T('两套都过 → success', is('success'));
T('只改文档 → success，不看运行记录', is('success', { files: ['docs/a.md'], runs: [] }));
T('改名前是代码文件 → 要测', is('pending', { files: ['docs/a.md', 'src/old.js'], runs: [] }));
T('草稿 → failure（即使有绿的运行）', is('failure', { draft: true }) && is('failure', { draft: true, files: ['docs/a.md'] }));
T('读不到改动文件 → failure', is('failure', { files: [] }));
for (const c of ['failure', 'cancelled', 'skipped', 'timed_out']) T(`任一工作流 ${c} → failure`, is('failure', { runs: both(c, 'success') }) && is('failure', { runs: both('success', c) }));
T('缺一套运行记录 → pending', is('pending', { runs: [run('tests')] }) && is('pending', { runs: [] }));
T('进行中 → pending', is('pending', { runs: [run('tests-fast'), run('tests', null, { status: 'in_progress' })] }));
T('一套红、另一套还在跑 → failure', is('failure', { runs: [run('tests-fast', 'failure'), run('tests', null, { status: 'queued' })] }));
T('草稿时的运行（未测：草稿）和重拍基准不算数', is('pending', { runs: [run('tests-fast'), run('tests', 'success', { display_title: 'PR #1 未测：草稿 · x' })] }) && is('pending', { runs: [run('tests-fast'), run('tests', 'success', { display_title: 'tests（手动 visual-baseline）' })] }));
T('同一工作流取最新一次：旧的红、新的绿 → success；反过来 → failure', is('success', { runs: [run('tests-fast'), run('tests', 'failure'), run('tests', 'success', { created_at: '2026-01-02T00:00:00Z' })] })
  && is('failure', { runs: [run('tests-fast'), run('tests'), run('tests', 'failure', { created_at: '2026-01-02T00:00:00Z' })] }));
{
  const calls = [], gh = last => (url, ...a) => { calls.push([url, ...a]); return url.includes('/commits/') ? JSON.stringify(last) : '{}' };
  T('状态没变就不重写', postStatus('abc', 'ci-ok', 'success', 'x', gh([{ context: 'ci-ok', state: 'success', description: 'x' }])) === false && calls.length === 1);
  calls.length = 0;
  T('状态变了写一条，描述截到 140 字', postStatus('abc', 'ci-ok', 'failure', 'y'.repeat(200), gh([])) === true && calls[1].includes('context=ci-ok') && calls[1].at(-1).length === 'description='.length + 140);
}
console.log(`ci_ok: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
