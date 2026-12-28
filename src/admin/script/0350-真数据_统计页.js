/* =====================================================================
 * 真数据 · 统计页（#27 第 4 步）：概览、球员卡、区域、访问与页面、分享与拉新、手机与电脑、打开方式、球局全流程、打完之后、成长与徽章、场边数据。
 *   数据只来自 GET /admin/api/stats（白名单批量接口，和原型 CARDSRC 同名同口径）；每页按下面的 STP 配置画卡片，不碰模拟数据层。
 *   卡片种类：kpis（一行数字）· table · bars（条形图 + 折叠明细）· heat（星期 × 小时）· funnel · series（每日走势小图）。读不到的卡片单独显示原因，不影响其他卡片。
 *   第一版求「真、全、可读」：图表比原型朴素，口径一致；精细图表以后逐页替换（换的时候只改这页的配置或渲染，不改接口）。
 * ===================================================================== */
const STX={at:{},cache:{},err:{},loading:{},gen:0};
const STX_LBL={segment:'停在哪一步',primary_tap:'点了主按钮',dismissed:'点了暂不',done:'真正完成',users:'活跃球友',anon_visitors:'未登录访客',started:'到点的局',full_at_start:'开打时人齐',rate:'人齐率',left_n:'今天还没开打',filled_n:'已满员',short_n:'还缺人',soon_short:'2 小时内开打还缺人',cancelled_n:'今天取消',pending_n:'等确认的申请',expiring_n:'快过期的申请',unmet_n:'想打没打上',
  member_no:'编号',nickname:'球友',host_ok:'发起成局',played:'打上',apply:'申请',invite:'邀约',impression:'留印象',active_day:'活跃天数',no_show:'爽约',score:'活跃分',short_name:'球场',suburb:'区',games:'球局',applications:'申请',prev_games:'上期球局',full_games:'人齐的局',new_users:'新注册',
  cards:'被看的卡',views:'查看',from_outside:'站外来看',external_landings:'站外打开',kind:'类型',channel:'渠道',shares:'分享',opens:'打开',signups:'带来注册',device:'设备',screen:'页面',visitors:'人数',avg_seconds:'平均停留（秒）',entry:'入口',sessions:'次数',people:'人数',via:'从哪进',
  active_people:'活跃人数',fill_rate:'人齐率',env:'打开方式',inapp_users:'在 App 内打开的人',moved:'换到浏览器',acted:'之后有操作',outcome:'结果',n:'次数',type:'类型',step:'步',name:'步骤',
  posts:'发布',posters:'发布人数',balls:'点网球',replies:'回复',with_photo:'带照片',with_topic:'带话题',with_venue:'带球场',later:'稍后公开',replies_closed:'关闭回复',hides:'被隐藏',hide_topic:'不看这个话题',hide_user:'不看这个人',hide_far:'太远不看',reports:'举报',deleted:'作者删除',photos_blurred:'照片打码',
  topic_id:'话题',title:'话题',interactions:'互动',body:'内容',venue:'球场',author:'作者',has_photo:'有照片',still_public:'还公开',status:'状态',prev_posts:'上期发布',reply_minutes:'平均回复（分钟）',event:'事件',category:'类别',description:'说明',props:'属性',source:'谁上报',replaced_by:'合并到'};
Object.assign(STX_LBL,{prompts:'这次打开出了几个提示',shown:'出现',prompt:'提示',suppressed:'被挡',held:'别的提示正开着',busy:'正在打字或看详情',sys_budget:'这次已问过系统权限',ctx_budget:'这次已出过情境提示',outranked:'让给更要紧的',other:'其他原因'});
Object.assign(STX_LBL,{campaign:'小红书海报（xhs_月日）',applicants:'申请的人',joined:'成局（被接受）的人'});
const STX_SCR={map_wall:'网球墙地图',map_court:'公共网球场地图'};   // 前台新页面（0210 覆盖层登记）的显示名；老页面名走 SCREENS
// 触达监控三张表的列名（只用在这一页，不动别页同名列）
const REACH_LBL={touch:'编号',label:'名称',env:'打开方式',blocked:'该出没出（人）',shown:'出现（人）',primary_tap:'点了主按钮',dismissed:'点了暂不',ignored:'没理会',already:'出现前就已达成',achieved:'真正达成',rate:'达成率',lost:'达成后又失效',reason:'没出的原因',people:'人数',
  kind:'通知类型',created:'应该通知（条）',pushed:'推送已发出',in_app:'只在应用内',emailed:'发了邮件',not_sent:'没发出去',not_sent_why:'没发的原因',acked:'手机确认弹出',clicked:'点了推送',seen:'应用内看过',acted:'做了对应的事',stuck:'卡住没处理',rule:'应发规则',expected:'应该发（条）',missing:'漏发（条）'};
