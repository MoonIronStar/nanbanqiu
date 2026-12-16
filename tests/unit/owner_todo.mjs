// 所有者待办登记表（tools/lib/owner_todo.mjs，ADR 0019）：判定是纯函数，不碰网络。用 11-24 的真实事故当用例：做完的事不能再被报成待办。
import fs from 'node:fs';
import crypto from 'node:crypto'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert';
import { evaluate, render, ackTag, PROBE_RE, jobKey, loadRegistry, splitRegistry, mergeRegistry, jobPasses, daysLeft } from '../../tools/lib/owner_todo.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = Date.parse('2026-11-24T06:00:00Z'), st = (items, F) => Object.fromEntries(evaluate(items, F, NOW).map(r => [r.id, r.state]));
const reg = loadRegistry();
// ⓪ 一项一个文件（#889，免得共享清单每次合并都冲突）：拆分前后逐项相等；旧单文件冻结（有人又往里追加 = 被静默忽略，测试直接红）
const OLD = fs.readFileSync(new URL('../../docs/owner_todos.json', import.meta.url), 'utf8'), oldReg = JSON.parse(OLD);
const eq = (a, b) => { try { assert.deepStrictEqual(a, b); return true } catch { return false } };
{ const { meta, files } = splitRegistry(oldReg);
  T('拆分再合并 = 原清单（逐项、顺序都相等）', eq(mergeRegistry(meta, files), { 说明: oldReg.说明, ack_issue: oldReg.ack_issue, items: oldReg.items }));
  T('旧单文件已冻结：新增待办写 docs/owner_todos/<id>.json，别改旧文件', crypto.createHash('sha256').update(OLD).digest('hex') === '0126a88225929708da916c2db25f87082a1620908bd3256138f119aa869b793e');
  T('文件名 = <id>.json', Object.entries(files).every(([f, v]) => f === v.id + '.json'));
  T('新增项不写 seq 排最后、同样没 seq 的按 id 排（并行新增不冲突）', eq(mergeRegistry({}, { 'b.json': { id: 'b' }, 'a.json': { id: 'a' }, 'z.json': { seq: 1, id: 'z' } }).items.map(i => i.id), ['z', 'a', 'b']));
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'todos-')); fs.writeFileSync(path.join(d, '_meta.json'), '{"ack_issue":1}'); fs.writeFileSync(path.join(d, 'x.json'), '{"seq":1,"id":"x","title":"t"}'); fs.writeFileSync(path.join(d, 'note.txt'), 'ignore');
  T('loadRegistry 读目录：_meta + 每项一个文件，seq 不外露，非 json 忽略', eq(loadRegistry(new URL('file://' + d + '/')), { ack_issue: 1, items: [{ id: 'x', title: 't' }] })); }
T('真实目录：每个文件名 = id，且都带 seq 或排在最后', fs.readdirSync(new URL('../../docs/owner_todos/', import.meta.url)).filter(f => f !== '_meta.json').every(f => reg.items.some(i => f === i.id + '.json')));

// ① 登记表自身：id 唯一、needs 指向存在的 id、核对类型认识、回执 Issue 有号
const ids = reg.items.map(i => i.id);
T('id 唯一', new Set(ids).size === ids.length);
T('needs 都存在', reg.items.every(i => (i.needs || []).every(n => ids.includes(n))));
T('核对类型都认识', reg.items.every(i => !i.verify || ['pr_merged', 'migration', 'job_ok', 'probe'].includes(i.verify.kind)));
T('有回执 Issue', Number.isInteger(reg.ack_issue));

// ② 事故复现：迁移已在两库执行（db-parity 成功且含该文件）→ 不再是待办
const mig = [{ id: 'm', title: 't', verify: { kind: 'migration', file: 'a.sql' } }];
T('迁移有 parity 记录 = 已做', st(mig, { migrations: { 'a.sql': { run: 1, at: 'x' } } }).m === 'done');
T('迁移没有记录 = 待办', st(mig, { migrations: { 'a.sql': null } }).m === 'open');
T('读不到记录 = 未核对（不是待办）', st(mig, { migrations: {} }).m === 'unknown');

// ③ 手动项：没回执 = 待办；有回执 = 已做（回执优先于一切核对）
const man = [{ id: 'bucket', title: '建桶' }];
T('手动项默认待办', st(man, {}).bucket === 'open');
T('有回执 = 已做', st(man, { acks: { bucket: { at: '2026-11-24T05:00:00Z', by: 'SMG562', note: '截图' } } }).bucket === 'done');
T('回执优先于核对失败', st(mig, { acks: { m: { at: '2026-11-24T05:00:00Z' } }, migrations: { 'a.sql': null } }).m === 'done');

