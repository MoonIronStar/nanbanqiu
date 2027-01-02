import { readFileSync } from 'node:fs';
// PR 描述核对：入口清单必填、真机两项合并时必须已勾
import fs from 'fs'; import { checkBody, addedLines, fsScenarios, assertDelta, assertNote, mergeFlags } from '../../tools/pr_body_check.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const TBL = '## 入口清单\n| 入口 | 写服务器 | 读回 | 测试 |\n|---|---|---|---|\n| 球员卡点印象 | 是 PUT recap | /api/me/after | real_after |\n';
const BIG = '- [x] 较大风险　- [ ] 小修小补\n', R1 = '- [ ] 真机：刷新后还在\n', R2 = '- [ ] 真机：换设备 / 换浏览器登录同一账号还在\n';
const RISK = BIG + R1 + R2, HW = R1 + R2 + '- [ ] 前台改动：真机在预览站看过画面\n', HW_OK = HW.replace(/\[ \]/g, '[x]');
const SRC = ['src/shared/script/0180.js'], DOC = ['进度记录.md'];
T('改了前台、没有入口清单 → 不过', checkBody(RISK, SRC).some(x => /入口清单/.test(x)));
T('只有空表头 → 不过', checkBody('## 入口清单\n| 入口 | 写服务器 | 读回 | 测试 |\n|---|---|---|---|\n' + RISK, SRC).some(x => /入口清单/.test(x)));
T('占位行（… / 入口）不算', checkBody('## 入口清单\n| 入口 | a | b | c |\n|---|---|---|---|\n| … | … | … | … |\n' + RISK, SRC).some(x => /入口清单/.test(x)));
T('有完整一行 → 过', checkBody(TBL + RISK, SRC).length === 0, checkBody(TBL + RISK, SRC));
T('「入口清单：无（理由）」→ 过', checkBody('入口清单：无（只改文案，不涉及用户数据）\n' + RISK, SRC).length === 0);
T('「入口清单：无」没理由 → 不过', checkBody('入口清单：无\n' + RISK, SRC).length > 0);
T('只改文档：不要求入口清单', checkBody(RISK, DOC).length === 0);
T('只改素材 / 文档：不勾风险类别也过', !checkBody('改了海报', ['marketing/brand/logo.py', 'marketing/avatar/a.svg', '元素库.md']).some(x => /风险类别/.test(x)));
T('素材 + 代码混改：仍要勾', checkBody('x', ['marketing/a.svg', 'tools/x.sh']).some(x => /风险类别/.test(x)));
T('风险类别没勾 → 不过', checkBody(TBL + '- [ ] 较大风险　- [ ] 小修小补\n', SRC).some(x => /风险类别/.test(x)));
T('合并：较大风险、真机项没勾 → 不过', checkBody(TBL + BIG + HW, SRC, { merge: true }).length >= 2);
T('合并：真机项都勾了 → 过', checkBody(TBL + BIG + HW_OK, SRC, { merge: true }).length === 0, checkBody(TBL + BIG + HW_OK, SRC, { merge: true }));
T('合并：较大风险但描述里没有真机项 → 不过', checkBody(TBL + BIG, SRC, { merge: true }).some(x => /缺真机项/.test(x)));
T('合并：小修小补不要求真机两项', checkBody(TBL + '- [ ] 较大风险　- [x] 小修小补\n', SRC, { merge: true }).length === 0);
T('不带 merge：真机项没勾也不挡 CI', checkBody(TBL + BIG + HW, SRC).length === 0);
// 12-11（#1251）：开 PR / 转 Ready 阶段（不带 merge）就要求两行存在
const noRows = b => checkBody(b, SRC).some(x => /缺真机项/.test(x));
T('较大风险、两行全删或只剩一行 → 开 PR / 转 Ready 就不过', [BIG, BIG + R1, BIG + R2].every(b => noRows(TBL + b)));
T('较大风险、两行在但没勾 → 过', checkBody(TBL + RISK, SRC).length === 0, checkBody(TBL + RISK, SRC));
T('小修小补没有两行 → 不受影响', !noRows(TBL + '- [ ] 较大风险　- [x] 小修小补\n'));
// 11-05：「你来做」里用到本 PR 才有的文件 → 必须写「已同步到电脑」
const FILES2 = [...SRC, 'server/migrations/x.sql', 'tools/admin_create.mjs'];
const TODO = '## 你来做\n1. 运行 `server/migrations/x.sql`\n2. 本机 `node tools/admin_create.mjs` 和 `tools/site.mjs`\n';
T('「你来做」用到本 PR 新文件、没写已同步 → 不过，且点名文件', (r => r.some(x => /已同步到电脑/.test(x) && /x\.sql/.test(x) && /admin_create/.test(x) && !/site\.mjs/.test(x)))(checkBody(TBL + RISK + TODO, FILES2)), checkBody(TBL + RISK + TODO, FILES2));
T('只同步了一部分 → 仍不过（点名没同步的那个）', (r => r.some(x => /admin_create/.test(x) && !/x\.sql、/.test(x)))(checkBody(TBL + RISK + TODO + '已同步到电脑：server/migrations/x.sql\n', FILES2)));
T('全部写了已同步 → 过', checkBody(TBL + RISK + TODO + '已同步到电脑：server/migrations/x.sql、tools/admin_create.mjs\n', FILES2).length === 0, checkBody(TBL + RISK + TODO + '已同步到电脑：server/migrations/x.sql、tools/admin_create.mjs\n', FILES2));
T('「你来做」只提 main 上已有的文件 → 不要求', checkBody(TBL + RISK + '## 你来做\n- 看 `tools/site.mjs`\n', FILES2).length === 0);
T('改了技能 / 钩子、描述没 @SMG562 / @MDD1102 → 不过；写其一 → 过；普通文档不要求', (m => checkBody(RISK, ['.claude/skills/x/SKILL.md']).some(m) && !checkBody(RISK + '@SMG562 新增一条经验', ['.claude/settings.json']).some(m) && !checkBody(RISK + '@MDD1102 新增一条经验', ['.claude/settings.json']).some(m) && !checkBody(RISK, DOC).some(m))(x => /@SMG562 或 @MDD1102/.test(x)));
// 11-30（#522 流程优化 2）：只动两个海报技能目录里的 .md → 不要求 @；混进别的经验 / 钩子 / ADR 文件、或目录里的非 .md，照旧要求
const needAt = fl => checkBody(RISK, fl).some(x => /@SMG562 或 @MDD1102/.test(x));
const PSK = '.claude/skills/nanbanqiu-poster/SKILL.md';
T('只改海报技能 .md（两个目录、含子目录、混 marketing/）→ 不要求 @', !needAt([PSK, '.claude/skills/nanbanqiu-map-poster/经验教训.md', '.claude/skills/nanbanqiu-poster/sub/a.md', 'marketing/img/1-a.webp']));
T('海报技能 .md 混别的技能 / 设置 / 逃逸缺陷 / ADR → 仍要求', ['.claude/skills/release-train/SKILL.md', '.claude/settings.json', '逃逸缺陷.md', 'docs/adr/0001-x.md'].every(f => needAt([PSK, f])));
T('海报目录里的非 .md、名字相近的别的目录 → 仍要求', ['.claude/skills/nanbanqiu-poster/ref.json', '.claude/skills/nanbanqiu-map-poster/run.py', '.claude/skills/nanbanqiu-poster-x/SKILL.md', '.claude/skills/x/nanbanqiu-poster/a.md'].every(f => needAt([f])));
// 11-19（#397 E）：改规则 / 范围要同时追加台账一行
T('改了业务规则、没动台账 → 不过', checkBody(RISK, ['业务规则.md']).some(x => /台账/.test(x)));
T('改了路线图、同时改了决定台账 → 过', checkBody(RISK, ['docs/roadmap.md', 'docs/决定台账.md']).length === 0);
T('改了 ADR、写了「台账：无（理由）」+ @ → 过', checkBody(RISK + '台账：无（只改错别字）\n@MDD1102\n', ['docs/adr/0001-x.md']).length === 0);
// 12-31：描述里写了某天所有者 / 共同所有者的决定 → 台账要有行
const DEC = RISK + '12-29 共同所有者决定接受平台条款风险\n';
T('描述写了决定、没动台账 → 不过', checkBody(DEC, ['server/x.mjs']).some(x => /决定台账/.test(x)));
T('同时追加台账 / 写「台账：已有（日期）」/「台账：无（理由）」→ 过', !checkBody(DEC, ['server/x.mjs', 'docs/决定台账.md']).some(x => /决定台账/.test(x)) && !checkBody(DEC + '台账：已有（12-29 行）\n', ['server/x.mjs']).some(x => /决定台账/.test(x)) && !checkBody(DEC + '台账：无（只是引用旧决定原文）\n', ['server/x.mjs']).some(x => /决定台账/.test(x)));
T('「所有者」不带日期和决定字样 → 不查', !checkBody(RISK + '待所有者看一眼\n', ['server/x.mjs']).some(x => /决定台账/.test(x)) && !checkBody(RISK + '所有者 12-27 打开开关\n', ['server/x.mjs']).some(x => /决定台账/.test(x)));
T('「台账：无」没理由 → 不过', checkBody(RISK + '台账：无\n', ['业务规则.md']).length > 0);
// 11-20（#465 D）：改了前台的「较大风险」PR，描述里要写「真机怎么测：点哪几下、期望看到什么」，所有者不用猜；11-21 之后开的 PR 才要求（在途 PR 不被卡）
const NEW = '2026-11-22T00:00:00Z', OLD = '2026-11-19T00:00:00Z', HOW = '真机怎么测：打开场边点第 2 张图，期望进大图且是第 2 张\n';
T('前台较大风险、没写真机怎么测（新 PR）→ 不过', checkBody(TBL + RISK, SRC, { created: NEW }).some(x => /真机怎么测/.test(x)));
T('写了「真机怎么测：…」→ 过', checkBody(TBL + RISK + HOW, SRC, { created: NEW }).length === 0, checkBody(TBL + RISK + HOW, SRC, { created: NEW }));
T('「真机怎么测：」只有几个字 → 不过', checkBody(TBL + RISK + '真机怎么测：看看\n', SRC, { created: NEW }).some(x => /真机怎么测/.test(x)));
T('在途 PR（11-21 前开的）不要求', checkBody(TBL + RISK, SRC, { created: OLD }).length === 0);
T('小修小补 / 只改文档不要求', checkBody(TBL + '- [ ] 较大风险　- [x] 小修小补\n', SRC, { created: NEW }).length === 0 && checkBody(RISK, DOC, { created: NEW }).length === 0);

