/* ===================== 徽章墙：按 5 个主题分区 + 自绘图标（游戏化 P3，方案 §7；跟 NBQ_MOMENTS_ON 一起开）=====================
 * 没拿到的只显示轮廓和一句怎么得到，不显示进度和百分比；图标统一自绘线条（替换各手机长相不一的 emoji）；场次类仍显示数字。
 * 开关关着 = 和原来一字不变。 */
const BDG_ZONES=[['起步',['first']],['足迹',['ten','fifty','hundred','night','early','surface','explorer','streak']],['相遇',['partner']],['善意',['kudos']],['贡献',['host10']]];
// 图标沿用 0300 里已有的自绘线条 BDG_ICON；开着时徽章墙 / 详情也用它（关着仍是彩色 emoji）
const _wallHex=bdgHex;bdgHex=function(icon,got){return typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON&&BDG_EMO[icon]?bdgSvg(icon,'bg-i'):_wallHex(icon,got)};
function bdgCell(b,uid,extra){return `<div class="bd${b.got?'':' lock'}"${extra} data-bdgd="${b.code}" data-u="${uid}"><div class="hx">${b.glyph}</div><b>${b.name}</b>`}
function bdgWall(s,uid,title){const tip=b=>title?` title="${esc(b.desc)}"`:'';
  if(!(typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON))return `<div class="bdgrid">${s.badges.map(b=>`${bdgCell(b,uid,tip(b))}<span>${b.got?b.desc:b.val+'/'+b.target}</span>${b.got?'':`<div class="pg"><i style="width:${b.val/b.target*100}%"></i></div>`}</div>`).join('')}</div>`;
  return BDG_ZONES.map(([z,codes])=>`<div class="bdz">${z}</div><div class="bdgrid">${codes.map(c=>s.badges.find(b=>b.code===c)).filter(Boolean).map(b=>`${bdgCell(b,uid,tip(b))}<span>${b.desc}</span></div>`).join('')}</div>`).join('')}
if(typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON){const k=BADGES.find(x=>x[0]==='streak');if(k){k[1]='连着四周见到你';k[2]='连续 4 周都在球场'}}
