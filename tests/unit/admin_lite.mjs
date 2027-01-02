// L 档 · 后台小改轻流程（提案 #2161）：判定纯函数 adminLite + 「截图：」行 + pr_body_check 里的放行 + 工作流接线
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { adminLite, shotLine, LITE_MAX } from '../../tools/lib/admin_lite.mjs';
import { checkBody } from '../../tools/pr_body_check.mjs';
const DIR = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const P = (add, del = []) => ['@@ -1,1 +1,1 @@', ...del.map(l => '-' + l), ...add.map(l => '+' + l)].join('\n');
const f = (filename, add = ['const a=1;'], del = [], o = {}) => ({ filename, status: 'modified', patch: P(add, del), ...o });
// #2159 的真实改动形状：0345 / 0350 / 0375 + 单测 → 能走
const real = [f('src/admin/script/0345-真数据_时间范围.js', ["const ADM_RANGES=[[ADM_H24,'24 小时'],[1,'今天']];", 'S.range=ADM_H24;RANGES.length=0;'], ['S.range=30;RANGES.length=0;']),
  f('src/admin/script/0350-真数据_统计页.js', ["a.download=`${fn}_${admIsH24(S.range)?'24h':S.range+'d'}.csv`"], ["a.download=`${fn}_${S.range}d.csv`"]),
  f('src/admin/script/0375-真数据_球友统计.js', ["<small>${admWindow(S.range).hours?'24 小时':''}</small>"]), f('tests/unit/admin_range.mjs', ["T('x', true);"]), f('tests/e2e/admin_ops.mjs', ["await p.click('#rng [data-rg=\"30\"]');"])];
let r = adminLite(real); T('#2159 那样的后台小改 → 能走 L 档', r.ok, r);
T('样式文件也算', adminLite([f('src/admin/style/0140-真数据.css', ['.x{color:red}'])]).ok);
T('空列表 → 不能', !adminLite([]).ok && !adminLite(null).ok);
for (const [n, fl] of [['前台 src/pwa', 'src/pwa/script/0100-x.js'], ['公共层 src/shared', 'src/shared/script/0130-x.js'], ['接口 server/', 'server/admin/api.mjs'], ['库结构', 'schema.sql'], ['工作流', '.github/workflows/tests.yml'],
  ['工具', 'tools/pr_merge.sh'], ['判定脚本自己', 'tools/lib/admin_lite.mjs'], ['后台页面拼接清单', 'src/admin.list'], ['Service Worker', 'sw.js'], ['别的测试', 'tests/e2e/fullstack.mjs']])
  T(`混了${n} → 不能`, !adminLite([...real, f(fl)]).ok, adminLite([...real, f(fl)]));
for (const fl of ['src/admin/script/0290-真登录与真模式.js', 'src/admin/script/0330-真数据_管理员与日志.js', 'src/admin/script/0366-真数据_内部账号.js'])
  T(`碰登录 / 权限 / 内部账号文件 ${fl.slice(17, 21)} → 不能`, !adminLite([f(fl)]).ok);
T('改名：旧名不在白名单 → 不能', !adminLite([f('src/admin/script/0400-x.js', ['a'], [], { status: 'renamed', previous_filename: 'src/shared/script/0400-x.js' })]).ok);
T('删文件 → 不能', !adminLite([f('src/admin/script/0400-x.js', [], ['a'], { status: 'removed' })]).ok);
T('src 没有 diff（过大 / 二进制）→ 不能', !adminLite([{ filename: 'src/admin/script/0400-x.js', status: 'modified' }]).ok);
T('测试文件没有 diff 不挡（只看 src 的改动行）', adminLite([f('src/admin/script/0400-x.js'), { filename: 'tests/unit/admin_x.mjs', status: 'added' }]).ok);
for (const w of ["if(!can('perm.x'))", "toLogin('过期')", "localStorage.setItem('r',1)", "const tok=token;", "if(NBQ_X_ON)", "await admApi('POST','/export',{})", "with_ids:true", '推送一条', 'webpush.send()'])
  T(`改动行碰关键词「${w}」→ 不能`, !adminLite([f('src/admin/script/0400-x.js', [w])]).ok);
