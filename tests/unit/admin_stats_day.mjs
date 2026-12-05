// 后台统计的 date 列（series.day、retention.signup_day / signup_week）不跟运行环境时区走（#997 §2）。
// node-pg 把 date 解析成「进程本地时区的零点」，直接 JSON 序列化在正时区（墨尔本）会变成前一天。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const { runStat } = await import(pathToFileURL(path.join(DIR, 'server/admin/api.mjs')));
for (const tz of ['UTC', 'Australia/Melbourne', 'Australia/Perth', 'America/Los_Angeles']) {
  process.env.TZ = tz;
  // 与 node-pg 的 date（类型号 1082）解析结果相同：本地零点；timestamptz（1184）是确定的时刻
  const db = { query: async () => ({ fields: [{ name: 'day', dataTypeID: 1082 }, { name: 'at', dataTypeID: 1184 }],
    rows: [{ day: new Date(2026, 11, 4), at: new Date('2026-12-03T13:30:00Z') }, { day: null, at: null }] }) };
  const out = JSON.parse(JSON.stringify(await runStat(db, 'series', '2026-12-01', '2026-12-05', null)));
  T(`${tz}：date 列还是那一天`, out[0].day === '2026-12-04T00:00:00.000Z', out[0].day);
  T(`${tz}：时间戳列不动、空值照旧`, out[0].at === '2026-12-03T13:30:00.000Z' && out[1].day === null, out);
}
console.log(`admin_stats_day: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
