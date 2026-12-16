// 每日球局海报 · 发送程序这一段（ADR 0018 拆分 PR 2）。每分钟随 runNotify 调一次，只做两件事：
//   ① 当地 9:00（DIGEST_SNAP_TIME，正式库 22:30）起一小时内：「明天」还没有快照 → digest_snapshot(city, 明天) 冻结一份（幂等：已有不重算；连不上下一分钟再试，到 10:00 为止）
//   ② 拍快照后 45 分钟起：快照没拍成 / 还没出图（status = snapshot | failed）→ 邮件提醒所有 owner，每城市每天只提醒一次（ops_heartbeats 记一行去重）
// ③（PR 5，ADR 0018「11-22 简化」）有 store（R2 绑定）时：快照没写进 R2 → 写 `snapshots/<city>/<日期>.json`；读 `results/<city>/<日期>.json`（出图 CI 写的清单）→ 更新 digests 状态。出图 CI 不连库。
// 开关：环境变量 DIGEST_ENABLED=1 才跑（默认关；先只在测试库的发送程序上开一周，再开正式）；城市：DIGEST_CITIES（逗号分隔，默认 melb）。
// 拍快照的时刻：DIGEST_SNAP_TIME（"H:MM"，默认 9:00）。正式库 12-15 起设 22:30（每晚 10:30 出明天的图），测试库仍 9:00。提醒窗口 = 拍快照后 45 分钟起、3 小时内，不跨午夜。
export function digestWindow(env = {}) {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(env.DIGEST_SNAP_TIME || '').trim()), ok = m && +m[1] <= 23, h = ok ? +m[1] : 9, mi = ok ? +m[2] : 0, from = h * 60 + mi;
  return { h, label: `${h}:${String(mi).padStart(2, '0')}`, SNAP_FROM: from, SNAP_TO: from + 60, REMIND_FROM: from + 45, REMIND_TO: Math.min(from + 180, 24 * 60) };
}

// 某个时区此刻的当地日期（YYYY-MM-DD）、明天、当地分钟数
export function localNow(now, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  const today = `${p.year}-${p.month}-${p.day}`, tom = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1)).toISOString().slice(0, 10);
  return { today, tomorrow: tom, minutes: +p.hour * 60 + +p.minute };
}

// R2 交接：键 = <前缀><snapshots|results>/<城市>/<日期>.json；清单只认 rendered / mailed / failed，文件键同数据库的校验（1–18 个）
export const digestKey = (prefix, kind, city, date, dk = 'day') => `${prefix || ''}${kind}/${city}/${dk === 'week' ? 'week-' : ''}${date}.json`;   // dk = day | week（周版文件名带 week- 前缀）
// 日期所在周的周一（YYYY-MM-DD；周一为一周之首）
export const weekMonday = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10) };
export function parseResult(txt) {
  let j; try { j = JSON.parse(txt) } catch { return null }
  if (!j || !['rendered', 'mailed', 'failed'].includes(j.status)) return null;
  if (j.status === 'failed') return { status: 'failed', files: null, error: String(j.error || 'render_failed').slice(0, 200) };
  const f = j.files, ok = Array.isArray(f) && f.length >= 1 && f.length <= 18 && f.every(k => typeof k === 'string' && /^[A-Za-z0-9_][A-Za-z0-9/_.-]{0,199}$/.test(k) && !k.includes('..'));
  return ok ? { status: j.status, files: f, error: null } : null;
}
async function syncStore(db, store, prefix, city, date, row, dk = 'day') {
  if (!row) return;
  if (row.status !== 'mailed' && !(await store.head(digestKey(prefix, 'snapshots', city, date, dk)))) {
    const snap = (await db.query('select snapshot from digests where city = $1 and kind = $3 and for_date = $2', [city, date, dk])).rows[0]?.snapshot;
    if (snap) await store.put(digestKey(prefix, 'snapshots', city, date, dk), JSON.stringify(snap));
  }
  const res = parseResult(await store.get(digestKey(prefix, 'results', city, date, dk)));
  if (!res || res.status === row.status) return;
  const rank = { snapshot: 0, failed: 1, rendered: 2, mailed: 3 };   // 只前进；failed 可被重跑的 rendered / mailed 覆盖，已 mailed 不退回
  if (rank[res.status] < rank[row.status]) return;
  await db.query(`update digests set status = $3, files = coalesce($4::jsonb, files), error = $5, rendered_at = case when $3 = 'rendered' then now() else rendered_at end, mailed_at = case when $3 = 'mailed' then now() else mailed_at end where city = $1 and kind = $6 and for_date = $2`,
    [city, date, res.status, res.files && JSON.stringify(res.files), res.error, dk]);
  row.status = res.status;
}

