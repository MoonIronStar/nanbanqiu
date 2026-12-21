#!/usr/bin/env node
/* =====================================================================
 * 南伴球 · 测试总入口
 *   node tests/run_all.mjs                 完整测试（约 25–40 分钟）
 *   node tests/run_all.mjs --quick         快速测试（约 6–10 分钟）：静态 + 数据库 + 核心流程 + 后台一致性 + 一个时间点的演示
 *   node tests/run_all.mjs --only=static,schema     只跑指定的套件（static / unit / schema / pg / frontend / visual / admin / regression）
 *   node tests/run_all.mjs --update-snapshots       确认改动无误后，用这次的输出更新回归快照
 *   node tests/run_all.mjs --list          只列出会跑哪些测试
 *   --grep=sb_,rate,api   只跑名字里含这些字的测试（每一小轮只跑相关的，10-26 定）
 *   --skip=visual         不跑指定的套件（本地字体和 CI 不同，截图对比在本地必然不一致：本地一律 --changed --skip=visual，截图交给 CI）
 *   --fast                跳过最慢的几项（pg/perf@一年 约 9 分钟）；收尾时不加
 *   --jobs=N              同时跑 N 项（默认 = CPU 数，最多 4）；性能测试总是单独跑，不和别的抢 CPU
 *   --changed[=<ref>]     按改动的文件挑相关测试（规则在 tests/lib/select.mjs）：不带 ref = 没提交的改动 + 新文件；带 ref = 和它的差别（如 origin/main）。隐含 --quick（不含回归和全部时间点）；没有对应规则的文件会列出来
 *   --shard=i/n           把这一档平均分成 n 份、只跑第 i 份（CI 用：n 台机器并行；11-11）。按 tests/spec/test_weights.json 的用时做确定性的均衡分配（没登记的按默认用时），
 *                         同样的参数、同样的测试清单 → 每台机器算出同样的分法；所有份合起来 = 不分片的全部，互不重复（tests/unit/shard 守着）
 *                         本机还会把改过的浏览器测试再跑 2 次，并对改动前的 src 跑 1 次（tests/lib/rerun.mjs；NBQ_RERUN=0 可关）
 *   --smoke              （配 --changed）公共层兜底规则只选冒烟集（select.mjs SMOKE），全量交 CI；全绿只盖 nbq_smoke_ok 戳，不盖全量戳（#1572 C）
 *   --failed              只重跑「失败过、之后还没通过」的项（名单 tests/reports/failed.json，每次跑完自动更新）；和 --changed 一起用 = 两者的并集
 * 环境变量：
 *   NBQ_FAILED_FILE  失败名单的位置（默认 tests/reports/failed.json；单元测试用）
 *   NBQ_DIR        被测文件所在目录（默认 tests 的上一级）
 *   NBQ_CACHE      依赖缓存目录（默认 ~/.cache/nbq-tests），数据库测试的 PGlite 装在这里
 *   NBQ_CHROMIUM   Chromium 路径（默认 /opt/pw-browsers/chromium，Mac 上没有它就用系统 Chrome，都没有用 Playwright 自带的）
 * 退出码：0 = 全部通过；1 = 有失败；2 = 环境不满足（会说明缺什么、怎么装）
 * 报告：tests/reports/<时间>/summary.md、results.json、logs/<测试>.log
 * ===================================================================== */
import { spawn, execSync, execFileSync } from 'child_process';
import { cleanGitEnv } from './lib/git_env.mjs';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { selectByChanged, matches, updateFailed, missingFrom, touchedNames, regressionHits } from './lib/select.mjs';
import { writeStamp, stampable, smokeStampable } from './lib/stamp.mjs';
import { rerunChanged } from './lib/rerun.mjs';
import { pgReady, splitNoDb } from './lib/nodb.mjs';
import browser from './lib/browser.js';
// 11-10（环境假设第二次）：CI 两个工作流都设了 TZ=Australia/Melbourne，本地 / 云端会话却用机器时区（常是 UTC），
//   同一个测试本地红、CI 绿（real_invite 在 Node 里造的 09:00 变 20:00，被误判成「本来就坏」）。本地也固定成和 CI 一样；NBQ_TZ 可改。
process.env.TZ = process.env.NBQ_TZ || 'Australia/Melbourne';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(process.env.NBQ_DIR || path.join(HERE, '..'));
const CACHE = path.resolve(process.env.NBQ_CACHE || path.join(os.homedir(), '.cache', 'nbq-tests'));
const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true] }));
const QUICK = !!args.quick || !!args.changed, UPDATE = !!args['update-snapshots'], ONLY = args.only ? String(args.only).split(',') : null, SKIP = args.skip ? String(args.skip).split(',') : (args.changed && !process.env.CI ? ['visual'] : null);   // 11-04：本地 --changed 默认不跑截图对比（本地字体和基准不同，必然不一致；截图在 CI 跑）。要跑就写 --skip=none
const GREP = args.grep ? String(args.grep).split(',').filter(Boolean) : null, FAST = !!args.fast, JOBS = Math.max(1, Math.min(4, +args.jobs || os.cpus().length));
const STAMP = new Date().toLocaleString('sv-SE', { timeZone: 'Australia/Melbourne' }).replace(' ', '_').replace(/:/g, '-');   // 墨尔本时间
const OUT = path.join(HERE, 'reports', STAMP), LOGS = path.join(OUT, 'logs'), WORK = path.join(os.tmpdir(), 'nbq-work-' + STAMP);
const PRELOAD = path.join(HERE, 'lib', 'preload.js');
const SPEC = path.join(HERE, 'spec', 'events_spec.md');
// ---------- 生成文件（ADR 0011）：三个页面 HTML 和 _bundle.sql 不入库，入口先按 src / 迁移现生成（本地、CI 一致；单个测试直接 node 跑之前也要先生成一次）----------
if (!args.list) for (const s of ['build.mjs', 'migrate_bundle.mjs']) {
  try { execFileSync(process.execPath, [path.join(DIR, 'tools', s)], { stdio: 'pipe', encoding: 'utf8' }) }
  catch (e) { console.error(`生成文件失败：node tools/${s}\n${e.stdout || ''}${e.stderr || ''}`); process.exit(1) }
}

// ---------- 时间点：覆盖早上、白天、深夜（夜间免打扰）、凌晨、周三晚上（每周重复的局刚过） ----------
const TIMES_FULL = ['2026-10-14T07:50:00+11:00', '2026-10-14T15:10:00+11:00', '2026-10-14T22:55:00+11:00', '2026-10-17T23:40:00+11:00', '2026-10-18T05:30:00+11:00'];
const TIMES = QUICK ? ['2026-10-14T15:10:00+11:00'] : TIMES_FULL;

