const W=1080,H=1440,c=document.getElementById('c'),x=c.getContext('2d');
c.width=W*2;c.height=H*2;x.scale(2,2);
let S=7;const R=(a=1,b)=>{S=(S*16807)%2147483647;const r=S/2147483647;return b===undefined?r*a:a+r*(b-a)};
const TAU=Math.PI*2;
function lg(x0,y0,x1,y1,st){const g=x.createLinearGradient(x0,y0,x1,y1);st.forEach((s,i)=>g.addColorStop(s[0],s[1]));return g}
function rg(cx,cy,r0,r1,st){const g=x.createRadialGradient(cx,cy,r0,cx,cy,r1);st.forEach(s=>g.addColorStop(s[0],s[1]));return g}
function dot(cx,cy,r,f){x.fillStyle=f;x.beginPath();x.arc(cx,cy,r,0,TAU);x.fill()}
function poly(p,f){x.fillStyle=f;x.beginPath();p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath();x.fill()}
function line(p,col,w){x.strokeStyle=col;x.lineWidth=w;x.lineCap='round';x.lineJoin='round';x.beginPath();p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.stroke()}
function glow(cx,cy,r,col){x.save();x.globalCompositeOperation='lighter';x.fillStyle=rg(cx,cy,0,r,[[0,col],[1,'rgba(0,0,0,0)']]);x.fillRect(cx-r,cy-r,r*2,r*2);x.restore()}
function ball(cx,cy,r){x.save();dot(cx,cy,r,rg(cx-r*.35,cy-r*.4,r*.1,r*1.35,[[0,'#F4FF9A'],[.5,'#CDEB34'],[1,'#7E9E17']]));
 x.beginPath();x.arc(cx,cy,r,0,TAU);x.clip();x.strokeStyle='#FBFFF0';x.lineWidth=Math.max(1,r*.11);
 for(const s of[-1,1]){x.beginPath();x.arc(cx+s*r*1.28,cy,r*.98,0,TAU);x.stroke()}x.restore()}
function racket(cx,cy,s,ang,frame,grip){x.save();x.translate(cx,cy);x.rotate(ang);x.scale(s,s);
 x.save();x.beginPath();x.ellipse(0,-150,62,80,0,0,TAU);x.clip();x.strokeStyle='rgba(255,250,235,.75)';x.lineWidth=1.6;
 for(let i=-60;i<=60;i+=13){x.beginPath();x.moveTo(i,-235);x.lineTo(i,-65);x.stroke()}
 for(let j=-228;j<=-70;j+=13){x.beginPath();x.moveTo(-66,j);x.lineTo(66,j);x.stroke()}x.restore();
 x.strokeStyle=frame;x.lineWidth=13;x.beginPath();x.ellipse(0,-150,64,82,0,0,TAU);x.stroke();
 line([[-40,-85],[0,-35],[40,-85]],frame,10);line([[0,-35],[0,20]],frame,14);line([[0,15],[0,95]],grip,23);
 for(let j=22;j<92;j+=13)line([[-11,j+7],[11,j]],'rgba(0,0,0,.2)',2);x.restore()}
function txt(t,cx,cy,size,col,font,weight=400,sp=0){x.save();x.fillStyle=col;x.font=`${weight} ${size}px ${font}`;x.textAlign='left';x.letterSpacing=sp+'px';
 const w=x.measureText(t).width-sp;x.fillText(t,cx-w/2,cy);x.restore()}
const SONG="'Songti SC',serif",HEI="'PingFang SC',sans-serif",KAI="'Kaiti SC','STKaiti',serif",ROUND="'Yuanti SC','PingFang SC',sans-serif";
function brand(col,cy=1400){ball(486,cy-8,12);txt('南伴球',554,cy,25,col,HEI,600,5)}
function grain(a,n=90000){for(let i=0;i<n;i++){x.fillStyle=R()<.5?`rgba(0,0,0,${R(a)})`:`rgba(255,255,255,${R(a)})`;x.fillRect(R(W),R(H),1.2,1.2)}}
