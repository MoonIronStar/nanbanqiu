/* ---------- 定位新鲜度（12-18 用户反馈：桌面 App 隔两天打开，仍按上次的位置算球场距离） ----------
 * 根因：11-03「定位只问一次」后，位置存本机（nbq_loc）不记时间、不过期；只在启动时、权限显示「已允许」才悄悄重取一次（0180 nbqLocQuiet）。
 *   iPhone 桌面 App 记不住定位授权，查到的多半不是「已允许」→ 从不重取；安卓切回前台也不重取。
 * NBQ_LOCFRESH_ON（预览开、正式关）：
 *   ① setLoc 记下取到位置的时间 t 和精度 acc（0180），存进 nbq_loc；旧数据没有 t → 当作很久以前。
 *   ② 只管「定位来的位置」（source=gps）：超过 LOC_FRESH_MS 算过期。切回前台 / 从缓存恢复时，权限已允许、或本次打开已成功定位过
 *      → 悄悄重取（不会弹系统窗）；否则不调定位（iPhone 桌面 App 会弹授权，11-03 的决定不变）。
 *   ③ 超过 LOC_OLD_MS 还没重取上：首页位置条标「N 天前」+「更新」，选球场 / 场边重新露出「使用当前位置」。点了才去定位。
 *   手选区 / 主 Club（manual / club）是用户自己定的，不过期、不提示。
 *   ⑤ 精度与失败（S3）：更粗的定位（差 5 倍以上且超过 1 公里）不覆盖 3 小时内更准的；位置条标「误差约 N km」，离城 / 取不到写明原因（有提示时不写半径，区名优先）。
 *   ④ 隐私（S2，#1563）：存本机只到 3 位小数（约 100 米）；定位来的位置超过 30 天，读回时只留区；退出登录清掉（不分开关）。 */
const NBQ_LOCFRESH_ON=nbqFF('NBQ_LOCFRESH_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_locfresh');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const LOC_FRESH_MS=30*6e4,LOC_OLD_MS=3*36e5;
let GEO_RUN_OK=false,LOC_BUSY=0,LOC_HINTED=false;   // GEO_RUN_OK：本次打开成功定位过（0180 nbqGeoFix 置位）；再取不会弹授权
const nbqLocAge=()=>Date.now()-(+(LOC&&LOC.t)||0);
const nbqLocStale=(ms=LOC_FRESH_MS)=>!!(NBQ_LOCFRESH_ON&&LOC&&LOC.source==='gps'&&nbqLocAge()>ms);
const nbqLocOld=()=>nbqLocStale(LOC_OLD_MS);
const nbqLocAgeTxt=()=>{const t=+(LOC&&LOC.t)||0;return t?nbqAgo(t):'较早前'};   // 相对时间唯一实现 nbqAgo（0040）
function nbqLocPerm(){try{return navigator.permissions&&navigator.permissions.query?navigator.permissions.query({name:'geolocation'}).then(r=>r.state,()=>'?'):Promise.resolve('?')}catch(e){return Promise.resolve('?')}}
// 过期才动；一分钟内只取一次（切前台 / pageshow 会连着来）。重取成功换了区才提示一句；失败不改位置，过了 LOC_OLD_MS 由位置条提示
function nbqLocFresh(){if(!nbqLocStale()||!navigator.geolocation||Date.now()-LOC_BUSY<6e4)return;
  const hint=()=>{if(nbqLocOld()&&!LOC_HINTED){LOC_HINTED=true;render()}};
  const run=()=>{LOC_BUSY=Date.now();const was=LOC.label;
    nbqGeoFix((lat,lng,b,acc)=>{LOC_BUSY=0;LOC_HINTED=false;if(setLoc(lat,lng,b.name,'gps',acc,true)!==false&&b.name!==was)toast('位置已更新到 '+b.name+geoCoarse(acc))},()=>{LOC_BUSY=0;hint()})};
  if(GEO_RUN_OK)return run();
  nbqLocPerm().then(st=>{if(st==='granted')run();else hint()})}
if(typeof document!=='undefined'){document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')nbqLocFresh()});addEventListener('pageshow',e=>{if(e.persisted)nbqLocFresh()})}
// 预览站真机核对用：地址带 ?locold=1 → 把定位来的位置当成两天前取的（只在测试环境生效，正式站忽略）
// 由两端 0080 seed() 读回 nbq_loc 之后调用：本文件加载时 LOC 还没赋值（复核 12-18 抓到：放在顶层永远不生效）
function nbqLocTestAge(){try{if(NBQ_ENV==='staging'&&/[?&]locold=1\b/.test(location.search)&&LOC&&LOC.source==='gps')LOC.t=Date.now()-2*864e5}catch(e){}}

const LOC_DROP_MS=30*864e5;
const nbqLocDp=v=>NBQ_LOCFRESH_ON&&LOC.source==='gps'?Math.round(v*1000)/1000:v;   // 只管落盘；内存里刚取到的仍用原值算距离
function nbqLocExpire(){if(!nbqLocStale(LOC_DROP_MS))return;const s=SUBURBS.find(x=>x.name===LOC.label)||CITY;LOC={...LOC,lat:s.lat,lng:s.lng,acc:null};nbqLocSave()}
function nbqLocClear(){GEO_EPOCH++;GEO_LAST='';try{localStorage.removeItem('nbq_loc')}catch(e){}LOC={label:CITY.center,lat:CITY.lat,lng:CITY.lng,source:'default',asked:LOC.asked}}   // 共用手机：下一个人看不到上一个人常在哪；asked 保留，当场不再弹定位

// 精度与失败（S3，方案 §5）。1 公里下限：5 米换成 60 米也是「差 5 倍以上」，但人可能已经换了地方，不能拦
let GEO_LAST='';   // 最近一次取位置失败的原因（0180 nbqGeoFix 记），成功清空
const nbqLocWorse=acc=>!!(NBQ_LOCFRESH_ON&&LOC.source==='gps'&&LOC.acc!=null&&!nbqLocOld()&&acc>1000&&acc>5*LOC.acc);
function nbqLocNote(){if(!NBQ_LOCFRESH_ON||LOC.source!=='gps')return '';   // 位置条「区 · N km」后面那一小段
  if(GEO_LAST==='far')return '不在'+CITY.zh+'附近';
  if(nbqLocOld())return GEO_LAST==='unavailable'?'取不到':nbqLocAgeTxt();
  return LOC.acc>GEO_COARSE?'误差约 '+Math.round(LOC.acc/1000)+' km':''}
