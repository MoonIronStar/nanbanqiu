// 在制品与陈旧提醒（W2，前端开发测试流程复盘落地清单）：handoff_check.sh 用。纯函数 + CLI，测试 tests/unit/wip_stale.mjs。
// ① 在制品把草稿也算上（草稿占着人的注意力，ADR 0012 的上限只数非草稿，看不出积压）；草稿开了超过 7 天列最老三个。
// ② Issue #65「本周」块标题里的「MM-DD 起」超过 7 天没换就提示（排期只认那里，过期 = 开工的人照着旧排期做）。
// 用法：gh api "repos/<仓库>/pulls?state=open&per_page=100" | node tools/lib/wip_stale.mjs --wip
//       gh api "repos/<仓库>/issues/65" --jq .body | node tools/lib/wip_stale.mjs --week
// 没事 / 读不到 → 不出声、退出 0（不打断交接检查）；测试用 NBQ_NOW=<ISO 时间> 固定「现在」。
import { pathToFileURL } from 'node:url';
export const STALE_DAYS = 7;
const DAY = 864e5, TZ = 'Australia/Melbourne';
const days = (now, iso) => Math.floor((now - Date.parse(iso)) / DAY);

// 每人「非草稿数（草稿 n）」；有超过 7 天的草稿时，同一行接着列最老三个（开了几天；7 天以上没动的再写没动几天）
export function wipLine(prs, now = Date.now()) {
  if (!Array.isArray(prs)) return '';
  const own = prs.filter(p => p && p.user && !/dependabot/.test(p.user.login || ''));
  const by = new Map();
  for (const p of own) { const c = by.get(p.user.login) || { ready: 0, draft: 0 }; p.draft ? c.draft++ : c.ready++; by.set(p.user.login, c); }
  const people = [...by.keys()].sort().map(u => { const c = by.get(u); return `${u} ${c.ready}${c.draft ? `（草稿 ${c.draft}）` : ''}`; }).join('、');
  const stale = own.filter(p => p.draft && now - Date.parse(p.created_at) > STALE_DAYS * DAY).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (!stale.length) return people;
  const idle = p => (p.updated_at ? days(now, p.updated_at) : days(now, p.created_at));
  const list = stale.slice(0, 3).map(p => `#${p.number} 开 ${days(now, p.created_at)} 天${idle(p) >= STALE_DAYS ? `·${idle(p)} 天没动` : ''}`).join('、');
  const adr = stale.some(p => idle(p) >= 14) ? '；ADR 0012：草稿两周没动就关' : '';
  return `${people}；⚠ 草稿超 ${STALE_DAYS} 天 ${stale.length} 个，最老：${list}（合掉 / 关掉 / 在 PR 写清在等什么${adr}）`;
}

// 墨尔本今天的年月日（排期按墨尔本日期，和 handoff_check 的上线倒计时一致）
const melDate = now => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)).split('-').map(Number); return Date.UTC(y, m - 1, d); };

// 顶部第一个「## 本周」标题；标题里的「MM-DD 起」超过 7 天 → 一句提示；没写日期 → 提示补上；没有本周块 → 空串
export function weekLine(body, now = Date.now()) {
  if (typeof body !== 'string') return '';
  const h = body.split('\n').find(l => /^## 本周/.test(l));
  if (!h) return '';
  const m = h.match(/(\d{1,2})-(\d{1,2}) *起/);
  if (!m) return '⚠ #65「本周」标题没写「MM-DD 起」，看不出几天没更新：每周一把标题改成「## 本周（MM-DD 起…）」';
  const today = melDate(now), y = new Date(today).getUTCFullYear();
  let start = Date.UTC(y, +m[1] - 1, +m[2]);
  if (start - today > 30 * DAY) start = Date.UTC(y - 1, +m[1] - 1, +m[2]);   // 跨年：12 月的标题在 1 月读
  const n = Math.round((today - start) / DAY);
  if (n <= STALE_DAYS) return '';
  return `⚠ #65「本周」块是 ${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')} 起的，已 ${n} 天没换：每周一更新事项并把标题改成新的「MM-DD 起」`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // 路径带中文（如「文稿/南伴球」）时 import.meta.url 是转义过的，不能手拼 file://
  const arg = process.argv[2];
  if (arg !== '--wip' && arg !== '--week') { console.log('用法：… | node tools/lib/wip_stale.mjs --wip|--week'); process.exit(2); }
  let input = ''; for await (const c of process.stdin) input += c;
  const now = process.env.NBQ_NOW ? Date.parse(process.env.NBQ_NOW) : Date.now();
  let out = '';
  if (arg === '--week') out = weekLine(input, now);
  else { try { out = wipLine(JSON.parse(input), now); } catch { out = ''; } }
  if (out) console.log(out);
}