export async function runDigest(pool, { now = Date.now(), mail = null, env = {}, log = console, store = null } = {}) {
  const out = { snapshots: 0, week_snapshots: 0, reminders: 0, errors: 0 };
  if (env.DIGEST_ENABLED !== '1') return { ...out, skipped_all: 'digest_disabled' };
  const { label: SNAP_LABEL, SNAP_FROM, SNAP_TO, REMIND_FROM, REMIND_TO } = digestWindow(env);
  const cities = String(env.DIGEST_CITIES || 'melb').split(',').map(s => s.trim()).filter(Boolean);
  const db = await pool.connect();
  try {
    await db.query('begin'); await db.query('set local role nbq_service');
    for (const city of cities) {
      await db.query('savepoint nbq_d');
      try {
        const tz = (await db.query('select tz from cities where key = $1', [city])).rows[0]?.tz; if (!tz) { await db.query('release savepoint nbq_d'); continue }
        const { tomorrow, minutes } = localNow(now, tz);
        let row = (await db.query('select status from digests where city = $1 and kind = \'day\' and for_date = $2', [city, tomorrow])).rows[0];
        if (!row && minutes >= SNAP_FROM && minutes < SNAP_TO) { await db.query('select digest_snapshot($1, $2)', [city, tomorrow]); row = { status: 'snapshot' }; out.snapshots++ }
        if (store && row) await syncStore(db, store, env.DIGEST_PREFIX, city, tomorrow, row).catch(e => { out.errors++; log.error?.('digest_store_error', String(e && (e.code || e.name) || 'error')) });
        if ((!row || row.status === 'snapshot' || row.status === 'failed') && minutes >= REMIND_FROM && minutes < REMIND_TO && mail) {
          const first = (await db.query(`insert into ops_heartbeats(name, at) values ($1, $2) on conflict (name) do nothing returning name`, [`digest_remind:${city}:${tomorrow}`, new Date(now).toISOString()])).rows.length;
          if (first) {
            const owners = (await db.query(`select email from admin_users where role = 'owner' and not disabled`)).rows.map(r => r.email);
            const why = !row ? `${SNAP_LABEL} 的快照没有拍成` : row.status === 'failed' ? '出图失败' : '到现在还没出图';
            for (const to of owners) await mail.send({ to, subject: `每日球局海报：${tomorrow} ${why}`, text: `${city} ${tomorrow} 的每日球局海报${why}。可到后台「每日海报」页重出图，或在 GitHub Actions 手动运行 daily-digest。` }).catch(() => { });
            out.reminders++;
          }
        }
        // 周版（Issue #1485）：「明天」所在那周（周日晚 = 下周；其余日子 = 本周）还没有周快照 → 同窗口冻结一份；已有不重算。不发提醒邮件（出图 CI 自己发图 / 报错）
        const wk = weekMonday(tomorrow);
        let wrow = (await db.query('select status from digests where city = $1 and kind = \'week\' and for_date = $2', [city, wk])).rows[0];
        if (!wrow && minutes >= SNAP_FROM && minutes < SNAP_TO) { await db.query('select digest_week_snapshot($1, $2)', [city, wk]); wrow = { status: 'snapshot' }; out.week_snapshots++ }
        if (store && wrow) await syncStore(db, store, env.DIGEST_PREFIX, city, wk, wrow, 'week').catch(e => { out.errors++; log.error?.('digest_store_error', String(e && (e.code || e.name) || 'error')) });
        await db.query('release savepoint nbq_d');
      } catch (e) { await db.query('rollback to savepoint nbq_d'); out.errors++; log.error?.('digest_error', city, String(e && (e.code || e.name) || 'error')); if (/^(40|08|57)/.test(String(e && e.code || ''))) throw e }
    }
    await db.query('commit');
  } catch (e) { await db.query('rollback').catch(() => { }); throw e } finally { db.release() }
  return out;
}

// Cloudflare R2 绑定 → 本模块要的 {head, get, put}（绑定名 DIGESTS，见 notify-worker/wrangler.jsonc；不需要密钥）
export const r2Store = b => ({ head: async k => !!(await b.head(k)), get: async k => { const o = await b.get(k); return o ? o.text() : null }, put: (k, v) => b.put(k, v, { httpMetadata: { contentType: 'application/json' } }) });
