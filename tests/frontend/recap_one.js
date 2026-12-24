// 赛后卡一步版（开关 NBQ_RECAP1_ON）：一张卡一个主按钮、异常一个入口、完成后约下周同一时间
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), SHOT = process.env.NBQ_SHOT;
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), P = W ? 'Web ' : 'PWA ', tag = W ? 'web' : 'phone';
    async function page(flag) {
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1 });
      await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_prefv2', '1'); localStorage.setItem('nbq_ff_calloff', '1'); localStorage.setItem('nbq_ff_recap1', v) } catch (_) {} }, flag ? '1' : '0');
      const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message));
      await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
      await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
      await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
      const g = await pg.evaluate(() => { setWho('han', true); const id = uxDemo('recap'); rcOpen(id); return { id, u: rcOthers(GAMES.find(x => x.id === id), 'han')[0] } });
      await pg.settle(600);
      return { pg, ctx, ...g };
    }
    const click = async (pg, sel) => { await pg.locator(sel).first().click({ timeout: 6000 }); await pg.settle(400) };
    const text = (pg, sel) => pg.evaluate(s => { const el = [...document.querySelectorAll(s)].pop(); return el ? el.textContent.replace(/\s+/g, ' ') : '' }, sel);
    const count = (pg, sel) => pg.evaluate(s => document.querySelectorAll(s).length, sel);
    const shot = async (pg, name) => { if (SHOT) { await pg.waitForTimeout(900); await pg.screenshot({ path: path.join(SHOT, tag + '_' + name + '.png') }) } };

    { const { pg, ctx } = await page(false);
      T(P + '开关关：还是上一版赛后卡', await count(pg, '.rc.pv') === 1 && await count(pg, '.rc.r1') === 0);
      await shot(pg, '0_改前');
      await ctx.close(); }

    { const { pg, ctx, id, u } = await page(true);
      T(P + '新卡出现，只有一个主按钮', await count(pg, '.rc.r1') === 1 && await count(pg, '.rc.r1 .btn-p') === 1);
      T(P + '球局票根在卡上', await count(pg, '.rc.r1 .uf-g') === 1);
      T(P + '默认不问难易、没有「···」', await count(pg, '.rc.r1 .rc-feel') === 0 && await count(pg, '.rc.r1 .pv-dots') === 0);
      await shot(pg, '1_赛后卡');
      await click(pg, '.rc.r1 [data-pv="odd"]');
      const odd = await text(pg, '.rc.r1 .pv-oddl');
      T(P + '一个入口四种情况', /这场没打成/.test(odd) && /我没去/.test(odd) && /没来/.test(odd) && /不舒服/.test(odd), odd);
      T(P + '方案 v3 U6：分成两组', String(await pg.evaluate(() => [...document.querySelectorAll('.rc.r1 .pv-oddl .r1-grp')].map(x => x.textContent))) === '没打成 / 没来,让我不舒服');
      await shot(pg, '2_这场有情况');
      await click(pg, '.rc.r1 [data-r1="upset"]');
      T(P + '少遇到 / 不再碰面只在不舒服里', /不再碰面/.test(await text(pg, '.pv-sheet')) && /少遇到/.test(await text(pg, '.pv-sheet')));
      await click(pg, '.pv-sheet [data-pv="back"]');
      T(P + '返回到赛后卡', await count(pg, '.rc.r1') === 1);
      await click(pg, '.rc.r1 [data-rcx="ns"]');
      T(P + '方案 v3 U8：没来确认是独立一页（票根、后果、写全的按钮），列表里不内嵌', await count(pg, '.pv-sheet .uf-g') === 1 && await count(pg, '.rc.r1 .rc-ns') === 0 && /记 .+ 没来/.test(await text(pg, '.pv-sheet [data-rcx="nsok"]')), await text(pg, '.pv-sheet'));
      T(P + '没来确认写明到期时刻', /前能撤回（发出的通知收不回）/.test(await text(pg, '.pv-sheet')));
      await shot(pg, '2b_确认没来');
      await click(pg, '.pv-sheet [data-rcx="nsno"]');
      T(P + '算了：回到赛后卡、什么都没记', await count(pg, '#sheet.show .rc.r1, #mbg.show .rc.r1') === 1 && await pg.evaluate(([i, x]) => !(NS[nsKey(i, x)] || new Set()).has('han'), [id, u]));
      await click(pg, '.rc.r1 [data-pv="odd"]').catch(() => {});
      if (!await count(pg, '.rc.r1 .pv-oddl')) await click(pg, '.rc.r1 [data-pv="odd"]');
      await click(pg, '.rc.r1 [data-rcx="ns"]');
      await click(pg, '.pv-sheet [data-rcx="nsok"]');
      T(P + '确认：记下、回到赛后卡那一行可撤回', await pg.evaluate(([i, x]) => (NS[nsKey(i, x)] || new Set()).has('han'), [id, u]) && await count(pg, '#sheet.show .rc.r1 [data-rcx="nsundo"], #mbg.show .rc.r1 [data-rcx="nsundo"]') === 1);
      await click(pg, '.rc.r1 [data-rcx="nsundo"]');
      await click(pg, '.rc.r1 [data-rcx="tag"]');
      await click(pg, '.rc.r1 [data-rc="done"]');
      T(P + '给过好印象：问下周同一时间', await count(pg, '.r1a') === 1 && /下周同一时间/.test(await text(pg, '.r1a')) && await count(pg, '.r1a .r1-fly') === 1);
      T(P + '完成后只有一件事：约下次（不问难易、手帐）', await count(pg, '.r1a [data-r1="feel"]') === 0 && await count(pg, '.r1a [data-r1="note"]') === 0 && await count(pg, '.r1a .btn-p') === 1 && await count(pg, '.rc2') === 0);
      await shot(pg, '3_下周同一时间');
      await click(pg, '.r1a [data-r1="next"]');
      const iv = await pg.evaluate(([i]) => { const g = GAMES.find(x => x.id === i); return IVF && { to: IVF.to, t: IVF.t, want: hm(g.starts_at).slice(0, 3) + (+hm(g.starts_at).slice(3) < 30 ? '00' : '30'), n: document.querySelectorAll('.iv-days button').length, o: IVF.o, wo: dOff(r1NextAt(g)), v: IVF.venue_id === g.venue_id, on: !!document.querySelector('.iv-days .on') } }, [id]);
      T(P + '邀约表单按下周同一时间填好', iv && iv.to === u && iv.t === iv.want && iv.o === iv.wo && iv.v && iv.on && iv.n <= 7, iv);
      await shot(pg, '4_邀约已填好');
      T(P + '无页面错误', pg.errs.length === 0, pg.errs);
      await ctx.close(); }

    { const { pg, ctx, id } = await page(true);
      await pg.evaluate(i => { GAMES.find(x => x.id === i).starts_at = new Date(Date.now() - 60 * 36e5).toISOString(); rcRedraw(i) }, id); await pg.settle(300);
      await click(pg, '.rc.r1 [data-pv="odd"]');
      T(P + '过了 48 小时：没有「没来」按钮，写一句已经过了', await count(pg, '.rc.r1 [data-rcx="ns"]') === 0 && /48 小时内反馈，现在已经过了/.test(await text(pg, '.rc.r1 .pv-oddl')), await text(pg, '.rc.r1 .pv-oddl'));
      await ctx.close(); }

    { const { pg, ctx } = await page(true);
      await click(pg, '.rc.r1 [data-rc="done"]');
      T(P + '什么都没点：直接完成，不追问（也不接「趁热复盘」）', await count(pg, '.r1a') === 0 && await count(pg, '.rc2') === 0 && await count(pg, '#sheet.show, #mbg.show') === 0);
      await ctx.close(); }

    /* 方案 v3 U3 + U4：双打每人一行、点名字才展开标签、「完成」固定在底部；弹层开着时轻提示不盖按钮 */
    { const { pg, ctx, id } = await page(true);
      await pg.evaluate(i => { const have = new Set(PARTS.filter(p => p.game_id === i).map(p => p.user_id));
        Object.keys(USERS).filter(u => !have.has(u)).slice(0, 2).forEach(u => PARTS.push({ game_id: i, user_id: u, role: 'player', status: 'approved' }));
        Object.assign(GAMES.find(x => x.id === i), { game_type: 'doubles', capacity: 4 }); rcRedraw(i) }, id); await pg.settle(400);
      T(P + '双打：三个人各一行，标签默认不摊开', await count(pg, '.rc.r1 .rc-p') === 3 && await count(pg, '.rc.r1 .rc-imp') === 0 && await count(pg, '.rc.r1 .rc-xl') === 0);
      T(P + '方案 v3 U5：没有「都点个赞」，正向手势只有好印象和想再约', await count(pg, '.rc.r1 [data-rcx="all"]') === 0 && !/点赞|点个赞/.test(await text(pg, '.rc.r1')));
      const onScreen = await pg.evaluate(() => { const b = document.querySelector('.rc.r1 [data-rc="done"]'), r = b.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.bottom <= innerHeight && !!h && b.contains(h) });
      T(P + '双打：不滚动就点得到「完成」', onScreen);
      await shot(pg, '5_双打');
      await click(pg, '.rc.r1 .r1-who');
      T(P + '点名字展开那一个人的标签', await count(pg, '.rc.r1 .rc-imp') === 1 && await count(pg, '.rc.r1 .r1-who[aria-expanded="true"]') === 1);
      await click(pg, '.rc.r1 .rc-imp [data-rcx="tag"]');
      T(P + '留过的在名字下写明个数', /已留 1 个好印象/.test(await pg.locator('.rc.r1 .r1-who').first().textContent()));
      await pg.evaluate(() => toast('没有保存上，请再点一次')); await pg.settle(400);
      const hit = await pg.evaluate(() => { const t = document.querySelector('#toast').getBoundingClientRect();
        return [...document.querySelectorAll('.rc.r1 button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top }).map(b => b.textContent.trim().slice(0, 12)) });
      T(P + '弹层开着时轻提示不盖任何按钮', hit.length === 0, hit);
      T(P + '双打：无页面错误', pg.errs.length === 0, pg.errs);
      await ctx.close(); }

    /* 方案 v3 U1 + U2：难易和手帐收进「重开赛后卡」（球局详情入口），赛后卡里不庆祝徽章 */
    { const { pg, ctx, id } = await page(true);
      await pg.evaluate(i => { BDG.han = { ten: { at: Date.now(), seen: false } }; rcRedraw(i) }, id); await pg.settle(300);
      T(P + '赛后卡里不庆祝徽章', await count(pg, '.rc.r1 .rc-hero button, .rc.r1 .rc-hero .rc-bdg') === 0 && !/徽章/.test(await text(pg, '.rc.r1 .rc-hero')), await text(pg, '.rc.r1 .rc-hero'));
      T(P + '第一次填：没有难易', await count(pg, '.rc.r1 [data-r1="feel"]') === 0);
      await click(pg, '.rc.r1 [data-rc="done"]');
      await pg.evaluate(i => rcOpen(i), id); await pg.settle(400);
      T(P + '填完再打开：可以补难易和手帐', await count(pg, '.rc.r1 [data-r1="feel"]') === 3);
      await click(pg, '.rc.r1 [data-r1="feel"][data-v="ok"]');
      T(P + '难易：点了记下、不跳走', await pg.evaluate(i => AFTER[i + '|han'].feel === 'ok', id) && await count(pg, '.rc.r1 [data-r1="feel"].on') === 1);
      T(P + '重开：无页面错误', pg.errs.length === 0, pg.errs);
      await ctx.close(); }
  }
  await b.close();
  console.log(`recap_one: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
