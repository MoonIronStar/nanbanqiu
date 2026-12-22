/* 手绘动画夏日 */
x.fillStyle=lg(0,0,0,900,[[0,'#1F6FC4'],[.55,'#62B4E8'],[1,'#D8F2F2']]);x.fillRect(0,0,W,H);
function cloud(list,base){const o=document.createElement('canvas');o.width=W*2;o.height=H*2;const g=o.getContext('2d');g.scale(2,2);
 const d=(a,b,r,f)=>{g.fillStyle=f;g.beginPath();g.arc(a,b,r,0,TAU);g.fill()};
 const pts=[];for(const[a,b,r]of list){pts.push([a,b,r]);for(let i=0;i<16;i++){const t=R(TAU);pts.push([a+Math.cos(t)*r*.85,b+Math.sin(t)*r*.75,r*R(.22,.45)])}}
 pts.forEach(p=>d(p[0],p[1],p[2],'#C3D9EE'));g.globalCompositeOperation='source-atop';
 pts.sort((a,b)=>b[1]-a[1]);
 for(const[a,b,r]of pts){const gr=g.createRadialGradient(a-r*.25,b-r*.45,r*.1,a-r*.1,b-r*.2,r);gr.addColorStop(0,'rgba(255,253,244,1)');gr.addColorStop(.6,'rgba(255,252,240,.85)');gr.addColorStop(1,'rgba(255,252,240,0)');d(a,b,r,gr)}
 const s=g.createLinearGradient(0,base-190,0,base);s.addColorStop(0,'rgba(120,160,215,0)');s.addColorStop(1,'rgba(120,160,215,.65)');g.fillStyle=s;g.fillRect(0,0,W,H);
 x.drawImage(o,0,0,W,H)}
cloud([[640,640,150],[760,560,135],[700,450,110],[790,400,80],[880,640,140],[990,700,120],[520,720,110],[410,770,90],[760,720,180],[1070,760,110]],880);
cloud([[60,790,90],[170,800,70],[-20,760,80],[270,830,55]],870);
function hill(y,amp,ph,f){x.fillStyle=f;x.beginPath();x.moveTo(0,H);for(let i=0;i<=W;i+=12)x.lineTo(i,y+Math.sin(i/210+ph)*amp+Math.sin(i/73+ph)*amp*.18);x.lineTo(W,H);x.fill()}
hill(850,30,1,'#6FA99A');
for(let i=0;i<900;i++){const a=R(W);dot(a,852+Math.sin(a/210+1)*30+R(-6,30),R(4,11),['#4E8C7C','#5C9A86','#77B197'][i%3])}
hill(910,26,3.6,lg(0,880,0,1100,[[0,'#9CCB5E'],[1,'#6FAE47']]));
/* 远处的小球场 */
poly([[560,950],[900,950],[975,1040],[505,1040]],'#D8875A');
line([[588,962],[872,962],[935,1028],[540,1028],[588,962]],'#FFF4E2',4);line([[730,962],[738,1028]],'#FFF4E2',3);
for(let i=545;i<935;i+=11)line([[i,968],[i,995]],'rgba(255,255,255,.55)',1);line([[540,968],[938,968]],'#fff',5);line([[540,995],[938,995]],'rgba(255,255,255,.6)',1.5);
hill(1060,20,.4,lg(0,1040,0,1440,[[0,'#7FBA45'],[.5,'#4F9138'],[1,'#2C6530']]));
for(let i=0;i<7000;i++){const a=R(W),b=R(1060,1440),h=8+(b-1060)/14;line([[a,b],[a+R(-5,5),b-R(h*.5,h*1.4)]],['#A8D558','#67A83B','#3F8434','#86C048'][i%4],1.6)}
for(let i=0;i<260;i++){const a=R(W),b=R(1080,1330),r=R(2,5);dot(a,b,r,['#FFF8E6','#FFE27A','#FFB3A0'][i%3]);dot(a,b,r*.35,'#E59A2E')}
/* 大树 */
x.fillStyle='rgba(24,70,40,.35)';x.beginPath();x.ellipse(260,1180,300,48,0,0,TAU);x.fill();
poly([[150,1190],[195,1120],[212,960],[190,800],[235,800],[252,930],[285,820],[322,815],[272,960],[268,1110],[325,1190],[240,1168]],'#6B4630');
for(let i=0;i<70;i++){const a=R(215,262);line([[a,R(900,1150)],[a+R(-4,4),R(900,1150)]],'rgba(52,30,20,.35)',2)}
const crown=[[225,640,185],[95,740,130],[370,720,140],[230,500,130],[100,590,120],[370,590,115],[250,790,115]];
for(const[col,dx,dy,k,n]of[['#1F5F38',10,22,1,500],['#2F7B3F',0,0,.9,520],['#54A048',-16,-22,.68,380],['#8CC655',-30,-40,.42,170],['#C8E66C',-38,-50,.22,50]])
 for(const[a,b,r]of crown){dot(a+dx,b+dy,r*k*.72,col);for(let i=0;i<n/4;i++){const t=R(TAU),q=Math.sqrt(R())*r*k;x.save();x.translate(a+dx+Math.cos(t)*q,b+dy+Math.sin(t)*q);x.rotate(R(TAU));x.fillStyle=col;x.beginPath();x.ellipse(0,0,R(11,20),R(5,9),0,0,TAU);x.fill();x.restore()}}
