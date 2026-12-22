/* ===== 打完「下周同一时间？」（NBQ_NEXTWK_ON，Issue #1676；要 NBQ_WANT_ON 一起开）=====
 * 赛后记录点「好了」之后问一句；点「好」= 在想打时间格里替 TA 点上下周同一天同一时段。 */
function nextWkSlot(g){const t=new Date(+new Date(g.starts_at)+7*864e5),h=cwOf(t).getHours(),part=h<12?'am':h<17?'pm':'eve';
  const off=dOff(t),p2=n=>String(n).padStart(2,'0');
  return off>=0&&off<=7&&t>NOW?{day:`${cwOf(t).getFullYear()}-${p2(cwOf(t).getMonth()+1)}-${p2(cwOf(t).getDate())}`,part,text:`${WD[cwOf(t).getDay()]}${{am:'上午',pm:'下午',eve:'晚上'}[part]}`}:null}
function nextWkAsk(gid){const g=GAMES.find(x=>x.id===gid),s=g&&nextWkSlot(g);if(!s)return;
  INV_OPEN(`<div class="center"><div class="sh-t">下周同一时间？</div><p class="sh-s">下${esc(s.text)}。点了就等于举手，有人对上就告诉你</p></div>
  <button class="btn btn-p w100" data-nw="${s.day}|${s.part}">好</button><button class="btn btn-link w100" data-nw="">这次先不</button>`)}
async function nextWkAdd(k){await wantLoad();if(!WANT.sel)return;WANT.sel.add(k);WANT.dirty=true;wantSave()}
if(NBQ_NEXTWK_ON&&NBQ_WANT_ON){
  // 赛后记录后面可能还有一步（记手帐）：等那张卡片关掉再问，最多等 3 分钟；中途开了别的弹层就不打扰
  let nwTimer=0;const nwWait=gid=>{clearInterval(nwTimer);let n=0;nwTimer=setInterval(()=>{const box=document.querySelector('#sheet.show,#mbg.show');
    if(box&&box.querySelector('.rc,.rc2')&&++n<600)return;clearInterval(nwTimer);if(!box)nextWkAsk(gid)},300)};
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-rc="done"]');if(b&&ME)nwWait(b.dataset.g)},true);
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-nw]');if(!b)return;INV_CLOSE();if(b.dataset.nw)nextWkAdd(b.dataset.nw)});
}
