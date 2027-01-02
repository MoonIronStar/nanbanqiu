// Club Social 每日检查（metrics.yml social-check）：上线数据的不变量 + 抓取心跳 + 去后一问「没开」自动暂停（20270185，开关默认关）。独立于抓取作业：抓取没跑或空跑也能发现。
//   俱乐部资料盘点（20270223）：库里有 svc_club_audit 就在报告末尾加一节，只盘点不报错。
//   上线后探测（20270186）：设了 NBQ_SOCIAL_PROBE_BASE 就用公开接口读今天的场次，和库里该有的数对照；库里该有、接口却读不到 → 有问题。
//   环境变量：NBQ_DB_URL · NBQ_SOCIAL_REPORT · NBQ_SOCIAL_PROBE_BASE（如 https://nanbanqiu.app）。退出码：0 正常（含库里还没有迁移 20270172）· 1 有问题或出错
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MAX_AGE_DAYS = 8;   // 每周跑一次，留一天余量
export const CLUB_MAX_AGE = 10;   // 俱乐部网页约每周读一次，失败次日重试（§12.3：连续失败 ≤ 10 天要有人看到）
export const NAMES = { no_source: '上线但没有来源', no_start: '上线但没写几点开始', stale: '上线但超过 120 天没核对', outside_city: '上线但坐标不在墨尔本范围', duplicate: '同一球场同一时段同一人群有两场（多半重复录入）' };
// 探测结果 → 一行报告 + 是不是问题。p = {want, status, got, err}；接口回 403 social_off = 后台熄灭了，不算问题
export function probe(p) {
  if (!p) return null;
  const want = p.want ?? 0;
  if (p.status === 403 && p.code === 'social_off') return { bad: false, line: `公开接口：后台熄灭着（off_social），库里今天该有 ${want} 场` };
  if (p.err || p.status !== 200) return { bad: want > 0, line: `公开接口读今天的场次失败（${p.err || 'HTTP ' + p.status}），库里今天该有 ${want} 场` };
  return { bad: want > 0 && !p.got, line: `公开接口今天 ${p.got} 场，库里该有 ${want} 场` };
}
export function judge(x) {
  const bad = Object.entries(x.problems || {}).map(([k, nos]) => `${NAMES[k] || k}：编号 ${nos.slice(0, 20).join('、')}${nos.length > 20 ? ` 等 ${nos.length} 场` : ''}`);
  if (x.autopaused?.length) bad.push(`两位球友都说「没开」，已自动暂停（去后台核对后改回上线）：编号 ${x.autopaused.join('、')}`);
  if (x.watch_age_days == null || x.watch_age_days > MAX_AGE_DAYS) bad.push(`来源抓取已经 ${x.watch_age_days ?? '很多'} 天没有成功跑过（应每周一次）`);
  const c = x.club;   // 20270307：俱乐部资料检查自己的心跳；关着、或没有俱乐部网页可查时不报
  if (c && !c.off && c.sources > 0 && (c.age_days == null || c.age_days > CLUB_MAX_AGE)) bad.push(`俱乐部资料检查已经 ${c.age_days ?? '很多'} 天没有成功跑过（${c.sources} 个俱乐部网页在查）`);
  const pr = probe(x.probe);
  if (pr?.bad) bad.push(pr.line);
  return { bad, text: [`## Club Social 每日检查`, `- 上线 ${x.live} 场`, ...(pr && !pr.bad ? [`- ${pr.line}`] : []), ...(bad.length ? bad.map(b => `- ❌ ${b}`) : ['- 正常'])].join('\n') };
}

// 俱乐部资料盘点（20270223，执行计划 A1）→ 报告一节。只是盘点，不算问题、不影响退出码
export const AUDIT_FIELDS = { geo: '坐标', address: '地址', courts: '场地数', surfaces: '场地类型', visitor: '外来球友', booking: '订场方式', website: '官网', contact: '联系方式' };
export function audit(a) {
  if (!a) return '';
  const keys = Object.keys(AUDIT_FIELDS), n = k => (a.summary?.[k] || {});
  const rows = keys.map(k => `| ${AUDIT_FIELDS[k]} | ${n(k).ok ?? 0} | ${n(k).check ?? 0} | ${n(k).missing ?? 0} |`);
  const gaps = (a.items || []).map(it => {
    const by = st => keys.filter(k => it.fields?.[k] === st).map(k => AUDIT_FIELDS[k]);
    const parts = [by('missing').length && `缺 ${by('missing').join('、')}`, by('check').length && `待核 ${by('check').join('、')}`].filter(Boolean);
    return parts.length ? `- ${it.name}（${it.sessions} 场）：${parts.join('；')}` : null;
  }).filter(Boolean);
  return ['', `## 俱乐部资料盘点`, `- 有活动的俱乐部 ${a.clubs} 家，资料齐全 ${a.clubs - gaps.length} 家`, '', '| 项 | 有 | 待核 | 缺 |', '| --- | --- | --- | --- |', ...rows,
    ...(gaps.length ? ['', `缺口清单（坐标「待核」= 区中心估值，或和别家球场同一个点；官网、联系方式「待核」= 没核对过或超过 180 天）：`, ...gaps] : [])].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = (code, text) => { console.log(text); if (process.env.NBQ_SOCIAL_REPORT) fs.writeFileSync(process.env.NBQ_SOCIAL_REPORT, text + '\n'); process.exit(code) };
  try {
    const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL });
    await db.connect();
    try {
      if ((await db.query("select to_regprocedure('svc_social_invariants()') is null as x")).rows[0].x) out(0, '这个库还没执行迁移 20270172，跳过');
      // 先自动暂停再查不变量：暂停的场次不再算「上线」。库里还没有迁移 20270185 就跳过这一步
      const ap = (await db.query("select to_regprocedure('svc_social_autopause(timestamptz)') is not null as x")).rows[0].x ? (await db.query('select svc_social_autopause() as r')).rows[0].r : null;
      const base = (process.env.NBQ_SOCIAL_PROBE_BASE || '').replace(/\/$/, '');
      let pb = null;
      if (base && (await db.query("select to_regprocedure('svc_social_today(text)') is not null as x")).rows[0].x) {
        const t = (await db.query("select svc_social_today('melb') as r")).rows[0].r;
        try {
          const r = await fetch(`${base}/api/social?city=melb&date=${t.date}&days=1`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
          const b = await r.json().catch(() => ({}));
          pb = { want: t.n, status: r.status, code: b.error, got: Array.isArray(b.items) ? b.items.length : 0 };
        } catch (e) { pb = { want: t.n, err: e.name === 'TimeoutError' ? '超时' : e.message } }
      }
      const dog = (await db.query("select to_regprocedure('svc_social_watchdog()') is not null as x")).rows[0].x ? (await db.query('select svc_social_watchdog() as r')).rows[0].r : null;
      const j = judge({ club: dog?.club, ...(await db.query('select svc_social_invariants() as r')).rows[0].r, probe: pb, autopaused: ap?.paused || [] });
      const au = (await db.query("select to_regprocedure('svc_club_audit()') is not null as x")).rows[0].x ? audit((await db.query('select svc_club_audit() as r')).rows[0].r) : '';
      await db.end();
      out(j.bad.length ? 1 : 0, j.text + au);
    } finally { await db.end().catch(() => {}) }
  } catch (e) { out(1, `❌ Club Social 每日检查出错：${e.message}`) }
}