// 11-24（ADR 0019）：待所有者的文字清单 → 要换成 owner-todo: <id>；只管 11-24 起开的 PR
const NEW24 = '2026-11-24T01:00:00Z', OLD23 = '2026-11-23T20:00:00Z', SM = '- [ ] 较大风险　- [x] 小修小补\n';
const otBad = b => checkBody(b + SM, [], { created: NEW24 }).some(x => /owner-todo/.test(x));
T('新 PR 写「待 @SMG562」文字清单 → 不过', otBad('待 @SMG562：① 建桶 ② 配 Secret\n'));
T('新 PR 写「待所有者」文字清单 → 不过', otBad('## 待所有者\n- 手动执行 SQL\n'));
T('新 PR 写「需要所有者手动…」→ 不过', otBad('需要所有者手动执行迁移\n'));
T('写了 owner-todo: <id> → 过', !otBad('待所有者见 owner-todo: digest-r2-bucket\n'));
T('「待所有者：无」→ 过', !otBad('待所有者：无\n'));
T('在途 PR（11-23 开的）不卡', !checkBody('待 @SMG562：① 建桶\n' + SM, [], { created: OLD23 }).some(x => /owner-todo/.test(x)));
// 11-24：文档里新增的「待所有者」文字清单也拦（扩到 PR 改动的 .md）
const mdBad = (md, created = NEW24) => checkBody(SM, Object.keys(md), { created, md }).some(x => /文档里新增/.test(x));
T('新 PR 的 .md 新增「待所有者」清单 → 不过', mdBad({ 'docs/排期草案.md': ['## 待所有者', '- 建桶'] }));
T('.md 新增「待 @SMG562」→ 不过', mdBad({ '排期草案_2026-11-22.md': '待 @SMG562：① 建桶\n' }));
T('.md 行里写了 owner-todo / owner_todos → 过', !mdBad({ 'docs/x.md': ['待所有者事项只登记在 docs/owner_todos.json'] }) && !mdBad({ 'docs/x.md': ['待所有者见 owner-todo: a-b'] }));
T('.md「待所有者：无」→ 过', !mdBad({ 'docs/x.md': ['待所有者：无'] }));
T('规则类文档（ADR / 技能 / CLAUDE.md）豁免', !mdBad({ 'docs/adr/0019-x.md': ['待所有者要登记'], '.claude/skills/a/SKILL.md': ['待所有者'], 'CLAUDE.md': ['待所有者'] }));
T('非 .md（.json / .mjs）不查', !mdBad({ 'docs/owner_todos.json': ['待所有者'], 'tools/a.mjs': ['待所有者'] }));
T('在途 PR（11-23 开的）.md 不卡', !mdBad({ 'docs/x.md': ['待所有者：建桶'] }, OLD23));
T('不传 md = 不查', !checkBody(SM, ['docs/x.md'], { created: NEW24 }).some(x => /文档里新增/.test(x)));
T('addedLines 只取新增行、去掉 +++ 头', JSON.stringify(addedLines('--- a\n+++ b\n@@\n-旧\n+新\n 上下文')) === '["新"]');
const GZ = ['src/shared/style/0370-手帐.css'], IMG = '![原型](a.png) ![正式](b.png)';
T('改手帐样式、没写已对照 → 不过', checkBody(TBL + RISK, GZ).some(x => /已对照/.test(x)));
T('提示写明基准 = 改动前的正式页', checkBody(TBL + RISK, GZ).some(x => /基准 = 改动前的正式页/.test(x)));
T('已对照但没 diff 结果 → 不过', checkBody('已对照 ' + IMG + TBL + RISK, GZ).some(x => /proto diff/.test(x)));
T('已对照但图不足 2 张 → 不过', checkBody('已对照 proto diff 0 处不同 ![a](a.png)' + TBL + RISK, GZ).some(x => /截图/.test(x)));
T('已对照 + diff + 2 图 → 过', !checkBody('已对照 proto diff 0 处不同 ' + IMG + TBL + RISK, GZ).some(x => /已对照|截图|proto diff/.test(x)));
T('不碰手帐文件不要求已对照', !checkBody(TBL + RISK, SRC).some(x => /已对照/.test(x)));
// 12-16（#1471）：手帐样式只新增 aria 键盘开着才生效的整行规则、没删行 → 不要求已对照；其余情况照旧
{ const F = 'src/pwa/style/0372-手帐_书写页.css', KB = '.device.kba.kb .sz-wp{bottom:var(--kbest,360px)}   /* aria 键盘开着 */';
  const run = (add, del, files = [F]) => checkBody(TBL + RISK, files, { src: { [F]: add }, srcDel: { [F]: del } }).some(x => /已对照/.test(x));
  T('手帐只加键盘开着的整行规则、没删行 → 不要求已对照', !run([KB, ''], []));
  T('同时改了别的样式 → 仍要求', run([KB, '.sz-wp{color:red}'], []));
  T('删了一行（改掉原有样式）→ 仍要求', run([KB], ['.sz-wp{bottom:0}']));
  T('只删不加 → 仍要求', run([], ['.sz-wp{bottom:0}']));
  T('选择器不以 .device.kba.kb 开头（只是含它）→ 仍要求', run(['.sz-x .device.kba.kb .sz-wp{bottom:0}'], []));
  T('多行规则 → 仍要求', run(['.device.kba.kb .sz-wp{', 'bottom:0}'], []));
  T('手帐 js 文件 → 仍要求（豁免只给样式）', checkBody(TBL + RISK, ['src/shared/script/0506-手帐_书写区.js'], { src: { 'src/shared/script/0506-手帐_书写区.js': [KB] }, srcDel: { 'src/shared/script/0506-手帐_书写区.js': [] } }).some(x => /已对照/.test(x)));
  T('没有 patch（不传 src / srcDel）→ 照旧要求', checkBody(TBL + RISK, [F]).some(x => /已对照/.test(x)));
  T('两个手帐文件、只一个是键盘规则 → 仍要求', checkBody(TBL + RISK, [F, 'src/pwa/style/0371-手帐.css'], { src: { [F]: [KB], 'src/pwa/style/0371-手帐.css': ['.x{color:red}'] }, srcDel: { [F]: [], 'src/pwa/style/0371-手帐.css': [] } }).some(x => /已对照/.test(x))) }
