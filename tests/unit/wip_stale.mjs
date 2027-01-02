// 在制品与陈旧提醒（W2，前端开发测试流程复盘落地清单）：tools/lib/wip_stale.mjs 的纯函数 + CLI。
// 草稿也算在制品；草稿开了超过 7 天列最老三个；Issue #65「本周」块标题的「MM-DD 起」超过 7 天提示。用法：node tests/unit/wip_stale.mjs [仓库根目录]
import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const LIB = path.join(ROOT, 'tools/lib/wip_stale.mjs');
let M = {}; try { M = await import(pathToFileURL(LIB).href); } catch (e) { T('tools/lib/wip_stale.mjs 能载入', false, String(e).slice(0, 200)); }
const { wipLine = () => '', weekLine = () => '', STALE_DAYS, wipGate = () => ({ over: false, lines: [] }), stackDepths = () => new Map(), stackChain = () => [], WIP_MAX, STACK_MAX } = M;
const NOW = Date.parse('2026-12-12T00:00:00Z'), ago = d => new Date(NOW - d * 864e5).toISOString();
const pr = (number, login, draft, created, updated = created) => ({ number, draft, user: { login }, created_at: ago(created), updated_at: ago(updated) });

T('阈值 7 天', STALE_DAYS === 7, STALE_DAYS);
// 1. 在制品：草稿也算，按人列「非草稿数（草稿 n）」，dependabot 不算；打乱输入顺序测排序
const prs = [pr(6, 'a', true, 2), pr(3, 'a', true, 10, 1), pr(1, 'a', false, 1), pr(9, 'dependabot[bot]', false, 30), pr(5, 'b', true, 8), pr(2, 'b', true, 20, 19), pr(4, 'a', true, 9), pr(7, 'b', false, 3), pr(8, 'b', false, 40)];
const w = wipLine(prs, NOW);
T('每人：非草稿数 + 草稿数（草稿算在制品）', /a 1（草稿 3）/.test(w) && /b 2（草稿 2）/.test(w), w);
T('dependabot 不算', !/dependabot/.test(w), w);
T('超 7 天的草稿数对（#2 #3 #4 #5 共 4 个；#6 才 2 天不算；非草稿 #8 开 40 天也不算草稿）', /草稿超 7 天 4 个/.test(w), w);
T('只列最老的三个，按开的时间从老到新', /最老：#2 .*#3 .*#4 /.test(w) && !/#5 /.test(w) && !/#6 /.test(w) && !/#8 /.test(w), w);
T('写出开了几天', /#2 开 20 天/.test(w) && /#3 开 10 天/.test(w), w);
T('很久没动的写出没动几天，最近动过的不写', /#2 开 20 天·19 天没动/.test(w) && !/#3 开 10 天·/.test(w), w);
T('有草稿两周没动 → 点出 ADR 0012「草稿两周没动就关」', /ADR 0012/.test(w), w);
T('边界：刚好 7 天不算超过，7 天多 1 小时算', !/草稿超/.test(wipLine([pr(1, 'a', true, 7)], NOW)) && /草稿超 7 天 1 个/.test(wipLine([pr(1, 'a', true, 7 + 1 / 24)], NOW)));
const w2 = wipLine([pr(1, 'a', false, 1), pr(2, 'a', true, 3)], NOW);
T('没有陈旧草稿：不出警告，也不提 ADR', w2 === 'a 1（草稿 1）', w2);
T('只有草稿的人也列出来（非草稿 0）', wipLine([pr(2, 'c', true, 1)], NOW) === 'c 0（草稿 1）');
T('没有 PR → 空串（handoff_check 显示「无」）', wipLine([], NOW) === '' && wipLine(null, NOW) === '' && wipLine({ message: 'Bad credentials' }, NOW) === '');
T('最近没动的天数里，没 updated_at 也不炸', /草稿超 7 天 1 个/.test(wipLine([{ number: 1, draft: true, user: { login: 'a' }, created_at: ago(9) }], NOW)));

// 2. 「本周」块：标题里的「MM-DD 起」超过 7 天提示
const body = d => `## 本周（${d} 起，最多 3 件；每周一更新）\n> 说明\n\n| 事项 | 负责人 |\n|---|---|\n| 修登录 | x |\n---\n# 旧表\n## 本周（01-01 起）不该被读到\n`;
T('11-18 起、今天 12-12（墨尔本）→ 24 天，提示', /⚠/.test(weekLine(body('11-18'), NOW)) && /11-18/.test(weekLine(body('11-18'), NOW)) && /24 天/.test(weekLine(body('11-18'), NOW)), weekLine(body('11-18'), NOW));
T('提示里说清怎么消掉（改标题日期并更新事项）', /MM-DD 起/.test(weekLine(body('11-18'), NOW)), weekLine(body('11-18'), NOW));
T('12-08 起 → 4 天，不出声', weekLine(body('12-08'), NOW) === '', weekLine(body('12-08'), NOW));
T('边界：12-05 起刚好 7 天不出声，12-04 起 8 天提示', weekLine(body('12-05'), NOW) === '' && /8 天/.test(weekLine(body('12-04'), NOW)));
T('按墨尔本日期算（UTC 12-11 14:00 已是墨尔本 12-12）', /8 天/.test(weekLine(body('12-04'), Date.parse('2026-12-11T14:00:00Z'))) && weekLine(body('12-04'), Date.parse('2026-12-11T12:00:00Z')) === '');
T('跨年：今天 2027-01-03，12-29 起 → 5 天不出声', weekLine(body('12-29'), Date.parse('2027-01-03T00:00:00Z')) === '');
T('跨年：今天 2027-01-03，12-20 起 → 14 天提示', /14 天/.test(weekLine(body('12-20'), Date.parse('2027-01-03T00:00:00Z'))));
T('提前写好下周一的日期（未来几天）不出声', weekLine(body('12-15'), NOW) === '');
T('标题没写「MM-DD 起」→ 提示看不出几天没更新', /⚠/.test(weekLine('## 本周\n| 事项 |\n---\n', NOW)) && /MM-DD 起/.test(weekLine('## 本周\n| 事项 |\n---\n', NOW)));
T('正文读不到 / 没有本周块 → 空串（handoff_check 已另说读不到）', weekLine('', NOW) === '' && weekLine(null, NOW) === '' && weekLine('# 别的\n', NOW) === '');
T('只认顶部的「## 本周」，不被下面旧表里的同名标题骗', /11-18/.test(weekLine(body('11-18'), NOW)) && !/01-01/.test(weekLine(body('11-18'), NOW)));

// 3. CLI：标准输入 + NBQ_NOW；坏输入安静退出 0（不打断交接检查）
const cli = (arg, input, now = '2026-12-12T00:00:00Z') => spawnSync('node', [LIB, arg], { input, encoding: 'utf8', env: { ...process.env, NBQ_NOW: now } });
let r = cli('--wip', JSON.stringify(prs)); T('CLI --wip：读 JSON 打一行', r.status === 0 && r.stdout.trim() === w, r);
r = cli('--wip', 'not json'); T('CLI --wip：坏 JSON → 退出 0、不出声', r.status === 0 && r.stdout === '', r);
r = cli('--wip', ''); T('CLI --wip：空输入 → 不出声', r.status === 0 && r.stdout === '', r);
r = cli('--week', body('11-18')); T('CLI --week：读正文打提示', r.status === 0 && /24 天/.test(r.stdout), r);
r = cli('--week', body('12-08')); T('CLI --week：新鲜 → 不出声', r.status === 0 && r.stdout === '', r);
r = cli('--x', ''); T('CLI 未知参数 → 退出码 2', r.status === 2, r);

// 4. 开新分支前的在制品闸门（复盘 12-24 L1）：草稿也算；叠层按 base → head 链算
{
  const g = (n, login, draft, head, base = 'main') => ({ number: n, draft, user: { login }, head: { ref: head }, base: { ref: base } });
  T('默认上限：每人 8 个（含草稿）、叠层 3 层', WIP_MAX === 8 && STACK_MAX === 3, [WIP_MAX, STACK_MAX]);
  const chain = [g(1, 'a', true, 'h1'), g(2, 'a', true, 'h2', 'h1'), g(3, 'a', true, 'h3', 'h2'), g(4, 'a', true, 'h4', 'h3'), g(5, 'a', true, 'h5', 'h4'), g(9, 'b', true, 'x', 'gone')];
  const d = stackDepths(chain);
  T('叠层深度：基于 main 是 0，往上每层 +1', d.get(1) === 0 && d.get(2) === 1 && d.get(5) === 4, [...d]);
  T('基在已合并 / 不在列表里的分支上算 1 层', d.get(9) === 1, [...d]);
  const loop = stackDepths([g(1, 'a', true, 'p', 'q'), g(2, 'a', true, 'q', 'p')]);
  T('互为基底（坏数据）不死循环', loop.size === 2, [...loop]);
  let r2 = wipGate(chain, 'a');
  T('叠 4 层（超过 3）→ 提示，点名最深的 PR', r2.over && r2.lines.some(l => /#5 第 4 层/.test(l)), r2);
  T('5 个没到 8 个 → 不提在制品数', !r2.lines.some(l => /开着/.test(l)), r2);
  const many = Array.from({ length: 8 }, (_, i) => g(100 + i, 'a', i > 0, 'm' + i));
  r2 = wipGate(many, 'a');
  T('8 个（7 个草稿）→ 草稿也算，提示在制品数', r2.over && r2.lines.some(l => /开着 8 个 PR（含草稿 7 个/.test(l)), r2);
  T('别人的 PR 不算我的', !wipGate(many, 'b').over);
  T('没登录 / 坏输入 → 不出声', !wipGate(null, 'a').over && !wipGate(many, '').over);
  const env = { ...process.env, NBQ_WIP_MODE: '', NBQ_WIP_OVER: '' };
  const run = (e) => spawnSync(process.execPath, [LIB, '--gate', 'a'], { input: JSON.stringify(many), encoding: 'utf8', env: { ...env, ...e } });
  let c = run({}); T('CLI --gate：默认只提示、退出 0', c.status === 0 && /开着 8 个/.test(c.stdout), c);
  c = run({ NBQ_WIP_MODE: 'block' }); T('CLI --gate：NBQ_WIP_MODE=block 超限退出 3', c.status === 3, c);
  c = run({ NBQ_WIP_MODE: 'block', NBQ_WIP_OVER: '修 main 红' }); T('CLI --gate：写了 NBQ_WIP_OVER 放行并留痕', c.status === 0 && /超限放行：修 main 红/.test(c.stdout), c);
  c = spawnSync(process.execPath, [LIB, '--gate', 'a'], { input: 'not json', encoding: 'utf8', env: { ...env, NBQ_WIP_MODE: 'block' } }); T('CLI --gate：读不到数据不拦（不打断开分支）', c.status === 0, c);
}

// 5. 合并列车的链（land_pr.sh --stack，复盘 §11 T6）
{
  const g = (n, head, base = 'main') => ({ number: n, head: { ref: head }, base: { ref: base } });
  const prs = [g(3, 'c', 'b'), g(1, 'a'), g(2, 'b', 'a'), g(4, 'd', 'c'), g(9, 'z')];
  T('列车：从底层顺着往上，按层排', JSON.stringify(stackChain(prs, 1)) === '[1,2,3,4]', stackChain(prs, 1));
  T('列车：从中间层起只往上', JSON.stringify(stackChain(prs, 3)) === '[3,4]', stackChain(prs, 3));
  T('列车：分叉（两个上层）停在分叉那层', JSON.stringify(stackChain([...prs, g(5, 'e', 'b')], 1)) === '[1,2]');
  T('列车：找不到底层 → 空', stackChain(prs, 77).length === 0);
  T('列车：分页重叠（同一个 PR 出现两次）不算分叉', JSON.stringify(stackChain([...prs, ...prs], 1)) === '[1,2,3,4]');
  T('列车：成环不死循环', stackChain([g(1, 'p', 'q'), g(2, 'q', 'p')], 1).length === 2);
  const c = spawnSync(process.execPath, [LIB, '--chain', '1'], { input: JSON.stringify(prs.slice(0, 2)) + '\n' + JSON.stringify(prs.slice(2)), encoding: 'utf8' });
  T('CLI --chain：多页输入（每页一行），输出空格分隔', c.status === 0 && c.stdout.trim() === '1 2 3 4', c);
}
// 3. #65 本周块草稿
{ const { weekDraft = () => '' } = M, is = (number, title, o = {}) => ({ number, title, state: 'open', labels: [], ...o }), wk = { labels: [{ name: '本周' }] };
  const out = weekDraft([is(9, '甲 | 乙', { ...wk, assignees: [{ login: 'a' }], body: '背景\n验收：真机通过' }), is(2, '丙', wk), is(3, '丁', wk), is(4, '戊', wk), is(5, 'PR', { ...wk, pull_request: {} }), is(65, '总览', wk), is(7, '里程碑项', { milestone: { number: 1, title: '一期上线' } })], NOW);
  T('草稿：标题带墨尔本日期起，weekLine 不报过期', /^## 本周（12-12 起）/.test(out) && weekLine(out, NOW) === '', out);
  T('草稿：表里 ≤3 件、多出的点名；PR 和 #65 不进', (out.match(/^\| (?!事项).*#\d+ \|$/gm) || []).length === 3 && /上限 3）.*#9/.test(out) && !/#5 |#65 \|/.test(out), out);
  const one = weekDraft([is(9, '甲 | 乙', { ...wk, assignees: [{ login: 'a' }], body: '验收：真机通过' }), is(7, '里程碑项', { milestone: { number: 1, title: '一期上线' } })], NOW);
  T('草稿：负责人、完成标准取到；竖线转全角；里程碑只列候选', /\| 甲 ｜ 乙 \| a \| 真机通过 \| #9 \|/.test(one) && /- #7 里程碑项（一期上线）/.test(one), one);
  const cli = spawnSync('node', [LIB, '--weekdraft'], { input: [is(2, '丙', wk), is(3, '丁', wk)].map(x => JSON.stringify(x)).join('\n'), encoding: 'utf8', env: { ...process.env, NBQ_NOW: new Date(NOW).toISOString() } });
  T('草稿：命令行吃 --paginate --jq \'.[]\' 的逐行 JSON', /#2 \|\n.*#3 \|/.test(cli.stdout), cli.stdout);
  T('草稿：读不到 → 空串', weekDraft({ message: 'x' }, NOW) === ''); }
console.log(`\nwip_stale: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
