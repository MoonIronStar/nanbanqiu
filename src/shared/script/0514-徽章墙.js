/* ===================== 徽章墙：按 5 个主题分区 + 自绘图标（游戏化 P3，方案 §7；跟 NBQ_MOMENTS_ON 一起开）=====================
 * 没拿到的只显示轮廓和一句怎么得到，不显示进度和百分比；图标统一自绘线条（替换各手机长相不一的 emoji）；场次类仍显示数字。
 * 开关关着 = 和原来一字不变。 */
const BDG_ZONES=[['起步',['first']],['足迹',['five','ten','fifty','hundred','night','early','surface','explorer','streak']],['相遇',['first_host','partner']],['善意',['first_kind','kudos','warm','newbie_friend']],['贡献',['host10','first_pin','mapper']]];
// 图标沿用 0300 里已有的自绘线条 BDG_ICON；开着时徽章墙 / 详情也用它（关着仍是彩色 emoji）
const _wallHex=bdgHex;bdgHex=function(icon,got){return typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON&&BDG_EMO[icon]?bdgSvg(icon,'bg-i'):_wallHex(icon,got)};
function bdgCell(b,uid,extra){return `<div class="bd${b.got?'':' lock'}"${extra} data-bdgd="${b.code}" data-u="${uid}"><div class="hx">${b.glyph}</div><b>${b.name}</b>`}
function bdgWall(s,uid,title){const tip=b=>title?` title="${esc(b.desc)}"`:'';
  if(!(typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON))return `<div class="bdgrid">${s.badges.map(b=>`${bdgCell(b,uid,tip(b))}<span>${b.got?b.desc:b.val+'/'+b.target}</span>${b.got?'':`<div class="pg"><i style="width:${b.val/b.target*100}%"></i></div>`}</div>`).join('')}</div>`;
  return BDG_ZONES.map(([z,codes])=>`<div class="bdz">${z}</div><div class="bdgrid">${codes.map(c=>s.badges.find(b=>b.code===c)).filter(Boolean).map(b=>`${bdgCell(b,uid,tip(b))}<span>${b.desc}</span></div>`).join('')}</div>`).join('')}
if(typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON){const k=BADGES.find(x=>x[0]==='streak');if(k){k[1]='连着四周见到你';k[2]='连续 4 周都在球场'}}
// 方案 §7 新增的 7 枚（迁移 20270210 放进 api_badges_claim 白名单）。仪式由时刻卡负责，这里只静默记录：老球友一次多出几枚也不补弹
const BDG_NEW=['five','first_host','first_kind','warm','newbie_friend','first_pin','mapper'];
if(typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON){
  const mine=(uid,f)=>!!ME&&uid===ME.id&&MOM.list.some(f)?1:0;   // 后四枚只认服务器给本人的时刻
  BADGES.push(['five','五场','完成 5 场','#5',5,s=>s.played],['first_kind','第一份好意','第一次收到好印象','✨',1,s=>s.kudos],
    ['newbie_friend','照顾新手','5 位球友说你照顾新手','🌱',1,(s,uid)=>mine(uid,m=>m.kind==='trait'&&m.key==='newbie')],
    ['first_pin','第一枚图钉','标的地点第一次通过审核','📍',1,(s,uid)=>mine(uid,m=>m.kind==='pin')],
    ['first_host','第一次组局','组的第一场球打成了','🏓',1,s=>s.hosted],
    ['warm','让人舒服','5 位球友说你友善','🌤️',1,(s,uid)=>mine(uid,m=>m.kind==='trait'&&m.key!=='newbie')],
    ['mapper','画地图的人','标的 5 个地点通过审核','🗺️',1,(s,uid)=>mine(uid,m=>m.kind==='mapper')]);
  Object.assign(BDG_UNIT,{five:'场',first_kind:'次好评',newbie_friend:'次认可',first_pin:'个标点',first_host:'场',warm:'次认可',mapper:'次'});
  const _newChk=bdgCheck;bdgCheck=function(force){
    if(ME&&(force||Date.now()-BDG_T>=2000)&&(!bdgOn()||BDG_SRV||BDG_FAIL)){const r=BDG[ME.id]=BDG[ME.id]||{};
      const got=stats(ME.id).badges.filter(b=>b.cur&&BDG_NEW.includes(b.code)&&!r[b.code]).map(b=>b.code);
      got.forEach(c=>{r[c]={at:null,seen:true};if(bdgOn())bdgSeenAdd(ME.id,c)});if(got.length)bdgSync(got,got)}
    return _newChk(force)}}
