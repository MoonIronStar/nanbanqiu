import { sharePage } from '../../server/og/page.mjs';
import { fromApiWall } from '../../server/og/card.mjs';
import data from '../../server/og/demo_data.json';
// 地图地点（ADR 0033，/w/编号）：问同域名的公开接口（匿名只给已验证的点），2.5 秒内没结果就用通用的地图卡片
const lookup = origin => async no => {
  if (!/^\d{1,9}$/.test(no)) return null;
  const r = await fetch(origin + '/api/map/wall/' + no, { signal: AbortSignal.timeout(2500) });
  return r.ok ? fromApiWall((await r.json()).place) : null;
};
export const onRequestGet = ({ request, env, params }) => sharePage('w', params.no, request, env, data, lookup(new URL(request.url).origin));
