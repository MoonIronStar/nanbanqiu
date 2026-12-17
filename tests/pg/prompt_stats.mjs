// 提示看板（T8 #1432）：prompt_opens / prompt_by_id，经 GET /admin/api/stats。真 PostgreSQL + 线上同一个角色。
// 覆盖：一次打开 = 同设备同 open · 只被挡的打开算 0 个 · 3 个以上归一档 · 没 open 的不算 · 四档总在（没数据全 0）·
//       按提示编号计出现 / 被挡和原因分列 · 未登记的编号不计 · 时间窗口 · 只读角色能看、没有 uuid · 函数不给 nbq_user。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('prompt_stats'), { T, call, as, one, q } = K;
try {
  const ev = (hrs, anon, event, props) => q(`insert into events(occurred_at,anon_id,session_id,build,event,props) values (now() - ($1 || ' hours')::interval,$2,'s-'||$2,'pwa',$3,$4)`, [String(hrs), anon, event, props]);
  const sh = (h, a, open, id) => ev(h, a, 'prompt_shown', { id, level: 2, open }), su = (h, a, open, id, reason) => ev(h, a, 'prompt_suppressed', { id, reason, open });
  const RANGE = h => `&from=${new Date(Date.now() - h * 3600e3).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`;
  const get = (ck = as.operator, extra = RANGE(24 * 30)) => call('GET', '/admin/api/stats?fns=prompt_opens,prompt_by_id' + extra, { cookie: ck });
  let r = await get(); const z = r.j?.data?.prompt_opens;
  T('没数据：四档都在、全 0；每个提示 9 行都在、全 0', r.s === 200 && z?.map(x => x.prompts).join() === '0 个,1 个,2 个,3 个及以上' && z.every(x => x.open_n === 0) && r.j.data.prompt_by_id?.length === 9 && r.j.data.prompt_by_id.every(x => x.shown === 0 && x.suppressed === 0), r.j);
  // 设备 a：打开 o1 出 1 个（推送）、另一个被挡（定位 held）；打开 o2 只被挡（0 个）
  await sh(10, 'a', 'o1', 'push_auto'); await su(10, 'a', 'o1', 'geo_auto', 'held'); await su(9, 'a', 'o2', 'intro_bar', 'busy');
  // 设备 b：打开 o1（和 a 同名，但是另一台设备，是另一次打开）出 2 个；打开 o3 出 4 个（归 3 个及以上）
  await sh(8, 'b', 'o1', 'intro_bar'); await sh(8, 'b', 'o1', 'push_nudge'); await sh(8, 'b', 'o1', 'push_nudge'); for (const id of ['acct_block', 'geo_auto', 'a2hs_applied', 'push_nudge']) await sh(7, 'b', 'o3', id);   // b/o1 里提醒卡报了两次：这次打开仍算 2 个（复核 7824496664）
  await su(7, 'b', 'o3', 'push_nudge', 'ctx_budget'); await su(7, 'b', 'o3', 'push_auto', 'sys_budget'); await su(7, 'b', 'o3', 'intro_bar', 'outranked'); await su(7, 'b', 'o3', 'geo_auto', 'weird');
  // 不该算的：没有 open、open 为空（不进「一次打开」，但出现 / 被挡次数照算）；未登记的编号；窗口之外；别的事件
  await sh(6, 'c', undefined, 'geo_auto'); await sh(6, 'c', '', 'geo_auto'); await sh(6, 'c', 'o9', 'not_a_prompt'); await sh(24 * 40, 'd', 'o1', 'push_auto'); await ev(5, 'e', 'a2hs_open', { id: 'push_auto', open: 'o1' });
  r = await get(); T('运营：200', r.s === 200, r);
  const o = Object.fromEntries((r.j?.data?.prompt_opens || []).map(x => [x.prompts, x.open_n]));
  T('一次打开：0 个 1 次（a/o2 只被挡）、1 个 1 次（a/o1）、2 个 1 次（b/o1，和 a/o1 同名但是另一台设备；提醒卡报了两次只算 1 个）、3 个及以上 1 次（b/o3 四个）；c/o9 只有未登记编号，不算', o['0 个'] === 1 && o['1 个'] === 1 && o['2 个'] === 1 && o['3 个及以上'] === 1, o);
  const by = Object.fromEntries((r.j?.data?.prompt_by_id || []).map(x => [x.prompt, x]));
  T('按提示：9 个登记编号总在、按固定顺序，没出现过的全 0；未登记编号不计', r.j.data.prompt_by_id.map(x => x.prompt).join() === '账号受限提示,定位询问,推送询问,登录前放到桌面,首页引导条,通知页顶部卡,申请 / 邀约后的提醒卡,申请后放到桌面,微信里换浏览器横条' && by['通知页顶部卡'].shown === 0 && by['通知页顶部卡'].suppressed === 0, r.j.data.prompt_by_id);
  T('推送询问：出现 1（窗口外那次不算、别的事件不算），被挡 1（这次已问过系统权限）', by['推送询问']?.shown === 1 && by['推送询问'].suppressed === 1 && by['推送询问'].sys_budget === 1, by['推送询问']);
  T('定位询问：出现 3（含没 open 的两次），被挡 2：别的提示正开着 1、其他原因 1', by['定位询问']?.shown === 3 && by['定位询问'].suppressed === 2 && by['定位询问'].held === 1 && by['定位询问'].other === 1, by['定位询问']);
  T('首页引导条：出现 1，被挡 2（弹层忙 1、让给更要紧的 1）', by['首页引导条']?.shown === 1 && by['首页引导条'].busy === 1 && by['首页引导条'].outranked === 1, by['首页引导条']);
  T('提醒卡：出现 3（按事件条数，重复上报也算），被挡 1（这次已出过情境提示）', by['申请 / 邀约后的提醒卡']?.shown === 3 && by['申请 / 邀约后的提醒卡'].ctx_budget === 1, by['申请 / 邀约后的提醒卡']);
  T('数字是数字、没有任何 uuid', !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(r.j.data)) && r.j.data.prompt_by_id.every(x => Object.entries(x).every(([k, v]) => k === 'prompt' || typeof v === 'number')), r.j.data);
  r = await get(as.viewer); T('只读角色也能看（只有次数）', r.s === 200 && Array.isArray(r.j?.data?.prompt_opens) && Array.isArray(r.j.data.prompt_by_id), r);
  r = await get(as.operator, RANGE(7.5)); const w = Object.fromEntries(r.j.data.prompt_opens.map(x => [x.prompts, x.open_n]));
  T('时间窗口：最近 7.5 小时 → 一次打开只剩 b/o3；推送询问只剩被挡那次', w['0 个'] === 0 && w['1 个'] === 0 && w['2 个'] === 0 && w['3 个及以上'] === 1 && r.j.data.prompt_by_id.find(x => x.prompt === '推送询问')?.shown === 0, r.j.data);
  T('函数不给 nbq_user / nbq_service 执行', (await one(`select bool_or(has_function_privilege(x, f, 'execute')) b from unnest(array['nbq_user','nbq_service']) x, unnest(array['prompt_opens(timestamptz,timestamptz)','prompt_by_id(timestamptz,timestamptz)']) f`)).b === false);
  await K.done();
} catch (e) { await K.done(e) }
