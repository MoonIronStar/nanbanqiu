// tools/weekly_metrics.mjs：每周研发指标的计算与告警（11-07）。
import { compute, render, ledger, fetchAnnots, WIP_LIMIT, isMergeMain, drillDays, DRILL_MAX_DAYS, flagDue, cycle, fetchFirstCommits, fetchRuns, paged, portfolio, boardMainPerDay, ledgerStats, OPEN_MAX } from '../../tools/weekly_metrics.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const now = '2026-11-08T00:00:00Z', at = (h, m = 0) => new Date(Date.parse(now) - h * 3600e3 + m * 60e3).toISOString();
const run = (o) => ({ path: '.github/workflows/tests.yml', event: 'push', head_branch: 'main', head_sha: 'a', status: 'completed', conclusion: 'success', created_at: at(10), run_started_at: at(10), updated_at: at(10, 10), ...o });
const runs = [
  run({ head_sha: 'a' }), run({ head_sha: 'a', path: '.github/workflows/tests-fast.yml' }), run({ head_sha: 'b' }),
  run({ head_sha: 'c', conclusion: 'cancelled', updated_at: at(10, 5) }),
  run({ event: 'pull_request', head_branch: 'x', head_sha: 'p1', conclusion: 'failure', pull_requests: [{ number: 7 }] }),
  run({ event: 'pull_request', head_branch: 'x', head_sha: 'p1', pull_requests: [{ number: 7 }] }),
  ...[2, 3, 4].map(i => run({ event: 'pull_request', head_branch: 'x', head_sha: 'p' + i, pull_requests: [{ number: 7 }] })),
  run({ event: 'pull_request', head_branch: 'y', head_sha: 'd1', conclusion: 'skipped', pull_requests: [{ number: 8 }] }),
  run({ path: '.github/workflows/smoke.yml', head_sha: 'a', created_at: at(9), run_started_at: at(9), updated_at: at(9, 1) }),
  run({ path: '.github/workflows/smoke.yml', head_sha: 'b', conclusion: 'failure', created_at: at(6), run_started_at: at(6), updated_at: at(6, 1) }),
  run({ path: '.github/workflows/smoke.yml', event: 'schedule', head_sha: 'b', created_at: at(4), run_started_at: at(4), updated_at: at(4, 0) }),
  run({ head_sha: 'old', created_at: at(24 * 9) }),   // 窗口外
];
const pulls = [
  { number: 7, state: 'closed', created_at: at(30), merged_at: at(10), updated_at: at(10) },
  { number: 9, state: 'closed', created_at: at(14), merged_at: at(4), updated_at: at(4) },
  { number: 10, state: 'open', draft: false, created_at: at(3) }, { number: 11, state: 'open', draft: false, created_at: at(3) },
  { number: 12, state: 'open', draft: false, created_at: at(3) }, { number: 13, state: 'open', draft: true, created_at: at(3) },
];
const m = compute({ runs, pulls, now });
T('部署频率 = 推到 main 的不同提交（窗口外不算）', m.deploys === 3, m.deploys);
T('前置时间 = 开 PR→合并的中位数（20h、10h → 15h）', m.lead === 15 && m.merged === 2, [m.lead, m.merged]);
T('变更失败率只看推 main 的 smoke（1 过 1 挂 → 50%）', m.cfr === 0.5 && m.smokeN === 2, [m.cfr, m.smokeN]);
T('恢复时间 = smoke 失败 → 下次通过结束（2 小时）', m.mttr === 2, m.mttr);
T('被取消的运行单列分钟', m.cancelled === 5, m.cancelled);
T('窗口外的运行不算进 CI 分钟', !Object.values(m.byWf).some(v => v.n > 100) && m.byWf.tests.n === 9, m.byWf);
T('同一提交既挂又过 → 不稳定信号；smoke 失败后恢复不算', m.flaky.join() === 'tests@p1', m.flaky);
T('浏览器测试 ≥5 次的 PR 被点名；草稿 skipped 不计', m.heavyPr.length === 1 && m.heavyPr[0][0] === '7' && m.heavyPr[0][1] === 5, m.heavyPr);
T('并行 PR 只数开着的非草稿', m.wip.length === 3 && WIP_LIMIT === 2, m.wip);
T('并行 PR 按作者分别记，只有某人超限才告警', (() => { const w = { ...m, wipBy: { A: 2, B: 3 } }; const t = render(w); return /B 同时开着 3 个/.test(t) && !/A 同时开着/.test(t) })());
T('合并 main 识别有词边界：main-fix / maintenance 不算', !isMergeMain("Merge branch 'main-fix' into x") && !isMergeMain("Merge branch 'maintenance'") && isMergeMain("Merge branch 'main' into feat/x") && isMergeMain("Merge remote-tracking branch 'origin/main'"));
const md = render(m);
T('周报含 DORA 四项和告警', ['部署频率', '变更前置时间', '变更失败率', '恢复时间', '并行 PR'].every(k => md.includes(k)) && md.includes('上限 2') && md.includes('#7×5') && md.includes('tests@p1'));
T('没有问题时写「无」', render(compute({ runs: [], pulls: [], now })).includes('- 无'));
// #214 阶段 0：前置时间按作者拆 + 「合并 main」占比 + 目标告警
{ const P = (u, h, o = {}) => ({ number: 1, state: 'closed', user: { login: u }, created_at: at(h + 1), merged_at: at(1), updated_at: at(1), ...o });
  const pulls2 = [P('A', 1), P('A', 2), P('A', 3), P('B', 30), P('B', 40), P('B', 60), P('dependabot[bot]', 5, { user: { login: 'dependabot[bot]', type: 'Bot' } })];
  const cm = n => Array.from({ length: n }, (_, i) => ({ commit: { message: i < 3 ? '合并 origin/main，为快进合并做准备' : 'x' + i } }));
  const m2 = compute({ runs: [], pulls: pulls2, now, commits: cm(20) }), txt = render(m2);
  T('按作者拆：A 中位 2h、B 中位 40h；机器人不算', m2.leadBy.length === 2 && m2.leadBy.find(x => x.u === 'A').med === 2 && m2.leadBy.find(x => x.u === 'B').med === 40, m2.leadBy);
  T('p90 按最近秩：B 三个 30/40/60 → 60', m2.leadBy.find(x => x.u === 'B').p90 === 60);
  T('B 超目标（中位 > 8h）→ 告警，A 不告警', /B 的 PR 开→合并中位/.test(txt) && !/A 的 PR 开→合并中位/.test(txt), txt.slice(-500));
  T('合并 main 占比 3/20 = 15% > 10% → 告警', m2.mergeMain.n === 3 && /「合并 main」提交占 15%/.test(txt));
  T('样本太少（< 3 个 PR / < 20 个提交）不告警', !/的 PR 开→合并中位/.test(render(compute({ runs: [], pulls: pulls2.slice(3, 5), now }))) && !/提交占/.test(render(compute({ runs: [], pulls: [], now, commits: cm(10) }))));
  T('没传 commits（离线 / 旧数据）→ 不报错、显示 —', compute({ runs: [], pulls: [], now }).mergeMain === null && /占比 \| — \|/.test(render(compute({ runs: [], pulls: [], now }))));
}
// 发布工程 T2：距上次演练天数 + 超 60 天变红
{ const tb = '| 日期 |\n|---|\n| 09-01 |\n| 11-20 | x |\n| 二期 | y |', n = '2026-11-25T00:00:00Z';
  T('演练天数取最新一行（11-20 → 5 天）；「二期」行不算', drillDays(tb, n) === 5, drillDays(tb, n));
  T('日期比 now 晚 → 算去年；没有日期行 → null', drillDays('| 12-31 |', '2026-01-10T00:00:00Z') === 10 && drillDays('无', n) === null);
  const old = render(compute({ runs: [], pulls: [], now, drillText: '| 01-01 |' })), ok = render(compute({ runs: [], pulls: [], now, drillText: '| 11-01 |' }));
  T('超 60 天 → 周报要处理里点名；60 天内不点', DRILL_MAX_DAYS === 60 && /距上次演练已 311 天/.test(old) && !/距上次演练已/.test(ok) && /距上次演练 \| 7 天/.test(ok), old.slice(-300));
  T('恢复时间中位 > 1 小时 → 告警', /恢复时间中位 2 小时/.test(render(m))); }
