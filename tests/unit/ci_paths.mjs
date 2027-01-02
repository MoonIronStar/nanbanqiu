// CI 路径规则守卫（11-04）：tests-fast.yml / tests.yml 的 paths 决定「哪些提交跑测试」。靠人记会漏，所以用程序盯：
//   ① 两份列表必须一致（手工同步的两份，改一份漏一份 = 悄悄少测）
//   ② 每个已跟踪文件要么触发测试，要么在下面的「不测名单」里写明理由——新目录 / 新文件类型必须有人决定，不能默认漏掉
//   ③ 被 ! 排除的目录：没有测试 / 工具 / 站点引用它，并且有别的轻量检查工作流顶上
//   ④ 关键文件（依赖、部署配置、海报清单、流程脚本…）一定触发
// 路径通配按 GitHub 规则近似：** 匹配含 / 的任意字符，* 不含 /；! 只排除它前面的规则（所以排除放最后）。
// 背景见 开发规矩.md §4「CI 路径规则」。
import fs from 'fs'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import os from 'os'; import { cleanGitEnv } from '../lib/git_env.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.NBQ_CI_ROOT || path.join(HERE, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 900))) };

// 读 on.push.paths（简单的行解析，不引入 yaml 依赖；读不到会让下面的第一项测试失败）
function pushPaths(file, ev = 'push') {
  let lines; try { lines = fs.readFileSync(path.join(WF, file), 'utf8').split('\n') } catch { return null }
  let i = lines.findIndex(l => new RegExp('^  ' + ev + ':').test(l)); if (i < 0) return null;
  const out = []; let inPaths = false;
  for (i++; i < lines.length; i++) {
    const l = lines[i];
    if (/^  \S/.test(l)) break;                                   // 下一个事件（schedule: / workflow_dispatch: …）
    if (/^    paths:\s*$/.test(l)) { inPaths = true; continue }
    if (inPaths) { const m = l.match(/^      - '([^']+)'/); if (m) out.push(m[1]); else if (/^    \S/.test(l)) break }
  }
  return out;
}
const rx = p => { let o = '', i = 0; while (i < p.length) { if (p.startsWith('**', i)) { o += '.*'; i += 2 } else if (p[i] === '*') { o += '[^/]*'; i++ } else if (p[i] === '?') { o += '[^/]'; i++ } else { o += p[i].replace(/[.+^${}()|[\]\\]/g, '\\$&'); i++ } } return new RegExp('^' + o + '$') };
const triggers = (pats, f) => { let sel = false; for (const p of pats) { if (p[0] === '!') { if (rx(p.slice(1)).test(f)) sel = false } else if (rx(p).test(f)) sel = true } return sel };

const FAST = pushPaths('tests-fast.yml'), FULL = pushPaths('tests.yml');
T('读到两个工作流的 push.paths', !!FAST && !!FULL && FAST.length > 5 && FULL.length > 5, { FAST, FULL });
if (!FAST || !FULL) { console.log(`\nci_paths: ${pass} passed, ${fail} failed`); process.exit(1) }

// ① 一致
T('tests-fast.yml 和 tests.yml 的路径列表一致（顺序也一致，因为 ! 规则看顺序）', JSON.stringify(FAST) === JSON.stringify(FULL), { 只在fast: FAST.filter(p => !FULL.includes(p)), 只在tests: FULL.filter(p => !FAST.includes(p)) });

// 通配实现本身的对照（防止守卫自己写错）
const t = f => triggers(FAST, f);
T('通配对照：页面源码 / 脚本 / 测试 / 工作流本身会触发', t('src/pwa/script/0100-x.js') && t('南伴球_PWA.html') && t('tests/unit/a.mjs') && t('.github/workflows/tests.yml') && t('schema.sql'));
T('通配对照：只改文档 / 图片不触发', !t('进度记录.md') && !t('marketing/img/01-a.webp'));
T('通配对照：海报脚本触发，图标脚本不触发', t('marketing/posters/p01_x.py') && !t('marketing/icons/gen_a.py'));
T('通配对照：一次推送里图标 + 业务代码，只要有一个触发就跑', ['marketing/icons/a.svg', 'src/shared/x.js'].some(t));

