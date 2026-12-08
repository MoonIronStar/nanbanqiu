/* ===== 组件 ===== */
// 排序：新鲜（刚发的十几分钟一定在上面）+ 热度（网球、回应）× 距离（越远沉得越快）
//   返回对数分：次序与原式 2.2·e^(-age/.25) + e^(-age/5)·热度÷距离 相同，但多老的帖都不会归零并列（取消 24 小时时效，20261208）
const score=x=>{const age=(Date.now()-x.t)/H,heat=Math.log1p(x.b+(x.my?1:0)+2*(x.rn!=null?x.rn:x.r.length)),d=x.km==null?2.5:x.km;
  const a=Math.log(2.2)-age/.25,b=Math.log((1+.45*heat)/(1+d/5))-age/5;return Math.max(a,b)+Math.log1p(Math.exp(-Math.abs(a-b)))};
const F99=n=>n>99?'99+':n;
const ballBtn=(x,big)=>{const n=x.b+(x.my?1:0);return `<button class="ball${big?' big':''}${x.my?' on':''}" data-ball="${x.id}"><span class="bw"><svg viewBox="0 0 100 100"><use href="#${x.my?'ball':'ball0'}"/></svg></span><span class="odo">${n?`<b>${F99(n)}</b>`:''}</span></button>`};
// 列表带图卡片的渲染宽（CSS 宽，给 srcset 的 sizes 用）：手机 = 视口 − 28（卡片左右各 14）；电脑版信息流列最宽 740 − 28 = 712。宁可写宽不写窄（写窄会选到小一档的图而发糊）
const LNSZ='min(712px,calc(100vw - 28px))';
// 我的相册 3 列方格：手机 = (视口 − 左右 14×2 − 列间 3×2)/3；电脑版信息流最宽 740，格子最宽约 235，取 240
const ALSZ='min(240px,calc((100vw - 34px)/3))';
const lineHTML=(x,o={})=>{const last=x.r[x.r.length-1],pt=isPt(x.pic),rp=!pt&&x.pic&&x.pic.ph&&x.pic.w>0&&x.pic.h>0?Math.min(1.6,Math.max(1.2,x.pic.w/x.pic.h)).toFixed(2):'';
  return `<div class="it${x.pic?' itp':' itt'}"><div class="ln${x.pic?' pc':''}${pt?' pt':''}${rp?' lnar':''}" data-ln="${x.id}" style="--a:${alpha(x.t).toFixed(2)}${rp?';--ar:'+rp:''}">${x.pic?`<div class="bg">${PIC(x.pic,'band',x.tone,{sz:LNSZ,lazy:o.lazy})}</div>${x.topic?`<span class="flr" data-topic="${x.topic}">#${esc(TOPICS[x.topic].t)} · No.${x.floor}</span>`:''}`:''}
  ${!x.pic&&CIC(x)?`<span class="cic">${ic(CIC(x),'')}</span>`:''}<div class="bd">${x.topic&&!x.pic?`<span class="tpl tpt" data-topic="${x.topic}">#${esc(TOPICS[x.topic].t)} · No.${x.floor}</span>`:''}<div class="t"><span class="tx">${chars(x.x)}</span></div>
  ${last?`<div class="rp" data-cmt="${x.id}"><b>${esc(RU(last,x).n)}</b>${last.op?'<em>作者</em>':''}<span class="tx">${chars(last.x)}</span></div>`:''}
  <div class="m">${av(U(x),16)}${unb(U(x))}<i>·</i>${!o.court&&x.w?(x.area?`<span class="pl ar">${esc(x.w)} 附近</span>`:`<span class="pl${o.my&&o.my.includes(x.w)?' mc':''}" data-court="${esc(x.w)}">${esc(x.w)}</span>`)+'<i>·</i>':''}<span>${o.court?hm(x.t):ago(x.t)}</span><span class="sp"></span>${(x.rn!=null?x.rn:x.r.length)?`<span class="cnt" data-cmt="${x.id}">${ic('bub','')}<span class="n">${F99(x.rn!=null?x.rn:x.r.length)}</span></span>`:''}${ballBtn(x)}</div></div></div></div>`};
const replyHTML=(r,x)=>{const u=RU(r,x);return `<div class="rr${r.me?' me':''}" data-rto="${r.me?'':esc(u.n)}">${av(u,28)}<div class="rb"><div class="rn">${unb(u)}${r.op?'<em>作者</em>':''}${r.me?'<em class="me">我</em>':''}<small>${ago(r.t)}</small></div><div class="rt">${r.to?`<span class="to">回复 ${esc(r.to)}：</span>`:''}<span class="tx">${chars(r.x)}</span></div></div></div>`};
// 剩余时间：一个会走的小圆圈，按住才显示文字
const lifeRing=t=>{const rem=Math.max(0,24*H-(Date.now()-t)),p=rem/(24*H),txt=rem>=H?`还会公开 ${Math.floor(rem/H)} 小时`:`还会公开 ${Math.max(1,Math.floor(rem/M))} 分钟`;
  return `<span class="lr" data-tip="${txt}"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.2" class="r0"/><circle cx="8" cy="8" r="6.2" class="r1" style="stroke-dashoffset:${(38.96*(1-p)).toFixed(2)}"/></svg></span>`};
const life=t=>{const rem=Math.max(0,24*H-(Date.now()-t));return {txt:rem>=H?`还剩 ${Math.floor(rem/H)} 小时`:`还剩 ${Math.max(1,Math.floor(rem/M))} 分钟`,p:rem/(24*H)}};

