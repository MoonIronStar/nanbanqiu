/* 光的油画：树荫下的红土场 */
x.fillStyle='#F4EFE4';x.fillRect(0,0,W,H);
const X0=64,Y0=64,PW=952,PH=1140;x.save();x.beginPath();x.rect(X0,Y0,PW,PH);x.clip();
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
function dab(a,b,col,len,wd,ang,j=14){const[r,g,bl]=hex(col),d=R(-j,j);x.save();x.translate(a,b);x.rotate(ang);x.fillStyle=`rgb(${r+d+R(-6,6)},${g+d},${bl+d+R(-6,6)})`;x.beginPath();x.ellipse(0,0,len,wd,0,0,TAU);x.fill();x.restore()}
function area(n,fn,cols,len,wd,ang,spread=.5){for(let i=0;i<n;i++){const[a,b]=fn();dab(a,b,cols[Math.floor(R(cols.length))],len*R(.6,1.3),wd*R(.6,1.3),ang+R(-spread,spread))}}
const rect=(y0,y1)=>()=>[R(X0-10,X0+PW+10),R(y0,y1)];
x.fillStyle=lg(0,64,0,640,[[0,'#7FAFD6'],[.65,'#BFD9DF'],[1,'#F6E3BC']]);x.fillRect(0,0,W,660);
area(1500,rect(60,330),['#7BABD6','#8AB8DC','#9CC3DE','#74A2D0'],22,7,-.15);area(1300,rect(300,620),['#C5DCDF','#D9E5D6','#F3E2BA','#AFD0DD'],20,6,-.05);
for(const[cx,cy,rx]of[[720,330,190],[850,300,130],[610,365,120]])area(520,()=>{const t=R(TAU),q=Math.sqrt(R());return[cx+Math.cos(t)*rx*q,cy+Math.sin(t)*rx*.42*q]},['#FFF7E4','#FBEBD0','#F6DEC8','#FFFDF4'],15,7,-.2);
/* 远树 */
area(2200,()=>{const a=R(X0,X0+PW);return[a,R(585+Math.sin(a/90)*28+Math.sin(a/37)*10,690)]},['#5C8C7A','#6F9C7E','#4E7C74','#86AC80','#7D93A6'],10,6,.9,1.2);
/* 草与红土 */
x.fillStyle='#86A857';x.fillRect(X0,672,PW,540);area(2600,rect(670,1204),['#9DBA5E','#86A857','#B7C668','#6F9750'],10,3.5,-1.3);
poly([[268,745],[812,745],[1090,1204],[-10,1204]],'#CC7650');
const inCourt=()=>{const t=Math.sqrt(R()),b=745+t*459,k=(b-745)/459,l=268-278*k,r=812+278*k;return[R(l,r),b]};
area(5200,inCourt,['#CC7650','#D8875A','#BE6848','#E09A68','#B5604A'],15,4,0,.12);
/* 场线用断续的笔触 */
function paint(p,w){for(let s=0;s<p.length-1;s++){const[a,b]=p[s],[c0,d]=p[s+1],L=Math.hypot(c0-a,d-b),g=Math.atan2(d-b,c0-a);for(let i=0;i<L;i+=5)dab(a+(c0-a)*i/L+R(-1,1),b+(d-b)*i/L+R(-1,1),'#F8ECD6',7,w*(.55+(b+(d-b)*i/L-745)/600),g,8)}}
paint([[302,772],[778,772],[978,1150],[102,1150],[302,772]],2.6);paint([[360,772],[234,1150]],2);paint([[720,772],[846,1150]],2);paint([[270,1030],[810,1030]],2);paint([[540,850],[540,1030]],2);
/* 球网 */
x.fillStyle='rgba(60,60,55,.2)';x.fillRect(212,850,656,46);for(let i=214;i<870;i+=11)line([[i,852],[i+R(-2,2),896]],'rgba(70,60,50,.4)',1);paint([[208,848],[540,858],[872,848]],4);
for(const a of[208,872])line([[a,832],[a,900]],'#2F4F44',8);
/* 右侧草地上的白椅 */
x.save();x.translate(-6,0);x.fillStyle='rgba(60,45,70,.35)';x.beginPath();x.ellipse(850,1160,150,22,-.04,0,TAU);x.fill();
for(const[b,h]of[[1040,15],[1066,15],[1104,19]]){x.fillStyle='#F7EEDC';x.fillRect(742,b,216,h);x.fillStyle='rgba(110,100,150,.3)';x.fillRect(742,b+h-4,216,4)}
for(const a of[752,936]){line([[a,1036],[a,1160]],'#EDE2CC',10);line([[a+22,1112],[a+22,1150]],'#CFC3B4',7)}
racket(905,1095,.62,.45,'#2E5D8C','#FBF1DC');ball(790,1091,14);x.restore();ball(565,1125,15);
/* 大树从左上垂下 */
function limb(p,w){line(p,'#4D3A35',w)}
limb([[60,1204],[110,900],[96,620],[150,400],[120,60]],52);limb([[104,560],[240,380],[430,250],[640,160]],20);limb([[140,420],[260,270],[300,100]],16);limb([[100,700],[220,560],[330,520]],12);
area(700,()=>{const t=R();return[95+R(-28,28),R(380,1180)]},['#6A4F45','#3E2F33','#8A6A52','#54506A'],14,4,1.5,.15);
const clumps=[[110,130,190],[320,110,170],[520,100,140],[700,130,110],[860,95,90],[170,300,150],[400,240,120],[620,190,95],[90,450,120],[300,370,85],[320,520,75],[60,240,140],[960,80,80]];
for(const[cols,dy,k,n]of[[['#24493F','#2D5A46','#38506A'],14,1,330],[['#3F7048','#4F8150','#356552'],-6,.84,260],[['#79A04C','#97B453','#B9C65C'],-20,.78,75],[['#E4DD7A','#F2E79C'],-30,.66,14]])
 for(const[cx,cy,r]of clumps)area(n,()=>{const t=R(TAU),q=Math.sqrt(R())*r*k;return[cx+Math.cos(t)*q,cy+dy+Math.sin(t)*q*.75]},cols,11,5.5,.5,.9);
/* 树荫与漏下来的光 */
x.save();x.globalCompositeOperation='multiply';x.globalAlpha=.55;for(let i=0;i<300;i++){const a=R(X0,520),b=R(960,1200);if(a-(b-960)*.9<330)dab(a,b,'#C9A9C0',R(12,30),R(4,9),R(-.2,.2),6)}x.restore();
for(let i=0;i<60;i++){const a=R(X0,430),b=R(960,1195);x.save();x.globalAlpha=R(.35,.75);dab(a,b,'#F9D9A0',R(5,17),R(2,6),R(-.2,.2),8);x.restore()}
for(let i=0;i<24;i++)glow(R(90,620),R(90,480),R(8,22),'rgba(255,240,170,.55)');
x.restore();
x.strokeStyle='rgba(80,60,40,.35)';x.lineWidth=1.5;x.strokeRect(X0,Y0,PW,PH);
txt('夏天很长，慢慢打。',540,1290,56,'#3A3A34',KAI,400,10);txt('圣诞快乐',540,1340,26,'#A8503A',KAI,400,14);
brand('#3A3A34',1400);grain(.08,110000);
