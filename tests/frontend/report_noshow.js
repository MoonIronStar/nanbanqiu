// 盘查 P1-3：举报原因选「爽约」，且和 TA 有一场结束不到 48 小时的球 → 改走「TA 没来」反馈（照常举报仍可选）；过期 / 开关关 → 照旧走举报。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
(async () => {
  const b = await chromium.launch({});
  for (const f of ['PWA', 'Web']) {
    const run = async on => {
      const ctx = await b.newContext({ viewport: f === 'PWA' ? { width: 390, height: 844 } : { width: 1360, height: 860 } });
      await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_nsreport', v) } catch (_) { } }, on ? '1' : '0');
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
      await p.goto('file:///mnt/user-data/outputs/南伴球_' + f + '.html'); await p.settle(900);
      const r = await p.evaluate(async () => {
        const wait = ms => window.__nbqSettle ? __nbqSettle(ms) : new Promise(r => setTimeout(r, ms));
        const close = () => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } try { UF_CLOSE() } catch (_) { } };
        const q = s => document.querySelector(`#sheet.show ${s}, #mbg.show ${s}`);
        const txt = s => q(s) ? q(s).innerText : '';
        const click = s => { const e = q(s); if (e) e.click(); return !!e };
        const ask = async (uid, note) => { close(); await wait(100); REPORTS.length = 0; repOpen('user', uid, 'card'); await wait(200); if (note) document.getElementById('repNote').value = note; click('[data-rp="no_show"]'); await wait(300) };
        setWho('han', true); const o = {};
        const gid = uxDemo('recap'), g = GAMES.find(x => x.id === gid), u = rcOthers(g, 'han')[0]; o.u = u;
        await ask(u, '等了半小时');
        o.panel = txt('.nsr'); o.card = txt('.nsr .uf-g'); o.reports = REPORTS.length;
        click('[data-nsr="yes"]'); await wait(300);
        o.ns = !!(NS[nsKey(gid, u)] && NS[nsKey(gid, u)].has('han')); o.confirmed = nsConfirmed(gid, u); o.closed = !q('.nsr'); o.reports2 = REPORTS.length;
        // 已经反馈过：再举报爽约就照常走举报
        await ask(u); o.again = { panel: txt('.nsr'), n: REPORTS.length };
        // 「不是这场，照常举报」
        (NS[nsKey(gid, u)] || new Set()).delete('han'); await ask(u, '上周那次'); click('[data-nsr="report"]'); await wait(300);
        o.fallback = REPORTS[0] && { r: REPORTS[0].reason, note: REPORTS[0].note };
        // 超过 48 小时：走举报
        g.starts_at = new Date(Date.now() - 50 * 36e5).toISOString(); NS[nsKey(gid, u)] = new Set(); await ask(u);
        o.old = { panel: txt('.nsr'), n: REPORTS.length };
        // 双打、我不是发起人：如实说一个人不算数
        g.starts_at = new Date(Date.now() - 150 * 6e4).toISOString(); g.capacity = 4; g.game_type = 'doubles'; g.host_id = u; await ask(u);
        o.doubles = txt('.nsr'); close();
        return o;
      });
      await ctx.close(); return { r, errs };
    };
    const { r, errs } = await run(true);
    T(f + ' 48 小时内：改走没来反馈，还没记举报', /这场没来？/.test(r.panel) && /记为没来/.test(r.panel) && /South|TC|·/.test(r.card) && /会收到通知/.test(r.panel) && /补充说明不会/.test(r.panel) && r.reports === 0, r);
    T(f + ' 记为没来：记下爽约反馈、关面板、不另记举报', r.ns && r.confirmed && r.closed && r.reports2 === 0, r);
    T(f + ' 这场反馈过了：照常举报', r.again.panel === '' && r.again.n === 1, r.again);
    T(f + ' 「照常举报」保留原因和说明', r.fallback && r.fallback.r === 'no_show' && r.fallback.note === '上周那次', r.fallback);
    T(f + ' 超过 48 小时：走举报', r.old.panel === '' && r.old.n === 1, r.old);
    T(f + ' 双打非发起人：说明现在还不算数、要另一人确认、写明能撤回到什么时候', /现在还不算数，要发起人或另一位球友也确认/.test(r.doubles) && /\d\d:\d\d 前你可以撤回/.test(r.doubles) && !/会收到通知/.test(r.doubles), r.doubles);
    T(f + ' 没有页面错误', errs.length === 0, errs);
    const off = await run(false);
    T(f + ' 开关关：和原来一样直接举报', off.r.panel === '' && off.r.reports === 1, off.r);
  }
  console.log(`report_noshow: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
