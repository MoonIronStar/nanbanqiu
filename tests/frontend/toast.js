// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 提示条 toast（两端共用一份）：无障碍角色、停留时长、重复触发只留一条、构建产物里只有一份定义
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});let bad=0;const T=(n,ok,x)=>{if(!ok){bad++;console.log('FAIL',n,x===undefined?'':JSON.stringify(x))}};
for(const p of ['PWA','Web']){const W=p==='Web',ctx=await b.newContext({viewport:W?{width:1360,height:860}:{width:390,height:844}});
 const pg=await ctx.newPage(),errs=[];pg.on('pageerror',x=>errs.push(x.message));await pg.goto('file:///mnt/user-data/outputs/南伴球_'+p+'.html');await pg.settle(800);
 const R=await pg.evaluate(()=>{const t=document.querySelector('#toast'),q=()=>[t.getAttribute('role'),t.classList.contains('show'),t.textContent];const o={};
  o.live=[t.getAttribute('aria-live'),t.getAttribute('aria-atomic')];
  o.ms=[toastMs('短'),toastMs('x'.repeat(20)),toastMs('x'.repeat(60)),toastMs('x'.repeat(999))];o.own=[toastMs('短',{ms:6000}),toastMs('短',{ms:99999}),toastMs('短',{ms:0}),toastMs('短',{})];
  toast('第一条');toast('第二条');o.two=q();
  toast('出错了',{kind:'err'});o.err=q();toast('好了');o.back=q();
  o.defs=document.documentElement.innerHTML.split('function toast(').length-1;return o});
 T(p+' 单条指定停留时间：{ms:6000}=6 秒，最长 8 秒；没指定 / 0 仍按字数算',R.own[0]===6000&&R.own[1]===8000&&R.own[2]===R.ms[0]&&R.own[3]===R.ms[0],R.own);
 T(p+' aria-live 区域先于内容存在',R.live[0]==='polite'&&R.live[1]==='true',R.live);
 T(p+' 停留 2.3s +每 20 字 0.5s，最长 5s',JSON.stringify(R.ms)==='[2300,2800,3800,5000]',R.ms);
 T(p+' 重复触发只留一条（替换旧的）',R.two[1]&&R.two[2]==='第二条'&&R.two[0]==='status',R.two);
 T(p+' 错误用 role=alert，之后的普通消息回到 status',R.err[0]==='alert'&&R.back[0]==='status',[R.err,R.back]);
 T(p+' 页面里只有一份 toast 定义',R.defs===1,R.defs);
 const hid=await pg.until(()=>pg.evaluate(()=>!document.querySelector('#toast').classList.contains('show')),4000);T(p+' 到时自己收起',hid&&!(await pg.evaluate(()=>document.querySelector('#toast').classList.contains('show'))));
 T(p+' 没有页面报错',!errs.length,errs);await ctx.close()}
console.log(bad?'FAIL toast':'PASS toast');await b.close();process.exit(bad?1:0)})();
