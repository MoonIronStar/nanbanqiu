// 整页单文件原型：自测 / 样式对照 / 截图拼图，三处共用一份「场景清单」（#992 v1–v67 沉淀，写法见 README.md）
//   node tools/proto/proto.mjs test [场景.mjs] 页.html [--shots=目录] [--only=375#] 每个状态查报错、横向溢出、undefined/NaN、禁用词、自定义断言
//     不给清单：用同系列默认 docs/prototypes/{系列}/场景.mjs（页名 {系列}_v{号}_{版本名}.html；diff 同理）
//   node tools/proto/proto.mjs diff 场景.mjs 旧.html 新.html [--only=…]           两页同步走同一串状态，逐元素比计算样式与位置；0 处不同为过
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
const url = f => pathToFileURL(path.resolve(f)).href;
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

async function run() {
  if (mode === 'montage') return montage(args[0], args.slice(1));
  if (['test', 'diff'].includes(mode) && /\.html?$/i.test(args[0] || '')) args.unshift(seriesScenario(args[0]));
  if (!['test', 'diff'].includes(mode) || args.length < (mode === 'diff' ? 3 : 2)) { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\n').slice(0, 5).join('\n')); process.exit(2); }
  const sc = (await import(pathToFileURL(path.resolve(args[0])).href)).default;
  const pages = args.slice(1).map(url);
  const widths = sc.widths || [320, 375, 1280], hashes = sc.hashes || [''];
  const vp = sc.viewport || (w => ({ width: w, height: w > 900 ? 820 : 740 }));
  const b = await launch(), bad = [], shots = [];
  let n = 0;
  const seen = new Set();
  for (const w of widths) for (const h of hashes) {
    const tag = `${w}${h || '#'}`;
    if (opt.only && !tag.startsWith(opt.only)) continue;
    const errs = [];
    const ps = await Promise.all(pages.map(async () => { const c = await b.newContext({ viewport: vp(w), reducedMotion: mode === 'diff' ? 'reduce' : 'no-preference' }); const p = await c.newPage(); p.setDefaultTimeout(sc.timeout ?? 5000); p.on('pageerror', e => errs.push(e.message)); return p }));
    const gens = ps.map((p, i) => { const fail = m => bad.push(`${tag} ${m}`); return sc.states(p, { w, h, W, fail: i ? () => {} : fail }) });
    await Promise.all(ps.map((p, i) => p.goto(pages[i] + h))); await W(sc.settle ?? 1100);
    for (;;) {
      let r;
      try { r = await Promise.all(gens.map(g => g.next())) } catch (e) { bad.push(`${tag} 步骤出错：${e.message.split('\n')[0]}`); break }
      if (r.some(x => x.done)) { if (!r.every(x => x.done)) bad.push(`${tag} 两页状态数不同`); break }
      const label = r[0].value, key = `${tag} ${label}`; n++;
      await W(sc.wait ?? 450);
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
      if (opt.shots && (sc.shots || []).includes(key)) {
        const f = path.join(opt.shots, key.replace(/[^\w一-龥]+/g, '_') + '.jpg');
        await p.screenshot({ path: f, type: 'jpeg', quality: 60 }); shots.push(f);
      }
    }
    if (errs.length) bad.push(`${tag} 页面报错：${[...new Set(errs)].join(' | ')}`);
    for (const p of ps) await p.context().close();
  }
  await b.close();
  bad.forEach(x => console.log('✗', x));
  console.log(mode === 'diff' ? `状态 ${n}，不同 ${bad.length}` : `检查点 ${n}，问题 ${bad.length}`);
  if (shots.length) await montage(path.join(opt.shots, '拼图.jpg'), shots);
  process.exit(bad.length ? 1 : 0);
}
run().catch(e => { console.error(e); process.exit(1) });
