// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node poem.js <任意目录> <输出目录> <仓库根>
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [S,O,R]=process.argv.slice(2);const u=(f,m)=>`data:${m};base64,`+fs.readFileSync(f).toString('base64');
const A={logo:u(R+'/icons/icon.svg','image/svg+xml')};
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');const vs=['lanshan','yiju','wall','square'];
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
if(v==='lanshan'){ // 灯火阑珊处：暮野小路尽头一片亮着的场
 const hz=1330;sky(hz,[[0,'#060B22'],[.4,'#101C45'],[.7,'#39386A'],[.86,'#8C5E76'],[.95,'#D89270'],[1,'#F2C290']]);stars(520,hz*.8);clouds(hz,40);
 hills(hz+10,66,'#232849',1);hills(hz+60,50,'#172039',3.4);g.fillStyle=lg(0,hz+30,0,H,[[0,'#122531'],[1,'#040B10']]);g.fillRect(0,hz+40,W,H);
 for(let i=0;i<70;i++){const x=r()*W,y=hz+4+r()*60;g.fillStyle=`rgba(255,206,130,${.3+r()*.6})`;g.fillRect(x,y,3,3)}
 const cx=1030,cy=1450;rad(cx,cy-30,430,[[0,'rgba(255,224,158,.62)'],[.3,'rgba(255,214,150,.20)'],[1,'rgba(255,214,150,0)']]);
 fill([[cx-110,cy-22],[cx+110,cy-22],[cx+165,cy+44],[cx-165,cy+44]],'#A9D08A');[[cx-55,cx-82],[cx+55,cx+82],[cx,cx]].forEach(([a,bb])=>line([[a,cy-18],[bb,cy+40]],cream(.85),2.5));line([[cx-135,cy+9],[cx+135,cy+9]],cream(.95),3);
 for(const x of[cx-140,cx-55,cx+55,cx+140])pole(x,cy+2,cy-108,3);
 g.save();g.filter='blur(2px)';g.fillStyle=lg(0,cy+40,0,H,[[0,'rgba(255,214,150,.55)'],[1,'rgba(150,150,170,.10)']]);g.beginPath();g.moveTo(cx-16,cy+46);g.bezierCurveTo(cx-60,1640,380,1620,470,1810);g.bezierCurveTo(540,1960,470,2060,330,H);g.lineTo(690,H);g.bezierCurveTo(800,2020,720,1880,630,1780);g.bezierCurveTo(540,1660,cx+10,1660,cx+16,cy+46);g.fill();g.restore();
 for(const[x,h]of[[120,330],[230,230],[1500,290],[1420,180],[60,200]])tree(x,hz+110+r()*60,h,'#08101F');
 V('灯火阑珊处',260,330,92,cream(.97),128);V('蓦然回首，球场还亮着',140,350,34,cream(.62),52);
}else if(v==='yiju'){ // 能打一局无：长椅上两把拍，一盏灯
 const hz=1540;sky(hz,[[0,'#0A1028'],[.45,'#1C2550'],[.72,'#54426E'],[.87,'#B06F6E'],[1,'#EDB27E']]);stars(360,hz*.6);clouds(hz,34);
 hills(hz+6,40,'#1E2140',2);g.fillStyle=lg(0,hz,0,H,[[0,'#152B2E'],[1,'#050E10']]);g.fillRect(0,hz,W,H-hz);
 const ink='#070B17',lx=1220,by=1650;g.save();g.translate(lx-330,by+90);g.scale(1,.2);rad(0,0,640,[[0,'rgba(255,214,145,.55)'],[1,'rgba(255,214,145,0)']]);g.restore();
 line([[lx,by+100],[lx,640]],ink,14);line([[lx,640],[lx-150,640]],ink,10);fill([[lx-196,646],[lx-108,646],[lx-126,676],[lx-178,676]],ink);
 g.save();g.filter='blur(30px)';fill([[lx-176,678],[lx-128,678],[lx+60,by+80],[lx-760,by+80]],'rgba(255,218,155,.13)');g.restore();lampGlow(lx-152,684,230);
 const bx0=420,bx1=1080,seat=1570;for(const y of[seat,seat-92,seat-142])line([[bx0,y],[bx1,y]],ink,y===seat?26:18);
 for(const x of[bx0+40,bx1-40]){line([[x,seat],[x-6,by+92]],ink,17);line([[x,seat-150],[x,seat]],ink,13)}
 const racket=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);g.strokeStyle=ink;g.lineWidth=17;g.beginPath();g.ellipse(0,-262,68,92,0,0,7);g.stroke();g.lineWidth=2;g.strokeStyle='rgba(12,16,34,.85)';g.save();g.beginPath();g.ellipse(0,-262,62,86,0,0,7);g.clip();for(let k=-80;k<=80;k+=17){g.beginPath();g.moveTo(k,-360);g.lineTo(k,-165);g.stroke();g.beginPath();g.moveTo(-70,-262+k);g.lineTo(70,-262+k);g.stroke()}g.restore();
  line([[-40,-190],[0,-128]],ink,13);line([[40,-190],[0,-128]],ink,13);line([[0,-132],[0,-70]],ink,17);line([[0,-78],[0,4]],ink,27);g.restore()};
 racket(690,by+84,-.2);racket(800,by+84,.2);tiny(910,seat-36,23);
 V('能打一局无',270,360,92,cream(.97),128);V('晚来天气好',400,360,46,cream(.78),70);
}else if(v==='wall'){ // 墙里球声墙外道：隔着围网看见亮着的场，门开着
 const hz=900;sky(hz,[[0,'#070D25'],[.5,'#1B2650'],[.82,'#6C4C70'],[1,'#D69474']]);stars(300,hz*.7);hills(hz+4,60,'#101B30',4);g.fillStyle='#0A1B1E';g.fillRect(0,hz,W,H-hz);
 rad(810,1230,900,[[0,'rgba(255,224,160,.45)'],[1,'rgba(255,224,160,0)']]);const P=court(hz,17,5.4);for(const Z of[22,3])for(const X of[-7.6,7.6]){const[x,y]=P(X,Z);pole(x,y,y-1500*7/(17+Z),5)}
 const[bx,bby]=P(1.6,6);tiny(bx,bby-12,13);
 // 围网 + 打开的门
 const gx0=560,gx1=1060,top=740,bot=1900;const mesh=clip=>{g.save();g.beginPath();clip();g.clip('evenodd');for(let k=-H;k<W+H;k+=64){line([[k,top],[k+(bot-top),bot]],'rgba(5,9,20,.72)',3.4);line([[k,top],[k-(bot-top),bot]],'rgba(5,9,20,.72)',3.4)}g.restore()};
 mesh(()=>{g.rect(0,top,W,bot-top);g.rect(gx0,top+170,gx1-gx0,bot-top-170)});
 for(const x of[60,gx0,gx1,1560])line([[x,top-20],[x,bot]],'#050914',18);line([[0,top],[W,top]],'#050914',14);line([[gx0,top+170],[gx1,top+170]],'#050914',12);line([[0,bot],[gx0,bot]],'#050914',22);line([[gx1,bot],[W,bot]],'#050914',22);
 const door=[[gx1,top+176],[gx1+250,top+110],[gx1+250,bot+110],[gx1,bot]];g.save();g.beginPath();door.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.clip();for(let k=-200;k<2600;k+=50){line([[k,top],[k+1300,bot+200]],'rgba(5,9,20,.7)',3);line([[k,top],[k-1300,bot+200]],'rgba(5,9,20,.7)',3)}g.restore();line([...door,door[0]],'#050914',15);
 g.fillStyle=lg(0,bot-160,0,H,[[0,'rgba(4,9,14,0)'],[.7,'rgba(4,9,14,.94)']]);g.fillRect(0,bot-160,W,H);
 T('墙里球声墙外道',810,330,108,cream(.97),30);g.fillStyle=cream(.4);g.fillRect(770,400,80,2);T('门开着，进来打一局',810,490,40,cream(.72),16);
}else{ // 一方灯火：正俯视，一片亮场如一方印
 g.fillStyle=lg(0,0,0,H,[[0,'#0B1330'],[.6,'#10213A'],[1,'#07121C']]);g.fillRect(0,0,W,H);
 for(let i=0;i<900;i++){g.fillStyle=`rgba(150,170,200,${r()*.05})`;g.beginPath();g.arc(r()*W,r()*H,8+r()*26,0,7);g.fill()}
 for(let i=0;i<130;i++){const x=r()*W,y=r()*H,a=.15+r()*.4;g.fillStyle=`rgba(255,196,120,${a})`;g.fillRect(x,y,3,3)}
 const w=430,h=w*23.77/10.97,x=810-w/2,y=600;rad(810,y+h/2,880,[[0,'rgba(255,222,158,.46)'],[.45,'rgba(255,214,150,.13)'],[1,'rgba(255,214,150,0)']]);
 g.fillStyle='#1F5445';g.fillRect(x-75,y-105,w+150,h+210);g.fillStyle='#4A9270';g.fillRect(x,y,w,h);
 g.strokeStyle=cream(.92);g.lineWidth=4;g.strokeRect(x,y,w,h);const a=w*1.372/10.97,s=h*6.4/23.77,m=y+h/2;line([[x+a,y],[x+a,y+h]],cream(.92),4);line([[x+w-a,y],[x+w-a,y+h]],cream(.92),4);line([[x+a,m-s],[x+w-a,m-s]],cream(.92),4);line([[x+a,m+s],[x+w-a,m+s]],cream(.92),4);line([[810,m-s],[810,m+s]],cream(.92),4);
 line([[x-34,m+7],[x+w+34,m+7]],'rgba(4,14,14,.6)',12);line([[x-34,m],[x+w+34,m]],cream(.98),5);
 for(const px of[x-75,x+w+75])for(const py of[y-105,m,y+h+105]){lampGlow(px,py,90);g.fillStyle='#FFF6DC';g.fillRect(px-7,py-7,14,14)}
 tiny(810+92,y+h-190,14);
 T('一方灯火',810,330,120,cream(.97),56);T('下班以后，有人在场上等',810,430,40,cream(.66),14);
}
rad(810,H*.55,1700,[[0,'rgba(0,0,0,0)'],[.62,'rgba(0,0,0,0)'],[1,'rgba(2,5,16,.6)']]);
const s0=62;g.font=`400 40px ${serif}`;g.letterSpacing='16px';const tw=g.measureText('南伴球').width-16,lx=(W-s0-24-tw)/2,ly=H-190;
g.save();g.beginPath();g.roundRect(lx,ly,s0,s0,15);g.clip();g.drawImage(logo,lx,ly,s0,s0);g.restore();g.fillStyle=cream(.94);g.textAlign='left';g.fillText('南伴球',lx+s0+24,ly+45);
g.font='300 21px "PingFang SC"';g.letterSpacing='9px';const t='CLUB SOCIAL NIGHTS · MELBOURNE',w2=g.measureText(t).width-9;g.fillStyle=cream(.5);g.fillText(t,810-w2/2,H-72);
const n=g.getImageData(0,0,W,H),d=n.data;for(let i=0;i<d.length;i+=4){const e=(r()-.5)*9;d[i]+=e;d[i+1]+=e;d[i+2]+=e}g.putImageData(n,0,0);
return c.toDataURL('image/jpeg',.94)},[A,v]);fs.writeFileSync(`${O}/poem-${v}.jpg`,Buffer.from(url.split(',')[1],'base64'))}
await p.setViewportSize({width:1600,height:530});await p.setContent('<body style="margin:0;display:flex;background:#888;gap:4px">'+vs.map(v=>`<img style="width:397px;height:529px" src="${u(O+'/poem-'+v+'.jpg','image/jpeg')}">`).join(''));await p.screenshot({path:S+'/p-看.jpg',type:'jpeg',quality:70});await b.close()})();
