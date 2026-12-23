/* ===================== 时刻：队列 + 仪式卡（游戏化 P1c，docs/design/美好时刻_游戏化方案.md §4、§5.1）=====================
 * 服务器判定（user_moments），前台只管呈现：登记表 MOM_REG 一类一行；一次打开最多 1 个仪式（L2/L3）或 1 张轻卡（L1），
 *   优先级 善意 > 相遇 > 起步 > 贡献 > 足迹；同一天的其余项收进同一张卡底部「还有：…」，其余下次打开再放。
 * 忙（开着弹层 / 正在打字 / 深链落地 / 页面不可见）就让路。看过记在服务器；写失败本机先记着，下次补发。
 * 开关 NBQ_MOMENTS_ON：测试库预览站默认开、正式站默认关；本机 nbq_ff_moments=1/0；后台 off_moments 远程熄灭（照记数据、不弹）。 */
const NBQ_MOMENTS_ON=nbqFF('NBQ_MOMENTS_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_moments');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const MOM={list:[],ok:false,done:false,t:0,net:null};   // net：测试可换掉接口层
const momNet=()=>MOM.net||(typeof NBQ_NET!=='undefined'?NBQ_NET:null);
const MOM_THEME={kind:['善意',0],meet:['相遇',1],start:['起步',2],give:['贡献',3],trail:['足迹',4]};
const momAt=d=>d&&d.venue?' · '+d.venue:'';
// kind → (m) => {lv, th, o, t 大字, s 一句话, b 覆盖的徽章}
const MOM_REG={
  recap:m=>m.key==='kind'?{lv:2,th:'kind',o:{n:m.data.n},t:'这段时间大家记住的你',s:`${m.data.n} 位球友给你留过好印象`}
    :{lv:2,th:'trail',o:{size:2},t:'一路走来',s:`打过 ${m.data.games} 场球，遇到了 ${m.data.mates} 位球友`},
  kind_first:()=>({lv:2,th:'kind',o:{n:1},t:'有球友说，和你打球很舒服',s:'这份好意不署名，是给你的',b:['first_kind']}),
  kind_batch:m=>({lv:1,th:'kind',t:`又有 ${m.data.n} 位球友记住了你的好`,s:'谢谢你让大家打得开心'}),
  kind_n:m=>{const n=+m.data.n;return{lv:n>=30?3:2,th:'kind',o:{n},t:`${n} 个人，记得你的好`,s:'和你打球，是件舒服的事',b:n===30?['kudos']:undefined}},
  trait:m=>({lv:2,th:'kind',o:{n:5},t:m.key==='newbie'?'新朋友因为你没那么紧张':'大家都说你友善',s:'至少 5 位球友这么说',b:[m.key==='newbie'?'newbie_friend':'warm']}),
  first_game:m=>({lv:2,th:'start',t:'你在南伴球的第一场',s:'欢迎，球场见'+momAt(m.data),b:['first']}),
  accepted:m=>({lv:1,th:'start',t:'有人在球场等你',s:'第一次被接受'+momAt(m.data)}),
  games:m=>{const n=+m.data.n||+m.key,size=n>=100?4:n>=50?3:n>=10?2:1;
    return{lv:n>=100?3:n===25?1:2,th:'trail',o:{size,n},t:n===100?'一百场':`第 ${n} 场`,s:n>=10?`这一路遇到了 ${m.data.mates} 位球友`:'球场开始认得你了',b:{5:['five'],10:['ten'],50:['fifty'],100:['hundred']}[n]}},
  first_host:()=>({lv:2,th:'meet',t:'因为你，这场球打成了',s:'第一次组局成功',b:['first_host']}),
  host10:()=>({lv:2,th:'give',t:'十次，是你先开口',s:'组织了 10 场球',b:['host10']}),
  night:()=>({lv:2,th:'trail',o:{size:1},t:'夜场常客',s:'灯亮起来的那几场，你都在',b:['night']}),
  early:()=>({lv:2,th:'trail',o:{size:1},t:'早场球友',s:'天还没亮透的那几场，你都在',b:['early']}),
  surface:()=>({lv:2,th:'trail',o:{size:1},t:'三种场地',s:'硬地、红土、草地都有你的脚印',b:['surface']}),
  explorer:()=>({lv:2,th:'trail',o:{size:1},t:'探了 5 个球场',s:'这座城市的球场，你认得越来越多',b:['explorer']}),
  streak:()=>({lv:2,th:'trail',o:{size:1},t:'连着四周见到你',s:'球场记得这个月的你',b:['streak']}),
  partner:m=>{const n=+m.data.n;return{lv:n>=10?2:1,th:'meet',t:`和 ${m.data.name} 的第 ${n} 场`,s:n>=10?'有个固定的球伴了':'越打越熟了',b:n>=10?['partner']:undefined}},
  buddy:m=>({lv:2,th:'meet',t:'你们现在是球友了',s:`和 ${m.data.name}`}),
  pin:m=>({lv:2,th:'give',t:m.data.layer==='wall'?'你标的这面墙，上地图了':'你标的这处，上地图了',s:(m.data.name||m.data.suburb||'后来的球友能找到它'),b:['first_pin']}),
  mapper:()=>({lv:2,th:'give',t:'这张地图，有一角是你画的',s:'你标的 5 个点都通过了',b:['mapper']}),
  pin_post:m=>({lv:1,th:'give',t:'有球友在你标的点打过了',s:m.data.name||m.data.suburb||''}),
  anniv:m=>({lv:2,th:'trail',o:{size:2},t:`和南伴球一起 ${m.data.n} 年了`,s:+m.data.games?`打过 ${m.data.games} 场球，遇到了 ${m.data.mates} 位球友`:'球场一直给你留着位置'}),
  surprise:m=>String(m.key).startsWith('ao')?{lv:1,th:'start',t:'澳网那几天，你也在场上',s:'看球的日子里，自己也打了一场'+momAt(m.data)}
    :{lv:1,th:'start',t:'新年第一场',s:'新的一年，从球场开始'+momAt(m.data)},
  level:m=>{const i=Math.max(0,Math.min(JOURNEY.length-1,(+m.data.level||1)-1)),j=JOURNEY[i];return{lv:i>=4?3:2,th:'trail',o:{size:i>=4?4:2},t:`Lv${i+1} ${j.n}`,s:j.d}}};