// #522 影子捕获账：红次数按「不同运行」去重、耗时取平均 / 最长、没有注解数据时不渲染
{ const A = [
    { run_id: 1, level: 'failure', title: 'e2e/a', message: 'x' }, { run_id: 1, level: 'failure', title: 'e2e/a', message: 'x' }, { run_id: 2, level: 'failure', title: 'e2e/a', message: 'x' },
    { run_id: 2, level: 'failure', title: '测试没跑起来', message: 'x' }, { run_id: 2, level: 'notice', title: '测试结果', message: '9 项，失败 1 项' },
    { run_id: 1, level: 'notice', title: '用时最长', message: 'e2e/a 10s、unit/b 4s；合计 100s' }, { run_id: 2, level: 'notice', title: '用时最长', message: 'e2e/a 30s、unit/b 8s；合计 120s' }];
  const L = ledger(A, 2), a = L.rows.find(r => r.id === 'e2e/a'), b = L.rows.find(r => r.id === 'unit/b');
  T('同一运行里重复的红只算 1 次；跨运行累加', a.red === 2, a);
  T('耗时：进前 15 次数、平均、最长', a.slow === 2 && a.avg === 20 && a.max === 30 && b.avg === 6 && b.red === 0, [a, b]);
  T('「测试没跑起来」不当成测试名；红的排前', !L.rows.some(r => r.id === '测试没跑起来') && L.rows[0].id === 'e2e/a');
  const md2 = render(compute({ runs: [], pulls: [], now, annots: A, annotRuns: 2 }));
  T('周报含影子捕获账，红过 / 慢但没红分开列', /影子捕获账/.test(md2) && /统计了 2 次测试运行/.test(md2) && /\*\*慢但没红过/.test(md2) && /\| unit\/b \| 0 \| 2 \| 6s \| 8s \|/.test(md2), md2.slice(-700));
  T('没传注解 → 不出账（离线 / 取不到不挡周报）', !/影子捕获账/.test(render(compute({ runs: [], pulls: [], now }))));
  const calls = [], get = async u => { calls.push(u); if (/runs\/9\//.test(u)) throw new Error('403'); if (/\/jobs/.test(u)) return { jobs: [{ id: 5, name: 'test (a)' }, { id: 6, name: 'build' }] }; return [{ annotation_level: 'failure', title: 'k', message: 'm' }] };
  const rs = [run({ id: 8, created_at: at(2) }), run({ id: 9, created_at: at(1) }), run({ id: 7, conclusion: 'cancelled' })];
  const got = await fetchAnnots('o/r', 't', rs, now, 7, get);
  T('取注解：只取 test (…) 任务；失败的运行跳过；取消的不取', got.annots.length === 1 && got.annotRuns === 1 && got.annots[0].run_id === 8 && calls.filter(u => /check-runs/.test(u)).length === 1, [got, calls]); }
{ // 开关到期（#1166 第 6 条）
  const FM = { NBQ_A_ON: { owner: 'u1', review_by: '2026-12-01', remove_when: '开满 4 周' }, NBQ_B_ON: { owner: 'u2', review_by: '2026-12-15', remove_when: '拍板' }, NBQ_C_ON: { owner: 'u3', review_by: '2026-12-17', remove_when: 'x' }, NBQ_D_ON: { owner: 'u4', review_by: 'bad', remove_when: 'x' } };
  const d = flagDue(FM, '2026-12-09T22:00:00Z');
  T('开关到期：过期 + 7 天内列出、过期排前、8 天后和坏日期不列', d.map(x => x.k + ':' + x.left).join() === 'NBQ_A_ON:-8,NBQ_B_ON:6', d);
  const md3 = render(compute({ runs: [], pulls: [], now: '2026-12-09T22:00:00Z', flagMeta: FM }));
  T('周报提醒写负责人、天数、删除条件', /开关复查：NBQ_A_ON（@u1，已过 8 天；删除条件：开满 4 周）/.test(md3) && /NBQ_B_ON（@u2，6 天后到期/.test(md3) && !/NBQ_C_ON/.test(md3), md3.slice(0, 900));
  T('没传 flagMeta → 不提醒', !/开关复查/.test(render(compute({ runs: [], pulls: [], now: '2026-12-09T22:00:00Z' })))); }
{ // 12-25（#1885 复核 ②）：登记表读不到时周报写一行原因，不悄悄跳过
  const W = await import('../../tools/weekly_metrics.mjs');
  const md4 = render(compute({ runs: [], pulls: [], now: '2026-12-09T22:00:00Z', flagErr: 'release_contract.d/X.json：JSON 格式错' }));
  T('登记表读不到 → 「要处理」写原因', /开关登记读不到：release_contract\.d\/X\.json：JSON 格式错/.test(md4), md4.slice(0, 600));
  T('读得到 → 不写这一行', !/开关登记读不到/.test(render(compute({ runs: [], pulls: [], now: '2026-12-09T22:00:00Z', flagMeta: {} }))));
  T('loadFlagMeta 导出', typeof W.loadFlagMeta === 'function');
  if (typeof W.loadFlagMeta === 'function') {
    const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'wm_')); fs.mkdirSync(path.join(d, 'tests/spec/release_contract.d'), { recursive: true });
    fs.writeFileSync(path.join(d, 'tests/spec/release_contract.json'), JSON.stringify({ flags: {}, flag_meta: { A_ON: { owner: 'o', review_by: '2026-12-01' } } }));
    const ok = await W.loadFlagMeta(d);
    T('loadFlagMeta 读得到：给 meta，不给 err', ok.meta?.A_ON?.owner === 'o' && ok.err == null, ok);
    fs.writeFileSync(path.join(d, 'tests/spec/release_contract.d/BAD.json'), '{nope');
    const bad = await W.loadFlagMeta(d);
    T('loadFlagMeta 读坏：meta 为 null，err 带文件名', bad.meta == null && /BAD\.json/.test(bad.err || ''), bad);
    fs.rmSync(d, { recursive: true }); } }
{ // #1332 真实周期 + 每个 PR 的 CI / 代跑次数
  const pr = (number, firstH, mergedH) => ({ number, state: 'closed', created_at: at(mergedH + 1), merged_at: at(mergedH), updated_at: at(mergedH), ...(firstH ? { first_commit_at: at(firstH) } : {}) });
  const P = [pr(1, 12, 2), pr(2, 32, 2), pr(3, 0, 2)];
  const R = [run({ pull_requests: [{ number: 1 }] }), run({ path: '.github/workflows/tests-fast.yml', pull_requests: [], display_title: 'PR #1 fix' }), run({ pull_requests: [{ number: 2 }] }),
    run({ pull_requests: [{ number: 2 }], conclusion: 'skipped' }), run({ path: '.github/workflows/local-tests.yml', event: 'workflow_dispatch', display_title: '本机测试代跑 PR #2 @abc', conclusion: 'failure' }),
    run({ path: '.github/workflows/local-tests.yml', event: 'workflow_dispatch', display_title: '本机测试代跑 PR #2 @def' }), run({ path: '.github/workflows/smoke.yml', display_title: 'PR #2' })];
  const c = cycle(R, P);
  T('第一个提交 → 合并：中位 / p90；没取到首个提交的不算', c.n === 2 && c.med === 20 && c.p90 === 30, c);
  T('每个 PR 的 CI 次数：按 pull_requests 或标题归属；跳过和 smoke 不算', c.ciPrs === 2 && c.ciMed === 1.5 && c.ciMax === 2, c);
  T('代跑次数和失败次数', c.localPrs === 1 && c.localRuns === 2 && c.localFail === 1, c);
  const txt = render(compute({ runs: R, pulls: P, now }));
  T('周报三项都出现', /第一个提交 → 合并 \| 中位 20h \/ p90 30h/.test(txt) && /每个 PR 的 CI 次数 \| 中位 1.5（最多 2）/.test(txt) && /本机测试代跑 \| 2 次（失败 1）/.test(txt), txt.slice(0, 900));
  T('没有数据时显示 —，不报错', /第一个提交 → 合并 \| 中位 —h/.test(render(compute({ runs: [], pulls: [], now }))));
  const Q = [pr(1, 0, 2), pr(2, 0, 2), pr(3, 0, 24 * 9)], seen = [];
  await fetchFirstCommits('o/r', 't', Q, now, 7, async u => { seen.push(u); if (/pulls\/2\//.test(u)) throw new Error('404'); return [{ commit: { author: { date: at(5) } } }] });
  T('只取窗口内合并的 PR；读不到的跳过', Q[0].first_commit_at === at(5) && !Q[1].first_commit_at && seen.length === 2, seen);
}
// 组合层面（复盘 12-24 §11 T3）：开着的 PR 连草稿、叠层、看板噪音、会话用量台账
{
  const op = (n, login, draft, head, base = 'main') => ({ number: n, draft, state: 'open', user: { login }, head: { ref: head }, base: { ref: base } });
  const open = [op(1, 'a', true, 'h1'), op(2, 'a', true, 'h2', 'h1'), op(3, 'a', true, 'h3', 'h2'), op(4, 'a', true, 'h4', 'h3'), op(5, 'a', true, 'h5', 'h4'), op(6, 'b', false, 'x'), op(7, 'dependabot[bot]', false, 'd')];
  const pf = portfolio(open);
  T('组合：开着 6 个（机器人不算）、草稿 5、按人分', pf.open === 6 && pf.drafts === 5 && pf.by.a.n === 5 && pf.by.a.draft === 5 && pf.by.b.n === 1, pf);
  T('组合：最深 4 层，超过 3 层的 1 个', pf.maxDepth === 4 && pf.deep === 1, pf);
  T('组合：读不到开着的 PR → null', portfolio(undefined) === null);
  const cm = (body, issue = 1, h = 5) => ({ body, issue_url: 'https://api.github.com/repos/o/r/issues/' + issue, created_at: at(h) });
  const cs = [cm('<!-- nbq-main:aaa -->\n@a main 有新提交'), cm('<!-- nbq-main:bbb -->\nx'), cm('普通评论'), cm('<!-- nbq-ball:x -->')];
  T('看板噪音：只数「main 有新提交」那种', boardMainPerDay(cs, 2) === 1, boardMainPerDay(cs, 2));
  const L = l => cm(l, 349);
  const st = ledgerStats([L('NBQ-LEDGER v1 | a | 2026-11-07 | human=2 notif=1 | readPerHuman=100 | notifShare=50 | ctxMax=100K | ctx0=80K | callsPerHuman=3 | asks=0 | hits=- | blocks=-'), L('NBQ-LEDGER v1 | b | 2026-11-07 | human=1 notif=0 | readPerHuman=200 | notifShare=0 | ctxMax=90K | ctx0=90K | callsPerHuman=3 | asks=0 | hits=- | blocks=-'), L('别的评论')]);
  T('台账：会话数、开场中位、通知回合按读入加权', st.sessions === 2 && st.ctx0 === 85 && Math.round(st.notifShare) === 25, st);   // a 读 200×50%、b 读 200×0% → 25%
  T('台账：没有行 → 0 个会话', ledgerStats([cm('x')]).sessions === 0);
  const m = compute({ runs, pulls, now, openPulls: Array.from({ length: OPEN_MAX + 1 }, (_, i) => op(100 + i, 'a', true, 'z' + i)), comments: [...Array(30)].map(() => cm('<!-- nbq-main:c -->', 1, 2)).concat([L('NBQ-LEDGER v1 | a | x | human=1 notif=1 | readPerHuman=10 | notifShare=40 | ctxMax=1K | ctx0=1K | a=0')]) });
  const md = render(m);
  T('周报有「开着的 PR（含草稿）」「叠层」「看板」「会话用量」四行', /开着的 PR（含草稿） \| 31 个（草稿 31）/.test(md) && /\| 叠层 \| 最深 0 层/.test(md) && /4\.3 条\/天/.test(md) && /1 个会话，开场中位 1K，通知回合 40%/.test(md), md.slice(0, 2000));
  T('超目标进「要处理」：开着太多、看板太吵、通知回合太高', /开着 31 个 PR/.test(md) && /每天 4\.3 条/.test(md) === false && /通知回合/.test(md) && /发生在被通知叫醒的回合/.test(md), md);
  T('窗口外的评论不算', compute({ runs, pulls, now, comments: [cm('<!-- nbq-main:o -->', 1, 24 * 9)] }).boardPerDay === 0);
  T('没给开着的 PR / 评论 → 四行写「—」', /开着的 PR（含草稿） \| — /.test(render(compute({ runs, pulls, now }))));
}
// 12-29：整段日期一次查会被接口悄悄截到 1000 条（周报两周 1321 分钟 vs 账单 94406）→ 按天取、超上限按小时取、取不全要说
{ const asked = [];
  const fake = async url => { const c = /created=([^&]+)/.exec(url)[1], p = +/&page=(\d+)/.exec(url)[1]; asked.push(c);
    const total = c === '2026-11-07' ? 1500 : c.startsWith('2026-11-07T03') ? 1200 : c.startsWith('2026-11-07T') ? 1 : 150;   // 7 号超上限；7 号 03 时仍超
    const n = c === '2026-11-07' || total === 1200 ? (p <= 10 ? 100 : 0) : Math.max(0, Math.min(100, total - (p - 1) * 100));
    return { total_count: total, workflow_runs: Array.from({ length: n }, (_, i) => ({ id: `${c}#${(p - 1) * 100 + i}` })) } };
  const r = await fetchRuns('o/r', 't', '2026-11-06', now, fake);
  T('按天取：每天单独查，不用 >= 一次查整段', asked.every(c => !c.includes('>=')) && ['2026-11-06', '2026-11-07', '2026-11-08'].every(d => asked.includes(d)), asked.slice(0, 3));
  T('超过上限的那天按小时重取 24 段', new Set(asked.filter(c => c.startsWith('2026-11-07T'))).size === 24);
  T('某小时仍取不全 → 记进 short', r.short.length === 1 && /2026-11-07 03 时只取到 1000\/1200/.test(r.short[0]), r.short);
  T('周报里说出来，且分钟标明是墙钟', (() => { const t = render(compute({ runs: [], pulls: [], now, short: r.short })); return /运行记录没取全/.test(t) && /不是计费分钟/.test(t) })());
}
{ const short = [], full = async () => Array.from({ length: 100 }, () => ({})), half = async () => [{}];
  const a = await paged(full, 'repos/o/r/commits?sha=main', { max: 3, short });
  T('翻到上限仍是满页 → 记进 short', a.length === 300 && short.length === 1 && /commits 翻到第 3 页/.test(short[0]), short);
  await paged(half, 'repos/o/r/pulls', { max: 3, short }); await paged(full, 'repos/o/r/pulls', { max: 3, short, stop: () => true });
  T('取完或到了时间边界不算没取全', short.length === 1, short);
}
console.log(`\nweekly_metrics: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
