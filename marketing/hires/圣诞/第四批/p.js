/* 圣诞傍晚的球场：高处俯看，藏着小事 */
const INK='#4A2F2A';
function ell(a,b,rx,ry,f,rot=0){x.fillStyle=f;x.beginPath();x.ellipse(a,b,rx,ry,rot,0,TAU);x.fill()}
function rr(a,b,w,h,r,f){x.fillStyle=f;x.beginPath();x.roundRect(a,b,w,h,r);x.fill()}
const sh=(a,b,rx,ry)=>ell(a+rx*.75,b+2,rx*1.5,ry,'rgba(60,35,60,.24)',.08);
/* 地面 */
x.fillStyle=lg(0,0,0,1200,[[0,'#8FA15A'],[.5,'#7F9C52'],[1,'#5F8445']]);x.fillRect(0,0,W,H);
for(let i=0;i<9000;i++){const a=R(W),b=R(150,1220);line([[a,b],[a+R(-2,3),b-R(3,9)]],['#A5B765','#6C8D45','#97AB5A','#55793C'][i%4],1.3)}
for(let i=0;i<300;i++)dot(R(W),R(160,1200),R(1.2,2.6),['#F8EBC9','#F3C55C','#E9967F'][i%3]);
/* 天边与城市 */
x.fillStyle=lg(0,0,0,190,[[0,'#E9A36F'],[1,'#F8D9A0']]);x.fillRect(0,0,W,190);
for(let a=0;a<W;){const w=R(22,54),h=R(20,62);x.fillStyle='rgba(150,100,120,.45)';x.fillRect(a,185-h,w,h);for(let j=190-h;j<178;j+=11)for(let k=a+5;k<a+w-5;k+=10)if(R()<.3){x.fillStyle='#FFE3A2';x.fillRect(k,j,4,5)}a+=w+R(2,9)}
function crown(a,b,r){for(const[c0,dx,dy,k]of[['#31573A',6,8,1],['#47704A',0,0,.9],['#638A4E',-8,-9,.66],['#8AA757',-13,-15,.38]])for(let i=0;i<90*k;i++){const t=R(TAU),q=Math.sqrt(R())*r*k;ell(a+dx+Math.cos(t)*q,b+dy+Math.sin(t)*q*.8,R(7,13),R(4,8),c0,R(3))}}
for(let a=-20;a<1120;a+=R(55,85))crown(a,R(188,212),R(34,52));
/* 铁丝围网 */
for(let a=60;a<=1020;a+=14)line([[a,250],[a,318]],'rgba(52,70,60,.35)',1);for(let b=256;b<318;b+=13)line([[60,b],[1020,b]],'rgba(52,70,60,.3)',1);line([[60,250],[1020,250]],'#3C554A',4);for(let a=60;a<=1020;a+=120)line([[a,246],[a,322]],'#3C554A',5);
/* 球场 */
poly([[190,352],[890,352],[1010,940],[70,940]],'#C9714C');
for(let i=0;i<7000;i++){const b=R(354,938),k=(b-352)/588;dot(R(192-120*k,888+120*k),b,R(.6,1.8),['rgba(255,205,160,.35)','rgba(130,55,35,.25)'][i%2])}
const P=(u,v)=>{const b=372+v*548;const k=(b-352)/588,l=190-120*k,r=890+120*k;return[l+(r-l)*u,b]};
const L=(a,b,c0,d)=>line([P(a,b),P(c0,d)],'#FBF0DC',4);
L(.05,0,.95,0);L(.05,1,.95,1);L(.05,0,.05,1);L(.95,0,.95,1);L(.16,0,.16,1);L(.84,0,.84,1);L(.16,.25,.84,.25);L(.16,.76,.84,.76);L(.5,.25,.5,.76);
function net(){const y=600;x.fillStyle='rgba(80,40,30,.18)';x.fillRect(150,y+2,790,16);for(let a=145;a<=935;a+=10)line([[a,y-34],[a,y]],'rgba(60,45,40,.4)',1);for(let b=y-24;b<y;b+=9)line([[143,b],[937,b]],'rgba(60,45,40,.35)',1);line([[140,y-38],[540,y-30],[940,y-38]],'#FFF8E8',7);for(const a of[140,940])line([[a,y-46],[a,y+4]],'#2F5040',8)}
/* —— 小人 —— feet(a,b) s 大小；l/r 手的位置（相对脚，未缩放） */
function guy(a,b,o){const s=o.s||1,sk=o.skin||'#F2C9A0',hair=o.hair||'#33231F',sit=o.sit,run=o.run;
 if(!o.noShadow)sh(a,b,17*s,6*s);x.save();x.translate(a,b);x.scale(s*(o.flip?-1:1),s);
 const hip=sit?-18:-30,sd=hip-26,hd=sd-15,pants=o.pants||'#3E4A66';
 if(sit){line([[-6,hip],[-15,hip+5],[-15,0]],pants,9);line([[6,hip],[16,hip+4],[17,0]],pants,9)}
 else if(run){line([[-4,hip],[-18,-12],[-28,-14]],pants,9);line([[4,hip],[16,-16],[14,0]],pants,9)}
 else{line([[-6,hip],[-8,-2]],pants,9);line([[6,hip],[8,-2]],pants,9)}
 if(!sit){ell(run?-29:-10,run?-14:-1,6,4,'#FFF8EA');ell(run?16:11,-1,6,4,'#FFF8EA')}
 if(o.dress)poly([[-10,sd+4],[10,sd+4],[18,hip+10],[-18,hip+10]],o.shirt);else rr(-12,sd,24,hip-sd+4,10,o.shirt);
 const arm=(sx,h)=>{const m=[(sx+h[0])/2+(sx<0?-5:5),(sd+7+h[1])/2+4];line([[sx,sd+8],m,h],o.shirt,8);line([m,h],sk,6);dot(h[0],h[1],4,sk)};
 arm(-10,o.l||[-18,hip+2]);arm(10,o.r||[18,hip+2]);
 dot(0,hd,13,sk);
 if(o.back){dot(0,hd,13.5,hair)}else{x.fillStyle=hair;x.beginPath();x.arc(0,hd-1,14,Math.PI*.9,Math.PI*2.1);x.quadraticCurveTo(2,hd-4,-13,hd+4);x.fill();
  const ex=o.look||0,ey=o.up?-4:1;if(o.shut){for(const e of[-5,5]){x.strokeStyle=INK;x.lineWidth=1.6;x.beginPath();x.arc(e+ex,hd+ey,3,.2,2.9);x.stroke()}}else{dot(-4+ex,hd+ey,1.9,INK);dot(5+ex,hd+ey,1.9,INK)}
  x.strokeStyle=INK;x.lineWidth=1.5;x.beginPath();x.arc(ex,hd+ey+4,3.5,.3,2.85);x.stroke();dot(-8+ex,hd+ey+4,2.4,'rgba(230,110,100,.4)');dot(8+ex,hd+ey+4,2.4,'rgba(230,110,100,.4)')}
 if(o.long){ell(-12,hd+9,6,13,hair,.25);ell(12,hd+9,6,13,hair,-.25)}
 if(o.bun)dot(2,hd-16,7,hair);
 if(o.santa){poly([[-13,hd-7],[13,hd-9],[15,hd-27]],'#C2342A');line([[-13,hd-7],[13,hd-9]],'#FFF8EA',5);dot(17,hd-27,5,'#FFF8EA')}
 if(o.cap){x.fillStyle=o.cap;x.beginPath();x.arc(0,hd-5,13,Math.PI,TAU);x.fill();rr(2,hd-8,17,5,2,o.cap)}
 x.restore()}
