// 抓一页（ADR 0036）：只抓公网的 http/https，跳转逐跳检查，守 robots.txt，限时限量。结果只分 ok / gone / blocked / error；没读到的另带 why（原因）和 code（返回码），报告里好分清是 robots 还是对方拒绝。
import { lookup } from 'node:dns/promises';
import net from 'node:net';
export const UA = 'NanbanqiuBot/1.0 (club session checker)';
const MAX = 1_500_000, HOPS = 3;

// 不抓的站：默认没有。Tennis Australia / ClubSpark 页面 12-31 起也读（所有者「可以」；12-29 程序读过原页可放行，#2123），仍守 robots、不换 UA、被拦不绕。
// 停读：仓库变量 NBQ_SOCIAL_DENY_HOSTS 写站名（逗号分隔，如 tennis.com.au,clubspark.net），从下一次作业起不请求（跳转过去的也不抓），不用改代码
export const denyHosts = () => (process.env.NBQ_SOCIAL_DENY_HOSTS || '').split(',').map(s => s.trim().toLowerCase().replace(/\.$/, '')).filter(Boolean);
export const denied = u => { try { const h = new URL(u).hostname.toLowerCase().replace(/\.$/, ''); return denyHosts().some(d => h === d || h.endsWith('.' + d)) } catch { return false } };

export function privateIp(ip) {
  if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number); return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) }
  const s = ip.toLowerCase(), v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) return privateIp(v4[1]);
  return !/^[23]/.test(s);   // 只放行全球单播 2000::/3
}
export async function safeUrl(u, resolve = lookup) {
  let x; try { x = new URL(u) } catch { return null }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !['80', '443'].includes(x.port))) return null;
  const host = x.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return privateIp(host) ? null : x;
  if (!host.includes('.') || /\.(local|internal|localhost)$/i.test(host)) return null;
  try { const a = await resolve(host, { all: true }); return a.length && a.every(r => !privateIp(r.address)) ? x : null } catch { return x }   // 解析不了的交给 fetch 报错
}

// robots.txt：取针对我们或 * 的那组，最长匹配定允许 / 不允许
export function allowed(robots, path) {
  const groups = []; let cur = null, inAgents = false;
  for (const raw of String(robots).split('\n')) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*/, ''));
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2];
    if (k === 'user-agent') { if (!inAgents) groups.push(cur = { ua: [], rules: [] }); cur.ua.push(v.toLowerCase()); inAgents = true; continue }
    inAgents = false;
    if (cur && (k === 'allow' || k === 'disallow') && v) cur.rules.push([k === 'allow', v]);
  }
  // 同一个名字的几个组合并看（RFC 9309）；点名我们的优先于 *
  const named = groups.filter(g => g.ua.some(a => a.split('/')[0] === 'nanbanqiubot'));
  const mine = (named.length ? named : groups.filter(g => g.ua.includes('*'))).flatMap(g => g.rules);
  let best = null;
  for (const [ok, pat] of mine) {
    const re = new RegExp('^' + pat.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || pat.length > best[1].length || (pat.length === best[1].length && ok))) best = [ok, pat];
  }
  return best ? best[0] : true;
}

async function readBytes(r, max = MAX) {
  const chunks = []; let n = 0;
  for await (const c of r.body) { n += c.length; chunks.push(c); if (n >= max) break }
  return Buffer.concat(chunks).subarray(0, max);
}
const readText = async r => (await readBytes(r)).toString('utf8');

// types = 允许的内容类型（discover.mjs 放开 xml / pdf）；非文字内容另给原始字节 buf
export function createFetcher({ fetchImpl = fetch, resolve = lookup, timeout = 15000, types = /text\/(html|plain)/i, max = MAX } = {}) {
  const robots = new Map();
  const get = u => fetchImpl(u, { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': UA, accept: 'text/html,text/plain,*/*;q=0.1' } });
  async function rules(x) {
    if (!robots.has(x.origin)) {
      let t = '';
      try {
        let u = await safeUrl(x.origin + '/robots.txt', resolve);
        for (let hop = 0; u && hop <= HOPS; hop++) {
          if (denied(u.href)) { t = null; break }   // robots.txt 跳到禁抓站：不请求，也不抓这一页
          const r = await get(u.href);
          if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = await safeUrl(new URL(r.headers.get('location'), u).href, resolve); continue }
          if (r.status >= 500 || r.status === 429) t = null;   // 暂时读不到 = 这次不抓（RFC 9309）；4xx = 没有限制
          else if (r.ok) t = await readText(r);
          break;
        }
      } catch (e) { if (e?.cause?.code !== 'ENOTFOUND') t = null }   // 超时 / 断线 = 这次不抓；域名没了交给页面请求归类 gone
      robots.set(x.origin, t);
    }
    return robots.get(x.origin);
  }
  return async function page(url) {
    try {
      let x = await safeUrl(url, resolve);
      for (let hop = 0; x && hop <= HOPS; hop++) {
        if (denied(x.href)) return { status: hop ? 'blocked' : 'excluded', why: hop ? '跳到停读的站' : '停读名单' };   // 原网址就在禁抓站 = 跳过；后来跳过去的 = 要提醒后台换网址
        const rb = await rules(x);
        if (rb === null) return { status: 'error', why: 'robots.txt 读不到' };
        if (!allowed(rb, x.pathname + x.search)) return { status: 'blocked', why: 'robots 不允许' };
        const r = await get(x.href);
        if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { x = await safeUrl(new URL(r.headers.get('location'), x).href, resolve); continue }
        if (r.status === 404 || r.status === 410) return { status: 'gone', why: `HTTP ${r.status}`, code: r.status };
        if ([401, 403, 429, 451].includes(r.status)) return { status: 'blocked', why: `HTTP ${r.status}`, code: r.status };
        const type = r.headers.get('content-type') || '';
        if (!r.ok) return { status: 'error', why: `HTTP ${r.status}`, code: r.status };
        if (!types.test(type)) return { status: 'error', why: '不是网页' };
        const buf = await readBytes(r, max);
        return { status: 'ok', html: buf.toString('utf8'), buf, type, url: x.href };
      }
      return { status: 'error', why: '网址不合规或跳转太多' };
    } catch (e) { return e?.cause?.code === 'ENOTFOUND' ? { status: 'gone', why: '域名没了' } : { status: 'error', why: e?.name === 'TimeoutError' ? '超时' : '连不上' } }   // 域名没了算打不开，会提醒后台
  };
}
