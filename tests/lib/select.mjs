// 选测试的规则（10-30）：run_all.mjs 的 --changed / --failed 用。全是纯函数，tests/unit/select.mjs 直接测。
//
// --changed  按改动的文件挑「相关的」测试（取代每轮手选 --grep）。规则在下面的 RULES：
//            [文件路径的正则, [测试名里含的字, ...]]；测试名用 substring 匹配，和 --grep 一样。
//            新增源文件目录、新增测试时，同步改这里（unit/select 会核对每个「字」至少匹配一个真实的测试名）。
// --failed   只重跑「失败过、之后还没通过」的项。名单存在 tests/reports/failed.json，每次跑完按结果更新。

// 任何改动都跑的基础项（和提交前检查一样，几秒）
export const BASE = ['static/', 'unit/'];

// 改了这些就影响所有测试：不挑了，跑整个范围（--changed 隐含快速档）
const HARNESS = /^tests\/(run_all\.mjs|lib\/)/;

// 不对应任何测试：文档、图片、物料、CI 配置（CI 自己跑自己）、回归快照（回归只在完整档）
const IGNORE = /(\.(md|png|webp|jpe?g|svg|zip)|^\.gitignore)$|^(marketing|icons|site|备份)\/|^(privacy|terms)\.html$|^\.github\/|^tests\/(snapshots|reports)\/|^wrangler\.jsonc$/;

// 顺序无关：一个文件匹配多条就取并集
// 12-18（#1572 C）：冒烟集——公共层兜底规则（改了 src/shared|pwa|web 下、又没有更具体规则的文件）在 --smoke 时只选这些，全量交 CI（tests.yml 分片并行）。
//   选的是各条主路径的代表：DOM 完整性、分享浮层、加到桌面、整页流程、真实模式读写 / 聊天 / 邀请 / 安全、登录、会话丢失、键盘 aria 臂、网页登录版式。
export const SMOKE = ['frontend/dom_integrity', 'frontend/share_sheet', 'frontend/a2hs', 'frontend/nbqflow', 'frontend/real_', 'frontend/sb_login', 'frontend/session_lost', 'frontend/kb_aria', 'frontend/web_login_layout'];