// ---------- 判定规则 ----------
const NOISE = /agent-proxy|connect_rejected|For details: curl|^\s*-\s+[a-z0-9.-]+:443|oldest \d+ not shown|^\[slow-action\]|^\s*$/;
const COMMON_FORBID = [/^FAIL\b/m, /\b(TypeError|ReferenceError|SyntaxError|RangeError)\b/, /Cannot read propert/, /^\[ ['"`]/m, /errors \[ ['"]/, /Error: page\.|Timeout \d+ms exceeded/];
const T = [];
const add = (suite, id, cmd, o = {}) => { if (T.some(t => t.id === id)) throw new Error(`测试名重复：${id}（合并 main 后同一项被注册了两次？删掉多的那行）`); return T.push({ suite, id, cmd, timeout: o.timeout || 300, pass: o.pass || [], forbid: o.forbid ?? COMMON_FORBID, snapshot: !!o.snapshot, env: o.env || {}, needsExit0: o.needsExit0 ?? true, cwd: o.cwd, db: !!o.db, solo: !!o.solo, slow: !!o.slow }) };

add('static', 'static/check', ['node', path.join(HERE, 'static/check.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 120 });
// 前台两端的错误提示 = 接口规格的错误码表（4f-3）
add('static', 'static/api_err', ['node', path.join(HERE, 'static/api_err.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/worker_runtime_guard', ['node', path.join(HERE, 'static/worker_runtime_guard.mjs'), DIR], { pass: [/worker_runtime_guard: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/xss_static', ['node', path.join(HERE, 'static/xss_static.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 60 });
// 事务池守卫（#136）：server/ 里不许出现会话级 SET / LISTEN / 会话级 advisory lock / 命名预处理语句
add('static', 'static/txpool_guard', ['node', path.join(HERE, 'static/txpool_guard.mjs'), DIR], { pass: [/txpool_guard: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/legal_pages', ['node', path.join(HERE, 'static/legal_pages.mjs'), DIR], { pass: [/legal_pages: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/sb_topics_v2', ['node', path.join(HERE, 'static/sb_topics_v2.mjs'), DIR], { pass: [/sb_topics_v2: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/notif_kind_cover', ['node', path.join(HERE, 'static/notif_kind_cover.mjs'), DIR], { pass: [/notif_kind_cover: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/domain_origin', ['node', path.join(HERE, 'static/domain_origin.mjs'), DIR], { pass: [/domain_origin: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/admin_perms', ['node', path.join(HERE, 'static/admin_perms.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/qr_encode', ['node', path.join(HERE, 'static/qr_encode.mjs'), DIR], { pass: [/qr_encode: \d+ 通过, 0 失败/], timeout: 60 });
add('static', 'static/admin_api_routes', ['node', path.join(HERE, 'static/admin_api_routes.mjs'), DIR], { pass: [/admin_api_routes: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/api_contract', ['node', path.join(HERE, 'static/api_contract.mjs'), DIR], { pass: [/api_contract: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/persist_audit', ['node', path.join(DIR, 'tools/persist_audit.mjs')], { pass: [/persist_audit: \d+ 处改动已登记, 0 处未登记；\d+ 个无读回仓库已登记, 0 个未登记/], timeout: 60 });
add('static', 'static/input_audit', ['node', path.join(DIR, 'tools/input_audit.mjs')], { pass: [/input_audit: \d+ 个输入框, 0 个问题/], timeout: 60 });
add('static', 'static/action_audit', ['node', path.join(DIR, 'tools/action_audit.mjs')], { pass: [/action_audit: \d+ 个动作, 0 个未归类, 0 个写法不对/], timeout: 60 });
add('static', 'static/class_css', ['node', path.join(HERE, 'static/class_css.mjs'), DIR], { pass: [/class_css: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/share_sheet_guard', ['node', path.join(HERE, 'static/share_sheet_guard.mjs'), DIR], { pass: [/share_sheet_guard: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/notif_state_guard', ['node', path.join(HERE, 'static/notif_state_guard.mjs'), DIR], { pass: [/notif_state_guard: \d+ passed, 0 failed/], timeout: 60 });
add('static', 'static/migration_audit', ['node', path.join(DIR, 'tools/migration_audit.mjs')], { pass: [/migration_audit: \d+ 个迁移（旧迁移基线 \d+ 个，检查 \d+ 个）, 0 个问题/], timeout: 60 });
add('static', 'static/doc_budget', ['node', path.join(DIR, 'tools/doc_budget.mjs')], { pass: [/doc_budget: \d+ 份文档, 0 份超预算, 0 份缺失/], timeout: 60 });
// 两个前台 HTML = src/ 拼出来的（R0）
add('static', 'static/build', ['node', path.join(HERE, 'static/build.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 120 });
// 「异步回来抢画面」守卫：等数据后自动打开画面必须走 lateBusy，用户点击发起的进豁免清单
add('static', 'static/actionbar_pad_guard', ['node', path.join(HERE, 'static/actionbar_pad_guard.mjs'), DIR], { pass: [/actionbar_pad_guard: \d+ passed, 0 failed/], timeout: 60 });   // 12-18 底栏高度可变而留白写死：.pscroll 底部留白必须跟 --act-h
add('static', 'static/late_open_guard', ['node', path.join(HERE, 'static/late_open_guard.mjs'), DIR], { pass: [/late_open_guard: \d+ passed, 0 failed/], timeout: 120, env: { NBQ_CACHE: CACHE } });
// 前台脚本的代码检查：没定义的名字、重复声明……（R0，ESLint 版本见 tests/lint/package.json）
add('static', 'static/lint', ['node', path.join(HERE, 'static/lint.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 180, env: { NBQ_CACHE: CACHE } });
add('static', 'static/cities_front', ['node', path.join(HERE, 'static/cities_front.mjs'), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 60 });
// 规则单元测试（E2）：页面里的纯规则直接在 Node 里测，不开浏览器，1 秒内
for (const f of fs.readdirSync(path.join(HERE, 'unit')).filter(f => f.endsWith('.mjs')).sort())
  add('unit', 'unit/' + f.replace(/\.mjs$/, ''), ['node', path.join(HERE, 'unit', f), DIR], { pass: [/\d+ passed, 0 failed/], timeout: 60 });
add('schema', 'schema/full', ['__schema__'], { pass: [/schema: \d+ statements, 0 errors/, /tests: \d+ blocks, 0 failed/, /dictionary: .* 0 differences/, /RESULT PASS/], timeout: 600 });
// 真实 PostgreSQL（+ PostGIS）：同时操作（4c）
add('pg', 'pg/race', ['node', path.join(HERE, 'pg/race.mjs')], { pass: [/\d+ passed, 0 failed/], timeout: 600 });
// 谁能读、谁能写（4e）：前台球友 / 后台运营 / 后台只读 / Supabase 公开角色逐条验证
add('pg', 'pg/rls', ['node', path.join(HERE, 'pg/rls.mjs')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
// 后端接口的数据库函数（4f）：按 api_spec.md 逐条测
add('pg', 'pg/api', ['node', path.join(HERE, 'pg/api.mjs')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('pg', 'pg/api2', ['node', path.join(HERE, 'pg/api2.mjs')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
// 定时任务（4g）
add('pg', 'pg/jobs', ['node', path.join(HERE, 'pg/jobs.mjs')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('pg', 'pg/notify', ['node', path.join(HERE, 'pg/notify.mjs')], { pass: [/notify: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/rate', ['node', path.join(HERE, 'pg/rate.mjs')], { pass: [/rate: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/risk', ['node', path.join(HERE, 'pg/risk.mjs')], { pass: [/risk: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/privacy', ['node', path.join(HERE, 'pg/privacy.mjs')], { pass: [/privacy: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_schema', ['node', path.join(HERE, 'pg/sb_schema.mjs')], { pass: [/sb_schema: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_api', ['node', path.join(HERE, 'pg/sb_api.mjs')], { pass: [/sb_api: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_read', ['node', path.join(HERE, 'pg/sb_read.mjs')], { pass: [/sb_read: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_photo', ['node', path.join(HERE, 'pg/sb_photo.mjs')], { pass: [/sb_photo: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_photo_read', ['node', path.join(HERE, 'pg/sb_photo_read.mjs')], { pass: [/sb_photo_read: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_config', ['node', path.join(HERE, 'pg/sb_config.mjs')], { pass: [/sb_config: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_api', ['node', path.join(HERE, 'pg/admin_api.mjs')], { pass: [/admin_api: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_reports', ['node', path.join(HERE, 'pg/admin_reports.mjs')], { pass: [/admin_reports: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/venue_aliases', ['node', path.join(HERE, 'pg/venue_aliases.mjs')], { pass: [/venue_aliases: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_venues', ['node', path.join(HERE, 'pg/admin_venues.mjs')], { pass: [/admin_venues: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_users', ['node', path.join(HERE, 'pg/admin_users.mjs')], { pass: [/admin_users: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_games', ['node', path.join(HERE, 'pg/admin_games.mjs')], { pass: [/admin_games: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin_user_ops', ['node', path.join(HERE, 'pg/admin_user_ops.mjs')], { pass: [/admin_user_ops: \d+ 通过, 0 失败/], timeout: 300 });   // 球友详情与处理 #27 第 4 步
add('pg', 'pg/avatar_animal_trim', ['node', path.join(HERE, 'pg/avatar_animal_trim.mjs')], { pass: [/avatar_animal_trim: \d+ 通过, 0 失败/], timeout: 300 });   // 动物头像缩减迁移：只清 5 种、可重复
add('pg', 'pg/admin_risk', ['node', path.join(HERE, 'pg/admin_risk.mjs')], { pass: [/admin_risk: \d+ 通过, 0 失败/], timeout: 300 });   // 风险提醒与规则 #27 第 4 步
add('pg', 'pg/admin_appeals', ['node', path.join(HERE, 'pg/admin_appeals.mjs')], { pass: [/admin_appeals: \d+ 通过, 0 失败/], timeout: 300 });   // 爽约申诉 #195
add('pg', 'pg/admin_sideline', ['node', path.join(HERE, 'pg/admin_sideline.mjs')], { pass: [/admin_sideline: \d+ 通过, 0 失败/], timeout: 300 });   // 场边举报 #27 第 4 步
add('pg', 'pg/admin_sideline_photos', ['node', path.join(HERE, 'pg/admin_sideline_photos.mjs')], { pass: [/admin_sideline_photos: \d+ 通过, 0 失败/], timeout: 300 });   // 场边照片审核 #393 P6c
add('pg', 'pg/map_layers', ['node', path.join(HERE, 'pg/map_layers.mjs')], { pass: [/map_layers: \d+ 通过, 0 失败/], timeout: 300 });   // 地图图层表 ADR 0033
add('pg', 'pg/map_api', ['node', path.join(HERE, 'pg/map_api.mjs')], { pass: [/map_api: \d+ 通过, 0 失败/], timeout: 300 });   // 地图图层接口与审核 ADR 0033
add('pg', 'pg/venue_social', ['node', path.join(HERE, 'pg/venue_social.mjs')], { pass: [/venue_social: \d+ 通过, 0 失败/], timeout: 300 });   // 球场 social 活动表、接口、审核、导入 ADR 0034
add('pg', 'pg/venue_social_http', ['node', path.join(HERE, 'pg/venue_social_http.mjs')], { pass: [/venue_social_http: \d+ 通过, 0 失败/], timeout: 300 });   // 球场 social 活动 HTTP 路由（S2b）
add('pg', 'pg/admin_social', ['node', path.join(HERE, 'pg/admin_social.mjs')], { pass: [/admin_social: \d+ 通过, 0 失败/], timeout: 300 });   // 球场 social 后台审核接口（S2b）
add('pg', 'pg/venue_social_seed', ['node', path.join(HERE, 'pg/venue_social_seed.mjs')], { pass: [/venue_social_seed: \d+ 通过, 0 失败/], timeout: 300 });   // 球场 social 采集数据导入迁移（tools/social_seed.mjs）
add('pg', 'pg/venue_social_seed', ['node', path.join(HERE, 'pg/venue_social_seed.mjs')], { pass: [/venue_social_seed: \d+ 通过, 0 失败/], timeout: 300 });   // 球场 social 采集数据导入迁移（server/seed/social_seed.mjs）
add('pg', 'pg/admin_admins', ['node', path.join(HERE, 'pg/admin_admins.mjs')], { pass: [/admin_admins: \d+ 通过, 0 失败/], timeout: 300 });   // 管理员与操作日志 #27 第 4 步
add('pg', 'pg/admin_cities_api', ['node', path.join(HERE, 'pg/admin_cities_api.mjs')], { pass: [/admin_cities_api: \d+ 通过, 0 失败/], timeout: 300 });   // 城市接口 #27 第 4 步
add('pg', 'pg/admin_switches', ['node', path.join(HERE, 'pg/admin_switches.mjs')], { pass: [/admin_switches: \d+ 通过, 0 失败/], timeout: 300 });   // 运行时开关后台接口 #49
add('pg', 'pg/internal_users', ['node', path.join(HERE, 'pg/internal_users.mjs')], { pass: [/internal_users: \d+ 通过, 0 失败/], timeout: 300 });   // 内部账号标记 #717 P2-1
add('pg', 'pg/switches', ['node', path.join(HERE, 'pg/switches.mjs')], { pass: [/switches: \d+ 通过, 0 失败/], timeout: 300 });   // 运行时开关：前台接口行为 #49
add('pg', 'pg/digest', ['node', path.join(HERE, 'pg/digest.mjs')], { pass: [/digest: \d+ 通过, 0 失败/], timeout: 300 });   // 每日球局海报 ADR 0018 PR1：口径 / 冻结 / 角色
add('pg', 'pg/idempotency', ['node', path.join(HERE, 'pg/idempotency.mjs')], { pass: [/idempotency: \d+ 通过, 0 失败/], timeout: 300 });   // 写接口幂等的数据库部分 #276
add('pg', 'pg/api_idem', ['node', path.join(HERE, 'pg/api_idem.mjs')], { pass: [/api_idem: \d+ 通过, 0 失败/], timeout: 300 });   // 写接口幂等的接口层 #276
add('pg', 'pg/api_handoff', ['node', path.join(HERE, 'pg/api_handoff.mjs')], { pass: [/api_handoff: \d+ 通过, 0 失败/], timeout: 300 });   // 登录交接：Safari → 桌面图标不用再登录（11-14）
add('pg', 'pg/admin_stats', ['node', path.join(HERE, 'pg/admin_stats.mjs')], { pass: [/admin_stats: \d+ 通过, 0 失败/], timeout: 300 });   // 统计白名单接口 #27 第 4 步
add('pg', 'pg/prompt_stats', ['node', path.join(HERE, 'pg/prompt_stats.mjs')], { pass: [/prompt_stats: \d+ 通过, 0 失败/], timeout: 300 });   // 提示看板 T8 #1432
add('pg', 'pg/admin_sb_config', ['node', path.join(HERE, 'pg/admin_sb_config.mjs')], { pass: [/admin_sb_config: \d+ 通过, 0 失败/], timeout: 300 });   // 场边配置接口 #27 第 4 步
add('pg', 'pg/watch_content', ['node', path.join(HERE, 'pg/watch_content.mjs')], { pass: [/watch_content: \d+ 通过, 0 失败/], timeout: 300 });   // 看球配置 M1 #1006
add('pg', 'pg/admin_watch_content', ['node', path.join(HERE, 'pg/admin_watch_content.mjs')], { pass: [/admin_watch_content: \d+ 通过, 0 失败/], timeout: 300 });   // 看球内容接口 #1006
add('pg', 'pg/watch_social', ['node', path.join(HERE, 'pg/watch_social.mjs')], { pass: [/watch_social: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第二批 M2 #1006
add('pg', 'pg/watch_member', ['node', path.join(HERE, 'pg/watch_member.mjs')], { pass: [/watch_member: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第三批 M3 #1006（#23）
add('pg', 'pg/watch_state', ['node', path.join(HERE, 'pg/watch_state.mjs')], { pass: [/watch_state: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第二批 #12 #1006
add('pg', 'pg/watch_stats', ['node', path.join(HERE, 'pg/watch_stats.mjs')], { pass: [/watch_stats: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第二批 #13b #1006
add('pg', 'pg/watch_posts', ['node', path.join(HERE, 'pg/watch_posts.mjs')], { pass: [/watch_posts: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第二批 #13 #1006
add('pg', 'pg/watch_chat', ['node', path.join(HERE, 'pg/watch_chat.mjs')], { pass: [/watch_chat: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第三批 #25 #1006
add('pg', 'pg/watch_join', ['node', path.join(HERE, 'pg/watch_join.mjs')], { pass: [/watch_join: \d+ 通过, 0 失败/], timeout: 300 });   // 看球第三批 #24 #1006
add('pg', 'pg/watch_cleanup', ['node', path.join(HERE, 'pg/watch_cleanup.mjs')], { pass: [/watch_cleanup: \d+ 通过, 0 失败/], timeout: 300 });   // 看球投票清理任务 #1006
add('pg', 'pg/api_layer', ['node', path.join(HERE, 'pg/api_layer.mjs')], { pass: [/api_layer: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/api_write', ['node', path.join(HERE, 'pg/api_write.mjs')], { pass: [/api_write: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/rackets', ['node', path.join(HERE, 'pg/rackets.mjs')], { pass: [/rackets: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/racket_series', ['node', path.join(HERE, 'pg/racket_series.mjs')], { pass: [/racket_series: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/buddies', ['node', path.join(HERE, 'pg/buddies.mjs')], { pass: [/buddies: \d+ 通过, 0 失败/], timeout: 300 });   // 球友 #110 PR-A
add('pg', 'pg/admin_buddies', ['node', path.join(HERE, 'pg/admin_buddies.mjs')], { pass: [/admin_buddies: \d+ 通过, 0 失败/], timeout: 300 });   // 球友统计 #110 PR-A3
add('pg', 'pg/utr', ['node', path.join(HERE, 'pg/utr.mjs')], { pass: [/utr: \d+ 通过, 0 失败/], timeout: 300 });   // 我的 UTR #101
add('pg', 'pg/admin_utr', ['node', path.join(HERE, 'pg/admin_utr.mjs')], { pass: [/admin_utr: \d+ 通过, 0 失败/], timeout: 300 });   // 我的 UTR 后台 #101
add('pg', 'pg/growth', ['node', path.join(HERE, 'pg/growth.mjs')], { pass: [/growth: \d+ 通过, 0 失败/], timeout: 300 });   // 我的网球手帐 #992
add('pg', 'pg/growth_assess', ['node', path.join(HERE, 'pg/growth_assess.mjs')], { pass: [/growth_assess: \d+ 通过, 0 失败/], timeout: 300 });   // 我的网球手帐 #992
add('pg', 'pg/growth_metrics', ['node', path.join(HERE, 'pg/growth_metrics.mjs')], { pass: [/growth_metrics: \d+ 通过, 0 失败/], timeout: 300 });   // 手帐指标查询 #992
add('frontend', 'frontend/e2e_fullstack', ['node', path.join(HERE, 'e2e/fullstack.mjs')], { db: true, pass: [/fullstack: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/e2e_admin_login', ['node', path.join(HERE, 'e2e/admin_login.mjs')], { db: true, pass: [/admin_login: \d+ 通过, 0 失败/], timeout: 600 });   // #27 B1 后台真登录 + 真模式外壳（真页面 ↔ 真 handleAdmin ↔ 真 PostgreSQL）；放 frontend 档：CI 的浏览器档才有 Chromium + PostgreSQL
add('frontend', 'frontend/e2e_admin_ops', ['node', path.join(HERE, 'e2e/admin_ops.mjs')], { db: true, pass: [/admin_ops: \d+ 通过, 0 失败/], timeout: 600 });   // #27 第 4 步起：后台真数据页的处理操作（真页面 ↔ 真 handleAdmin ↔ 真 PostgreSQL）
add('frontend', 'frontend/e2e_growth', ['node', path.join(HERE, 'e2e/growth.mjs')], { db: true, pass: [/growth_e2e: \d+ 通过, 0 失败/], timeout: 600 });   // 我的网球手帐 #992 ADR 0025 端到端：赛后「好了」→ 第二步记下 → 库里有、顶部卡消失、详情行变
add('frontend', 'frontend/e2e_sw_selfdestruct', ['node', path.join(HERE, 'e2e/sw_selfdestruct.mjs')], { pass: [/sw_selfdestruct: \d+ 通过, 0 失败/], timeout: 300 });   // #509 自毁 SW：真 Chromium 里换掉 /sw.js → 缓存清光、注销、只刷新一次、登录态保留、不死循环
add('pg', 'pg/api_read', ['node', path.join(HERE, 'pg/api_read.mjs')], { pass: [/api_read: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/pref_v2', ['node', path.join(HERE, 'pg/pref_v2.mjs')], { pass: [/pref_v2: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/api_events', ['node', path.join(HERE, 'pg/api_events.mjs')], { pass: [/api_events: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/venues_seed', ['node', path.join(HERE, 'pg/venues_seed.mjs')], { pass: [/venues_seed: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/digest_run', ['node', path.join(HERE, 'pg/digest_run.mjs')], { pass: [/digest_run: \d+ 通过, 0 失败/], timeout: 300 });   // 每日球局海报 PR2：发送程序 9:00 快照 / 9:45 提醒
add('pg', 'pg/notify_run', ['node', path.join(HERE, 'pg/notify_run.mjs')], { pass: [/notify_run: \d+ 通过, 0 失败/], timeout: 300 });
// 推送积压模拟（#136 第 5 步）：1000 条待发 → 每轮 200 条、一条不丢不重、不插队
add('pg', 'pg/notify_backlog', ['node', path.join(HERE, 'pg/notify_backlog.mjs')], { pass: [/notify_backlog: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/notify_scenarios', ['node', path.join(HERE, 'pg/notify_scenarios.mjs')], { pass: [/notify_scenarios: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_jobs', ['node', path.join(HERE, 'pg/sb_jobs.mjs')], { pass: [/sb_jobs: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/sb_race', ['node', path.join(HERE, 'pg/sb_race.mjs')], { pass: [/sb_race: \d+ 通过, 0 失败/], timeout: 600 });
// 第八批：前台场边内置的配置、今日推荐 = 数据库
add('pg', 'pg/sb_front', ['node', path.join(HERE, 'pg/sb_front.mjs')], { pass: [/sb_front: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/admin', ['node', path.join(HERE, 'pg/admin.mjs')], { pass: [/admin: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/ops', ['node', path.join(HERE, 'pg/ops.mjs')], { pass: [/ops: \d+ 通过, 0 失败/], timeout: 400 });
add('pg', 'pg/cities', ['node', path.join(HERE, 'pg/cities.mjs')], { pass: [/cities: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/cities_stats', ['node', path.join(HERE, 'pg/cities_stats.mjs')], { pass: [/cities_stats: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/cities_backend', ['node', path.join(HERE, 'pg/cities_backend.mjs')], { pass: [/cities_backend: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/routes', ['node', path.join(HERE, 'pg/routes.mjs')], { pass: [/routes: \d+ 通过, 0 失败/], timeout: 300 });
add('pg', 'pg/cities_admin', ['node', path.join(HERE, 'pg/cities_admin.mjs')], { pass: [/cities_admin: \d+ 通过, 0 失败/], timeout: 300 });
// 一年数据量下的速度（4d）：小数据量核对改写前后结果相同；一年量测每条查询的用时
add('pg', 'pg/perf@对照', ['node', path.join(HERE, 'pg/perf.mjs')], { env: { NBQ_PERF_SCALE: '0.05' }, pass: [/\d+ passed, 0 failed/], timeout: 900, solo: true });
if (!QUICK) add('pg', 'pg/perf@一年', ['node', path.join(HERE, 'pg/perf.mjs')], { env: { NBQ_PERF_SCALE: '1' }, pass: [/\d+ passed, 0 failed/], timeout: 2400, solo: true, slow: true });
// 12-09（#1166 第 2 条）：tests/pg/*.mjs 上面没登记的自动加入——#1140 两份库测试写好了却从没在 CI 跑过。默认：输出有「<名>: N 通过/passed, 0 失败/failed」、超时 300 秒；要别的判定照旧写 add()。
//   夹具 / 查询清单等不是测试的文件列进 PG_HELPERS（tests/unit/shard ⑥ 守着：名单里的文件都在、其余每个文件都有一项在跑；tests/unit 下只放 .mjs，全部自动收录）
const PG_HELPERS = ['admin_kit', 'cluster', 'queries'];
{ const used = new Set(T.flatMap(t => t.cmd).filter(c => typeof c === 'string' && path.dirname(c) === path.join(HERE, 'pg')));
  for (const f of fs.readdirSync(path.join(HERE, 'pg')).filter(f => f.endsWith('.mjs')).sort()) if (!used.has(path.join(HERE, 'pg', f)) && !PG_HELPERS.includes(f.slice(0, -4))) {
    const n = f.slice(0, -4), e = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    add('pg', 'pg/' + n, ['node', path.join(HERE, 'pg', f)], { pass: [new RegExp(`(^|\\n)${e}: \\d+ (passed, 0 failed|通过, 0 失败)(?!\\w)`)], timeout: 300 }) } }
add('frontend', 'frontend/verify', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/verify.js')], { pass: [/\d+ passed, 0 failed/], timeout: 1200 });
add('frontend', 'frontend/verify2', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/verify2.js')], { pass: [/\d+ passed, 0 failed/], timeout: 900 });
add('frontend', 'frontend/web_me', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/web_me.js')], { pass: [/PASS web_me/], timeout: 300 });   // 网页端「我的」标签 #134 P1
add('frontend', 'frontend/pwa_me', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/pwa_me.js')], { pass: [/PASS pwa_me/], timeout: 300 });   // 手机端设置子页 #134 P2
add('frontend', 'frontend/dact_overlap', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/dact_overlap.js')], { pass: [/dact_overlap: \d+ 通过, 0 失败/], timeout: 300 });   // 12-18 发起人详情：底栏不盖申请行的接受 / 婉拒（几何断言）
add('frontend', 'frontend/card_layout', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/card_layout.js')], { pass: [/card_layout: \d+ 通过, 0 失败/], timeout: 300 });   // 球员卡版式量尺寸：统计块不压底栏、不超 2 行（11-26 逃逸缺陷）
add('frontend', 'frontend/pages', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/pages.js')], { pass: [/PASS pages/], timeout: 300 });
add('frontend', 'frontend/side', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 第八批 场边接入
add('frontend', 'frontend/side_write', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_write.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 第八批 F1b 场边发布与互动
add('frontend', 'frontend/utr', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/utr.js')], { pass: [/utr: \d+ 通过, 0 失败/], timeout: 300 });   // 我的 UTR #101
add('frontend', 'frontend/np_profile', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/np_profile.js')], { pass: [/np_profile: \d+ 通过, 0 失败/], timeout: 300 });   // 新用户资料页 #778：「姓」只收英文字母、422 有人话提示、按钮恢复可点
add('frontend', 'frontend/np_profile_v3', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/np_profile_v3.js')], { pass: [/np_profile_v3: \d+ 通过, 0 失败/], timeout: 300 });   // 新用户资料页 v3 整页 #778 步骤 3（开关 NBQ_FLOW_PROFILE_ON）：关 = 旧弹层不变；开 = 三档水平 / 小字同意 + pact / 失败恢复 / 回车 / 版面量化
add('frontend', 'frontend/np_profile_web', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/np_profile_web.js')], { pass: [/np_profile_web: \d+ 通过, 0 失败/], timeout: 300 });   // 网页端新用户资料 v3 弹窗 #778：开关共用、同字段 / 同档位 / 同提交（adult + pact），关 = 旧弹层不变
add('frontend', 'frontend/toast', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/toast.js')], { pass: [/PASS toast/], timeout: 300 });   // 公共提示条：角色 / 时长 / 只有一份（体验优化 A1，#619）
add('frontend', 'frontend/rackets', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/rackets.js')], { pass: [/rackets: \d+ 通过, 0 失败/], timeout: 300 });   // 我的球拍 #60 PR-B
add('frontend', 'frontend/growth', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/growth.js')], { pass: [/growth: \d+ 通过, 0 失败/], timeout: 300 });   // 我的网球手帐 #992 P1b-2
add('frontend', 'frontend/growth_kb', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/growth_kb.js')], { pass: [/growth_kb: \d+ 通过, 0 失败/], timeout: 300 });   // 手帐弹层键盘开着时输入框看得见 #1223
add('frontend', 'frontend/growth_write', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/growth_write.js')], { pass: [/growth_write: \d+ 通过, 0 失败/], timeout: 300 });   // 手帐整屏书写页 #1223
add('frontend', 'frontend/growth_ime', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/growth_ime.js')], { pass: [/growth_ime: \d+ 通过, 0 失败/], timeout: 300 });   // 手帐书写区中文输入法回车 #992
add('frontend', 'frontend/racket_card', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/racket_card.js')], { pass: [/racket_card: \d+ 通过, 0 失败/], timeout: 300 });   // 球员卡显示球拍 #60 PR-C2
add('frontend', 'frontend/ime_layer', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/ime_layer.js')], { pass: [/ime_layer: \d+ 通过, 0 失败/], timeout: 120 });   // 输入法统一层 0156（ADR 0023）：CDP 真输入法 + 两种模拟序
add('frontend', 'frontend/ime_sites', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/ime_sites.js')], { pass: [/ime_sites: \d+ 通过, 0 失败/], timeout: 180 });   // 各搜索框接统一层的接线契约（ADR 0023 PR-2）
add('frontend', 'frontend/buddies', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/buddies.js')], { pass: [/buddies: \d+ 通过, 0 失败/], timeout: 300 });   // 球友 #110 PR-B1
add('frontend', 'frontend/buddies_scan', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/buddies_scan.js')], { pass: [/buddies_scan: \d+ 通过, 0 失败/], timeout: 300 });   // 球友 #110 PR-B2 扫码加球友
add('frontend', 'frontend/logout_race', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/logout_race.js')], { pass: [/logout_race: \d+ 通过, 0 失败/], timeout: 300 });   // 读到一半退出登录（11-09）
add('frontend', 'frontend/session_lost', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/session_lost.js')], { pass: [/session_lost: \d+ 通过, 0 失败/], timeout: 300 });   // 使用途中登录被撤销 → 页面回到未登录（11-29）
add('frontend', 'frontend/side_bar', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_bar.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 场边首页输入框：点一下进写页、不弹键盘
add('frontend', 'frontend/sheet_gestures', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/sheet_gestures.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 手机端弹层：顶部留白可点、下拉收起
add('frontend', 'frontend/loc_persist', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/loc_persist.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 定位只问一次 + Club 按字母排序
add('frontend', 'frontend/geo_fix', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/geo_fix.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 定位失败要说真话、不覆盖已有位置（11-26）：错误码分类、超时重试、不记假 denied、粗定位提示、不回调兜底
add('frontend', 'frontend/loc_fresh', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/loc_fresh.js')], { pass: [/loc_fresh: \d+ passed, 0 failed/], timeout: 300 });   // 定位过期：切回前台重取、位置条标「N 天前」（12-18，NBQ_LOCFRESH_ON）
add('frontend', 'frontend/late_join', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/late_join.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 开打后 30 分钟内仍可申请（11-04）
add('frontend', 'frontend/intro', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/intro.js')], { pass: [/intro: \d+ passed, 0 failed/], timeout: 300 });   // 首页引导条（11-08）
add('frontend', 'frontend/intro_motion', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/intro_motion.js')], { pass: [/intro_motion: \d+ passed, 0 failed/], timeout: 300 });   // 首页引导条运动不变式（11-19）：场景不变 / 球一直亮 / 弹跳平滑 / 灯亮不闪 / 退场球不动
add('frontend', 'frontend/citytz', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/citytz.js')], { pass: [/citytz: \d+ 通过, 0 失败/], timeout: 400 });   // 非墨尔本手机发 / 改 / 邀约 = 墨尔本时间（#997）
add('frontend', 'frontend/layout_tz', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/layout_tz.js')], { pass: [/layout_tz: \d+ passed, 0 failed/], timeout: 400 });   // 排版守卫：非墨尔本时区 × 窄屏，卡片文字不压住（11-09 逃逸）
add('frontend', 'frontend/layout_tz@citytz', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/layout_tz.js')], { env: { NBQ_CITYTZ: '1' }, pass: [/layout_tz: \d+ passed, 0 failed/], timeout: 400 });
add('frontend', 'frontend/side_home', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_home.js')], { pass: [/side_home: \d+ passed, 0 failed/], timeout: 300 });   // 场边左上「场边」点一下回主页（#460 第 1 步）：详情 / 相册 / 筛选 / 发布页草稿确认 / 键盘
add('frontend', 'frontend/side_card_meta', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_card_meta.js')], { pass: [/side_card_meta: \d+ passed, 0 failed/], timeout: 300 });   // 场边列表卡片底行：文字话题帖话题条在标题上方、底行 390 / 320 宽都不溢出、计数不被切、照片卡与无话题卡不变（#950 UI 精修）
add('frontend', 'frontend/side_compose_fix', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_compose_fix.js')], { pass: [/side_compose_fix: \d+ passed, 0 failed/], timeout: 300 });   // 场边发布三处：空首页发照片选图不丢、发起新话题、「已发布」居中
add('frontend', 'frontend/side_long_text', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_long_text.js')], { pass: [/side_long_text: \d+ passed, 0 failed/], timeout: 300 });   // 场边帖子 300 字：发布页框随字数长高、列表长帖截行、详情全文、回复仍 60 字
add('frontend', 'frontend/side_court_label', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_court_label.js')], { pass: [/side_court_label: \d+ passed, 0 failed/], timeout: 300 });   // Issue #963：真实球场简称与内置演示球场同名时不加区名消歧；真实同名仍消歧
add('frontend', 'frontend/disc_top', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/disc_top.js')], { pass: [/disc_top: \d+ 通过, 0 失败/], timeout: 300 });   // 首页顶部：定位行 + 筛选图标 + 摘要行 + 铃铛 99+（12-02，Issue 971 PR2）
add('frontend', 'frontend/seat_me', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/seat_me.js')], { pass: [/seat_me: \d+ 通过, 0 失败/], timeout: 300 });   // 球局列表座位「我」字 + 缺N 文案（12-01 方案定稿）
add('frontend', 'frontend/side_court_pick', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_court_pick.js')], { pass: [/side_court_pick: \d+ passed, 0 failed/], timeout: 300 });   // 场边选球场接真实球场（#335 B2）：附近 + 距离、搜索、无结果、无权限、刷新后还在、键盘升起
add('frontend', 'frontend/club_search', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/club_search.js')], { pass: [/club_search: \d+ passed, 0 failed/], timeout: 300 });   // Home Club 列表加搜索（#335 C）：仍按字母序、不显示距离
add('frontend', 'frontend/venue_pick', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/venue_pick.js')], { pass: [/venue_pick: \d+ passed, 0 failed/], timeout: 300 });   // 通用选球场（#335 B1）：附近 + 距离、无结果、无定位权限、刷新后还在
add('frontend', 'frontend/venue_add_real', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/venue_add_real.js')], { pass: [/venue_add_real: \d+ 通过, 0 失败/], timeout: 300 });   // 真实模式下自填球场不发给服务器（发布 / 编辑 / 我的 Club）、重读后不丢、约 TA 仍传名字（11-30）
add('frontend', 'frontend/invite_form', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/invite_form.js')], { pass: [/invite_form: \d+ passed, 0 failed/], timeout: 300 });   // 约 TA 表单：滚动不跳、发送条固定、说一句快捷短语
add('frontend', 'frontend/input_visible', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/input_visible.js')], { pass: [/input_visible: \d+ passed, 0 failed/], timeout: 900 });   // 键盘弹出时每个弹层输入框都看得见、点得到；12-15 600→900：#1379 三开关默认开后 CI 实测 585s，#1422 两次 600s 超时（拆分另议，R019 后续）
add('frontend', 'frontend/side_empty', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_empty.js')], { pass: [/side_empty: \d+ passed, 0 failed/], timeout: 300 });   // 场边首页空状态：不重复「今日推荐」卡、邀请居中、对比度
add('frontend', 'frontend/side_transition', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_transition.js')], { pass: [/side_transition: \d+ passed, 0 failed/], timeout: 300 });   // 场边首页空 ↔ 有内容的过渡：点胶囊 / 最后一条消失 / 发布被拒回滚（11-27）
add('frontend', 'frontend/paper_consistency', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/paper_consistency.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 默认印色纸白：各处真实渲染像素一致
add('frontend', 'frontend/side_scroll', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_scroll.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 场边整页上移 / 卡顿回归
add('frontend', 'frontend/kb_timeline', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/kb_timeline.js')], { pass: [/kb_timeline: \d+ 通过, 0 失败/], timeout: 180 });   // 键盘逐帧时间线记录器 + iOS 键盘保真替身（Issue #951 P0，只测量）
add('frontend', 'frontend/kb_native', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/kb_native.js')], { pass: [/kb_native: \d+ 通过, 0 失败/], timeout: 240 });   // ?kbmode=native 实验开关：同替身同流程对照 js（Issue #951 P1）
add('frontend', 'frontend/kb_aria', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/kb_aria.js')], { pass: [/kb_aria: \d+ 通过, 0 失败/], timeout: 300 });   // ?kbmode=aria1|2|3 借鉴成熟库三步（同步聚焦离屏 / 实测 inset / 滚动锁与再点叫回），H8 替身对照（Issue #951）
add('frontend', 'frontend/kb_anchor', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/kb_anchor.js')], { pass: [/kb_anchor: \d+ 通过, 0 失败/], timeout: 420 });   // ?kbmode=aria4 键盘收起滚动锚定：三种屏高 × 两种替身 + 通用弹层 + 边界（Issue #951）
add('frontend', 'frontend/side_notif', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_notif.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 第八批 F2 场边通知 + 埋点
add('frontend', 'frontend/side_real', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_real.js')], { pass: [/side_real: \d+ 通过, 0 失败/], timeout: 300 });   // #369 PR-B 场边接真后端（真实模式）
add('frontend', 'frontend/web_side', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/web_side.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });   // 第八批 F3 网页端接入场边
// 第八批 T2：设计稿 v35 的 146 项场边测试（原来读 QA_FILE 设计稿），改测正式页面（手机端 / 网页端），tests/场边/lib.cjs 做转接
for (const [n, nm] of [[1, '信息流'], [2, '网球点赞'], [3, '筛选'], [4, '详情回复菜单'], [5, '底栏'], [6, '发布页'], [7, '话题墙相册'], [8, '压力边界'], [9, '攒着的新动态'], [10, '选球场行与底栏芯片'], [11, '新动态先攒着']])
  add('frontend', 'side_design/t' + n, ['node', '-r', PRELOAD, path.join(HERE, '场边/t' + n + '.cjs')], { pass: [/T\d+：通过 \d+，失败 0/], timeout: 300 });   // t1 信息流 · t2 网球点赞 · …
add('pg', 'e2e/sb_publish', ['node', '-r', PRELOAD, path.join(HERE, 'e2e/sb_publish.mjs')], { pass: [/sb_publish: \d+ 通过, 0 失败/], timeout: 300, slow: true });   // 第八批 T1 后台发布 → 前台读到
add('frontend', 'frontend/site', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/site.js')], { pass: [/\d+ passed, 0 failed/], timeout: 200 });   // 预览网站 site/（Cloudflare Pages）
add('frontend', 'frontend/softdelete', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/softdelete.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('frontend', 'frontend/account', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/account.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('frontend', 'frontend/report', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/report.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('frontend', 'frontend/notif_open', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/notif_open.js')], { pass: [/\d+ passed, 0 failed/], timeout: 400 });
add('frontend', 'frontend/dst', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/dst.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('frontend', 'frontend/day_roll', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/day_roll.js')], { pass: [/day_roll: \d+ 通过, 0 失败/], timeout: 300 });   // 开着过零点：NOW / T0 和界面里的日期偏移（#997）
for (const P of ['PWA', 'Web']) add('frontend', 'frontend/xss@' + P, ['node', '-r', PRELOAD, path.join(HERE, 'frontend/xss.js')], { env: { XSS_ONLY: P }, pass: [/PASS xss/], timeout: 900 });   // 11-11：两端互不依赖，拆成两项并行（原来一项串行约 140s）
add('frontend', 'frontend/csp', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/csp.js')], { pass: [/PASS csp/], timeout: 600 });
add('frontend', 'frontend/map_radius', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/map_radius.js')], { pass: [/map_radius: \d+ 通过, 0 失败/], timeout: 300 });   // #705 ②：筛选距离变了，地图视野跟着变（带真 Leaflet）
add('frontend', 'frontend/vendor_load', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/vendor_load.js')], { pass: [/PASS vendor_load/], timeout: 300 });
add('frontend', 'frontend/cities', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/cities.js')], { pass: [/cities: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/sb_login', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/sb_login.js')], { pass: [/sb_login: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/upgrade_chain', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/upgrade_chain.js')], { pass: [/upgrade_chain: \d+ 通过, 0 失败/], timeout: 600, slow: true });   // ADR 0016 修订 1 第 9 条 / #720 P1：N-1 → N → N-1 升级链 + 历史夹具；观察档（失败只打印 OBSERVE-FAIL，不拦；NBQ_UPGRADE_ENFORCE=1 才红）
add('frontend', 'frontend/real_data', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_data.js')], { pass: [/real_data: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/real_write', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_write.js')], { pass: [/real_write: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/real_invite', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_invite.js')], { pass: [/real_invite: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/real_chat', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_chat.js')], { pass: [/real_chat: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/real_safety', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_safety.js')], { pass: [/real_safety: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/real_after', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/real_after.js')], { pass: [/real_after: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/dom_integrity', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/dom_integrity.js')], { pass: [/dom_integrity: \d+ 通过, 0 失败/], timeout: 600 });
add('frontend', 'frontend/img_save', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/img_save.js')], { pass: [/img_save: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/side_photo', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/side_photo.js')], { pass: [/side_photo: \d+ 通过, 0 失败/], timeout: 300 });   // #393 P3 照片管线（真实画布）
add('frontend', 'frontend/shot_fallback', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/shot_fallback.js')], { pass: [/shot_fallback: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/wx_share', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/wx_share.js')], { pass: [/wx_share: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/share_sheet', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/share_sheet.js')], { pass: [/share_sheet: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/a2hs', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/a2hs.js')], { pass: [/a2hs: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/nbqflow', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/nbqflow.js')], { pass: [/nbqflow: \d+ 通过, 0 失败/], timeout: 300 });   // #689 NbqFlow 登录整页流程（开关 NBQ_FLOW_LOGIN_ON）
add('frontend', 'frontend/a2hs_v2', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/a2hs_v2.js')], { pass: [/a2hs_v2: \d+ 通过, 0 失败/], timeout: 300 });   // 添加到桌面引导 v2（开关 NBQ_A2HS2_ON，11-15）
add('frontend', 'frontend/a2hs_entries', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/a2hs_entries.js')], { pass: [/a2hs_entries: \d+ 通过, 0 失败/], timeout: 300 });   // 添加到桌面引导 v2 第 2 个 PR：所有入口的说法统一
add('frontend', 'frontend/a2hs_policy', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/a2hs_policy.js')], { pass: [/a2hs_policy: \d+ 通过, 0 失败/], timeout: 300 });   // 添加到桌面治理 PR-3：入口统一走决策函数（开关 NBQ_A2HS_POLICY_ON）
add('frontend', 'frontend/a2hs_ios_ver', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/a2hs_ios_ver.js')], { pass: [/a2hs_ios_ver: \d+ 通过, 0 失败/], timeout: 300 });   // 添加到桌面引导 v2：iOS 16.4 以下入口不承诺马上提醒
add('frontend', 'frontend/sheet_reduced_motion', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/sheet_reduced_motion.js')], { pass: [/sheet_reduced_motion: \d+ 通过, 0 失败/], timeout: 300 });   // 弹层进出动画跟随减少动态效果（#829 第 4 项）
add('frontend', 'frontend/push_onboarding', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/push_onboarding.js')], { pass: [/push_onboarding: \d+ 通过, 0 失败/], timeout: 300 });
add('frontend', 'frontend/badge_seen', ['node', '-r', PRELOAD, path.join(HERE, 'frontend/badge_seen.js')], { pass: [/badge_seen: \d+ 通过, 0 失败/], timeout: 300 });
for (const t of TIMES) for (const P of ['PWA', 'Web']) add('frontend', 'frontend/demos@' + t.slice(5, 16).replace(':', '') + '@' + P, ['node', '-r', PRELOAD, path.join(HERE, 'frontend/smoke.js')],
  { env: { NBQ_TS: t, SMOKE_ONLY: P }, pass: [/runs \d+ with errors 0 non-spec events \[\]/], timeout: 900 });   // 11-11：两端各一项并行（原来一项串行约 100s）
// 11-11（#172 第 5 项）：tests/frontend/*.js 上面没登记的自动加入——新测试不用改这个文件。默认：输出有「<名>: N passed/通过, 0 failed/失败」或「PASS <名>」、超时 300 秒。
//   要别的判定 / 超时 / 环境变量 / 拆成几项的，照旧在上面写 add()（写了就不再自动加）。tests/unit/shard ⑥ 守着：每个文件都有一项在跑。
{ const used = new Set(T.flatMap(t => t.cmd).filter(c => typeof c === 'string' && path.dirname(c) === path.join(HERE, 'frontend')));
  for (const f of fs.readdirSync(path.join(HERE, 'frontend')).filter(f => f.endsWith('.js')).sort()) if (!used.has(path.join(HERE, 'frontend', f))) {
    const n = f.slice(0, -3), e = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    add('frontend', 'frontend/' + n, ['node', '-r', PRELOAD, path.join(HERE, 'frontend', f)], { pass: [new RegExp(`(^|\\n)(${e}: \\d+ (passed, 0 failed|通过, 0 失败)|PASS ${e})(?!\\w)`)], timeout: 300 }) } }
// 截图对比（T4）：三个页面的关键画面逐像素对 tests/visual/baseline/；界面改动是预期的 → 重拍基准（README §截图对比）
add('visual', 'visual/shots', ['node', '-r', PRELOAD, path.join(HERE, 'visual/shots.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('admin', 'admin/data', ['node', '-r', PRELOAD, path.join(HERE, 'admin/data.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300, solo: true });   // 里面量生成用时（< 1.5 秒），和别的测试同时跑会被拖慢：单独跑
if (!QUICK) for (const t of ['2026-10-15T07:05:00+11:00', '2026-10-18T05:30:00+11:00']) add('admin', 'admin/data@' + t.slice(5, 16).replace(':', ''), ['node', '-r', PRELOAD, path.join(HERE, 'admin/data.js')], { env: { NBQ_TS: t }, pass: [/\d+ passed, 0 failed/], timeout: 300, solo: true });
add('admin', 'admin/consist', ['node', '-r', PRELOAD, path.join(HERE, 'admin/consist.js')], { pass: [/ALL PASS/], timeout: 900 });
add('admin', 'admin/cardsrc', ['node', '-r', PRELOAD, path.join(HERE, 'admin/cardsrc.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('admin', 'admin/notif', ['node', '-r', PRELOAD, path.join(HERE, 'admin/notif.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('admin', 'admin/xss', ['node', '-r', PRELOAD, path.join(HERE, 'admin/xss.js')], { pass: [/ALL PASS admin-xss/], timeout: 600 });
add('admin', 'admin/roles', ['node', '-r', PRELOAD, path.join(HERE, 'admin/roles.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('admin', 'admin/cities', ['node', '-r', PRELOAD, path.join(HERE, 'admin/cities.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
add('admin', 'admin/sideline', ['node', '-r', PRELOAD, path.join(HERE, 'admin/sideline.js')], { pass: [/\d+ passed, 0 failed/], timeout: 300 });
// ADR 0030 决定 4 两臂测试（#951 K6）：tests/spec/kb_two_arm.json 的 aria 表里每项再注册一份 <id>@aria，带 NBQ_KBARM=aria（tests/lib/preload.js：页面当成 iOS、开关强制开 → 默认 aria4）。K7 删旧时连同 spec 一起删。
{ const A = JSON.parse(fs.readFileSync(path.join(HERE, 'spec', 'kb_two_arm.json'), 'utf8'));
  for (const id of A.aria) { const t = T.find(x => x.id === id); if (!t) throw new Error(`kb_two_arm.json 的 aria 表里有 ${id}，但 run_all 没注册这个测试`);
    add(t.suite, id + '@aria', t.cmd, { ...t, snapshot: false, env: { ...t.env, NBQ_KBARM: 'aria' } }) } }
// 4b 夏令时：开始当天（10-04，23 小时）与结束当天（04-04，25 小时）
for (const t of ['2026-10-04T21:30:00+11:00', '2027-04-04T09:00:00+10:00']) add('admin', 'admin/dst@' + t.slice(5, 10), ['node', '-r', PRELOAD, path.join(HERE, 'admin/dst.js')], { env: { NBQ_TS: t }, pass: [/\d+ passed, 0 failed/], timeout: 300 });
if (!QUICK) for (const t of ['2026-10-04T21:30:00+11:00', '2027-04-04T09:00:00+10:00']) add('admin', 'admin/consist@' + t.slice(5, 16).replace(':', ''), ['node', '-r', PRELOAD, path.join(HERE, 'admin/consist.js')], { env: { NBQ_TS: t }, pass: [/ALL PASS/], timeout: 900 });
// 后台在一天里不同时间（清早数字很小、深夜今天的局都已开打）也要自洽
if (!QUICK) for (const t of ['2026-10-15T07:05:00+11:00', '2026-10-14T23:40:00+11:00']) add('admin', 'admin/consist@' + t.slice(5, 16).replace(':', ''), ['node', '-r', PRELOAD, path.join(HERE, 'admin/consist.js')], { env: { NBQ_TS: t }, pass: [/ALL PASS/], timeout: 900 });
if (!QUICK) add('admin', 'admin/sweep', ['node', '-r', PRELOAD, path.join(HERE, 'admin/sweep.js')], { pass: [/checks=\d+ issues=0/], timeout: 2400 });
if (!QUICK || args.changed) for (const f of fs.readdirSync(path.join(HERE, 'regression')).filter(f => f.endsWith('.js')).sort())
  add('regression', 'regression/' + f.replace(/\.js$/, ''), ['node', '-r', PRELOAD, path.join(HERE, 'regression', f)], { snapshot: true, timeout: 400, needsExit0: true });

// ---------- --changed / --failed：按改动或上次失败选测试（规则和说明见 tests/lib/select.mjs） ----------
const FAILED_FILE = process.env.NBQ_FAILED_FILE || path.join(HERE, 'reports', 'failed.json');
const loadFailed = () => { try { const { ids } = JSON.parse(fs.readFileSync(FAILED_FILE, 'utf8')); return Array.isArray(ids) ? ids : null } catch { return null } };
const readFailed = () => loadFailed() || [];
let CHG = null, FAILED = null;
if (args.changed) {
  const ref = args.changed === true ? '' : String(args.changed);
  if (ref && !/^[\w.\/~^@-]+$/.test(ref)) { console.error('--changed=<ref> 的 ref 不合法：' + ref); process.exit(2) }
  const git = c => execSync('git -c core.quotePath=false ' + c, { cwd: DIR, encoding: 'utf8' }).split('\n').filter(Boolean);
  let files;
  try { files = ref ? git('diff --name-only ' + ref) : [...new Set([...git('diff --name-only HEAD'), ...git('ls-files -o --exclude-standard')])] }
  catch (e) { console.error('--changed 读不到 git 改动：' + String(e.message).split('\n')[0]); process.exit(2) }
  if (!files.length) { console.log('--changed：没有改动。' + (args.failed ? '' : '没有要跑的测试。')); if (!args.failed) process.exit(0) }
  else {
    CHG = selectByChanged(files, { smoke: !!args.smoke }); CHG.n = files.length; CHG.files = files;
    // 回归测试也按改动挑（11-04，规则见 select.mjs 末尾）：改到的函数 / id 被哪个回归测试用到，就在快速档里也跑它
    try {
      const diff = execSync('git -c core.quotePath=false diff -U3 ' + (ref || 'HEAD') + ' -- src server', { cwd: DIR, encoding: 'utf8', maxBuffer: 1 << 28 });
      const rd = path.join(HERE, 'regression'), srcs = Object.fromEntries(fs.readdirSync(rd).filter(f => f.endsWith('.js')).map(f => ['regression/' + f.replace(/\.js$/, ''), fs.readFileSync(path.join(rd, f), 'utf8')]));
      CHG.reg = regressionHits(touchedNames(diff), srcs);
    } catch { CHG.reg = [] }
  }
}
// 12-11：只给 --failed 时名单必须读得到。环境检查（need）/ 生成文件失败时还没写名单就退出了，当成空名单 = 退出 0，tests.yml 的「重跑失败项」会把红变绿
if (args.failed && !args.changed && !loadFailed()) { console.error(`--failed：读不到失败名单 ${FAILED_FILE}——上次可能没跑起来（看上面的环境报错）。先不带 --failed 跑一遍`); process.exit(2) }
if (args.failed) FAILED = readFailed();
const SEL = !!(CHG || FAILED);
const picked = t => (CHG && (t.suite === 'regression' ? CHG.reg.includes(t.id) : (CHG.all || matches(t.id, CHG.tokens)))) || (FAILED && FAILED.includes(t.id));
// ---------- 分片（11-11）：n 台机器各跑一份，等待时间从「全部之和」降到「最大的一份」 ----------
//   做法：按预估用时从大到小，每次放进当前总用时最小的那一份（LPT，最坏不超过最优的 4/3）；用时相同按名字排，保证每台机器算出同一结果。
//   预估用时：tests/spec/test_weights.json（秒；只登记慢的，没登记的按 DEFAULT_W）；刷新办法见 开发规矩.md「11-11 · 测试分片」。
const SHARD = args.shard === undefined ? null : (m => m && +m[1] >= 1 && +m[1] <= +m[2] ? { i: +m[1], n: +m[2] } : null)(String(args.shard).match(/^(\d+)\/(\d+)$/));
if (args.shard !== undefined && !SHARD) { console.error('--shard=i/n 不合法（要 1 ≤ i ≤ n，如 --shard=2/3）：' + args.shard); process.exit(2) }
const DEFAULT_W = 15;
let WEIGHTS = {}; try { WEIGHTS = JSON.parse(fs.readFileSync(path.join(HERE, 'spec', 'test_weights.json'), 'utf8')).seconds || {} } catch { }
const weightOf = t => WEIGHTS[t.id] ?? DEFAULT_W;
function planShards(list, n) {
  const bins = Array.from({ length: n }, () => ({ w: 0, ids: new Set() }));
  for (const t of [...list].sort((a, b) => weightOf(b) - weightOf(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const b = bins.reduce((m, x) => (x.w < m.w ? x : m)); b.w += weightOf(t); b.ids.add(t.id);
  }
  return bins;
}
let LIST = T.filter(t => (!SEL || picked(t)) && (!ONLY || ONLY.includes(t.suite)) && !(SKIP && SKIP.includes(t.suite)) && (!GREP || GREP.some(g => t.id.includes(g))) && !(FAST && t.slow));
// #1022：显式给了 --only / --grep 却一项都配不上（组名当成测试名、拼错）→ 报错退出，别打印「全部通过」。--changed / --failed 合法选出 0 项不受影响
if ((ONLY || GREP) && (SEL ? !T.some(t => (!ONLY || ONLY.includes(t.suite)) && (!GREP || GREP.some(g => t.id.includes(g)))) : !LIST.length)) {
  console.error(`过滤条件匹配 0 项：${ONLY ? ' --only=' + ONLY.join(',') : ''}${GREP ? ' --grep=' + GREP.join(',') : ''}\n  --only 只认组名：${[...new Set(T.map(t => t.suite))].join(' ')}；按测试名挑用 --grep=<名字里的字>`); process.exit(2)
}
if (SHARD) {
  const bins = planShards(LIST, SHARD.n), mine = bins[SHARD.i - 1];
  LIST = LIST.filter(t => mine.ids.has(t.id)).sort((a, b) => weightOf(b) - weightOf(a));   // 大的先开跑，最后留小的补缝，机器内部也不拖尾
  console.log(`--shard=${SHARD.i}/${SHARD.n}：这一份 ${LIST.length} 项，预估 ${mine.w}s（各份预估：${bins.map(b => b.w + 's/' + b.ids.size + '项').join('、')}）`);
}
if (CHG) {
  console.log(`--changed${args.changed === true ? '' : '=' + args.changed}：${CHG.n} 个文件有改动` + (CHG.all ? '，改了测试入口 / 公共库 → 跑整个快速档' : `，选了：${CHG.tokens.join(' ')}`) + (CHG.reg.length ? `；回归（改到的函数 / id 被它们用到）：${CHG.reg.join(' ')}` : ''));
  if (CHG.unmatched.length) console.log(`  没有对应规则（只跑基础的 static + unit；该有规则就补进 tests/lib/select.mjs）：${CHG.unmatched.join(' ')}`);
  if (CHG.ignored.length) console.log(`  不对应测试（文档 / 图片 / 物料 / CI 配置）：${CHG.ignored.length} 个`);
}
if (FAILED) {
  console.log(`--failed：上次没通过的 ${FAILED.length} 项` + (FAILED.length ? '：' + FAILED.join(' ') : ''));
  const gone = missingFrom(FAILED, T.map(t => t.id));
  if (gone.length) console.log(`  这一档里没有（完整档才有，或已改名；去掉 --quick / --fast 再试）：${gone.join(' ')}`);
}
if (SEL && !LIST.length && !args.list) { console.log('\n没有要跑的测试。'); process.exit(0) }
// 11-12：先把整段输出写完再退出。原来 console.log 逐行打印后立刻 process.exit(0)，输出走管道时偶尔被截断（约 4% 的调用只列出前 171 / 183 项，
//   退出码仍是 0、没有任何报错），unit/shard 因此隔三差五红一次。
if (args.list) { await new Promise(r => process.stdout.write(LIST.map(t => t.suite.padEnd(11) + ' ' + t.id).join('\n') + '\n', r)); process.exit(0) }

// ---------- 环境检查 ----------
const NODB = splitNoDb(LIST, { args, ci: !!process.env.CI, ready: pgReady() }); LIST = NODB.run;
if (NODB.skipped.length) console.log(`⚠️ 本机没有 PostgreSQL + PostGIS，跳过 ${NODB.skipped.length} 项（CI 跑）：${NODB.skipped.join('、')}`);
function need(ok, msg) { if (!ok) { console.error('环境不满足：' + msg); process.exit(2) } }
need(+process.versions.node.split('.')[0] >= 18, 'Node.js 需要 18 以上（当前 ' + process.version + '）');
let NODE_PATH = [process.env.NODE_PATH, path.join(CACHE, 'node_modules')];
try { NODE_PATH.push(execSync('npm root -g').toString().trim()) } catch (_) { }
NODE_PATH = NODE_PATH.filter(Boolean).join(path.delimiter);
const pwOk = (() => { try { execSync(`node -e "require('playwright')"`, { env: { ...process.env, NODE_PATH }, stdio: 'pipe' }); return true } catch (_) { return false } })();
if (LIST.some(t => !['static', 'schema', 'unit', 'pg'].includes(t.suite))) need(pwOk, '找不到 playwright。安装：npm i -g playwright && npx playwright install chromium');
// 浏览器起不来 = 环境问题：开跑前真启动一次，别让整批浏览器测试 0 秒假红。挑到的路径传给子进程（不走 preload 的 e2e 也用得上）
// 只在本机做：CI 里这时退出 2 还没写失败名单，tests.yml 接着跑 --failed 会选出 0 项、退出 0（假绿）。CI 保持原样：浏览器测试逐项红
if (!process.env.CI && LIST.some(t => !['static', 'schema', 'unit', 'pg'].includes(t.suite))) {
  const exe = browser.chromiumPath(), found = fs.existsSync(exe);
  if (found) process.env.NBQ_CHROMIUM = exe;
  const probe = `require('playwright').chromium.launch(${JSON.stringify(found ? { executablePath: exe } : {})}).then(b => b.close()).catch(e => { console.error(e.message.split('\\n')[0]); process.exit(1) })`;
  try { execFileSync(process.execPath, ['-e', probe], { env: { ...process.env, NODE_PATH }, stdio: 'pipe', timeout: 60000 }) }
  catch (e) { need(false, `浏览器启动不了（${String(e.stderr || e.message).trim().split('\n')[0]}）。修法：装 Google Chrome，或 NBQ_CHROMIUM=<浏览器路径>，或 npx playwright install chromium`) }
}
if (LIST.some(t => t.suite === 'schema')) {
  try { execSync('python3 -c "import pglast"', { stdio: 'pipe' }) } catch (_) { need(false, '数据库测试需要 python3 和 pglast。安装：pip install pglast') }
  const sd = path.join(CACHE, 'schema');
  if (!fs.existsSync(path.join(sd, 'node_modules', '@electric-sql', 'pglite'))) {
    fs.mkdirSync(sd, { recursive: true }); fs.copyFileSync(path.join(HERE, 'schema', 'package.json'), path.join(sd, 'package.json'));
    console.log('首次运行：安装 PGlite 到 ' + sd + ' …');
    try { execSync('npm install --no-audit --no-fund', { cwd: sd, stdio: 'inherit' }) } catch (_) { need(false, 'PGlite 安装失败（需要能访问 npm）') }
  }
}
if (LIST.some(t => t.id === 'static/lint' || t.id === 'static/late_open_guard')) {
  const ld = path.join(CACHE, 'lint'), want = fs.readFileSync(path.join(HERE, 'lint', 'package.json'), 'utf8');
  const cur = fs.existsSync(path.join(ld, 'package.json')) ? fs.readFileSync(path.join(ld, 'package.json'), 'utf8') : '';
  if (!fs.existsSync(path.join(ld, 'node_modules', 'eslint')) || cur !== want) {
    fs.mkdirSync(ld, { recursive: true }); fs.writeFileSync(path.join(ld, 'package.json'), want);
    console.log('首次运行：安装 ESLint 到 ' + ld + ' …');
    try { execSync('npm install --no-audit --no-fund', { cwd: ld, stdio: 'inherit' }) } catch (_) { need(false, 'ESLint 安装失败（需要能访问 npm）') }
  }
}
if (LIST.some(t => t.suite === 'pg')) need(pgReady(), '真实数据库测试需要 PostgreSQL 15/16 和 PostGIS。一条命令装好：bash tools/setup_env.sh（或 apt install postgresql postgresql-16-postgis-3，或设置 NBQ_PGBIN）；暂时跳过：--only=static,schema,frontend,admin,regression');
// npm 依赖只认根目录 package.json（12-14，#1398 ④）：原来 tests/pg/package.json 另写一份、只有选了 pg 组或 e2e 才装，
//   单跑 unit 时找不到 jpeg-js（#1384、#1389 因此 --no-verify 跳过提交前检查）。现在：选中的测试只要不全是 static / schema 就先装；
//   装在 $NBQ_CACHE/pg（目录名沿用，tests/lib/mutate.py 也读它），内容 = 根目录 dependencies，一变就重装。
const DEPS_WANT = JSON.stringify({ name: 'nbq-deps', private: true, type: 'module', dependencies: JSON.parse(fs.readFileSync(path.join(HERE, '..', 'package.json'), 'utf8')).dependencies || {} }, null, 1) + '\n';
if (LIST.some(t => !['static', 'schema'].includes(t.suite))) {
  const pd = path.join(CACHE, 'pg'), deps = Object.keys(JSON.parse(DEPS_WANT).dependencies);
  const cur = fs.existsSync(path.join(pd, 'package.json')) ? fs.readFileSync(path.join(pd, 'package.json'), 'utf8') : '';
  if (cur !== DEPS_WANT || deps.some(d => !fs.existsSync(path.join(pd, 'node_modules', d)))) {
    fs.mkdirSync(pd, { recursive: true }); fs.writeFileSync(path.join(pd, 'package.json'), DEPS_WANT);
    console.log(`首次运行 / 依赖变了：安装 ${deps.join('、')} 到 ${pd} …`);
    try { execSync('npm install --no-audit --no-fund', { cwd: pd, stdio: 'inherit' }) } catch (_) { need(false, '依赖安装失败（需要能访问 npm）：' + deps.join('、')) }
  }
}
NODE_PATH = [NODE_PATH, path.join(CACHE, 'pg', 'node_modules')].join(path.delimiter);
for (const f of ['南伴球_PWA.html', '南伴球_Web.html', '南伴球_后台.html', 'schema.sql']) need(fs.existsSync(path.join(DIR, f)), '被测目录里没有 ' + f + '（NBQ_DIR=' + DIR + '）');

// ---------- 运行 ----------
fs.mkdirSync(LOGS, { recursive: true }); fs.mkdirSync(WORK, { recursive: true });
const clean = s => s.split('\n').filter(l => !NOISE.test(l)).join('\n').trim();
const norm = s => clean(s).replace(/\b\d{10,}\b/g, '<N>').replace(/[ \t]+$/gm, '');
function run(t) {
  return new Promise(res => {
    const wd = path.join(WORK, t.id.replace(/[^\w@.-]/g, '_')); fs.mkdirSync(wd, { recursive: true });
    for (const d of ['v69', 'v70']) fs.mkdirSync(path.join(wd, d), { recursive: true });   // 个别回归脚本把截图写进子目录
    let cmd = t.cmd;
    if (cmd[0] === '__schema__') {
      const sd = path.join(CACHE, 'schema');
      for (const f of ['run.mjs', 'preamble.sql']) fs.copyFileSync(path.join(HERE, 'schema', f), path.join(sd, f));
      const stm = path.join(wd, 'stmts.json');
      try { execSync(`python3 "${path.join(HERE, 'schema', 'split.py')}" "${path.join(DIR, 'schema.sql')}" "${stm}"`, { stdio: 'pipe' }) }
      catch (e) { return res({ code: 1, out: 'pglast 解析 schema.sql 失败：\n' + (e.stderr || e.stdout || e), ms: 0 }) }
      cmd = ['node', path.join(sd, 'run.mjs'), stm, path.join(HERE, 'schema', 'tests.sql'), SPEC];
    }
    const t0 = Date.now(); let out = '';
    const p = spawn(cmd[0], cmd.slice(1), { cwd: wd, env: { ...cleanGitEnv(process.env), NODE_PATH, NBQ_DIR: DIR, ...t.env } });   // 去掉 GIT_DIR 等：钩子里跑测试时临时仓库的 git 会落到真仓库（tests/lib/git_env.mjs）
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    const timer = setTimeout(() => { out += `\n[runner] 超时 ${t.timeout}s，已终止`; p.kill('SIGKILL') }, t.timeout * 1000);
    p.on('close', code => { clearTimeout(timer); res({ code, out, ms: Date.now() - t0 }) });
  });
}
const SNAP = path.join(HERE, 'snapshots');
const results = [];
console.log(`南伴球测试 · ${QUICK ? '快速' : '完整'}${FAST ? ' · 跳过慢的' : ''}${GREP ? ' · 只跑 ' + GREP.join('/') : ''}${CHG ? ' · 按改动选' : ''}${FAILED ? ' · 重跑失败的' : ''} · ${LIST.length} 项 · 同时 ${JOBS} 项 · 被测目录 ${DIR}\n`);
// 同时跑：普通的 JOBS 项一起跑，单独跑的（性能测试）最后一项一项跑；输出按完成顺序，报告按列表顺序
async function check(t) {
  let r = await run(t);
  const body = clean(r.out), why = [];
  if (t.needsExit0 && r.code !== 0) why.push(`退出码 ${r.code}`);
  for (const re of t.pass) if (!re.test(body)) why.push('缺少 ' + re);
  for (const re of t.forbid) { const m = body.match(re); if (m) why.push('出现 ' + JSON.stringify(m[0].slice(0, 80))) }
  let snap = '';
  if (t.snapshot && !why.length) {
    const f = path.join(SNAP, t.id.split('/')[1] + '.txt'), cur = norm(r.out);
    if (UPDATE || !fs.existsSync(f)) { snap = fs.existsSync(f) ? '已更新快照' : '新建快照'; fs.writeFileSync(f, cur + '\n') }
    else if (fs.readFileSync(f, 'utf8').trim() !== cur) {
      // 先排除偶发：再跑一次，两次一致才算真的变了
      const r2 = await run(t);
      if (norm(r2.out) !== cur) snap = '输出不稳定（两次运行结果不同）';
      why.push('输出和快照不同' + (snap ? '，且' + snap : '') + '：确认是预期改动后用 --update-snapshots 更新');
      fs.writeFileSync(path.join(LOGS, t.id.replace(/\//g, '__') + '.diff.txt'), '--- 快照\n' + fs.readFileSync(f, 'utf8') + '\n--- 本次\n' + cur + '\n');
    }
  }
  const ok = !why.length;
  fs.writeFileSync(path.join(LOGS, t.id.replace(/\//g, '__') + '.log'), body + '\n');
  // 失败时：具体哪几条 FAIL / 报错（CI 注解和 summary.md 用，不用再下日志或本地复现）；没有 FAIL 行（崩溃、超时）就取输出最后几行
  const fl = ok ? [] : (body.match(/^.*(FAIL|Error|[1-9]\d* failed).*$/gm) || []).map(l => l.trim().slice(0, 400));
  const fails = ok ? [] : fl.length ? fl.slice(0, 8) : body.split('\n').filter(l => l.trim()).slice(-6).map(l => l.trim().slice(0, 300));
  results.push({ suite: t.suite, id: t.id, ok, ms: r.ms, exit: r.code, why, fails, note: snap, summary: (body.match(/^.*(passed|PASS|issues=|RESULT|runs \d+).*$/gm) || []).slice(-3) });
  console.log(`${t.id.padEnd(40)} ${ok ? '通过' : '失败'}  ${(r.ms / 1000).toFixed(0)}s${snap ? '  · ' + snap : ''}${ok ? '' : '\n    ' + why.join('\n    ')}${(r.out.match(/^\[slow-action\].*$/gm) || []).map(l => '\n    ' + l).join('')}`);
}
{
  const queue = LIST.filter(t => !t.solo);
  await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => { while (queue.length) await check(queue.shift()) }));
  for (const t of LIST.filter(t => t.solo)) await check(t);
  const order = new Map(LIST.map((t, i) => [t.id, i])); results.sort((a, b) => order.get(a.id) - order.get(b.id));
}
// #1212 B3：改过的浏览器测试再跑 2 次 + 对改动前的 src 跑 1 次（只在本机、跑的就是本仓库时；NBQ_RERUN=0 可关）
let RERUN = [];
if (CHG && !process.env.CI && process.env.NBQ_RERUN !== '0' && DIR === path.dirname(HERE)) {
  const ref = args.changed === true ? 'HEAD' : String(args.changed);
  let base = ref; try { base = execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: DIR, encoding: 'utf8', env: cleanGitEnv() }).trim() } catch { /* 浅克隆没有共同祖先：直接用 ref */ }
  RERUN = await rerunChanged({ list: LIST.filter(t => results.some(r => r.id === t.id && r.ok)), files: CHG.files, repo: DIR, base, check, run });
  for (const n of RERUN) console.log('  ' + n);
}

// ---------- 报告 ----------
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(DIR, f))).digest('hex').slice(0, 16);
const files = ['南伴球_PWA.html', '南伴球_Web.html', '南伴球_后台.html', 'schema.sql', 'sw.js', 'manifest.webmanifest'].filter(f => fs.existsSync(path.join(DIR, f)));
const nFail = results.filter(r => !r.ok).length;
const md = [`# 南伴球测试报告 · ${STAMP}`, '', `模式：${QUICK ? '快速' : '完整'}${NODB.skipped.length ? `　跳过（本机无数据库，CI 跑）：${NODB.skipped.join('、')}` : ''}　结果：**${nFail ? nFail + ' 项失败' : '全部通过'}**（${results.length} 项）`, '',
  '## 被测文件', '', '| 文件 | sha256（前 16 位） |', '|---|---|', ...files.map(f => `| ${f} | \`${sha(f)}\` |`), '',
  '## 结果', '', '| 套件 | 测试 | 结果 | 用时 | 说明 |', '|---|---|---|---|---|',
  ...results.map(r => `| ${r.suite} | ${r.id} | ${r.ok ? '通过' : '**失败**'} | ${(r.ms / 1000).toFixed(0)}s | ${r.ok ? (r.note || r.summary.join(' · ').replace(/\|/g, '/')) : r.why.concat(r.fails.slice(0, 3)).join('；').replace(/\|/g, '/')} |`),
  ...(RERUN.length ? ['', '## 改过的浏览器测试对旧 src', '', ...RERUN.map(n => '- ' + n)] : []),
  '', `日志：logs/ 目录；快照差异：logs/*.diff.txt`].join('\n');
fs.writeFileSync(path.join(OUT, 'summary.md'), md + '\n');
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ stamp: STAMP, quick: QUICK, dir: DIR, files: Object.fromEntries(files.map(f => [f, sha(f)])), results }, null, 2));
try { fs.writeFileSync(FAILED_FILE, JSON.stringify({ stamp: STAMP, ids: updateFailed(readFailed(), results.map(r => { const id = r.id.split('#')[0]; return { id, ok: !results.some(q => !q.ok && q.id.split('#')[0] === id) } })) }, null, 2) + '\n') } catch { /* 名单写不了不影响测试结果 */ }
if (!args.keep) fs.rmSync(WORK, { recursive: true, force: true });
// 11-05：「相关测试全绿」的戳——pre-push 和 pr_state.sh ready 看它（tests/lib/stamp.mjs）。只有 stampable 的跑法、全部通过、工作区干净才盖戳，内容 = 当时 HEAD 的树。
try {
  if (!nFail && stampable(args)) writeStamp(DIR);
  if (!nFail && smokeStampable(args)) writeStamp(DIR, 'nbq_smoke_ok');   // 12-18（#1572 C）：冒烟档只盖冒烟戳，不冒充全量
} catch (e) { /* 盖不了戳 = 推送时会要求重跑，不影响测试结果 */ }
console.log(`\n${nFail ? '有 ' + nFail + ' 项失败' : '全部通过'} · 报告：${path.relative(process.cwd(), path.join(OUT, 'summary.md'))}`);
process.exit(nFail ? 1 : 0);
