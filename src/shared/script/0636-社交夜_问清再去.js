/* ===== 问清再去（docs/design/ClubSocial_收尾方案.md §4）：只知道「公开资料提到过 social」的俱乐部。
 * 每行只有 [俱乐部名, 区, 俱乐部自己的官网或官方页, 纬度, 经度]——没有时间、价格、能不能参加（没核实的一个字都不写）。
 * 开关 NBQ_SOCIAL_ASK_ON：预览站开、正式站关；本机 nbq_ff_social_ask=1 开。跟着 NBQ_SOCIAL_ON 和服务器 off_social 一起熄灭；后台 off_social_ask 单独熄灭。
 * 俱乐部要求撤下：删那一行走 PR。 */
const NBQ_SOCIAL_ASK_ON=nbqFF('NBQ_SOCIAL_ASK_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_social_ask');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const SN_ASK_CLUBS=[
["Albert Park Tennis and Hockey Centre","Albert Park","https://www.albertparktennis.com.au/tennis/social-tennis",-37.856,144.9752],
["Altona Tennis Club","Altona","https://play.tennis.com.au/AltonaTennisClub",-37.8634,144.8327],
["Altona Meadows Tennis Club","Altona Meadows","https://www.lptc.org.au",-37.8725,144.7746],
["Ashburton Tennis Club","Ashburton","https://play.tennis.com.au/ashburtontennisclub",-37.8612,145.0813],
["Avondale Heights Tennis Club","Avondale Heights","https://avondaleheightstennis.com",-37.7629,144.858],
["Balnarring Tennis Club","Balnarring","https://www.mornpen.vic.gov.au/Directory/Community/Balnarring-Tennis-Club-Inc",-38.3777,145.123],
["Deepdene Tennis Club","Balwyn","https://play.tennis.com.au/deepdenetennisclub",-37.8117,145.0679],
["North Balwyn Tennis Club","Balwyn North","https://play.tennis.com.au/northbalwyntennisclub",-37.7993,145.0782],
["Bayswater Tennis Club","Bayswater","https://play.tennis.com.au/bayswatertennisclub",-37.8313,145.2739],
["Beaconsfield Tennis Club","Beaconsfield","https://www.beaconsfieldtennisclubinc.com/",-38.0418,145.3673],
["Victory Park Tennis Club","Bentleigh","https://play.tennis.com.au/victoryparktennisclub",-37.9236,145.0321],
["Eley Park Tennis Club","Blackburn South","https://play.tennis.com.au/eleyparktennisclub",-37.846,145.1445],
["Brighton Tennis Club","Brighton","https://play.tennis.com.au/brightontennisclub",-37.9064,145.0051],
["Elsternwick Park Tennis Centre","Brighton","https://www.elsternwickparktenniscentre.com.au",-37.8838,144.9927],
["Bundoora Tennis Club","Bundoora","https://www.bundooratennisclub.com.au",-37.7047,145.0639],
["East Burwood Tennis Club","Burwood East","https://play.tennis.com.au/eastburwoodtennisclub",-37.8545,145.1608],
["City of Camberwell Tennis Club","Camberwell","https://play.tennis.com.au/cityofcamberwelltennisclub",-37.8388,145.0621],
["East Camberwell Tennis Club","Camberwell","https://play.tennis.com.au/eastcamberwelltennisclub",-37.8388,145.0621],
["Carlton Gardens Tennis Club","Carlton","https://www.cgtc.org.au/",-37.8023,144.9734],
["Carrum Beach Tennis Club","Carrum","https://www.kingston.vic.gov.au/community/get-involved/community-groups/Carrum-Beach-Tennis-Club-formerly-Long-Beach",-38.0782,145.1333],
["Chelsea Tennis Club","Chelsea","https://www.tennis.com.au/chelsealawn",-38.0495,145.1233],
["Clarinda Tennis Club","Clarinda","https://clarindatennis.com.au/",-37.9286,145.1019],
["Coburg Tennis Club","Coburg","https://play.tennis.com.au/CoburgTennisClub",-37.7412,144.9723],
["Diggers Rest Tennis Club","Diggers Rest","https://play.tennis.com.au/diggersresttennisclub",-37.6164,144.6826],
["Doncaster Tennis Club","Doncaster","https://sites.google.com/site/doncastertc",-37.7875,145.1393],
["Donvale Tennis Club","Donvale","https://play.tennis.com.au/DonvaleTennisClub",-37.7935,145.1748],
["Eltham Tennis Club","Eltham","https://play.tennis.com.au/elthamtennisclub",-37.7129,145.1467],
["Emerald Tennis Club","Emerald","https://www.cardinia.vic.gov.au/directory_record/4723/emerald_tennis_club_incorporated",-37.9284,145.4478],
["Epping Tennis Club","Epping","https://play.tennis.com.au/eppingtennisclub",-37.6395,145.026],
["St John The Baptist Tennis Club","Ferntree Gully","https://stjohnthebaptist.net.au/tennis/",-37.8901,145.2957],
["Yamala Park Tennis Club","Frankston South","http://www.yamalaparktc.org.au/",-38.1918,145.1474],
["South Camberwell Tennis Club","Glen Iris","https://southcamberwelltennisclub.wordpress.com/club-info/",-37.8503,145.0536],
["Glenburn Tennis Club","Glen Waverley","https://www.glenburntc.com/",-37.8685,145.1607],
["Greenvale Tennis Club","Greenvale","https://play.tennis.com.au/greenvaletennisclub",-37.6342,144.8709],
["Grace Park Hawthorn Club Tennis","Hawthorn","https://www.gphc.com.au",-37.8252,145.0363],
["Banyule Tennis Club","Heidelberg","https://play.tennis.com.au/banyuletennisclub",-37.7507,145.0815],
["Victoria Park Tennis Club","Kew","https://play.tennis.com.au/victoriaparktennisclub",-37.8025,145.0485],
["Keysborough Tennis Club","Keysborough","https://www.keysboroughtennisclub.com.au",-37.9898,145.1747],
["Ardrie Park Tennis Club","Malvern East","https://play.tennis.com.au/ardrieparktc",-37.879,145.0543],
["Albert Reserve Tennis Centre (Tennis World)","Melbourne CBD","https://www.tennisworld.net.au",-37.8446,144.9773],
["Mentone Tennis Club","Mentone","https://play.tennis.com.au/MentoneTennisClub",-37.9837,145.0707],
["Mordialloc Tennis Club","Mordialloc","https://play.tennis.com.au/mordialloctennisclub",-38.0033,145.0971],
["Mornington Tennis Club","Mornington","https://morningtontennis.com.au/",-38.2325,145.0596],
["Tally Ho Tennis Club","Mount Waverley","https://play.tennis.com.au/tallyhotennisclub",-37.8622,145.1447],
["Nunawading Tennis Club","Nunawading","https://play.tennis.com.au/nunawadingtennisclub",-37.8101,145.1669],
["Parkville Tennis Club","Parkville","https://play.tennis.com.au/parkvilletennisclub",-37.7909,144.9583],
["Patterson Lakes Tennis Club","Patterson Lakes","https://www.pltc.com.au",-38.068,145.1554],
["Point Cook Tennis Club","Point Cook","https://play.tennis.com.au/PointCookTennisClub",-37.9194,144.7413],
["Keon Park Tennis Club","Reservoir","https://play.tennis.com.au/keonparktennisclub",-37.699,145.0154],
["Eildon Park Tennis Club","Rowville","https://play.tennis.com.au/eildonparktennisclub",-37.9189,145.2527],
["Hawksburn Tennis Club","South Yarra","https://tennis.com.au/hawksburntennisclub",-37.8419,145.0008],
["Canterbury Tennis Club","Surrey Hills","https://canterburytc.com.au/social-tennis/",-37.8224,145.0893],
["Upwey Tecoma Tennis Club","Tecoma","https://www.tennis.com.au/upweytecoma/",-37.9027,145.3379],
["Templestowe Park Tennis Club","Templestowe","https://play.tennis.com.au/templestoweparktennisclub",-37.7532,145.1365],
["Knox City Tennis Club","Wantirna","https://play.tennis.com.au/knoxcitytennisclub",-37.8634,145.2484],
["Lum Reserve Tennis Club","Wheelers Hill","http://www.lrtcinc.org.au",-37.9112,145.1768],
["Williamstown Tennis Club","Williamstown","https://play.tennis.com.au/Williamstowntennisclub",-37.8715,144.9021],
["Wonga Park Tennis Club","Wonga Park","https://play.tennis.com.au/wongaparktennisclub",-37.7396,145.2693],
["Yarra Glen Tennis Club","Yarra Glen","https://play.tennis.com.au/yarraglentennisclub",-37.6483,145.3693],
["Yarraville Tennis Club","Yarraville","https://www.tennis.com.au/yarravilletc",-37.811,144.8991]];
const snAskMsg=name=>`Hi ${name}, I'm interested in your social tennis. Could you tell me the day and time, the cost for visitors, and how to join? Thank you.`;
// 已经有上线场次的俱乐部不再列；有定位时按距离排、只留当前距离圈内的
function snAskList(){const has=new Set(snItems().map(x=>x.venue&&x.venue.name)),here=typeof LOC!=='undefined'&&LOC&&isFinite(LOC.lat);
  return SN_ASK_CLUBS.map(([name,suburb,url,lat,lng])=>({name,suburb,url,d:here&&lat!=null?km({lat,lng},LOC):null}))
    .filter(c=>!has.has(c.name)&&(c.d==null||c.d<=F.radius)).sort((a,b)=>(a.d??1e9)-(b.d??1e9))}
