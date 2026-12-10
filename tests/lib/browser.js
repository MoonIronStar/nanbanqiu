/* 用哪个浏览器跑测试（preload 和 run_all 共用）。
 * 没设 NBQ_CHROMIUM、CI 路径也不存在的 Mac → 用系统 Chrome；否则 Playwright 自带的没装时整批浏览器测试 0 秒假红（12-06、12-11）。 */
const fs = require('fs');
const DEFAULT = '/opt/pw-browsers/chromium';
const MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
function chromiumPath(env = process.env, platform = process.platform, exists = fs.existsSync) {
  if (env.NBQ_CHROMIUM) return env.NBQ_CHROMIUM;
  return !exists(DEFAULT) && platform === 'darwin' && exists(MAC) ? MAC : DEFAULT;
}
module.exports = { chromiumPath, DEFAULT, MAC };
