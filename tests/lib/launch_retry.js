/* 本机 Mac 偶发：launch 成功，但这个浏览器的第一个 newContext 永远不回，整个测试挂到超时（#1676 时查到，venue_pick 表现最明显）。
 * 实测（12-24，Playwright 1.63）：系统 Chrome 159 与自带 Chromium 1243 都会；卡住的浏览器再开 context 也不回、close 也不回；重新 launch 就好。
 * 做法：launch 后探一次 newContext（开完就关），超时就丢掉换一个，最多 3 次。CI / Linux 没见过，不探。 */
const needsProbe = (env = process.env, platform = process.platform) => platform === 'darwin' && !env.CI;
async function launchAlive(launch, { timeout = 10000, tries = 3, warn = m => console.error(m), watch = p => p } = {}) {
  for (let i = 1; ; i++) {
    const br = await launch();
    let timer;
    const probe = watch(br.newContext()).then(async c => { if (c && c.close) await c.close(); return true });
    const alive = await Promise.race([probe, new Promise(r => { timer = setTimeout(() => r(false), timeout) })]).finally(() => clearTimeout(timer));
    if (alive) return br;
    probe.catch(() => { });
    br.close().catch(() => { });   // 卡住的浏览器 close 也不回：不等它，进程退出时 Playwright 会收掉
    if (i >= tries) throw new Error(`浏览器连着 ${tries} 次卡在 newContext（launch 之后没有回应）`);
    warn(`浏览器卡在 newContext（超过 ${timeout / 1000} 秒），换一个重开（第 ${i} 次）`);
  }
}
module.exports = { launchAlive, needsProbe };
