// PR 描述核对（11-04）：改了前台 / 接口 / 库的 PR，描述里必须有「入口清单」（这份用户可改数据的全部修改入口 × 是否写服务器 × 读回在哪 × 测试），
//   否则 CI 变红；较大风险的 PR 还要有真机两项「刷新后还在」「换设备登录还在」这两行，合并时（--merge）要求已勾。
// 用法：node tools/pr_body_check.mjs <PR号> [--merge]　　或被测试 import：checkBody(body, files, {merge, created, md, src})
import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath } from 'url'; import { realpathSync } from 'fs';
import { REPO } from './lib/repo.mjs'; import { adminLite, shotLine } from './lib/admin_lite.mjs';
const CODE = /^(src\/|server\/|schema\.sql|schema\.d\/|sw\.js|worker\/)/;
const POSTER_MD = /^\.claude\/skills\/nanbanqiu-(map-)?poster\/.*\.md$/;
const ticked = (b, re) => new RegExp(`- \\[[xX]\\][^\\n]*${re}`).test(b);
const has = (b, re) => new RegExp(`- \\[[ xX]\\][^\\n]*${re}`).test(b);
// 11-24（ADR 0019，同类第二次→扩到文档）：PR 改动的 .md 里**新增行**写了「待所有者」文字清单也拦（排期草案类文档照样过期）；
//   规则类文档（ADR / 技能 / CLAUDE.md / 历史 / 台账）本来就要讨论这个词，整份豁免；单行含 owner-todo / owner_todos 的也放行
const OT = /待\s*@?SMG562|待所有者(?![：:]\s*无)|需要所有者(做|操作|手动)/;
const OT_EXEMPT = /^(docs\/adr\/|\.claude\/|docs\/历史\/|CLAUDE\.md|AGENTS\.md|逃逸缺陷\.md|docs\/escapes\/|进度记录_历史\.md|docs\/决定台账\.md|docs\/变更记录\.md)/;
export const DECIDED = /\d{1,2}-\d{1,2}[^\n。]{0,20}(共同)?所有者[^\n。]{0,8}(决定|拍板|定了)|(共同)?所有者[^\n。]{0,6}\d{1,2}-\d{1,2}[^\n。]{0,8}(决定|拍板|定了)/;
export const addedLines = patch => String(patch || '').split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1));
export const mdOwnerList = (md = {}) => Object.entries(md).filter(([f]) => /\.md$/.test(f) && !OT_EXEMPT.test(f))
  .filter(([, t]) => (Array.isArray(t) ? t : String(t).split('\n')).some(l => OT.test(l) && !/owner[-_]todo/.test(l))).map(([f]) => f);
// 通知 / 放到桌面 / 首页引导条入口（按文件名；新入口文件照这几个词起名，或在这里加）
export const NOTIF_ENTRY = /^src\/(shared|pwa|web)\/script\/(?![^/]*点通知去哪)[^/]*(推送|通知|添加到桌面|放到桌面|引导条)[^/]*\.js$/;   // 「点通知去哪」是点了系统通知后的跳转，不是提示入口
export const envMatrixOk = b => { const m = /环境矩阵\s*[:：]\s*([^\n]*)/.exec(b || ''); if (!m) return false; const v = m[1].trim();
  if (/^无[（(][^）)]{4,}[）)]/.test(v)) return true; return v.length >= 12 && !/^[（(]改了提示/.test(v); };
