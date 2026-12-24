// 球友偏好 v2（ADR 0031，开关 NBQ_PREF_V2_ON）：赛后卡、「不再碰面」、少遇到说明与撤销、没来之后收起好印象、48 小时后说明
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), P = W ? 'Web ' : 'PWA ';
    async function page(flag) {
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
      await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_prefv2', v) } catch (_) {} }, flag ? '1' : '0');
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
    const opin = (pg, u) => pg.evaluate(u => opinOf('han', u), u);
    const blocked = (pg, u) => pg.evaluate(u => ME.blocked.has(u), u);

    { // 开关关：旧卡
      const { pg, ctx } = await page(false);
      T(P + '开关关：还是旧赛后卡', await count(pg, '.rc') > 0 && await count(pg, '.rc.pv') === 0);
      T(P + '开关关：没有「这场有情况」', !(await text(pg, '.rc')).includes('这场有情况'));
      await ctx.close();
    }
    const { pg, ctx, id, u } = await page(true);
    const card = () => text(pg, '.rc.pv');
    T(P + '新卡出现', await count(pg, '.rc.pv') === 1);
    T(P + '两人局：好印象直接铺开 7 种', await count(pg, '.rc.pv [data-rcx="tag"]') === 7);
    T(P + '有想再约、···、这场有情况', await count(pg, '.rc.pv .pv-again') === 1 && await count(pg, '.rc.pv .pv-dots') === 1 && (await card()).includes('这场有情况？'));
    T(P + '底部说清去向，不再说「对方不会知道」', /好印象会记在对方的球员卡上，不显示名字/.test(await card()) && /点过的都已保存，7 天内能改/.test(await card()) && !/对方不会知道|匿名/.test(await card()));

    await click(pg, '.rc.pv .pv-again'); T(P + '想再约：存下', await opin(pg, u) === 'more' && (await card()).includes('♥ 想再约'));
    await click(pg, '.rc.pv .pv-again'); T(P + '想再约：再点取消', await opin(pg, u) === 'ok');

    await click(pg, '.rc.pv .pv-dots');
    T(P + '菜单：不再碰面排第一', (await text(pg, '.rc.pv .pv-menu')).trim().startsWith('不再碰面'));
    await click(pg, '.rc.pv [data-pv="less"]');
    T(P + '方案 v3 U7：少遇到一键生效，回执给撤销和说说原因，没有确认步骤', await opin(pg, u) === 'less' && /已设为少遇到/.test(await text(pg, '.pv-sheet')) && await count(pg, '.pv-sheet [data-pv="undo"]') === 1 && await count(pg, '.pv-sheet [data-pv="lesswhy"]') === 1 && await count(pg, '.pv-sheet [data-pv="lessok"]') === 0, await text(pg, '.pv-sheet'));
    await click(pg, '.pv-sheet [data-pv="lesswhy"]');
    T(P + '说说原因：后果收在「了解会怎样」里，有取消少遇到', await count(pg, '.pv-sheet details:not([open])') === 1 && /要先经过你同意/.test(await text(pg, '.pv-sheet details')) && await count(pg, '.pv-sheet [data-pv="ok"]') === 1, await text(pg, '.pv-sheet'));
    await click(pg, '.pv-sheet [data-pv="ok"]');
    T(P + '取消少遇到：改回原样', await opin(pg, u) === 'ok' && await count(pg, '.rc.pv') === 1);
    await click(pg, '.rc.pv .pv-dots'); await click(pg, '.rc.pv [data-pv="less"]');
    await click(pg, '[data-pv="undo"]');
    T(P + '少遇到：撤销回原样，回到赛后卡', await opin(pg, u) === 'ok' && await count(pg, '.rc.pv') === 1);

    await click(pg, '.rc.pv .pv-dots'); await click(pg, '.rc.pv [data-pv="nomeet"]');
    T(P + '不再碰面：一次点击生效，回执说清后果', await blocked(pg, u) && /好，往后你们不会再碰面了/.test(await text(pg, '.pv-sheet')) && /也看不出来/.test(await text(pg, '.pv-sheet')));
    await click(pg, '.pv-sheet [data-pv="unblock"]');
    T(P + '不再碰面：可撤销', !(await blocked(pg, u)) && await count(pg, '.rc.pv') === 1);

    await click(pg, '.rc.pv [data-pv="odd"]');
    T(P + '这场有情况：没来、让我不舒服', /没来/.test(await text(pg, '.pv-oddl')) && /不舒服/.test(await text(pg, '.pv-oddl')));
    await click(pg, '.pv-oddl [data-rcx="ns"]');
    T(P + '两人局确认语说会通知对方', /会收到通知，可以申诉/.test(await text(pg, '.pv-oddl')));
    await click(pg, '.pv-oddl [data-rcx="nsok"]');
    T(P + '标了没来：收起好印象，只留撤回', await count(pg, '.rc.pv [data-rcx="tag"]') === 0 && /已反馈没来/.test(await card()) && await count(pg, '.rc.pv [data-rcx="nsundo"]') === 1);
    await click(pg, '.rc.pv [data-rcx="nsundo"]');
    T(P + '撤回后好印象回来', await count(pg, '.rc.pv [data-rcx="tag"]') === 7);

    await pg.evaluate(i => { const g = GAMES.find(x => x.id === i); g.starts_at = new Date(Date.now() - 80 * 36e5).toISOString(); rcRedraw(i) }, id); await pg.settle(300);
    T(P + '48 小时后留一句说明', /只能在结束后 48 小时内反馈，现在已经过了/.test(await text(pg, '.pv-oddl')) && await count(pg, '.pv-oddl [data-rcx="ns"]') === 0);

    await pg.evaluate(([i, u]) => { setOpin('han', u, 'less', i) }, [id, u]);
    const extra = await pg.evaluate(u => { const pc = pcPrivHTML(u); const s = pv2SetEntry('li'); pv2Prefs(); return { pc, s } }, u); await pg.settle(400);
    T(P + '球员卡：少遇到状态与「···」', /少遇到 · 改/.test(extra.pc) && /pv-dots/.test(extra.pc));
    T(P + '设置里有「球友偏好」入口', /球友偏好/.test(extra.s));
    T(P + '偏好页列出少遇到的人', /少遇到（1）/.test(await text(pg, '.pv-sheet')));
    await click(pg, '.pv-sheet [data-pv="unset"]');
    T(P + '偏好页改回随缘', await opin(pg, u) === 'ok');

    const hint = await pg.evaluate(u => { const g = GAMES.find(x => x.status === 'open' && +new Date(x.starts_at) > Date.now() && x.host_id !== 'han' && x.host_id !== u);
      if (!g) return null; PARTS.push({ game_id: g.id, user_id: u, role: 'player', status: 'approved', created_at: Date.now() }); setOpin('han', u, 'less', g.id);
      const h = passHTML(V(g)); setOpin('han', u, 'ok', g.id); return { on: h.includes('这局有你设过少遇到的球友'), off: passHTML(V(g)).includes('这局有你设过少遇到的球友'), name: h.includes('pv-hint">' + U(u).name) } }, u);
    T(P + '阵容提示：有少遇到的人才出、不写名字', hint && hint.on && !hint.off && !hint.name, hint);
    T(P + '无页面错误', pg.errs.length === 0, pg.errs);
    await ctx.close();
  }
  await b.close();
  console.log(`pref_v2: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