// ② 分类：每个已跟踪文件，要么触发，要么在不测名单里
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));   // 开发规矩：git 的测试去掉 GIT_* 变量
// 已跟踪 + 还没 add 的新文件（-c -o --exclude-standard，不含 .gitignore 忽略的）：11-10 新加的 .gitattributes 没 add 就跑检查，只看已跟踪文件 → 漏掉，CI 才红
const ls = spawnSync('git', ['ls-files', '-z', '-c', '-o', '--exclude-standard'], { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 64 << 20 });
const FILES = (ls.stdout || '').split('\0').filter(Boolean);
T('能列出已跟踪文件', ls.status === 0 && FILES.length > 100, { status: ls.status, n: FILES.length });
const NO_TEST = [
  [/\.(md|txt)$/i, '文档'],
  [/\.(png|jpe?g|webp|gif|ico|svg|pdf|zip)$/i, '图片 / 压缩包：内容测不了；海报名字对得上由 tests/frontend/site.js 在改 posters.json / 脚本时检查'],
  [/^marketing\/.*\.blend$/, '海报用的 3D 场景（Blender 二进制）：只有 marketing/wallmap/场景.py 打开，网站不引用'],
  [/^marketing\/icons\//, '小毛图标：没有测试或站点引用，由 icons-lint.yml 检查（下面第 ③ 项盯着）'],
  [/^src\/.*\.(css|list)$/, '拼进三个 html，生成的 html 随同一提交入库（提交前检查核对一致），那几个 html 会触发'],
  [/^\.gitignore$/, 'git 配置'],
  [/^\.github\/(CODEOWNERS|CO_OWNERS|dependabot\.yml|ISSUE_TEMPLATE\/)/, 'GitHub 协作配置（谁必须审 / Issue 表单）：不影响运行代码，生效与否在 GitHub 设置里看'],
  [/^\.github\/zizmor\.yml$/, 'zizmor 例外清单：只被 workflow-lint 读取，改动由它自己在 PR 上跑出结果'],
  [/^\.claude\/(?!.*\.json$)/, '助手说明文档（.claude 里的 json 配置仍会触发）'],
  [/^server\/seed\/social\/[^/]+\.csv$/, '球场 social 采集数据（ADR 0034）：只给 server/seed/social_seed.mjs 生成导入迁移；改数据要重新生成迁移（.sql 会触发），pg/venue_social_seed 用 --check 核对数据和迁移一致'],
  [/^marketing\/cards\/content\/[^/]+\.ya?ml$/, '信息图卡片内容数据（信息图卡片流程.md）：只有 marketing/cards/make.py 读，出图时它自己逐张自查；改出图代码会触发 unit/cards_make（用 ao-guide-2.yaml 当夹具）'],
  [/^docs\/design\/[^/]+\.csv$/, '给人工核对用的清单快照（Club Social 核对清单）：只有只读比对脚本 server/social/verify.mjs 读'],
];
const unclassified = FILES.filter(f => !triggers(FAST, f) && !NO_TEST.some(([r]) => r.test(f)));
T('每个已跟踪文件要么触发测试、要么在不测名单里（新目录 / 新类型：加进 paths，或在本文件 NO_TEST 写明理由）', unclassified.length === 0, { 数量: unclassified.length, 例: unclassified.slice(0, 12) });

// ③ 被排除的目录
const EXC = FAST.filter(p => p[0] === '!').map(p => p.slice(1).replace(/\/\*\*$/, ''));
T('至少有一个被排除的目录（没有就说明规则被改掉了，更新这个测试）', EXC.length >= 1, EXC);
const ALLOW_REF = new Set(['tools/lint_icons.py', 'tests/unit/ci_paths.mjs', 'tools/gate.sh', 'tools/site.mjs', 'tools/pr_merge.sh', 'tools/merge_gate.mjs']);   // 11-26：pr_merge.sh / merge_gate.mjs 也照抄 tests 的 paths 判断「文档 / 图片等不触发测试的 PR 不要运行记录」   // 本来就是顶替它的检查、本守卫自己，或 gate.sh 照抄排除规则（下面对照）；site.mjs（11-22，所有者同意）只把图标 svg 拷进预览站物料页展示，改图标不必跑完整测试
const CODE_DIRS = /^(tests|tools|server|functions|worker|notify-worker|src|\.githooks)\//, CODE_EXT = /\.(m?js|cjs|py|sh|html|json|sql|ya?ml)$/;
for (const dir of EXC) {
  const refs = [];
  for (const f of FILES) {
    if (f.startsWith(dir + '/') || ALLOW_REF.has(f) || !CODE_DIRS.test(f) || !CODE_EXT.test(f)) continue;
    let txt; try { txt = fs.readFileSync(path.join(ROOT, f), 'utf8') } catch { continue }
    if (txt.includes(dir)) refs.push(f);
  }
  T(`被排除的目录 ${dir}：没有测试 / 工具 / 站点代码引用它（有引用就不能排除，否则改它不会触发那个测试）`, refs.length === 0, refs);
  const others = fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f) && !['tests-fast.yml', 'tests.yml'].includes(f));
  const cover = others.filter(f => (pushPaths(f) || []).includes(dir + '/**'));
  T(`被排除的目录 ${dir}：有别的工作流在它变动时跑轻量检查（不是「不测」）`, cover.length >= 1, others);
}