// 12-22（所有者「尽量减少各种人工批」，见 docs/决定台账.md）：「刷新后还在 / 换设备登录还在」两项可用自动测试顶替——
//   描述写「持久化自动覆盖：场景名；场景名」，场景名要和 tests/e2e/fullstack.mjs 里的一字不差（那里每个场景都会刷新和换设备各查一遍）。
export const fsScenarios = text => String(text || '').split('\n').filter(l => !/\b(lost|undone): true/.test(l)).map(l => (/^\s*\{ name: '([^']+)'/.exec(l) || [])[1]).filter(Boolean);
export const autoNames = b => ((/^[ \t>*-]*持久化自动覆盖\s*[:：][ \t]*(.*)$/m.exec(b || '') || [])[1] || '').replace(/^\s*（.*）\s*$/, '').split(/[;；]/).map(s => s.trim()).filter(Boolean);   // 整段是括号 = 模板里的说明没删
// md = { 文件名: 新增行（数组或文本） }；不传 = 不查（单测、没有 patch 时）
// 12-15（省额度：键盘 / 弹层 / 表单改动等到全绿才看真机，多次整轮返工）：改了输入框、键盘、弹层、表单相关文件的 PR，开草稿就要有「真机清单」一节
//   （≥1 条 `- [ ]` 编号项：在预览站点哪几下、看什么），合并时（--merge）全部已勾；确实不用真机写「真机清单：免（理由）」。
//   判定：路径命中 UI_PATH，或 src/ 的新增行（src = { 文件: 新增行 }，CLI 从 patch 取）命中 UI_ADD。只管 12-15 起开的 PR
// 12-26（#1912 第 1 项，所有者同意）：开关默认关的改动合并不等真机，开正式开关前集中看一次。
//   写法「真机清单：免（开关默认关，开正式开关前看）NBQ_XXX_ON」：同一行点名的开关在 PR 头的 release_contract.json 里得是 false，否则照旧要真机
const FLAG_DEFER = /^[ \t>*-]*真机清单\s*[:：]\s*免[（(]开关默认关[^）)\n]*[）)][^\n]*/m;   // 只认行首，正文里引用这句话不算
// 12-27：新开关登记在 release_contract.d/ 小文件里，只读主文件会当成「没登记」；同一开关两处不一致按开着算
export const mergeFlags = tables => tables.reduce((m, t) => { for (const [k, v] of Object.entries(t?.flags || {})) m[k] = k in m ? m[k] || v : v; return m }, {});
export const flagDeferred = (b, flags) => ((FLAG_DEFER.exec(b || '') || [''])[0].match(/NBQ_[A-Z0-9_]+_ON/g) || []).some(f => flags?.[f] === false);
export const UI_PATH = /^(src\/.*(视口|键盘|输入|弹层|Sheet|overlays|NbqFlow|表单|搜索|书写)|tests\/spec\/(inputs|kb_modes)\.json$)/;
export const UI_ADD = /<(input|textarea|select)\b|contenteditable|NbqKb|NbqFlow|visualViewport|kbhide|\.sheet\b/;
export const uiFiles = (files = [], src = {}) => [...new Set([...files.filter(f => UI_PATH.test(f)),
  ...Object.entries(src || {}).filter(([f, t]) => /^src\//.test(f) && (Array.isArray(t) ? t : String(t).split('\n')).some(l => UI_ADD.test(l))).map(([f]) => f)])];
const devSec = b => (/##+\s*真机清单[^\n]*\n([\s\S]*?)(?=\n##+ |$)/.exec(b) || [])[1] || '';
export const removedLines = patch => String(patch || '').split('\n').filter(l => l.startsWith('-') && !l.startsWith('---')).map(l => l.slice(1));
export const KB_ONLY = /^\s*\.device\.kba\.kb\s[^{}]*\{[^{}]*\}\s*(\/\*.*\*\/\s*)?$/;   // 一整行：.device.kba.kb 开头的选择器 { … }，后面最多一段 /* 注释 */
export const kbOnly = (f, src, srcDel) => { if (!/\.css$/.test(f) || !src || !srcDel || !(f in src) || !(f in srcDel)) return false;
  const lines = t => (Array.isArray(t) ? t : String(t).split('\n')).filter(l => l.trim());
  const add = lines(src[f]); return add.length > 0 && add.every(l => KB_ONLY.test(l)) && lines(srcDel[f]).length === 0 };
// 12-21（R029，#1564 `?locold=1` 预览调试开关坏了，差点先发真机清单）：真机清单 / 真机怎么测里点名的 `?xxx=` 开关，测试里必须有同名开关的用例
export const deviceFlags = b => { const parts = [devSec(b), ...[...String(b || '').matchAll(/真机怎么测[^\n]*\n?([^\n]*)/g)].map(m => m[0])]; return [...new Set(parts.flatMap(t => [...t.matchAll(/[?&]([a-z][a-z0-9_]{2,})=/g)].map(m => m[1])))] };
// 复盘 12-22 A3：模板写「两项持久化真机只对改了用户可改数据的 PR」→ 声明「入口清单：无（理由）」就不要求；
//   但改到登录 / 会话 / Service Worker 的照样要（这类「无用户数据」也会让人掉登录、看到旧页面）。
export const LOGIN_PATH = /^(sw\.js$|docs\/应急\/sw|functions\/|worker\/|server\/site_route|server\/admin\/auth|server\/api\/[^/]*(auth|login|session|handoff|handler|jwt)|src\/[^/]+\/page\/[^/]*开头|server\/migrations\/[^/]*(auth|login|session)|src\/[^/]+\/script\/[^/]*(登录|账号|会话|启动|-API\.|接口调用))/i;
export const LOGIN_ADD = /refresh_?token|access_?token|serviceWorker|nbq\w*(session|token|auth)|nbq_sb|\bsba[A-Z]\w*\(|localStorage\.clear|whoIs|makeSession|makeVerifier/i;
export const needsPersist = (b, files = [], src = {}, srcDel = {}) => !/入口清单\s*[:：]\s*无[（(][^）)]{4,}[）)]/.test(b) || files.some(f => LOGIN_PATH.test(f) || (/^src\//.test(f) && [...(src?.[f] || []), ...(srcDel?.[f] || [])].some(l => LOGIN_ADD.test(l))));
// 12-25（#510 第 4 项）：改了库结构的 PR 要写一行「旧前端兼容：…」——迁移先跑、前端后发，中间老页面还在用新库。模板占位不算。
export const DB_PATH = /^(schema\.sql$|schema\.d\/|server\/migrations\/)/;
export const oldFrontOk = b => { const v = (/^[ \t>*-]*旧前端兼容\s*[:：][ \t]*(.*)$/m.exec(b || '') || [])[1]?.trim() || ''; return v.length >= 6 && !/^[（(]改了库/.test(v); };
// 测试类改动的断言数（#1334）：只提示、不拦。按 diff 的增删行数断言调用（T( / ok( / check( / expect( / assert），换写法而数量不减的不点名。
export const ASSERT_RE = /(?<![\w.])(?:T|ok|check|expect|assert(?:\.\w+)?)\(|^\s*assert\s/g;
const nAssert = lines => lines.reduce((a, l) => a + (/^\s*(\/\/|#|--)/.test(l) ? 0 : (l.match(ASSERT_RE) || []).length), 0);
export function assertDelta(fl) {
  const rows = fl.filter(f => /^tests\/.*\.(m?js|py)$/.test(f.filename) && f.patch).map(f => ({ f: f.filename, add: nAssert(addedLines(f.patch)), del: nAssert(removedLines(f.patch)) }));
  return { touched: rows.length, net: rows.reduce((a, x) => a + x.add - x.del, 0), less: rows.filter(x => x.add < x.del) };
}
export const assertNote = d => !d.touched ? '' : d.net >= 0 ? `ℹ️ 测试断言数未减（改到 ${d.touched} 个测试文件，净 +${d.net}）`
  : `⚠️ 测试断言数减少 ${-d.net}，需要复核说明原因：${d.less.map(x => `${x.f}（+${x.add} −${x.del}）`).join('、')}`;
// 01-02（复盘 P0-2，#2181 边做边改方向、6 个 PR 关掉）：feat + 迁移的 PR 要引用决定台账里现行的 `D:编号`（方向先定稿再开库）；
//   不改用户可见流程写「决定：无（理由）」。ledger = PR 头上的台账全文；拿不到（离线单测 / 开 PR 钩子）只查有没有编号。只管 01-03 起开的 PR
//   不 import decision_refs.mjs：pr-checklist 稀疏检出和 pr_merge.sh 的闸门清单都只带本文件
export function decisionRefOk(body, ledger = null) {
  const b = body || '';
  if (/^[ \t>*-]*决定\s*[:：]\s*无[（(][^）)\n]{4,}[）)]/m.test(b)) return true;
  const ids = b.match(/\bD:[a-z0-9][a-z0-9-]{1,40}\b/g) || [];
  if (ledger === null) return ids.length > 0;
  const live = String(ledger).split('\n').filter(l => /^\| \d{2}-\d{2} \|/.test(l)).map(l => l.split('|').slice(1, -1))
    .filter(c => !/取代|作废/.test(c[c.length - 1] || '')).flatMap(c => (c[2] || '').match(/\bD:[a-z0-9-]+/g) || []);
  return ids.some(id => live.includes(id));
}
export function checkBody(body, files, { title = '', ledger = null, merge = false, created = '', md = null, src = null, srcDel = null, flagTest = null, scenarios = null, flags = null, lite = false } = {}) {
  const b = body || '', bad = [], code = (files || []).some(f => CODE.test(f)), front = (files || []).some(f => /^src\//.test(f));
  if (code) {
    const sec = /入口清单[^\n]*\n([\s\S]*?)(?=\n#{1,3} |\n## |$)/.exec(b), txt = sec ? sec[1] : '';
    const rows = txt.split('\n').filter(l => /^\s*\|/.test(l) && !/^\s*\|[\s\-:|]+\|\s*$/.test(l)).slice(1);   // 去掉表头；分隔行已排除
    const real = rows.filter(r => r.split('|').filter(c => c.trim()).length >= 3 && !/^\s*\|\s*(…|\.\.\.|入口)\s*\|/.test(r));
    const none = /入口清单\s*[:：]\s*无[（(][^）)]{4,}[）)]/.test(b);   // 「入口清单：无（理由）」，理由至少 4 个字
    if (!real.length && !none) bad.push('缺「入口清单」：列出这份用户可改数据的所有修改入口（入口 | 真实模式是否写服务器 | 读回在哪 | 测试）；确实不涉及就写「入口清单：无（理由）」');
  }
  // 11-17（经验对齐）：改了经验 / 技能 / 钩子 / ADR 的 PR，描述里 @SMG562 或 @MDD1102 其一（GitHub 自动通知对方，不靠人转告；所有者自己改就 @ 共同所有者）；缺了 CI 变红
  // 11-30（#522）：两个海报技能目录里的 .md 是出图口味记录，改动频繁、不影响别人怎么干活 → 豁免
  if ((files || []).some(f => !POSTER_MD.test(f) && /^(\.claude\/|逃逸缺陷\.md|docs\/adr\/|tools\/lib\/(token_guard|token_report|lessons_digest))/.test(f)) && !/@(SMG562|MDD1102)\b/.test(b)) bad.push('改了经验 / 技能 / 钩子 / ADR：描述里要写 @SMG562 或 @MDD1102 其一（一句话说改了什么、为什么），GitHub 会自动通知，不用人转告');
  // 11-19（#397 E）：改了业务规则 / ADR / 路线图（= 规则或范围变了）的 PR，必须同时在 docs/决定台账.md 或 docs/变更记录.md 追加一行，或描述里写「台账：无（理由）」；缺了 CI 变红
  if ((files || []).some(f => /^(业务规则\.md|docs\/adr\/|docs\/roadmap\.md)/.test(f)) && !(files || []).some(f => /^docs\/(决定台账|变更记录)\.md$/.test(f)) && !/台账\s*[:：]\s*无[（(][^）)]{4,}[）)]/.test(b)) bad.push('改了业务规则 / ADR / 路线图：要在 docs/决定台账.md 或 docs/变更记录.md 追加一行（谁定的、不做什么、来源链接）；确实不用就在描述写「台账：无（理由）」');
  // 12-31（逃逸缺陷「照旧决定建议删数据」：12-29 共同所有者的决定只写在 PR 描述里，没进台账，后来的会话照旧前提下结论）：
  //   描述里写了「<日期> 所有者 / 共同所有者 决定 / 拍板」，就要同时追加台账一行，或写「台账：已有（日期）」/「台账：无（理由）」
  if (DECIDED.test(b) && !(files || []).includes('docs/决定台账.md') && !/台账\s*[:：]\s*(已有[（(][^）)]{2,}[）)]|无[（(][^）)]{4,}[）)])/.test(b))
    bad.push('描述写了所有者 / 共同所有者的决定，决定台账没有对应行：在 docs/决定台账.md 追加一行（决定格开头带 D:编号），或写「台账：已有（日期）」/「台账：无（理由）」');
  // 11-05（逃逸：用户照「你来做」去电脑上找迁移文件，没有）：「你来做」里提到的、本 PR 才有的文件，main 的同步不会带到用户电脑 →
  //   必须先 sync_files.sh --branch=<分支> <文件…> 写过去并回读核对，再在描述里写一行「已同步到电脑：…」
  const todo = /##+[^\n]*你来做[^\n]*\n([\s\S]*?)(?=\n##+ |$)/.exec(b);
  if (todo) { const need = [...new Set([...todo[1].matchAll(/`([^`]+)`/g)].flatMap(m => m[1].match(/[\w\u4e00-\u9fff./-]+\.[a-z]{1,5}\b/g) || []).filter(f => (files || []).includes(f)))];
    const synced = (/已同步到电脑[:：]([^\n]*)/.exec(b) || [])[1] || '';
    const miss = need.filter(f => !synced.includes(f));
    if (miss.length) bad.push(`「你来做」用到本 PR 才有的文件，没写「已同步到电脑」：${miss.join('、')}（先 bash tools/sync_files.sh --branch=<分支> ${miss.join(' ')}，写到电脑并 sync_verify.sh --branch 回读核对）`) }
  // 11-20（#465 D）：前台 + 较大风险 → 要写「真机怎么测：点哪几下、期望看到什么」（≥ 8 个字）；只管 11-22 起开的 PR，在途的不卡
  if (!flagDeferred(b, flags) && front && ticked(b, '较大风险') && Date.parse(created) >= Date.parse('2026-11-22T00:00:00Z') && !/真机怎么测\s*[:：]\s*\S[^\n]{7,}/.test(b)) bad.push('缺「真机怎么测：点哪几下、期望看到什么」一行（较大风险的前台改动，所有者按它在预览站测，不用猜）');
  // 11-24（ADR 0019）：待所有者事项只登记在 docs/owner_todos.json；描述里写「待 @SMG562 / 待所有者」这类文字清单会过期（11-24 被纠正 3 次）→ 换成 owner-todo: <id>。只管 11-24 起开的 PR，在途的不卡
  if (Date.parse(created) >= Date.parse('2026-11-24T00:00:00Z') && /待\s*@?SMG562|待所有者(?![：:]\s*无)|需要所有者(做|操作|手动)/.test(b) && !/owner-todo\s*[:：]\s*[a-z][\w-]+/.test(b)) bad.push('描述里有「待所有者」文字清单：改登记到 docs/owner_todos.json（id + 一行标题 + 核对方式），描述只写 owner-todo: <id>（所有者做完 AI 记回执，状态机器核对，见 ADR 0019）');
  if (md && Date.parse(created) >= Date.parse('2026-11-24T00:00:00Z')) { const hit = mdOwnerList(md);
    if (hit.length) bad.push(`文档里新增了「待所有者」文字清单：${hit.join('、')}（改登记到 docs/owner_todos.json，文档只写 id / owner-todo: <id>；ADR 0019，同类第二次已升级成机器检查）`) }
  // 12-09（#992 手帐「测试绿但不像」，ADR 0025 D9）：改手帐页面 / 样式的 PR，描述必须有「已对照」+ proto diff 结果 + ≥2 张图
  //   12-16（#1471）：手帐样式里只新增「aria 键盘开着」才生效的整行规则（.device.kba.kb 开头、一行写完，可带注释）、没删任何行的文件不算——
  //   原型 v68 没有键盘开着这个状态，对照不出东西。要有 patch 才认（src = 新增行、srcDel = 删除行；不传 = 照旧要求）
  const hz = (files || []).filter(f => /^src\/.*手帐.*\.(js|css)$/.test(f)).filter(f => !kbOnly(f, src, srcDel));
  if (hz.length) {
    if (!/已对照/.test(b)) bad.push('改了手帐页面 / 样式：描述要写「已对照」（基准 = 改动前的正式页：改前 / 改后同状态并排截图 ×2 + `node tools/proto/proto.mjs diff` 结果；照新原型做页面时才比那版原型，ADR 0025 D9）');
    else {
      if (!/proto[ -]?diff|0\s*处不同|已知差异/.test(b)) bad.push('「已对照」要附 proto diff 结果（`0 处不同` 或 `已知差异：…`）');
      if ((b.match(/!\[[^\]]*\]\(|<img\s/g) || []).length < 2) bad.push('「已对照」要贴至少 2 张并排截图（改前 / 改后；照新原型做时为原型 / 正式页）');
    }
  }
  // 12-15（#1359 第 3 条、§13 T3a）：改了通知 / 放到桌面 / 首页引导条入口文件的 PR，描述要有「环境矩阵：」一行（真机清单.md §5d 四种环境各一句），
  //   模板里的占位说明不算；确实不改显示（纯重构）写「环境矩阵：无（理由）」。只管 12-16 起开的 PR，在途的不卡
  if ((files || []).some(f => NOTIF_ENTRY.test(f)) && Date.parse(created) >= Date.parse('2026-12-16T00:00:00Z') && !envMatrixOk(b)) bad.push('改了通知 / 放到桌面 / 引导条入口：描述要写「环境矩阵：」一行——Safari 标签 · iOS 26 书签图标 · 桌面 App · 微信 各一句结果（怎么认环境见 真机清单.md §5d）；确实不改显示写「环境矩阵：无（理由）」');
  // 只管 12-26 起开的 PR，在途的不卡
  if ((files || []).some(f => DB_PATH.test(f)) && Date.parse(created) >= Date.parse('2026-12-26T00:00:00Z') && !oldFrontOk(b)) bad.push('改了库结构 / 迁移：描述要写一行「旧前端兼容：…」——迁移跑完、新前端还没发布时，老页面读写会不会出错（如「只加列且有默认值，老页面不读不写」）；不兼容就写清怎么分两次发');
  if (/^feat\b/i.test(title) && (files || []).some(f => /^server\/migrations\/.*\.sql$/.test(f)) && Date.parse(created) >= Date.parse('2027-01-03T00:00:00Z') && !decisionRefOk(b, ledger)) bad.push('带迁移的功能 PR：描述要引用决定台账里现行的决定编号（如「决定：D:xxx」，本 PR 新增台账行也算）——用户可见的流程改动先定稿再开库；不改用户可见流程写「决定：无（理由）」');
  // 11-26（#799 复盘）：只改素材 / 文档（marketing/、docs/、.md、图片）的 PR 没有可勾的运行风险，不要求勾风险类别；代码 / 工具 / 工作流 / 库照旧
  const assetOnly = (files || []).length > 0 && (files || []).every(f => /^(marketing\/|docs\/|\.claude\/skills\/)|\.(md|svg|webp|png|jpe?g)$/.test(f));
  if (!assetOnly && !ticked(b, '(较大风险|小修小补)')) bad.push('风险类别没勾（较大风险 / 小修小补）');
  // 12-11（#1251 删掉模板「合并前」段，到合并当口才拦下）：两行在开 PR / 转 Ready 时就要在（不要求已勾）；勾没勾仍只在合并时查
  const names = autoNames(b), unknown = scenarios ? names.filter(n => !scenarios.includes(n)) : names, auto = names.length > 0 && !unknown.length;
  if (names.length && unknown.length) bad.push(`「持久化自动覆盖」里的场景在 tests/e2e/fullstack.mjs 找不到：${unknown.join('、')}（名字要一字不差；没覆盖到就先在那里加场景）`);
  const later = flagDeferred(b, flags);
  if (FLAG_DEFER.test(b) && !later) bad.push('「免（开关默认关…）」要在同一行点名开关，且它在 tests/spec/release_contract.json 的 flags 里是 false（默认关）；没有开关的登录 / 推送 / 启动 / Service Worker / 键盘改动照旧先真机');
  const persist = !later && !auto && ticked(b, '较大风险') && needsPersist(b, files || [], src, srcDel);
  if (persist && !(has(b, '刷新后还在') && has(b, '换设备'))) bad.push('较大风险的 PR 描述里缺真机项两行，照抄补上（现在可以不勾，合并前再勾）：`- [ ] 真机：刷新后还在`、`- [ ] 真机：换设备 / 换浏览器登录同一账号还在`（自动测试覆盖了就改写一行「持久化自动覆盖：场景名」，不用真机）');
  if (flagTest && Date.parse(created) >= Date.parse('2026-12-21T00:00:00Z')) { const miss = deviceFlags(b).filter(f => !flagTest(f)); if (miss.length) bad.push(`真机清单里点名了预览开关 ${miss.map(f => '?' + f + '=').join('、')}，但 tests/ 里没有同名开关的用例：先补测试证明开关在预览上真的生效，再请人用手机看（R029）；不是开关就别写成 ?xx= 的样子`) }
  const ui = Date.parse(created) >= Date.parse('2026-12-15T00:00:00Z') ? uiFiles(files, src) : [];
  if (ui.length && !/真机清单\s*[:：]\s*免[（(][^）)]{4,}[）)]/.test(b)) {
    const items = devSec(b).split('\n').filter(l => /^\s*- \[[ xX]\]\s*\S/.test(l) && !/\]\s*(\d+\.\s*)?[（(]/.test(l));   // 模板占位「1. （…）」不算
    if (!items.length) bad.push(`改了输入框 / 键盘 / 弹层 / 表单（${ui.slice(0, 3).join('、')}${ui.length > 3 ? ' 等' : ''}）：描述要有「## 真机清单」一节，至少一条 \`- [ ] 1. 预览站点哪几下、期望看到什么\`，开草稿就请人用手机看，不等全绿；确实不用真机写「真机清单：免（理由）」`);
    else if (merge && !later && items.some(l => /- \[ \]/.test(l))) bad.push('「真机清单」还有没勾的项：拿手机看过的人回话后由 PR 主人勾（不替人勾）；暂时没人能看就登记 docs/owner_todos/<id>.json（预览地址 + 编号步骤）并结束本轮；确实不用看才改成「免（理由）」');
  }
  if (merge) {
    if (persist && has(b, '刷新后还在') && !ticked(b, '刷新后还在')) bad.push('真机项「刷新后还在」没勾');
    if (persist && has(b, '换设备') && !ticked(b, '换设备')) bad.push('真机项「换设备 / 换浏览器登录同一账号还在」没勾');
    // 12-31（L 档，提案 #2161）：后台小改（tools/lib/admin_lite.mjs 判定）可用「截图：」+ 图片代替这一勾
    if (!later && front && has(b, '前台改动：真机') && !ticked(b, '前台改动：真机') && !(lite && shotLine(b))) bad.push('「前台改动：真机在预览站看过画面」没勾' + (lite ? '（后台小改可改写一行「截图：」附改动处截图）' : ''));
  }
  return bad;
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const n = process.argv[2], merge = process.argv.includes('--merge'), R = REPO;
  if (!n) { console.error('用法：node tools/pr_body_check.mjs <PR号> [--merge]'); process.exit(2) }
  // 读接口失败（404 除外）≠ 描述没过：退出码 3 = 环境问题，结果未知
  const gh = a => { try { return JSON.parse(execFileSync('gh', ['api', ...a], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] })) } catch (e) {
    const why = String(e.stderr || e.message).split('\n')[0].slice(0, 120); if (/HTTP 404/.test(why)) throw e;
    console.log(`⚠️ 环境问题（限流 / 网络），结果未知：读接口失败（${why}）。没判红，过一会重跑。`); process.exit(3) } };
  const pr = gh([`repos/${R}/pulls/${n}`]), fl = gh(['--paginate', `repos/${R}/pulls/${n}/files?per_page=100`]), files = fl.map(f => f.filename);
  const md = Object.fromEntries(fl.filter(f => /\.md$/.test(f.filename) && f.patch).map(f => [f.filename, addedLines(f.patch)]));   // 没有 patch（过大 / 二进制）的跳过
  const src = Object.fromEntries(fl.filter(f => /^src\//.test(f.filename) && f.patch).map(f => [f.filename, addedLines(f.patch)]));
  const srcDel = Object.fromEntries(fl.filter(f => /^src\//.test(f.filename) && f.patch).map(f => [f.filename, removedLines(f.patch)]));
  const addedTests = fl.filter(f => /^tests\//.test(f.filename) && f.patch).flatMap(f => addedLines(f.patch)).join('\n');
  const flagTest = f => addedTests.includes(f) || spawnSync('git', ['grep', '-q', '-F', f, 'origin/main', '--', 'tests'], { stdio: 'ignore' }).status === 0;
  const scenarios = autoNames(pr.body).length ? fsScenarios(Buffer.from(gh([`repos/${R}/contents/tests/e2e/fullstack.mjs?ref=${pr.head.sha}`]).content, 'base64').toString('utf8')) : null;   // 读 PR 头上的版本（工作流只稀疏检出 tools/）
  const readJson = f => JSON.parse(Buffer.from(gh([`repos/${R}/contents/${f}?ref=${pr.head.sha}`]).content, 'base64').toString('utf8'));
  let flags = null;
  if (FLAG_DEFER.test(pr.body || '')) {
    let small = []; try { small = gh([`repos/${R}/contents/tests/spec/release_contract.d?ref=${pr.head.sha}`]).filter(f => f.name.endsWith('.json')) } catch { /* 404 = 没有这个目录 */ }
    flags = mergeFlags([readJson('tests/spec/release_contract.json'), ...small.map(f => readJson(f.path))]);
  }
  // PR 头上没有台账 / 读不到时 gh() 会按环境问题退出，不误判红
  const ledger = /\bD:[a-z0-9]/.test(pr.body || '') ? Buffer.from(gh([`repos/${R}/contents/docs/${encodeURIComponent('决定台账.md')}?ref=${pr.head.sha}`]).content, 'base64').toString('utf8') : null;
  const L = adminLite(fl); if (L.ok) console.log(`ℹ️ 按 L 档（后台小改轻流程，#2161）：${L.why}；浏览器测试只跑后台相关，真机项可用「截图：」代替`);
  const bad = checkBody(pr.body, files, { title: pr.title, ledger, merge, created: pr.created_at, md, src, srcDel, flagTest, scenarios, flags, lite: L.ok });
  const note = assertNote(assertDelta(fl)); if (note) console.log(note);
  bad.forEach(x => console.log('❌ ' + x)); if (!bad.length) console.log('✅ PR 描述核对通过' + (merge ? '（含真机项）' : ''));
  process.exit(bad.length ? 1 : 0);
}