// 「没出的原因」代号 → 人话
const REACH_WHY={gap:'离上次自动弹不到 24 小时',busy:'正在打字 / 看详情',held:'别的提示正开着',sys_budget:'这次已问过系统权限',ctx_budget:'这次已出过情境提示',outranked:'让给更要紧的',other:'其他原因',off:'开关关着',
  deeplink:'从链接 / 通知进来，不打扰',session_budget:'这次打开已经出过一个',first_visit:'第一次来，先不问',push_budget:'已到次数上限或还在冷却',budget:'已到次数上限或还在冷却',push_denied:'系统里拒绝了通知',push_unavailable:'这个环境开不了通知',a2hs_blocked:'放到桌面的频率规则拦下',moment_none:'这个时机不出',
  geo_denied:'系统里拒绝了定位',manual_place:'自己手动选了地点',closed_7d:'点过关闭，7 天内不再出',wechat:'在微信里',not_visible:'叫它打开了，但屏上没出现'};
const STX_LEVEL={ok:['正常','var(--g)'],warn:['注意','#b7791f'],crit:['有问题','#c53030']};
// 监控自检：红 / 黄排前面
function stxHealth(rows){const ord={crit:0,warn:1,ok:2};return `<table><thead><tr><th>结果</th><th>检查项</th><th>数值</th><th>说明</th></tr></thead><tbody>${[...rows].sort((a,b)=>ord[a.level]-ord[b.level]).map(r=>{const l=STX_LEVEL[r.level]||[r.level,'var(--mut)'];return `<tr data-level="${esc(r.level)}"><td><b style="color:${l[1]}">${esc(l[0])}</b></td><td>${esc(r.label)}</td><td class="mono">${esc(stxFmt('value',r.value))}</td><td><small>${esc(r.note||'')}</small></td></tr>`}).join('')}</tbody></table>`}
const STX_PCT=new Set(['rate','fill_rate','with_photo','with_topic','with_venue','later','replies_closed']);
const stxFmt=(k,v)=>v==null?'—':typeof v==='boolean'?(v?'是':'否'):STX_PCT.has(k)&&typeof v==='number'?(v<=1?Math.round(v*100):Math.round(v))+'%':typeof v==='number'?(Number.isInteger(v)?v.toLocaleString('zh-CN'):(+v.toFixed(1)).toLocaleString('zh-CN')):String(v);
// 每页的卡片：[种类, 标题, 数据源, 选项]；选项 cols = 只显示这些列（顺序），w = 占几栏（共 2 栏）
const STP={
  overview:[['kpis','这段时间的活跃','active_users'],['kpis','开打时人齐','fill_rate'],['kpis','今天','today_board',{note:'不受时间范围影响',w:2,noCmp:true}],['series','每天','series',{w:2}],
    ['table','最活跃的球友','user_activity',{w:2}],['bars','最活跃的球场','venue_activity',{l:'short_name',v:'score'}],['funnel','从来访到打上球','visit_funnel'],['heat','大家几点打球','start_heatmap',{v:'games',w:2}]],
  cards:[['kpis','球员卡被查看','card_views'],['table','分享与打开','share_attribution',{w:2}]],
  regions:[['bars','全部区域','suburb_activity',{w:2,l:'suburb',v:'score',n:20}]],
  traffic:[['table','页面','page_traffic',{w:2}],['bars','入口','entry_sources',{l:'entry',v:'sessions',by:'device'}],['bars','球局详情从哪进','game_view_via',{l:'via',v:'views',by:'device'}]],
  growth:[['table','分享带来的打开和注册','share_attribution',{w:2}],['table','小红书扫码 → 注册 → 申请 → 成局（扫码后 7 天内）','xhs_funnel',{w:2}],['funnel','从来访到打上球','visit_funnel']],
  platform:[['table','手机和电脑对比','device_compare',{w:2}],['funnel','添加到主屏幕','pwa_install_funnel']],
  env:[['table','打开方式','env_usage',{w:2}],['table','在微信 / 小红书里打开之后','inapp_handoff_funnel',{w:2}],
    ['table','球友停在哪一步（提醒）','reach_segments',{w:2}],['table','提示的出现到完成','reach_funnel',{note:'提醒 v2 开着时才有数据',w:2}],
    ['table','一次打开出了几个提示','prompt_opens',{note:'提示协调器开着时才有数据',w:2}],['table','每个提示出现和被挡','prompt_by_id',{note:'提示协调器开着时才有数据',w:2}]],
  reach:[['health','监控自检','reach_health',{w:2,note:'红项会发告警邮件给超级管理员'}],
    ['table','浮层 / 条 / 卡：该出没出 → 出现 → 点了 → 真正达成','reach_touch_report',{lbl:REACH_LBL,w:2,note:'达成看权限、订阅、桌面打开、业务动作，不看有没有点按钮'}],
    ['table','该出现但没出现（按原因）','reach_blocked',{lbl:REACH_LBL,w:2}],
    ['table','通知：应发 → 发出 → 弹到手机 → 点开 → 做了事','reach_notif_report',{lbl:REACH_LBL,w:2,note:'名称后「看过」= 只能按看过 / 点开算达成；「做事」= 按业务动作算'}],
    ['table','按业务规则应该发、却没有生成通知','reach_missing',{lbl:REACH_LBL,w:2,note:'从业务表反推应有几条；推不出的种类单独写原因'}]],
  life:[['kpis','开打时人齐','fill_rate'],['bars','申请的结果','application_outcomes',{l:'outcome',v:'n',pct:true}],['heat','开打时间','start_heatmap',{v:'games',w:2}],['bars','球局详情从哪进','game_view_via',{l:'via',v:'views',by:'device'}],
    ['table','留个时间','avail_stats',{w:2,note:'比例的分母：点开 / 关掉 = 提示条出现；保存 = 打开选时间；两人都想打 = 发出引荐',lbl:{step:'项目',n:'次数',rate:'比例'}}]],
  after:[['bars','邀约的结果','invite_outcomes',{w:2,l:'status',v:'n',pct:true}],['table','「少看」的效果','less_effect_counts']],
  grow:[['table','新用户留存（按注册周）','retention',{w:2}],['table','徽章稀有度','badge_rarity'],['table','升级卡住的人','level_stuck']],
  events:[['table','事件定义（埋点）','event_defs',{w:2,noExport:true}]],
  sb:[['kpis','场边','sb_kpis',{w:2}],['kpis','发布时的选择','sb_choices',{w:2}],['kpis','负面信号','sb_negative',{w:2}],['bars','话题','sb_topics',{w:2,l:'title',v:'posts'}],['bars','球场','sb_courts',{l:'name',v:'posts'}],['heat','几点发场边','sb_heat',{v:'posts'}],['table','看的人最多的发布','sb_top_posts',{w:2}]],
};
const stxKey=p=>p+'@'+S.range;
async function stxLoad(page){const k=stxKey(page),g=STX.gen;if(STX.loading[k])return;STX.loading[k]=true;
  const fns=[...new Set(STP[page].map(c=>c[2]))],W=admWindow(S.range),to=W.to,from=W.from;
  const r=await admApi('GET',`/stats?fns=${fns.join(',')}&from=${from.toISOString()}&to=${to.toISOString()}`);STX.loading[k]=false;if(g!==STX.gen)return;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&r.body.data){STX.cache[k]=r.body.data;STX.at[k]=Date.now();delete STX.err[k]}else STX.err[k]=realErr(r);
  if(RL.me&&S.page===page)render();
  const cf=[...new Set(STP[page].filter(c=>c[0]==='kpis'&&!(c[3]&&c[3].noCmp)).map(c=>c[2]))];   // 一行数字的卡片对比上一段（读不到就不显示对比，不影响本段）
  if(cf.length&&STX.cache[k]){const P=admPrevWindow(S.range),r2=await admApi('GET',`/stats?fns=${cf.join(',')}&from=${P.from.toISOString()}&to=${P.to.toISOString()}`);
    if(g===STX.gen&&r2.ok&&r2.body&&r2.body.data){STX.cache[k+'#p']=r2.body.data;if(RL.me&&S.page===page&&stxKey(page)===k)render()}}}