const momKey=()=>'nbq_mom_seen_'+(ME?ME.id:'');
function momPending(){try{const a=JSON.parse(localStorage.getItem(momKey())||'[]');return Array.isArray(a)?a:[]}catch(_){return[]}}
function momStore(a){try{a.length?localStorage.setItem(momKey(),JSON.stringify(a.slice(-100))):localStorage.removeItem(momKey())}catch(_){}}
async function momFlush(){const ids=momPending();const net=momNet();if(!ids.length||!net)return;
  try{const r=await net.post('/api/me/moments/seen',{ids});if(r.ok)momStore(momPending().filter(i=>!ids.includes(i)))}catch(_){}}
function momSeen(ids){const at=new Date().toISOString();MOM.list.forEach(m=>{if(ids.includes(m.id))m.seen_at=m.seen_at||at});momStore([...new Set([...momPending(),...ids])]);return momFlush()}
// 纯函数：从清单里挑这次放哪个 → {m, v, more:[…同一天的其余]} 或 null
function momPick(list,skip=[]){const c=list.filter(m=>!m.seen_at&&!skip.includes(m.id)&&MOM_REG[m.kind]).map(m=>({m,v:MOM_REG[m.kind](m)}));
  if(!c.length)return null;const day=x=>String(x.m.happened_at).slice(0,10),rank=x=>MOM_THEME[x.v.th][1];
  const big=c.filter(x=>x.v.lv>=2).sort((a,b)=>rank(a)-rank(b)||b.v.lv-a.v.lv||String(b.m.happened_at).localeCompare(String(a.m.happened_at)));
  if(!big.length){const s=c.sort((a,b)=>rank(a)-rank(b))[0];return{...s,more:[]}}
  const top=big[0];return{...top,more:c.filter(x=>x!==top&&day(x)===day(top))}}
const momTrack=(ev,p)=>{typeof track==='function'&&track(ev,p)};
/* L0 第一次发出申请 / 加入 / 发起球局：原地一颗小球跳一下（方案 §5，不挡操作、0.8 秒内走完），一生一次（本机记）。
   判断在写服务器之前做：库里没有算数的场次、本机也没有任何我的报名记录。 */
const momFirstKey=()=>'nbq_mom_first_'+(ME?ME.id:'');
function momIsFirst(){if(!NBQ_MOMENTS_ON||!ME)return false;try{if(localStorage.getItem(momFirstKey()))return false}catch(_){return false}
  return !PARTS.some(p=>p.user_id===ME.id)&&!GAMES.some(g=>g.host_id===ME.id)&&!stats(ME.id).played}
