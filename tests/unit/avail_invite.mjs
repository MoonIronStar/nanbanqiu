// 「留个时间」主动邀请的规则（方案 docs/design/方案_留下时间_出现逻辑_v1.md §4、§13.3）：逛了一圈 / 失望之后 / 打完一场 / 列表尾巴出不出、原因码和先后、
// 邀请预算（7 / 14 / 30 天、累计 3 次）、记忆清洗。源码在空沙盒里载入（纯函数，不碰页面 / 存储 / 时钟）。
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const DIR=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.cwd();
const SRC=fs.readFileSync(path.join(DIR,'src/shared/script/0627-留个时间_邀请规则.js'),'utf8');
const ctx=vm.createContext({});
vm.runInContext(SRC+'\n;globalThis.X={nbqAvailInvite,nbqAvailInviteNext,nbqAvailInviteClean,NBQ_AVINV};',ctx);
const {nbqAvailInvite:INV,nbqAvailInviteNext:NEXT,nbqAvailInviteClean:CLEAN,NBQ_AVINV:K}=ctx.X;
let pass=0,fail=0;const T=(n,a,b)=>{const ok=JSON.stringify(a)===JSON.stringify(b);ok?pass++:fail++;if(!ok)console.log('FAIL',n,JSON.stringify(a),'≠',JSON.stringify(b))};
const D=K.DAY,NOW=Date.UTC(2027,0,5,2,0,0);
const BASE={on:true,ready:true,anon:false,deep:false,busy:false,otherPrompt:false,state:'none',litBefore:false,acctAge:30*D,away:D,hour:12,
  openSlots:10,hasGame:false,dayHasGame:true,dayLit:false,dayOpen:true,browse:{days:3,dwell:K.DWELL,acted:false,idle:K.IDLE}};
const R=(kind,st={},mem={},now=NOW)=>INV(kind,{...BASE,...st,browse:{...BASE.browse,...(st.browse||{})}},mem,now).reason;

// 阈值是方案 §4 / §3.3 定的数（所有者 01-02 看过）；改数要先改方案
T('阈值和方案一致',{GAP:K.GAP,CLOSE1:K.CLOSE1,CLOSE2:K.CLOSE2,CLOSE_MAX:K.CLOSE_MAX,STOP:K.STOP,AFTER:K.AFTER,NEW_ACCT:K.NEW_ACCT/36e5,AWAY:K.AWAY,FROM:K.FROM,TO:K.TO,MIN_SLOTS:K.MIN_SLOTS,DAYS:K.DAYS,DWELL:K.DWELL,IDLE:K.IDLE,DAY:K.DAY},
  {GAP:7,CLOSE1:14,CLOSE2:30,CLOSE_MAX:3,STOP:30,AFTER:14,NEW_ACCT:24,AWAY:14,FROM:7,TO:22.5,MIN_SLOTS:3,DAYS:3,DWELL:20e3,IDLE:1500,DAY:864e5});

// 基线：四个入口都出
for(const k of ['browse','miss','after','tail'])T('基线出现 '+k,R(k),'show');
T('缺输入不出',INV('browse',undefined,undefined,NOW).reason,'off');
T('不认识的入口不出',R('empty'),'off');

// 每个原因码：一条反例（出）已在基线，这里是正例（挡住）
const CASES=[
  ['off',{on:false}],['unknown',{ready:false}],['anon',{anon:true}],['deep',{deep:true}],
  ['lit',{state:'lit'}],['match',{state:'match'}],['wait',{state:'wait'}],['booked',{state:'booked'}],['paused',{state:'paused'}],
  ['away',{away:K.AWAY*D}],['night',{hour:23}],['busy',{busy:true}],['other_prompt',{otherPrompt:true}]];
for(const k of ['browse','miss'])for(const [r,st] of CASES)T(`${k} 挡住：${r}`,R(k,st),r);
const MEM_CASES=[['stopped',{stopAt:NOW-D}],['closed_max',{total:3,closes:0,closedAt:NOW-100*D}],['closed_30d',{closes:2,total:2,closedAt:NOW-20*D}],
  ['closed_14d',{closes:1,total:1,closedAt:NOW-5*D}],['gap_7d',{at:NOW-D}]];
for(const k of ['browse','miss'])for(const [r,m] of MEM_CASES)T(`${k} 预算挡住：${r}`,R(k,{},m),r);
for(const [r,st] of [['new_acct',{acctAge:D-1}],['few_slots',{openSlots:2}],['has_game',{hasGame:true}],['lit_before',{litBefore:true}],['empty_day',{dayHasGame:false}],
  ['not_yet',{browse:{days:2}}],['not_yet',{browse:{dwell:K.DWELL-1}}],['not_yet',{browse:{idle:K.IDLE-1}}],['not_yet',{browse:{acted:true}}]])T('browse 挡住：'+r+' '+JSON.stringify(st),R('browse',st),r);
