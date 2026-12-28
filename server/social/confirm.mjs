// 俱乐部邮件自助确认（docs/design/ClubSocial_数据自动化方案.md §5）：生成带编号的问题，解析回信。
// 原型：不收发邮件、不连库。解析从严——认不准就是 unclear，进人工队列；任何结果都只是建议，不直接改数据。
import { lineDays, lineStarts, parseWhen } from './verify.mjs';

const D = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const whenEn = w => parseWhen(w).map(x => `${x.days.map(d => D[d]).join('/')}${x.start ? ' from ' + x.start : ' (time?)'}`).join('; ');
export function ask(club, sessions) {
  return [`Subject: Is your social tennis still on? - ${club}`, '',
    'Hello, we list social tennis for players in Melbourne. Please reply with one line per number:',
    '"1 yes" (correct), "1 stopped" (no longer running), or "1 Wed 7pm-9pm $12" (what it is now).', '',
    ...sessions.map((s, i) => `${i + 1}. ${whenEn(s.现有时间) || 'social tennis (day and time?)'}`),
    '', 'If you would rather not be listed, reply "remove". Thank you.'].join('\n');
}

// 只看回信里新写的部分：引用行、引用头、签名之后都不算（引用里带着我们自己的问题）
export function fresh(body) {
  const out = [];
  for (const l of String(body).replace(/\r/g, '').split('\n')) {
    if (/^\s*(>|On .{5,200}wrote:\s*$|-{2,}\s*(Original|Forwarded)|From:\s|--\s*$|Sent from my )/i.test(l)) break;
    out.push(l.trim());
  }
  return out.filter(Boolean);
}
const YES = /^(yes|y|yep|ok|okay|correct|confirmed|unchanged|no change)\b[\s.!,]*((all\s+)?(still\s+)?(correct|good|the same|running|on))?[\s.!]*$/i;
const STOP = /^(stopped|cancell?ed|not running|no longer( running)?|finished|discontinued)\b[\s.!]*$/i;
function read(text) {
  if (YES.test(text)) return { verdict: 'confirm' };
  if (STOP.test(text)) return { verdict: 'stop' };
  // 改动：必须有明确时间；夹着条件或疑问（except / but / ? / from March）的一律不认
  if (/^(yes|y|yep|ok|okay|correct|confirmed|no)\b/i.test(text) || /\?|\b(except|but|unless|if|maybe|might|until|from (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i.test(text)) return { verdict: 'unclear' };
  const days = [...lineDays(text)], starts = [...lineStarts(text)], fee = /\$\s?(\d{1,3}(?:\.\d{2})?)/.exec(text);
  if (starts.length !== 1 || (text.match(/\$/g) || []).length > 1) return { verdict: 'unclear' };
  return { verdict: 'change', days, start: starts[0], fee: fee ? +fee[1] : null };
}
export function parseReply(body, count) {
  const lines = fresh(body);
  if (lines.some(l => /^(please\s+)?(remove|unsubscribe|take (us|it|this) (off|down))\b/i.test(l))) return { remove: true, rows: [] };
  const got = new Map();
  for (const l of lines) {
    const m = /^#?(\d{1,2})\s*[.:)\-–]?\s+(.+)$/.exec(l), i = m ? +m[1] : 0;
    if (i < 1 || i > count) continue;
    const r = read(m[2].trim());
    got.set(i, got.has(i) ? { verdict: 'unclear' } : r);   // 同一号答两次 = 认不准
  }
  // 只有一场时，整句「yes」也算
  if (!got.size && count === 1 && lines.length && YES.test(lines[0])) got.set(1, { verdict: 'confirm' });
  return { remove: false, rows: Array.from({ length: count }, (_, i) => ({ n: i + 1, ...(got.get(i + 1) || { verdict: 'unclear' }) })) };
}