// 12-15（#1359 第 3 条）：改通知 / 放到桌面入口要有「环境矩阵：」一行；模板占位不算；12-16 前开的不卡
{ const NF = ['src/shared/script/0496-推送引导.js'], NEW = { created: '2026-12-16T01:00:00Z' }, base = TBL + '- [ ] 较大风险　- [x] 小修小补\n';
  const envBad = (b, f = NF, o = NEW) => checkBody(b, f, o).some(x => /环境矩阵/.test(x));
  T('改通知入口、没写环境矩阵 → 不过', envBad(base));
  T('只有模板占位说明 → 不过', envBad(base + '环境矩阵：（改了提示 / 通知 / 放到桌面入口才填，否则删掉这行：Safari 标签 · iOS 26 书签图标 · 桌面 App · 微信 各看一遍）\n'));
  T('写太短（「看过了」）→ 不过', envBad(base + '环境矩阵：看过了\n'));
  T('四种环境各一句 → 过', !envBad(base + '环境矩阵：Safari 标签 不叫开通知 · iOS 26 书签图标 出书签引导 · 桌面 App 正常 · 微信 换浏览器\n'));
  T('「环境矩阵：无（理由）」→ 过；无理由 → 不过', !envBad(base + '环境矩阵：无（纯重构，显示一字不变）\n') && envBad(base + '环境矩阵：无\n'));
  T('12-16 前开的 PR 不卡', !envBad(base, NF, { created: '2026-12-15T01:00:00Z' }));
  T('没改入口文件不要求（0120-渲染、点通知去哪、测试文件）', !envBad(base, ['src/pwa/script/0120-渲染.js', 'src/pwa/script/0200-点通知去哪.js', 'tests/frontend/push_v2.js']));
  T('入口文件名单认得：0494 通知状态表、0263/0265 添加到桌面、0502 首页引导条、0390 通知_v2', ['src/shared/script/0494-通知状态表.js', 'src/pwa/script/0263-添加到桌面_入口接线.js', 'src/pwa/script/0265-添加到桌面引导.js', 'src/shared/script/0502-首页引导条.js', 'src/shared/script/0390-通知_v2.js'].every(f => envBad(base, [f]))); }
