/* 水彩 */
x.fillStyle='#FBF7EC';x.fillRect(0,0,W,H);
function blob(cx,cy,rx,ry,col,a=.07,n=16){ /* 层层抖动的多边形叠出水彩 */
 let base=[];for(let i=0;i<12;i++){const t=i/12*TAU;base.push([cx+Math.cos(t)*rx*R(.85,1.15),cy+Math.sin(t)*ry*R(.85,1.15)])}
 function def(p,d,k){if(!d)return p;const q=[];p.forEach((u,i)=>{const v=p[(i+1)%p.length],L=Math.hypot(v[0]-u[0],v[1]-u[1]);q.push(u,[(u[0]+v[0])/2+R(-1,1)*L*k,(u[1]+v[1])/2+R(-1,1)*L*k])});return def(q,d-1,k)}
 base=def(base,3,.16);x.save();x.globalCompositeOperation=a>.1?'source-over':'multiply';x.globalAlpha=a>.1?a*.9:a*.55;for(let i=0;i<n;i++)poly(def(base,2,.13),col);
 x.globalAlpha=a>.1?.35:.1;x.strokeStyle=col;x.lineWidth=1.5;x.beginPath();def(base,2,.1).forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));x.closePath();x.stroke();x.restore()}
blob(540,560,470,380,'#8FC4E8',.035,24);blob(300,380,260,180,'#A9D3EC',.04);blob(820,460,230,200,'#F6C9A8',.045);blob(780,330,120,120,'#FFD877',.07,22);
blob(230,830,230,120,'#8DBB7A',.06);blob(850,840,250,130,'#8DBB7A',.06);blob(540,1000,520,110,'#E39A6E',.06,22);blob(540,1085,420,60,'#C97B55',.05);
/* 一串挂饰 */
const sag=t=>[60+960*t,250+Math.sin(t*Math.PI)*170];const pts=[];for(let i=0;i<=50;i++)pts.push(sag(i/50));line(pts,'#5E6B52',2.5);
[['#D35B45',.08],['ball',.2],['#5E9E8C',.33],['ball',.5],['#E2A33D',.66],['ball',.8],['#D35B45',.92]].forEach(([k,t],i)=>{const[a,b]=sag(t),l=28+(i%2)*30;line([[a,b],[a,b+l]],'#5E6B52',1.5);
 if(k==='ball'){ball(a,b+l+27,27)}
 else{blob(a,b+l+24,25,27,k,.13,14);dot(a-8,b+l+15,5,'rgba(255,255,255,.75)')}x.fillStyle='#8A7A4E';x.fillRect(a-6,b+l-4,12,8)});
function wstroke(p,col,w){x.save();x.globalCompositeOperation='multiply';for(let i=0;i<5;i++)line(p.map(q=>[q[0]+R(-2,2),q[1]+R(-2,2)]),col,w*R(.7,1.1)),x.globalAlpha=.45;x.restore()}
/* 球网 */
x.save();x.globalAlpha=.55;for(let i=110;i<=970;i+=22)line([[i+R(-2,2),790+Math.sin((i-110)/860*Math.PI)*18],[i+R(-3,3),955]],'#4A6456',1.3);for(let j=815;j<955;j+=23)line([[110,j],[540,j+10+R(-2,2)],[970,j]],'#4A6456',1.3);x.restore();
line([[108,786],[320,800],[540,808],[760,800],[972,786]],'#FFFDF5',17);wstroke([[108,778],[540,800],[972,778]],'#6F8C7C',3);
wstroke([[106,760],[110,975]],'#2F5747',13);wstroke([[974,760],[970,975]],'#2F5747',13);
/* 球拍、杯子、球 */
blob(520,1050,250,30,'#8A5A48',.07);
x.save();x.translate(385,975);x.rotate(.36);x.globalCompositeOperation='multiply';
for(let i=-54;i<=54;i+=13)line([[i,-228+Math.abs(i)*.5],[i,-72-Math.abs(i)*.4]],'rgba(80,100,110,.5)',1.2);for(let j=-215;j<-80;j+=13)line([[-56,j],[56,j]],'rgba(80,100,110,.5)',1.2);
for(let i=0;i<7;i++){x.globalAlpha=.3;x.strokeStyle='#C0442B';x.lineWidth=R(10,16);x.beginPath();x.ellipse(R(-2,2),-150+R(-2,2),65,83,R(-.02,.02),0,TAU);x.stroke()}x.globalAlpha=1;
wstroke([[-40,-84],[0,-32],[40,-84]],'#C0442B',11);wstroke([[0,-32],[0,20]],'#C0442B',15);wstroke([[0,20],[0,85]],'#35534A',24);x.restore();
function mug(a,b,col){x.save();x.fillStyle=col;x.globalAlpha=.85;x.beginPath();x.roundRect(a-44,b-46,88,100,[6,6,28,28]);x.fill();x.restore();
 wstroke([[a+42,b-25],[a+70,b-18],[a+68,b+15],[a+40,b+26]],col,11);x.fillStyle='rgba(255,252,240,.95)';x.beginPath();x.ellipse(a,b-46,44,11,0,0,TAU);x.fill();x.fillStyle='rgba(170,110,60,.6)';x.beginPath();x.ellipse(a,b-45,35,7,0,0,TAU);x.fill();
 for(const d of[-16,14]){const s=[];for(let i=0;i<=14;i++)s.push([a+d+Math.sin(i*.55)*10,b-68-i*6]);x.save();x.globalAlpha=.4;line(s,'#B79C86',4);x.restore()}}
mug(610,995,'#2F7A68');mug(745,1012,'#D9793F');
ball(505,1028,33)
for(let i=0;i<150;i++)blob(R(60,1020),R(120,1090),R(2,6),R(2,6),['#D35B45','#E2A33D','#5E9E8C','#6FA8D0'][i%4],.12,3);
txt('这一年，辛苦了。',540,1200,70,'#2F4A40',KAI,700,8);txt('坐下喝口热的，球明天再打。',540,1266,34,'#6B7568',KAI,400,4);txt('圣诞快乐',540,1318,30,'#C0442B',KAI,700,14);
brand('#2F4A40',1392);grain(.07,120000);