for(const[a,b,r,l]of[[120,720,21,40],[205,610,18,30],[330,680,22,45],[275,520,16,26],[160,520,15,22],[400,760,18,50],[260,800,19,35],[90,640,14,20],[345,560,15,24]]){
 line([[a,b-l],[a,b]],'#F5E9C8',1.6);glow(a,b+r,r*2.4,'rgba(255,240,150,.3)');ball(a,b+r,r);dot(a,b,5,'#D9503C')}
x.save();x.translate(228,352);glow(0,0,90,'rgba(255,230,120,.8)');const st=[];for(let i=0;i<10;i++){const r=i%2?15:36,t=i*Math.PI/5-Math.PI/2;st.push([Math.cos(t)*r,Math.sin(t)*r])}poly(st,'#FFE375');x.restore();
racket(352,1095,.85,.42,'#D9503C','#F6E7C6');racket(405,1108,.8,.72,'#2F6FB0','#F6E7C6');
function bottle(a,b,col){x.fillStyle=col;x.beginPath();x.roundRect(a,b,34,82,12);x.fill();x.fillStyle='#F5F1E4';x.fillRect(a+8,b-13,18,15);x.fillStyle='rgba(255,255,255,.45)';x.fillRect(a+6,b+10,7,58)}
bottle(462,1096,'#38B3B0');bottle(505,1108,'#F2A93B');
/* 树下睡着的猫 */
x.fillStyle='#F3A54A';x.beginPath();x.ellipse(160,1185,62,36,0,0,TAU);x.fill();dot(112,1184,30,'#F6B05C');
poly([[88,1170],[91,1138],[112,1156]],'#F6B05C');poly([[114,1156],[136,1140],[137,1173]],'#F6B05C');
x.strokeStyle='#E08C32';x.lineWidth=17;x.lineCap='round';x.beginPath();x.arc(160,1182,58,.05,2.1);x.stroke();
for(const e of[101,125]){x.strokeStyle='#5A3418';x.lineWidth=2.5;x.beginPath();x.arc(e,1183,7,.2,2.9);x.stroke()}dot(113,1196,3,'#C9546A');
for(let i=0;i<3;i++)line([[150+i*24,1154],[158+i*24,1172]],'#D9822B',5);
ball(640,1150,24);
x.fillStyle=lg(0,1210,0,1440,[[0,'rgba(20,60,32,0)'],[.45,'rgba(20,60,32,.82)'],[1,'rgba(16,48,28,.95)']]);x.fillRect(0,1210,W,230);
txt('夏天的圣诞',540,190,92,'#FFFDF2',ROUND,700,14);txt('树荫下，给你留了位置。',540,1310,40,'#FFF8E0',ROUND,400,6);txt('圣诞快乐',540,1356,26,'#FFE27A',ROUND,700,16);
brand('#EAF5D8',1406);grain(.05);
