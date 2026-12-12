// 在制品与陈旧提醒（W2，前端开发测试流程复盘落地清单）：tools/lib/wip_stale.mjs 的纯函数 + CLI。
// 草稿也算在制品；草稿开了超过 7 天列最老三个；Issue #65「本周」块标题的「MM-DD 起」超过 7 天提示。用法：node tests/unit/wip_stale.mjs [仓库根目录]
import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const LIB = path.join(ROOT, 'tools/lib/wip_stale.mjs');
let M = {}; try { M = await import(pathToFileURL(LIB).href); } catch (e) { T('tools/lib/wip_stale.mjs 能载入', false, String(e).slice(0, 200)); }
const { wipLine = () => '', weekLine = () => '', STALE_DAYS } = M;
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

console.log(`\nwip_stale: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
