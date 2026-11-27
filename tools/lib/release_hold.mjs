// 发布暂停标记（ADR 0016 修订 2 第 5–8 条）：回滚 / 出事后在后台「开关」页开 off_release_hold，合并和推 main 在流程上被拦住，
// 防止「开着自动部署，下一次 push main 把回滚盖掉」（11-20 演练已证实）。它是流程闸门，不是技术闸门：有写权限的人仍可绕过（GitHub 网页合并等），
// 所以只在 pr_merge.sh、.githooks/pre-push、handoff_check.sh 三处读它；不要把它当安全边界。
//   node tools/lib/release_hold.mjs --gate    pr_merge / pre-push 用：暂停中退出码 3 并说明怎么办；其余一律 0（读不到 = 不暂停，只提示）
//   node tools/lib/release_hold.mjs --line    handoff_check 用：只在暂停中打一行，其余静默
//   环境变量：NBQ_HOLD_BASE（默认 https://nanbanqiu.app，测试用）· NBQ_HOLD_OVERRIDE="原因"（热修 / 确需合并时放行，原因会打印）
// 读法：GET /api/switches（公开、不缓存）；app_switches_get 只返回已开的 off_*，所以「没有这个键」= 没暂停；接口读不到 / 返回不是预期结构 = 未知（不拦）。
import { pathToFileURL } from 'node:url';
export const HOLD_KEY = 'off_release_hold', DEFAULT_BASE = 'https://nanbanqiu.app', BLOCK_CODE = 3;

// 纯函数：接口返回 → on | off | unknown。只认 === true（字符串 "true"、1 都不算开）
export const parseHold = body => {
  const s = body && typeof body === 'object' ? body.switches : null;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'unknown';
  return s[HOLD_KEY] === true ? 'on' : 'off';
};

// 网络：任何失败（超时、非 200、不是 JSON）都是 unknown，不抛
export async function readHold({ base = process.env.NBQ_HOLD_BASE || DEFAULT_BASE, fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetchImpl(base.replace(/\/$/, '') + '/api/switches', { signal: ac.signal, headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) return { state: 'unknown', detail: `HTTP ${r.status}` };
    return { state: parseHold(await r.json()), detail: '' };
  } catch (e) { return { state: 'unknown', detail: e?.name === 'AbortError' ? `超过 ${timeoutMs / 1000} 秒没响应` : String(e?.message || e).slice(0, 80) }
  } finally { clearTimeout(t) }
}

// 纯函数：状态 + 放行原因 → 怎么办。level：ok 放行不说话 · warn 放行但要说 · block 拦
export function decide(state, override = '', detail = '') {
  const why = String(override || '').trim();
  if (state === 'off') return { level: 'ok', msg: '' };
  if (state === 'unknown') return { level: 'warn', msg: `未能核对暂停标记${detail ? `（${detail}）` : ''}：按「没暂停」处理，不拦；出过事的话先自己看一眼后台「开关」页` };
  if (why.length >= 2) return { level: 'warn', msg: `发布暂停中（后台开关 ${HOLD_KEY}），按 NBQ_HOLD_OVERRIDE 放行，原因：${why}` };
  return { level: 'block', msg: `发布暂停中（后台开关 ${HOLD_KEY} 已开）：回滚 / 事故处理期间不合并、不推 main。修好后由所有者在后台「开关」页关闭，并在 #65「本周」块写一句原因。热修或确需合并：NBQ_HOLD_OVERRIDE="原因（至少 2 个字）" 再跑一次，原因会打印并留痕` };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    const { state, detail } = await readHold(), d = decide(state, process.env.NBQ_HOLD_OVERRIDE, detail);
    if (process.argv.includes('--line')) { if (state === 'on') console.log(`── 🛑 发布暂停中（${HOLD_KEY}）：先别合并、别推 main；清除须所有者，并在 #65「本周」块写原因`); process.exit(0) }
    if (d.msg) console.log(d.msg);
    process.exit(d.level === 'block' ? BLOCK_CODE : 0);
  } catch (e) { console.log(`未能核对暂停标记（${String(e?.message || e).slice(0, 80)}）：不拦`); process.exit(0) }
}