// 12-15（省额度）：改输入框 / 键盘 / 弹层 / 表单 → 开草稿就要「## 真机清单」，合并时全勾；12-15 前开的 PR 不卡
const D15 = { created: '2026-12-15T01:00:00Z' }, KB = ['src/pwa/script/0285-视口.js'], DEV = '## 真机清单\n- [ ] 1. 预览站点「添加球场」，键盘弹出后输入框看得见\n', DEV_OK = DEV.replace('[ ]', '[x]');
const noDev = (b, f, o = D15) => checkBody(b, f, o).some(x => /真机清单/.test(x));
T('改键盘文件、没有真机清单 → 草稿就不过', noDev(TBL + RISK, KB));
T('有真机清单一条（没勾）→ 草稿过', !noDev(TBL + RISK + DEV, KB), checkBody(TBL + RISK + DEV, KB, D15));
T('合并：真机清单没勾 → 不过；勾了 → 过', noDev(TBL + RISK + DEV, KB, { ...D15, merge: true }) && !noDev(TBL + RISK.replace(/\[ \]/g, '[x]') + DEV_OK, KB, { ...D15, merge: true }));
T('「真机清单：免（理由）」→ 过；没理由不算', !noDev(TBL + RISK + '真机清单：免（只改测试注释）\n', KB) && noDev(TBL + RISK + '真机清单：免\n', KB));
T('12-15 前开的 PR 不卡', !noDev(TBL + RISK, KB, { created: '2026-12-14T23:00:00Z' }));
T('路径不像、但 src 新增行有 <input> → 也要', noDev(TBL + RISK, SRC, { ...D15, src: { 'src/shared/script/0180.js': ['h += `<input id="q">`'] } }));
T('普通前台改动（不碰输入 / 弹层）→ 不要求', !noDev(TBL + RISK, SRC, { ...D15, src: { 'src/shared/script/0180.js': ['const a = 1'] } }));
T('模板占位「1. （…）」没填 → 不算', noDev(TBL + RISK + '## 真机清单\n- [ ] 1. （预览站点哪几下、期望看到什么）\n', KB));
T('inputs.json 改了也算', noDev(TBL + RISK, ['tests/spec/inputs.json']));
T('只改文档 → 不要求', !noDev('x', ['docs/a.md', '.claude/skills/x/SKILL.md']));
// 12-26（#1912 第 1 项）：开关默认关 → 合并不等真机；开关不是默认关 / 没点名 → 照旧
T('开关表：主文件 + .d 小文件一起读；两处不一致按开着', JSON.stringify(mergeFlags([{ flags: { NBQ_A_ON: false } }, { flags: { NBQ_B_ON: false } }, { flags: { NBQ_A_ON: true } }, {}])) === '{"NBQ_A_ON":true,"NBQ_B_ON":false}');
const LATER = '真机清单：免（开关默认关，开正式开关前看）NBQ_X_ON\n', OFF = { flags: { NBQ_X_ON: false } };
const lb = (body, o = OFF) => checkBody(body, KB, { ...D15, merge: true, ...o });
T('开关默认关：没勾的真机项、缺「真机怎么测」都不拦合并', !lb(TBL + RISK + DEV + LATER).some(x => /真机/.test(x)), lb(TBL + RISK + DEV + LATER));
T('点名的开关是开的 / 读不到开关表 → 拦', [{ flags: { NBQ_X_ON: true } }, {}].every(o => lb(TBL + RISK + DEV + LATER, o).some(x => /开关默认关/.test(x)) && lb(TBL + RISK + DEV + LATER, o).some(x => /没勾/.test(x))));
T('正文里引用这句话 / 模板原文不算豁免', !lb(TBL + RISK + DEV_OK + '写法：「' + LATER.trim() + '」\n').some(x => /开关默认关/.test(x)) && noDev(TBL + RISK + readFileSync(new URL('../../.github/pull_request_template.md', import.meta.url), 'utf8').split('## 合并前')[0].split('- [ ] 1. （')[1], KB));
T('同一行没点名开关 → 拦（别处提到不算）', lb(TBL + RISK + '真机清单：免（开关默认关，开正式开关前看）\nNBQ_X_ON\n').some(x => /开关默认关/.test(x)));
// 12-21（R029）：真机清单点名的 ?xxx= 开关，tests/ 里必须有同名用例
import { needsPersist } from '../../tools/pr_body_check.mjs';
import { deviceFlags } from '../../tools/pr_body_check.mjs';
const D21 = { created: '2026-12-21T01:00:00Z' }, FB = '## 真机清单\n- [ ] 1. 预览站打开 /?locold=1，位置条显示「N 天前」\n', fb = (flagTest, o = D21) => checkBody(TBL + RISK + FB, SRC, { ...o, flagTest }).some(x => /预览开关/.test(x));
T('抽出 ?xxx= 开关名（清单和「真机怎么测」都认）', JSON.stringify(deviceFlags(FB + '真机怎么测：打开 /?a_b=1&nbqx=2\n')) === JSON.stringify(['locold', 'a_b', 'nbqx']), deviceFlags(FB + '真机怎么测：打开 /?a_b=1&nbqx=2\n'));
T('开关在 tests/ 里没有用例 → 拦', fb(() => false));
T('开关有用例 → 过', !fb(() => true));
T('12-21 前开的 PR 不卡', !fb(() => false, { created: '2026-12-20T01:00:00Z' }));
T('没传 flagTest（离线单测）→ 不查', !fb(null));
T('正文别处出现的 ?x= 不算（只看真机清单 / 真机怎么测）', deviceFlags('关联 https://a.b/c?id=1\n').length === 0);
// 12-22：自动测试顶替「刷新后还在 / 换设备登录还在」两项真机
const FS = fs.readFileSync(new URL('../e2e/fullstack.mjs', import.meta.url), 'utf8'), SC = fsScenarios(FS), AUTO = n => TBL + BIG + `持久化自动覆盖：${n}\n`;
const am = (b, o) => checkBody(b, SRC, { merge: true, scenarios: SC, ...o });
T('全栈测试真有换设备那一遍（顶替的前提）', /换设备登录还在/.test(FS) && SC.length > 8, SC.length);
T('写了真实场景名（可多个）→ 两项真机不要求', am(AUTO(SC[0] + '；' + SC[1])).length === 0, am(AUTO(SC[0] + '；' + SC[1])));
T('场景名对不上 → 不过并点名', am(AUTO('不存在的场景')).some(x => /找不到：不存在的场景/.test(x)));
T('一真一假 → 仍不过，两项真机照样要', (r => r.some(x => /找不到/.test(x)) && r.some(x => /缺真机项/.test(x)))(am(AUTO(SC[0] + '；假的'))));
T('拿不到场景清单 → 不放行', am(AUTO(SC[0]), { scenarios: null }).length > 0);
T('自检场景和被后续撤销的场景不能拿来顶替', !SC.some(n => /只改内存|不再显示「已举报」/.test(n)));
T('两行还在但没勾 + 有自动覆盖 → 过', am(AUTO(SC[0]) + R1 + R2).length === 0);
T('没写值、或模板说明没删 → 照旧要求两项', ['', '（全栈测试覆盖了就写场景名）'].every(v => am(AUTO(v)).some(x => /缺真机项/.test(x))));
// 复盘 A3：「入口清单：无」不要求两项持久化真机（#1647 因此停着）；登录 / 会话 / Service Worker 路径仍要求
{ const NONE = '入口清单：无（只读统计页，不写用户数据）\n' + BIG, persist = r => r.some(x => /缺真机项|刷新后还在|换设备/.test(x));
  for (const m of [false, true]) T(`无用户数据 + 较大风险 → 不要求持久化两项（merge=${m}）`, !persist(checkBody(NONE, SRC, { merge: m })) && !persist(checkBody(NONE + R1 + R2, SRC, { merge: m })), checkBody(NONE, SRC, { merge: m }));
  for (const f of ['sw.js', 'docs/应急/sw_selfdestruct.js', 'functions/_middleware.js', 'server/admin/auth.mjs', 'server/api/auth.mjs', 'src/shared/script/0130-API.js', 'src/shared/script/0495-接口调用.js', 'src/shared/script/0200-登录.js', 'server/migrations/20261117_login_handoff.sql'])
    T('无用户数据但改到登录 / 会话 / SW：仍要求 ' + f, persist(checkBody(NONE, [f])));
  T('路径看不出、新增行里动令牌 → 仍要求', persist(checkBody(NONE, SRC, { src: { [SRC[0]]: ["localStorage.setItem('refresh_token', t)"] } })));
  T('没写「无」→ 照旧要求', persist(checkBody(TBL + BIG, SRC))); }
