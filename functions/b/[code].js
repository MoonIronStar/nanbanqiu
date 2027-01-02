import { sharePage } from '../../server/og/page.mjs';
import { fromApiBoard } from '../../server/og/card.mjs';
import data from '../../server/og/demo_data.json';
// 本周球局单（#2125）：卡片问同域名的公开接口；?j= 只在那个人确实在场上时接口才回昵称。2.5 秒没结果就用通用卡片
const lookup = url => async code => {
  if (!/^[a-z0-9]{12}$/.test(code)) return null;
  const j = url.searchParams.get('j') || '';
  const r = await fetch(`${url.origin}/api/board?code=${code}&j=${encodeURIComponent(j)}`, { signal: AbortSignal.timeout(2500) });
  return r.ok ? fromApiBoard(await r.json(), code) : null;
};
export const onRequestGet = ({ request, env, params }) => sharePage('b', params.code, request, env, data, lookup(new URL(request.url)));