// ④ 关键文件一定触发（存在才查）：依赖、部署配置、海报清单、数据库结构、流程脚本、提交前检查
const MUST = ['package.json', 'package-lock.json', 'wrangler.jsonc', 'notify-worker/wrangler.jsonc', 'marketing/posters.json', 'marketing/lib.py', 'marketing/build.py',
  'schema.sql', 'manifest.webmanifest', 'sw.js', 'tests/run_all.mjs', 'tools/gate.sh', 'tools/build.mjs', '.githooks/pre-commit', '.githooks/pre-push', '.gitattributes'];
const missing = MUST.filter(f => FILES.includes(f) && !(triggers(FAST, f) && triggers(FULL, f)));
T('关键文件改动一定触发 tests-fast 和 tests', missing.length === 0, missing);

// ⑤ 按提交复用结果（11-04）：PR 上测过的提交快进到 main 后不重跑。前提必须守住，否则会「复用」到没测过的东西
const PR = pushPaths('tests.yml', 'pull_request');
T('tests.yml 的 pull_request.paths 和 push.paths 完全一致（否则有的改动 PR 上不测、合并后却被复用）', !!PR && JSON.stringify(PR) === JSON.stringify(FULL), { PR, FULL });
// 11-28：tests-fast 也改成「推 main + 非草稿 PR」（分支推送不再跑）：PR 的 paths 必须和 push 一致，草稿 PR 运行标题带「未测：草稿」（复用 / 合并 / 闸门靠它排除），PR 测的是 PR 最新提交本身
{ const PRF = pushPaths('tests-fast.yml', 'pull_request'), fy = (() => { try { return fs.readFileSync(path.join(WF, 'tests-fast.yml'), 'utf8') } catch { return '' } })();
  T('tests-fast.yml：pull_request.paths 和 push.paths 完全一致', !!PRF && JSON.stringify(PRF) === JSON.stringify(FAST), { PRF });
  T('tests-fast.yml：push 只认 main（分支推送不再各烧一次）', /\n  push:\n    branches: \[main\]\n/.test(fy));
  T('tests-fast.yml：草稿 PR 不开机器、标题带「未测：草稿」、PR 测最新提交本身', fy.includes("github.event.pull_request.draft && '未测：草稿") && /\n  fast:\n    if: \$\{\{ !\(github\.event_name == 'pull_request' && github\.event\.pull_request\.draft\) \}\}/.test(fy) && /PR：纯海报素材不跑测试\n\s+if: github\.event_name == 'pull_request'/.test(fy) && fy.includes('github.event.pull_request.head.sha')); }
const rd = f => { try { return fs.readFileSync(f, 'utf8') } catch { return '' } };
const reuse = rd(path.join(ROOT, 'tools', 'ci_reuse.sh')), merge = rd(path.join(ROOT, 'tools', 'pr_merge.sh')), tests = rd(path.join(WF, 'tests.yml')), fastY = rd(path.join(WF, 'tests-fast.yml'));
// 11-05：「没有运行记录」时 jq 输出「null  null」而不是「null」；用 = null 判断就永远不会自动触发 tests-fast（PR #43 合并时撞上）
T('pr_merge.sh：判断「没有运行记录」用 null* 前缀匹配，不用 = null', /case "\$L" in null\*\|""\) true;;/.test(merge) && !/\[ "\$L" = null \]/.test(merge));
{ const { execSync } = await import('child_process');
  const cond = L => execSync(`L='${L}'; W=tests-fast; if [ "$W" = tests-fast ] && case "$L" in null*|"") true;; *) false;; esac; then echo yes; else echo no; fi`, { shell: '/bin/bash' }).toString().trim();
  T('pr_merge.sh 的判断：「null  null」「null」「」都算没有记录；「completed success 123」不算', cond('null  null') === 'yes' && cond('null') === 'yes' && cond('') === 'yes' && cond('completed success 123') === 'no' && cond('in_progress  123') === 'no') }
