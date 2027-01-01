const blockedPair=(a,b)=>!!(a&&b&&((USERS[a]&&USERS[a].blocked.has(b))||(USERS[b]&&USERS[b].blocked.has(a))));
/* 开打后 30 分钟内仍可申请 / 加入（11-04）：和数据库 nbq_join_checks、发送程序 LATE_JOIN_MS 一致 */
const LATE_JOIN=30*6e4,LATE_KINDS=['request','joined','approved','rejected','expired','full','player_left','removed'];
/* 开打后才申请：多问一句「我大概多久能到」（发起人据此决定接不接受，11-04） */
let APPLY_ETA=0;
const etaChips=c=>c.start<=NOW?`<div class="lab">我大概多久能到 <span>必选</span></div><div class="qchips etas">${[10,20,30].map(m=>`<button data-eta="${m}">${m} 分钟</button>`).join('')}</div>`:'';
const etaLine=p=>p&&p.eta_min?`<div class="pm eta">🚶 预计 ${p.eta_min} 分钟到（约 ${hm(new Date(p.created_at+p.eta_min*6e4))}）</div>`:'';
const etaOf=n=>{const p=PARTS.find(x=>x.game_id===n.game_id&&x.user_id===n.from);return p&&p.eta_min?` · 预计 ${p.eta_min} 分钟到`:''};
const lateNote=c=>c.lateOpen&&!c.isHost&&!c.mine?`<div class="cap" style="text-align:center;margin-bottom:8px">已开打 · ${hm(new Date(+c.start+LATE_JOIN))} 前还能${NBQ_QUICKJOIN_ON?'':'申请'}加入</div>`:'';
// 「留个时间」约成的局，球场还没订时（说明仍是这句占位话，改了球场库里自动清掉）：各处场名显示「场地待定」
const GAME_TBD='场地两人商量着定';
const gameVen=g=>g.note===GAME_TBD&&VEN[g.venue_id]?{...VEN[g.venue_id],short:'场地待定',name:'场地待定',suburb:'还没订场',address:'',tbd:true}:VEN[g.venue_id];
function V(g){const v=gameVen(g),start=new Date(g.starts_at),end=new Date(+start+g.duration_min*6e4),ps=PARTS.filter(p=>p.game_id===g.id);
  const appr=ps.filter(p=>p.status==='approved').sort((a,b)=>(a.role==='host'?-1:0)-(b.role==='host'?-1:0)),pend=ps.filter(p=>p.status==='pending'&&!blockedPair(g.host_id,p.user_id)),mineP=ME?ps.find(p=>p.user_id===ME.id&&p.status!=='withdrawn'&&p.status!=='left'):null;
  return {...g,v,start,end,appr,pend,hold:Array(g.filled||0).fill(0),spots:g.capacity-appr.length-(g.filled||0),dist:km(LOC,v),mine:mineP?mineP.status:null,mineP,isHost:!!ME&&g.host_id===ME.id,host:U(g.host_id),past:end<NOW,lateOpen:start<=NOW&&+start+LATE_JOIN>NOW&&end>=NOW}}
// 分享文案用：已取消 / 已结束的局不再写「缺 N 位」（#316）
const gClosed=c=>c.status==='cancelled'?'已取消':(c.past||c.status==='completed')?'已结束':'';
function stateOf(c){if(c.status==='cancelled')return'cancelled';if(c.past||c.status==='completed')return'past';if(c.isHost)return'host';
  if(['pending','approved','rejected','held','invited'].includes(c.mine))return c.mine;return c.spots<=0?'full':'open'}
const lvl=c=>c.ntrp_min<=UTR_MIN&&c.ntrp_max>=UTR_MAX?'不限':c.ntrp_min===c.ntrp_max?f1(c.ntrp_min):f1(c.ntrp_min)+'–'+f1(c.ntrp_max);
const PILL={held:['保留中','p-amber'],invited:['受邀','p-amber'],host:['我发起','p-host'],approved:['已加入','p-green'],pending:['待确认','p-amber'],rejected:['没排上','p-gray'],full:['已满','p-gray'],cancelled:['已取消','p-red'],past:['已结束','p-done']};
const pill=c=>{const s=stateOf(c);if(s==='open')return `<span class="pill ${c.spots===1?'p-lime':'p-green'}">缺 ${c.spots} 位</span>`;
  if(s==='host'&&c.pend.length)return `<span class="pill p-amber">${c.pend.length} 个申请</span>`;const p=PILL[s];return `<span class="pill ${p[1]}">${p[0]}</span>`};
