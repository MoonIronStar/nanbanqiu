// 自动化浏览器 / 爬虫识别（只看 User-Agent）：这类流量上报的埋点不入库，免得冒烟测试、CI、爬虫灌进后台「未登录访客」。
// 11-27 实查：正式站近 24 小时 271 个未登录设备里 268 个是电脑端、会话事件数几乎一模一样，和每次部署的冒烟测试（Playwright 无头浏览器）同步。
// 只用在 /api/events 且仅限 Pages / Workers 入口（deps.dropAutomation）；本机测试服务器不设，所以浏览器测试里的埋点仍然正常入库。
// 宁可漏判也不误伤真人：真实手机 / 电脑浏览器、微信内置浏览器的 UA 都不含这些词。空 UA 不算自动化（部分隐私设置会去掉 UA）。
export const AUTOMATION_UA = /headless|phantomjs|lighthouse|puppeteer|playwright|selenium|webdriver|crawl|spider|slurp|[a-z]bot\b|\bbot\b/i;
export const isAutomationUa = ua => typeof ua === 'string' && ua.length > 0 && AUTOMATION_UA.test(ua);
