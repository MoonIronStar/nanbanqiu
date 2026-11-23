// 每日球局海报 · 发送程序这一段（ADR 0018 拆分 PR 2）。每分钟随 runNotify 调一次，只做两件事：
//   ① 当地 9:00–10:00：「明天」还没有快照 → digest_snapshot(city, 明天) 冻结一份（幂等：已有不重算；连不上下一分钟再试，到 10:00 为止）
//   ② 当地 9:45 起：快照没拍成 / 还没出图（status = snapshot | failed）→ 邮件提醒所有 owner，每城市每天只提醒一次（ops_heartbeats 记一行去重）
//   ③ （PR 5a，11-22 简化）有 R2 绑定 env.DIGESTS 时：快照写进 digests/<城市>/<日期>/snapshot.json（已有不覆盖）；出图 CI 写回 result.json → 这里校验后更新 digests 行（不连库的 CI 靠它交接）
// 开关：环境变量 DIGEST_ENABLED=1 才跑（默认关；先只在测试库的发送程序上开一周，再开正式）；城市：DIGEST_CITIES（逗号分隔，默认 melb）。
const SNAP_FROM = 9 * 60, SNAP_TO = 10 * 60, REMIND_FROM = 9 * 60 + 45, REMIND_TO = 12 * 60;

// 某个时区此刻的当地日期（YYYY-MM-DD）、明天、当地分钟数
export function localNow(now, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`, tom = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1)).toISOString().slice(0, 10);
  return { today, tomorrow: tom, minutes: +p.hour * 60 + +p.minute };
}

// R2 键（出图 CI 用同一套）；结果清单格式 {status:'rendered'|'mailed'|'failed', files:[键…], error?}，校验规则同 schema 里的 digest_set_result
export const snapKey = (city, date) => `digests/${city}/${date}/snapshot.json`;
export const resultKey = (city, date) => `digests/${city}/${date}/result.json`;
const FILE_OK = f => typeof f === 'string' && /^[A-Za-z0-9_][A-Za-z0-9/_.-]{0,199}$/.test(f) && !f.includes('..');
export function parseResult(txt) {
  let r; try { r = JSON.parse(txt) } catch { return null }
  if (!r || !['rendered', 'mailed', 'failed'].includes(r.status)) return null;
  if (r.status === 'failed') return typeof r.error === 'string' && r.error ? { status: 'failed', files: null, error: r.error.slice(0, 200) } : null;
  return Array.isArray(r.files) && r.files.length >= 1 && r.files.length <= 18 && r.files.every(FILE_OK) ? { status: r.status, files: r.files, error: null } : null;
}
const RANK = { snapshot: 0, failed: 0, rendered: 1, mailed: 2 };

export async function runDigest(pool, { now = Date.now(), mail = null, env = {}, log = console } = {}) {
  const out = { snapshots: 0, reminders: 0, errors: 0 };
  if (env.DIGEST_ENABLED !== '1') return { ...out, skipped_all: 'digest_disabled' };
  const cities = String(env.DIGEST_CITIES || 'melb').split(',').map(s => s.trim()).filter(Boolean);
  const db = await pool.connect();
  try {
    await db.query('begin'); await db.query('set local role nbq_service');
    for (const city of cities) {
      await db.query('savepoint nbq_d');
      try {
        const tz = (await db.query('select tz from cities where key = $1', [city])).rows[0]?.tz; if (!tz) { await db.query('release savepoint nbq_d'); continue }
        const { tomorrow, minutes } = localNow(now, tz);
        let row = (await db.query('select status from digests where city = $1 and for_date = $2', [city, tomorrow])).rows[0];
        if (!row && minutes >= SNAP_FROM && minutes < SNAP_TO) { await db.query('select digest_snapshot($1, $2)', [city, tomorrow]); row = { status: 'snapshot' }; out.snapshots++ }
        if (row && row.status !== 'mailed' && env.DIGESTS && minutes < 18 * 60) {       // ③ R2 交接：写快照、读结果；任何一步出错只记日志，下一分钟再来
          try {
            if (!(await env.DIGESTS.head(snapKey(city, tomorrow)))) { const snap = (await db.query('select snapshot from digests where city = $1 and for_date = $2', [city, tomorrow])).rows[0]?.snapshot; if (snap) { await env.DIGESTS.put(snapKey(city, tomorrow), JSON.stringify(snap), { httpMetadata: { contentType: 'application/json' } }); out.r2_put = (out.r2_put || 0) + 1 } }
            {
              const o = await env.DIGESTS.get(resultKey(city, tomorrow)); const res = o ? parseResult(await o.text()) : null;
              if (res && (res.status === 'failed' ? row.status === 'snapshot' : RANK[res.status] > RANK[row.status])) {
                await db.query(`update digests set status = $3, files = coalesce($4::jsonb, files), error = $5, rendered_at = case when $3 in ('rendered','mailed') then coalesce(rendered_at, now()) else rendered_at end, mailed_at = case when $3 = 'mailed' then now() else mailed_at end where city = $1 and for_date = $2 and status <> 'mailed'`, [city, tomorrow, res.status, res.files && JSON.stringify(res.files), res.error]);
                row = { status: res.status }; out.r2_result = (out.r2_result || 0) + 1;
              }
            }
          } catch (e) { if (/^[0-9A-Z]{5}$/.test(String(e && e.code || ''))) throw e; out.errors++; log.error?.('digest_r2_error', city, String(e && (e.code || e.name) || 'error')) }
        }
        if ((!row || row.status === 'snapshot' || row.status === 'failed') && minutes >= REMIND_FROM && minutes < REMIND_TO && mail) {
          const first = (await db.query(`insert into ops_heartbeats(name, at) values ($1, $2) on conflict (name) do nothing returning name`, [`digest_remind:${city}:${tomorrow}`, new Date(now).toISOString()])).rows.length;
          if (first) {
            const owners = (await db.query(`select email from admin_users where role = 'owner' and not disabled`)).rows.map(r => r.email);
            const why = !row ? '9:00 的快照没有拍成' : row.status === 'failed' ? '出图失败' : '到现在还没出图';
            for (const to of owners) await mail.send({ to, subject: `每日球局海报：${tomorrow} ${why}`, text: `${city} ${tomorrow} 的每日球局海报${why}。可到后台「每日海报」页重出图，或在 GitHub Actions 手动运行 daily-digest。` }).catch(() => { });
            out.reminders++;
          }
        }
        await db.query('release savepoint nbq_d');
      } catch (e) { await db.query('rollback to savepoint nbq_d'); out.errors++; log.error?.('digest_error', city, String(e && (e.code || e.name) || 'error')); if (/^(40|08|57)/.test(String(e && e.code || ''))) throw e }
    }
    await db.query('commit');
  } catch (e) { await db.query('rollback').catch(() => { }); throw e } finally { db.release() }
  return out;
}
