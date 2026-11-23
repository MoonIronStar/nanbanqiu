/* ===== 数据 ===== */
const R=(x,t,f={})=>Object.assign({x,t:NOW-t},f);
const norm=a=>a.map(x=>{if(x.pics)x.pic=x.pics[0];else if(x.pic)x.pics=[x.pic];return x});
const ME='nana.court';
// 底栏的问题：只问此刻；跟着时间、跟着你在看什么
const SLOT=[['早上的场，人多吗？','今天的第一拍，打得怎么样？'],['今天的太阳，晒不晒？','午休偷偷打了一场？'],['今天的晚霞……','最后一局了吗？'],['夜场的灯亮了吗？','今天的球，打得怎么样？']];
const SLOTT=CFG.slots.map(s=>s.topics);
const slotNow=()=>{const h=+melNow().h;const i=CFG.slots.findIndex(s=>s.from<s.to?h>=s.from&&h<s.to:h>=s.from||h<s.to);return i<0?0:i};
// 球场距离（演示数据）
const KM={'Glen Iris':.8,'Kooyong':1.2,'NTC':2.1,'Hawthorn':3.1,'Albert Park':3.4,'Royal South Yarra':3.9,'Fawkner Park':5.2};
const fkm=v=>v<1?Math.round(v*1000)+' m':v.toFixed(1)+' km';
const COURTS={'Kooyong':{n:'Kooyong Lawn',area:'Glen Iris 附近 · 1.2 km',f:[['草地','6 片'],['红土','4 片'],['硬地','2 片'],['灯光','到 22:00']],games:'今天 3 局'},
  'Glen Iris':{n:'Glen Iris Park',area:'主场 · 800 m',f:[['硬地','4 片'],['灯光','到 21:30'],['Social','周三晚'],['停车','免费']],games:'今天 2 局'},
  'Albert Park':{n:'Albert Park',area:'附近 · 3.4 km',f:[['硬地','8 片'],['灯光','到 22:30'],['订场','线上'],['停车','收费']],games:'今天 4 局'},
  'Hawthorn':{n:'Hawthorn',area:'打过 · 3.1 km',f:[['硬地','8 片'],['灯光','到 22:00'],['Social','周六早'],['停车','免费']],games:'今天 1 局'},
  'NTC':{n:'National Tennis Centre',area:'附近 · 2.1 km',f:[['硬地','16 片'],['室内','8 片'],['灯光','到 23:00'],['订场','线上']],games:'今天 5 局'},
  'Royal South Yarra':{n:'Royal South Yarra',area:'附近 · 3.9 km',f:[['草地','10 片'],['红土','4 片'],['会员','需要'],['停车','收费']],games:'暂无'},
  'Fawkner Park':{n:'Fawkner Park',area:'5.2 km',f:[['硬地','6 片'],['灯光','到 22:00'],['订场','线上'],['停车','路边']],games:'今天 2 局'}};