T('复用按提交号（head_sha）或「内容 tree 完全相同」查，只认通过的运行，不认重拍截图基准的运行（ADR 0010）', reuse.includes('head_sha=$1') && reuse.includes('find_id "$SHA"') && reuse.includes('.commit.tree.sha') && reuse.includes('conclusion==\\"success\\"') && reuse.includes('visual-baseline'));
const testIfGate = /needs: \[reuse, gate, scope\]\n\s+if: \$\{\{ !cancelled\(\) && needs.reuse.outputs.hit != '1' && !\(github.event_name == 'pull_request' && github.event.pull_request.draft\) && needs.gate.outputs.skip != '1' && needs.scope.outputs.lite != '1' \}\}/;
T('两个工作流都只在「推到 main」时开复用检查；没检查 / 检查出错照常测试，只有命中才跳过', /reuse:[^\n]*\n\s+if: github.event_name == 'push'\n/.test(tests) && testIfGate.test(tests)
  && /if: github\.ref == 'refs\/heads\/main' && github\.event_name == 'push'\n\s+continue-on-error: true/.test(fastY) && /if grep -qx 'hit=1' "\$out"; then echo "NBQ_SKIP=1"/.test(fastY));
// 12-04（#522）：每个作业至少计 1 分钟 → tests-fast 只有一个作业；tests 不再单开汇总作业（任一分片失败，整个运行就是失败，闸门看的是运行结论）
T('tests-fast.yml 只有 fast 一个作业；除检出和两步判断外，每步都受 NBQ_SKIP 控制', [...fastY.slice(fastY.indexOf('\njobs:')).matchAll(/^  ([a-z_-]+):/gm)].map(m => m[1]).join() === 'fast'
  && fastY.slice(fastY.indexOf('    steps:')).split(/^      - /m).slice(4).every(x => /env\.NBQ_SKIP != '1'/.test(x)));
