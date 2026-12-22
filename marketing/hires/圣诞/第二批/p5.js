/* 立体剪纸灯箱 */
x.fillStyle='#F3E6CF';x.fillRect(0,0,W,H);
function arch(i){const m=62+i*34,top=62+i*34,bot=1180-i*16,r=(W-m*2)/2;const p=new Path2D();p.moveTo(m,bot);p.lineTo(m,top+r);
 const n=44;for(let k=0;k<=n;k++){const t=Math.PI+k/n*Math.PI,w=i?Math.sin(k*.9+i*2)*3+Math.sin(k*.4+i)*4:0;p.lineTo(540+Math.cos(t)*(r+w),top+r+Math.sin(t)*(r+w))}p.lineTo(W-m,bot);p.closePath();return p}
const cols=['#0F2F3E','#153E52','#1C5266','#27687A','#387F8A'];
function shade(f){x.save();x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=34;x.shadowOffsetY=14;f();x.restore()}
cols.forEach((c0,i)=>shade(()=>{x.fillStyle=c0;x.fill(arch(i))}));
x.save();x.clip(arch(5));x.fillStyle=lg(0,230,0,1100,[[0,'#0C2140'],[.55,'#3E4E86'],[.8,'#E08A6E'],[1,'#FFCF8A']]);x.fillRect(0,0,W,H);
for(let i=0;i<420;i++)dot(R(W),R(230,720),R(.6,2),`rgba(255,245,220,${R(.3,1)})`);
glow(540,390,150,'rgba(255,220,130,.75)');shade(()=>{const s=[];for(let i=0;i<10;i++){const r=i%2?22:56,t=i*Math.PI/5-Math.PI/2;s.push([540+Math.cos(t)*r,390+Math.sin(t)*r])}poly(s,'#FFE08A')});
function layer(y,amp,ph,col){shade(()=>{x.fillStyle=col;x.beginPath();x.moveTo(0,H);for(let i=0;i<=W;i+=10)x.lineTo(i,y+Math.sin(i/170+ph)*amp+Math.sin(i/61+ph)*amp*.25);x.lineTo(W,H);x.fill()})}
function pine(a,b,h,col){shade(()=>{for(let i=0;i<4;i++){const t=b-h+i*h*.2,w=h*(.14+i*.075);poly([[a,t],[a+w,t+h*.34],[a-w,t+h*.34]],col)}x.fillRect(a-7,b-h*.1,14,h*.12)})}
layer(740,48,1,'#4C6C8E');layer(815,36,3.4,'#2F5873');for(const[a,h]of[[215,150],[275,105],[835,165],[775,100]])pine(a,850,h,'#1D4557');
layer(880,22,5,'#1F5A50');glow(690,900,210,'rgba(255,205,120,.55)');
/* 剪纸小球场 + 灯 */
shade(()=>poly([[510,890],[835,890],[915,985],[440,985]],'#D77D55'));line([[535,900],[812,900],[878,972],[482,972],[535,900]],'#FFF0D8',3.5);line([[462,934],[890,934]],'#FFF0D8',7);for(let i=468;i<890;i+=14)line([[i,938],[i,958]],'rgba(255,240,216,.6)',1.4);
for(const a of[452,900]){line([[a,960],[a,790]],'#0E2A33',8);dot(a,786,13,'#FFF2C0');glow(a,786,85,'rgba(255,215,130,.75)')}
layer(990,20,2,'#17463C');
/* 大树与树下两个人 */
pine(320,1045,420,'#0F3329');for(const[a,b]of[[320,690],[292,765],[352,780],[268,850],[330,862],[382,872],[244,940],[305,952],[388,950]]){glow(a,b,38,'rgba(255,215,120,.7)');ball(a,b,12)}
layer(1050,14,4.2,'#0E3128');
for(const[a,h,col]of[[560,96,'#E9B44C'],[642,86,'#D9604A']]){shade(()=>{x.fillStyle=col;x.beginPath();x.roundRect(a-23,1092-h+28,46,52,[23,23,8,8]);x.fill();dot(a,1092-h+10,20,'#2B211E')});x.fillStyle='#1B2430';x.fillRect(a-22,1092-h+76,44,14)}
ball(602,1092,13);glow(600,1060,140,'rgba(255,210,120,.3)');
for(let i=0;i<90;i++)glow(R(150,930),R(450,1060),R(3,11),'rgba(255,225,140,.8)');
x.restore();
x.strokeStyle='rgba(255,220,150,.55)';x.lineWidth=3;x.stroke(arch(5));
txt('总有一盏灯，等你。',540,1268,62,'#17394A',SONG,900,8);txt('圣诞快乐　愿你平安',540,1328,30,'#B4532F',SONG,700,10);
brand('#17394A',1398);grain(.09,120000);
