/* ===== 一月看球：删除 / 举报 / 屏蔽（#1006 §9 #19）=====
 * 原型 v36 没画这一块：详情顶栏「⋯」和每条回复下的小字进底部弹层。接口复用场边：DELETE /api/sideline/posts|replies/:id；举报走站内举报（via=sideline）；屏蔽同球员卡。
 * 删除要在弹层里再点一次确认。自己的帖只能删；别人的帖可举报、屏蔽发帖人。 */
const AO_WHY=[['harass','骚扰或冒犯'],['fraud','虚假交易'],['other','其他']];
let AO_M=null;   // {type:'sb_post'|'sb_reply', id, mine, uid}
const aoOpt=(act,label,why)=>`<button class="ao-opt" data-aom="${act}"${why?` data-w="${why}"`:''}>${label}</button>`;
function aoMenuShow(step){const m=AO_M;if(!m)return;const h=step==='why'?'<h3>举报的原因</h3>'+AO_WHY.map(w=>aoOpt('rep',w[1],w[0])).join('')
    :step==='sure'?`<h3>删掉这条${m.type==='sb_post'?'帖子':'回复'}？</h3>`+aoOpt('del','删除')
    :m.mine?aoOpt('sure','删除'):aoOpt('why','举报')+(m.uid?aoOpt('block','屏蔽这个人'):'');
  aoSheet(`<div class="ao-ps">${h}${aoOpt('x','取消')}</div>`,aoMenuClose)}
function aoMenuClose(){AO_M=null;aoSheetClose()}
function aoMenu(m){if(!aoUid()){openAuth(()=>{},'登录后可以操作');return}AO_M=m;aoMenuShow()}
async function aoMenuDo(act,why){const m=AO_M,p=AOV.post,seq=AOV.seq;if(!m||!p||m.busy)return;
  if(act==='x')return aoMenuClose();
  if(act==='why'||act==='sure')return aoMenuShow(act);
  m.busy=true;let ok=false;
  if(act==='rep'){ok=!!(typeof NBQ_NET!=='undefined'&&NBQ_NET)&&await nbqReportSend({type:m.type,id:m.id,via:'sideline'},why,'');if(ok)toast('已收到，我们会尽快处理')}
  else if(act==='block'){ok=await nbqBlock(m.uid,true);if(ok)toast('已屏蔽，你们不会再看到彼此的内容')}
  else{const r=await aoApi('DELETE','/api/sideline/'+(m.type==='sb_post'?'posts/':'replies/')+encodeURIComponent(m.id));ok=r.ok;
    if(ok)toast('已删除');else toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'})}
  m.busy=false;if(AO_M!==m)return;
  if(!ok)return;aoMenuClose();if(act==='rep'||seq!==AOV.seq)return;
  if(m.type==='sb_reply'&&act==='del')return aoPostLoad(p.id,seq);
  aoViewClose();aoFeedLoad()}
aoClicks.pmenu=()=>{const p=AOV.post;if(p)aoMenu({type:'sb_post',id:String(p.id),mine:!!p.mine,uid:p.mine?null:p.user_id})};
aoClicks.rmenu=b=>aoMenu({type:'sb_reply',id:b.dataset.id,mine:!!b.dataset.mine,uid:null});
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-aom]');if(b)aoMenuDo(b.dataset.aom,b.dataset.w)});
