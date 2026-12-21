import { sharePage } from '../../server/og/page.mjs';
import { fromApiCourt } from '../../server/og/card.mjs';
import data from '../../server/og/demo_data.json';
// 公共球场（ADR 0033 第二层，/c/编号）：和 /w/编号 同一个做法，问同域名的公开接口，2.5 秒内没结果就用通用的地图卡片
const lookup = origin => async no => {
  if (!/^\d{1,9}$/.test(no)) return null;
  const r = await fetch(origin + '/api/map/court/' + no, { signal: AbortSignal.timeout(2500) });
  return r.ok ? fromApiCourt((await r.json()).place) : null;
};
export const onRequestGet = ({ request, env, params }) => sharePage('c', params.no, request, env, data, lookup(new URL(request.url).origin));
