// tests/lib/localretry.mjs（复盘 E2，#1296）：红→绿算通过且有记录；两次红仍红；CI / 不盖戳的跑法 / 红太多 不重跑
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
import { shouldRetry, retryFailed, LIMIT } from '../lib/localretry.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
for (const [name, o, want] of [['会盖戳、红 1 项', { failed: 1, env: {}, stampable: true }, true], ['CI', { failed: 1, env: { CI: '1' }, stampable: true }, false], ['关掉', { failed: 1, env: { NBQ_NO_RETRY: '1' }, stampable: true }, false],
  ['不盖戳的跑法', { failed: 1, env: {}, stampable: false }, false], ['没有失败', { failed: 0, env: {}, stampable: true }, false], ['红太多', { failed: LIMIT + 1, env: {}, stampable: true }, false]]) T(name, shouldRetry(o) === want);
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-')), file = path.join(d, 'flaky.json');
const results = [{ id: 'a', ok: true }, { id: 'b', ok: false, why: ['超时'], fails: ['FAIL 竞态'] }, { id: 'c', ok: false, why: ['断言'] }, { id: 'd', ok: true }], ran = [];
const kept = [], flaky = await retryFailed({ keep: f => kept.push(f.id), results, list: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], file, stamp: 's', log: () => {},
  check: async t => { ran.push(t.id); results.push({ id: t.id, ok: t.id === 'b', why: t.id === 'b' ? [] : ['断言'] }) } });
T('首跑的失败行进偶发清单、重跑前先留日志', flaky[0].fails[0] === 'FAIL 竞态' && kept.join() === 'b,c', [flaky, kept]);
T('只重跑失败项、各一次', ran.join() === 'b,c', ran);
T('顺序和条数不变；红→绿算通过并标注', results.map(r => r.id).join() === 'a,b,c,d' && results[1].ok && /偶发/.test(results[1].note), results);
T('两次都红仍红', !results[2].ok);
T('偶发清单只记红→绿的', flaky.map(x => x.id).join() === 'b' && JSON.parse(fs.readFileSync(file, 'utf8')).length === 1);
{ const r2 = [{ id: 'e', ok: false, env: '', why: ['断言'] }];   // 首跑代码红、重跑撞 EMFILE → 仍是代码红（不被 run_all 判成整批环境问题、退出 2）
  await retryFailed({ results: r2, list: [{ id: 'e' }], file, stamp: 's', log: () => {}, check: async () => { r2.push({ id: 'e', ok: false, env: 'EMFILE', why: ['EMFILE'] }) } });
  T('首跑代码红、重跑资源耗尽：不标成环境问题', !r2[0].ok && !r2[0].env, r2); }
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8');
T('run_all 在盖戳之前重跑', src.indexOf('await retryFailed(') > 0 && src.indexOf('await retryFailed(') < src.indexOf('writeStamp(DIR,'));
fs.rmSync(d, { recursive: true, force: true });
console.log(`localretry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