T('tests.yml 没有只做汇总的 test 作业，分片矩阵仍 fail-fast: false', !/\n  test:/.test(tests) && /fail-fast: false/.test(tests));
// 11-12（#214 阶段 1f）：夜间全量——只有 schedule 才查 gate；main 还是上次夜间全量通过的提交才跳过；查不到一律照常测（宁可多跑不漏测）
T('夜间全量 gate：只在 schedule 时运行、只认 schedule 触发且成功的上一次、同一提交才 skip，查询失败默认 skip=0', /gate:[^\n]*\n\s+if: github.event_name == 'schedule'/.test(tests) && tests.includes('event=schedule&status=success') && /\$last" = "\$SHA"/.test(tests) && /echo "skip=0"[^\n]*\n/.test(tests) && /\|\| true\)/.test(tests) && /cron: '0 16 \* \* 0,3'/.test(tests) && /cron: '0 16 \* \* 1,2,4,5,6'/.test(tests) && /定时 quick/.test(tests));
// 12-01（#964）：定时完整测试红了要有人知道（11-25、11-29 红了没人看，快照悄悄过期）：只有 schedule 且汇总任务失败才开 / 续 Issue；这个任务不检出代码、权限只多 issues: write
{ const ra = (tests.match(/\n  red-alert:[\s\S]*?(?=\n  [a-z-]+:  )/) || [''])[0];
  T('定时完整测试红了会开 / 续 Issue：只在 schedule 且分片失败时、不检出代码、只多 issues: write', /needs: shard\n\s+if: \$\{\{ always\(\) && github.event_name == 'schedule' && needs.shard.result == 'failure' \}\}/.test(ra) && /\n\s+issues: write\s/.test(ra) && !/uses: actions\/checkout/.test(ra) && !/contents: write/.test(ra) && /runs\/\$RUN_ID\/jobs/.test(ra) && /issues\/\$num\/comments/.test(ra));
  T('红了点名最近合并者：比较上次定时全绿到本提交的提交作者、机器人不点、查不到有兜底', /compare\/\$last\.\.\.\$SHA/.test(ra) && /\.author\.login/.test(ra) && /bot/.test(ra) && /最近合并者/.test(ra) && /commits\/\$SHA/.test(ra)); }
{ const gate = fs.readFileSync(path.join(ROOT, 'tools/gate.sh'), 'utf8'), mark = '未测：草稿';   // 11-07 省额度：草稿 PR 不测，但运行结论仍是 success → 必须靠标题排除，否则会被当成「测过」
  T('草稿 PR 不跑浏览器测试，运行标题带「未测：草稿」，复用 / 合并 / 上线闸门都排除它', /hit != '1' && !\(github.event_name == 'pull_request' && github.event.pull_request.draft\)/.test(tests)
    && tests.includes("github.event.pull_request.draft && '" + mark) && reuse.includes('visual-baseline|' + mark) && gate.includes('visual-baseline|' + mark)
    && merge.split('visual-baseline|' + mark).length === 3) }
// 11-22（#557）：只改海报素材 / 文档的 PR 不开浏览器分片，只跑 lite（site.js + poster_sizes）。守住：只有 pull_request 才分类；轻量类不含 lib/build/render/assets；查不到一律完整测试；lite 任务自己跑站点核对
{ const m = tests.match(/LITE_RE='([^']+)'/), R = m && new RegExp(m[1].replace(/\\\\/g, '\\'));
  T('tests.yml scope：只在 pull_request 分类，轻量类 = 海报 pNN 源文件 / img / thumb / posters.json / .md，lib.py build.py render.py assets 不算，查不到默认 lite=0',
    /scope:[^\n]*\n\s+if: github.event_name == 'pull_request'/.test(tests) && !!R
    && ['marketing/posters/p93_x.py', 'marketing/img/93-a.webp', 'marketing/thumb/93-a.webp', 'marketing/posters.json', '开发规矩.md', 'docs/design/决定记录.md', 'docs/owner_todos.json', 'docs/owner_todos/x-y.json', '.claude/skills/x/SKILL.md', '.claude/skills/x/ref.json', 'tests/unit/ci_paths.mjs', 'tests/static/a.mjs', 'tests/pg/a.mjs', 'tests/schema/a.mjs'].every(f => R.test(f))
    && ['marketing/lib.py', 'marketing/build.py', 'marketing/render.py', 'marketing/assets/a.json', 'marketing/four_times.py', 'tests/x.mjs', 'tests/frontend/a.js', 'tests/e2e/a.mjs', 'tests/lib/preload.js', 'tests/spec/test_weights.json', 'docs/应急/sw_selfdestruct.js', 'docs/other.json', 'src/a.css', '.github/workflows/tests.yml'].every(f => !R.test(f))
    && /echo "lite=0" >> "\$GITHUB_OUTPUT"/.test(tests));
  T('tests.yml scope：草稿 PR 不开机器', /\n  scope:[^\n]*\n\s+if: github\.event_name == 'pull_request' && !github\.event\.pull_request\.draft/.test(tests))
  T('tests.yml lite 任务：跑站点核对 + 海报尺寸，不在草稿 PR 上跑', /lite:[\s\S]*?if: \$\{\{ !cancelled\(\) && needs.scope.outputs.lite == '1' && needs.scope.outputs.posters != '1' && !github.event.pull_request.draft \}\}[\s\S]*?--grep=frontend\/site,poster_sizes/.test(tests)) }
