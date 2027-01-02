// Club Social 来源定期检查（ADR 0036，metrics.yml social-watch）：问库里哪些网址到期 → 抓 → 抽事实 → 上报。
// 只上报：有变化进后台审核队列、把复核日提前；任何对外的值都不在这里改。
//   环境变量：NBQ_DB_URL（必填）· NBQ_SOCIAL_DRY（只抓只看、不写库）· NBQ_SOCIAL_REPORT（摘要写到这个文件）· GITHUB_OUTPUT（写 alert=1）
//   NBQ_SOCIAL_DRILL=1（告警演练）：抓 4 个不存在的 .invalid 网址，不连库不写库，按失败退出，让工作流真的开一次 Issue
//   NBQ_SOCIAL_CHANGE=1（改页演练，工作流只给测试库）：挑一个有上线场次的来源，读真页面、多加一行假场次再上报；再跑一次 = 不加，改回去
//   退出码：0 跑完 · 1 出错，或抓了 4 个以上、过半没读到（error / gone / blocked），或全部被拒，或写库的某一步整个失败
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { facts, notices, publicLine, factsHash, landline, contacts } from './extract.mjs';
import { createFetcher } from './fetch.mjs';
import { compare, RULE } from './verify.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const govHost = h => /(^|\.)gov\.au\.?(:\d+)?$/i.test(h)
// 心跳：坏了，或试过的一个都没读到 = 这次不算成功
// 失败重试的来源不算（每天重试同一个坏网址，不该天天报「这次没跑成」）
const fresh = out => { const r = out.retry || { n: 0, ok: 0, bad: 0, blocked: 0 }; return { n: out.due - (out.excluded || 0) - r.n, ok: out.ok - r.ok, bad: out.error + out.gone + (out.blocked || 0) + (out.skipped || 0) - r.bad, blocked: (out.blocked || 0) + (out.skipped || 0) - r.blocked } };
export const beat = out => { const f = fresh(out); return broken(out) || (f.n > 0 && f.ok === 0) ? 'failed' : 'ok' };
export const clubBeat = out => out.tripped || out.steps.includes('俱乐部资料上报') ? 'failed' : 'ok';
// 对方拒绝（401 / 403 / 451）同一主机连续 3 次、或 429 一次：这次不再请求它。没请求的不上报（排期不动，下次作业先读它们），计入 skipped
export const HOST_STOP = 3;
// 熔断：比得出变化的来源里超过两成「变了」（至少 10 个）= 多半是改版或解析坏了，这一批的变化整批不入队
export const TRIP_MIN = 10, TRIP_RATE = 0.2;
// Tennis Australia / ClubSpark 平台页（12-31 起也读，#2186）：报告里单独计数，看对方让不让程序读
export const PLATFORM = /(^|\.)(tennis\.com\.au|clubspark\.[a-z.]+)$/i;
export async function run(db, { page = createFetcher(), dry = false, accept = false, gap = 3000, limit = 200, wait = sleep, runId = '', club = false, reads = false, web = false } = {}) {
  const call = async (sql, p) => (await db.query(sql, p)).rows[0].r;
  const due = await call('select svc_social_watch_due($1) as r', [limit]);
  const out = { due: due.length, ok: 0, gone: 0, blocked: 0, error: 0, empty: 0, excluded: 0, skipped: 0, why: {}, club: 0, clubPages: 0, steps: [], changed: [], failed: [], conflict: [], retry: { n: 0, ok: 0, bad: 0, blocked: 0 }, ta: { due: 0, ok: 0, gone: 0, blocked: 0, error: 0, excluded: 0, skipped: 0 } }, hit = new Map(), refused = new Map();
  const reps = [], info = new Map();   // info: 来源 id → 页面上的俱乐部资料（库里有 20270194 才交）
  for (const s of due) {
    let host = ''; try { host = new URL(s.url).host } catch { /* 抓取时记 error */ }
    const stop = refused.get(host) >= HOST_STOP;
    if (!stop && hit.has(host)) await wait(gap);
    hit.set(host, true);
    const r = stop ? { status: 'skipped', why: '没再请求' } : await page(s.url), rep = { id: s.id, status: r.status }; let notes = [];
    out[r.status]++;
    if (PLATFORM.test(host.replace(/:\d+$/, ''))) { out.ta.due++; out.ta[r.status]++ }
    if (r.status === 'excluded') continue;   // 禁止抓的站：不请求、不上报
    if (r.status === 'ok') refused.delete(host); else { if (r.code === 429) refused.set(host, HOST_STOP); else if ([401, 403, 451].includes(r.code)) refused.set(host, (refused.get(host) || 0) + 1);
      const w = out.why[host] ||= {}, k = r.why || r.status; w[k] = (w[k] || 0) + 1 }
    if (s.retry) { out.retry.n++; out.retry[r.status === 'ok' ? 'ok' : 'bad']++; if (['blocked', 'skipped'].includes(r.status)) out.retry.blocked++ }
    if (r.status === 'skipped') continue;
    if (r.status === 'ok') {
      // 市政 / 政府网页上的电话、邮箱是市政的，不是俱乐部的：只看活动事实
      const gov = s.kind === 'council' || govHost(host), f = facts(r.html), ph = gov ? null : landline(r.html);
      notes = notices(r.html);
      if (!f.length) out.empty++;
      Object.assign(rep, { facts: f }, f.length ? { hash: factsHash(f) } : {}, ph ? { phone: ph } : {});
      if (club && !gov && s.kind === 'club_site') { out.clubPages++; const c = contacts(r.html); if (c.email || c.social || ph) info.set(s.id, { id: s.id, ...c, ...(ph ? { phone: ph } : {}), ...(runId ? { run: runId } : {}) }) }
    } else out.failed.push(`${s.venue}（${r.status}）`);
    reps.push({ s, rep, notes });
  }
  // 原来有事实、现在一条抽不到也算「变了」（熔断要看得见；s.had = 库里还记着事实）
  const compared = reps.filter(x => x.s.hash && x.rep.status === 'ok' && (x.rep.hash || x.s.had)), differs = compared.filter(x => x.s.hash !== x.rep.hash);
  out.tripped = !accept && compared.length >= TRIP_MIN && differs.length > compared.length * TRIP_RATE ? differs.length : 0;
  if (out.tripped) for (const x of differs) { delete x.rep.hash; delete x.rep.facts; delete x.rep.phone }   // 旧指纹留着，下次照样能认出来
  else if (dry) out.changed.push(...differs.map(x => x.s.venue));
  let clubBad = 0;
  for (const { s, rep } of dry ? [] : reps) {
    // runId = 这次运行的号（库里有 20270192 才传）：写进待审提醒，后台能按号整批驳回
    try { if ((await call(`select svc_social_watch_report${runId ? '_run' : ''}($1::jsonb) as r`, [JSON.stringify(runId ? { ...rep, run: runId } : rep)])).changed) out.changed.push(s.venue) }
    catch (e) { out[rep.status]--; out.error++; out.failed.push(`${s.venue}（上报失败：${String(e.message).slice(0, 60)}）`); continue }   // 一家出错不拖垮整轮
    // 熔断时（解析可能坏了）资料建议也不交
    if (info.has(s.id) && !out.tripped) try { out.club += (await call('select svc_social_club_report($1::jsonb) as r', [JSON.stringify(info.get(s.id))])).proposed }
    catch (e) { clubBad++; out.failed.push(`${s.venue}（资料上报失败：${String(e.message).slice(0, 60)}）`) }
  }
  if (clubBad && clubBad === info.size) out.steps.push('俱乐部资料上报');   // 一家出错照常；家家都错 = 这一步坏了
  // 官网候选（库里有 20270227 才做）：官网空着、俱乐部自己的网页读得到 → 进后台待审核；熔断时不提
  if (web && !dry && !out.tripped) try { out.web = await call('select svc_social_website_candidates($1) as r', [runId || null]) }
  catch (e) { out.steps.push('官网建议'); out.failed.push(`官网建议上报失败：${String(e.message).slice(0, 60)}`) }
  // 逐场比对（库里有 20270225 才做）：读到的来源下的草稿和已上线的，比星期和开始时间，再看有没有停办 / 仅限会员 / 结束时间或价格不同（verify.mjs compare），上报：草稿给后台「整批通过」当证据（人点）；已上线的对不上就由库里放一条待审提醒（20270302），场次不动（ADR 0036 不变）
  if (reads && !out.tripped) {
    const okSrc = reps.filter(x => x.rep.status === 'ok' && x.rep.facts?.length), lines = new Map(okSrc.map(x => [x.s.id, [...new Set([...x.rep.facts, ...x.notes])]]));
    try {
      const times = okSrc.length ? await call('select svc_social_session_times($1::uuid[]) as r', [okSrc.map(x => x.s.id)]) : [];
      const live = { n: 0, matched: 0, off: [] };   // 已上线的分开计数（20270302 起才给 status，没有就都是草稿）
      const rows = times.map(t => { const c = compare(t.when, lines.get(t.source) || [], t), on = t.status === 'active';
        if (on) { live.n++; if (c.level === 'match') live.matched++ }
        const why = c.why || (on && c.level === 'differs' ? '时间不同' : '');
        if (why) (on ? live.off : out.conflict).push(`#${t.no ?? '?'}（${why}；${why === '价格不同' ? `${on ? '上线' : '草稿'} 会员 ${t.fee_member ?? '没写'} / 外人 ${t.fee_visitor ?? '没写'}；` : ''}页面 \`${publicLine(c.text)}\`）`);
        return { session: t.session, source: t.source, rev: t.rev, rule: RULE, level: c.level, line: String(c.text || '').slice(0, 400), ...(why ? { why } : {}), ...(runId ? { run: runId } : {}) } });
      out.live = live; out.compared = rows.length - live.n; out.matched = rows.filter(r => r.level === 'match').length - live.matched;
      if (!dry) for (let i = 0; i < rows.length; i += 500) await call('select svc_social_session_reads($1::jsonb) as r', [JSON.stringify(rows.slice(i, i + 500))]);
    } catch (e) { out.steps.push('逐场比对'); out.failed.push(`逐场比对上报失败：${String(e.message).slice(0, 60)}`) }
  }
  return out;
}

