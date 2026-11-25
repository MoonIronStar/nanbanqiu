// 守护兽 + 纹理：按用户 id 随机分配，可在「个性化」里换或重新随机
const ANIM={
cat:{n:'猫',d:'M10 21L11.5 7.5L20 13.5Q24 12.6 28 13.5L36.5 7.5L38 21Q39.5 35 24 40Q8.5 35 10 21Z M22.3 29.5H25.7L24 31.4Z M24 31.4V33 M7.5 27.5L15 28.5 M8 32L15 31 M40.5 27.5L33 28.5 M40 32L33 31',f:'<circle cx="18.5" cy="24" r="1.7"/><circle cx="29.5" cy="24" r="1.7"/>'},
tiger:{n:'虎',d:'M10 21L11.5 7.5L20 13.5Q24 12.6 28 13.5L36.5 7.5L38 21Q39.5 35 24 40Q8.5 35 10 21Z M24 15.5V19.5 M20.3 16.4L21.2 19.4 M27.7 16.4L26.8 19.4 M10.4 25L15 26 M11 29.5L15 29.5 M37.6 25L33 26 M37 29.5L33 29.5 M22.3 29.5H25.7L24 31.4Z M24 31.4Q23 34 20.5 33.5 M24 31.4Q25 34 27.5 33.5',f:'<circle cx="18.5" cy="23.5" r="1.7"/><circle cx="29.5" cy="23.5" r="1.7"/>'},
bear:{n:'熊',d:'M13.2 15.4A5.6 5.6 0 1 1 19 11.3 M29 11.3A5.6 5.6 0 1 1 34.8 15.4 M24 11Q38 11 38 26Q38 40 24 40Q10 40 10 26Q10 11 24 11Z M24 27.2Q30 27.2 30 31.4Q30 35.6 24 35.6Q18 35.6 18 31.4Q18 27.2 24 27.2Z',f:'<circle cx="18" cy="22.5" r="1.7"/><circle cx="30" cy="22.5" r="1.7"/><ellipse cx="24" cy="29.6" rx="2.2" ry="1.5"/>'},
koala:{n:'考拉',d:'M15.6 13.5A7.4 7.4 0 1 0 12.4 26.5 M32.4 13.5A7.4 7.4 0 1 1 35.6 26.5 M24 15Q36 15 36 27.5Q36 39.5 24 39.5Q12 39.5 12 27.5Q12 15 24 15Z',f:'<circle cx="18" cy="25" r="1.6"/><circle cx="30" cy="25" r="1.6"/><rect x="20.8" y="25" width="6.4" height="9.5" rx="3.2"/>'},
fox:{n:'狐',d:'M9 11L18.5 18.5Q24 16.8 29.5 18.5L39 11L36.5 26Q31 35 24 40Q17 35 11.5 26Z M11.5 26Q18 26.5 21 31 M36.5 26Q30 26.5 27 31',f:'<circle cx="18.5" cy="24.5" r="1.6"/><circle cx="29.5" cy="24.5" r="1.6"/><circle cx="24" cy="37" r="1.8"/>'},
bird:{n:'鸟',d:'M11 13L17.5 17Q24 14.5 30.5 17L37 13L36.5 26Q35.5 38 24 40.5Q12.5 38 11.5 26Z M18 19A5.2 5.2 0 1 1 18 29.4A5.2 5.2 0 1 1 18 19Z M30 19A5.2 5.2 0 1 1 30 29.4A5.2 5.2 0 1 1 30 19Z M22.6 29.6L24 33.4L25.4 29.6',f:'<circle cx="18" cy="24.2" r="1.9"/><circle cx="30" cy="24.2" r="1.9"/>'},
dragon:{n:'龙',d:'M18 15.5L14.5 5.5 M15.6 8.8L11 7.2 M30 15.5L33.5 5.5 M32.4 8.8L37 7.2 M14 17.5Q24 12.5 34 17.5L35 25Q37 29 35 33Q30.5 40 24 40Q17.5 40 13 33Q11 29 13 25Z M16.8 23.6Q19.4 21.2 22 23.6 M26 23.6Q28.6 21.2 31.2 23.6 M20.5 18.5L24 20.5L27.5 18.5 M13 31Q6.5 30 5.5 35Q5.5 39.5 9.5 38.2 M35 31Q41.5 30 42.5 35Q42.5 39.5 38.5 38.2',f:'<circle cx="19.4" cy="24.8" r="1.5"/><circle cx="28.6" cy="24.8" r="1.5"/><circle cx="21.2" cy="34" r="1.3"/><circle cx="26.8" cy="34" r="1.3"/>'},
};;
const ANIM_KEYS=Object.keys(ANIM);
const PATS=[['none','无'],['dots','圆点'],['pin','竖纹'],['diag','斜纹'],['wave','波浪'],['net','球网']];
const hsh=(s,salt)=>[...(salt+String(s))].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
const animOf=u=>u.card_animal||ANIM_KEYS[hsh(u.id,'a')%ANIM_KEYS.length];
const patOf=u=>u.card_pattern||PATS[1+hsh(u.id,'p')%(PATS.length-1)][0];
const animSVG=(k,sz,sw=2.3)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${ANIM[k].d}"/><g fill="currentColor" stroke="none">${ANIM[k].f}</g></svg>`;
const CTH=[['court','南伴绿','#0F7A5C','#C6EA3D','#052A22'],['hard','硬地','#1C82E0','#A8EBFF','#0A3A86'],['clay','红土','#E4572A','#FFE9D6','#8A1E0B'],['grass','草地','#66A23F','#F3ECCB','#2B521D'],['night','夜场','#1B2540','#E2EE7C','#080B14']];
