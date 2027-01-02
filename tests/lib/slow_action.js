// #1212 B2：记「没写超时、却超过 5 秒」的页面 / 定位器动作。只记录，不改行为；一周后看数据再决定默认动作超时能不能缩到约 5 秒。
const os = require('os');
const SLOW = [], SEEN = new WeakSet();
// 定位器记它自己的选择器（args[0] 是输入的值）；页面方法记第一个参数（选择器）
const label = (self, a) => { const s = String(self); return (s.startsWith('[object') ? (typeof a === 'string' ? a : '') : s).replace(/\s+/g, ' ').slice(0, 80) };
function watchSlow(obj, names, clock = Date.now) {
  if (SEEN.has(obj)) return; SEEN.add(obj);
  for (const name of names) {
    const orig = obj[name]; if (typeof orig !== 'function') continue;
    obj[name] = async function (...args) {
      if (args.some(a => a && typeof a === 'object' && 'timeout' in a)) return orig.apply(this, args);
      const t0 = clock();
      try { return await orig.apply(this, args) }
      finally { const ms = clock() - t0; if (ms > 5000) SLOW.push(`${name} ${(ms / 1000).toFixed(1)}s ${label(this, args[0])}`) }
    };
  }
}
// #1280：浏览器自己卡住（起浏览器 / 开上下文 / 开页面一直不返回）时，测试被 run_all 超时杀掉、日志只剩「超时」一行，看不出停在哪。
// 超过 ms 还没回来就往 stderr 写一行（带机器负载），之后每过 ms 再写一次；只记录，不改行为。
function watchHang(name, p, ms = +process.env.NBQ_HANG_MS || 60000) {
  const t0 = Date.now(), t = setInterval(() => process.stderr.write(`[hang] ${name} ${((Date.now() - t0) / 1000).toFixed(0)}s 未返回（负载 ${os.loadavg()[0].toFixed(0)}）\n`), ms);
  t.unref(); return p.finally(() => clearInterval(t));
}
process.on('exit', () => { for (const s of SLOW) console.log('[slow-action] ' + s) });
module.exports = { watchSlow, watchHang, SLOW };
