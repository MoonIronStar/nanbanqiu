import { sharePage } from '../../server/og/page.mjs';
import { aoKeyOf, fromApiAoSession, fromApiAoMeet } from '../../server/og/card.mjs';
import data from '../../server/og/demo_data.json';
// 一起看澳网（E5，/a/码）：场次问内容接口、约看问帖子接口（都是同域名的公开接口，匿名只给看得到的），2.5 秒内没结果就用一起看澳网的通用卡片
const lookup = origin => async code => {
  const a = aoKeyOf(code); if (!a) return null;
  const r = await fetch(origin + (a.t === 's' ? '/api/watch/content' : '/api/watch/posts/' + a.k), { signal: AbortSignal.timeout(2500) });
  if (!r.ok) return null; const j = await r.json();
  return a.t === 's' ? fromApiAoSession(j.doc, a.k) : fromApiAoMeet(j);
};
export const onRequestGet = ({ request, env, params }) => sharePage('a', params.code, request, env, data, lookup(new URL(request.url).origin));
