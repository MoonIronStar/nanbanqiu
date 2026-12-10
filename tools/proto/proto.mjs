// 整页单文件原型：自测 / 样式对照 / 截图拼图，三处共用一份「场景清单」（#992 v1–v67 沉淀，写法见 README.md）
//   清单里 props 点名启用内置性质断言：顶部对齐、只一个实心按钮、对比度、点击区、无数字、重复选择器、裸色值（#1116 第 3 条）
//   node tools/proto/proto.mjs test [场景.mjs] 页.html [--shots=目录] [--only=375#] 每个状态查报错、横向溢出、undefined/NaN、禁用词、自定义断言
//     不给清单：用同系列默认 docs/prototypes/{系列}/场景.mjs（页名 {系列}_v{号}_{版本名}.html；diff 同理）
//   node tools/proto/proto.mjs diff 场景.mjs 旧.html 新.html [--only=…]           两页同步走同一串状态，逐元素比计算样式与位置；0 处不同为过
//   node tools/proto/proto.mjs diff 场景.mjs 原型.html https://预览站/… [--only=…] 原型 vs 正式页：只比清单 compare 点名的元素，known 里的算已知项（#1116 第 8 条）
//   node tools/proto/proto.mjs shoot 出图目录 --proto=原型.html [--w=1280] [--tabs=log,grow,foot] [--empty] [--review] [--detail]   手帐：正式页（本地拼好的 南伴球_Web.html，灌 tests/fixtures/growth_demo_v68.json 的假数据）与原型同状态各截 F_* / P_*.jpg 并拼图；--empty 空数据，--review 年度回顾逐帧（#992 P2e-3 沉淀）
//   node tools/proto/proto.mjs montage 出图.jpg a.jpg b.jpg …                       一排最多 5 张拼一张（读图前 sips -Z 1100 缩）
// 浏览器：~/.cache/nbq-tests 里的 playwright + 系统 Chrome（PROTO_CHANNEL= 留空改用自带 Chromium）。退出码：有问题 1。
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const req = createRequire(path.join(process.env.NBQ_CACHE || path.join(os.homedir(), '.cache/nbq-tests'), 'node_modules/'));
const { chromium } = req('playwright');
const [mode, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const args = rest.filter(a => !a.startsWith('--'));
const W = ms => new Promise(r => setTimeout(r, ms));
const isUrl = f => /^https?:\/\//i.test(f);
const url = f => isUrl(f) ? f : pathToFileURL(path.resolve(f)).href;
const channel = process.env.PROTO_CHANNEL ?? 'chrome';
const launch = () => chromium.launch(channel ? { channel } : {});

// 逐元素（含 ::before/::after/::placeholder）取全部计算样式和取整后的位置
const dump = () => {
  const out = [];
  for (const e of document.querySelectorAll('body, body *')) {
    if (e.closest('script')) continue;
    for (const ps of [null, '::before', '::after', '::placeholder']) {
      if (ps === '::placeholder' && !/^(INPUT|TEXTAREA)$/.test(e.tagName)) continue;
      const c = getComputedStyle(e, ps);
      if ((ps === '::before' || ps === '::after') && c.content === 'none') continue;
      const r = ps ? null : e.getBoundingClientRect(), o = {};
      for (const k of c) o[k] = c.getPropertyValue(k);
      out.push([e.tagName + '.' + e.getAttribute('class') + '#' + e.id + (ps || ''), o, r && [r.x, r.y, r.width, r.height].map(Math.round).join()]);
    }
  }
  return out;
};

// 点名对照（#1116 第 8 条）：两页 DOM 不同（原型 vs 正式页）时只比 compare 点名的元素：第一个有尺寸的那个的位置 + 几项关键样式
const CMP_KEYS = ['color', 'background-color', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'border-radius', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-top-color', 'box-shadow', 'opacity'];
const pickDump = ({ sel, keys }) => sel.map(s => {
  const e = s && [...document.querySelectorAll(s)].find(x => { const r = x.getBoundingClientRect(); return r.width >= 1 && r.height >= 1 });
  if (!e) return null;
  const c = getComputedStyle(e), r = e.getBoundingClientRect();
  return [Object.fromEntries(keys.map(k => [k, c.getPropertyValue(k)])), [r.x, r.y, r.width, r.height].map(Math.round)];
});
// 比一对 pickDump：位置 / 尺寸差 > tol 像素、样式不同、一边找不到，各成一条
function cmpPicked(names, a, b, tol) {
  const out = [];
  names.forEach((n, i) => {
    if (!a[i] || !b[i]) { if (a[i] || b[i]) out.push(`${n} ${a[i] ? '对面找不到' : '原型找不到'}`); return }
    const [s, r] = a[i], [s2, r2] = b[i], d = Object.keys(s).filter(k => s[k] !== s2[k]);
    if (r.some((v, j) => Math.abs(v - r2[j]) > tol)) d.unshift('位置');
    if (d.length) out.push(`${n} ${d.map(k => k === '位置' ? `位置 ${r.join()} → ${r2.join()}` : `${k}: ${s[k]} → ${s2[k]}`).join(' | ')}`);
  });
  return out;
}

// 性质断言（#1116 第 3 条）：清单里 props 点名才查，写法见 README。在页里跑；stat=true 时另查样式表（只查一次）
const props = ({ cfg, stat }) => {
  const out = [], cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#0000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] };
  const lum = c => { const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) };
  const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  // 背后的实际底色：往上叠到不透明为止；途中有背景图 / 渐变就返回 null（算不准，跳过）
  const bgOf = e => { const ls = []; for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.backgroundImage !== 'none') return null; const k = rgba(c.backgroundColor); if (k[3] > 0) { ls.push(k); if (k[3] >= 1) break } } return ls.reduceRight((b, t) => over(t, b), [255, 255, 255, 1]) };
  const name = e => (e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].join('.') : '') + (e.id ? '#' + e.id : '')).slice(0, 40) + ((e.innerText || e.value || e.getAttribute('aria-label') || '').trim() ? `「${(e.innerText || e.value || e.getAttribute('aria-label')).trim().replace(/\s+/g, ' ').slice(0, 12)}」` : '');
  // 看得见：有尺寸、不隐藏；在视口里的再做命中测试，被遮罩 / 弹层盖住的不算
  const vis = e => {
    const r = e.getBoundingClientRect(), c = getComputedStyle(e);
    if (r.width < 1 || r.height < 1 || c.visibility === 'hidden' || e.closest('[aria-hidden="true"],[inert]')) return false;
    for (let a = e; a; a = a.parentElement) if (+getComputedStyle(a).opacity < 0.05) return false;
    const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = r.top + r.height / 2;
    if (y < 0 || y >= innerHeight) { for (let a = e; a; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return false; return true }   // 视口外：滚动可达才算
    const t = document.elementFromPoint(x, y); return !!t && (e.contains(t) || t.contains(e));
  };
  const all = s => [...document.querySelectorAll(s)].filter(vis), pick = (v, d) => v === true ? d : v;
  for (const g of cfg.align || []) {   // [[a, b, …], …] 每组第一个看得见的元素顶部对齐 ±1px
    const es = g.map(s => all(s)[0]); if (es.some(e => !e)) continue;
    const ts = es.map(e => Math.round(e.getBoundingClientRect().top));
    if (Math.max(...ts) - Math.min(...ts) > 1) out.push(`顶部不齐 ${g.map((s, i) => s + '@' + ts[i]).join(' / ')}`);
  }
  if (cfg.oneSolid) {   // 实心 = 底色不透明且和背后底色对比 ≥ 1.5
    const ss = all(pick(cfg.oneSolid, 'button, a, [role=button]')).filter(e => { const k = rgba(getComputedStyle(e).backgroundColor), b = e.parentElement && bgOf(e.parentElement); return k[3] >= 0.9 && b && ratio(k, b) >= 1.5 }).filter((e, i, a) => !a.some(o => o !== e && o.contains(e)));
    if (ss.length > 1) out.push(`实心按钮 ${ss.length} 个：${ss.slice(0, 4).map(name).join(' ')}`);
  }
  if (cfg.tap) for (const e of all(pick(cfg.tap, 'button, a[href], [role=button], [onclick], input:not([type=hidden]), select, textarea'))) {
    const r = e.getBoundingClientRect(), m = typeof cfg.tapMin === 'number' ? cfg.tapMin : 44;
    if (r.width < m || r.height < m) out.push(`点击区 ${Math.round(r.width)}×${Math.round(r.height)} < ${m} ${name(e)}`);
  }
  if (cfg.contrast) for (const e of document.querySelectorAll('body *')) {   // 有直接文字的元素；大字（≥24px 或 ≥18.7px 粗体）按 3
    if (!/\S/.test([...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('')) || !vis(e)) continue;
    const c = getComputedStyle(e), b = bgOf(e); if (!b) continue;
    const px = parseFloat(c.fontSize), big = px >= 24 || (px >= 18.66 && +c.fontWeight >= 700);
    const need = big ? 3 : pick(cfg.contrast, 4.5), k = ratio(over(rgba(c.color), b), b);
    if (k < need - 0.005) out.push(`对比度 ${k.toFixed(2)} < ${need} ${name(e)}`);
  }
  if (cfg.noDigit) for (const e of all(cfg.noDigit)) if (/\d/.test(e.innerText)) out.push(`不该有数字 ${name(e)}`);
  if (!stat) return out;
  const rules = [], walk = (list, ctx) => { for (const r of list) { if (r.selectorText != null) rules.push([ctx, r]); if (r.cssRules && r.selectorText == null) walk(r.cssRules, ctx + (r.conditionText || r.name || '') + '|') } };
  for (const s of document.styleSheets) { try { walk(s.cssRules, '') } catch { } }
  if (cfg.dupClass) {   // 同一条件下同一选择器写了不止一处（覆盖层没合并干净）
    const cnt = {}; for (const [c, r] of rules) { const k = c + r.selectorText; cnt[k] = (cnt[k] || 0) + 1 }
    const d = Object.entries(cnt).filter(x => x[1] > 1);
    if (d.length) out.push(`重复选择器 ${d.length} 个：${d.slice(0, 6).map(([k, n]) => k.split('|').pop() + '×' + n).join('，')}`);
  }
  if (cfg.rawColor) {   // 自定义属性（--x）以外直接写的颜色字面量；var() 里的兜底值不算
    const re = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/i, hit = [];
    const scan = (st, where) => { for (const p of st) if (!p.startsWith('--')) { const v = st.getPropertyValue(p).replace(/var\([^()]*(\([^()]*\)[^()]*)*\)/g, ''); if (re.test(v)) hit.push(`${where} { ${p}: ${v.trim().slice(0, 24)} }`) } };
    for (const [, r] of rules) scan(r.style, r.selectorText.slice(0, 30));
    for (const e of document.querySelectorAll('[style]')) scan(e.style, name(e) + '[style]');
    if (hit.length) out.push(`裸色值 ${hit.length} 处：${hit.slice(0, 4).join('；')}`);
  }
  return out;
};

async function montage(out, files, w = 300) {
  const b = await launch(), p = await b.newPage({ viewport: { width: Math.min(files.length, 5) * (w + 6), height: 400 } });
  const img = f => `<img style="width:${w}px" src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}">`;
  await p.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;gap:6px;background:#888;align-items:flex-start">${files.map(img).join('')}</body>`);
  await W(300); await p.screenshot({ path: out, type: 'jpeg', quality: 65, fullPage: true }); await b.close();
  console.log(`拼图 ${out}（${Math.round(fs.statSync(out).size / 1024)}KB；超过约 200KB 先 sips -Z 1100 再读）`);
}

// 同系列默认清单：页旁 {系列}/场景.mjs，或页本身就在 {系列}/ 目录里时同目录的 场景.mjs（#1116 第 2 条）
function seriesScenario(page) {
  const m = path.basename(page).match(/^(.+)_v\d+_[^/]*\.html$/), dir = path.dirname(path.resolve(page));
  if (!m) { console.error(`页名不是 {系列}_v{号}_{版本名}.html，找不到默认清单，请给出场景.mjs：${page}`); process.exit(2) }
  const c = [path.join(dir, m[1], '场景.mjs'), ...(path.basename(dir) === m[1] ? [path.join(dir, '场景.mjs')] : [])];
  const f = c.find(x => fs.existsSync(x));
  if (!f) { console.error(`没有同系列清单（找过 ${c.join('、')}）：复制 tools/proto/example_scenario.mjs 过去改选择器`); process.exit(2) }
  console.log(`场景清单：${f}`);
  return f;
}

// 手帐正式页 vs 原型同状态截图（正式页 file:// 不走接口：开关置 1、灌演示数据、点「手帐」再点页签；PWA 要先关位置弹层、经「我的」→[data-a=szGo]，所以固定用 Web 版）
async function shoot() {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), out = path.resolve(args[0] || 'shots'), proto = opt.proto;
  if (!proto) { console.error('要 --proto=原型.html'); process.exit(2) }
  fs.mkdirSync(out, { recursive: true });
  const data = ('empty' in opt) ? { logs: [], assess: [], skips: [] } : JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/growth_demo_v68.json'), 'utf8'));
  const w = +(opt.w || 1280), tabs = (opt.tabs || 'log,grow,foot').split(','), files = [], vp = { width: w, height: w > 900 ? 760 : 844 };
  const b = await launch(), snap = async (p, n) => { const f = path.join(out, n + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 72 }); files.push(f) };
  const f = await (await b.newContext({ viewport: vp })).newPage();
  await f.addInitScript(() => localStorage.setItem('nbq_ff_growth', '1'));
  await f.goto(pathToFileURL(path.join(root, '南伴球_Web.html')).href); await W(800);
  await f.evaluate(d => { ME = USERS.han; GROWTH = { ok: true, ...(d.logs.length ? nbqFromGrowth(d) : d) }; render() }, data);
  await f.click('text=手帐'); await W(400);
  const g = await (await b.newContext({ viewport: vp })).newPage();
  await g.goto(pathToFileURL(path.resolve(proto)).href + (('empty' in opt) ? '#empty' : '')); await W(800);
  for (const t of tabs) {
    await f.click(`[data-a=szTab][data-t=${t}]`); await g.click(`#seg [data-tab=${t === 'foot' ? 'trail' : t}]`); await W(450);
    await snap(g, `P_${t}`); await snap(f, `F_${t}`);
  }
  if ('detail' in opt) {   // 详情弹层：第 1 / 第 2 条记录（对应教练课 / 约球）各截一张；正式页是 .sz-sh，原型是 #sheet
    for (let i = 0; i < 2; i++) {
      await f.evaluate(i => document.querySelectorAll('[data-a=szOpen]')[i].click(), i); await g.evaluate(i => document.querySelectorAll('.ent')[i].click(), i); await W(700);
      await snap(g, `P_detail${i + 1}`); await snap(f, `F_detail${i + 1}`);
      await f.keyboard.press('Escape'); await g.keyboard.press('Escape'); await f.evaluate(() => { const e = document.querySelector('.sz-sh,.sz-ov'); e && e.remove() }); await g.evaluate(() => { const e = document.querySelector('#sheet .x,#sheet [data-close]'); e && e.click() }); await W(500);
    }
  }
  if ('review' in opt) {
    await f.click('[data-a=szYv]'); await g.click('[data-rv]'); await W(700);
    const n = await f.$$eval('.sz-yf', e => e.length);
    for (let i = 0; i < n; i++) {
      await f.evaluate(i => document.querySelectorAll('.sz-yf')[i].scrollIntoView(), i); await g.evaluate(i => { const e = document.querySelectorAll('#rv .fm')[i]; e && e.scrollIntoView() }, i);
      await W(1300); await snap(g, `P_rv${i + 1}`); await snap(f, `F_rv${i + 1}`);
    }
  }
  await b.close();
  await montage(path.join(out, '拼图.jpg'), files);
}