T('miss 那一段已亮不问',R('miss',{dayLit:true}),'day_lit');T('miss 那天没有能选的时段不问',R('miss',{dayOpen:false}),'no_slot');
T('miss 不看新账号 / 自己有局 / 一周时段数（问的是那一天）',R('miss',{acctAge:0,hasGame:true,openSlots:1}),'show');
T('miss 不看逛了几天',R('miss',{browse:{days:0,dwell:0,idle:0}}),'show');

// 打完一场：在他自己打开的赛后卡里，不受 7 天间隔、夜间、忙碌限制；受停止匹配、关掉、自己的 14 天
T('after 不受 7 天间隔',R('after',{},{at:NOW-D}),'show');T('after 夜里也可以（赛后卡是他自己打开的）',R('after',{hour:23}),'show');
T('after 不看 busy / 别的提示',R('after',{busy:true,otherPrompt:true}),'show');
T('after 14 天一次',R('after',{},{afterAt:NOW-13*D}),'after_14d');T('after 满 14 天又可以',R('after',{},{afterAt:NOW-14*D}),'show');
for(const [r,m] of MEM_CASES.filter(x=>x[0]!=='gap_7d'))T('after 预算挡住：'+r,R('after',{},m),r);
T('after 亮着灯不问',R('after',{state:'lit'}),'lit');T('after 自己有局不问',R('after',{hasGame:true}),'has_game');

// 列表尾巴：是列表内容，不占预算；只有配上 / 等回应 / 约好时不出
T('tail 不看预算',R('tail',{},{total:9,closes:9,closedAt:NOW,at:NOW,stopAt:NOW}),'show');
T('tail 夜里、没登录、忙都照常',R('tail',{hour:3,anon:true,busy:true}),'show');
T('tail 亮着灯照常（变成状态行）',R('tail',{state:'lit'}),'show');
for(const s of ['match','wait','booked'])T('tail 不出：'+s,R('tail',{state:s}),s);
T('tail 没读到不出',R('tail',{ready:false}),'unknown');T('tail 开关关着不出',R('tail',{on:false}),'off');

// 恰好边界（差 1 毫秒两侧）
T('7 天间隔：差 1 毫秒',R('browse',{},{at:NOW-K.GAP*D+1}),'gap_7d');T('7 天间隔：恰好满',R('browse',{},{at:NOW-K.GAP*D}),'show');
T('关掉 1 次：14 天内',R('browse',{},{closes:1,total:1,closedAt:NOW-K.CLOSE1*D+1}),'closed_14d');T('关掉 1 次：满 14 天',R('browse',{},{closes:1,total:1,closedAt:NOW-K.CLOSE1*D}),'show');
T('连续关掉 2 次：30 天内',R('browse',{},{closes:2,total:2,closedAt:NOW-K.CLOSE2*D+1}),'closed_30d');T('连续关掉 2 次：满 30 天',R('browse',{},{closes:2,total:2,closedAt:NOW-K.CLOSE2*D}),'show');
T('累计关掉 2 次还可以',R('browse',{},{closes:0,total:2,closedAt:NOW-100*D}),'show');T('累计关掉 3 次终身不出',R('browse',{},{closes:0,total:3,closedAt:NOW-999*D}),'closed_max');
T('停止匹配：30 天内',R('browse',{},{stopAt:NOW-K.STOP*D+1}),'stopped');T('停止匹配：满 30 天',R('browse',{},{stopAt:NOW-K.STOP*D}),'show');
T('新账号：差 1 毫秒满 24 小时',R('browse',{acctAge:K.NEW_ACCT-1}),'new_acct');T('新账号：恰好 24 小时',R('browse',{acctAge:K.NEW_ACCT}),'show');
T('久未打开：恰好 14 天',R('browse',{away:K.AWAY*D}),'away');T('久未打开：差 1 毫秒',R('browse',{away:K.AWAY*D-1}),'show');
T('早上 7:00 可以',R('browse',{hour:K.FROM}),'show');T('早上 6:59 不出',R('browse',{hour:K.FROM-1/60}),'night');
T('晚上 22:29 可以',R('browse',{hour:K.TO-1/60}),'show');T('晚上 22:30 不出',R('browse',{hour:K.TO}),'night');
T('钟点缺了按夜里（保守）',R('browse',{hour:undefined}),'night');T('账号时长缺了按新账号（保守）',R('browse',{acctAge:undefined}),'new_acct');
T('时段恰好 3 个',R('browse',{openSlots:K.MIN_SLOTS}),'show');T('逛了恰好 3 天 20 秒 1.5 秒',R('browse',{browse:{days:K.DAYS,dwell:K.DWELL,idle:K.IDLE}}),'show');