// 11-30（共同所有者定：改海报不跑测试）：纯海报素材 PR 两个工作流都不跑测试套件，只做十几秒的文件核对（清单 / 源文件 / 图片对得上，免得坏清单进 main 卡住别人的 PR）。
// 守住：两处判断同一条正则；出图引擎（lib / build / render / checks / footer / brand）和任何别的目录不算海报素材；查不到一律照常测试
{ const re = y => (y.match(/POSTER_RE='([^']+)'/) || [])[1], a = re(tests), b = re(fastY), R = a && new RegExp(a);
  T('tests.yml 和 tests-fast.yml 的 POSTER_RE 完全一致', !!a && a === b, { a, b });
  T('POSTER_RE：地图海报的独立出图脚本（marketing/digest/<主题>_map/）算纯海报', !!R && ['marketing/digest/court_map/make.py', 'marketing/digest/court_map/render.js'].every(f => R.test(f)));
  T('POSTER_RE：海报源文件 / 素材库 / 出图 / 清单 / 海报文档算，出图引擎和代码不算', !!R
    && ['marketing/posters/p29_sunset_net.py', 'marketing/assets/dusk.py', 'marketing/assets/__init__.py', 'marketing/img/29-a.webp', 'marketing/thumb/29-a.webp', 'marketing/elements/S-黄昏球场.webp', 'marketing/hires/README.md', 'marketing/posters.json', 'marketing/资源索引.md', 'docs/design/决定记录.md', '.claude/skills/nanbanqiu-poster/元素库.md', '.claude/skills/nanbanqiu-map-poster/SKILL.md'].every(f => R.test(f))
    && ['marketing/lib.py', 'marketing/build.py', 'marketing/render.py', 'marketing/checks.py', 'marketing/footer.py', 'marketing/brand/logo.py', 'marketing/check_manifest.mjs', 'marketing/poster_ship.sh', 'marketing/digest/a.py', 'marketing/digest/fixtures/a.py', '.claude/skills/x/SKILL.md', '.claude/settings.json', 'docs/应急/sw_selfdestruct.js', 'src/a.css', 'tests/frontend/site.js', '.github/workflows/tests.yml'].every(f => !R.test(f)));
  T('两处都把改名前的旧路径一起算（把代码改名进 marketing/ 不能绕过测试），查不到默认 posters=0', [tests, fastY].every(y => y.includes('.previous_filename')) && /echo "posters=0" >> "\$GITHUB_OUTPUT"/.test(tests) && /else\n\s+echo "照常测试"/.test(fastY));
  T('纯海报 PR 仍做文件核对：清单脚本 + 源文件语法', /\n  posters:[\s\S]*?needs\.scope\.outputs\.posters == '1'[\s\S]*?node marketing\/check_manifest\.mjs[\s\S]*?py_compile/.test(tests)); }
T('PR 测的是 PR 最新提交本身，且和推 main 跑同一条命令', tests.includes('github.event.pull_request.head.sha') && tests.includes('[ "${{ github.event_name }}" = "push" ] || [ "${{ github.event_name }}" = "pull_request" ]'));
T('合并脚本只快进（把测过的提交号推成 main）、不强推，并核对测试 / db-parity / 工作区', merge.includes('merge-base --is-ancestor origin/main') && merge.includes('git push origin "$SHA:refs/heads/main"') && !/git push[^\n]*(--force|\s-f\s)/.test(merge) && merge.includes('db-parity') && merge.includes('status --porcelain'));

