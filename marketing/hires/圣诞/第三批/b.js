/* 剪纸：一束夏天 */
x.fillStyle='#F6F1E6';x.fillRect(0,0,W,H);
function shape(pts,col){const q=[];for(let i=0;i<pts.length;i++){const[a,b]=pts[i];q.push([a+R(-1.6,1.6),b+R(-1.6,1.6)])}x.save();x.shadowColor='rgba(60,40,10,.16)';x.shadowBlur=9;x.shadowOffsetY=5;poly(q,col);x.restore()}
function frond(bx,by,ex,ey,bend,wd,n,col){const dx=ex-bx,dy=ey-by,D=Math.hypot(dx,dy),nx=-dy/D,ny=dx/D,cx=(bx+ex)/2+nx*bend,cy=(by+ey)/2+ny*bend;
 const at=t=>{const u=1-t;return[u*u*bx+2*u*t*cx+t*t*ex,u*u*by+2*u*t*cy+t*t*ey]};
 const tan=t=>Math.atan2(2*(1-t)*(cy-by)+2*t*(ey-cy),2*(1-t)*(cx-bx)+2*t*(ex-cx));
 x.save();x.shadowColor='rgba(60,40,10,.14)';x.shadowBlur=8;x.shadowOffsetY=4;const st=[];for(let i=0;i<=30;i++)st.push(at(i/30*.96));line(st,col,11);
 function lobe(t,side,len,w){const[a,b]=at(t),g=tan(t)+side*R(.82,.98);x.save();x.translate(a,b);x.rotate(g);x.fillStyle=col;x.beginPath();x.moveTo(-4,-5);
  x.bezierCurveTo(len*.35,-w*.35,len*.55,-w*1.05,len*.82,-w*.72);x.bezierCurveTo(len*1.1,-w*.35,len*1.08,w*.55,len*.78,w*.7);x.bezierCurveTo(len*.5,w*.85,len*.3,w*.3,-4,7);x.fill();x.restore()}
 for(let k=0;k<n;k++){const t=.3+k*(.6/n),f=1-k/(n*2.1);lobe(t,-1,wd*2*f,wd*.56*f);lobe(t+.3/n,1,wd*2*f,wd*.56*f)}
 const[a,b]=at(.94);x.translate(a,b);x.rotate(tan(.96));x.fillStyle=col;x.beginPath();x.ellipse(wd*.7,0,wd*.95,wd*.42,0,0,TAU);x.fill();x.restore()}
const O=[540,1100];
const F=(ex,ey,bend,wd,n,col)=>frond(O[0],O[1],ex,ey,bend,wd,n,col);
F(120,790,-110,56,4,'#1F4FA8');F(960,770,120,58,4,'#1F4FA8');
F(175,430,-70,62,4,'#2E7D4F');F(915,420,80,60,4,'#E2702E');
F(350,215,30,60,5,'#D23F31');F(745,205,-20,62,5,'#2E7D4F');
F(540,120,30,70,6,'#173F8F');
F(270,975,-60,36,3,'#E7A92F');F(820,965,60,36,3,'#D9678A');
for(const[a,b,r]of[[165,235,34],[915,215,25],[95,600,22],[985,565,30],[420,330,26],[668,385,34],[300,740,28],[790,720,30]]){x.save();x.shadowColor='rgba(60,40,10,.2)';x.shadowBlur=9;x.shadowOffsetY=5;dot(a,b,r,'#D6E03A');x.restore();
 x.save();x.beginPath();x.arc(a,b,r,0,TAU);x.clip();x.strokeStyle='#F6F1E6';x.lineWidth=r*.15;for(const s of[-1,1]){x.beginPath();x.arc(a+s*r*1.3,b,r,0,TAU);x.stroke()}x.restore()}
shape([[438,1085],[642,1085],[612,1195],[468,1195]],'#173F8F');shape([[424,1068],[656,1068],[652,1096],[428,1096]],'#E7A92F');
txt('圣诞快乐',540,1292,82,'#1C2F5E',SONG,900,28);txt('愿你的夏天，开得满满的。',540,1350,30,'#5B647C',SONG,400,8);
brand('#1C2F5E',1406);grain(.06,100000);