export const RULES = [
  // 前台
  [/^(sw\.js|manifest\.webmanifest|tools\/site\.mjs|functions\/.*\.js|server\/og\/|icons\/)/, ['unit/static_refs']],   // 静态资源 404 守卫（C1）
  [/^vendor\//, ['frontend/vendor_load', 'frontend/csp', 'frontend/site', 'unit/vendor_local']],   // 第三方库本站托管（L5）
  [/^src\/(shared|pwa|web)\/side\/|^src\/(pwa|web)\/side\//, ['side', 'e2e/sb', 'visual/']],
  [/^src\/pwa\/(script\/0261|style\/0305)|^tests\/(frontend\/nbqflow\.js|unit\/nbqflow_contract\.mjs)/, ['frontend/nbqflow', 'unit/nbqflow_contract']],   // NbqFlow 整页流程（ADR 0021）
  [/^src\/shared\/script\/0490/, ['unit/sb_auth', 'sb_login', 'frontend/real_data', 'frontend/real_write', 'frontend/handoff', 'frontend/session_lost']],
  [/^server\/api\/jwt\.mjs$/, ['pg/api_handoff']],
  [/^server\/api\/(bot_ua\.mjs|handler\.mjs)$|^functions\/api\/|^worker\/index\.mjs$/, ['unit/events_ua_filter']],   // 埋点入口过滤自动化流量（11-27）
  [/^(tools\/lib\/release_hold\.mjs|\.githooks\/pre-push|tools\/(pr_merge|pr_say|handoff_check)\.(sh|mjs))$/, ['unit/release_hold', 'unit/merge_gate_integrity', 'unit/release_safety']],   // 发布暂停标记与合并 / 推送闸门（ADR 0016 修订 2）
  [/^src\/shared\/script\/0495/, ['frontend/e2e_fullstack', 'unit/nbq_net', 'frontend/real_data', 'frontend/real_write', 'frontend/real_invite', 'frontend/real_chat', 'frontend/real_safety', 'frontend/real_after', 'frontend/session_lost']],
  [/^src\/shared\/script\/0290/, ['frontend/real_after']],
  [/^src\/shared\/script\/0150/, ['frontend/real_invite']],
  [/^src\/shared\/script\/0190/, ['frontend/real_chat', 'frontend/chat_sys', 'frontend/dom_integrity']],
  [/^src\/shared\/script\/0(050|060)/, ['frontend/dom_integrity']],
  [/^src\/(shared|admin)\/script\/0(040|050|060|020)|^server\/migrations\/20261129_avatar_animal_trim/, ['unit/avatar_animals', 'pg/avatar_animal_trim']],   // 动物头像清单三处一致 + 缩减迁移
  [/^src\/(shared|pwa|web)\/style\//, ['frontend/dom_integrity']],
  [/^src\/shared\/script\/0420/, ['frontend/real_safety']],
  [/^src\/shared\/script\/0(310|465|470)|^src\/shared\/style\/0125|^src\/(pwa|web)\/script\/0240/, ['frontend/share_sheet', 'frontend/shot_fallback', 'static/share_sheet_guard']],   // 分享浮层（统一组件 NbqShare）
  [/^src\/(pwa|web)\/script\/0(260|270)/, ['frontend/real_safety']],
  [/^src\/(shared|pwa|web)\//, ['frontend/', 'visual/'], SMOKE],   // 兜底：--smoke 时换成冒烟集（第三项）
  [/^南伴球_(PWA|Web)\.html$/, ['frontend/', 'visual/']],
  [/^南伴球_场边设计稿/, ['side_design']],
  // 后台
  [/^src\/admin\/|^南伴球_后台/, ['admin/', 'e2e/sb', 'e2e_admin']],
  [/^(server\/migrations|schema\.d)\/\d+_\w*(social|club)\w*\.sql$|^tests\/pg\/admin_social\.mjs$/, ['frontend/e2e_admin_social']],   // #2210：俱乐部 / 社交库结构 → 后台「俱乐部活动待核对」端到端
  // 前台测试的公用件（#2210）：谁 require 它就选谁；漏登记时 unit/select 会红
  [/^tests\/frontend\/helpers\/geom\.js$/, ['frontend/dact_overlap', 'frontend/growth_write']],
  [/^tests\/frontend\/helpers\/ux\.js$/, ['frontend/ux_aodate', 'frontend/ux_aorow']],
  // 数据库
  [/^schema(\.sql$|\.d\/.*\.sql$)/, ['schema/', 'pg/', 'frontend/e2e_fullstack']],
  [/^server\/api\//, ['pg/api', 'frontend/e2e_fullstack']],
  [/^server\/api\/handler\.mjs$|^schema(\.sql$|\.d\/.*\.sql$)|^tests\/lib\/xss_fields\.js$/, ['pg/xss_fields', 'frontend/xss']],   // #52：接口字段 ↔ 投毒清单
  [/^schema(\.sql$|\.d\/.*\.sql$)|^server\/migrations\/\d+_growth\w*\.sql$|^tests\/e2e\/growth\.mjs$/, ['frontend/e2e_growth', 'pg/growth']],   // #1287：手帐库函数的端到端
  // 服务端
  [/^server\/seed\/|^tools\/venues_seed\.mjs$|^src\/shared\/script\/0080-数据\.js$/, ['pg/venues_seed', 'pg/venue_aliases']],
  [/^server\/migrations\/20261202_venue_aliases\.sql$/, ['pg/venue_aliases', 'pg/venues_seed']],   // ADR 0022 第 2 步：别名表 + 改名迁移
  [/^server\/migrations\/20261203_admin_venue_alias\.sql$/, ['pg/admin_venues', 'pg/venue_aliases']],   // ADR 0022 第 2 步后半：后台增删别名函数
  [/^server\/social\/check\.mjs$|^server\/migrations\/(20270223_club_audit|20270305_club_audit_shared_geo|20270307_social_watchdog)\.sql$/, ['pg/club_audit', 'pg/venue_social_monitor', 'unit/social_watch']],   // 俱乐部 A1：每日检查与资料盘点
  [/^server\/migrations\/(20270228_on_switches|20261230_venue_suggestions_v2)\.sql$/, ['frontend/e2e_admin_social']],   // #2210：这个端到端直接读写 app_switches / venue_suggestions，文件名里没有 social
  [/^server\/migrations\/20270228_on_switches\.sql$/, ['pg/admin_switches', 'pg/switches', 'pg/sb_photo', 'unit/release_safety']],   // 远程开放键 on_*（ADR 0017 修订 1）
  [/^server\/migrations\/20270304_club_profile_candidates\.sql$/, ['pg/club_profile_candidates', 'pg/venue_social', 'pg/venue_social_corrections']],   // 俱乐部坐标 / 场地数 / 座机候选（#1988）
  [/^server\/migrations\/20270227_social_website_candidates\.sql$|^server\/social\/watch\.mjs$/, ['pg/social_website_candidates', 'unit/social_watch']],   // 俱乐部官网候选（A2）
  [/^server\/migrations\/20270226_social_watch_catchup\.sql$/, ['pg/social_watch_catchup', 'pg/social_session_reads', 'pg/venue_social', 'pg/venue_social_monitor', 'pg/venue_social_pipeline']],   // 草稿缺逐场证据 → 来源次日补读
  [/^server\/migrations\/20270303_social_discover_candidates\.sql$|^server\/social\/discover\.mjs$/, ['pg/social_discover_candidates', 'unit/social_discover', 'unit/social_watch']],   // 深读候选进待审核
  [/^server\/migrations\/20270302_social_live_reads\.sql$/, ['pg/social_session_reads', 'pg/social_watch_catchup', 'pg/venue_social_autopause', 'pg/admin_social', 'unit/social_watch']],   // 已上线场次也逐场比对，对不上放提醒
  [/^server\/migrations\/20270230_social_read_strict\.sql$/, ['pg/social_session_reads', 'pg/social_watch_catchup', 'pg/admin_social', 'pg/venue_social', 'pg/venue_social_monitor', 'pg/venue_social_pipeline', 'unit/social_watch', 'unit/social_verify']],   // 程序读到一致：标准补严
  [/^server\/migrations\/20270225_social_session_reads\.sql$|^server\/social\/watch\.mjs$/, ['pg/social_session_reads', 'pg/venue_social', 'unit/social_watch']],   // 程序读原页的逐场证据 + 整批通过
  [/^server\/social\/fetch\.mjs$|^server\/migrations\/20270224_social_watch_ta\.sql$/, ['pg/social_watch_ta', 'unit/social_watch', 'unit/social_verify', 'unit/social_discover']],   // 读页程序与抓取范围对账（12-31 读 TA 页面）
  [/^src\/shared\/script\/(0080-数据|0185-球场别名|0186-球场搜索)\.js$/, ['unit/venue_search', 'unit/ven_map_url']],                  // ADR 0022：球场搜索引擎 + 别名
  [/^src\/shared\/script\/(0150|0185|0186|0180)-|^src\/(pwa|web)\/script\/0260-/, ['frontend/venue_pick']],   // 三处球场搜索框
  [/^src\/shared\/script\/(0150|0180|0495)-|^src\/shared\/side\/0070-|^src\/(pwa|web)\/script\/0260-|^tests\/frontend\/venue_add_real\.js$/, ['frontend/venue_add_real', 'unit/custom_venue_writes']],   // 真实模式自填球场闸门（方案 11-30 P1）
  [/^server\/api\/|^functions\/api\/|^worker\/|^package(-lock)?\.json$/, ['unit/api', 'pg/api', 'frontend/site']],
  [/^server\/(notify|ops|admin)\/|^server\/(routes|headers)\./, ['pg/', 'admin/']],
  [/^server\/admin\/|^functions\/admin\/|^worker\/|^tools\/site\.mjs$/, ['pg/admin_api', 'pg/admin_reports', 'pg/admin_venues', 'pg/admin_users', 'pg/admin_games', 'static/admin_api_routes', 'e2e_admin_login']],   // #27：后台接口
  [/^tools\/(lib\/qr|admin_create)\.mjs$/, ['static/qr_encode']],                                         // #27：二维码
  [/^server\/og\/|^functions\/(g|p)\//, ['unit/og', 'unit/site_route', 'frontend/wx_share', 'frontend/site']],
  [/^server\/site_route\.mjs$|^functions\/_middleware\.js$/, ['unit/site_route', 'frontend/site']],
  [/^sw\.js$|^manifest\.webmanifest$/, ['frontend/a2hs', 'frontend/push_open_late', 'frontend/site', 'unit/site_route', 'unit/sw_offline']],
  [/^tools\/(site|build|lint)\./, ['static/build', 'static/lint', 'frontend/site', 'unit/site_route']],
  [/^tools\/growth_metrics\.sql$/, ['pg/growth_metrics']],                                                 // #992：手帐指标查询
  [/^tools\/weekly_metrics\.mjs$/, ['unit/weekly_metrics']],                                              // 11-07：研发周报
  [/^tests\/spec\//, ['static/check', 'schema/', 'admin/consist']],
  [/^tests\/visual\//, ['visual/']],
  [/^tests\/场边\//, ['side_design']],
  [/^tests\/(schema|pg|lint)\//, ['schema/', 'pg/']],
];

// 测试文件本身：tests/<套件>/<名>.<后缀> → 同名的测试
const TEST_FILE = /^tests\/([a-z0-9_]+)\/([^/]+?)\.(?:mjs|js|cjs|py)$/;

export function selectByChanged(files, { smoke = false } = {}) {
  const tokens = new Set(BASE), unmatched = [], ignored = [];
  let all = false, smoked = false;
  for (const f of files) {
    if (HARNESS.test(f)) { all = true; continue }
    if (IGNORE.test(f)) { ignored.push(f); continue }
    let hit = false;
    for (const [re, ts, sm] of RULES) if (re.test(f)) { (smoke && sm ? sm : ts).forEach(t => tokens.add(t)); if (smoke && sm) smoked = true; hit = true }
    const m = f.match(TEST_FILE);
    if (m) { tokens.add(m[1] + '/' + m[2]); if (m[1] === 'e2e') tokens.add('frontend/e2e_' + m[2]); hit = true }   // tests/e2e/x.mjs 多数登记成 frontend/e2e_x（#2210）
    if (!hit) unmatched.push(f);
  }
  return { all, tokens: [...tokens], unmatched, ignored, smoked };
}

// 这个测试名是否被选中
export const matches = (id, tokens) => tokens.some(t => id.includes(t));

// 跑完后更新「失败过、还没通过」的名单：这次跑了的，通过 → 移出，失败 → 加入；没跑的原样保留
export function updateFailed(prev, results) {
  const set = new Set(prev || []);
  for (const r of results) r.ok ? set.delete(r.id) : set.add(r.id);
  return [...set].sort();
}

// --failed 要重跑的名单里，有哪些在这一档里不存在（比如完整档才有的项，却加了 --quick）
export const missingFrom = (failed, allIds) => failed.filter(id => !allIds.includes(id));

// ---------- 回归测试也按改动挑（11-04） ----------
// 回归测试（tests/regression，22 个）平时只在完整档跑。11-03 改了「邮件默认不发、不问邮箱」，r40 / r57 还按旧规则断言，
// 直到 11-04 跑完整档才发现。现在 --changed 读改动的 diff：改动行和 hunk 标题（git 自动带上所在函数那一行）里的标识符
// ——函数名、变量名、元素 id、data-属性值——哪个回归测试的源码里出现了，就把它也选上（快速档里也跑）。
// 只取「定义」类的名字：改动行和上下文行里定义的函数和常量（function X、const X=、X=function）、hunk 标题里所在的函数、元素 id、data-属性值。
// 再去掉通用名字：在一半以上回归测试里都出现的（setWho、GAMES 这类每个测试都用），不然一改就全选。
export function touchedNames(diff) {
  const out = new Set(), add = x => { if (x && x.length >= 4) out.add(x) };
  for (const line of String(diff).split('\n')) {
    const h = line.match(/^@@[^@]*@@ ?(.*)$/);
    const s = h ? h[1] : /^[+\- ](?![+-]{2})/.test(line) ? line.slice(1) : null;   // 改动行 + 紧挨着的上下文行（被改的往往是上一行定义的函数体）
    if (!s) continue;
    for (const m of s.matchAll(/(?:function\s+|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)/g)) add(m[1]);
    for (const m of s.matchAll(/(?:^|[;{,\s])([A-Za-z_$][\w$]*)\s*=\s*(?:\(|function|async)/g)) add(m[1]);
    for (const m of s.matchAll(/\bid=["'`]([\w-]+)/g)) add(m[1]);
    for (const m of s.matchAll(/\bdata-[\w-]+=["'`]([\w-]+)/g)) add(m[1]);
  }
  return [...out];
}
// 哪些回归测试用到了这些名字（整词匹配）。sources：{ 'regression/r40': 源码文本, ... }
export function regressionHits(names, sources) {
  const ids = Object.keys(sources); if (!names.length || !ids.length) return [];
  const words = Object.fromEntries(ids.map(id => [id, new Set(sources[id].match(/[A-Za-z_$][\w$-]*/g) || [])]));
  const keep = names.filter(n => ids.filter(id => words[id].has(n)).length <= Math.max(1, ids.length / 2));
  return ids.filter(id => keep.some(n => words[id].has(n))).sort();
}