let UID=1000;
// 用户：球场昵称 + 头像（默认首字母），不是真名
const NAMES=['Mia','阿杰','Coco','Ray','小鹿','Kevin','Yuki','老周','Iris','Ben','安安','Leo','Zoe','Tom'];
const AVC=['#CBD5C6','#E3D5C3','#D9C6BC','#C7CED6','#DACFE0','#D2DCD5','#E6DCC8'];
const hsh=v=>[...String(v)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
const ME_U={n:'Nana',c:'#D9C6BC',lv:'3.0',area:'Glen Iris',g:12,me:1};
const ANON_U={n:'一位球友',c:'#E6E3DC',anon:1};
const OFF_U={n:'场边',c:'#141516',off:1};
const uOf=k=>{const h=hsh(k);return {n:NAMES[h%NAMES.length],c:AVC[(h>>3)%AVC.length],lv:['2.5','3.0','3.5','4.0'][(h>>5)%4],area:['Glen Iris','Hawthorn','Kew','South Yarra','Malvern'][(h>>7)%5],g:3+(h>>9)%40}};
const U=x=>x.u||(x.u=x.mine?ME_U:x.anon?ANON_U:x.ed?OFF_U:uOf('p'+x.id));
const RU=(r,x)=>r.u||(r.u=r.me?ME_U:r.op?U(x):uOf('r'+r.x));
const catOf=x=>/出 |\$|二手|转让/.test(x.x)?'二手':/捡到|丢了|谁的|有人捡/.test(x.x)?'失物':x.topic?'#'+TOPICS[x.topic].t:/雨|风|晒|热|冷|晚霞|月亮/.test(x.x)?'天气':/场地|空着|灯|干了|关了|开着|号场/.test(x.x)?'场地':x.pic?'照片':'闲聊';
const CIC=x=>({'天气':'i-weather','场地':'i-court','二手':'i-tag','失物':'i-found'})[catOf(x)];
const UREG={};const regU=u=>{const k='u'+hsh(u.id||u.n);UREG[k]=u;return k};
const av=(u,s=18)=>`<span class="av${u.anon?' an':''}${u.off?' of':''}" style="width:${s}px;height:${s}px;font-size:${Math.round(s*.46)}px;background:${u.c}">${u.anon||u.off?'':esc([...u.n][0])}</span>`;
const unb=u=>`<b class="un"${u.anon||u.off?'':` data-user="${regU(u)}"`}>${esc(u.n)}</b>`;
let TODAY=sbToday();
const TOPICS={ootd:{t:'网球人的OOTD',k:'今日推荐 · 周五',q:'今天穿什么上场？拍一张发上来。',ask:'今天穿什么上场？',fills:['今天这身是','第一次穿网球裙上场，','这双鞋终于到了，'],n:37,left:'9 小时',daily:1},
  love:{t:'别人在恋爱，而我在打球',k:'常驻话题',q:'周末的约会对象：一块场，一筐球。',ask:'周末和网球约会了吗？',fills:['这个周末的约会对象，是','别人在约会，我在','今天又和球拍待了一下午，'],n:486},
  gear:{t:'我的新装备',k:'常驻话题',q:'新拍子、新鞋、新手胶，拆开的那一刻。',ask:'最近换了什么装备？',fills:['换了新拍子，','新鞋第一次上场，','纠结了一个月，终于入手了'],n:212},
  sunset:{t:'场边的晚霞',k:'常驻话题',q:'最后一局，抬头看一眼。',ask:'今天的晚霞……',fills:['打完最后一局，抬头','今天的晚霞','夜场的灯亮起来的时候，'],n:153},
  pet:{t:'带着宠物去打球',k:'常驻话题',q:'来看球的、来捡球的，都算。',ask:'今天带它来了吗？',fills:['今天带狗狗来看球，','它在场边乖乖等了','它捡球比我还积极，'],n:96},
  spot:{t:'宝藏球场',k:'常驻话题',q:'人少、灯亮、地面好，悄悄分享。',ask:'最近发现了哪块好场？',fills:['发现一块宝藏球场：','这块场人少，而且','周末不用抢的场：'],n:131},
  good:{t:'实用网球好物',k:'常驻话题',q:'不贵，但真的好用。',ask:'最近离不开的小东西？',fills:['用了就回不去的：','十几块钱买的','球包里一定会带的'],n:88},
  dopa:{t:'多巴胺太爽了',k:'常驻话题',q:'那一拍打出去的时候。',ask:'今天哪一拍最爽？',fills:['今天终于赢了一盘，','第一次发球直接得分，','打了两个小时，'],n:174},
  brain:{t:'脑子会了，身体没会',k:'常驻话题',q:'教学视频看了十遍，手还是不听话。',ask:'今天哪个动作又没跟上？',fills:['看了十遍教学视频，','教练说的我都懂，就是','今天的反手又'],n:207},
  trip:{t:'带着球拍去旅行',k:'常驻话题',q:'换一座城市，换一块场。',ask:'这次带球拍去了哪？',fills:['这次旅行带上了球拍，','出门在外也没忘了打球，','找到一块海边的球场，'],n:58},
  u1:{t:'反手终于开窍了',k:'由 Yuki 发起',q:'',ask:'',fills:[],n:23,user:1,by:'Yuki'},
  u2:{t:'下班后的夜场',k:'由 阿杰 发起',q:'',ask:'',fills:[],n:41,user:1,by:'阿杰'},
  u3:{t:'第一次打红土',k:'由 Mia 发起',q:'',ask:'',fills:[],n:12,user:1,by:'Mia'}};
sbApplyTopics(TOPICS);
const PSUG={outfit:'ootd',shoes:'ootd',shadow:'love',night:'love',gear:'gear',sunset:'sunset',clay:'love'};

