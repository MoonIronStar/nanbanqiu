// 澳网数据同步的准点闹钟（#1419）。GitHub 的定时任务实测晚 5～11 小时，所以由每分钟跑的发送程序到点用 workflow_dispatch 触发 metrics.yml。
//   墨尔本 00:00（到 02-01 为止）和 18:00（赛期 01-11～01-31）各触发一次，输入 ao=true + watch=write（两个都要，少一个就只跑一半）。
//   手动触发不受工作流里的赛期判断限制，所以日期窗口在这里守。那个整点内每分钟重试到成功为止，成功后在 R2 记一笔不再发。
//   开关：密钥 GH_DISPATCH_TOKEN（只给这个仓库、只有 Actions 读写）。没配 = 什么都不做；metrics.yml 原有的定时照旧兜底（重复跑没有副作用：没变化不开 PR、不发布）。
import { localNow } from './digest.mjs';

export const DISPATCH_URL = 'https://api.github.com/repos/MoonIronStar/nanbanqiu/actions/workflows/metrics.yml/dispatches';
export const INPUTS = { ao: 'true', watch: 'write' };

// 此刻该触发哪一档：返回记号（墨尔本日期 + 时），不在档期返回 null
export function aoSlot(now) {
  const { today, minutes } = localNow(now, 'Australia/Melbourne'), h = Math.floor(minutes / 60);
  const due = (h === 0 && today <= '2027-02-01') || (h === 18 && today >= '2027-01-11' && today <= '2027-01-31');
  return due ? `${today}T${String(h).padStart(2, '0')}` : null;
}

export async function aoClock(env, { now = Date.now(), fetch: f = fetch, log = console } = {}) {
  const token = env.GH_DISPATCH_TOKEN, store = env.DIGESTS, slot = token && store ? aoSlot(now) : null;
  if (!slot) return null;
  const key = `ao-clock/${slot}`;
  if (await store.head(key)) return null;
  const r = await f(DISPATCH_URL, { method: 'POST', headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'nanbanqiu-notify', 'x-github-api-version': '2022-11-28' }, body: JSON.stringify({ ref: 'main', inputs: INPUTS }) });
  if (!r.ok) { log.error?.('ao_clock_error', slot, r.status); return { slot, ok: false, status: r.status }; }   // 下一分钟再试；不记响应正文
  await store.put(key, new Date(now).toISOString());
  log.log?.('ao_clock', slot);
  return { slot, ok: true };
}
