// 场边帖子字数放宽到 300（12-09）：发布页正文框 300 字上限、随字数长高、有上限；列表长帖截行不撑破卡片；详情给全文；回复框仍是 60 字。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const long = ('今天下午在 Kooyong 打了三盘，第三盘抢七一路追分，最后一拍反手直线。\n') + '字'.repeat(220);
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const { S } = await M.install(pg, { DIR });
  S.posts = [{ id: M.U('5'), user_id: M.U('b'), city: 'melb', body: long, topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW - 120e3).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false },
  // 补缺口用的三条（都比第一条老，列表第一条不变）：两行短帖 / 自己发的带照片长帖（看图、分享图）/ 带话题的长文字帖（照片墙）
  { id: M.U('6'), user_id: M.U('b'), city: 'melb', body: '第一行\n第二行', topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW - 200e3).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false },
  { id: M.U('7'), user_id: M.U('b'), city: 'melb', body: long, topic_id: null, floor: 0, venue_id: null, photo_count: 1, photos: [{ idx: 0, w: 1200, h: 1600, state: 'ok', t: '/api/sideline/photo/u9/a-t?x=1', url: '/api/sideline/photo/u9/a-f?x=1', b: '' }], tone: '', replies_open: true, publish_at: new Date(M.NOW - 300e3).toISOString(), balls: 0, replies: 0, mine: true, my_ball: false },
  { id: M.U('8'), user_id: M.U('b'), city: 'melb', body: long, topic_id: 'brain', floor: 32, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW - 400e3).toISOString(), balls: 0, replies: 0, mine: false, my_ball: false }];
  const W = ms => pg.waitForTimeout(ms), E = (f, a) => pg.evaluate(f, a);
  const q = f => E(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
  const sr = s => pg.locator('#sbHost').locator(s);
  await M.signIn(pg); await pg.click('#tabbar [data-tab="side"]'); await W(2500);
  T('配置：帖子 300 字、回复 60 字', await E(() => SB.CFG.settings.post_max_len === 300 && SB.CFG.settings.reply_max_len === 60));
  const row = await q(`r=>{const l=r.querySelector('[data-s="home"] .ln'),t=l.querySelector('.tx'),a=l.getBoundingClientRect(),c=t.getBoundingClientRect();return{lg:t.classList.contains('lg'),h:Math.round(c.height),lh:parseFloat(getComputedStyle(t).lineHeight),w:Math.round(c.width),cw:Math.round(a.width),sw:t.scrollWidth,cw2:t.clientWidth}}`);
  T('列表：长帖最多 6 行，不撑破卡片', row.lg && row.h <= Math.ceil(row.lh * 6) + 2 && row.sw <= row.cw2 + 1 && row.w <= row.cw, row);
  // 缺口 1：换行照原样（.ln .t .tx 的 pre-line）。两行短帖要排成两行，去掉 pre-line 会并成一行
  const two = await q(`r=>{const t=r.querySelectorAll('[data-s="home"] .ln')[1].querySelector('.tx'),lh=parseFloat(getComputedStyle(t).lineHeight);return{ws:getComputedStyle(t).whiteSpace,h:Math.round(t.getBoundingClientRect().height),lh}}`);
  T('列表：两行短帖按两行排（换行照原样）', two.ws === 'pre-line' && two.h >= Math.round(two.lh * 2) - 2, two);
  await sr('[data-s="home"] .ln').first().click(); await W(1200);
  const sh = await q(`r=>{const t=r.querySelector('.sheet .sh-t');return t?{full:t.textContent.length,vis:t.scrollHeight<=t.clientHeight+1,nl:getComputedStyle(t).whiteSpace}:null}`);
  T('详情：给全文，换行保留', sh && sh.full >= 240 && sh.vis && sh.nl === 'pre-line', sh);
  T('详情：回复框 60 字', await q(`r=>{const i=r.querySelector('[data-rin]');return i&&i.maxLength===60}`));
  await sr('[data-close],[data-shut]').first().click().catch(() => { }); await W(600);
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot; r.querySelector('[data-open]')?.click() }); await W(900);
  const cmp = await q(`r=>{const t=r.querySelector('.compose [data-ctext]');return t?{ml:t.maxLength,h:t.getBoundingClientRect().height}:null}`);
  T('发布页：正文框上限 300', cmp && cmp.ml === 300, cmp);
  await sr('.compose [data-ctext]').fill('字'.repeat(310)); await W(300);
  const g = await q(`r=>{const t=r.querySelector('.compose [data-ctext]'),m=parseFloat(getComputedStyle(t).maxHeight);return{len:t.value.length,h:Math.round(t.getBoundingClientRect().height),max:Math.round(m)}}`);
  T('300 字都收得下（多的截掉）', g.len === 300, g);
  T('正文框随字数长高，但不超过上限', g.h > 100 && g.h <= g.max + 1, g);
  // 缺口 2a：边打边长高（oninput 里的 grow）。框的底高是 120px，所以光说「高于 100」去掉 grow 也过：要比 5 字更高，且框内不出滚动条
  const hh = async n => { await sr('.compose [data-ctext]').fill('字'.repeat(n)); await W(250); return q(`r=>{const t=r.querySelector('.compose [data-ctext]');return{h:Math.round(t.getBoundingClientRect().height),inner:t.scrollHeight>t.clientHeight+1}}`) };
  const h5 = await hh(5), h200 = await hh(200);
  T('发布页：200 字比 5 字更高（边打边长高）', h200.h > h5.h + 40, [h5, h200]);
  T('发布页：没到上限时框内不出滚动条', !h5.inner && !h200.inner, [h5, h200]);
  // 缺口 2b：带着字打开时也要一次到位（drawCompose 末尾的 grow）。走真实的 data-efill 入口（空首页的起手句就是这个）
  await sr('[data-cx]').click(); await W(900);
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot, b = document.createElement('button'); b.setAttribute('data-efill', '字'.repeat(200)); b.id = 'tmpEfill'; r.querySelector('.scroll,[data-s="home"]').appendChild(b); b.click(); b.remove() }); await W(1200);
  const re = await q(`r=>{const t=r.querySelector('.compose [data-ctext]');return t?{len:t.value.length,h:Math.round(t.getBoundingClientRect().height),inner:t.scrollHeight>t.clientHeight+1}:null}`);
  T('带着 200 字打开：一次到位，框内不出滚动条', re && re.len === 200 && re.h > h5.h + 40 && !re.inner, re);
  await sr('[data-cx]').click(); await W(900);
  const closeSh = async () => { await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('.sheet .shx')?.click() }); await W(900) };
  await closeSh();   // 上面第一条的详情还开着（前面那次关闭点的选择器对不上）
  const lines = (sel, n) => q(`r=>{const t=r.querySelector(${JSON.stringify(sel)});if(!t)return null;const lh=parseFloat(getComputedStyle(t).lineHeight),cs=getComputedStyle(t),h=Math.round(t.getBoundingClientRect().height-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom));return{h,lh,max:Math.ceil(lh*${n})+2,ws:getComputedStyle(t).whiteSpace,len:t.textContent.length,full:t.scrollHeight>t.clientHeight+1}}`);
  // 缺口 3：详情里长帖字号放小（.sh-t.lg 17px），短帖仍 21px
  await sr('[data-s="home"] .ln').nth(1).click(); await W(1200);
  const fs = () => q(`r=>{const t=r.querySelector('.sheet .sh-t');return t?{lg:t.classList.contains('lg'),fs:parseFloat(getComputedStyle(t).fontSize)}:null}`);
  const fsShort = await fs();
  T('详情：短帖不缩字号（21px、无 lg）', fsShort && !fsShort.lg && fsShort.fs === 21, fsShort);
  await closeSh();
  await sr('[data-s="home"] .ln').nth(2).click(); await W(1500);
  const fsLong = await fs();
  T('详情：长帖字号放小（17px、lg）', fsLong && fsLong.lg && fsLong.fs === 17, fsLong);
  // 缺口 4：看图底部说明最多 4 行（.viewer .cap .tx），换行照原样
  await sr('.sheet .hp').first().click(); await W(1000);
  const cap = await lines('.viewer .cap .tx', 4);
  T('看图：长说明最多 4 行、换行照原样、有被截掉的部分', cap && cap.h <= cap.max && cap.ws === 'pre-line' && cap.full && cap.len >= 240, cap);
  await E(() => { document.querySelector('#sbHost').shadowRoot.querySelector('.viewer .x')?.click() }); await W(700);
  // 缺口 5：分享图正文最多 6 行（.s1）
  await sr('.sheet [data-share]').click(); await W(1200);
  const s1 = await lines('.sc .s1', 6);
  T('分享图：长文字最多 6 行、换行照原样、有被截掉的部分', s1 && s1.h <= s1.max && s1.ws === 'pre-line' && s1.full && s1.len >= 240, s1);
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot; (r.querySelector('.share [data-sx],.share [data-sv]') || r.querySelector('.share button'))?.click() }); await W(600);
  // 缺口 6：照片墙里的纯文字格子最多 8 行（.wt.tx2 p）。话题筛选 → 切到照片墙
  await sr('[data-s="home"] .ln').nth(3).waitFor({ timeout: 3000 }).catch(() => { });
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot; r.querySelector('[data-s="home"] [data-topic="brain"]')?.click() }); await W(1200);
  await E(() => { const r = document.querySelector('#sbHost').shadowRoot; r.querySelector('[data-vw="grid"]')?.click() }); await W(1200);
  const wt = await lines('.wg .wt.tx2 p', 8);
  T('照片墙：长文字格子最多 8 行、有被截掉的部分', wt && wt.h <= wt.max && wt.full && wt.len >= 240, wt);
  T('没有页面错误', errs.length === 0, errs);
  await b.close(); console.log(`side_long_text: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
