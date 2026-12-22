/* 窗里的圣诞 */
x.fillStyle=lg(0,0,0,H,[[0,'#13233B'],[1,'#0B1424']]);x.fillRect(0,0,W,H);
for(let j=0;j<H;j+=46)for(let i=-60+(j/46%2)*55;i<W;i+=112){x.fillStyle=`rgba(150,170,215,${R(.015,.06)})`;x.fillRect(i+3,j+3,106,40)}
const L=170,Rt=910,T=150,B=1085,r=(Rt-L)/2;
const win=new Path2D();win.moveTo(L,B);win.lineTo(L,T+r);win.arc(540,T+r,r,Math.PI,0);win.lineTo(Rt,B);win.closePath();
glow(540,720,720,'rgba(255,170,70,.30)');
x.save();x.clip(win);
x.fillStyle=rg(540,620,60,700,[[0,'#E9A552'],[.55,'#A8552A'],[1,'#4E2016']]);x.fillRect(0,0,W,H);
x.fillStyle=lg(0,990,0,1090,[[0,'#6E3A1E'],[1,'#3A1B0E']]);x.fillRect(0,995,W,100);
glow(540,620,420,'rgba(255,200,110,.35)');
tree(540,300,975,265);lights(540,300,975,265);decorate(540,300,975,265);star(540,318,44);
function gift(a,b,w,h,col,rib){x.fillStyle=col;x.fillRect(a,b,w,h);x.fillStyle='rgba(0,0,0,.18)';x.fillRect(a+w*.72,b,w*.28,h);x.fillStyle=rib;x.fillRect(a+w*.42,b,w*.13,h);for(const d of[-1,1]){x.strokeStyle=rib;x.lineWidth=7;x.beginPath();x.ellipse(a+w*.485+d*16,b-9,17,9,d*.5,0,TAU);x.stroke()}}
racket(318,985,.92,-.38,'#B52A22','#F6E7C6');bow(342,930,24);
gift(360,972,116,80,'#1F5C45','#F2D58A');gift(628,990,92,62,'#B52A22','#F6E7C6');gift(712,956,100,96,'#F1E2C0','#B52A22');
ball(535,1038,23);
x.restore();
/* 窗框 */
x.strokeStyle='#EBD9B4';x.lineWidth=26;x.stroke(win);x.strokeStyle='rgba(90,55,25,.5)';x.lineWidth=2;x.stroke(win);
x.save();x.clip(win);for(const[a,w]of[[230,26],[610,18]]){x.fillStyle=lg(a,0,a+180,300,[[0,'rgba(255,255,255,.09)'],[1,'rgba(255,255,255,0)']]);poly([[a,T],[a+w*3,T],[a-160+w*3,B],[a-160,B]],x.fillStyle)}x.restore();
/* 窗台与冬青 */
x.fillStyle=lg(0,1078,0,1125,[[0,'#FFF0CE'],[.4,'#D9C199'],[1,'#8C7452']]);x.beginPath();x.roundRect(125,1078,830,44,6);x.fill();
function holly(a,b,s,g){x.save();x.translate(a,b);x.rotate(g);x.fillStyle=R()<.5?'#1D5A3A':'#2B7048';x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(s*.2,-s*.28,s*.35,-s*.18);x.quadraticCurveTo(s*.45,-s*.45,s*.62,-s*.2);x.quadraticCurveTo(s*.8,-s*.28,s,0);x.quadraticCurveTo(s*.8,s*.28,s*.62,s*.2);x.quadraticCurveTo(s*.45,s*.45,s*.35,s*.18);x.quadraticCurveTo(s*.2,s*.28,0,0);x.fill();line([[4,0],[s*.85,0]],'rgba(220,235,180,.4)',1.4);x.restore()}
for(const[a,d]of[[205,1],[875,-1]]){for(let i=0;i<18;i++)holly(a+R(-55,75)*d,1082+R(-12,14),R(52,82),R(TAU));for(let i=0;i<7;i++){const u=a+R(-22,22),v=1082+R(-14,14);dot(u,v,10,rg(u-3,v-3,1,12,[[0,'#FF7A63'],[1,'#A11F18']]))}}
txt('圣诞快乐',540,1238,96,'#FBEBC6',SONG,900,30);txt('灯亮着，等你回来。',540,1306,34,'#D9C9A4',SONG,400,10);
brand('#FBEBC6',1392);grain(.06);
