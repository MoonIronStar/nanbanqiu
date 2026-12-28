// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node moon.js <含 big.webp 的目录> <输出目录> <仓库根>
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [S,O,R]=process.argv.slice(2);const u=(f,m)=>`data:${m};base64,`+fs.readFileSync(f).toString('base64');
const A={ball:u(S+'/big.webp','image/webp'),logo:u(R+'/icons/icon.svg','image/svg+xml')};
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');const vs=['branch','mirror','rise','pair'];
for(const v of vs){const url=await p.evaluate(async([A,v])=>{
const load=async s=>{const i=new Image();i.src=s;await i.decode();return i};const ball=await load(A.ball),logo=await load(A.logo);
const W=1620,H=2160,c=document.getElementById('c');c.width=W;c.height=H;const g=c.getContext('2d');
let seed=41;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
const mk=(w=W,h=H)=>{const k=document.createElement('canvas');k.width=w;k.height=h;return k};
const lg=(x0,y0,x1,y1,st,q=g)=>{const l=q.createLinearGradient(x0,y0,x1,y1);st.forEach(s=>l.addColorStop(...s));return l};
const rad=(x,y,R,st,q=g)=>{const l=q.createRadialGradient(x,y,0,x,y,R);st.forEach(s=>l.addColorStop(...s));q.fillStyle=l;q.fillRect(x-R,y-R,R*2,R*2)};
const cream=a=>`rgba(244,234,212,${a})`,serif='"Songti SC",serif';
const HZ={branch:1520,mirror:1400,rise:1500,pair:1180}[v];
// 天
g.fillStyle=lg(0,0,0,HZ,[[0,'#070D27'],[.34,'#111D46'],[.62,'#323562'],[.8,'#775774'],[.91,'#C4846F'],[.97,'#E9AE7E'],[1,'#F6CF9B']]);g.fillRect(0,0,W,HZ);
for(let i=0;i<420;i++){const x=r()*W,y=r()*r()*HZ*.8,s=r()<.025?2.6:.5+r()*1.1;g.fillStyle=cream((.12+r()*.55)*(1-y/HZ));g.beginPath();g.arc(x,y,s,0,7);g.fill()}
for(let i=0;i<46;i++){const y=HZ-30-r()*r()*430,x=r()*W;g.save();g.filter=`blur(${8+r()*10}px)`;g.fillStyle=r()<.5?'rgba(255,196,150,.16)':'rgba(30,30,68,.26)';g.beginPath();g.ellipse(x,y,100+r()*330,2+r()*8,0,0,7);g.fill();g.restore()}
// 月亮球
const moon=(x,y,R,q=g)=>{for(const[k,a]of[[3.4,.11],[2.1,.16],[1.35,.30]])rad(x,y,R*k,[[0,`rgba(255,235,185,${a})`],[1/k*.95,`rgba(255,235,185,${a*.7})`],[1,'rgba(255,235,185,0)']],q);
 const s=Math.ceil(R*2.16),k=mk(s,s),z=k.getContext('2d');z.filter='saturate(.62) brightness(1.04)';z.drawImage(ball,0,0,s,s);z.filter='none';z.globalCompositeOperation='source-atop';
 z.fillStyle='rgba(255,234,190,.20)';z.fillRect(0,0,s,s);
 z.fillStyle=lg(s*.22,s*.1,s*.82,s*.95,[[0,'rgba(255,250,232,.34)'],[.45,'rgba(255,244,210,0)'],[.78,'rgba(62,58,104,.42)'],[1,'rgba(30,30,76,.78)']],z);z.fillRect(0,0,s,s);
 rad(s*.56,s*.62,s*.62,[[0,'rgba(0,0,0,0)'],[.62,'rgba(0,0,0,0)'],[.86,'rgba(255,170,120,.34)'],[1,'rgba(255,170,120,.1)']],z);
 q.drawImage(k,x-s/2,y-s/2)};
const mx=810,my={branch:640,mirror:980,rise:HZ-150,pair:470}[v],mr={branch:250,mirror:200,rise:520,pair:165}[v];
moon(mx,my,mr);
// 远处城市与树线
g.save();g.fillStyle='#1B2136';g.beginPath();g.moveTo(0,HZ);let x=0;while(x<W){const near=Math.exp(-Math.pow((x-1280)/150,2)),hh=10+r()*16+near*r()*120;const ww=14+r()*26;g.lineTo(x,HZ-hh);g.lineTo(x+ww,HZ-hh);x+=ww}g.lineTo(W,HZ);g.fill();
for(let i=0;i<170;i++){const lx=r()*W,ly=HZ-3-r()*16;g.fillStyle=`rgba(255,206,130,${.35+r()*.6})`;g.fillRect(lx,ly,2.5,2.5)}g.restore();
// 地面
g.fillStyle=lg(0,HZ,0,H,[[0,'#1F3A37'],[.3,'#102B28'],[1,'#050F10']]);g.fillRect(0,HZ,W,H-HZ);
// 球场：针孔透视
const f=1500,hc={branch:5.2,mirror:6.5,rise:5.2,pair:5}[v],z0={branch:20,mirror:18,rise:20,pair:12}[v];
const P=(X,Z)=>[810+f*X/(z0+Z),HZ+f*hc/(z0+Z)];
const quad=(a,b2,c2,d,fill,q=g)=>{q.fillStyle=fill;q.beginPath();[a,b2,c2,d].forEach((t,i)=>i?q.lineTo(...t):q.moveTo(...t));q.fill()};
const seg=(X1,Z1,X2,Z2,a=.9,wm=.09)=>{const dx=X2-X1,dz=Z2-Z1,L=Math.hypot(dx,dz),nx=-dz/L*wm/2,nz=dx/L*wm/2;quad(P(X1+nx,Z1+nz),P(X2+nx,Z2+nz),P(X2-nx,Z2-nz),P(X1-nx,Z1-nz),cream(a))};
const court=()=>{g.save();g.translate(810,P(0,12)[1]);g.scale(1,.3);rad(0,0,900,[[0,'rgba(255,218,150,.30)'],[.5,'rgba(255,214,150,.12)'],[1,'rgba(255,214,150,0)']]);g.restore();
 quad(P(-5.5,0),P(5.5,0),P(5.5,23.77),P(-5.5,23.77),'rgba(52,122,96,.55)');
 for(const X of[-5.485,-4.115,4.115,5.485])seg(X,0,X,23.77,.72);for(const Z of[0,23.77])seg(-5.53,Z,5.53,Z,.72,.14);for(const Z of[5.49,18.28])seg(-4.115,Z,4.115,Z,.72);seg(0,5.49,0,18.28,.72);
 const n=[P(-6.4,11.885),P(6.4,11.885)],nh=f*1.0/(z0+11.885);g.fillStyle='rgba(6,14,22,.42)';g.fillRect(n[0][0],n[0][1]-nh,n[1][0]-n[0][0],nh);
 for(let xx=n[0][0];xx<n[1][0];xx+=11){g.fillStyle=cream(.10);g.fillRect(xx,n[0][1]-nh,1,nh)}g.fillStyle=cream(.92);g.fillRect(n[0][0],n[0][1]-nh-3,n[1][0]-n[0][0],5);
 for(const q of n){g.fillStyle='#101A2C';g.fillRect(q[0]-4,q[1]-nh-8,8,nh+10)}};
const lamps=()=>{for(const Z of[23,4])for(const X of[-8,8]){const [lx,ly]=P(X,Z),h=f*7.5/(z0+Z);g.fillStyle='#0E1428';g.fillRect(lx-3,ly-h,6,h);rad(lx,ly-h,120,[[0,'rgba(255,240,205,.9)'],[.1,'rgba(255,222,160,.42)'],[1,'rgba(255,214,150,0)']]);g.fillStyle='#FFF6DC';g.fillRect(lx-13,ly-h-4,26,8)}};
if(v!=='pair'){court();lamps()}
if(v==='mirror'){ // 雨后：倒影
 const snap=mk();snap.getContext('2d').drawImage(c,0,0);const rf=mk(),q=rf.getContext('2d');q.translate(0,2*HZ);q.scale(1,-1);q.drawImage(snap,0,0);
 for(let y=HZ;y<H;y+=3){const t=(y-HZ)/(H-HZ),dx=Math.sin(y*.11)*(1+t*13)+(r()-.5)*t*12;g.globalAlpha=.66*(1-t*.55);g.drawImage(rf,0,y,W,3,dx,y,W,3)}g.globalAlpha=1;
 for(let i=0;i<150;i++){const t=r(),y=HZ+12+t*(H-HZ-300),wd=(20+r()*120)*(1-Math.min(1,Math.abs(r()-.5)*1.4));g.fillStyle=`rgba(255,232,188,${.05+r()*.2*(1-t)})`;g.fillRect(810+(r()-.5)*mr*1.7*(1+t*.6)-wd/2,y,wd,2)}}
if(v==='branch'){ // 桉树梢头
 g.lineCap='round';const leaf=(x,y,a,L,col)=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle=col;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(L*.45,-L*.13,L,L*.03);g.quadraticCurveTo(L*.5,L*.14,0,0);g.fill();g.restore()};
 const branch=(p0,p1,p2,w,n)=>{const at=t=>[0,1].map(i=>(1-t)**2*p0[i]+2*(1-t)*t*p1[i]+t*t*p2[i]);for(let i=1;i<=40;i++){g.strokeStyle='#060A1A';g.lineWidth=w*(1-i/44);g.beginPath();g.moveTo(...at((i-1)/40));g.lineTo(...at(i/40));g.stroke()}
  for(let i=0;i<n;i++){const t=.18+r()*.82,[x,y]=at(t),len=55+r()*75,drop=14+r()*70,ex=x+(r()-.5)*80,ey=y+drop;g.strokeStyle='#060A1A';g.lineWidth=2.2;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(ex-x)*.8,y+drop*.2,ex,ey);g.stroke();
   for(let k=0;k<3;k++)leaf(x+(ex-x)*(.55+k*.22),y+drop*(.4+k*.3),Math.PI/2+(r()-.5)*.75,len*(.7+r()*.5),'#070C1D')}};
 branch([-60,700],[300,700],[760,900],20,17);branch([-60,880],[150,900],[350,1100],11,9);branch([120,715],[300,590],[470,640],7,4);branch([1680,60],[1500,90],[1300,230],11,9)}
if(v==='pair'){ // 两颗球，赴约
 court();const balls=[[-1.2,3],[.7,3.9]];
 for(const[X,Z]of balls){const[x,y]=P(X,Z),R2=f*.6/(z0+Z);g.save();g.translate(x,y);g.rotate(X<0?.64:.36);g.filter='blur(10px)';g.fillStyle=lg(0,0,0,460,[[0,'rgba(2,10,14,.66)'],[1,'rgba(2,10,14,0)']]);g.beginPath();g.moveTo(-R2*.8,0);g.quadraticCurveTo(-R2*.7,320,0,480);g.quadraticCurveTo(R2*.7,320,R2*.8,0);g.fill();g.restore();
  const s=Math.ceil(R2*2.16),k=mk(s,s),z=k.getContext('2d');z.drawImage(ball,0,0,s,s);z.globalCompositeOperation='source-atop';z.fillStyle=lg(s*.5,0,s*.5,s,[[0,'rgba(255,214,160,.5)'],[.4,'rgba(0,0,0,0)'],[1,'rgba(10,22,52,.78)']],z);z.fillRect(0,0,s,s);g.drawImage(k,x-s/2,y-R2-s/2+R2*.12)}}
// 暗角、颗粒
rad(810,HZ,1800,[[0,'rgba(0,0,0,0)'],[.55,'rgba(0,0,0,0)'],[1,'rgba(2,5,16,.6)']]);
g.fillStyle=lg(0,H-430,0,H,[[0,'rgba(4,12,14,0)'],[1,'rgba(4,12,14,.92)']]);g.fillRect(0,H-430,W,430);
const T=(s,x,y,font,col,ls=0,al='center')=>{g.font=font;g.fillStyle=col;g.letterSpacing=ls+'px';g.textAlign='left';const w=g.measureText(s).width-ls;g.fillText(s,al==='center'?x-w/2:x,y);return w};
g.save();g.shadowColor='rgba(6,10,30,.7)';g.shadowBlur=22;
const vert=(s,x,y,sz,col,step,wt=400)=>[...s].forEach((ch,i)=>T(ch,x,y+i*step,`${wt} ${sz}px ${serif}`,col));
if(v==='branch'){vert('人约黄昏后',1400,640,86,cream(.97),118);vert('月上树梢头',1280,760,38,cream(.62),56)}
if(v==='mirror'){vert('人约黄昏后',1390,330,92,cream(.97),126);vert('雨停了，场子见',1270,450,34,cream(.62),50)}
if(v==='rise'){T('人约黄昏后',810,420,`400 138px ${serif}`,cream(.98),50);g.fillStyle=cream(.45);g.fillRect(770,488,80,2);T('墨尔本 · 俱乐部 Social Night',810,566,`400 34px ${serif}`,cream(.72),12)}
if(v==='pair'){vert('人约黄昏后',1400,300,82,cream(.97),112);vert('一起打一局',1286,412,34,cream(.62),50)}
// 落款
const s0=62;g.font=`400 40px ${serif}`;g.letterSpacing='16px';const tw=g.measureText('南伴球').width-16,lx=(W-s0-24-tw)/2,ly=H-190;
g.shadowBlur=0;g.save();g.beginPath();g.roundRect(lx,ly,s0,s0,15);g.clip();g.drawImage(logo,lx,ly,s0,s0);g.restore();g.fillStyle=cream(.94);g.textAlign='left';g.fillText('南伴球',lx+s0+24,ly+45);
T('CLUB SOCIAL NIGHTS · MELBOURNE',810,H-72,'300 21px "PingFang SC"',cream(.5),9);g.restore();
const n=g.getImageData(0,0,W,H),d=n.data;for(let i=0;i<d.length;i+=4){const e=(r()-.5)*9;d[i]+=e;d[i+1]+=e;d[i+2]+=e}g.putImageData(n,0,0);
return c.toDataURL('image/jpeg',.94)},[A,v]);fs.writeFileSync(`${O}/moon-${v}.jpg`,Buffer.from(url.split(',')[1],'base64'))}
await p.setViewportSize({width:1600,height:530});await p.setContent('<body style="margin:0;display:flex;background:#888;gap:4px">'+vs.map(v=>`<img style="width:397px;height:529px" src="${u(O+'/moon-'+v+'.jpg','image/jpeg')}">`).join(''));await p.screenshot({path:S+'/m-看.jpg',type:'jpeg',quality:68});await b.close()})();