const sum = w => Object.values(w).reduce((a, n) => a + n, 0);
export function summary(out, h, dry) {
  const alerts = [];
  if (h.overdue > 0) alerts.push(`${h.overdue} 场过期超过 14 天没复核`);
  // 库里有 20270307 就只看要先处理的（球友提交、和上线场次有关的）：导入积压不占掉每周那个「需要复核」
  const q = h.queue;
  if (q ? q.oldest_days > 7 : h.pending_oldest_days > 7) alerts.push(q ? `要先处理的待审 ${q.n} 条（球友提交、或和上线场次有关），最老的放了 ${q.oldest_days} 天` : `待审队列最老的一条放了 ${h.pending_oldest_days} 天`);
  if (h.problems.active_without_times || h.problems.active_on_closed_venue) alerts.push(`上线数据有问题：没有时间规则 ${h.problems.active_without_times} 场、挂在停用球场 ${h.problems.active_on_closed_venue} 场`);
  const s = h.sessions;
  const lines = [
    `## Club Social 来源检查${dry ? '（试跑，没写库）' : ''}`,
    `- 抓取：到期 ${out.due} 个，读到 ${out.ok}（其中读不出事实 ${out.empty}）、打不开 ${out.gone}、不让抓 ${out.blocked}、出错 ${out.error}${out.skipped ? `、对方连续拒绝后没再请求 ${out.skipped}` : ''}、禁抓站点跳过 ${out.excluded || 0}${out.retry?.n ? `（其中失败重试 ${out.retry.n} 个）` : ''}`,
    out.ta?.due ? `- 其中 Tennis Australia / ClubSpark 页面：到期 ${out.ta.due}，读到 ${out.ta.ok}、不让抓 ${out.ta.blocked}、打不开 ${out.ta.gone}、出错 ${out.ta.error}${out.ta.skipped ? `、没再请求 ${out.ta.skipped}` : ''}` : '',
    Object.keys(out.why || {}).length ? `- 没读到的原因：${Object.entries(out.why).sort((a, b) => sum(b[1]) - sum(a[1])).slice(0, 15).map(([h, w]) => `${h}：${Object.entries(w).map(([k, n]) => `${k} ${n} 个`).join('、')}`).join('；')}` : '',
    out.compared ? `- 逐场比对：草稿 ${out.compared} 场，和原页吻合 ${out.matched} 场（后台「程序读到一致」可整批上线）` : '',
    out.conflict?.length ? `- 时间对上但页面有矛盾，留在草稿等人核对：${out.conflict.join('、')}` : '',
    out.live?.n ? `- 已上线逐场比对：${out.live.n} 场，和原页吻合 ${out.live.matched} 场${out.live.off.length ? `；对不上 ${out.live.off.length} 场（只放提醒，场次没动，后台「待审核」核对）：${out.live.off.join('、')}` : ''}` : '',
    out.club ? `- 俱乐部资料建议：${out.club} 条（电话 / 邮箱 / 社交链接）` : '',
    out.web ? `- 官网建议：${out.web} 条（库里官网空着、俱乐部自己的网页读得到）` : '',
    `- 页面有变化：${out.changed.length ? [...new Set(out.changed)].join('、') : '无'}`,
    out.tripped ? `- ❌ 熔断：${out.tripped} 个来源同时「变了」，超过两成，整批没有入队（先看是不是网站改版或解析坏了；确认是真的批量改动，手动运行 watch 选 social-accept 放行）` : '',
    out.steps?.length ? `- ❌ 结果没写进库：${out.steps.join('、')}（页面读到了，写库出错；原因见下一行，多半是迁移没跑或采集角色没授权）` : '',
    out.failed.length ? `- 没抓到：${out.failed.slice(0, 20).join('、')}` : '',
    `- 活动：上线 ${s.active}（新鲜 ${h.fresh.fresh}、偏旧 ${h.fresh.aging}、过期不列 ${h.fresh.stale}）· 草稿 ${s.draft} · 暂停 ${s.paused} · 季节停 ${s.seasonal_off}`,
    `- 待办：14 天内要复核 ${h.due} 场 · 待审 ${h.pending} 条${q ? `（要先处理 ${q.n} 条）` : ''} · 上线球场缺电话 ${h.venues_without_phone} 家`,
    alerts.length ? `\n**要人处理**：${alerts.join('；')}。后台「待审核」页。` : '',
  ].filter(Boolean);
  return { text: lines.join('\n'), alerts };
}
// 读到率骤降（4 个以上、过半没读到，被拒也算）或试过的全被拒 = 这次运行失败
// 写库的某一步整个失败（函数出错、采集角色没权限）也算：页面都读到了但结果没进库，不能显示成功
export const broken = out => { if (out.tripped || out.steps?.length) return true; const f = fresh(out); return (f.n >= 4 && f.bad * 2 > f.n) || (f.n > 0 && f.blocked === f.n) };

