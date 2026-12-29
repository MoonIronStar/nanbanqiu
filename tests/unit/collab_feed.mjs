// 主干动态（tools/lib/collab_feed.mjs，12-15）：做完的事自动 @ 对方。只测纯函数，不联网。
import { buildPush, buildRun, buildNote, coOwners } from '../../tools/lib/collab_feed.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const CO = ['MDD1102'], ev = (msgs, after = 'abcdef1234567') => ({ after, commits: msgs.map(message => ({ message })) });

// push
let b = buildPush(ev(['feat(admin): 载入演示数据 (#1423)\n\n正文不该出现']), 'SMG562', CO);
T('所有者推送 → @ 共同所有者', b && b.includes('@MDD1102'), b);
T('只取标题行', b && b.includes('载入演示数据 (#1423)') && !b.includes('正文不该出现'), b);
T('带提交号和去重标记', b && b.includes('abcdef1') && b.includes('<!-- nbq-feed:push:abcdef1234567 -->'), b);
b = buildPush(ev(['fix: x']), 'MDD1102', CO);
T('共同所有者推送 → 记一行但不 @', b && !b.includes('@'), b);
T('只有同步 main 的提交 → 不发', buildPush(ev(['合并 origin/main，为快进合并做准备', "Merge remote-tracking branch 'origin/main' into x"]), 'SMG562', CO) === null);
T('变异验证的临时提交不算', buildPush(ev(['变异（下一提交撤回）：x', 'Revert "变异（下一提交撤回）：x"']), 'SMG562', CO) === null);
T('机器人推送 → 不发', buildPush(ev(['chore: x']), 'github-actions[bot]', CO) === null);
b = buildPush(ev(Array.from({ length: 11 }, (_, i) => 'c' + i)), 'SMG562', CO);
T('超过 8 个提交只列 8 个并写「另 3 个」', b && !b.includes('- c8') && b.includes('另 3 个'), b);
b = buildPush(ev(['汉'.repeat(80)]), 'SMG562', CO);
T('标题按字符截断（不切坏汉字）', b && b.includes('汉'.repeat(60) + '…') && !b.includes('�'), b);

// workflow_run
const run = (name, extra = {}) => ({ name: '一条提交说明（run-name）', path: `.github/workflows/${name}.yml`, conclusion: 'success', id: 9, head_sha: '1234567abc', triggering_actor: { login: 'SMG562' }, display_title: name, ...extra });
const step = (name, c = 'success') => ({ name, conclusion: c });
b = buildRun(run('deploy-notify'), [{ name: 'deploy', conclusion: 'success', steps: [step('检查密钥'), step('部署并核对线上指纹')] }], CO);
T('发送程序真部署了 → 报「已部署（正式）」并 @', b && b.includes('发送程序已部署（正式）') && b.includes('@MDD1102') && b.includes('nbq-feed:run:9'), b);
T('缺密钥跳过部署（作业仍是 success）→ 不报', buildRun(run('deploy-notify'), [{ name: 'deploy', conclusion: 'success', steps: [step('检查密钥'), step('部署并核对线上指纹', 'skipped')] }], CO) === null);
T('正式库迁移 apply 成功 → 报', /正式库迁移已执行/.test(buildRun(run('staging-migrate'), [{ name: 'plan', conclusion: 'success' }, { name: 'apply', conclusion: 'success' }], CO) || ''));
T('只跑了测试库迁移 → 不报', buildRun(run('staging-migrate'), [{ name: 'migrate', conclusion: 'success' }, { name: 'auto-prod', conclusion: 'skipped' }], CO) === null);
T('运行失败 → 不报', buildRun(run('deploy-notify', { conclusion: 'failure' }), [], CO) === null);
T('别的工作流 → 不报', buildRun(run('tests'), [{ name: 'deploy', conclusion: 'success', steps: [step('部署')] }], CO) === null);

// note
b = buildNote('计划', '盘点待办里 4 项改自动，先别接', 'SMG562', CO);
T('手动报带状态、@ 对方、有去重标记', b && b.includes('计划：盘点待办') && b.includes('@MDD1102') && /nbq-feed:note:[0-9a-f]{12}/.test(b), b);
T('同一句话两次 → 同一个去重键', buildNote('计划', '盘点待办里 4 项改自动，先别接', 'SMG562', CO) === b);
let threw = false; try { buildNote('做完了', 'x', 'SMG562', CO) } catch { threw = true }
T('状态不在四种里 → 拒绝', threw);
T('CO_OWNERS 读得出共同所有者（跳过注释）', JSON.stringify(coOwners('# 注释\nMDD1102\n\n')) === '["MDD1102"]' && coOwners().length >= 1);

console.log(`collab_feed: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
