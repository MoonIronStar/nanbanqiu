// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 球局群聊可见范围·前台（#1616）：系统行（加入 / 退出）只在聊天室里画，不进最后一句 / 未读数；只剩一人输入框置灰且发不出；
// 入口按聊天室存在显示；nbqFromMsg 认 sys_kind；读消息带 ?sys=1。直接调页面里的函数（demo 数据 + 手动塞 MSGS / PARTS），两端各跑一遍。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), tag = s => `${f} ${s}`;
    const ctx = await b.newContext({ viewport: f === 'Web' ? { width: 1360, height: 860 } : { width: 390, height: 844 } }), p = await ctx.newPage(); p.on('pageerror', e => { if (!/Unexpected token '<'/.test(e.message)) errs.push(f + ' ' + e.message) });   // 假域名下 sw.js 等取到 HTML，不是本测试要管的
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['https://cdnjs.cloudflare.com/**', 'https://basemaps.cartocdn.com/**', 'https://*.supabase.co/**']) await p.route(h, r => r.abort());
    await p.goto('https://nanbanqiu.test/'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const out = {}; const me = 'u_me', host = 'u_host', gid = 'g_x', at = Date.now() - 6e4;
      ME = { id: me, name: 'Tim Wu' }; USERS[host] = { id: host, name: 'Han Li', blocked: new Set() }; ME.blocked = new Set(); USERS[me] = ME; USERS.u_lau = { id: 'u_lau', name: 'Lauren Z', blocked: new Set() };
      const t = { id: 'tg1', type: 'game', game_id: gid }; THREADS.push(t); GAMES.push({ ...GAMES[0], id: gid, status: 'open', starts_at: new Date(Date.now() + 864e5).toISOString(), duration_min: 90, host_id: host });
      const part = (u, role) => PARTS.push({ game_id: gid, user_id: u, role, status: 'approved' });
      part(host, 'host');
      const rows = [{ tid: t.id, from: host, text: '周六见', at: at - 3e4 }, nbqFromMsg({ sys_kind: 'join', sys_user: me, sender_id: null, body: 'join', created_at: new Date(at).toISOString(), id: 9 }, t.id), nbqFromMsg({ sys_kind: 'leave', sys_user: 'u_lau', sender_id: null, body: 'leave', created_at: new Date(at + 1e3).toISOString(), id: 10 }, t.id)];
      MSGS.push(...rows);
      out.sysRow = rows[1]; out.sysLeave = rows[2];
      out.solo = cxSolo(t); out.htmlSolo = threadHTML(t); out.sendDisabled = /id="cxIn" disabled/.test(out.htmlSolo);
      const n0 = MSGS.length; CXCUR = t.id; cxSend('你好'); out.soloNoSend = MSGS.length === n0;
      out.tMsgs = tMsgs(t).length; out.last = lastMsg(t).text; out.unread = cxUnread(t);
      part(me, 'player'); out.solo2 = cxSolo(t); out.html2 = threadHTML(t);
      out.btn = chatGameBtn({ id: gid, appr: [1] }, 'approved'); out.btnNone = chatGameBtn({ id: 'g_none', appr: [1] }, 'approved');
      out.exp = myDataJSON().messages.map(m => m.body); out.expSys = out.exp.filter(b => b === '').length;
      // 开着聊天室时成员减到 1 人：cxPatch 要返回 false（整块重画），输入框当场置灰
      PARTS.splice(PARTS.findIndex(p => p.game_id === gid && p.user_id === me), 1);
      cxDraw(t.id); part(me, 'player'); out.patch = cxPatch(t);
      PARTS.splice(PARTS.findIndex(p => p.game_id === gid && p.user_id === me), 1); out.patchSolo = cxPatch(t); cxDraw(t.id);
      out.domDisabled = !!document.querySelector('#cxIn')?.disabled;
      return out });
    T(tag('nbqFromMsg 认 sys_kind：无发送人、带 who'), r.sysRow.sys === 'join' && r.sysRow.who === 'u_me' && r.sysRow.from === null && r.sysRow.text === '', r.sysRow);
    T(tag('tMsgs / 最后一句 / 未读数不含系统行'), r.tMsgs === 1 && r.last === '周六见' && r.unread === 1, [r.tMsgs, r.last, r.unread]);
    T(tag('系统行画出：本人写「你加入了球局」，别人写名字'), r.htmlSolo.includes('<div class="cx-sys">你加入了球局</div>') && r.htmlSolo.includes('<div class="cx-sys">Lauren退出了球局</div>'), r.htmlSolo.match(/cx-sys">[^<]*/g));
    T(tag('只剩一人：输入框置灰、写明原因、没有快捷短语'), r.solo && r.sendDisabled && r.htmlSolo.includes('现在群里只有你一个人，有人加入后再聊。') && !r.htmlSolo.includes('cx-quick'));
    T(tag('只剩一人：cxSend 不发'), r.soloNoSend);
    T(tag('两人以上：输入框可用，有快捷短语'), !r.solo2 && r.html2.includes('data-cx="send"') && !/id="cxIn" disabled/.test(r.html2) && r.html2.includes('cx-quick'));
    T(tag('入口：聊天室存在（只有 1 人批准也显示）；没聊天室且不足 2 人不显示'), r.btn.includes('data-cx="game"') && r.btnNone === '', [r.btn.slice(0, 60), r.btnNone]);
    T(tag('本机导出不含系统行（无空正文）'), r.expSys === 0 && r.exp.includes('周六见'), r.exp);
    T(tag('开着的聊天室：只剩一人变化时 cxPatch 返回 false 并重画成置灰'), r.patch === false && r.domDisabled, [r.patch, r.patchSolo, r.domDisabled]);
  }
  T('无页面报错', errs.length === 0, errs); await b.close();
  console.log(`chat_sys: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
