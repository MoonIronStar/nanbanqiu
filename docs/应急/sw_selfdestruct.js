/* 南伴球「自毁版」Service Worker（#509 应急预案，不进正式构建，只在 sw.js 自身出 bug 时整个替换 /sw.js）
 * 作用：清光全部缓存 → 注销自己 → 让已打开的页面刷新一次，回到「没有 Service Worker」的干净状态。不碰 localStorage / IndexedDB（SW 里本来也摸不到），登录态不丢。
 * 不会死循环：页面每次打开都会重新注册 /sw.js；只有「这一次真的清掉了缓存」才刷新页面，第二次没缓存可清就只注销。
 * 代价：浏览器可能随注册一起作废推送订阅，用户要在应用里重新打开通知（真机演练要确认，见 出事处理手册.md §6「自毁 SW」）。
 * 它只是止血：修好 sw.js 后正常发版覆盖它，别让它一直挂着。
 */
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
    await self.registration.unregister();
    if (!keys.length) return;
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(wins.map(c => c.navigate(c.url).catch(() => { })));
  })());
});