T('关键词出现在删掉的行也算（删权限检查同样要完整流程）', !adminLite([f('src/admin/script/0400-x.js', ['ok()'], ["if(!perm('x'))return"])]).ok);
T('数组 .push( 不算推送', adminLite([f('src/admin/script/0400-x.js', ['RANGES.push(r)'])]).ok);
T('只读 GET 的 admApi 不挡', adminLite([f('src/admin/script/0400-x.js', ["await admApi('GET','/stats?fns=a')"])]).ok);
const many = n => Array.from({ length: n }, (_, i) => `const v${i}=${i};`);
T(`src 改动 ${LITE_MAX} 行 → 能`, adminLite([f('src/admin/script/0400-x.js', many(LITE_MAX))]).ok);
T(`src 改动 ${LITE_MAX + 1} 行 → 不能`, !adminLite([f('src/admin/script/0400-x.js', many(LITE_MAX + 1))]).ok);
T('测试文件的行数不算进上限', adminLite([f('src/admin/script/0400-x.js'), f('tests/e2e/admin_ops.mjs', many(200))]).ok);
// 「截图：」行
T('截图：Markdown 图片', shotLine('截图：![默认 24 小时](https://github.com/user-attachments/assets/abc)'));
T('截图：<img>', shotLine('- 截图: <img src="https://x/y.png" width="300">'));
T('截图：png 链接', shotLine('截图：https://example.com/a.png'));
T('截图：只写字没有图 → 不算', !shotLine('截图：看过了') && !shotLine('截图：（附改动处截图）') && !shotLine(''));
T('正文里提到截图不算（要行首）', !shotLine('请看截图：![a](https://x/a.png) 之类'.replace(/^/, '说明 ')));
// pr_body_check：只有 L 档才认截图；非 L 档照旧要勾
const B = '入口清单：无（只改后台统计默认值，不涉及用户可改数据）\n- [ ] 较大风险　- [x] 小修小补\n- [ ] 前台改动：真机在预览站看过画面（不只是测试）\n', SRC = ['src/admin/script/0345-x.js'];
const SHOT = '截图：![a](https://github.com/user-attachments/assets/abc)\n';
T('L 档 + 截图 → 合并时不要求勾真机', checkBody(B + SHOT, SRC, { merge: true, lite: true }).length === 0, checkBody(B + SHOT, SRC, { merge: true, lite: true }));
T('L 档没截图 → 仍要勾，并提示可写截图', checkBody(B, SRC, { merge: true, lite: true }).some(x => /真机在预览站看过画面.*截图/.test(x)));
T('非 L 档有截图 → 仍要勾', checkBody(B + SHOT, SRC, { merge: true }).some(x => /真机在预览站看过画面/.test(x)));
// 工作流接线：判定取 base（main）上的脚本；L 档一台机器、只跑 --grep=admin；pr-checklist / pr_merge 闸门都带上判定脚本
const read = p => fs.readFileSync(path.join(DIR, p), 'utf8'), tests = read('.github/workflows/tests.yml');
T('tests.yml scope：判定脚本从 PR 目标分支取', /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n\s+sparse-checkout: tools\/lib\/admin_lite\.mjs/.test(tests));
T('tests.yml scope：输出 admin', /admin: \$\{\{ steps\.a\.outputs\.admin \}\}/.test(tests));
T('tests.yml：L 档一台机器', /needs\.scope\.outputs\.admin == '1'\) && '\["1\/1"\]'/.test(tests));
T('tests.yml：L 档只跑 --grep=admin，且只在 pull_request', /--grep=admin --jobs=2; return/.test(tests) && /ADMIN_LITE: \$\{\{ github\.event_name == 'pull_request' && needs\.scope\.outputs\.admin == '1'/.test(tests));
T('pr-checklist 稀疏检出带判定脚本', /tools\/pr_body_check\.mjs\n\s+tools\/lib\/repo\.mjs\n\s+tools\/lib\/admin_lite\.mjs/.test(read('.github/workflows/pr-checklist.yml')));
T('pr_merge 闸门脚本名单带判定脚本', /GATE="[^"]*tools\/lib\/admin_lite\.mjs/.test(read('tools/pr_merge.sh')));
console.log(`admin_lite: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
