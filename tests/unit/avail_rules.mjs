// 「留个时间」的规则（Issue #1676）：时段、现成局优先、时间收成一句话。源码在空沙盒里载入（全是纯函数）
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const DIR=process.argv.slice(2).find(a=>!a.startsWith('--'))||process.cwd();
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(DIR,'src/shared/script/0623-留个时间_规则.js'),'utf8')+';globalThis.X={nbqAvailFit,nbqAvailKey,nbqAvailPartOf,nbqAvailOpenAt,NBQ_AVAIL_PARTS,nbqAvailSummary,nbqAvailMeet,nbqAvailPreset}',ctx);
const {nbqAvailFit:FIT,nbqAvailKey:KEY,nbqAvailPartOf:PART,nbqAvailOpenAt:OPEN,NBQ_AVAIL_PARTS:PARTS}=ctx.X;
let pass=0,fail=0;const T=(n,a,b)=>{const ok=a===b;ok?pass++:fail++;if(!ok)console.log('FAIL',n,a,'≠',b)};
// 时段
T('钟点落段',[5,6,8,9,11,12,16,17,18,19,21,22].map(PART).join(),[null,0,0,1,1,2,2,3,3,4,4,null].join());
T('离结束 1 小时内不能选',OPEN(36e5,0),false);T('还有 1 小时以上能选',OPEN(36e5+1,0),true);
T('时段表和库一致',PARTS.map(p=>p[2]).join(),'06:00,09:00,14:00,17:30,19:30');
// 现成局优先
const now=0,H=36e5,me={ntrp:4,gender:'m'};
const G=o=>({id:'g',visibility:'public',status:'open',isHost:false,mine:null,spots:1,start:new Date(48*H),ntrp_min:3,ntrp_max:5,tags:[],...o});
const day=()=>'d',hour=()=>14,keys=new Set([KEY('d',2)]),fit=(o,m=me,k=keys)=>FIT([G(o)],k,m,now,day,hour)?.id||null;
T('现成局：合适的给出来',fit({}),'g');
for(const [n,o] of [['私人局',{visibility:'private'}],['满了',{spots:0}],['已取消',{status:'cancelled'}],['我发起的',{isHost:true}],['我已在里面',{mine:'approved'}],['马上开打',{start:new Date(H/2)}],['水平不合',{ntrp_min:5,ntrp_max:6}],['女生局',{tags:['women']}]])T('现成局不给：'+n,fit(o),null);
T('时间没选到不给',fit({},me,new Set([KEY('d',1)])),null);T('没登录不给',fit({},null),null);
T('取最早的一局',FIT([G({id:'late',start:new Date(50*H)}),G({id:'soon'})],keys,me,now,day,hour).id,'soon');
const meet={on:true,deep:false,ready:true,storage:true,asked:false,marked:false,hasGame:false,otherPrompt:false,openSlots:true},W=o=>ctx.X.nbqAvailMeet({...meet,...o});
T('偶遇：基线出现',W({}),'show');T('偶遇：缺输入不出',ctx.X.nbqAvailMeet({}),'off');
for(const [o,r] of [[{deep:true},'deep'],[{ready:false},'unknown'],[{storage:false},'no_storage'],[{asked:true},'asked'],[{marked:true},'marked'],[{hasGame:true},'has_game'],[{otherPrompt:true},'other_prompt'],[{openSlots:false},'no_slot']])T('偶遇：'+r,W(o),r);
const week=Array.from({length:7},(_,i)=>({day:'d'+i,dow:i})),PRE=(id,can=()=>true)=>ctx.X.nbqAvailPreset(id,week,can);
T('下班以后：周一至周五的傍晚和晚上',PRE('after').join(),[1,2,3,4,5].flatMap(i=>[KEY('d'+i,3),KEY('d'+i,4)]).join());
T('周末白天：周六日 9–17 点',PRE('weekend').join(),[0,6].flatMap(i=>[1,2].map(p=>KEY('d'+i,p))).join());
T('过了的 / 有球局的时段不进',PRE('after',k=>k!==KEY('d1',3)).includes(KEY('d1',3)),false);
const SUM=(ks,sep)=>ctx.X.nbqAvailSummary(ks,d=>'周'+'一二三四五六日'[+d.slice(-2)-1],sep),ks=(days,parts)=>days.flatMap(d=>parts.map(p=>KEY('2027-03-0'+d,p)));
T('摘要：连续几天、同样时段收成一句',SUM(ks([2,3,4,5,6],[3,4])),'周二至周六傍晚后');
T('摘要：不连续就逐个列',SUM(ks([2,4],[4]),' · '),'周二、周四 · 晚上');
T('摘要：不连续且超过 3 天只说天数',SUM(ks([1,2,4,6],[1])),'4 天上午');
T('摘要：各天时段不同',SUM([...ks([1],[0]),...ks([2],[2])]),'周一、周二多个时段');
T('摘要：没有时间',SUM([]),'');
console.log(`avail_rules: ${pass} passed, ${fail} failed`);process.exit(fail?1:0);
