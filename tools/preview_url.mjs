// 分支预览站地址（11-10）：不要按分支名手拼——Cloudflare Pages 会把分支名改成别名，太长还会截断。
//   11-09 记过一次「拼的地址不存在」，11-09 PR #131 又犯一次（同类第二次 → 做成工具）。
//   规则（以实际部署结果核对过：claude/wonderful-hawking-nzfgi7 → claude-wonderful-hawking-nzf）：
//   小写；字母数字以外的字符换成 -；截到 28 个字符；去掉首尾的 -。
//   最终以 PR 上「Cloudflare Pages」检查里的 Branch Preview URL 为准（部署失败时这个地址打不开）。
// 用法：node tools/preview_url.mjs [分支名] [--contents]　（不写就用当前分支；--contents 另列「预览不含」哪些未合并的重叠分支，#454）
//   node tools/preview_url.mjs --check <地址…>　给所有者发地址前先核对（12-26，逃逸「地址没核对」第 3 次）：分支预览 = 哪个分支 @ 哪个提交、部署成没成；主干 = 演示站；其他地址真打开看状态码。退出码 1 = 有对不上的
import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath } from 'url'; import { realpathSync } from 'fs';
export const HOST = 'nanbanqiu-preview.pages.dev';
export function aliasOf(branch) {
  return String(branch || '').toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 28).replace(/^-+|-+$/g, '');
}
// 别名为空（空串、只有符号、纯中文分支名）→ 返回空串，不拼出打不开的「https://.nanbanqiu-preview…」（#190 复核建议）
// 12-15：主干域名 HOST 本身是「演示模式」（src/admin/page/0020-页面.html 与前台按域名写死：假数据、无真登录、没有「看球内容」等真数据页）。
//   有人把它当真后台给所有者（会话里查到的是主干，没说它是演示站）→ 每次打印主干地址都带这句，真数据一律用分支预览（子域名，连测试库）。
export const DEMO_HOST_NOTE = `⚠ ${HOST} 是演示站：App 和 /admin 都只有假数据，没有真登录，也没有「看球内容」等真数据页。要看真数据 / 真后台，开分支：bash tools/new_branch.sh <名>，用 https://<别名>.${HOST}（连测试库）。`;
export const isDemoURL = u => u === `https://${HOST}`;
export const previewURL = branch => branch === 'main' ? `https://${HOST}` : (aliasOf(branch) ? `https://${aliasOf(branch)}.${HOST}` : '');
// #454：预览站只含本分支自己。列出「有未合并改动、与本分支改的文件重叠、又不是本分支祖先」的 origin/* 分支（只用 git；已被压缩合并进 main 的内容与 main 一致，不会误报）。
export function unmergedOverlaps({ cwd = '.', base = 'origin/main', head = 'HEAD', env = process.env } = {}) {
  const g = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env }).trim(), L = s => s ? s.split('\n') : [];
  const mine = new Set(L(g('diff', '--name-only', `${base}...${head}`)));
  const out = [];
  for (const r of L(g('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin'))) {
    if (r === base || r === 'origin' || r.endsWith('/HEAD')) continue;
    if (spawnSync('git', ['merge-base', '--is-ancestor', r, head], { cwd, env }).status === 0) continue;
    const theirs = new Set(L(g('diff', '--name-only', `${base}...${r}`)));
    const differs = new Set(L(g('diff', '--name-only', base, r)));
    const n = [...theirs].filter(f => mine.has(f) && differs.has(f)).length;
    if (n) out.push({ branch: r.replace(/^origin\//, ''), files: n });
  }
  return out;
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const ci = process.argv.indexOf('--check');
  if (ci > 0) {   // 和 pr_say 发出前用的是同一个核对（tools/lib/say_evidence.mjs urlCheck）
    const list = process.argv.slice(ci + 1).filter(a => !a.startsWith('--')); if (!list.length) { console.error('用法：--check <地址…>'); process.exit(2); }
    const r = (await (await import('./lib/say_evidence.mjs')).realChecks({ HOST, aliasOf, DEMO_HOST_NOTE })).urls(list.join('\n'));
    console.log([r.text, ...r.notes].join('\n')); if (r.block.length) { console.log('⛔ 对不上：\n  ' + r.block.join('\n  ')); process.exit(1); }
    process.exit(0);
  }
  const pos = process.argv.slice(2).filter(a => !a.startsWith('--')); const b = pos[0] || execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
  console.log(previewURL(b) || `（分支名「${b}」算不出预览别名，以 PR 上「Cloudflare Pages」检查为准）`);
  if (isDemoURL(previewURL(b))) console.log(DEMO_HOST_NOTE);
  console.log('（推送后约 1 分钟部署好；以 PR 上「Cloudflare Pages」检查里的 Branch Preview URL 为准）');
  // K2a（Issue #951，G1）：预览核对——被测的模式 / 代码真的在这个分支里吗？没有就是 12-02 13:17 那次：?kbmode=aria 静默回落 js，两个对照臂跑同一份代码。
  //   用法：node tools/preview_url.mjs <分支> --has aria　　退出码 0 = 有；1 = 没有（预览会静默回落，对照作废）
  const hi = process.argv.indexOf('--has');
  if (hi > 0) {
    const mode = process.argv[hi + 1]; if (!mode || mode.startsWith('--')) { console.error('用法：--has <模式名>'); process.exit(2); }
    const ref = pos[0] && pos[0] !== 'HEAD' ? `origin/${pos[0]}` : 'HEAD';
    const r = spawnSync('git', ['grep', '-nF', `'${mode}'`, ref, '--', 'src/pwa/script'], { encoding: 'utf8' });
    if (r.status !== 0 && r.status !== 1) { console.error(`git grep 出错（退出码 ${r.status}）：${(r.stderr || '').trim().split('\n')[0]}`); process.exit(2); }   // 不是 0 / 1 = 没法核对，不能当成「不含」
    const sha = execFileSync('git', ['rev-parse', '--short', ref], { encoding: 'utf8' }).trim();
    if (r.status === 0) { console.log(`✅ ${ref}@${sha} 含模式 '${mode}'：${r.stdout.split('\n').filter(Boolean).slice(0, 3).map(l => l.split(':').slice(1, 3).join(':')).join('；')}`); process.exit(0); }
    console.log(`⛔ ${ref}@${sha} 不含模式 '${mode}'：预览站会静默回落到默认（js），用它做对照等于两臂同代码。?dbg 浮层第一行会显示「请求→实际」。`); process.exit(1);
  }
  if (process.argv.includes('--contents')) {
    const o = unmergedOverlaps({ head: pos[0] ? `origin/${pos[0]}` : 'HEAD' });
    console.log(o.length ? o.map(x => `⚠ 预览不含：${x.branch}（重叠 ${x.files} 个文件）`).join('\n') : '预览含 / 不含：没有与本分支重叠的未合并分支');
  }
}
