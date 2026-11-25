/* ============================== 路由 ============================== */
function route(){if(anRoute())return;const m=location.hash.match(/#\/g\/(\w+)/)||location.pathname.match(/\/g\/(\w+)/);UI.landing=m?m[1]:null;render()}
seed();nbqBoot();if(/MicroMessenger/i.test(navigator.userAgent))document.body.classList.add('is-wechat');route();
// 正式站 / 测试库（真实数据）不出现左下角「▶ 演示」：演示面板会把身份改成假用户 Jason / Han，真实访客点到会弄乱本机状态（11-24）。地址带 ?demo=1 仍可打开，给所有者演示用
if(typeof NBQ_REAL!=='undefined'&&NBQ_REAL&&!/[?&]demo=1(&|$)/.test(location.search)){const d=document.querySelector('.demo-btn');if(d)d.remove()}
