// 看球测试用的「服务器」：关注 / 我要去按账号存在 Node 这边（刷新页面还在）；替换页面里的 aoApi。回包形状见 tests/spec/api_spec.md。
module.exports = async ctx => {
  const db = {}, row = u => db[u] || (db[u] = { follows: [], attends: [] });
  await ctx.exposeFunction('__aoSrv', (u, m, path, b) => {
    const r = row(u), w = m === 'PUT' && { '/api/watch/follow': ['follows', 'player'], '/api/watch/attend': ['attends', 'session'] }[path];
    if (w) { r[w[0]] = r[w[0]].filter(k => k !== b[w[1]]); if (b.on) r[w[0]].push(b[w[1]]); return { ok: true, data: {} }; }
    return { ok: true, data: { me: r } };
  });
  return { row, use: p => p.evaluate(() => { aoApi = async (m, path, b) => ME ? window.__aoSrv(ME.id, m, path, b) : { ok: false, code: 'login_required' }; }) };
};
