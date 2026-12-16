/* =====================================================================
 * 真数据 · 看球帖（#1006 第二批 #22）：GET /watch/posts 列出带 scene 的帖子（场边帖不在这里）。
 *   固定每页 30 条，「加载更多」带上一页的 next 游标；按状态筛选（全部 / 显示中 / 已隐藏）。
 *   隐藏 / 恢复显示复用 POST /sideline/hide（和场边举报同一个接口，隐藏必须填理由，留操作日志）。
 * ===================================================================== */
const WP={items:null,next:null,status:'all',err:null,loading:false,more:false,busy:new Set()};
const WP_ST=[['all','全部'],['visible','显示中'],['hidden','已隐藏']];
async function wpLoad(more){if(WP.loading)return;WP.loading=true;WP.more=!!more;if(more)render();
  const st=WP.status,r=await admApi('GET','/watch/posts?status='+st+(more&&WP.next?'&cursor='+WP.next:''));WP.loading=false;WP.more=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(st!==WP.status){if(RL.me&&S.page==='watchposts')wpLoad();return}   // 读的过程中换了筛选：丢掉这次结果，按新筛选重读
  if(r.ok&&r.body&&Array.isArray(r.body.items)){WP.items=more&&WP.items?WP.items.concat(r.body.items):r.body.items;WP.next=r.body.next||null;WP.err=null}
  else WP.err=r.status===403?'你的角色不能处理看球帖':realErr(r);
  if(RL.me&&S.page==='watchposts')render()}
async function wpHide(id,hide,reason){if(WP.busy.has(id))return;WP.busy.add(id);render();
  const r=await admApi('POST','/sideline/hide',{kind:'post',id,hide,reason});WP.busy.delete(id);if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?(hide?'已隐藏':'已恢复显示'):r.error==='state_changed'?'这条刚被别人处理过，已刷新':r.error==='admin_forbidden'?'不能处理：内容不在你负责的城市':realErr(r));
  WP.items=null;WP.next=null;render();wpLoad()}
function realWatchPostsPage(){if(!realCan('report.handle'))return '<div class="card nodata"><h2>看球帖</h2><p>你的角色不能看这一页。</p></div>';
  if(WP.items===null&&!WP.err&&!WP.loading)wpLoad();
  const canHide=realCan('message.hide'),head=`<div class="ch"><b>看球帖</b><label class="cap" style="margin-left:12px">状态 <select class="search" data-wp="status" style="width:110px">${WP_ST.map(([k,n])=>`<option value="${k}"${k===WP.status?' selected':''}>${n}</option>`).join('')}</select></label><button class="btn sm" data-wp="reload" style="margin-left:auto">刷新</button></div>`;
  if(WP.items===null)return `<div class="card">${head}<p class="cap">${WP.err?esc(WP.err)+' <button class="btn sm" data-wp="reload">重试</button>':'读取中…'}</p></div>`;
  const row=x=>{const b=WP.busy.has(x.id)?' disabled':'',need=canHide?'':' disabled title="需要'+esc(admNeed('message.hide'))+'"';
    return `<tr><td><b style="font-weight:600">${esc(x.body||'（只有照片）')}</b><br><small style="color:var(--mut)"><button class="lnk" data-rsk="user" data-v="${x.author_no}">${esc(x.author)}</button> · ${esc(rpAgo(x.publish_at))}${x.session_key?' · 场次 '+esc(x.session_key):''}${x.is_meet?' · 约见面':''}${x.cancelled?' · 已取消':''}${x.photo_count?' · '+x.photo_count+' 张照片':''}${x.replies?' · '+x.replies+' 条回复':''}${x.status==='hidden'?' · <span class="pill">已隐藏</span>':''}${x.status==='hidden'&&x.hidden_reason?'<br>隐藏理由：'+esc(x.hidden_reason):''}</small></td>
    <td>${x.open_reports?`<span class="pill">${x.open_reports} 条举报待处理</span>`:''}</td>
    <td><div class="rowacts">${x.status==='hidden'?`<button class="btn sm" data-wp="show" data-id="${esc(x.id)}"${b}${need}>恢复显示</button>`:`<button class="btn sm p" data-wp="hide" data-id="${esc(x.id)}"${b}${need}>隐藏</button>`}</div></td></tr>`};
  return `<div class="card">${head}${WP.err?`<p class="cap" style="color:var(--crit)">${esc(WP.err)}（下面是上次读到的）</p>`:''}
  ${WP.items.length?`<table><thead><tr><th>内容</th><th>举报</th><th></th></tr></thead><tbody>${WP.items.map(row).join('')}</tbody></table>`:'<div class="empty">还没有看球帖</div>'}
  ${WP.next?`<p style="text-align:center"><button class="btn sm" data-wp="more"${WP.more?' disabled':''}>${WP.more?'读取中…':'加载更多'}</button></p>`:''}
  <p class="cap">隐藏要写理由；隐藏后作者自己还看得到，别人看不到，这条上的举报一并标成已处理。</p></div>`}
if(NBQ_MODE==='real'){REAL_PAGES.watchposts=()=>realWatchPostsPage();
  PAGES.splice(PAGES.findIndex(p=>p[0]==='digests'),0,['watchposts','看球帖']);TITLES.watchposts='看球帖';IC.watchposts='<path d="M4 5h16v11H9l-5 4z"/>';
  REAL_RESET.push(()=>{Object.assign(WP,{items:null,next:null,status:'all',err:null,loading:false,more:false});WP.busy.clear()});
  document.addEventListener('change',e=>{const el=e.target.closest&&e.target.closest('[data-wp="status"]');if(!el)return;WP.status=el.value;WP.items=null;WP.next=null;WP.err=null;render();if(!WP.loading)wpLoad()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button[data-wp]');if(!b||b.disabled)return;const k=b.dataset.wp,id=b.dataset.id;
    if(k==='reload'){WP.items=null;WP.next=null;WP.err=null;render();if(!WP.loading)wpLoad();return}
    if(k==='more')return wpLoad(true);
    if(k==='hide'||k==='show')admAskReason(k==='hide'?'隐藏这条看球帖':'恢复显示这条看球帖',reason=>wpHide(id,k==='hide',reason))})}