// 先后：两个原因同时成立，返回前一个
for(const [n,kind,st,m,r] of [['没登录先于从链接进来','browse',{anon:true,deep:true},{},'anon'],['亮着灯先于停止匹配','browse',{state:'lit'},{stopAt:NOW},'lit'],
  ['停止匹配先于累计 3 次','browse',{},{stopAt:NOW,total:3},'stopped'],['累计 3 次先于 30 天','browse',{},{total:3,closes:2,closedAt:NOW},'closed_max'],
  ['30 天先于 14 天','browse',{},{closes:2,total:2,closedAt:NOW},'closed_30d'],['关掉先于 7 天间隔','browse',{},{closes:1,total:1,closedAt:NOW,at:NOW},'closed_14d'],
  ['7 天间隔先于夜里','browse',{hour:3},{at:NOW},'gap_7d'],['久未打开先于夜里','browse',{away:99*D,hour:3},{},'away'],['夜里先于新账号','browse',{hour:3,acctAge:0},{},'night'],
  ['新账号先于点亮过','browse',{acctAge:0,litBefore:true},{},'new_acct'],['还没逛够先于忙','browse',{busy:true,browse:{days:1}},{},'not_yet'],['忙先于别的提示','browse',{busy:true,otherPrompt:true},{},'busy'],
  ['开关先于一切','browse',{on:false,ready:false,anon:true},{total:9},'off'],['没读到先于没登录','miss',{ready:false,anon:true},{},'unknown'],['已亮先于忙','miss',{dayLit:true,busy:true},{},'day_lit']])T('先后：'+n,R(kind,st,m),r);

// 记忆清洗与记事
T('清洗：脏数据归 0',CLEAN({at:'x',closes:-2,total:NaN,closedAt:null,stopAt:{},afterAt:-5},NOW),{at:0,closedAt:0,stopAt:0,afterAt:0,closes:0,total:0});
T('清洗：不是对象',CLEAN('oops',NOW),{at:0,closedAt:0,stopAt:0,afterAt:0,closes:0,total:0});
T('清洗：未来时间按现在算',CLEAN({at:NOW+99*D,closedAt:NOW+1},NOW).at,NOW);
T('清洗：次数取整',CLEAN({closes:1.9,total:2.2},NOW).closes,1);
T('时钟回拨：上次出现记在「未来」也不会马上再出',R('browse',{},{at:NOW+30*D}),'gap_7d');
const m0={closes:1,total:1,closedAt:NOW-D};const m1=NEXT(m0,'dismiss',NOW);
T('关掉：连续和累计各加 1',[m1.closes,m1.total,m1.closedAt],[2,2,NOW]);T('记事不改原来那份',m0.closes,1);
T('点亮：连续关掉清零、累计不变',[NEXT(m1,'lit',NOW).closes,NEXT(m1,'lit',NOW).total],[0,2]);
T('出现：记时间',NEXT({},'shown',NOW).at,NOW);T('停止匹配：记时间',NEXT({},'stop',NOW).stopAt,NOW);T('赛后卡问过：记时间',NEXT({},'after',NOW).afterAt,NOW);
T('不认识的事件：只清洗',NEXT({closes:'2'},'zzz',NOW).closes,2);
T('打完一场不占 7 天间隔（用自己的记录）',NEXT({},'after',NOW).at,0);

// 随机事件序列：任意两次出现间隔 ≥ 7 天；累计关掉 3 次后再也不出；亮着灯时从不出；同一输入同一输出
{let seed=20270102;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  let mem={},t=NOW,lastShow=-Infinity,bad=0,shows=0;
  for(let i=0;i<2000;i++){t+=Math.floor(rnd()*3*D);const st={state:rnd()<.15?'lit':'none',hour:rnd()*24,away:rnd()*20*D,browse:{days:Math.floor(rnd()*6)}},kind=rnd()<.5?'browse':'miss';
    const r1=INV(kind,{...BASE,...st,browse:{...BASE.browse,...st.browse}},mem,t),r2=INV(kind,{...BASE,...st,browse:{...BASE.browse,...st.browse}},mem,t);
    if(JSON.stringify(r1)!==JSON.stringify(r2))bad++;
    if(!r1.show)continue;
    if(st.state==='lit'||t-lastShow<K.GAP*D||CLEAN(mem,t).total>=K.CLOSE_MAX)bad++;
    shows++;lastShow=t;mem=NEXT(mem,'shown',t);const a=rnd();mem=NEXT(mem,a<.6?'dismiss':a<.8?'lit':'none',t)}
  T('随机 2000 步：不变量都成立',bad,0);T('随机 2000 步：确实出现过（不是空跑）',shows>0,true)}

// 纯度：源码里没有存储、时钟、页面、随机数；阈值只在常量表里
const bare=SRC.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'');
for(const w of ['localStorage','sessionStorage','Date','document','window','Math.random','setTimeout','fetch'])T('纯度：不用 '+w,bare.includes(w),false);
T('阈值只在常量表里：规则函数里没有写死的天数',/\b(7|14|30)\s*\*\s*D\b/.test(bare),false);
console.log(`avail_invite: ${pass} passed, ${fail} failed`);process.exit(fail?1:0);
