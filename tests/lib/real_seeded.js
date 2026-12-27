// 页面开在真实模式（nanbanqiu.app，接口和登录都是假的，见 side_net_mock.js），球局 / 球友 / 聊天用页面自带的演示数据填。
// 给「只验页面行为、数据随便」的测试用（#1339 演示模式棘轮）：走的是真实模式的代码分支；后台重读球局会把填进去的数据清掉，这里关掉。
const path = require('path');
const M = require('./side_net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');

async function openSeeded(pg, web) {
  await M.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
  // 启动时读到球场库会整个换掉页面自带的演示球场，演示球局就没有球场了：让这一读失败
  await pg.route('https://nanbanqiu.app/api/venues*', r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"db_unavailable"}' }));
  // 放一份假的登录态：没有它，演示身份一调要登录的接口就会被判成「登录已失效」退出
  await pg.addInitScript(() => localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: 4e9, uid: 'sb-1', phone: '61412345678' })));
  await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
  await pg.evaluate(() => {
    window.nbqRefresh = window.nbqFresh = async () => false;
    seed(); seedChat(); typeof closeSheet === 'function' && closeSheet(); setWho('jason', true); ME.pact_at = ME.pact_at || new Date().toISOString(); typeof closeSheet === 'function' && closeSheet(); render();
  });
  await pg.settle(400);
}
module.exports = { openSeeded };
