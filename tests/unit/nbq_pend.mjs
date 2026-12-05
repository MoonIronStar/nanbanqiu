// 保存反馈胶囊 nbqPend（0493，ADR 0024）：假时钟 + 假 DOM 把时间表逐个边界走一遍。
//   250ms 前不出 · 出现后至少停 600ms · 4s 换文案 · 成功 ✓ 停 900ms（done:null 不加）· 失败直接收 · 并发取最后一个 · 开关 / 静默 / host 摘除
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = fs.readFileSync(path.join(root, 'src/shared/script/0493-保存反馈.js'), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };

function mkEnv(flagOn = true) {
  let clock = 0, seq = 0; const q = [];
  const setTimeout_ = (f, ms) => { const id = ++seq; q.push({ id, at: clock + (ms || 0), f }); return id };
  const clearTimeout_ = id => { const i = q.findIndex(t => t.id === id); if (i >= 0) q.splice(i, 1) };
  const advance = ms => { const end = clock + ms; for (;;) { q.sort((a, b) => a.at - b.at || a.id - b.id); const t = q[0]; if (!t || t.at > end) break; q.shift(); clock = t.at; t.f() } clock = end };
  class El { constructor(tag) { this.tag = tag; this.attrs = {}; this.cls = new Set(); this.kids = []; this.parentNode = null; this.isConnected = true; this._span = { textContent: '' }; const s = this; this.classList = { add: (...a) => a.forEach(x => s.cls.add(x)), remove: (...a) => a.forEach(x => s.cls.delete(x)), contains: x => s.cls.has(x) } }
    set className(v) { this.cls = new Set(String(v).split(/\s+/).filter(Boolean)) } get className() { return [...this.cls].join(' ') }
    setAttribute(k, v) { this.attrs[k] = String(v) } getAttribute(k) { return this.attrs[k] } removeAttribute(k) { delete this.attrs[k] }
    set innerHTML(v) { this._html = v } querySelector(sel) { return sel === 'span' ? this._span : null }
    appendChild(c) { if (c.parentNode) c.parentNode.kids = c.parentNode.kids.filter(k => k !== c); c.parentNode = this; this.kids.push(c); return c } }
  const body = new El('body'), toastBox = new El('div'), toast = new El('div'); toastBox.appendChild(toast); body.appendChild(toastBox);
  const sb = { document: { createElement: t => new El(t), body }, $: s => (s === '#toast' ? toast : null), setTimeout: setTimeout_, clearTimeout: clearTimeout_, Date: { now: () => clock } };
  if (flagOn !== undefined) sb.NBQ_PEND_ON = flagOn;
  const ctx = vm.createContext(sb); vm.runInContext(src + '\n;this.__p=nbqPend;', ctx);
  const pend = ctx.__p, el = () => pend._el();
  const shown = () => !!el() && el().cls.has('show'), text = () => (el() ? el()._span.textContent : null);
  return { pend, advance, el, shown, text, body, toastBox, now: () => clock };
}