// ④ 前置：needs 没做完 = blocked；做完才变待办
const dep = [{ id: 'merge', title: 'm', verify: { kind: 'pr_merged', pr: 9 } }, { id: 'flag', title: 'f', needs: ['merge'] }];
T('前置没做完 = blocked', st(dep, { prs: { 9: { merged: false } } }).flag === 'blocked');
T('前置做完 = 待办', st(dep, { prs: { 9: { merged: true, at: 'x' } } }).flag === 'open');

// ⑤ 作业：最近成功 = 已做
// 11-27 假警报：backup 作业只在定时触发时才跑，push 触发的 smoke 运行里它是 skipped；不加 event 只看最近 12 次运行，main 一天几十次推送就把定时那次挤出去 → 误报「备份没成功」
{ const it = reg.items.find(x => x.id === 'backup-job-ok'); T('backup-job-ok 只认定时触发（否则被 push 运行挤出窗口误报）', it?.verify?.event === 'schedule', it?.verify) }
const job = [{ id: 'bk', title: 'b', verify: { kind: 'job_ok', workflow: 'smoke.yml', job: 'backup' } }];
T('作业成功 = 已做', st(job, { jobs: { 'smoke.yml/backup': { run: 5, at: 'x' } } }).bk === 'done');
T('作业近期没成功 = 待办', st(job, { jobs: { 'smoke.yml/backup': null } }).bk === 'open');
// 备份新鲜度监控（backup-fresh）：只认定时触发的成功，超过 maxHours 没有就亮成待办（11-23 17:00 之前定时备份一次都没触发过，手动那次不算）
const fresh = [{ id: 'bf', title: 'b', who: 'ai', verify: { kind: 'job_ok', workflow: 'smoke.yml', job: 'backup', event: 'schedule', maxHours: 26 } }];
T('jobKey 带 event', jobKey(fresh[0].verify) === 'smoke.yml/backup@schedule' && jobKey(job[0].verify) === 'smoke.yml/backup');
T('定时成功且在 26 小时内 = 已做', st(fresh, { jobs: { 'smoke.yml/backup@schedule': { run: 7, at: '2026-11-24T00:59:00Z' } } }).bf === 'done');
T('定时成功但超过 26 小时 = 待办（备份断了）', st(fresh, { jobs: { 'smoke.yml/backup@schedule': { run: 7, at: '2026-11-22T00:59:00Z' } } }).bf === 'open');
T('没有定时成功 = 待办；读不到 = 未核对', st(fresh, { jobs: { 'smoke.yml/backup@schedule': null } }).bf === 'open' && st(fresh, { jobs: {} }).bf === 'unknown');
T('手动那条不算定时（用另一个 key）', st(fresh, { jobs: { 'smoke.yml/backup': { run: 9, at: '2026-11-24T05:00:00Z' } } }).bf === 'unknown');


// ⑦ 探针：全 true = 已做；有 false = 待办（点名缺什么）；null / 读不到 = 未核对，不当待办
const pr = [{ id: 'sec', title: 's', verify: { kind: 'probe', keys: ['secret.A', 'r2.b'] } }];
T('探针全 true = 已做', st(pr, { probe: { run: 1, at: 'x', data: { 'secret.A': true, 'r2.b': true } } }).sec === 'done');
T('探针有 false = 待办', (r => r[0].state === 'open' && /secret\.A/.test(r[0].basis))(evaluate(pr, { probe: { run: 1, at: 'x', data: { 'secret.A': false, 'r2.b': true } } }, NOW)));
T('探针 null = 未核对', st(pr, { probe: { run: 1, at: 'x', data: { 'secret.A': true, 'r2.b': null } } }).sec === 'unknown');
T('没探针数据 = 未核对', st(pr, {}).sec === 'unknown');
T('回执优先于探针', st(pr, { acks: { sec: { at: '2026-11-24T05:00:00Z' } }, probe: { run: 1, at: 'x', data: { 'secret.A': false } } }).sec === 'done');

// ⑧ 日志里脚本源码也含 NBQ_PROBE（转义引号 + 命令替换）：解析必须只认真正输出的那一行
const logTxt = 'echo "NBQ_PROBE {\\"a\\":$(b X)}"\nNBQ_PROBE {"a":true}';
T('只认真输出行，不认脚本源码行', (m => m && JSON.parse(m[1]).a === true)(logTxt.match(PROBE_RE)), logTxt);

