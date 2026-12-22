/* 宋人团扇小品：红花桉一枝 */
x.fillStyle='#E9DEC3';x.fillRect(0,0,W,H);
for(let i=0;i<500;i++)glow(R(W),R(H),R(20,90),'rgba(255,246,220,.012)');
for(let i=0;i<400;i++){const a=R(W),b=R(H),r=R(20,80);dot(a,b,r,`rgba(150,115,60,${R(.003,.01)})`)}
const fx=540,fy=575,fr=465;
x.save();x.shadowColor='rgba(90,60,20,.22)';x.shadowBlur=40;x.shadowOffsetY=14;dot(fx,fy,fr,'#DFCB9F');x.restore();
x.save();x.beginPath();x.arc(fx,fy,fr,0,TAU);x.clip();
x.fillStyle=rg(fx-90,fy-120,40,fr*1.25,[[0,'#EBDCB4'],[.7,'#D9C290'],[1,'#C6AA76']]);x.fillRect(0,0,W,H);
for(let i=0;i<fr*2;i+=3){line([[fx-fr,fy-fr+i],[fx+fr,fy-fr+i+R(-1,1)]],`rgba(110,80,35,${R(.02,.07)})`,.8);line([[fx-fr+i,fy-fr],[fx-fr+i+R(-1,1),fy+fr]],`rgba(255,245,215,${R(.02,.06)})`,.8)}
const bz=(p,t)=>{const u=1-t;return[0,1].map(k=>u*u*u*p[0][k]+3*u*u*t*p[1][k]+3*u*t*t*p[2][k]+t*t*t*p[3][k])};
function branch(p,w0,w1){const L=[],Rr=[];for(let i=0;i<=80;i++){const t=i/80,a=bz(p,t),b=bz(p,Math.min(1,t+.01)),c0=bz(p,Math.max(0,t-.01)),tx=b[0]-c0[0],ty=b[1]-c0[1],l=Math.hypot(tx,ty),w=(w0+(w1-w0)*t)/2;L.push([a[0]-ty/l*w,a[1]+tx/l*w]);Rr.push([a[0]+ty/l*w,a[1]-tx/l*w])}poly(L.concat(Rr.reverse()),'#4A3222')}
function leaf(a,b,ang,L,wd,c1,c2){x.save();x.translate(a,b);x.rotate(ang);const bend=L*R(.08,.2);
 x.fillStyle=lg(0,-wd,L,wd,[[0,c1],[1,c2]]);x.beginPath();x.moveTo(14,0);x.bezierCurveTo(L*.3,-wd*1.5+bend*.4,L*.7,-wd+bend,L,bend*1.5);x.bezierCurveTo(L*.68,wd*.7+bend,L*.3,wd*.9+bend*.4,14,0);x.fill();
 x.strokeStyle='rgba(238,226,170,.6)';x.lineWidth=1.3;x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(L*.5,bend*.45,L*.96,bend*1.4);x.stroke();line([[0,0],[16,0]],'#6B4A2C',3);x.restore()}
branch([[1040,330],[830,330],[640,440],[455,455]],24,7);branch([[790,362],[700,470],[690,560],[668,640]],11,4);branch([[640,420],[560,340],[470,335],[388,300]],10,3);branch([[560,447],[450,520],[380,540],[330,610]],9,3);
const G=[['#31503F','#6E8558'],['#3F5E45','#8C9A5E'],['#27463A','#4F7155'],['#566B45','#A8A268']];
[[900,340,2.1,230],[860,340,1.25,190],[780,362,-2.5,170],[720,385,1.75,215],[640,425,-2.0,160],[668,640,1.9,190],[668,640,1.0,165],[700,520,.55,175],[388,300,3.35,175],[388,300,-2.35,140],[460,330,2.2,170],[330,610,2.35,185],[330,610,1.45,170],[400,545,2.9,150],[455,455,2.55,160],[520,440,-2.75,150]]
 .forEach(([a,b,g,L],i)=>leaf(a,b,g,L*R(.92,1.05),R(17,25),...G[i%4]));
function bloom(cx,cy,r){
 for(let k=0;k<3;k++)for(let i=0;i<150;i++){const t=R(TAU),len=r*R(.55,1)*(1-k*.14),mx=cx+Math.cos(t+R(-.25,.25))*len*.55,my=cy+Math.sin(t+R(-.25,.25))*len*.55,ex=cx+Math.cos(t)*len,ey=cy+Math.sin(t)*len*.92;
  x.strokeStyle=['#96251C','#C2352A','#DE5638'][k];x.globalAlpha=.9;x.lineWidth=R(1,2);x.beginPath();x.moveTo(cx,cy);x.quadraticCurveTo(mx,my,ex,ey);x.stroke();x.globalAlpha=1;if(k>0&&R()<.5)dot(ex,ey,R(1.6,3),'#F2C45A')}
 dot(cx,cy,r*.17,'#7C7A38');dot(cx,cy,r*.1,'#B9A94E')}
function bud(a,b,s,ang){x.save();x.translate(a,b);x.rotate(ang);line([[0,-s*2],[0,0]],'#5B4128',3);x.fillStyle=lg(-s,0,s,0,[[0,'#7E8A4A'],[1,'#A4452F']]);x.beginPath();x.moveTo(-s*.5,0);x.bezierCurveTo(-s*1.2,s*1.6,-s*.4,s*2,0,s*2);x.bezierCurveTo(s*.4,s*2,s*1.2,s*1.6,s*.5,0);x.fill();dot(0,s*1.9,s*.45,'#C2352A');x.restore()}
bloom(470,452,112);bloom(380,305,78);bloom(668,625,92);bloom(585,408,62);bloom(345,612,56);
bud(575,525,13,.3);bud(608,510,11,-.3);bud(300,335,12,.9);bud(318,365,10,.3);bud(735,590,12,-.5);bud(520,335,11,-.2);
/* 扇面下缘一颗球，影子淡淡 */
x.fillStyle='rgba(80,55,20,.22)';x.beginPath();x.ellipse(478,892,52,9,0,0,TAU);x.fill();ball(470,852,40);
line([[215,900],[420,894],[640,897],[870,890]],'rgba(74,50,34,.35)',1.6);
for(const[a,b]of[[560,880],[610,862],[655,886],[388,884],[705,872]]){const g=R(TAU);for(let i=0;i<4;i++){const t=g+R(-.5,.5);x.strokeStyle='rgba(194,53,42,.8)';x.lineWidth=1.5;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(a+Math.cos(t)*14,b+Math.sin(t)*3-4,a+Math.cos(t)*26,b+Math.sin(t)*7);x.stroke();dot(a+Math.cos(t)*26,b+Math.sin(t)*7,2.2,'#D9A23C')}}
x.restore();
x.strokeStyle='#8A6B3D';x.lineWidth=7;x.beginPath();x.arc(fx,fy,fr,0,TAU);x.stroke();x.strokeStyle='rgba(138,107,61,.5)';x.lineWidth=1.5;x.beginPath();x.arc(fx,fy,fr+14,0,TAU);x.stroke();
txt('聊赠一枝夏',540,1196,78,'#33261A',KAI,400,22);
txt('南半球的十二月，花开得正好。圣诞快乐。',540,1270,29,'#76603F',KAI,400,4);
x.fillStyle='#A8352A';x.beginPath();x.roundRect(504,1316,72,72,7);x.fill();['球','南','','伴'];
[['南',558,1347],['伴',558,1378],['球',522,1362]].forEach(([t,a,b])=>txt(t,a,b,29,'#F3E6CC',SONG,900));
grain(.075,120000);
