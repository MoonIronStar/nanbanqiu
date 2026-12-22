/* 水晶球 */
x.fillStyle=lg(0,0,0,1440,[[0,'#7A1F22'],[.6,'#9C2F2A'],[1,'#4E1214']]);x.fillRect(0,0,W,H);
glow(540,640,720,'rgba(255,170,100,.34)');for(let i=0;i<70;i++){const a=R(W),b=R(1100),r=R(8,42);dot(a,b,r,`rgba(255,205,140,${R(.03,.13)})`)}
/* 桌面 */
x.fillStyle=lg(0,1040,0,1440,[[0,'#8A5230'],[.08,'#6D3C22'],[1,'#2E160C']]);x.fillRect(0,1085,W,355);for(let i=0;i<220;i++){const b=R(1090,1440),a=R(W);line([[a,b],[a+R(40,220),b+R(-3,3)]],`rgba(40,18,8,${R(.1,.35)})`,R(1,3))}
x.fillStyle='rgba(0,0,0,.45)';x.beginPath();x.ellipse(540,1118,350,38,0,0,TAU);x.fill();
const cx=540,cy=630,r=370;
x.save();x.beginPath();x.arc(cx,cy,r,0,TAU);x.clip();
x.fillStyle=lg(0,cy-r,0,cy+r,[[0,'#2E72BF'],[.55,'#9ED6F0'],[.7,'#FFE9B8']]);x.fillRect(0,0,W,H);
glow(690,420,190,'rgba(255,230,150,.9)');dot(690,420,44,'#FFF2B8');
x.translate(0,-72);x.fillStyle='#78B57A';x.beginPath();x.ellipse(330,830,320,110,0,0,TAU);x.fill();x.fillStyle='#5FA25E';x.beginPath();x.ellipse(780,850,330,120,0,0,TAU);x.fill();
x.fillStyle='#58A048';x.fillRect(cx-r,815,r*2,300);
poly([[390,820],[690,820],[830,955],[250,955]],'#2F7FB0');line([[420,834],[660,834],[764,932],[316,932],[420,834]],'#fff',4);line([[540,862],[540,906]],'#fff',3);
for(let i=330;i<750;i+=12)line([[i,842],[i,878]],'rgba(255,255,255,.6)',1);line([[320,878],[760,878]],'rgba(255,255,255,.5)',1.5);line([[320,840],[760,840]],'#fff',7);for(const a of[320,760])line([[a,830],[a,885]],'#1F4A3A',8);
/* 桉树与花树 */
function tree(a,b,s,col,hi){line([[a,b],[a,b-90*s]],'#6B4630',14*s);for(let i=0;i<170;i++){const t=R(TAU),q=Math.sqrt(R())*80*s;dot(a+Math.cos(t)*q,b-140*s+Math.sin(t)*q*.95,R(9,17)*s,i%4?col:hi)}}
tree(262,850,1.15,'#2F7A45','#6DB254');for(let i=0;i<34;i++)dot(262+R(-70,70),689+R(-60,60),R(4,7),'#E0573F');tree(822,845,1,'#2F7A45','#6DB254');
racket(330,985,.62,-.5,'#D9503C','#FFF2D8');ball(690,965,19);ball(724,978,19);
x.fillStyle='#F5F7FA';x.beginPath();x.moveTo(cx-r,975);for(let i=cx-r;i<=cx+r;i+=20)x.lineTo(i,985+Math.sin(i/47)*12);x.lineTo(cx+r,cy+r+90);x.lineTo(cx-r,cy+r+90);x.fill();
for(let i=0;i<330;i++){const a=R(cx-r,cx+r),b=R(cy-r,980),s=R(1.5,5.5);dot(a,b,s,`rgba(255,255,255,${R(.45,.95)})`)}
for(let i=0;i<10;i++){const a=R(230,850),b=R(330,640),s=R(9,16);for(let k=0;k<3;k++){const t=k*Math.PI/3;line([[a-Math.cos(t)*s,b-Math.sin(t)*s],[a+Math.cos(t)*s,b+Math.sin(t)*s]],'#fff',2)}}
x.restore();
x.fillStyle=rg(cx,cy,r*.6,r,[[0,'rgba(255,255,255,0)'],[.85,'rgba(220,240,255,.14)'],[1,'rgba(255,255,255,.55)']]);x.beginPath();x.arc(cx,cy,r,0,TAU);x.fill();
x.strokeStyle='rgba(255,255,255,.8)';x.lineCap='round';x.lineWidth=15;x.beginPath();x.arc(cx,cy,r-38,3.5,4.35);x.stroke();x.lineWidth=7;x.beginPath();x.arc(cx,cy,r-38,4.48,4.65);x.stroke();x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=9;x.beginPath();x.arc(cx,cy,r-30,.45,1.05);x.stroke();
/* 底座 */
poly([[318,955],[762,955],[820,1110],[260,1110]],lg(260,0,820,0,[[0,'#0E2D22'],[.3,'#2E6B50'],[.55,'#17412F'],[1,'#0A221A']]));
x.fillStyle=lg(260,0,820,0,[[0,'#8C6A2A'],[.3,'#FFE7A0'],[.55,'#C69A45'],[1,'#6E501E']]);for(const[a,b,w,h]of[[310,948,460,18],[252,1098,576,24]]){x.beginPath();x.roundRect(a,b,w,h,9);x.fill()}
txt('南半球 · 夏天',540,1040,34,'#FFE7A0',SONG,700,10);
for(let i=0;i<60;i++)glow(R(W),R(1100),R(3,9),'rgba(255,220,160,.7)');
txt('带一点雪给你',540,1228,84,'#FFF4DC',SONG,900,14);txt('想家的时候，这边也有人陪你过节。',540,1298,32,'#F6D9B4',SONG,400,5);txt('圣诞快乐',540,1346,26,'#FFD27A',SONG,700,16);
brand('#FFF4DC',1404);grain(.06);