async function run() {
  if (mode === 'montage') return montage(args[0], args.slice(1));
  if (mode === 'shoot') return shoot();
  if (['test', 'diff'].includes(mode) && /\.html?$/i.test(args[0] || '')) args.unshift(seriesScenario(args[0]));
  if (!['test', 'diff'].includes(mode) || args.length < (mode === 'diff' ? 3 : 2)) { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\n').slice(0, 6).join('\n')); process.exit(2); }
  const sc = (await import(pathToFileURL(path.resolve(args[0])).href)).default;
  const pages = args.slice(1).map(url);
  // compare: { 名: '选择器' | ['原型选择器', '对面选择器'] }；给了就点名比，没给且对面是 URL 只能整页逐元素比（DOM 不同会满屏不同）
  const cmp = mode === 'diff' && sc.compare ? Object.entries(typeof sc.compare === 'function' ? sc.compare() : sc.compare) : null;
  if (mode === 'diff' && !cmp && args.slice(1).some(isUrl)) console.log('提示：对面是 URL 但清单没写 compare，按整页逐元素比（原型和正式页 DOM 不同时会满屏不同），写法见 README');
  const known = sc.known || [], kn = [];
  const widths = sc.widths || [320, 375, 1280], hashes = sc.hashes || [''];
  const vp = sc.viewport || (w => ({ width: w, height: w > 900 ? 820 : 740 }));
  const b = await launch(), bad = [], shots = [];
  let n = 0, statDone = false;
  const seen = new Set();
  for (const w of widths) for (const h of hashes) {
    const tag = `${w}${h || '#'}`;
    if (opt.only && !tag.startsWith(opt.only)) continue;
    const errs = [];
    const ps = await Promise.all(pages.map(async () => { const c = await b.newContext({ viewport: vp(w), reducedMotion: mode === 'diff' ? 'reduce' : 'no-preference' }); const p = await c.newPage(); p.setDefaultTimeout(sc.timeout ?? 5000); p.on('pageerror', e => errs.push(e.message)); return p }));
    const gens = ps.map((p, i) => { const fail = m => bad.push(`${tag} ${m}`); return sc.states(p, { w, h, W, side: i, remote: isUrl(pages[i]), fail: i ? () => {} : fail }) });
    await Promise.all(ps.map((p, i) => p.goto(pages[i] + h, isUrl(pages[i]) ? { timeout: 30000 } : {})));   // 预览站首屏慢，给 30 秒 await W(sc.settle ?? 1100);
    for (;;) {
      let r;
      try { r = await Promise.all(gens.map(g => g.next())) } catch (e) { bad.push(`${tag} 步骤出错：${e.message.split('\n')[0]}`); break }
      if (r.some(x => x.done)) { if (!r.every(x => x.done)) bad.push(`${tag} 两页状态数不同`); break }
      const label = r[0].value, key = `${tag} ${label}`; n++;
      await W(sc.wait ?? 450);
      if (mode === 'diff' && cmp) {
        const sides = [0, 1].map(i => cmp.map(([, s]) => Array.isArray(s) ? s[i] : s));
        const [d, e] = await Promise.all(ps.map((p, i) => p.evaluate(pickDump, { sel: sides[i], keys: sc.compareKeys || CMP_KEYS })));
        for (const m of cmpPicked(cmp.map(([n]) => n), d, e, sc.tol ?? 2)) {
          const line = `${key} ${m}`; if (seen.has(m)) continue; seen.add(m);   // 同一处差异只报第一次出现的状态
          (known.some(re => re.test(line)) ? kn : bad).push(line);
        }
        continue;
      }
      if (mode === 'diff') {
        const [d, e] = await Promise.all(ps.map(p => p.evaluate(dump)));
        if (d.length !== e.length) { bad.push(`${key} 元素数 ${d.length} → ${e.length}`); continue }
        d.forEach(([k, s, rc], j) => {
          const [k2, s2, rc2] = e[j], diff = Object.keys(s).filter(x => s[x] !== s2[x]);
          if (k === k2 && !diff.length && rc === rc2) return;
          const once = k + diff.join(); if (seen.has(once)) return; seen.add(once);   // 同一元素同一处差异只报一次
          bad.push(`${key} ${k} ${rc !== rc2 ? rc + ' → ' + rc2 : ''} ${diff.slice(0, 4).map(x => `${x}: ${s[x]} → ${s2[x]}`).join(' | ')}`);
        });
        continue;
      }
      const p = ps[0];
      const t = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth > innerWidth + 1, txt: document.body.innerText }));
      if (t.ov) bad.push(`${key} 横向溢出`);
      if (/undefined|NaN|\[object /.test(t.txt)) bad.push(`${key} 出现 undefined/NaN`);
      if (sc.banned && sc.banned.test(t.txt)) bad.push(`${key} 禁用词「${t.txt.match(sc.banned)[0]}」`);
      for (const m of (sc.check ? await sc.check(p, { w, h, label }) : []) || []) bad.push(`${key} ${m}`);
      const pc = typeof sc.props === 'function' ? sc.props({ w, h, label }) : sc.props;
      if (pc) for (const m of await p.evaluate(props, { cfg: pc, stat: !statDone })) if (!seen.has(m)) { seen.add(m); bad.push(`${key} ${m}`) }   // 同一条只报第一次出现
      statDone = true;
      if (opt.shots && (sc.shots || []).includes(key)) {
        const f = path.join(opt.shots, key.replace(/[^\w一-龥]+/g, '_') + '.jpg');
        await p.screenshot({ path: f, type: 'jpeg', quality: 60 }); shots.push(f);
      }
    }
    if (errs.length) bad.push(`${tag} 页面报错：${[...new Set(errs)].join(' | ')}`);
    for (const p of ps) await p.context().close();
  }
  await b.close();
  kn.forEach(x => console.log('·', x));
  bad.forEach(x => console.log('✗', x));
  console.log(mode === 'diff' ? `状态 ${n}，不同 ${bad.length}${cmp ? `（点名 ${cmp.length} 个元素，已知 ${kn.length} 条不算）` : ''}` : `检查点 ${n}，问题 ${bad.length}`);
  if (shots.length) await montage(path.join(opt.shots, '拼图.jpg'), shots);
  process.exit(bad.length ? 1 : 0);
}
run().catch(e => { console.error(e); process.exit(1) });
