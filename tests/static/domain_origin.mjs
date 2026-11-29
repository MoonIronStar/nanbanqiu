// 域名单一来源守卫（11-29）：微信分享标题闪回的根因 = 分享链接固定是 apex，而上午新加了 apex→www 的 301，微信分享扩展不跟跳转；
// 预览站分享自己的域名（不跳转）所以预览一直能过。要避免的是同一类问题：对外发出去的链接和「真正对外服务的域名」对不上。
//   ① 前台常量 NBQ_CANON 和后端 CANONICAL_ORIGIN 一致；② 前台所有写成 https://nanbanqiu.app/… 的链接都必须经 shareURL() / nbqLinkFor()（由它换成标准域名 / 预览站域名）；
//   ③ 页面头部静态标签（og:url / og:image）只能是标准域名；④ 后端不再写死域名链接（统一用 CANONICAL_ORIGIN），不是链接的标识符除外（白名单写明理由）。
//   ⑤ 别名域名清单只在 server/site_route.mjs 一处。正反例自检在前，防止规则本身失效。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const walk = (d, ext, out = []) => { if (!fs.existsSync(d)) return out; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, ext, out); else if (ext.test(f.name)) out.push(p) } return out };
const rel = p => path.relative(DIR, p);
const LIT = /https?:\/\/(?:www\.)?nanbanqiu\.app/;
const isComment = line => /^\s*(\/\/|\*|\/\*)/.test(line);
// ② 前台脚本：每个写成域名的链接，同一行必须经 shareURL( / nbqLinkFor(
//   后台脚本只在正式站（后台域名）运行、没有预览站换域名的需求：标准域名的写法允许，apex 不行；常量定义那一行本身除外
export const badFront = (src, admin = false) => src.split('\n').flatMap((l, i) => { const lit = admin ? /https?:\/\/nanbanqiu\.app/ : LIT; return lit.test(l) && !isComment(l) && !/const NBQ_CANON=/.test(l) && !/shareURL\(|nbqLinkFor\(/.test(l) ? [i + 1] : [] });
// ③ 页面头部：只能是标准域名
export const badHead = (src, canon) => (src.match(new RegExp(LIT.source, 'g')) || []).filter(x => x !== canon);
// ④ 后端：不许写死域名链接（白名单文件除外）
const SERVER_ALLOW = { 'server/api/jwt.mjs': '令牌签发者标识 OWN_ISS（不是链接，改了会让已发的令牌失效）', 'server/site_route.mjs': '标准域名常量本身' };
export const badServer = (src) => src.split('\n').flatMap((l, i) => LIT.test(l) && !isComment(l) ? [i + 1] : []);

const core = fs.readFileSync(path.join(DIR, 'src/shared/script/0210-埋点_v2_核心.js'), 'utf8');
const srv = await import(pathToFileURL(path.join(DIR, 'server/site_route.mjs')).href);
// 自检（规则本身会不会失效）
T('自检：裸写 apex 链接会被抓到', badFront("const u='https://nanbanqiu.app/g/'+id;").length === 1);
T('自检：经 shareURL / nbqLinkFor 的不算', badFront("const u=shareURL('https://nanbanqiu.app/g/'+id,'wx');").length === 0 && badFront("x=nbqLinkFor('https://nanbanqiu.app/g/'+id,location.hostname)").length === 0);
T('自检：后台脚本写标准域名不算、写 apex 算', badFront("x='https://www.nanbanqiu.app/c'", true).length === 0 && badFront("x='https://nanbanqiu.app/c'", true).length === 1);
T('自检：注释里的域名不算', badFront("// 见 https://nanbanqiu.app/g/").length === 0 && badFront(" * https://nanbanqiu.app").length === 0);
T('自检：页面头部写 apex 会被抓到，写标准域名不会', badHead('<meta content="https://nanbanqiu.app/">', srv.CANONICAL_ORIGIN).length === 1 && badHead('<meta content="https://www.nanbanqiu.app/">', srv.CANONICAL_ORIGIN).length === 0);

// ① 常量一致
const m = core.match(/const NBQ_CANON='([^']+)'/);
T('前台 NBQ_CANON 存在且 = 后端 CANONICAL_ORIGIN', !!m && m[1] === srv.CANONICAL_ORIGIN, { front: m && m[1], server: srv.CANONICAL_ORIGIN });
// ② 前台脚本
const front = walk(path.join(DIR, 'src'), /\.js$/).filter(p => /[\\/]script[\\/]|[\\/]side[\\/]/.test(p)); const frontBad = [];
for (const f of front) { const l = badFront(fs.readFileSync(f, 'utf8'), /[\\/]admin[\\/]/.test(f)); if (l.length) frontBad.push(rel(f) + ':' + l.join(',')) }
T(`前台 ${front.length} 个脚本：写成域名的链接都经 shareURL() / nbqLinkFor()（新写链接别直接拼 https://nanbanqiu.app/…）`, frontBad.length === 0, frontBad);
// ③ 页面头部
const heads = walk(path.join(DIR, 'src'), /\.html$/); const headBad = [];
for (const f of heads) { const b = badHead(fs.readFileSync(f, 'utf8'), srv.CANONICAL_ORIGIN); if (b.length) headBad.push(rel(f) + ':' + b.join(',')) }
T(`页面头部 ${heads.length} 个：域名只能是标准域名 ${srv.CANONICAL_ORIGIN}`, headBad.length === 0, headBad);
// ④ 后端
const serverFiles = [...walk(path.join(DIR, 'server'), /\.mjs$/), ...walk(path.join(DIR, 'functions'), /\.js$/), ...walk(path.join(DIR, 'worker'), /\.mjs$/)]; const srvBad = [];
for (const f of serverFiles) { if (SERVER_ALLOW[rel(f)]) continue; const l = badServer(fs.readFileSync(f, 'utf8')); if (l.length) srvBad.push(rel(f) + ':' + l.join(',')) }
T(`后端 ${serverFiles.length} 个文件：不写死域名链接（用 CANONICAL_ORIGIN）；白名单 ${Object.keys(SERVER_ALLOW).length} 个都写了理由`, srvBad.length === 0 && Object.values(SERVER_ALLOW).every(x => x.length > 4), srvBad);
// ⑤ 别名清单只在一处
const dup = serverFiles.filter(f => rel(f) !== 'server/site_route.mjs' && /ALIAS_HOSTS\s*=/.test(fs.readFileSync(f, 'utf8'))).map(rel);
T('别名域名清单 ALIAS_HOSTS 只在 server/site_route.mjs 定义一处', dup.length === 0, dup);
console.log(`domain_origin: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
