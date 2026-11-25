#!/usr/bin/env node
/* 南伴球 · staging 压测（#136 第 2 步；只用 Node 自带 fetch，不引入新依赖）。**只允许打测试环境，打正式域名直接退出。**
 *   node tests/lib/loadtest.mjs --base=https://staging.nanbanqiu-preview.pages.dev [--rps=10] [--secs=30] [--code=<一个公开球局的分享码>]
 *     [--max-p95=800] [--max-err=0.5]      # 阈值（毫秒 / 百分比）：超了 exit 1；默认就是 #136 的「3 倍负载读接口」验收线
 * 模型：每个「会话」= /api/version → /api/venues → /api/games →（有 --code 才）/api/game?code=。全部匿名读接口——每个请求在库里新开一条连接
 *   （asService），正好是 #136 担心的「连接数耗尽」路径；写接口 / 带登录的负载以后再加（要所有者的测试令牌，别写进仓库）。
 * 输出：每个接口的 p50 / p95 / p99、错误率、按状态码分类；5xx 与网络错误单独列。压测前后请所有者看 Supabase 连接数（select count(*) from pg_stat_activity）。
 * 守卫：assertStaging(base) 只放行 https://*.nanbanqiu-preview.pages.dev（staging 与分支预览，都连测试库）；根域名 nanbanqiu-preview.pages.dev 是正式部署，nanbanqiu.app 是正式站，一律拒绝。 */
import { realpathSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const isMain = () => { try { return !!process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url } catch { return false } };   // argv[1] 不存在（node -e / stdin）时按「被引用」处理，不崩
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : d };

export function assertStaging(base) {
  let u; try { u = new URL(base) } catch { throw new Error('压测地址不是合法网址：' + base) }
  if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.nanbanqiu-preview\.pages\.dev$/.test(u.hostname)) throw new Error('只允许压测测试环境（*.nanbanqiu-preview.pages.dev，不含根域名）；拒绝：' + u.hostname);
  return u.origin;
}
export const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p / 100 * sorted.length) - 1)] : 0;

export const run = o => runAgainst(assertStaging(o.base), o);   // 对外入口：先过守卫
export async function runAgainst(origin, { rps, secs, code }) {   // 内部：不过守卫，只给测试用本地假服务器
  const paths = ['/api/version', '/api/venues', '/api/games', ...(code ? ['/api/game?code=' + encodeURIComponent(code)] : [])];
  const rec = Object.fromEntries(paths.map(p => [p, { ms: [], st: {} }])), t0 = Date.now(), jobs = [];
  const hit = async p => { const s = Date.now(); let st; try { const r = await fetch(origin + p, { headers: { 'Cache-Control': 'no-cache' } }); await r.arrayBuffer(); st = r.status } catch { st = 'net' } const r = rec[p]; r.ms.push(Date.now() - s); r.st[st] = (r.st[st] || 0) + 1 };
  const session = async () => { for (const p of paths) await hit(p) };   // 一个会话内串行，会话之间并发
  for (let i = 0; Date.now() - t0 < secs * 1000; i++) { jobs.push(session()); await new Promise(r => setTimeout(r, 1000 / rps)) }
  await Promise.all(jobs);
  const rows = paths.map(p => { const r = rec[p], s = [...r.ms].sort((a, b) => a - b), n = s.length, bad = Object.entries(r.st).filter(([k]) => !/^(2|3)\d\d$/.test(k)).reduce((a, [, v]) => a + v, 0);
    return { path: p, n, p50: pct(s, 50), p95: pct(s, 95), p99: pct(s, 99), err: n ? +(bad / n * 100).toFixed(2) : 0, status: r.st } });
  return { origin, rps, secs, sessions: jobs.length, rows };
}

if (isMain()) {   // 路径含空格 / 中文 / 软链接 / 相对路径都要认得出是命令行运行（否则会静默什么都不跑还 exit 0）
  const base = arg('base', ''), maxP95 = +arg('max-p95', 800), maxErr = +arg('max-err', 0.5);
  try { assertStaging(base) } catch (e) { console.error('❌ ' + e.message); process.exit(2) }
  const out = await run({ base, rps: +arg('rps', 10), secs: +arg('secs', 30), code: arg('code', '') });
  console.log(`压测 ${out.origin}：${out.rps} 会话/秒 × ${out.secs} 秒，共 ${out.sessions} 个会话`);
  let bad = 0; for (const r of out.rows) { const ok = r.p95 <= maxP95 && r.err <= maxErr; if (!ok) bad++;
    console.log(`${ok ? '✅' : '❌'} ${r.path.padEnd(28)} n=${String(r.n).padStart(5)}  p50=${r.p50}ms p95=${r.p95}ms p99=${r.p99}ms  错误率=${r.err}%  ${JSON.stringify(r.status)}`) }
  console.log(bad ? `\n❌ ${bad} 个接口超线（p95 ≤ ${maxP95}ms、错误率 ≤ ${maxErr}%）` : `\n✅ 全部在线内（p95 ≤ ${maxP95}ms、错误率 ≤ ${maxErr}%）`); process.exit(bad ? 1 : 0);
}
