// 从俱乐部网页抽「和 social 有关的事实」（ADR 0036）：星期、时间、价格、取消字样的短行，加页面上的座机。
// 纯函数，不联网、不读时钟。只用来发现「变了没有、大概变了什么」，判断和改数据都交给后台的人。
import { createHash } from 'node:crypto';
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', middot: '·' };
const decode = s => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
export const textLines = html => decode(String(html)
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  .replace(/<\/?(p|div|li|ul|ol|tr|table|h[1-6]|br|section|article|header|footer|nav|dt|dd|blockquote)\b[^>]*>/gi, '\n')
  .replace(/<[^>]*>/g, ' '))
  .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

const TOPIC = /\b(social|cardio|round[\s-]?robin|come\s*(&|and)\s*(try|play)|drop[\s-]?in|open day|club (night|day)|ladies|mens?['’]? (night|morning))\b/i;
const DAY = /\b(mon|tues?|wed(nes)?|thur?s?|fri|satur|sat|sun)(day)?s?\b/i;
const TIME = /\b\d{1,2}([:.]\d{2})?\s?(am|pm)\b|\b([01]?\d|2[0-3]):[0-5]\d\b|\bnoon\b/i;
const PRICE = /\$\s?\d{1,3}(\.\d{2})?/;
const STOP = /\b(cancell?ed|no social|not running|suspended|on hold|in recess|resumes?|closed|finished for)\b/i;
const NOISE = /©|copyright|all rights reserved|cookie|privacy policy|last (updated|modified)/i;
const MOBILE = /(?:\+?61[\s.()-]*(?:0[\s.()-]*)?|(?<!\d)0[\s.()-]*)4(?:[\s.()-]*\d){8}(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

const nearTopic = ls => { const near = new Set(); ls.forEach((l, i) => { if (TOPIC.test(l)) for (let j = Math.max(0, i - 2); j <= Math.min(ls.length - 1, i + 3); j++) near.add(j) }); return near };
const scrub = (l, n) => [...l.replace(MOBILE, '…').replace(EMAIL, '…')].slice(0, n).join('');

// 逐场比对用的「反面提示」：停办、仅限会员。不进 facts（facts 算指纹，改口径会让所有来源同时「变了」触发熔断）
export const HALT = /\b(cancell?ed|no (social|sessions?|play)|no tennis (on|during|from|until|over|this)|not (running|held)|will not (be|run)|suspended|on hold|in recess|on a break|resum(es?|ing)|recommenc\w*|re-?open(s|ing)?|clos(ed|ure)(?! (toe|shoe))|shut ?down|finish(ed|es) for|(except|excluding|outside)( \w+)? school holidays|term[- ]time|terms? only|during( the)?( school)? terms?)\b/i;
export const SEASON = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?|holidays?|christmas|xmas|new year|term|summer|winter|until further notice)\b/i;
export const MEMBERS = /(?<!non[- ]?)\bmembers?[\s-]+only\b|\bonly (for |open to |available to )?(\w+ )?members\b|\b(exclusive(ly)?|restricted) (for|to) (\w+ )?members\b|\bmust be (a )?(\w+ )?members?\b/i;
// 贴到公开地方（运行日志、Issue）的原文短行：只留时间、价格和下面这些词，其余一律变「…」——人名、号码、网址、符号都带不出去。
//   April / May / June / Jan / Summer 也是人名，不收。完整原文只在库里（venue_session_reads.line）
const PLAIN = new Set(`mon monday mondays tue tues tuesday tuesdays wed wednesday wednesdays thu thur thurs thursday thursdays fri friday fridays sat saturday saturdays sun sunday sundays
 january february march july august september october november december week weeks weekly day days night nights morning mornings afternoon evening evenings noon from to until till on in at and or the of for per is are not no only all except during
 social tennis competition comp cardio round robin drop casual matchplay play session sessions court courts term terms school holiday holidays christmas public winter
 member members non nonmember visitor visitors guest guests adult adults junior juniors senior seniors ladies mens mixed concession student students free fee cost price person
 cancelled canceled closed closure suspended resume resumes resuming reopen reopens running hold break recess finish finished must be`.split(/\s+/));
export function publicLine(l, n = 120) {
  const T = '\\d{1,2}(?:[:.]\\d{2})?', time = `(?<![\\d.:])(?:${T}\\s?(?:am|pm)?\\s?[-–—]\\s?)?(?:${T}\\s?(?:am|pm)\\b|\\d{1,2}[:.]\\d{2})(?![\\d])`;
  const keep = [...String(l).matchAll(new RegExp(`\\$\\s?\\d{1,3}(?:\\.\\d{1,2})?(?!\\d)|${time}|[\\p{L}\\p{N}]+`, 'giu'))].map(m => /^\$|[:.]|\d\s?[ap]m$/i.test(m[0]) || PLAIN.has(m[0].toLowerCase()) ? m[0] : '…');
  return keep.filter((x, i) => x !== '…' || keep[i - 1] !== '…').join(' ').slice(0, n);
}
// 话题附近的两种都要；离得远的（常见于页头公告）只要带日期 / 假期的停办
export function notices(html) {
  const ls = textLines(html), near = nearTopic(ls);
  return [...new Set(ls.filter((l, i) => !NOISE.test(l) && (HALT.test(l) ? near.has(i) || SEASON.test(l) : near.has(i) && MEMBERS.test(l))).map(l => scrub(l, 200)))].slice(0, 40);
}

// 话题词前后 2 行内、带星期 / 时间 / 价格 / 停办字样的行（手机号、邮箱抹掉再存）
export function facts(html) {
  const ls = textLines(html), near = nearTopic(ls), out = [], seen = new Set();
  for (const i of [...near].sort((a, b) => a - b)) {
    const l = ls[i];
    if (NOISE.test(l) || !(DAY.test(l) || TIME.test(l) || PRICE.test(l) || STOP.test(l))) continue;
    const t = scrub(l, 120), k = t.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(t) }
    if (out.length === 40) break;
  }
  return out;
}
export const factsHash = f => f.length ? createHash('sha256').update(f.map(x => x.toLowerCase()).join('\n')).digest('hex') : null;

// 页面上的座机 / 1300 / 1800：只有恰好一个不同的号才认（几个号说不清哪个是俱乐部的）；手机号从不认
const LAND = /(?<![\d+])(\(0[2378]\)[\s-]?\d{4}[\s-]?\d{4}|\+61[\s-]?[2378][\s-]?\d{4}[\s-]?\d{4}|0[2378][\s-]?\d{4}[\s-]?\d{4}|1[38]00[\s-]?\d{3}[\s-]?\d{3})(?!\d)/g;
export function landline(html) {
  const all = new Map();
  for (const l of textLines(html)) for (const m of l.replace(/\bfax\b[\s:.]*\(?\+?[\d() -]{6,}/gi, ' ').matchAll(LAND)) all.set(m[0].replace(/\D/g, '').replace(/^61/, '0'), m[0].trim());
  return all.size === 1 ? [...all.values()][0] : null;
}

// 俱乐部公共邮箱和社交链接（方案 §12.5 第 6 项）。邮箱只认职务地址或俱乐部名缩写（个人邮箱不收），各类只有恰好一个才认
export const CLUB_MAILBOX = /^((info|admin|secretary|contact|hello|enquiries|enquiry|memberships?|president|treasurer|bookings?|office|club|coaching|tennis|committee)|[a-z0-9]*(tc|tennisclub))$/;
const only = m => m.size === 1 ? [...m.values()][0] : null;
export function contacts(html) {
  const body = decode(String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' '));
  const mail = new Map(), fb = new Map(), ig = new Map();
  for (const m of body.match(EMAIL) || []) if (CLUB_MAILBOX.test(m.split('@')[0].toLowerCase())) mail.set(m.toLowerCase(), m.toLowerCase());
  for (const [, u] of body.matchAll(/href\s*=\s*["'](https?:\/\/(?:www\.|m\.)?(?:facebook|instagram)\.com\/[^"'\s<>]+)/gi)) {
    let x; try { x = new URL(u) } catch { continue }
    const path = x.pathname.replace(/\/+$/, ''), id = x.pathname === '/profile.php' ? x.searchParams.get('id') : null;
    if (!path || /^\/(sharer|share|plugins|dialog|tr|p|reel|events|hashtag|login|policy|policies)(\.php)?(\/|$)/i.test(path) || (path === '/profile.php' && !id)) continue;
    const site = x.hostname.endsWith('facebook.com') ? 'facebook' : 'instagram';
    (site === 'facebook' ? fb : ig).set((path + (id || '')).toLowerCase(), `https://www.${site}.com${path}${id ? '?id=' + encodeURIComponent(id) : ''}`);
  }
  return { email: only(mail), social: only(fb) ?? (fb.size ? null : only(ig)) };
}