const gateS = rd(path.join(ROOT, 'tools', 'gate.sh'));
T('查运行记录按工作流文件路径（.path），不按 .name——tests.yml 有 run-name，name 会变成 PR 标题 / 提交说明（11-04 实测）', [reuse, merge, gateS].every(x => x.includes('.path==') && !/select\(\.name==/.test(x)));
T('闸门 / 合并 / 复用都不把「重拍截图基准」的运行当成测试（它不跑测试）', [reuse, merge, gateS].every(x => x.includes('visual-baseline')));

// 11-13（#266）：gate.sh 对没触发测试的提交（只改文档）显示「不适用」而不是 ❌；它的正则必须和 paths 等价，否则会把该测没测的提交放过去
{ const re = (gateS.match(/^TESTS_RE='([^']+)'$/m) || [])[1], ex = (gateS.match(/^TESTS_EXCL='([^']+)'$/m) || [])[1];
  T('gate.sh 写了 TESTS_RE / TESTS_EXCL，且 tests-fast / tests 没记录时只在 ! tests_triggered 才显示不适用', !!re && !!ex && /"\$W" != smoke \] && ! tests_triggered; then echo "⚪ \$\{W\}：不适用/.test(gateS));
  if (re && ex) {
    const R = new RegExp(re), X = new RegExp(ex), gt = f => !X.test(f) && R.test(f);
    const SAMPLE = ['进度记录.md', 'docs/adr/0012.md', 'marketing/img/a.webp', 'marketing/icons/gen_a.py', 'marketing/icons/a.svg', 'src/pwa/a.css', 'src/x.list', '南伴球_PWA.html', 'tools/gate.sh', 'a/b.jsonc', 'tests/x.txt', '.github/workflows/x.yml', '.github/CODEOWNERS', '.githooks/pre-push', '.gitattributes', 'vendor/leaflet/x.png', 'manifest.webmanifest', '.claude/settings.json', '.claude/skills/a.md'];
    const diff = [...new Set([...FILES, ...SAMPLE])].filter(f => gt(f) !== triggers(FAST, f));
    T('gate.sh 的「会不会触发测试」判断和 tests-fast.yml 的 paths 对每个文件结论一致（改 paths 要同步改 gate.sh）', diff.length === 0, diff.slice(0, 12));
    T('gate.sh 对照样例：纯文档不触发，页面源码 / 脚本触发', !gt('进度记录.md') && !gt('marketing/icons/a.py') && gt('src/a.css') && gt('tools/gate.sh')) } }

// 11-29（Actions 分钟治理 P2）：collab-board 11 月开了 5,989 次机器（约 7,600 分钟）。触发收窄的两条不许悄悄退回：
//   ① workflow_run 只认 tests（不再认 tests-fast：两份都触发 = 每个提交开两台机器）；② 12-05 起不用 pull_request_target，改 push main
{ const cb = fs.readFileSync(path.join(WF, 'collab-board.yml'), 'utf8');
  T('collab-board.yml：定时 6 小时一次；评论只有人发的、带【或「复核」的 PR 评论才开机器（#522）', /cron: '17 \*\/6 \* \* \*'/.test(cb) && /github\.event\.issue\.pull_request && github\.event\.comment\.user\.type != 'Bot' && \(contains\(github\.event\.comment\.body, '【'\) \|\| contains\(github\.event\.comment\.body, '复核'\)\)/.test(cb));
  // 12-15：workflow_run 加 deploy-notify / staging-migrate 只给 feed 作业（一天几次）；看板作业仍只认 tests，不许退回「每个 CI 完成都开看板」
  T('collab-board.yml：workflow_run 只认 tests（另加只给 feed 用的 deploy-notify、staging-migrate），看板作业只在 tests 完成时跑', /workflow_run:\s*\n\s*workflows: \[tests, deploy-notify, staging-migrate\]\s/.test(cb) && !/workflows: \[[^\]]*tests-fast/.test(cb) && /  board:[\s\S]*?if: \(github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.path == '\.github\/workflows\/tests\.yml'\)/.test(cb));
  T('collab-board.yml：不用 pull_request_target（公开仓库默认拦），合并靠 push main 触发', !/^  pull_request_target:/m.test(cb) && /^  push:\n    branches: \[main\]/m.test(cb)); }

// 12-27（同类第二次：#522 collab-board、#1957 pr-checklist）：公开仓库默认拦 pull_request_target，配了也只会 startup_failure
{ const bad = fs.readdirSync(WF).filter(f => /\.ya?ml$/.test(f) && /^  pull_request_target:/m.test(fs.readFileSync(path.join(WF, f), 'utf8')));
  T('任何工作流都不用 pull_request_target', bad.length === 0, bad);
  const pc = fs.readFileSync(path.join(WF, 'pr-checklist.yml'), 'utf8');
  T('pr-checklist：required 作业在本仓库 PR 的 pull_request 事件上跑；check 作业仍只在转 Ready 时跑', /github\.event_name == 'pull_request' && github\.event\.pull_request\.base\.ref == 'main' && github\.event\.pull_request\.head\.repo\.full_name == github\.repository/.test(pc) && /  check:\n    if: github\.event_name == 'pull_request' && github\.event\.action == 'ready_for_review'/.test(pc) && /types: \[opened, synchronize, reopened, ready_for_review, converted_to_draft, edited\]/.test(pc)); }

// 11-29：gate.sh 认不出提交号（合并后还没 git fetch）时三项全「不适用」、退出 0 = 假绿；合并提交的 diff-tree 默认没有输出，同样被当成「没改东西」。真跑一遍脚本（临时仓库 + 查不到任何运行记录的假 gh）
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-gate-')), repo = path.join(d, 'r'), bin = path.join(d, 'bin'); fs.mkdirSync(repo); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const env = { ...cleanGitEnv(), PATH: bin + path.delimiter + process.env.PATH };
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: repo, env, encoding: 'utf8' }).stdout.trim();
  const commit = f => { fs.writeFileSync(path.join(repo, f), f); git('add', '-A'); git('commit', '-qm', f); return git('rev-parse', 'HEAD') };
  git('init', '-q'); git('checkout', '-qb', 'main'); const doc = commit('a.md'); git('checkout', '-qb', 's'); commit('x.js'); git('checkout', '-q', 'main'); commit('b.md'); git('merge', '-q', '--no-ff', '--no-edit', 's');
  const gate = ref => spawnSync('bash', [path.join(ROOT, 'tools', 'gate.sh'), ref], { cwd: repo, env, encoding: 'utf8' });
  const u = gate('0123abc'); T('gate.sh：认不出的提交号 → 不放行，也不显示「不适用」', u.status === 1 && /认不出提交/.test(u.stdout) && !u.stdout.includes('⚪'), [u.status, u.stdout]);
  const m = gate('HEAD'); T('gate.sh：合并提交带进了脚本、没有运行记录 → 没过', m.status === 1 && /❌ tests：/.test(m.stdout), [m.status, m.stdout]);
  const c = gate(doc); T('gate.sh：只改文档的提交仍是「不适用」、放行（对照）', c.status === 0 && /⚪ tests：不适用/.test(c.stdout), [c.status, c.stdout]);
  // 12-01（本线待办③）：分支尖是 sync_main 合进来的合并提交（^1 = 分支自己的上一个提交，^2 = main）。旧写法对 ^1 比，会把 main 上已经跑过 smoke / tests 的 src 改动算进这个分支，
  // 只改文档的分支被误报 ❌「没有运行记录」。分支尖要对 main 的分叉点比（= 将来推到 main 时才会新增的那部分）。
  git('checkout', '-q', 'main'); git('checkout', '-qb', 'o'); const od = commit('d.md'); git('checkout', '-q', 'main'); fs.mkdirSync(path.join(repo, 'src'));
  commit('src/y.js'); git('update-ref', 'refs/remotes/origin/main', 'main'); git('checkout', '-q', 'o'); git('merge', '-q', '--no-ff', '--no-edit', 'main');
  const tip = gate('HEAD'); T('gate.sh：分支尖是合并了 main 的合并提交、分支自己只改文档 → 不把 main 上已测的 src 改动算进来（smoke / tests 都「不适用」）', tip.status === 0 && /⚪ smoke：不适用/.test(tip.stdout) && /⚪ tests：不适用/.test(tip.stdout), [tip.status, tip.stdout]);
  git('checkout', '-q', 'main'); git('checkout', '-qb', 'p'); commit('z.js'); git('checkout', '-q', 'main'); commit('c.md'); git('update-ref', 'refs/remotes/origin/main', 'main'); git('checkout', '-q', 'p'); git('merge', '-q', '--no-ff', '--no-edit', 'main');
  const tp = gate('HEAD'); T('gate.sh：合并尖的分支自己改了脚本 → 仍然要测（对照，不能把真改动放过去）', tp.status === 1 && /❌ tests：/.test(tp.stdout), [tp.status, tp.stdout]);
  fs.rmSync(d, { recursive: true, force: true }) }