// 独立复核列的漏网：声明「入口清单：无」但改了鉴权 / 登录存储，仍要持久化真机项
{ const b = '入口清单：无（只改内部实现）';
  const must = [['server/api/handler.mjs'], ['server/api/jwt.mjs'], ['worker/index.mjs'], ['server/site_route.mjs'], ['src/pwa/page/0010-开头.html'],
    ['src/pwa/script/0270-事件.js', 'sbaLogout();localStorage.clear()'], ['src/pwa/script/0285-视口.js', "localStorage.removeItem('nbq_sb')"]];
  for (const [f, line] of must) {
    T(`仍要求：${f} 新增`, needsPersist(b, [f], line ? { [f]: [line] } : {}) === true);
    if (line) T(`仍要求：${f} 删除行`, needsPersist(b, [f], { [f]: [] }, { [f]: [line] }) === true) }
  T('纯样式不要求', needsPersist(b, ['src/pwa/style/a.css'], { 'src/pwa/style/a.css': ['.sbar{color:red}'] }) === false) }
{ // #1334 断言数
  const f = (filename, ...lines) => ({ filename, patch: lines.join('\n') });
  const del = assertDelta([f('tests/unit/a.mjs', '-  T(\'x\', 1);', '-  T(\'y\', 2);', '+  T(\'x\', 1);')]);
  T('删一个断言 → 点名文件和前后数', del.net === -1 && /减少 1.*tests\/unit\/a\.mjs（\+1 −2）/.test(assertNote(del)), assertNote(del));
  const same = assertDelta([f('tests/frontend/b.js', '-  ok(a === 1);', '-  assert.equal(a, 1);', '+  T(\'a\', a === 1);', '+  expect(a).toBe(1);')]);
  T('换写法、数量不减 → 不点名', same.net === 0 && /未减/.test(assertNote(same)), assertNote(same));
  const moved = assertDelta([f('tests/unit/c.mjs', '-  T(1);'), f('tests/unit/d.mjs', '+  T(1);')]);
  T('搬到别的测试文件：总数不减', moved.net === 0 && /未减/.test(assertNote(moved)));
  T('注释掉的不算；非测试文件、没有 patch 的不数', assertDelta([f('tests/unit/e.mjs', '+  // T(1);', '-  T(1);')]).net === -1 && assertDelta([f('tools/x.mjs', '-  T(1);'), { filename: 'tests/unit/f.mjs' }]).touched === 0);
  T('名字只是以 T / ok 结尾的调用不算', assertDelta([f('tests/unit/g.mjs', '+  sendT(1); a.look(2); pg.ok(3);')]).net === 0);
  T('python 测试的 assert 语句也数', assertDelta([f('tests/pg/h.py', '-    assert x == 1')]).net === -1);
  T('没改测试 → 不出话', assertNote(assertDelta([f('src/a.js', '-T(1)')])) === '');
}
{ // #510 第 4 项：改库结构要写「旧前端兼容」
  const at = { created: '2026-12-26T01:00:00Z' }, hit = (b, f, o = at) => checkBody(b, f, o).some(x => /旧前端兼容/.test(x));
  for (const f of ['schema.sql', 'server/migrations/20270901_x.sql']) T('改了 ' + f + ' 没写 → 不过', hit(SM, [f]));
  T('写了说明 → 过', !hit(SM + '旧前端兼容：只加带默认值的列，老页面不读不写\n', ['schema.sql']));
  T('模板占位原样留着 → 不过', hit(SM + '旧前端兼容：（改了库结构 / 迁移才填，否则删掉这行）\n', ['schema.sql']));
  T('空着 → 不过', hit(SM + '旧前端兼容：\n真机怎么测：无\n', ['schema.sql']));
  T('没改库 / 在途 PR → 不要求', !hit(SM, SRC) && !hit(SM, ['schema.sql'], { created: '2026-12-25T23:00:00Z' }));
}
{ // 复盘 P0-2：feat + 迁移要引用现行决定编号
  const at = { created: '2027-01-03T01:00:00Z', title: 'feat(x): 加表' }, MIG = ['server/migrations/20270104_x.sql'];
  const LEDGER = '| 01-02 | A | D:new-flow 定了 | | | 生效 |\n| 01-01 | A | D:old-flow 旧的 | | | 被 D:new-flow 取代 |\n';
  const hit = (b, o = {}, f = MIG) => checkBody(b, f, { ...at, ...o }).some(x => /决定编号/.test(x));
  T('feat + 迁移没写编号 → 不过', hit(SM) && hit(SM, { title: 'feat: 加表' }));
  T('引用现行编号 → 过', !hit(SM + '决定：D:new-flow\n', { ledger: LEDGER }));
  T('编号台账里没有 / 已被取代 → 不过', hit(SM + '决定：D:nope\n', { ledger: LEDGER }) && hit(SM + '决定：D:old-flow\n', { ledger: LEDGER }));
  T('拿不到台账：有编号就过', !hit(SM + '决定：D:nope\n'));
  T('「决定：无（理由）」→ 过；没理由不过', !hit(SM + '决定：无（只加索引，不改用户流程）\n') && hit(SM + '决定：无\n'));
  T('非 feat / 没有迁移 / 在途 PR → 不要求', !hit(SM, { title: 'fix(x): 改表' }) && !hit(SM, {}, SRC) && !hit(SM, { created: '2027-01-02T23:00:00Z' }));
  const tpl = readFileSync(new URL('../../.github/pull_request_template.md', import.meta.url), 'utf8');
  T('模板占位原样留着 → 不过', hit(SM + (tpl.split('\n').find(l => l.startsWith('决定：')) || '') + '\n') && /^决定：/m.test(tpl));
}
console.log(`\npr_body_check: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