// ⑨ who：AI / 协作者做的前置不算所有者待办，单独一行
const wh = evaluate([{ id: 'a', title: 'ai 做', who: 'ai', verify: { kind: 'pr_merged', pr: 1 } }, { id: 'o', title: '所有者做' }], { prs: { 1: { merged: false } } }, NOW), wo = render(wh, { brief: true, now: NOW });
T('AI 的事不列在所有者待办里', !/⏳ a：/.test(wo) && /⏳ o：/.test(wo), wo);
T('AI 的事单独标出「在等 AI」', /不是所有者的事：a\[AI\]/.test(wo), wo);

// ⑥ 渲染：简版不列已做；未核对带提示；回执标记稳定
const out = render(evaluate([...man, ...dep], { acks: { bucket: { at: '2026-11-24T05:00:00Z' } }, prs: { 9: { merged: false } } }, NOW), { brief: true, now: NOW });
T('简版不列已做项', !/bucket/.test(out) && /merge/.test(out), out);
T('标题带核对时间与已做数', /已做 1 项/.test(out) && /2026-11-24 06:00/.test(out), out);
T('回执标记稳定', ackTag('x') === '<!-- nbq-owner-done:x -->');
// R002：待办让人在正式站开实验键盘模式（会记在手机上）时，必须写「换回」那一步；已作废的不查。
const noExit = items => items.filter(i => !i.title.startsWith('【已作废') && /nanbanqiu\.app\S*kbmode=(?!js)/.test(i.title) && !i.title.includes('换回')).map(i => i.id);
T('自测 红：正式站实验模式待办没写换回', noExit([{ id: 'x', title: '开 https://www.nanbanqiu.app/melbourne/?dbg&kbmode=aria4 看看' }]).length === 1);
T('正式站实验模式待办都写了换回', noExit(reg.items).length === 0, noExit(reg.items));
// 12-16：作业 success 但关键步骤 skipped（deploy-notify 缺密钥跳过 17 次没人发现）不能算做完
const ok = (n, c) => ({ name: n, conclusion: c });
T('作业 success、没写 step = 通过（老行为不变）', jobPasses({ conclusion: 'success', steps: [] }, {}));
T('自测 红：作业 success 但写明的步骤 skipped = 不通过', !jobPasses({ conclusion: 'success', steps: [ok('检查密钥', 'success'), ok('部署', 'skipped')] }, { step: '部署' }));
T('写明的步骤不存在 = 不通过（改了步骤名要同改登记）', !jobPasses({ conclusion: 'success', steps: [ok('别的', 'success')] }, { step: '部署' }));
T('作业 success 且步骤 success = 通过', jobPasses({ conclusion: 'success', steps: [ok('部署', 'success')] }, { step: '部署' }));
T('作业失败 = 不通过', !jobPasses({ conclusion: 'failure', steps: [ok('部署', 'success')] }, { step: '部署' }));
{ const wf = fs.readFileSync(new URL('../../.github/workflows/smoke.yml', import.meta.url), 'utf8');
  T('登记的 step 在工作流里真有这一步', reg.items.filter(i => i.verify?.kind === 'job_ok' && i.verify.step).every(i => wf.includes(`- name: ${i.verify.step}`))); }
// 12-16：外部硬期限（due）——剩 ≤ 7 天或过期的排最前并标 ⏰；做完的不标
T('剩天数按日历日', daysLeft('2026-11-30', NOW) === 6 && daysLeft('2026-11-24', NOW) === 0 && daysLeft('2026-11-20', NOW) === -4 && daysLeft(undefined, NOW) === null);
{ const items = [{ id: 'a', title: 'A' }, { id: 'far', title: 'F', due: '2027-01-30' }, { id: 'soon', title: 'S', due: '2026-11-28' }, { id: 'late', title: 'L', due: '2026-11-20' }, { id: 'fin', title: 'D', due: '2026-11-25' }];
  const rs = evaluate(items, { acks: { fin: { at: '2026-11-24T05:00:00Z' } } }, NOW), o = render(rs, { brief: true, now: NOW }), ls = o.split('\n').slice(1);
  T('过期的排第一、快到期的第二，其余保持登记顺序', ls.map(l => l.match(/ (\w+)：/)?.[1]).join() === 'late,soon,a,far', ls);
  T('标 ⏰ 已过期 / 剩 N 天；远期不标', /⏰ 已过期 4 天（2026-11-20）/.test(o) && /⏰ 剩 4 天到期（2026-11-28）/.test(o) && !/⏰[^\n]*far/.test(o), o); }
T('登记里的 due 都是合法日期', reg.items.filter(i => i.due).every(i => /^\d{4}-\d{2}-\d{2}$/.test(i.due) && !isNaN(Date.parse(i.due))));
console.log(`owner_todo: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