function momFirst(){try{localStorage.setItem(momFirstKey(),'1')}catch(_){}
  document.body.insertAdjacentHTML('beforeend','<div class="momfirst" id="momFirst" aria-live="polite"><i></i>迈出来了</div>');const e=document.body.lastElementChild;setTimeout(()=>e.remove(),800)}
const _momWrite=nbqWrite;nbqWrite=async function(key,call,opt){const first=/^(apply|join|create)/.test(key)&&momIsFirst();const d=await _momWrite(key,call,opt);if(first&&d)momFirst();return d};
function momClose(){const e=document.getElementById('momFx');if(e){e._fx&&e._fx.stop();e.remove()}const t=document.getElementById('momTip');t&&t.remove();const f=document.getElementById('momFirst');f&&f.remove()}
function momShow(p){momClose();const v=p.v;MOM.at=Date.now();momTrack('moment_show',{kind:p.m.kind,lv:v.lv});
  if(v.lv<2){document.body.insertAdjacentHTML('beforeend',`<button id="momTip" class="momtip" data-mom="tip"><b>${esc(v.t)}</b><span>${esc(v.s)}</span></button>`);setTimeout(()=>{const t=document.getElementById('momTip');t&&t.remove()},3200);return}
  document.body.insertAdjacentHTML('beforeend',`<div id="momFx" class="bfx mom" data-mom="bg" role="dialog" aria-label="${esc(v.t)}"><div class="bfx-c"><div class="mom-stage"></div>
    <div class="bfx-k">${MOM_THEME[v.th][0]}</div><div class="bfx-n">${esc(v.t)}</div><div class="bfx-d">${esc(v.s)}</div>
    ${p.more.length?`<div class="bfx-m">还有：${p.more.map(x=>esc(x.v.t)).join(' · ')}</div>`:''}
    <div class="bfx-b"><button class="bfx-p" data-mom="close">收下了</button></div></div></div>`);
  const e=document.getElementById('momFx');requestAnimationFrame(()=>e.classList.add('on'));e._fx=nbqFx.play(v.th,e.querySelector('.mom-stage'),v.o||{})}
const momBusy=()=>bdgBusy()||!!document.querySelector('#momFx,#momHist')||/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'');
function momAuto(){if(!NBQ_MOMENTS_ON||!MOM.ok||!ME||MOM.done||momBusy()||!momPick(MOM.list,momPending()))return;
  clearTimeout(MOM.t);MOM.t=setTimeout(()=>{if(!ME||MOM.done||momBusy())return;const p=momPick(MOM.list,momPending());if(!p)return;MOM.done=true;momShow(p);
    if(p.v.lv<2)momSeen([p.m.id])},700)}
// 已经由时刻接管的徽章：不再单独弹（记录照记、标记已看）
function momCover(){const codes=new Set();MOM.list.forEach(m=>{const v=MOM_REG[m.kind]&&MOM_REG[m.kind](m);(v&&v.b||[]).forEach(c=>codes.add(c))});
  const mine=BDG[ME.id]||{};bdgPending().filter(c=>codes.has(c)).forEach(c=>{mine[c].seen=true;bdgSeenAdd(ME.id,c);bdgSync(null,[c])});
  if(LVREC[ME.id]&&MOM.list.some(m=>m.kind==='level'))LVREC[ME.id].seen=true}
function nbqMomentsIn(rows){if(!NBQ_MOMENTS_ON||!Array.isArray(rows))return;MOM.list=rows;MOM.ok=true;momFlush()}
function momClear(){clearTimeout(MOM.t);momClose();MOM.list=[];MOM.ok=false;MOM.done=false}
const _momBdgAuto=bdgAuto;bdgAuto=function(){if(!NBQ_MOMENTS_ON||!MOM.ok||!ME)return _momBdgAuto();momCover();if(document.getElementById('momFx'))return;
  if(momPick(MOM.list,momPending())&&!MOM.done)return momAuto();return _momBdgAuto()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-mom]');if(!b)return;const k=b.dataset.mom;if(k==='bg'&&e.target!==b)return;e.stopPropagation();
  if(k==='tip'){b.remove();return}
  const p=momPick(MOM.list,momPending());momClose();if(p)momTrack('moment_close',{kind:p.m.kind,ms:Date.now()-(MOM.at||Date.now())});if(p)momSeen([p.m.id,...p.more.map(x=>x.m.id)])},true);