function stxTableRaw(rows,o){const cols=(o&&o.cols)||Object.keys(rows[0]||{});
  return `<table><thead><tr>${cols.map(c=>`<th>${esc((o&&o.lbl&&o.lbl[c])||STX_LBL[c]||c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td${typeof r[c]==='number'?' class="mono"':''}${o&&o.lbl===REACH_LBL&&c==='label'?' style="white-space:nowrap"':''}>${esc(c==='member_no'&&r[c]!=null?'#'+String(r[c]).padStart(4,'0'):c==='screen'&&(STX_SCR[r[c]]||typeof SCREENS!=='undefined'&&(SCREENS.find(s=>s[0]===r[c])||[])[1])||o&&o.lbl===REACH_LBL&&c==='reason'&&REACH_WHY[r[c]]||stxFmt(c,r[c]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
function stxTable(rows,o){const h=stxTableRaw(rows,o);return o&&o.lbl===REACH_LBL?`<div style="overflow-x:auto">${h}</div>`:h}
// 条形图（排名 / 构成）：l = 名字列、v = 数值列、by = 先按这一列合并（比如按设备分开的行合成一条）、n = 最多几条、pct = 显示占比；明细表折叠在下面（导出也用它）
const STX_OUT={approved:'通过',declined:'婉拒',rejected:'婉拒',full_auto:'满员自动结束',blocked:'被「少遇到」拦下',withdrawn:'自己撤回',expired:'过期没处理',left:'通过后退出',pending:'还在等'};
function stxBars(rows,o){let rs=rows;if(o.by){const m=new Map();rows.forEach(r=>m.set(r[o.l],(m.get(r[o.l])||0)+(+r[o.v]||0)));rs=[...m].map(([k,v])=>({[o.l]:k,[o.v]:v}))}
  rs=[...rs].sort((a,b)=>(+b[o.v]||0)-(+a[o.v]||0)).slice(0,o.n||12);const mx=Math.max(1,...rs.map(r=>+r[o.v]||0)),tot=rs.reduce((a,r)=>a+(+r[o.v]||0),0)||1;
  const nm=r=>{const x=r[o.l];return o.l==='outcome'||o.l==='status'?(STX_OUT[x]||{accepted:'接受',counter:'改了时间'}[x]||x):x==null||x===''?'（未填）':String(x)};
  return `<div class="bars" style="--lw:120px">${rs.map(r=>`<div class="bar"><span class="n" title="${esc(nm(r))}">${esc(nm(r))}</span><span class="t"><i style="width:${Math.max(1,Math.round((+r[o.v]||0)*100/mx))}%"></i></span><span class="v">${esc(stxFmt(o.v,+r[o.v]||0))}${o.pct?` <small style="color:var(--mut)">${Math.round((+r[o.v]||0)*100/tot)}%</small>`:''}</span></div>`).join('')}</div>
  <details style="margin-top:8px"><summary class="cap">明细（${rows.length} 行）</summary>${stxTable(rows)}</details>`}
// 和上一段比：次数 / 人数 = 百分比变化；占比类 = 百分点；上一段是 0 只写「上一段为 0」；两段都是 0 不写。颜色不分好坏（爽约、取消变多不一定是好事）
function stxCmp(k,v,pv){if(typeof v!=='number'||typeof pv!=='number')return '';
  if(STX_PCT.has(k)){const dd=Math.round((v-pv)*(v<=1&&pv<=1?100:1));return dd?`较上一段 ${dd>0?'▲':'▼'} ${Math.abs(dd)} 个百分点`:'与上一段持平'}
  if(pv===0)return v===0?'':'上一段为 0';const p=Math.round((v-pv)*100/pv);return p===0?'与上一段持平':`较上一段 ${p>0?'▲':'▼'} ${Math.abs(p)}%`}
function stxKpis(rows,pr){const r=rows[0]||{},q=(pr&&pr[0])||null;return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${Object.keys(r).map(k=>{const c=q?stxCmp(k,r[k],q[k]):'';return `<div class="kpi" style="padding:6px 0"><div class="l">${esc(STX_LBL[k]||k)}</div><div class="v">${esc(stxFmt(k,r[k]))}</div>${c?`<div class="d">${esc(c)}</div>`:''}</div>`}).join('')}</div>`}
function stxFunnel(rows){const top=Math.max(1,...rows.map(r=>+r.people||0));
  return `<div class="fun">${rows.map((r,i)=>`<div class="fs"><span>${esc(r.name||r.step)}</span><div class="t"><i style="width:${Math.max(2,Math.round((r.people||0)*100/top))}%;background:var(--g)">${r.people||0}</i></div><span class="p">${i?`<b>${rows[i-1].people?Math.round(r.people*100/rows[i-1].people):0}%</b>上一步`:''}</span></div>`).join('')}</div>`}
function stxHeat(rows,o){const v=o.v,H=[...Array(17)].map((_,i)=>i+6),m={};let mx=0;rows.forEach(r=>{const x=+r[v]||0;m[r.dow+'_'+r.hour]=x;mx=Math.max(mx,x)});
  const D=['日','一','二','三','四','五','六'],ord=[1,2,3,4,5,6,0];
  return `<div class="hm"><span></span>${H.map(h=>`<span class="hx">${h%3===0?h:''}</span>`).join('')}${ord.map(d=>`<span class="hl">${D[d]}</span>${H.map(h=>{const x=m[d+'_'+h]||0;return `<span class="c" title="星期${D[d]} ${h} 点：${x}" style="background:${x?`color-mix(in srgb, var(--g) ${Math.round(15+85*x/mx)}%, transparent)`:'var(--sf2)'}"></span>`}).join('')}`).join('')}</div><p class="cap">颜色越深越多；最多 ${mx}。</p>`}
function stxSeries(rows){const M=[['dau','日活'],['new_users','新注册'],['games_created','新球局'],['applications','申请'],['messages','消息'],['shares','分享']];
  const days=[...new Set(rows.map(r=>String(r.day).slice(0,10)))].sort();if(!days.length)return '';
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${M.map(([k,l])=>{const ys=days.map(d=>{const r=rows.find(x=>x.metric===k&&String(x.day).slice(0,10)===d);return r?r.value:0}),mx=Math.max(1,...ys),sum=ys.reduce((a,b)=>a+b,0);
    const pts=ys.map((y,i)=>`${(i*100/Math.max(1,ys.length-1)).toFixed(1)},${(28-y*26/mx).toFixed(1)}`).join(' ');
    return `<div class="kpi" style="padding:6px 0"><div class="l">${l}</div><div class="v">${(k==='dau'?Math.round(sum/days.length):sum).toLocaleString('zh-CN')}</div><div class="d">${k==='dau'?'日均':'合计'} · ${days.length} 天</div><svg class="sp" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--g)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg></div>`}).join('')}</div>`}
function stxCard([kind,title,fn,o={}],data,prev){const v=data&&data[fn];let body;
  if(!data)body='<p class="cap">读取中…</p>';
  else if(!v||v.error)body=`<p class="cap">${v&&v.error==='admin_forbidden'?'你的角色看不到这一项（含昵称或个人内容）':'这一项暂时读不出来'}</p>`;
  else if(!v.length||(kind==='kpis'&&!Object.keys(v[0]||{}).length))body='<div class="empty">这段时间还没有数据</div>';
  else body=kind==='kpis'?stxKpis(v,prev&&prev[fn]):kind==='health'?stxHealth(v):kind==='funnel'?stxFunnel(v):kind==='heat'?stxHeat(v,o):kind==='series'?(stxSeries(v)||'<div class="empty">这段时间还没有数据</div>'):kind==='bars'?stxBars(v,o):stxTable(v,o);
  const ex=(kind==='table'||kind==='bars')&&!o.noExport&&Array.isArray(v)&&v.length&&realCan('data.export')?`<button class="btn sm" data-stx="export" data-fn="${esc(fn)}">导出</button>${realCan('data.export_ids')&&v.some(r=>'member_no' in r||'nickname' in r||'author' in r)?`<button class="btn sm" data-stx="exportids" data-fn="${esc(fn)}">含编号昵称导出</button>`:''}`:'';
  return `<div class="card" style="${o.w===2?'grid-column:1/-1':''}"><div class="ch"><b>${esc(title)}</b>${o.note?`<small>${esc(o.note)}</small>`:''}<small class="mono" title="数据源" style="margin-left:auto">${esc(fn)}</small>${ex}</div>${body}</div>`}
// 导出：服务端先记日志（谁、哪个数据集、带不带编号），再给数据；这里转成 CSV 下载（Excel 能直接打开中文）
async function stxExport(fn,ids,reason){const W=admWindow(S.range),to=W.to,from=W.from;
  const r=await admApi('POST','/export',{dataset:fn,with_ids:ids,reason:reason||undefined,from:from.toISOString(),to:to.toISOString()});
  if(r.status===401)return toLogin('登录已过期，请重新登录');if(!r.ok||!r.body||!Array.isArray(r.body.rows))return admToast(realErr(r));
  const rows=r.body.rows,cols=Object.keys(rows[0]||{}),lbl=String(fn).startsWith('reach_')?{...STX_LBL,...REACH_LBL}:STX_LBL,why=(c,v)=>lbl!==STX_LBL&&c==='reason'&&REACH_WHY[v]||v,cell=v=>{const x=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);return /[",\n]|^[=+\-@]/.test(x)?'"'+x.replace(/"/g,'""').replace(/^([=+\-@])/,"'$1")+'"':x};
  const csv=[cols.map(c=>cell(lbl[c]||c)).join(','),...rows.map(x=>cols.map(c=>cell(why(c,x[c]))).join(','))].join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));a.download=`${fn}_${S.range}d${ids?'_ids':''}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},0);
  admToast(`已导出 ${rows.length} 行（已记进操作日志）`)}
function realStatsPage(page){const k=stxKey(page),data=STX.cache[k];if(!data&&!STX.err[k])stxLoad(page);
  return `<div class="rowacts" style="margin-bottom:12px;flex-wrap:wrap"><span class="cap" style="margin:0">时间范围在顶栏选 · ${esc(admWindowTxt(admWindow(S.range)))}${STX.cache[k+'#p']?` · 对比 ${esc(upDate(admPrevWindow(S.range).from))} – ${esc(upDate(admPrevWindow(S.range).to))}`:''}</span><span class="cap" style="margin:0 0 0 auto">${STX.at[k]?'读取于 '+esc(admStamp(STX.at[k]).slice(5)):''}</span><button class="btn sm" data-stx="reload">刷新</button></div>
  ${STX.err[k]?`<div class="card nodata"><h2>读不出来</h2><p>${esc(STX.err[k])} <button class="btn sm" data-stx="reload">重试</button></p></div>`:''}
  <div class="grid g2">${STP[page].map(c=>stxCard(c,data,STX.cache[k+'#p'])).join('')}</div><p class="cap">数字来自数据库的统计函数（和「数据口径」页同一套定义）；按墨尔本时间。</p>`}
// 数据口径页：事件定义（库里）+ 每张卡片的数据源和口径（CARDSRC，纯文字定义、没有数字）
function stxCardSrc(){const T2=k=>TITLES[k]||k;return `<div class="card"><div class="ch"><b>每张卡片的口径</b><small>页面 → 卡片 → 数据源和定义</small></div>${Object.entries(typeof CARDSRC==='object'?CARDSRC:{}).map(([pg,cards])=>`<details><summary><b>${esc(T2(pg))}</b> <small style="color:var(--mut)">${Object.keys(cards).length} 张</small></summary><table><tbody>${Object.entries(cards).map(([t,[src,def]])=>`<tr><td>${esc(t)}</td><td class="mono"><small>${esc(src.join(' · '))}</small></td><td><small>${esc(def)}</small></td></tr>`).join('')}</tbody></table></details>`).join('')}</div>`}
if(NBQ_MODE==='real'){for(const p of Object.keys(STP))REAL_PAGES[p]=()=>realStatsPage(p)+(p==='events'?stxCardSrc():'');
  REAL_RESET.push(()=>{STX.cache={};STX.at={};STX.err={};STX.loading={};STX.gen++});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-stx]');if(!b)return;
    if(b.dataset.stx==='export')return stxExport(b.dataset.fn,false);
    if(b.dataset.stx==='exportids')return admAskReason('导出含编号和昵称的数据（只有超级管理员）',reason=>stxExport(b.dataset.fn,true,reason));
    if(b.dataset.stx==='reload'){const k=stxKey(S.page);delete STX.cache[k];delete STX.err[k];STX.gen++;STX.loading={};render()}})}