function rk(a,b,g,s=.27,c0='#2F4858'){racket(a,b,s,g,c0,'#FFF2D8')}
/* 远半场：双打，一个挥空 */
guy(370,450,{s:.82,shirt:'#FFF6E4',pants:'#2F5A46',r:[30,-58],cap:'#C2342A'});rk(399,402,.9,.22);
guy(690,470,{s:.82,shirt:'#3F7FA6',pants:'#FFF2DC',long:1,l:[-32,-70],look:-3});rk(660,412,-.8,.22);ball(625,385,6);
for(let i=1;i<6;i++)dot(625+i*11,385+i*i*1.6,2.2,'rgba(255,250,200,.7)');
/* 裁判椅上的猫 */
line([[962,600],[975,515]],'#8A6038',6);line([[1022,600],[1008,515]],'#8A6038',6);for(const b of[545,572])line([[970,b],[1014,b]],'#8A6038',4);rr(962,505,60,14,4,'#A8754A');
ell(994,492,21,15,'#F0A04B');dot(978,484,12,'#F5B066');poly([[968,478],[969,462],[979,473]],'#F5B066');poly([[980,472],[991,463],[990,480]],'#F5B066');line([[974,486],[978,488]],INK,1.5);line([[983,488],[987,486]],INK,1.5);line([[1012,495],[1022,512],[1016,528]],'#E08C38',7);
net();
/* 近半场：爸爸扛着孩子挂球 */
guy(268,700,{s:1.02,shirt:'#3E7052',l:[-12,-76],r:[13,-76],up:1});
guy(268,641,{s:.72,shirt:'#E8B04A',pants:'#C2342A',noShadow:1,santa:1,sit:1,l:[-20,-60],r:[16,-86],up:1});ball(283,574,9);line([[283,565],[283,548]],'#FFF4D0',1.5);
/* 小孩追狗 */
function dog(a,b){sh(a,b,26,7);line([[a-18,b-18],[a-30,b-2]],'#8A5A34',7);line([[a-8,b-16],[a-12,b]],'#8A5A34',7);line([[a+14,b-18],[a+26,b-4]],'#8A5A34',7);line([[a+8,b-16],[a+10,b]],'#8A5A34',7);
 ell(a,b-24,28,15,'#B47A45',-.12);dot(a+29,b-37,14,'#C28A52');ell(a+20,b-44,6,13,'#7A4C2A',.7);ell(a+41,b-33,9,7,'#C28A52');dot(a+49,b-35,3.5,INK);dot(a+31,b-41,2.2,INK);ball(a+46,b-27,8);line([[a-25,b-28],[a-40,b-48]],'#B47A45',7)}