{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '添加中…' }); e.advance(249); T('249ms：还不出现', !e.shown() && e.el() === null);
  end(true); e.advance(5000); T('249ms 内就结束：从头到尾不出现（快操作不闪）', e.el() === null || !e.shown()); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '添加中…', done: null }); e.advance(250);
  T('250ms：出现，文案是动词，带 aria-busy', e.shown() && e.text() === '添加中…' && e.el().getAttribute('aria-busy') === 'true' && e.el().getAttribute('role') === 'status');
  T('出现在 toast 同一个容器（默认槽）', e.el().parentNode === e.toastBox);
  e.advance(50); end(true); e.advance(549); T('出现后至少停 600ms：结束得早也不立刻撤', e.shown()); e.advance(1); T('满 600ms 后撤掉（done:null 不加 ✓）', !e.shown() && !e.el().cls.has('ok'), [...e.el().cls]);
  e.advance(300); T('淡出后清空文字（不被读屏重复读）', e.text() === ''); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '保存中…' }); e.advance(3999); T('3999ms：仍是动词', e.text() === '保存中…'); e.advance(1); T('4000ms：升级为「网络有点慢，还在保存…」', e.text() === '网络有点慢，还在保存…'); end(false); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '发布中…' }); e.advance(1000); end(true);
  e.advance(0);
  T('成功收尾：ok 态 + 默认文案', e.shown() && e.el().cls.has('ok') && e.text() === '已保存', { s: e.shown(), c: [...e.el().cls], t: e.text() }); e.advance(899); T('✓ 停 900ms', e.shown()); e.advance(1); T('900ms 后收', !e.shown()); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '加入中…', done: '已加入' }); e.advance(1000); end(true); e.advance(0); T('done 自定义文案', e.text() === '已加入'); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '保存中…' }); e.advance(1000); end(false); e.advance(0); T('失败：不变 ✓，直接收（错误走 toast）', !e.shown() && !e.el().cls.has('ok')); }
{ const e = mkEnv(); const a = e.pend.begin('a', { verb: '加入中…', done: null }), b = (e.advance(100), e.pend.begin('b', { verb: '发布中…', done: null })); e.advance(150);
  T('并发：只显示一个，取最后开始且已到点的', e.text() === '加入中…'); e.advance(100); T('b 到点后接手', e.text() === '发布中…'); b(true); e.advance(0); T('b 先结束：回到 a 的文案、不收', e.shown() && e.text() === '加入中…'); a(true); e.advance(2000); T('全部结束才收', !e.shown()); }
{ const e = mkEnv(); const a = e.pend.begin('a', { verb: '加入中…', done: null }); e.advance(1000); const b = e.pend.begin('b', {}); e.advance(100); b(true); e.advance(1000); T('没到点的写入先结束：不影响眼前这条', e.shown()); a(true); e.advance(100); T('眼前这条结束后正常收', !e.shown()); }
{ const e = mkEnv(); const a = e.pend.begin('a', { verb: '保存中…' }); e.advance(1000); a(true); e.advance(0); T('收尾期间', e.el().cls.has('ok')); const b = e.pend.begin('b', { verb: '发布中…', done: null }); e.advance(300);
  T('收尾期间又来新写入：取消收尾、回到忙碌态', e.shown() && !e.el().cls.has('ok') && e.text() === '发布中…'); e.advance(2000); T('旧的收尾定时器不会把新的收掉', e.shown()); b(true); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '保存中…', done: null }); e.advance(1000); end(true); end(false); e.advance(5000); T('重复调用 end 无副作用', !e.shown()); }
{ const e = mkEnv(false); const end = e.pend.begin('k', {}); e.advance(2000); T('开关关着：不出现、不建元素', e.el() === null); end(true); }
{ const e = mkEnv(); const end = e.pend.begin('k', { silent: true }); e.advance(2000); T('silent：不出现', e.el() === null); end(true); }
{ const e = mkEnv(undefined); const end = e.pend.begin('k', {}); e.advance(300); T('没有登记开关变量（旧页面 / 后台）：按开启处理', e.shown()); end(true); }
{ const e = mkEnv(); const host = e.body.appendChild(Object.assign(new (e.body.constructor)('div'), {})); const end = e.pend.begin('k', { verb: '添加中…', host, done: null }); e.advance(250);
  T('host：挂进弹层里', e.el().parentNode === host); end(true); e.advance(1000); host.isConnected = false;
  const end2 = e.pend.begin('k2', { verb: '保存中…', host, done: null }); e.advance(250); T('host 已摘除（弹层关了）：回到默认槽，不挂到死节点上', e.el().parentNode === e.toastBox && e.shown()); end2(true); }
{ const e = mkEnv(); const s1 = e.pend.begin('a', { done: null }); e.advance(300); const s2 = e.pend.begin('b', { done: null }); s1(true); e.advance(100);
  T('已显示的这条结束、新的还没到点：先按最短停留留着', e.shown() && e.text() === '保存中…'); e.advance(200);
  T('新的到点接手：取消收尾，仍显示忙碌态', e.shown() && !e.el().cls.has('ok')); e.advance(2000); T('旧的收尾定时器不会把新的收掉', e.shown()); s2(true); e.advance(3000); T('最终全部收掉', !e.shown()); }
{ const e = mkEnv(); const a = e.pend.begin('a', { verb: '保存中…' }); e.advance(1000); a(true); e.advance(0); const b = e.pend.begin('b', {}); e.advance(200); b(true); e.advance(699);
  T('✓ 收尾期间一个快操作（没到 250ms 就结束）不改它的节奏：第 899ms 仍在', e.shown() && e.el().cls.has('ok')); e.advance(1); T('✓ 仍按自己的 900ms 准点收（不被快操作顺延）', !e.shown()); }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '发送中…', done: null, now: true }); e.advance(300); end(true);
  T('now（马上有结果页）：成功当刻收掉，不凑 600ms，且不做淡出', !e.shown() && e.el().cls.has('cut'), [...e.el().cls]);
  const b = e.pend.begin('b', { verb: '保存中…', done: null }); e.advance(250); T('下一次出现恢复正常淡入', e.shown() && !e.el().cls.has('cut'), [...e.el().cls]); b(true) }
{ const e = mkEnv(); const end = e.pend.begin('k', { verb: '发送中…', done: null, now: true }); e.advance(300); end(false); e.advance(549); T('now 但失败：仍按最短停留', e.shown()); e.advance(1); T('满 600ms 后收', !e.shown()) }
{ const e = mkEnv(); const a = e.pend.begin('a', { verb: '加入中…', done: null }); e.advance(100); const b = e.pend.begin('b', { verb: '发送中…', done: null, now: true }); e.advance(300); b(true);
  T('now 结束时还有别的写入在进行：交给它，不收', e.shown() && e.text() === '加入中…'); a(true) }
