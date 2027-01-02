// 从比赛网页抽「日期 / 月份 / 价格」短行（ADR 0041；方案 比赛_数据方案.md §4.2）。纯函数，不联网、不读时钟。
// 只用来发现「哪一行变了」，值改成什么由人定。转文字复用 server/social/extract.mjs；不存原文，基准里只留指纹。
import { createHash } from 'node:crypto';
import { textLines } from '../social/extract.mjs';

const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(?:0?[1-9]|[12]\\d|3[01])', ORD = '(?:\\s?(?:st|nd|rd|th))?';
const DATE = new RegExp(`\\b${DAY}${ORD}\\s*(?:of\\s+)?(?:[-–—&/]\\s*${DAY}${ORD}\\s*)?${MON}\\b|\\b${MON}\\.?\\s+${DAY}${ORD}\\b(?!\\s*[:.]\\d)|\\b${DAY}[/.](?:0?[1-9]|1[0-2])[/.](?:20)?\\d{2}\\b|\\b20\\d{2}-\\d{2}-\\d{2}\\b`, 'i');
const MONTHS = new RegExp(`\\b${MON}\\b\\s*(?:to|until|through|and|[-–—&])\\s*(?:end\\s+(?:of\\s+)?)?${MON}\\b`, 'i');
const PRICE = /\$\s?\d{1,4}(?:\.\d{2})?/;
const STATE = /\b(registrations?|entries|entry|sign[- ]?ups?)\b.{0,40}\b(open|closed?|closes|full|extended)\b|\bsold out\b/i;
const NOISE = /©|copyright|all rights reserved|cookie|privacy policy|last (updated|modified)|posted (on|by)|published/i;
const YEAR = /\b20[2-3]\d\b/;
const MOBILE = /(?:\+?61[\s.()-]*(?:0[\s.()-]*)?|(?<!\d)0[\s.()-]*)4(?:[\s.()-]*\d){8}(?!\d)/g, EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const clean = s => [...s.replace(MOBILE, '…').replace(EMAIL, '…')].slice(0, 160).join('');

// 一行说不清自己是什么时，带上上文一起比：只有日期的短行带上一行的标签（两个日期对调也看得出来）；没写年份的带上最近一个写了年份的短标题
export function rows(html, { kinds = ['date', 'month', 'price', 'state'], max = 200 } = {}) {
  const out = [], seen = new Set(); let head = '', prev = '';
  for (const raw of textLines(html)) {
    if (NOISE.test(raw)) continue;
    const label = prev; prev = DATE.test(raw) ? '' : raw.length <= 60 ? clean(raw) : '';
    const kind = DATE.test(raw) ? 'date' : MONTHS.test(raw) ? 'month' : PRICE.test(raw) ? 'price' : STATE.test(raw) ? 'state' : null;
    if (YEAR.test(raw) && raw.length <= 80) head = clean(raw);
    if (!kind || !kinds.includes(kind)) continue;
    const text = clean(raw), ctx = kind !== 'date' ? '' : [YEAR.test(raw) ? '' : head, raw.length <= 40 && label !== head ? label : ''].filter(Boolean).join(' · '), k = (ctx + '|' + text).toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push({ kind, text, ctx }) }
    if (out.length === max) break;
  }
  return out;
}
export const print = r => createHash('sha256').update((r.ctx + '|' + r.text).toLowerCase().replace(/\s+/g, ' ')).digest('hex').slice(0, 16);
// 和「上次人核对时」比：哪些行没了、哪些是新的。base 只有指纹
export function diff(base, now) {
  const b = new Set(base), fresh = now.filter(r => !b.has(print(r))), have = new Set(now.map(print));
  return { added: fresh, gone: base.filter(x => !have.has(x)).length, changed: fresh.length > 0 || base.some(x => !have.has(x)) };
}