// ⑤ 依赖只写一份（12-14，#1398 ④）：npm 依赖只在根目录 package.json；run_all 按它装；CI 缓存键要随它失效
{ const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), pg = JSON.parse(rd('tests/pg/package.json')), RA = rd('tests/run_all.mjs');
  T('⑤ tests/pg/package.json 不另写依赖（只认根目录 package.json）', !pg.dependencies && !pg.devDependencies, pg);
  T('⑤ run_all 读根目录 package.json 的 dependencies 来装依赖', /path\.join\(HERE, '\.\.', 'package\.json'\)[^\n]*\.dependencies/.test(RA) && !/HERE, 'pg', 'package\.json'/.test(RA));
  T('⑤ run_all 不只在选了 pg / e2e 时才装（单跑 unit 也装）', /LIST\.some\(t => !\['static', 'schema'\]\.includes\(t\.suite\)\)\) \{\n  const pd = path\.join\(CACHE, 'pg'\)/.test(RA));
  for (const w of ['tests.yml', 'local-tests.yml', 'tests-fast.yml']) { const k = (rd('.github/workflows/' + w).match(/key: nbq-[^\n]*hashFiles\(([^)]*)\)/) || [, ''])[1];
    T(`⑤ ${w} 依赖缓存键含根目录 package.json`, /'package\.json'/.test(k), k); } }

console.log(`\nci_paths: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
