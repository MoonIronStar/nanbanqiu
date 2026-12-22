/* ===== 地图埋点（网球墙 / 公共网球场；事件字典「地图」类）=====
 * 只记结果和打开，不记经纬度、名字、感受内容。layer = wall / court（和 map_layers.key 一致）。
 *   map_open        打开地图页（从不在地图页变成在）via = share（对外链接 /melbourne/walls、/w/<编号> 载入）/ notif（审核通知点进来）/ sideline（场边首页的入口）/ entry（别的入口按钮）/ other
 *   map_pin_open    打开一个点的详情 place_no、via = link（直接进的链接）/ card（点卡片 / 图钉）/ notif
 *   map_place_start 点了「标一个新点」并进入选位置
 *   map_place_submit / map_feel_submit  提交标点 / 写感受的结果 ok、reason（失败时服务器错误码）、photo（成功时有没有图）
 *   map_share       分享 kind = place / layer
 * 页面浏览：整个地图页在 page_view 里记成 screen = map_wall / map_court（0210 的覆盖层登记），不再混进「发现」。 */
const mpRsn=r=>String(r&&r.code||(r&&r.status===0?'network':'unknown')).replace(/[^a-z0-9_]/gi,'').slice(0,24)||'unknown';
const mpTrack=(ev,p)=>{try{if(typeof track==='function')track(ev,{layer:MP.layer,...p})}catch(_){}};
const MPA={on:false,layer:null,no:null,first:true};
anOverlayReg(/^map_/,()=>{const pg=document.getElementById('mpPage');return !!pg&&!pg.hidden});
function mpVia(first){if(first&&MPA.first)return 'share';const el=typeof AN!=='undefined'&&Date.now()-(AN.clickT||0)<5000?AN.clickEl:null;
  if(AN.ctx==='notif'&&el&&el.closest&&el.closest('#scr-notif,#pop,.ntf'))return 'notif';if(el&&el.closest&&el.closest('#sbHost'))return 'sideline';if(el&&el.closest&&el.closest('[data-mp-open]'))return 'entry';return 'other'}
if(typeof mpSync==='function'){const _mpSync=mpSync;mpSync=function(){const r=_mpSync.apply(this,arguments);
  try{const at=mpAt();
    if(!at){if(MPA.on){MPA.on=false;MPA.no=null;MPA.layer=null;if(typeof anSync==='function')anSync()}MPA.first=false;return r}
    const via=mpVia(true);
    if(!MPA.on||MPA.layer!==at.layer){MPA.on=true;MPA.layer=at.layer;MPA.no=null;
      track('map_open',{layer:at.layer,via});if(typeof anOverlay==='function')anOverlay('map_'+at.layer)}
    if(at.no&&MPA.no!==at.no){MPA.no=at.no;track('map_pin_open',{layer:at.layer,place_no:at.no,via:via==='share'?'link':via==='notif'?'notif':'card'})}
    else if(!at.no)MPA.no=null;
    MPA.first=false}catch(_){}
  return r}}
if(typeof mpShare==='function'){const _mpShare=mpShare;mpShare=function(){try{const at=mpAt();mpTrack('map_share',{layer:at?at.layer:MP.layer,kind:at&&at.no?'place':'layer'})}catch(_){}return _mpShare.apply(this,arguments)}}
