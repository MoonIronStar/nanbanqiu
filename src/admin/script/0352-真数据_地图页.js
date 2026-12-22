/* =====================================================================
 * 真数据 · 地图页（网球墙 / 公共网球场各一页，菜单「地图」组）：打开与使用 · 漏斗 · 审核 · 被点开最多的点 · 每天。
 *   数据来自 20270109_map_stats 的 map_stat_*（经统计白名单 map_<层>_<项>），时间范围用顶栏（0345）；复用统计页的卡片渲染（0350）。
 *   「新增的点 / 新增感受 / 审核」读库表，一直有数；打开 / 点开 / 标点这些来自前台埋点（20270108_map_events 迁移之后才开始记）。
 * ===================================================================== */
if(NBQ_MODE==='real')(()=>{
  const LBL={opens:'打开次数',open_people:'打开的人',share_opens:'从分享链接打开',pin_opens:'点开点的次数',pin_people:'点开点的人',place_start_people:'想标点的人',place_submits:'标点成功',place_fails:'标点失败',feel_submits:'写感受成功',feel_fails:'写感受失败',shares:'分享次数',new_places:'新增的点',new_feels:'新增感受',
    submitted:'提交的点',verified:'已通过',rejected:'已驳回',merged:'已并入',median_hours:'处理中位用时（小时）',pending_now:'现在还在等',oldest_pending_hours:'最久等了（小时）',place_no:'编号',feels:'新感受',day:'日期',submits:'提交成功'};
  Object.assign(STX_LBL,LBL);
  const HOT={name:'点名'},NOTE='打开、点开、标点来自前台埋点，迁移执行前是 0；新增的点、感受、审核读库表，一直有数。内部账号不计。';
  const cards=l=>[['kpis','打开与使用','map_'+l+'_kpis',{w:2,note:NOTE}],['funnel','从打开到标点','map_'+l+'_funnel',{note:'人数按整段时间去重，每一步只算上一步里也有的人'}],['kpis','审核','map_'+l+'_review',{note:'提交的点按提交时间算；「现在还在等」不受时间范围影响'}],
    ['table','被点开最多的点（已验证）','map_'+l+'_hot_places',{w:2,lbl:HOT}],['table','每天','map_'+l+'_days',{w:2,note:'按墨尔本日期'}]];
  STP.map_wall=cards('wall');STP.map_court=cards('court');
  Object.assign(TITLES,{map_wall:'网球墙',map_court:'公共网球场'});
  const PIN='<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>';IC.map_wall=PIN;IC.map_court=PIN;
  const i=PAGES.findIndex(p=>p[0]==='h'&&p[1]==='来源与使用');PAGES.splice(i<0?PAGES.length:i,0,['h','地图'],['map_wall','网球墙'],['map_court','公共网球场']);
  VIEWER_PAGES.add('map_wall');VIEWER_PAGES.add('map_court');
  for(const p of ['map_wall','map_court'])REAL_PAGES[p]=()=>realStatsPage(p)})();