dog(610,730);guy(500,728,{s:.74,shirt:'#D9604A',pants:'#2E4C6E',run:1,l:[-20,-44],r:[34,-52],look:4});
for(const[a,b]of[[462,724],[447,714],[432,728]])ell(a,b,8,3,'rgba(255,225,195,.55)');
/* 妈妈举着手机给家里看 */
guy(780,790,{s:1.08,shirt:'#C25B6E',dress:1,pants:'#F2C9A0',long:1,l:[-16,-34],r:[28,-78],look:3,up:1});
x.save();x.translate(815,694);x.rotate(.14);rr(-18,-30,38,60,7,'#2B2B33');rr(-14,-24,30,46,3,'#CFE6F2');for(const[a,h,c0]of[[-5,'#9A9A9A','#7A5A8A'],[9,'#4A3A32','#56788A']]){rr(a-7,4,15,15,5,c0);dot(a,-1,6.5,'#F2C9A0');x.fillStyle=h;x.beginPath();x.arc(a,-3,7,Math.PI,TAU);x.fill();dot(a-2,0,1,INK);dot(a+3,0,1,INK)}x.restore();
/* 坐在网边说话的两个人 */
guy(440,610,{s:.9,sit:1,shirt:'#8D78B5',back:1,bun:1,l:[-20,-14],r:[14,-20]});guy(486,612,{s:.95,sit:1,shirt:'#F0E2C4',back:1,r:[20,-14],l:[-22,-52]});
/* 大树下打盹的爷爷 */
line([[62,890],[70,700]],'#6B4630',24);line([[70,760],[120,690]],'#6B4630',11);
ell(150,892,82,22,'rgba(60,35,60,.24)');rr(72,848,130,42,8,'#C2483A');for(let a=82;a<200;a+=22)line([[a,849],[a,889]],'rgba(255,240,215,.5)',5);
rr(96,842,76,27,13,'#EFE6D0');line([[165,856],[200,866]],'#56627E',14);ell(205,868,9,7,'#8A5A34');dot(92,848,16,'#F2C9A0');x.fillStyle='#E9E6DF';x.beginPath();x.arc(88,844,17,Math.PI*.7,Math.PI*1.75);x.fill();
for(const a of[89,101]){x.strokeStyle=INK;x.lineWidth=1.6;x.beginPath();x.arc(a,848,3,.2,2.9);x.stroke()}rk(150,860,1.25,.3,'#A8352A');
txt('z',112,814,19,'#FFF8E2',HEI,700);txt('Z',127,794,25,'#FFF8E2',HEI,700);
crown(45,640,92);
/* 长桌：饺子和西瓜 */
guy(125,1010,{s:1.05,shirt:'#4E7FA0',r:[34,-44],look:3});guy(262,996,{s:1.02,shirt:'#E8B04A',long:1,l:[-30,-46],r:[14,-30],look:-3,shut:1});
ell(245,1106,160,20,'rgba(60,35,60,.24)');for(const a of[105,345])line([[a,1050],[a,1105]],'#7A5232',10);rr(80,1010,300,52,8,'#FBF1DA');rr(80,1050,300,18,4,'#C2342A');for(let a=92;a<375;a+=26)rr(a,1050,13,18,2,'#FBF1DA');
function jiao(a,b){x.fillStyle='#FFFDF2';x.beginPath();x.arc(a,b,10,Math.PI,TAU);x.fill();x.strokeStyle='#C9B48E';x.lineWidth=1.3;x.stroke();line([[a-4,b-7],[a-2,b-3]],'#C9B48E',1.2);line([[a+3,b-7],[a+2,b-3]],'#C9B48E',1.2)}
for(const o of[100,183]){rr(o,1017,72,34,6,'#B9855A');for(let i=0;i<3;i++)for(let j=0;j<2;j++)jiao(o+15+i*21,1032+j*15)}
function melon(a,b){x.fillStyle='#3E7A46';x.beginPath();x.arc(a,b,24,0,Math.PI);x.fill();x.fillStyle='#E9574C';x.beginPath();x.arc(a,b,19,0,Math.PI);x.fill();for(const d of[-8,0,8])ell(a+d,b+8,1.6,2.6,INK)}
melon(292,1022);melon(346,1026);
for(const[a,c0]of[[268,'#F2A93B'],[318,'#38B3B0']]){rr(a,987,15,30,5,c0);rr(a+4,981,7,8,2,'#FFF8EA')}
/* 戴圣诞帽的人倒饮料 */
guy(420,1055,{s:1.05,shirt:'#2F6B4C',santa:1,l:[-32,-52],r:[-6,-40],look:-4});rr(378,988,14,26,5,'#38B3B0');line([[380,1000],[372,1014]],'#BDEBE8',3);
/* 草地上系鞋带的小女孩与喜鹊 */
guy(545,1040,{s:.7,sit:1,shirt:'#F08C7A',pants:'#3E4A66',bun:1,l:[-10,-4],r:[14,-4],shut:1});
function pie(a,b){ell(a,b,15,9,'#232327',-.2);dot(a+12,b-8,7,'#232327');ell(a-3,b-1,9,5,'#F7F3EA',-.2);poly([[a+18,b-10],[a+27,b-7],[a+18,b-5]],'#D8D2C4');line([[a-12,b+2],[a-27,b+8]],'#232327',5);line([[a,b+7],[a,b+15]],INK,2);dot(a+14,b-9,1.3,'#F7F3EA')}
pie(622,1052);pie(540,250);
/* 院门：刚到的人，和朝他招手的人 */
for(let a=470;a<1080;a+=34){if(a>800&&a<975)continue;line([[a,1140],[a,1200]],'#F3E6C8',9)}line([[470,1155],[800,1155]],'#F3E6C8',7);line([[975,1155],[1080,1155]],'#F3E6C8',7);
for(const a of[800,975]){line([[a,1096],[a,1202]],'#E6D3AC',15);dot(a,1092,11,'#E6D3AC')}line([[975,1140],[1030,1112]],'#F3E6C8',7);
glow(778,975,95,'rgba(255,230,160,.45)');guy(760,1018,{s:1.12,shirt:'#C2342A',pants:'#FFF2DC',long:1,l:[-18,-30],r:[34,-92],look:5});
guy(890,1178,{s:1.2,shirt:'#56788A',pants:'#3E4A66',l:[-20,-40],r:[12,-48],look:-5,up:1});
rr(908,1096,28,60,13,'#2E4C3C');line([[915,1096],[913,1070]],'#B52A22',9);line([[928,1096],[932,1074]],'#2F4858',8);line([[896,1108],[912,1100]],'#22382C',4);
/* 自行车与礼物 */
for(const a of[985,1052]){x.strokeStyle='#33424A';x.lineWidth=5;x.beginPath();x.arc(a,1040,29,0,TAU);x.stroke();dot(a,1040,4,'#33424A')}
line([[985,1040],[1008,1002],[1040,1004],[1020,1040],[985,1040]],'#B52A22',5);line([[1020,1040],[1006,994]],'#B52A22',5);line([[1052,1040],[1036,988],[1022,984]],'#B52A22',5);line([[997,994],[1016,994]],'#222',6);
rr(964,975,32,28,3,'#2F6B4C');line([[980,975],[980,1003]],'#F2D58A',5);line([[964,988],[996,988]],'#F2D58A',5);
/* 围网上挂花环的人 */
function wreath(a,b){x.strokeStyle='#2F6B45';x.lineWidth=11;x.beginPath();x.arc(a,b,19,0,TAU);x.stroke();for(let i=0;i<14;i++){const t=R(TAU);dot(a+Math.cos(t)*19,b+Math.sin(t)*19,R(2,3.6),i%3?'#4F8A55':'#D9402F')}poly([[a-9,b+14],[a,b+19],[a-6,b+28]],'#C2342A');poly([[a+9,b+14],[a,b+19],[a+6,b+28]],'#C2342A')}
wreath(196,276);guy(175,343,{s:.72,shirt:'#C2647E',long:1,back:1,l:[2,-78],r:[30,-80]});
/* 草地上野餐的一家 */
rr(30,388,128,58,10,'#F1E2C0');for(let a=44;a<150;a+=24)line([[a,389],[a,445]],'rgba(178,58,44,.45)',6);
guy(58,420,{s:.66,sit:1,shirt:'#4E7FA0',r:[24,-28],look:3});guy(125,424,{s:.66,sit:1,shirt:'#D9604A',long:1,l:[-24,-28],look:-3,shut:1});rr(82,417,22,15,4,'#B9855A');dot(93,414,8,'#E9574C');
/* 躺着看天的人，身边放着拍子 */
sh(985,400,46,9);rr(955,380,58,24,12,'#8D78B5');line([[1008,392],[1048,396]],'#3E4A66',12);ell(1052,397,7,6,'#FFF8EA');dot(943,388,15,'#F2C9A0');x.fillStyle='#33231F';x.beginPath();x.arc(940,386,16,Math.PI*.6,Math.PI*1.6);x.fill();
for(const a of[942,952]){x.strokeStyle=INK;x.lineWidth=1.5;x.beginPath();x.arc(a,389,2.6,.2,2.9);x.stroke()}line([[966,386],[950,368],[938,373]],'#8D78B5',7);rk(1000,442,1.35,.22);
/* 隔网握手 → 右下：端着蛋糕的人 */
guy(938,800,{s:1,shirt:'#E8B04A',pants:'#2F5A46',santa:1,l:[-22,-36],r:[2,-36],look:-4});rr(903,752,36,17,4,'#FFF2DC');rr(903,750,36,7,3,'#C2342A');line([[921,750],[921,737]],'#F2D58A',3);glow(921,733,16,'rgba(255,220,120,.9)');
/* 傍晚光 */
x.save();x.globalCompositeOperation='soft-light';x.fillStyle=lg(0,0,W,1200,[[0,'#FFC15E'],[.5,'rgba(255,190,120,.3)'],[1,'#5A4A8C']]);x.fillRect(0,0,W,1215);x.restore();
/* 灯串：远看是一棵树 */
line([[540,88],[540,335]],'#4A3A30',7);
const tiers=[[[540,100],[440,250],[350,330]],[[540,100],[640,250],[730,330]],[[350,330],[300,470],[190,560]],[[730,330],[780,470],[890,560]],[[190,560],[140,730],[24,860]],[[890,560],[940,730],[1056,860]]];
const q=(p,t)=>[0,1].map(k=>(1-t)*(1-t)*p[0][k]+2*t*(1-t)*p[1][k]+t*t*p[2][k]);
function string(p,n){const pts=[];for(let i=0;i<=n;i++)pts.push(q(p,i/n));line(pts,'rgba(70,45,35,.55)',1.6);pts.forEach(([a,b],i)=>{if(!i)return;glow(a,b+5,19,'rgba(255,200,90,.75)');dot(a,b+5,4.2,['#FFF3C4','#FFF3C4','#FF9A7A','#FFF3C4','#BFEBA8'][i%5])})}
tiers.forEach((p,i)=>string(p,[11,11,11,11,13,13][i]));
for(const[a,b,c0]of[[350,330,890],[730,330,0]].length?[]:[])0;
string([[190,560],[540,660],[890,560]],30);string([[350,330],[540,392],[730,330]],17);
glow(540,86,90,'rgba(255,170,70,.45)');const st=[];for(let i=0;i<10;i++){const r=i%2?14:33,t=i*Math.PI/5-Math.PI/2;st.push([540+Math.cos(t)*r,86+Math.sin(t)*r])}poly(st,'#FFD23F');x.strokeStyle='#B8741C';x.lineWidth=3;x.lineJoin='round';x.stroke();
/* 题字 */
x.fillStyle='#FBF2DE';x.fillRect(0,1215,W,225);line([[0,1215],[W,1215]],'#C9A86A',3);
txt('来了就好。',540,1310,70,'#2F4A38',KAI,700,14);txt('圣诞快乐',540,1362,30,'#B23A2C',KAI,700,18);brand('#2F4A38',1412);
grain(.07,130000);