// 只挂在今天下面。服务器说 social 关了（SN.state 不是 ok）就不画
function snAskTier(off){if(!NBQ_SOCIAL_ASK_ON||off!==0||SN.state!=='ok')return'';const list=snAskList();if(!list.length)return'';const open=SN.fold.get('ask')===true,rest=list.length>7&&SN.fold.get('askall')!==true;
  return `<div class="csn-tier"><button class="morebtn csn-more" data-csn-fold="ask" aria-expanded="${open}">问清再去 · ${list.length} 家俱乐部<svg width="14" height="14" aria-hidden="true"><use href="#i-down"/></svg></button>${open?`<p>公开资料提到过 social，时间和费用我们没核实，先问俱乐部再去。</p><ul>${(rest?list.slice(0,6):list).map(c=>
    `<li><span><b>${esc(c.name)}</b><small>${esc(c.suburb)}</small></span><a class="csn-btn" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">官方页面</a><button class="csn-btn" data-csn-enq="${esc(c.name)}">复制英文询问</button></li>`).join('')}</ul>${rest?`<button class="morebtn csn-more" data-csn-fold="askall" aria-expanded="false">看全部 ${list.length} 家</button>`:''}`:''}</div>`}
if(NBQ_SOCIAL_ON&&NBQ_SOCIAL_ASK_ON)addEventListener('click',e=>{const b=e.target.closest('[data-csn-enq]');if(!b)return;const t=snAskMsg(b.dataset.csnEnq);
  (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('已复制，贴给俱乐部就行'),()=>toast('没复制成，请长按选中：'+t,{ms:8000}))});
