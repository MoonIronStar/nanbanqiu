/* 提示条 toast（两端共用一份，原来 pwa / web 各复制一份）。
 * toast 加一个参数 m：普通消息，role=status（读屏软件礼貌播报）。带第二个参数 {kind:'err'})：错误，role=alert（立即播报）。
 * 停留 = 2.3 秒 + 每多 20 字 +0.5 秒，最长 5 秒；新消息直接替换旧的并重新计时（同时只显示一条）。
 * 元素 #toast 在页面骨架里（aria-live 区域必须先于内容存在），样式各端自己的 .toast / .toast.show。 */
function toastMs(m){return Math.min(5000,2300+Math.floor(String(m).length/20)*500)}
function toast(m,o){const t=$('#toast');if(!t)return;
  t.setAttribute('role',o&&o.kind==='err'?'alert':'status');
  t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),toastMs(m))}