// nbqWrite 里「要不要收键盘」（0495）：只有「显示胶囊的写入」才让输入框失焦——开关关 / 静默 / 没传 opt 都不动焦点
{ const api = fs.readFileSync(path.join(root, 'src/shared/script/0495-接口调用.js'), 'utf8');
  const cut = api.slice(api.indexOf('const NBQ_BUSY'), api.indexOf('\n// 我的 Club'));
  const run = async (flag, opt) => { let blurred = 0; const sb = { NBQ_STALE: false, NBQ_EPOCH: 1, NBQ_NET: {}, NBQ_PEND_ON: flag, document: { activeElement: { tagName: 'TEXTAREA', blur: () => blurred++ } },
      nbqPend: { begin: (k, o) => () => { } }, nbqRefresh: async () => { }, render() { }, toast() { }, apiErrText: x => x };
    const ctx = vm.createContext(sb); vm.runInContext(cut + '\n;this.__w=nbqWrite;', ctx); await ctx.__w('k', async () => ({ ok: true }), opt); return blurred };
  T('收键盘：显示胶囊的写入 → 失焦一次', await run(true, { verb: '发送中…' }) === 1);
  T('收键盘：开关关着 → 不动焦点', await run(false, { verb: '发送中…' }) === 0);
  T('收键盘：静默写入 → 不动焦点', await run(true, { silent: true }) === 0);
  T('收键盘：没传 opt 的写入 → 不动焦点', await run(true, undefined) === 0); }
// 样式（12-04 所有者选 C 磨砂玻璃）：模糊画不出来（旧设备 / 渲染器）时也要读得清——按「正后方是纯黑」的最坏情况算对比度
{ const css = fs.readFileSync(path.join(root, 'src/shared/style/0345-保存反馈.css'), 'utf8');
  const vars = fs.readFileSync(path.join(root, 'src/pwa/style/0010-开头.css'), 'utf8'), v = n => vars.match(new RegExp(n + ':(#[0-9A-Fa-f]{6})'))[1];
  const base = (css.match(/\.nbq-st\{[^}]*\}/) || [''])[0], bg = base.match(/background:rgba\((\d+),(\d+),(\d+),(\.\d+)\)/);
  const lum = c => { const [r, g, b] = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const worst = bg ? [1, 2, 3].map(i => Number(bg[i]) * Number(bg[4])) : null;
  T('磨砂：底色半透明 + 两种前缀的 backdrop-filter（iOS 15–17 只认 -webkit-）', !!bg && /-webkit-backdrop-filter:/.test(base) && /[;{]backdrop-filter:/.test(base), base);
  T('磨砂：正后方纯黑时，文字（--ink）对比度仍 ≥ 7', !!worst && cr(rgb(v('--ink')), worst) >= 7, worst && cr(rgb(v('--ink')), worst));
  T('磨砂：正后方纯黑时，✓ 态绿字（--g）对比度仍 ≥ 4.5', !!worst && cr(rgb(v('--g')), worst) >= 4.5, worst && cr(rgb(v('--g')), worst));
  T('磨砂：不支持模糊的浏览器退回实底', /@supports not \(\(backdrop-filter:[^{]*-webkit-backdrop-filter:[^{]*\{\.nbq-st\{background:var\(--card\)\}\}/.test(css));
  T('磨砂：系统要求降低透明度时退回实底、不模糊', /@media \(prefers-reduced-transparency:reduce\)\{\.nbq-st\{background:var\(--card\);-webkit-backdrop-filter:none;backdrop-filter:none\}\}/.test(css)); }
console.log(`nbq_pend: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
