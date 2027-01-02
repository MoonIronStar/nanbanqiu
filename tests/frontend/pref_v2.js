// 球友偏好 v2（ADR 0031，开关 NBQ_PREF_V2_ON）· 真实模式（假接口 tests/lib/after_net_mock.js）：
// 赛后卡、「不再碰面」、少遇到说明与撤销、没来之后收起好印象、48 小时后说明；每一步写服务器、读回后以服务器为准
const { chromium } = require('playwright'); const path = require('path');
const A = require('../lib/after_net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const P = f.includes('Web') ? 'Web ' : 'PWA ';
    const page = async flag => { const t = await A.open(b, f, { DIR, flags: { prefv2: flag ? '1' : '0' } }); await t.pg.evaluate(i => rcOpen(i), t.G1); await t.pg.settle(600); return t };

    { // 开关关：旧卡
      const { pg, ctx, text, count } = await page(false);
      T(P + '开关关：还是旧赛后卡', await count('.rc') > 0 && await count('.rc.pv') === 0);
      T(P + '开关关：没有「这场有情况」', !(await text('.rc')).includes('这场有情况'));
      T(P + '开关关：无页面错误', pg.errs.length === 0, pg.errs);
      await ctx.close();
    }
    const { pg, ctx, S, G1, ids, text, count, tap } = await page(true);
    const u = ids.HOST, click = sel => tap(sel, 600);
    const card = () => text('.rc.pv');
    const opin = () => pg.evaluate(u => opinOf(ME.id, u), u);
    const blocked = () => pg.evaluate(u => ME.blocked.has(u), u);
    const srv = () => (S.prefs.find(x => x.target_id === u) || { pref: 'ok' }).pref;
    T(P + '新卡出现', await count('.rc.pv') === 1);
    T(P + '两人局：好印象直接铺开 7 种', await count('.rc.pv [data-rcx="tag"]') === 7);
    T(P + '有想再约、···、这场有情况', await count('.rc.pv .pv-again') === 1 && await count('.rc.pv .pv-dots') === 1 && (await card()).includes('这场有情况？'));
    T(P + '底部说清去向，不再说「对方不会知道」', /好印象会记在对方的球员卡上，不显示名字/.test(await card()) && /点过的都已保存，7 天内能改/.test(await card()) && !/对方不会知道|匿名/.test(await card()));

    await click('.rc.pv .pv-again'); T(P + '想再约：写服务器、读回后亮着', srv() === 'more' && await opin() === 'more' && (await card()).includes('♥ 想再约'), [S.log, S.prefs]);
    await click('.rc.pv .pv-again'); T(P + '想再约：再点取消（服务器也撤）', srv() === 'ok' && await opin() === 'ok', S.prefs);

    await click('.rc.pv .pv-dots');
    T(P + '菜单：不再碰面排第一', (await text('.rc.pv .pv-menu')).trim().startsWith('不再碰面'));
    await click('.rc.pv [data-pv="less"]');
    T(P + '方案 v3 U7：少遇到一键生效（写服务器），回执给撤销和说说原因，没有确认步骤', srv() === 'less' && await opin() === 'less' && /已设为少遇到/.test(await text('.pv-sheet')) && await count('.pv-sheet [data-pv="undo"]') === 1 && await count('.pv-sheet [data-pv="lesswhy"]') === 1 && await count('.pv-sheet [data-pv="lessok"]') === 0, [S.prefs, await text('.pv-sheet')]);
    await click('.pv-sheet [data-pv="lesswhy"]');
    T(P + '说说原因：后果收在「了解会怎样」里，有取消少遇到', await count('.pv-sheet details:not([open])') === 1 && /要先经过你同意/.test(await text('.pv-sheet details')) && await count('.pv-sheet [data-pv="ok"]') === 1, await text('.pv-sheet'));
    await click('.pv-sheet [data-pv="ok"]');
    T(P + '取消少遇到：服务器和页面都改回原样', srv() === 'ok' && await opin() === 'ok' && await count('.rc.pv') === 1, S.prefs);
    await click('.rc.pv .pv-dots'); await click('.rc.pv [data-pv="less"]');
    await click('[data-pv="undo"]');
    T(P + '少遇到：撤销回原样，回到赛后卡', srv() === 'ok' && await opin() === 'ok' && await count('.rc.pv') === 1, S.prefs);
    S.fail = 'rate_limited'; await click('.rc.pv .pv-dots'); await click('.rc.pv [data-pv="less"]'); S.fail = null;
    T(P + '少遇到写失败：不改页面', srv() === 'ok' && await opin() === 'ok', [S.prefs, await opin()]);
    if (await count('.pv-sheet [data-pv="back"]')) await click('.pv-sheet [data-pv="back"]');
    if (!await count('#sheet.show .rc.pv, #mbg.show .rc.pv')) { await pg.evaluate(i => { UF_CLOSE(); rcOpen(i) }, G1); await pg.settle(500) }

    await click('.rc.pv .pv-dots'); await click('.rc.pv [data-pv="nomeet"]');
    T(P + '不再碰面：一次点击生效（写服务器），回执说清后果', S.blocks.includes(u) && await blocked() && /好，往后你们不会再碰面了/.test(await text('.pv-sheet')) && /也看不出来/.test(await text('.pv-sheet')), [S.log, await text('.pv-sheet')]);
    await click('.pv-sheet [data-pv="unblock"]');
    T(P + '不再碰面：可撤销', !S.blocks.includes(u) && !(await blocked()) && await count('.rc.pv') === 1, S.log);

    await click('.rc.pv [data-pv="odd"]');
    T(P + '这场有情况：没来、让我不舒服', /没来/.test(await text('.pv-oddl')) && /不舒服/.test(await text('.pv-oddl')));
    await click('.pv-oddl [data-rcx="ns"]');
    T(P + '两人局确认语说会通知对方', /会收到通知，可以申诉/.test(await text('.pv-oddl')), await text('.pv-oddl'));
    S.log.length = 0; await click('.pv-oddl [data-rcx="nsok"]');
    T(P + '标了没来：写服务器，收起好印象，只留撤回', S.log.includes('POST /api/games/G1/noshow') && await count('.rc.pv [data-rcx="tag"]') === 0 && /已反馈没来/.test(await card()) && await count('.rc.pv [data-rcx="nsundo"]') === 1, [S.log, await card()]);
    await click('.rc.pv [data-rcx="nsundo"]');
    T(P + '撤回后好印象回来', S.log.includes('DELETE /api/games/G1/noshow') && await count('.rc.pv [data-rcx="tag"]') === 7, S.log);

    await pg.evaluate(i => { const g = GAMES.find(x => x.id === i); g.starts_at = new Date(Date.now() - 80 * 36e5).toISOString(); rcRedraw(i) }, G1); await pg.settle(300);
    T(P + '48 小时后留一句说明', /只能在结束后 48 小时内反馈，现在已经过了/.test(await text('.pv-oddl')) && await count('.pv-oddl [data-rcx="ns"]') === 0, await text('.pv-oddl'));

    S.prefs = [{ target_id: u, pref: 'less', reason: null, mute_dm: true, game_id: G1, updated_at: new Date(A.NOW).toISOString() }];
    await pg.evaluate(() => { UF_CLOSE(); return nbqRefresh() }); await pg.settle(500);
    const extra = await pg.evaluate(u => { const pc = pcPrivHTML(u); const s = pv2SetEntry('li'); pv2Prefs(); return { pc, s } }, u); await pg.settle(400);
    T(P + '球员卡：读回的少遇到状态与「···」', /少遇到 · 改/.test(extra.pc) && /pv-dots/.test(extra.pc), extra.pc);
    T(P + '设置里有「球友偏好」入口', /球友偏好/.test(extra.s));
    T(P + '偏好页列出少遇到的人', /少遇到（1）/.test(await text('.pv-sheet')), await text('.pv-sheet'));
    await click('.pv-sheet [data-pv="unset"]');
    T(P + '偏好页改回随缘（写服务器）', srv() === 'ok' && await opin() === 'ok', S.prefs);

    // 阵容提示只看页面上的数据（纯展示）：页面里造一场别人发起、TA 在里面的球局
    const hint = await pg.evaluate(([u, gid, h2]) => { const g = { ...GAMES.find(x => x.id === gid), id: 'hint1', host_id: h2, starts_at: new Date(Date.now() + 864e5).toISOString(), status: 'open' };
      GAMES.push(g); PARTS.push({ game_id: g.id, user_id: h2, role: 'host', status: 'approved', created_at: Date.now() }, { game_id: g.id, user_id: u, role: 'player', status: 'approved', created_at: Date.now() });
      const k = ME.id + '>' + u, was = OPIN[k]; OPIN[k] = { v: 'less', at: Date.now(), gid: g.id, reason: null, mute: false };
      const h = passHTML(V(g)); delete OPIN[k]; const off = passHTML(V(g)); if (was) OPIN[k] = was;
      GAMES.splice(GAMES.indexOf(g), 1); for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].game_id === 'hint1') PARTS.splice(i, 1);
      return { on: h.includes('这局有你设过少遇到的球友'), off: off.includes('这局有你设过少遇到的球友'), name: h.includes('pv-hint">' + U(u).name) } }, [u, G1, ids.TWO]);
    T(P + '阵容提示：有少遇到的人才出、不写名字', hint && hint.on && !hint.off && !hint.name, hint);
    T(P + '无页面错误', pg.errs.length === 0, pg.errs);
    await ctx.close();
  }
  await b.close();
  console.log(`pref_v2: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