// 告警演练（ClubSocial_数据与运营方案 §12.3）：抓取走真代码，到期清单是假的（.invalid 保证打不开），dry = 什么都不上报
export const DRILL = [1, 2, 3, 4].map(n => ({ id: `drill-${n}`, url: `https://drill-${n}.invalid/`, kind: 'club_site', venue: `演练来源 ${n}`, hash: null }));
export const drillRun = (opt = {}) => run({ query: async () => ({ rows: [{ r: DRILL }] }) }, { gap: 0, ...opt, dry: true, club: false });

// 改页演练（§12.3「人为改一页走到前台」）：除了多出的这一行，抓取、抽取、上报都是平时那一套；停抓开关打开时同样不抓
export const CHANGE_LINE = 'Club social drill Monday 6pm - 8pm visitors $1';
export async function changeRun(db, { page = createFetcher(), ...opt } = {}) {
  const x = (await db.query(`select x.id, x.url, x.kind, v.name as venue, x.content_hash as hash, x.facts <> '[]'::jsonb as had, x.facts::text like '%' || $1 || '%' as undo,
      (select min(s.no)::int from venue_sessions s where s.venue_id = x.venue_id and s.status = 'active') as no
    from venue_sources x join venues v on v.id = x.venue_id
    where social_watchable(x) and x.fetch_status = 'ok' and x.content_hash is not null and exists (select 1 from venue_sessions s where s.venue_id = x.venue_id and s.status = 'active')
    order by undo desc, x.id limit 1`, [CHANGE_LINE])).rows[0];
  if (!x) return null;
  const query = (sql, p) => sql.includes('svc_social_watch_due') ? Promise.resolve({ rows: [{ r: [x] }] }) : db.query(sql, p);
  const real = async u => { const r = await page(u); return r.status === 'ok' && !x.undo ? { ...r, html: `<p>${CHANGE_LINE}</p>${r.html}` } : r };
  return { ...x, out: await run({ query }, { gap: 0, ...opt, page: real, dry: false, club: false }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = (code, text) => { console.log(text); if (process.env.NBQ_SOCIAL_REPORT) fs.writeFileSync(process.env.NBQ_SOCIAL_REPORT, text + '\n'); process.exit(code) };
  if (process.env.NBQ_SOCIAL_DRILL) {
    const r = await drillRun();
    out(broken(r) ? 1 : 0, `## Club Social 抓取失败告警演练（不是真故障，没连库）\n- 假来源 ${r.due} 个，读到 ${r.ok}、没读到：${r.failed.join('、')}`);
  }
  try {
    const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL });
    await db.connect();
    try {
      if ((await db.query("select to_regprocedure('svc_social_watch_due(integer)') is null as x")).rows[0].x) out(0, '这个库还没执行迁移 20270151，跳过');
      const has = async f => !(await db.query('select to_regprocedure($1) is null as x', [f])).rows[0].x;
      if (await has('svc_social_watch_off()') && (await db.query('select svc_social_watch_off() as r')).rows[0].r) out(0, '## Club Social 来源检查\n- ⏸ 开关 off_social_watch 开着，这次没抓');
      const dry = !!process.env.NBQ_SOCIAL_DRY, runId = await has('svc_social_watch_report_run(jsonb)') ? new Date().toISOString().slice(0, 19) + 'Z' : '';
      if (process.env.NBQ_SOCIAL_CHANGE) {
        const c = await changeRun(db, { runId }), ok = !!c?.out.changed.length;
        await db.end();
        out(ok ? 0 : 1, `## Club Social 改页演练（测试库）\n` + (!c ? '- ❌ 没有合适的来源（要有上线场次、上次读到过）' : `- 来源：${c.venue}（场次编号 ${c.no}）${c.url}\n- ${ok ? `✅ ${c.undo ? '去掉假场次一行，页面改回原样' : '多了一行假场次'}，已进待审核，抓取批次 ${runId}` : `❌ 没进待审核：${c.out.failed.join('、') || '和上次一样'}`}`));
      }
      const r = await run(db, { dry, runId, club: await has('svc_social_club_report(jsonb)'), reads: await has('svc_social_session_reads(jsonb)'), web: await has('svc_social_website_candidates(text)'), accept: !!process.env.NBQ_SOCIAL_ACCEPT });
      const h = (await db.query('select svc_social_health() as r')).rows[0].r;
      if (await has('svc_social_watchdog()')) h.queue = (await db.query('select svc_social_watchdog() as r')).rows[0].r.queue;
      const s = summary(r, h, dry);
      if (!dry && !(await db.query("select to_regprocedure('svc_collector_run(jsonb)') is null as x")).rows[0].x)   // 记账 = 心跳；迁移 20270172 没跑的库跳过
        await db.query('select svc_collector_run($1::jsonb)', [JSON.stringify({ collector: 'social_watch', status: beat(r), counts: { due: r.due, ok: r.ok, gone: r.gone, blocked: r.blocked, skipped: r.skipped, error: r.error, excluded: r.excluded, changed: r.changed.length, tripped: r.tripped } })]);
      // 俱乐部资料检查自己的心跳：读到过俱乐部网页才记（没有到期的不算跑过），每日检查看它超没超期
      if (!dry && r.clubPages && await has('svc_collector_run(jsonb)'))
        await db.query('select svc_collector_run($1::jsonb)', [JSON.stringify({ collector: 'social_club', status: clubBeat(r), counts: { pages: r.clubPages, proposed: r.club } })]);
      if (s.alerts.length && !dry && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'alert=1\n');
      await db.end();
      out(broken(r) ? 1 : 0, s.text + (broken({ ...r, steps: [] }) && !r.tripped ? '\n\n❌ 过半来源没读到或全部被拒，先看网络、网址和脚本' : ''));
    } finally { await db.end().catch(() => {}) }
  } catch (e) { out(1, `❌ Club Social 来源检查出错：${e.message}`) }
}
