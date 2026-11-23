// 场边演示数据（只给测试用）：产品代码不再带演示动态；测试在页面加载前注入 window.NBQ_SB_FIXTURE，App 启动时读取（#369 PR-D2a）。
// 用法：addInitScript(SB_FIXTURE_JS)；h = {R,NOW,M,H,CITY,norm}（App 内部的辅助，演示数据用它造时间戳 / 回复）。
const SB_FIXTURE_JS = `(function(){
// D2b：产品代码不再内置示意图，字符串图名在这里转成真照片对象（竖图名给竖版宽高，地址走 /api/ 白名单，404 无妨）
var PT={outfit:1,shadow:1,shoes:1,gear:1};
function ph(n){return typeof n==='string'?{ph:1,u:'/api/_fx/'+n,w:PT[n]?800:1200,h:PT[n]?1000:800}:n}
function fx(a){a.forEach(function(x){if(x.pic)x.pic=ph(x.pic);if(x.pics)x.pics=x.pics.map(ph)});return a}
window.NBQ_SB_FIXTURE = {
seed: function (h) { const R = h.R, NOW = h.NOW, M = h.M, H = h.H, CITY = h.CITY, norm = h.norm; return fx(norm([
  {id:1,t:NOW-2*M,x:'红土 3、4 号空着，快来',w:'Kooyong',km:1.2,b:4,r:[]},
  {id:2,t:NOW-8*M,x:'风好大，高球全飘了',w:'Glen Iris',km:.8,b:2,r:[R('今天适合练截击',5*M)]},
  {id:9,t:NOW-24*M,x:'捡到一个蓝色水杯，放前台了',w:'Kooyong',km:1.2,b:2,pic:'cup',r:[R('是我的！谢谢',12*M)]},
  {id:20,t:NOW-35*M,x:'今天的配色：奶白 + 一点网球绿',w:'Kooyong',km:1.2,b:126,pics:['outfit','shadow','clay'],tone:'warm',u:{n:'Lily',c:'#E3D5C3',lv:'3.5',area:'Kooyong',g:31},topic:'ootd',floor:31,r:[R('裙子好好看，哪里买的？',20*M),R('去年的款，Kew 那家店',18*M,{op:1}),R('网球绿太可爱了',6*M)]},
  {id:21,t:NOW-72*M,x:'下午四点的影子，比我打得好看',w:'Glen Iris',km:.8,b:64,pics:['shadow'],tone:'film',mine:true,views:312,topic:'love',floor:486,r:[R('这张构图绝了',50*M),R('影子都在挥拍',30*M),R('明天这个时间还去吗',10*M)]},
  {id:5,t:NOW-48*M,x:'今天的晚霞，最后一局刚好赶上',w:'Albert Park',km:3.4,b:48,pic:'sunset',topic:'sunset',floor:153,r:[R('好看',30*M),R('这是几号场？',22*M),R('6 号，靠湖那边',20*M,{op:1}),R('明天也去',9*M)]},
  {id:3,t:NOW-55*M,x:'武网决赛打到第三盘抢七，熬夜值了',w:'',km:null,b:31,r:[R('反手直线那一分全场都站起来了',40*M),R('我也没睡',20*M)]},
  {id:10,t:NOW-2*H,x:'刚下了一阵雨，草地暂时关了',w:'Kooyong',km:1.2,b:3,pic:'rain',r:[R('红土还开着',100*M)]},
  {id:4,t:NOW-3*H,x:'出 Blade 98 v8，九成新 $180，球场当面看',w:'Glen Iris',km:.8,b:6,r:[R('还在吗',2.6*H),R('在的，今晚 7 点后在 Glen Iris',2.5*H,{op:1}),R('线是新的吗？',2*H),R('上周刚穿，RPM 52 磅',1.9*H,{op:1}),R('我 7 点半到',40*M,{me:1})]},
  {id:6,t:NOW-6*H,x:'8 号场的灯还是暗的',w:'Hawthorn',km:3.1,b:3,r:[R('订 1–6 号吧',5*H)]},
  {id:12,t:NOW-7*H,x:'夜场灯一开，像在拍电影',w:'NTC',km:2.1,b:27,pic:'night',r:[]},
  {id:14,t:NOW-4*H,x:'谁的白色发带落在 2 号场椅子上了？',w:'Glen Iris',km:.8,b:1,r:[]},
  {id:7,t:NOW-9*H,x:CITY.zh+'哪里穿线当天能拿？',w:'',km:null,b:5,r:[R('Kew 那家，早上送下午拿',8*H)]},
  {id:11,t:NOW-14*H,x:'清晨的红土，第一个到',w:'Kooyong',km:1.2,b:19,pic:'clay',r:[]},
  {id:8,t:NOW-20*H,x:'外场有职业球员在加练，发球像打雷',w:'NTC',km:2.1,b:22,r:[]},
  {id:40,t:NOW-15*H,x:'今天穿什么上场？拍一张发上来。',w:'',km:null,b:58,r:[],topic:'ootd',floor:1,ed:true},
  {id:41,t:NOW-6*M,x:'白色永远不会错',w:'Albert Park',km:3.4,b:3,r:[],pics:['shoes'],tone:'dawn',topic:'ootd',floor:37},
  {id:42,t:NOW-25*M,x:'没拍照，但今天穿了粉色',w:'Glen Iris',km:.8,b:4,r:[],topic:'ootd',floor:33},
  {id:43,t:NOW-80*M,x:'今天的发带和球一个颜色',w:'Hawthorn',km:3.1,b:14,r:[R('好会配',60*M)],pics:['outfit'],tone:'film',topic:'ootd',floor:29},
  {id:44,t:NOW-2.2*H,x:'新鞋第一次上红土，心疼',w:'Kooyong',km:1.2,b:9,r:[R('一会儿就习惯了',2*H)],pics:['shoes'],tone:'warm',topic:'ootd',floor:26},
  {id:45,t:NOW-3.5*H,x:'奶油色球裙，配一把旧球拍',w:'NTC',km:2.1,b:22,r:[],pics:['outfit','gear'],tone:'dawn',topic:'ootd',floor:21},
  {id:46,t:NOW-5*H,x:'装备也算穿搭吧',w:'Fawkner Park',km:5.2,b:9,r:[],pics:['gear'],tone:'',topic:'ootd',floor:17},
  {id:47,t:NOW-7*H,x:'早场，穿了件旧卫衣',w:'Glen Iris',km:.8,b:17,r:[],pics:['shadow'],tone:'film',topic:'ootd',floor:12},
  {id:48,t:NOW-9*H,x:'鞋带系成了蝴蝶结',w:'Albert Park',km:3.4,b:6,r:[],pics:['shoes'],tone:'film',topic:'ootd',floor:8},
  {id:49,t:NOW-12*H,x:'第一个穿上周五的网球裙',w:'Hawthorn',km:3.1,b:11,r:[],pics:['outfit'],tone:'',topic:'ootd',floor:4},
  {id:50,t:NOW-40*M,x:'下班直接奔球场，灯刚亮',w:'Kooyong',km:1.2,b:18,r:[R('这个点的场最舒服',30*M)],pics:['night'],tone:'warm',topic:'u2'},
  {id:51,t:NOW-95*M,x:'领带还没解，先来十分钟',w:'Glen Iris',km:.8,b:12,r:[],pics:['shoes'],tone:'film',topic:'u2'},
  {id:52,t:NOW-2.6*H,x:'夜场的球，打出去特别清脆',w:'Albert Park',km:3.4,b:9,r:[],pics:['night','gear'],tone:'',topic:'u2'},
  {id:53,t:NOW-6*H,x:'加班到八点，九点还是约上了',w:'Hawthorn',km:3.1,b:7,r:[],pics:['shadow'],tone:'dawn',topic:'u2'},
  {id:22,t:NOW-23*H,x:'早上七点，整块场只有我',w:'Kooyong',km:1.2,b:41,pics:['clay'],tone:'dawn',mine:true,views:520,r:[R('好安静',22*H)]},
  {id:13,t:NOW-23.3*H,x:'昨晚的月亮，挂在 3 号场的灯上',w:'Glen Iris',km:.8,b:9,r:[]},
])); },
album: function (h) { const NOW = h.NOW, norm = h.norm; const DAY = d => new Date(2026, d[0] - 1, d[1], 8).getTime(); return fx(norm([
  {id:'a1',t:DAY([10,21]),x:'第一次赢了 6:4',w:'Albert Park',b:33,r:[],pics:['sunset'],tone:'warm'},
  {id:'a2',t:DAY([10,19]),x:'新鞋',w:'Kooyong',b:18,r:[],pics:['shoes'],tone:'dawn'},
  {id:'a3',t:DAY([10,17]),x:'下雨也要来看一眼',w:'Kooyong',b:9,r:[],pics:['rain'],tone:'film'},
  {id:'a4',t:DAY([10,12]),x:'第一次打满三盘',w:'Glen Iris',b:12,r:[]},
  {id:'a5',t:DAY([10,8]),x:'奶白配网球绿',w:'NTC',b:57,r:[],pics:['outfit'],tone:'warm'},
  {id:'a6',t:DAY([9,28]),x:'夜场的灯',w:'NTC',b:21,r:[],pics:['night'],tone:''},
  {id:'a7',t:DAY([9,22]),x:'换了新手胶',w:'Glen Iris',b:7,r:[],pics:['gear'],tone:''},
  {id:'a8',t:DAY([9,15]),x:'影子',w:'Glen Iris',b:40,r:[],pics:['shadow'],tone:'film'},
  {id:'a9',t:DAY([9,3]),x:'清晨的红土',w:'Kooyong',b:26,r:[],pics:['clay'],tone:'warm'}])); },
incoming: fx([
  {x:'草地刚开，脚感太好了',w:'Royal South Yarra',km:3.9},
  {x:'新网球裙到了，白色百褶永远不会错',w:'Glen Iris',km:.8,pic:'outfit',tone:'dawn',topic:'ootd'},
  {ball:21,by:'Coco'},
  {reply:2,x:'对，底线球全飘出去了'},
  {x:'开始下小雨了，大家在收拍子',w:'Kooyong',km:1.2,pic:'rain'},
  {reply:21,x:'这张我存了，影子太好看'},
  {x:'有人捡到一支黑色 Yonex 吗？',w:'Fawkner Park',km:5.2},
  {ball:21,by:'Leo'},
  {reply:4,x:'还在的话我也想看看'},
  {reply:4,x:'好，我也差不多那个点到',to:'Nana'},
  {x:'第一次打满三盘，腿已经不是自己的了',w:'Glen Iris',km:.8},
  {x:'夜场开灯了，人不多',w:'Kooyong',km:1.2,pic:'night'},
])
};})();`;
module.exports = { SB_FIXTURE_JS };
