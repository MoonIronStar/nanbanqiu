// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node print.js <底图> <输出.jpg>（底图同 solo.js）
// 理念「灯下版画」：限色油墨平涂、宽纸边、宋体大字；暖黄只留给灯和窗。把生成稿的渐变与颗粒全部压掉。
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [IN,OUT]=process.argv.slice(2);const src='data:image/webp;base64,'+fs.readFileSync(IN).toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');
const url=await p.evaluate(async src=>{
const im=new Image();im.src=src;await im.decode();
const W=1620,H=2160,M=76,PW=W-M*2,PB=1868,Y0=560,Y1=1270,sh=Math.round((Y1-Y0)*PW/1024),top=PB-sh;
const cv=document.getElementById('c');cv.width=W;cv.height=H;const g=cv.getContext('2d');
const paper='#EFE5CF',ink='#14213D',cobalt='#2B4A9B';
// [底图里的颜色, 印出来的油墨]
const INK=[[[28,42,48],'#14213D'],[[62,78,72],'#1F4A48'],[[70,96,165],'#2B4A9B'],[[132,116,168],'#8C7BB0'],
 [[150,160,128],'#6E9A80'],[[178,172,132],'#93B08C'],[[92,62,50],'#5B342C'],[[200,140,105],'#D9805C'],
 [[212,204,198],'#EFE5CF'],[[120,138,160],'#5F7FB0'],[[255,222,135],'#F5C242'],[[255,244,200],'#FBE59A'],
 [[196,182,132],'#A9BF93'],[[170,150,110],'#93B08C'],[[190,172,168],'#EFE5CF'],[[170,168,175],'#C9D3D2']]
 .map(([s,h])=>[s,[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))]);
const sc=document.createElement('canvas');sc.width=PW;sc.height=sh;const q=sc.getContext('2d',{willReadFrequently:true});
q.imageSmoothingQuality='high';q.filter='blur(2.2px) saturate(1.15)';q.drawImage(im,0,Y0,1024,Y1-Y0,-4,-4,PW+8,sh+8);
const d=q.getImageData(0,0,PW,sh),px=d.data,id=new Uint8Array(PW*sh);
for(let i=0;i<id.length;i++){const r=px[i*4],gr=px[i*4+1],bl=px[i*4+2];let best=1e9;INK.forEach(([s],n)=>{const a=r-s[0],c=gr-s[1],e=bl-s[2],v=2*a*a+4*c*c+3*e*e;if(v<best){best=v;id[i]=n}})}
// 众数滤波两遍：碎点归并成色块
const mode=()=>{const o=id.slice(),n=new Uint16Array(INK.length);for(let y=3;y<sh-3;y++)for(let x=3;x<PW-3;x++){n.fill(0);for(let j=-3;j<=3;j+=3)for(let k=-3;k<=3;k+=3)n[o[(y+j)*PW+x+k]]++;let m=0;for(let c=1;c<n.length;c++)if(n[c]>n[m])m=c;id[y*PW+x]=m}};
mode();mode();mode();mode();
for(let i=0;i<id.length;i++){const c=INK[id[i]][1];px[i*4]=c[0];px[i*4+1]=c[1];px[i*4+2]=c[2];px[i*4+3]=255}
// 场景上沿 90px 用网点融进天空
q.putImageData(d,0,0);q.globalCompositeOperation='destination-out';
for(let y=0,row=0;y<96;y+=11,row++){const rad=8.4*(1-y/96);for(let x=(row%2)*6;x<PW;x+=12){q.beginPath();q.arc(x,y,rad,0,7);q.fill()}}
q.fillRect(0,0,PW,8);
// 纸、天空（一版平涂）、场景
g.fillStyle=paper;g.fillRect(0,0,W,H);g.save();g.beginPath();g.rect(M,M,PW,PB-M);g.clip();
g.fillStyle=cobalt;g.fillRect(M,M,PW,PB-M);g.drawImage(sc,M,top);g.restore();
const serif='"Songti SC",serif',sans='"PingFang SC",sans-serif';
const T=(t,x,y,font,fill,ls=0)=>{g.font=font;g.fillStyle=fill;g.letterSpacing=ls+'px';g.textAlign='left';g.fillText(t,x,y);return g.measureText(t).width-ls};
const X=M+74;
T('一个人，',X,M+232,'900 176px '+serif,paper,6);
T('也能打一晚上球。',X,M+456,'900 154px '+serif,paper,6);
g.fillStyle='#F5C242';g.fillRect(X+4,M+532,96,8);
T('附近俱乐部的 Club Social，几点开始、',X,M+626,'600 44px '+serif,paper,4);
T('多少钱、能不能去，打开就知道。',X,M+696,'600 44px '+serif,paper,4);
// 纸边：左落款（潜水落款），右标签
const cy=1990;const dot=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
dot(M+18,cy-34,17,'#9DBB1F');dot(M+50,cy-16,11,'#9DBB1F');
T('南伴球',M,cy+62,'700 62px '+sans,ink,18);
const parts=[['WWW',13],['.',13],['NANBANQI',2],['U',13],['.',13],['AP',13],['P',0]];g.font='500 23px "Avenir Next"';g.fillStyle='rgba(20,33,61,.5)';
let x=M;for(const[t,ls]of parts){g.letterSpacing=ls*1.5+'px';g.fillText(t,x,cy+120);x+=g.measureText(t).width}
const R=(t,y,font,fill,ls)=>{g.font=font;g.letterSpacing=ls+'px';T(t,W-M-(g.measureText(t).width-ls),y,font,fill,ls)};
R('CLUB SOCIAL NIGHT',cy+6,'600 40px "Avenir Next"',ink,6);R('新上线 · 墨尔本',cy+74,'500 34px '+sans,'#2B4A9B',8);
// 纸纹
const a=g.getImageData(0,0,W,H),z=a.data;let seed=5;for(let i=0;i<z.length;i+=4){const n=((seed=(seed*16807)%2147483647)/2147483647-.5)*11;z[i]+=n;z[i+1]+=n;z[i+2]+=n}g.putImageData(a,0,0);
return cv.toDataURL('image/jpeg',.94)},src);
fs.writeFileSync(OUT,Buffer.from(url.split(',')[1],'base64'));await b.close()})();
