// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node verse.js <任意目录> <输出目录> <仓库根>
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [S,O,R]=process.argv.slice(2);const u=(f,m)=>`data:${m};base64,`+fs.readFileSync(f).toString('base64');
const A={logo:u(R+'/icons/icon.svg','image/svg+xml')};
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');const vs=['tram','bay','nets','stolen'];
for(const v of vs){const url=await p.evaluate(async([A,v])=>{
const logo=new Image();logo.src=A.logo;await logo.decode();
const W=1620,H=2160,c=document.getElementById('c');c.width=W;c.height=H;const g=c.getContext('2d');
let seed=53;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
const lg=(x0,y0,x1,y1,st)=>{const l=g.createLinearGradient(x0,y0,x1,y1);st.forEach(s=>l.addColorStop(...s));return l};
const rad=(x,y,R,st)=>{const l=g.createRadialGradient(x,y,0,x,y,R);st.forEach(s=>l.addColorStop(...s));g.fillStyle=l;g.fillRect(x-R,y-R,R*2,R*2)};
const fill=(pts,f)=>{g.fillStyle=f;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.closePath();g.fill()};
const line=(pts,col,w)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();pts.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.stroke()};
const cream=a=>`rgba(244,234,212,${a})`,serif='"Songti SC",serif';
const sky=(hz,st)=>{g.fillStyle=lg(0,0,0,hz,st);g.fillRect(0,0,W,hz)};
const stars=(n,maxy)=>{for(let i=0;i<n;i++){const x=r()*W,y=r()*r()*maxy;g.fillStyle=cream((.12+r()*.55)*(1-y/maxy));g.beginPath();g.arc(x,y,r()<.025?2.6:.5+r()*1.1,0,7);g.fill()}};
const clouds=(hz,n)=>{for(let i=0;i<n;i++){const y=hz-30-r()*r()*380,x=r()*W;g.save();g.filter=`blur(${8+r()*10}px)`;g.fillStyle=r()<.5?'rgba(255,190,150,.15)':'rgba(28,28,66,.28)';g.beginPath();g.ellipse(x,y,100+r()*330,2+r()*8,0,0,7);g.fill();g.restore()}};
const hills=(y,amp,col,k)=>{const pts=[[0,H]];for(let x=0;x<=W;x+=20)pts.push([x,y-amp*(Math.sin(x/230+k)*.5+Math.sin(x/97+k*2)*.22+.6)-r()*5]);pts.push([W,H]);fill(pts,col)};
const tree=(x,y,h,col)=>{for(let i=0;i<46;i++){const t=r(),yy=y-h*(.12+t*.88),w=h*.22*(1-Math.pow(t,2)*.75);g.fillStyle=col;g.beginPath();g.ellipse(x+(r()-.5)*w*1.7,yy,w*(.35+r()*.5),h*.045*(1+r()),0,0,7);g.fill()}line([[x,y],[x,y-h*.55]],col,h*.028)};
const lampGlow=(x,y,R,a=1)=>rad(x,y,R,[[0,`rgba(255,242,208,${.95*a})`],[.09,`rgba(255,222,160,${.45*a})`],[.4,`rgba(255,210,145,${.1*a})`],[1,'rgba(255,210,145,0)']]);
const pole=(x,y0,y1,w=6)=>{line([[x,y0],[x,y1]],'#0C1124',w);lampGlow(x,y1,150);g.fillStyle='#FFF6DC';g.fillRect(x-14,y1-5,28,9)};
const tiny=(x,y,R)=>{rad(x,y,R*4,[[0,'rgba(226,245,120,.35)'],[1,'rgba(226,245,120,0)']]);g.fillStyle='#D3E85A';g.beginPath();g.arc(x,y,R,0,7);g.fill();g.strokeStyle='#F8FCE4';g.lineWidth=R*.13;for(const d of[-1,1]){g.beginPath();g.moveTo(x+d*R*.68,y-R*.72);g.quadraticCurveTo(x+d*R*.05,y,x+d*R*.68,y+R*.72);g.stroke()}};
const T=(s,x,y,sz,col,ls=0,al='center')=>{g.font=`400 ${sz}px ${serif}`;g.fillStyle=col;g.letterSpacing=ls+'px';g.textAlign='left';const w=g.measureText(s).width-ls;g.fillText(s,al==='center'?x-w/2:x,y)};
const V=(s,x,y,sz,col,step)=>[...s].forEach((ch,i)=>T(ch,x,y+i*step,sz,col));
const court=(hz,z0,hc,cx=810,al=.8)=>{const f=1500,P=(X,Z)=>[cx+f*X/(z0+Z),hz+f*hc/(z0+Z)];
 const seg=(X1,Z1,X2,Z2,a=al,wm=.09)=>{const dx=X2-X1,dz=Z2-Z1,L=Math.hypot(dx,dz),nx=-dz/L*wm/2,nz=dx/L*wm/2;fill([P(X1+nx,Z1+nz),P(X2+nx,Z2+nz),P(X2-nx,Z2-nz),P(X1-nx,Z1-nz)],cream(a))};
 fill([P(-7.5,-3),P(7.5,-3),P(7.5,27),P(-7.5,27)],'#1D4A3E');fill([P(-5.5,0),P(5.5,0),P(5.5,23.77),P(-5.5,23.77)],'#3C7F62');
 for(const X of[-5.485,-4.115,4.115,5.485])seg(X,0,X,23.77);for(const Z of[0,23.77])seg(-5.53,Z,5.53,Z,al,.14);for(const Z of[5.49,18.28])seg(-4.115,Z,4.115,Z);seg(0,5.49,0,18.28);
 const n=[P(-6.4,11.885),P(6.4,11.885)],nh=f/(z0+11.885);g.fillStyle='rgba(6,14,22,.45)';g.fillRect(n[0][0],n[0][1]-nh,n[1][0]-n[0][0],nh);g.fillStyle=cream(.9);g.fillRect(n[0][0],n[0][1]-nh-2,n[1][0]-n[0][0],4);return P};
const ink='#070B17',ground=(hz,a,bb)=>{g.fillStyle=lg(0,hz,0,H,[[0,a],[1,bb]]);g.fillRect(0,hz,W,H-hz)};
const dusk=(hz,warm='#EDB27E')=>{sky(hz,[[0,'#080D26'],[.42,'#17214B'],[.7,'#4A3C6C'],[.87,'#A96A72'],[1,warm]]);stars(420,hz*.7);clouds(hz,36)};
const rr=(x,y,w,h,rad_,f)=>{g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,rad_);g.fill()};
if(v==='tram'){ // 有朋自远方来：墨尔本 W 型老电车
 const hz=1540;dusk(hz);
 // 远处：艺术中心尖塔、弗林德斯车站的穹顶与钟
 const far='rgba(30,32,68,.92)';line([[1390,hz],[1420,1010]],far,6);line([[1450,hz],[1420,1010]],far,6);line([[1420,1010],[1420,860]],far,3);for(let y=1080;y<hz;y+=52){const k=(y-1010)/(hz-1010)*30;line([[1420-k,y],[1420+k,y+30]],far,2);line([[1420+k,y],[1420-k,y+30]],far,2)}
 g.fillStyle=far;g.fillRect(40,1250,190,hz-1250);g.beginPath();g.ellipse(135,1190,74,86,0,Math.PI,0);g.fill();g.fillRect(61,1190,148,64);line([[135,1105],[135,1062]],far,5);g.fillStyle='rgba(255,226,170,.85)';g.beginPath();g.arc(135,1212,22,0,7);g.fill();line([[135,1212],[135,1198]],ink,3);line([[135,1212],[146,1216]],ink,3);
 hills(hz+4,26,'#1C2040',2.6);ground(hz,'#17252F','#04090E');
 const cream1='#EBDDB4',green='#14503F',dk='#0C2F27',gold='#D9B25F';
 rad(810,1360,860,[[0,'rgba(255,214,145,.24)'],[1,'rgba(255,214,145,0)']]);
 for(const[a,bb]of[[620,640],[705,722]])line([[0,a],[W,bb]],'rgba(5,9,20,.8)',3);line([[0,590],[W,700]],'rgba(5,9,20,.45)',2);
 line([[835,1078],[985,668]],ink,7);g.fillStyle=ink;g.beginPath();g.arc(985,668,9,0,7);g.fill();rr(805,1064,60,22,6,ink);
 // 车顶：银灰弧顶 + 带气窗的高顶
 rr(250,1076,1120,74,[34,34,8,8],'#8E99A0');rr(232,1122,1156,44,[22,22,4,4],'#AEB6B8');for(let x=420;x<1200;x+=74)rr(x,1096,52,20,5,lg(0,1096,0,1116,[[0,'#FFE9B8'],[1,'#E9A862']]));
 const x0=190,x1=1430,top=1160,belt=1356,bot=1500;
 rr(x0,top,x1-x0,bot-top+4,[46,46,20,20],green);rr(x0+8,top+10,x1-x0-16,belt-top-6,[34,34,0,0],cream1);
 const glow=(y0,y1)=>lg(0,y0,0,y1,[[0,'#FFF3CC'],[1,'#EFAE64']]);
 const win=(x,w,y,h)=>{rr(x-5,y-5,w+10,h+10,12,'#6E4A28');rr(x,y,w,h,8,glow(y,y+h));line([[x,y+38],[x+w,y+38]],'#6E4A28',5);line([[x+w/2,y],[x+w/2,y+38]],'#6E4A28',4)};
 // 两端驾驶室、两节车厢、中间敞开的低地台车门
 for(const x of[214,1330])win(x,76,1204,136);
 for(let i=0;i<4;i++){win(322+i*92,76,1204,136);win(938+i*92,76,1204,136)}
 rr(696,1188,230,340,[14,14,0,0],dk);rr(708,1198,100,318,6,glow(1198,1516));rr(814,1198,100,318,6,glow(1198,1516));for(const x of[758,864]){line([[x,1210],[x,1500]],'#9A6A36',7)}line([[696,1516],[926,1516]],gold,9);rr(706,1528,210,14,4,ink);
 // 车厢里的拉手吊环，一把球拍靠在窗边
 for(let i=0;i<4;i++)for(const x of[360+i*92,976+i*92]){line([[x,1244],[x,1266]],'rgba(80,48,24,.8)',3);g.strokeStyle='rgba(80,48,24,.8)';g.lineWidth=3;g.beginPath();g.arc(x,1275,9,0,7);g.stroke()}
 g.save();g.translate(1052,1338);g.rotate(.24);g.strokeStyle='#3A2414';g.lineWidth=7;g.beginPath();g.ellipse(0,-84,25,34,0,0,7);g.stroke();g.lineWidth=1.5;for(let k=-18;k<=18;k+=9){line([[k,-112],[k,-56]],'#3A2414',1.5);line([[-22,-84+k],[22,-84+k]],'#3A2414',1.5)}line([[0,-52],[0,0]],'#3A2414',10);g.restore();
 // 腰线：双金线、车号
 for(const[a,bb]of[[x0,696],[926,x1]]){line([[a+14,belt+14],[bb-14,belt+14]],gold,6);line([[a+22,belt+28],[bb-22,belt+28]],gold,2);g.strokeStyle=gold;g.lineWidth=3;g.beginPath();g.roundRect(a+36,belt+48,bb-a-72,80,14);g.stroke()}
 T('983',443,belt+106,54,gold,6);T('983',1178,belt+106,54,gold,6);
 // 目的地牌与线路灯箱
 rr(1196,1058,196,82,12,ink);rr(1208,1070,172,58,6,'#F6EBC8');T('球 场',1294,1112,40,'#14221D',8);
 rr(232,1076,86,64,10,ink);T('35',275,1123,40,'#F6EBC8',2);
 // 车灯、排障栅、转向架
 for(const x of[x0+6,x1-6]){lampGlow(x,1452,96);g.fillStyle='#FFF6DC';g.beginPath();g.arc(x,1452,15,0,7);g.fill()}
 rr(x0+24,bot,x1-x0-48,26,8,dk);for(const x of[x0-4,x1-92]){for(let k=0;k<=96;k+=16)line([[x+k,bot+18],[x+k-6,bot+70]],ink,5);line([[x,bot+44],[x+96,bot+44]],ink,5)}
 for(const c0 of[420,1200]){rr(c0-130,bot+24,260,30,12,ink);for(const k of[-70,70]){g.fillStyle=ink;g.beginPath();g.arc(c0+k,bot+66,38,0,7);g.fill();g.strokeStyle='#4A5560';g.lineWidth=4;g.beginPath();g.arc(c0+k,bot+66,20,0,7);g.stroke()}}
 // 轨道、倒影、站牌、梧桐落叶
 for(const y of[bot+108,bot+138])line([[0,y],[W,y]],cream(.32),4);
 g.save();g.filter='blur(14px)';for(let i=0;i<4;i++)for(const x of[322+i*92,938+i*92])fill([[x,1668],[x+76,1668],[x+92,1850],[x-16,1850]],'rgba(255,206,140,.09)');fill([[708,1668],[914,1668],[960,1900],[662,1900]],'rgba(255,206,140,.13)');g.restore();
 line([[1530,1660],[1530,1300]],ink,11);rr(1490,1262,80,100,14,'#1F6B4F');rr(1498,1270,64,84,8,cream1);T('15',1530,1328,40,'#14503F',0);
 for(let i=0;i<34;i++){const x=r()*W,y=1672+r()*190;g.save();g.translate(x,y);g.rotate(r()*3);g.fillStyle=`rgba(${190+r()*50|0},${110+r()*40|0},55,${.35+r()*.4})`;g.beginPath();g.ellipse(0,0,7+r()*8,3+r()*3,0,0,7);g.fill();g.restore()}
 tiny(1250,1688,13);
 T('有朋自远方来',810,340,128,cream(.97),38);g.fillStyle=cream(.4);g.fillRect(770,414,80,2);T('不亦打球乎',810,520,62,cream(.82),34);
}else if(v==='bay'){ // 天涯若比邻：海湾尽头一盏盏灯
 const hz=1160;dusk(hz,'#F0BC86');hills(hz+2,30,'#1B1F40',5);ground(hz,'#3C3A5E','#050A17');
 for(let i=0;i<520;i++){const t=Math.pow(r(),1.4),y=hz+10+t*(H-hz-240),wd=10+r()*80*(.3+t);g.fillStyle=r()<.55?`rgba(240,170,140,${.04+.16*(1-t)})`:`rgba(10,14,40,${.2})`;g.fillRect(r()*W-wd/2,y,wd,2.5)}
 const streak=(x,y,len)=>{for(let k=0;k<len;k+=9){const wd=26*(1-k/len)+5+r()*12;g.fillStyle=`rgba(255,212,142,${.55*(1-k/len)})`;g.fillRect(x-wd/2+(r()-.5)*9,y+k,wd,3)}};
 for(let i=0;i<34;i++){const x=40+r()*1540,y=hz-4-r()*10;g.fillStyle='#FFD591';g.fillRect(x,y,3,3);if(r()<.6)streak(x,hz+6,40+r()*120)}
 fill([[-20,1500],[760,1452],[764,1470],[-20,1540]],ink);for(let x=30;x<760;x+=92)line([[x,1525-x*.06],[x,1610-x*.09]],ink,12);
 [[80,190],[310,165],[540,140],[748,116]].forEach(([x,h])=>{const y=1497-x*.062;pole(x,y,y-h,4);streak(x,y+120-x*.05,300-x*.2)});
 tiny(724,1436,12);
 V('天涯若比邻',1390,340,92,cream(.97),128);V('异乡灯下见',1260,470,36,cream(.66),54);
}else if(v==='nets'){ // 相逢何必曾相识：网两边各靠一把拍
 const hz=1500;dusk(hz,'#F4C38C');rad(810,hz,800,[[0,'rgba(255,224,165,.75)'],[.3,'rgba(255,196,130,.25)'],[1,'rgba(255,196,130,0)']]);
 hills(hz+4,26,'#201E38',1.4);ground(hz,'#2A3A38','#050D0E');
 const top=1400,cord=x=>top+30*Math.sin(Math.PI*(x-90)/1440);g.save();g.beginPath();g.moveTo(90,cord(90));for(let x=90;x<=1530;x+=30)g.lineTo(x,cord(x));g.lineTo(1530,1700);g.lineTo(90,1700);g.clip();
 for(let x=90;x<=1530;x+=38)line([[x,top-10],[x,1700]],'rgba(6,9,18,.6)',2.6);for(let y=top+40;y<1700;y+=38)line([[90,y],[1530,y]],'rgba(6,9,18,.6)',2.6);g.restore();
 g.strokeStyle=cream(.93);g.lineWidth=15;g.beginPath();for(let x=90;x<=1530;x+=20)x>90?g.lineTo(x,cord(x)):g.moveTo(x,cord(x));g.stroke();
 line([[90,cord(90)-30],[90,1712]],ink,24);line([[1530,cord(1530)-30],[1530,1712]],ink,24);line([[60,1704],[1560,1704]],cream(.45),7);
 const racket=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);g.strokeStyle=ink;g.lineWidth=18;g.beginPath();g.ellipse(0,-285,78,104,0,0,7);g.stroke();g.save();g.beginPath();g.ellipse(0,-285,70,96,0,0,7);g.clip();for(let k=-100;k<=100;k+=18){line([[k,-400],[k,-170]],ink,2.4);line([[-80,-285+k],[80,-285+k]],ink,2.4)}g.restore();line([[-45,-200],[0,-132]],ink,14);line([[45,-200],[0,-132]],ink,14);line([[0,-134],[0,-70]],ink,19);line([[0,-80],[0,0]],ink,30);g.restore()};
 racket(560,1700,.3);racket(1060,1700,-.3);tiny(810,1684,17);
 T('相逢何必曾相识',810,340,112,cream(.97),30);g.fillStyle=cream(.4);g.fillRect(770,412,80,2);T('网两边，打过就认得了',810,500,40,cream(.74),14);
}else{ // 偷得浮生一局闲：楼里的灯灭了，场上的灯亮了
 const hz=1420;dusk(hz);
 [[0,190,700],[200,150,520],[360,120,820],[490,170,400],[1180,140,460],[1330,120,660],[1460,170,540]].forEach(([x,w,h])=>{g.fillStyle='#0D1330';g.fillRect(x,hz-h,w-8,h);for(let y=hz-h+24;y<hz-30;y+=34)for(let k=18;k<w-34;k+=30)if(r()<.11){g.fillStyle=`rgba(255,208,135,${.4+r()*.55})`;g.fillRect(x+k,y,12,16)}});
 ground(hz,'#132A2C','#040B0E');rad(810,1640,760,[[0,'rgba(255,224,160,.5)'],[1,'rgba(255,224,160,0)']]);
 const P=court(hz,24,6);for(const Z of[22,4])for(const X of[-7.6,7.6]){const[x,y]=P(X,Z);pole(x,y,y-1500*8/(24+Z),5)}const[bx,by]=P(-1.4,4);tiny(bx,by-10,11);
 V('偷得浮生一局闲',910,250,78,cream(.97),104);V('下班了',790,270,36,cream(.66),54);
}
rad(810,H*.55,1700,[[0,'rgba(0,0,0,0)'],[.62,'rgba(0,0,0,0)'],[1,'rgba(2,5,16,.6)']]);
const s0=62;g.font=`400 40px ${serif}`;g.letterSpacing='16px';const tw=g.measureText('南伴球').width-16,lx=(W-s0-24-tw)/2,ly=H-190;
g.save();g.beginPath();g.roundRect(lx,ly,s0,s0,15);g.clip();g.drawImage(logo,lx,ly,s0,s0);g.restore();g.fillStyle=cream(.94);g.textAlign='left';g.fillText('南伴球',lx+s0+24,ly+45);
g.font='300 21px "PingFang SC"';g.letterSpacing='9px';const t='CLUB SOCIAL NIGHTS · MELBOURNE',w2=g.measureText(t).width-9;g.fillStyle=cream(.5);g.fillText(t,810-w2/2,H-72);
const n=g.getImageData(0,0,W,H),d=n.data;for(let i=0;i<d.length;i+=4){const e=(r()-.5)*9;d[i]+=e;d[i+1]+=e;d[i+2]+=e}g.putImageData(n,0,0);
return c.toDataURL('image/jpeg',.94)},[A,v]);fs.writeFileSync(`${O}/verse-${v}.jpg`,Buffer.from(url.split(',')[1],'base64'))}
await p.setViewportSize({width:1600,height:530});await p.setContent('<body style="margin:0;display:flex;background:#888;gap:4px">'+vs.map(v=>`<img style="width:397px;height:529px" src="${u(O+'/verse-'+v+'.jpg','image/jpeg')}">`).join(''));await p.screenshot({path:S+'/q-看.jpg',type:'jpeg',quality:70});await b.close()})();
