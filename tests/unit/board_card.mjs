// 本周球局单分享卡片（#2125）：服务端 boardTitle / boardDesc 和前台 bdTitle 同一套；/b/<码> 经过函数
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
import { boardTitle, boardDesc, fromApiBoard, cardFor, BRAND } from '../../server/og/card.mjs';
import { sharePage } from '../../server/og/page.mjs';
import { ROUTES } from '../../tools/site.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const G = (id, code, at, v) => ({ id, share_code: code, starts_at: at, short_name: v });
const R = { host: { nickname: 'Han Liu' }, joiner: null, games: [G('a', 'AAAA', '2026-12-30T08:00:00Z', 'South Camberwell TC'), G('b', 'BBBB', '2027-01-01T23:30:00Z', 'Fawkner Park')] };
const b = fromApiBoard(R, 'abcdefabcdef');
T('清单标题：名字只取第一个词 + 起止日期（墨尔本）', boardTitle(b) === 'Han 约球接龙｜12/30–1/2', boardTitle(b));
T('描述：星期 时间 球场，不写缺几位', boardDesc(b) === '周三 19:00 South Camberwell TC；周六 10:30 Fawkner Park', boardDesc(b));
const j = fromApiBoard({ ...R, joiner: { nickname: 'Jason Wu', share_code: 'AAAA' } }, 'abcdefabcdef');
T('有人加入：标题写谁加入了哪一场', boardTitle(j) === 'Jason 加入了 周三 19:00｜Han 约球接龙', boardTitle(j));
T('没有场次：不写日期', boardTitle(fromApiBoard({ ...R, games: [] }, 'x')) === 'Han 约球接龙' && boardDesc(fromApiBoard({ ...R, games: [] }, 'x')) === '这周还没有公开球局');
// 前台同一套：把 0650 里的 bdMD / bdTitle 原样拿出来跑
const src = fs.readFileSync(path.join(ROOT, 'src/shared/script/0650-球局单.js'), 'utf8');
const code = src.slice(src.indexOf('const bdMD='), src.indexOf('function bdRow'));
const mel = iso => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(x => [x.type, +x.value])); return new Date(p.year, p.month - 1, p.day, p.hour, p.minute) };
const front = (games, me, id) => { const ctx = { BD: { data: { host: R.host, games } }, ME: me, cwOf: mel, hm: d => { const w = mel(d); return String(w.getHours()).padStart(2, '0') + ':' + String(w.getMinutes()).padStart(2, '0') }, WD: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], out: null };
  vm.runInNewContext(code + `;out=bdTitle(${JSON.stringify(id || '')})`, ctx); return ctx.out };
T('前台和服务端标题一致：清单', front(R.games, null) === boardTitle(b), front(R.games, null));
T('前台和服务端标题一致：加入了', front(R.games, { name: 'Jason Wu' }, 'a') === boardTitle(j), front(R.games, { name: 'Jason Wu' }, 'a'));
T('没读到数据：品牌通用卡片', cardFor('b', 'abcdefabcdef', {}, 'https://x', '/b/abcdefabcdef').title === BRAND.title);
const r = await sharePage('b', 'abcdefabcdef', new Request('https://www.nanbanqiu.app/b/abcdefabcdef'), {}, {}, async () => b), html = await r.text();
T('整页：带清单自己的标题和描述，不缓存、不收录', r.status === 200 && html.includes('og:title" content="Han 约球接龙｜12/30–1/2"') && html.includes('South Camberwell TC') && /no-store/.test(r.headers.get('cache-control')) && /noindex/.test(r.headers.get('x-robots-tag')));
T('/b/* 经过函数', ROUTES.include.includes('/b/*') && fs.existsSync(path.join(ROOT, 'functions/b/[code].js')));
console.log(`board_card: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
