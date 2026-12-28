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
if(v==='tram'){ // 有朋自远方来：墨尔本老电车亮着窗进站
 const hz=1540;dusk(hz);hills(hz+4,34,'#1C2040',2.6);ground(hz,'#17252F','#04090E');
 for(const[x,h]of[[90,300],[1500,360],[1390,190]])tree(x,hz+30,h,'#0A1022');
 const x=230,y=1190,w=1080,h=330;rad(x+w/2,y+h/2,820,[[0,'rgba(255,214,145,.22)'],[1,'rgba(255,214,145,0)']]);
 for(const yy of[690,760])line([[0,yy],[W,yy+10]],'rgba(5,9,20,.8)',3);line([[760,y-40],[880,705]],ink,7);line([[700,y-40],[760,y-40]],ink,9);
 rr(x+60,y-42,w-120,60,30,'#0E2E28');rr(x,y,w,h,60,'#123D33');rr(x,y+205,w,30,0,'#E9DDB8');rr(x+14,y+h-14,w-28,34,12,ink);
 for(let i=0;i<9;i++){const wx=x+48+i*111;rr(wx,y+44,86,140,[14,14,6,6],lg(0,y+44,0,y+184,[[0,'#FFF0C2'],[1,'#F2B66C']]));line([[wx+43,y+90],[wx+43,y+184]],'rgba(18,61,51,.8)',5)}
 for(const k of[180,290,790,900]){g.fillStyle=ink;g.beginPath();g.arc(x+k,y+h+26,36,0,7);g.fill()}
 rr(x+170,y-70,w-340,34,[14,14,0,0],'#0E2E28');
 rr(x+w-214,y-64,150,44,8,'#F6EBC8');T('球 场',x+w-139,y-32,30,'#14221D',6);
 line([[x+30,y+262],[x+w-30,y+262]],'#D9B25F',4);T('983',x+w/2,y+305,44,'#D9B25F',6);
 for(const x0 of[x-6,x+w-74])for(let k=0;k<=80;k+=16)line([[x0+k,y+h+16],[x0+k-5,y+h+50]],ink,4);
 lampGlow(x+w+4,y+250,130);for(const yy of[y+h+64,y+h+92])line([[0,yy],[W,yy]],cream(.3),4);
 g.save();g.filter='blur(16px)';for(let i=0;i<9;i++)fill([[x+52+i*111,1630],[x+130+i*111,1630],[x+150+i*111,1800],[x+32+i*111,1800]],'rgba(255,206,140,.09)');g.restore();
 pole(130,1560,900,7);tiny(1200,1662,13);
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
g.save();g.translate(810,H-200);g.scale(1.5,1.5);g.fillStyle='#C6EA3D';g.beginPath();g.arc(-14,-4,11,0,7);g.fill();g.beginPath();g.arc(6,8,7,0,7);g.fill();g.strokeStyle='#0B3B2A';g.lineWidth=2.5;g.stroke();g.restore();
g.font='700 58px "PingFang SC"';g.letterSpacing='20px';g.fillStyle=cream(.96);g.textAlign='left';g.fillText('南伴球',810-(g.measureText('南伴球').width-20)/2,H-128);
g.font='300 21px "PingFang SC"';g.letterSpacing='9px';const t='CLUB SOCIAL NIGHTS · MELBOURNE',w2=g.measureText(t).width-9;g.fillStyle=cream(.5);g.fillText(t,810-w2/2,H-72);
g.font='300 19px "PingFang SC"';g.letterSpacing='3px';{const t2='W  W  W  .  NANBANQIU  .  A  P  P',w3=g.measureText(t2).width-3;g.fillStyle=cream(.32);g.fillText(t2,810-w3/2,H-32);}
const n=g.getImageData(0,0,W,H),d=n.data;for(let i=0;i<d.length;i+=4){const e=(r()-.5)*9;d[i]+=e;d[i+1]+=e;d[i+2]+=e}g.putImageData(n,0,0);
return c.toDataURL('image/jpeg',.94)},[A,v]);fs.writeFileSync(`${O}/verse-${v}.jpg`,Buffer.from(url.split(',')[1],'base64'))}
await p.setViewportSize({width:1600,height:530});await p.setContent('<body style="margin:0;display:flex;background:#888;gap:4px">'+vs.map(v=>`<img style="width:397px;height:529px" src="${u(O+'/verse-'+v+'.jpg','image/jpeg')}">`).join(''));await p.screenshot({path:S+'/q-看.jpg',type:'jpeg',quality:70});await b.close()})();
