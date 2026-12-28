// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node calm.js <含 big.webp 的目录（newball.py 出的大球）> <输出目录> <仓库根>
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [S,O,R]=process.argv.slice(2);const u=(f,m)=>`data:${m};base64,`+fs.readFileSync(f).toString('base64');
const A={ball:u(S+'/big.webp','image/webp'),logo:u(R+'/icons/icon.svg','image/svg+xml')};
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');const vs=['dusk','lamp','shadow','net'];
for(const v of vs){const url=await p.evaluate(async([A,v])=>{
const load=async s=>{const i=new Image();i.src=s;await i.decode();return i};const ball=await load(A.ball),logo=await load(A.logo);
const W=1620,H=2160,c=document.getElementById('c');c.width=W;c.height=H;const g=c.getContext('2d');
let seed=31;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
const grad=(x0,y0,x1,y1,st)=>{const l=g.createLinearGradient(x0,y0,x1,y1);st.forEach(s=>l.addColorStop(...s));return l};
const rad=(x,y,R,st)=>{const l=g.createRadialGradient(x,y,0,x,y,R);st.forEach(s=>l.addColorStop(...s));g.fillStyle=l;g.fillRect(x-R,y-R,R*2,R*2)};
const rect=(x,y,w,h,f)=>{g.fillStyle=f;g.fillRect(x,y,w,h)};
const line=(pts,col,w)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.stroke()};
const tint=(R,shade,warm,ang=[.2,.12,.85,.92])=>{const s=Math.ceil(R*2.16),k=document.createElement('canvas');k.width=k.height=s;const z=k.getContext('2d');z.drawImage(ball,0,0,s,s);z.globalCompositeOperation='source-atop';const l=z.createLinearGradient(s*ang[0],s*ang[1],s*ang[2],s*ang[3]);l.addColorStop(0,warm);l.addColorStop(.42,'rgba(0,0,0,0)');l.addColorStop(1,shade);z.fillStyle=l;z.fillRect(0,0,s,s);return k};
const T=(s,x,y,f,col,ls=0,al='center')=>{g.font=f;g.fillStyle=col;g.letterSpacing=ls+'px';g.textAlign='left';const w=g.measureText(s).width-ls;g.fillText(s,al=='center'?x-w/2:x,y)};
const V=(s,x,y,size,col,gap,wt=400)=>[...s].forEach((ch,i)=>T(ch,x,y+i*(size+gap),`${wt} ${size}px "Songti SC",serif`,col));
const LOGO=(col,y=1990)=>{const s=68;g.font='400 42px "Songti SC"';g.letterSpacing='14px';const tw=g.measureText('南伴球').width-14,x=(W-s-26-tw)/2;g.save();g.beginPath();g.roundRect(x,y,s,s,16);g.clip();g.drawImage(logo,x,y,s,s);g.restore();g.fillStyle=col;g.textAlign='left';g.fillText('南伴球',x+s+26,y+49);T('CLUB SOCIAL NIGHTS',W/2,y+126,'300 22px "PingFang SC"',col.replace(/[\d.]+\)$/,'.55)'),10)};
const cream=a=>`rgba(242,232,210,${a})`,sans='"PingFang SC",sans-serif';
if(v=='dusk'){ // 月上：一轮球，一线地平
 rect(0,0,W,H,grad(0,0,0,H,[[0,'#0A1230'],[.45,'#1C2A55'],[.66,'#6A5775'],[.735,'#C98E78'],[.765,'#E9B98A'],[.766,'#12302C'],[1,'#081A19']]));
 rad(810,1660,900,[[0,'rgba(255,200,140,.20)'],[1,'rgba(255,200,140,0)']]);
 rad(810,760,620,[[0,'rgba(255,236,170,.30)'],[.4,'rgba(255,230,170,.08)'],[1,'rgba(255,230,170,0)']]);
 const k=tint(196,'rgba(20,28,74,.78)','rgba(255,240,205,.5)');g.drawImage(k,810-k.width/2,760-k.width/2);
 line([[690,1662],[930,1662],[1090,1810],[530,1810],[690,1662]],cream(.5),2.5);line([[747,1662],[650,1810]],cream(.35),2);line([[873,1662],[970,1810]],cream(.35),2);line([[665,1720],[955,1720]],cream(.55),3);
 rad(810,1740,230,[[0,'rgba(255,230,170,.18)'],[1,'rgba(255,230,170,0)']]);
 V('人约黄昏后',810,1110,66,cream(.96),22);LOGO(cream(.9));
}else if(v=='lamp'){ // 灯下：一盏灯，一片场
 rect(0,0,W,H,grad(0,0,0,H,[[0,'#07171A'],[.55,'#0F2E2C'],[1,'#0A1F1D']]));
 const lx=1130,ly=520,fy=1650;g.save();g.filter='blur(26px)';g.fillStyle=grad(0,ly,0,fy,[[0,'rgba(255,222,160,.34)'],[1,'rgba(255,222,160,.04)']]);g.beginPath();g.moveTo(lx-26,ly);g.lineTo(lx+26,ly);g.lineTo(lx+330,fy+40);g.lineTo(lx-760,fy+40);g.fill();g.restore();
 g.save();g.translate(810,fy+40);g.scale(1,.26);rad(0,0,760,[[0,'rgba(255,214,140,.34)'],[.6,'rgba(255,214,140,.10)'],[1,'rgba(255,214,140,0)']]);g.restore();
 rect(lx-3,ly,6,fy-ly-20,'#3D5A52');rect(lx-40,ly-16,80,18,'#4C6A60');rad(lx,ly+6,190,[[0,'rgba(255,244,214,.95)'],[.12,'rgba(255,226,170,.45)'],[1,'rgba(255,220,160,0)']]);
 line([[0,1650],[W,1650]],cream(.22),2);
 g.save();g.filter='blur(12px)';g.fillStyle='rgba(2,10,10,.6)';g.beginPath();g.ellipse(640,1656,120,14,0,0,7);g.fill();g.restore();
 const k=tint(58,'rgba(8,36,40,.7)','rgba(255,220,150,.45)',[.9,.1,.15,.9]);g.drawImage(k,610-k.width/2,1596-k.width/2);
 V('灯下见',380,560,150,cream(.96),56,400);V('墨尔本的晚上',230,575,34,cream(.55),16);LOGO(cream(.9));
}else if(v=='shadow'){ // 长影：落日斜光下的一条线
 rect(0,0,W,H,grad(0,H,W,0,[[0,'#0C2A24'],[.55,'#1C4A3B'],[1,'#5A6A45']]));
 rad(1620,200,1700,[[0,'rgba(255,184,104,.40)'],[.5,'rgba(255,170,100,.10)'],[1,'rgba(255,170,100,0)']]);
 g.save();g.translate(0,0);line([[-40,1760],[W+40,1230]],cream(.82),34);line([[600,1660],[1010,2200]],cream(.5),20);g.restore();
 const bx=1010,by=1110,R=128;
 g.save();g.translate(bx-20,by+R*.82);g.rotate(Math.atan2(.62,-1));g.filter='blur(16px)';g.fillStyle=grad(0,0,820,0,[[0,'rgba(3,18,15,.72)'],[1,'rgba(3,18,15,0)']]);g.beginPath();g.moveTo(0,-R*.66);g.quadraticCurveTo(520,-R*.8,860,-10);g.quadraticCurveTo(520,R*.8,0,R*.66);g.fill();g.restore();
 const k=tint(R,'rgba(6,40,34,.66)','rgba(255,196,110,.5)',[.95,.05,.2,.95]);g.drawImage(k,bx-k.width/2,by-k.width/2);
 T('日落以后',150,420,'400 148px "Songti SC",serif',cream(.97),34,'left');T('球场才刚刚开始',156,540,'300 46px "Songti SC",serif',cream(.7),18,'left');LOGO(cream(.9));
}else{ // 一网：逆光里的网
 rect(0,0,W,H,grad(0,0,0,H,[[0,'#171D33'],[.34,'#4A3D4E'],[.56,'#B47A5C'],[.66,'#E2AE74'],[.661,'#3B3A2C'],[1,'#12180F']]));
 rad(810,1400,760,[[0,'rgba(255,226,170,.75)'],[.22,'rgba(255,200,130,.30)'],[1,'rgba(255,190,120,0)']]);
 const top=1420,sag=34,cord=x=>top+sag*Math.sin(Math.PI*x/W);g.save();g.beginPath();g.moveTo(0,cord(0));for(let x=0;x<=W;x+=40)g.lineTo(x,cord(x));g.lineTo(W,H);g.lineTo(0,H);g.clip();
 for(let x=0;x<=W;x+=46)line([[x,1300],[x,H]],'rgba(14,16,20,.55)',3);for(let y=1470;y<H;y+=46)line([[0,y],[W,y]],'rgba(14,16,20,.55)',3);g.restore();
 rect(0,1760,W,H-1760,grad(0,1760,0,2020,[[0,'rgba(18,24,15,0)'],[1,'rgba(18,24,15,1)']]));g.strokeStyle='rgba(250,238,210,.92)';g.lineWidth=16;g.beginPath();for(let x=0;x<=W;x+=20)x?g.lineTo(x,cord(x)):g.moveTo(x,cord(x));g.stroke();
 const R=74,bx=810,by=cord(810)-R-4;const k=tint(R,'rgba(30,26,50,.72)','rgba(255,214,150,.4)',[.5,.95,.5,.05]);g.drawImage(k,bx-k.width/2,by-k.width/2);
 T('一网之隔',W/2,470,'400 132px "Songti SC",serif',cream(.97),52);T('皆是球友',W/2,660,'400 132px "Songti SC",serif',cream(.97),52);
 rect(W/2-1,740,2,110,cream(.4));LOGO(cream(.9));
}
// 细颗粒
for(let i=0;i<90000;i++){g.fillStyle=r()<.5?'rgba(255,240,215,.045)':'rgba(0,0,0,.06)';g.fillRect(r()*W,r()*H,2,2)}
return c.toDataURL('image/jpeg',.94)},[A,v]);fs.writeFileSync(`${O}/calm-${v}.jpg`,Buffer.from(url.split(',')[1],'base64'))}
await p.setViewportSize({width:1600,height:530});await p.setContent('<body style="margin:0;display:flex;background:#888;gap:4px">'+vs.map(v=>`<img style="width:397px;height:529px" src="${u(O+'/calm-'+v+'.jpg','image/jpeg')}">`).join(''));await p.screenshot({path:S+'/e-看.jpg',type:'jpeg',quality:62});await b.close()})();
