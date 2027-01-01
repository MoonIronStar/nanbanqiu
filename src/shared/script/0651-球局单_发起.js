/* ===================== 本周球局单 · 发起人（#2125 ③，开关 NBQ_BOARD_ON）=====================
 * 发局弹层日期可多选（同一时间、球场套到选中的几天，整批发布，一场不合格就一场都不发）；「我的球局」里的「发本周球局到群」和分享面板。 */
const ngMulti=f=>NBQ_BOARD_ON&&!f.edit;
const ngDays=f=>ngMulti(f)&&f.days&&f.days.includes(f.o)?f.days:[f.o];
function ngDayToggle(f,o){let d=ngDays(f).slice();if(!d.includes(o))d.push(o);else if(d.length>1)d=d.filter(x=>x!==o);f.days=d.sort((a,b)=>a-b);f.o=f.days[0]}
const ngMD=o=>`${cwOf(dayAt(o)).getMonth()+1}/${cwOf(dayAt(o)).getDate()}`;
const ngSumTxt=f=>ngDays(f).length>1?ngDays(f).map(ngMD).join('、'):dayTxt(f.o);
const ngGoTxt=f=>f.edit?'保存修改':ngDays(f).length>1?`发布 ${ngDays(f).length} 场球局`:'发布';
function ngPublishDays(f){const days=ngDays(f);if(days.some(o=>dayAt(o,f.t)<=NOW)){toast('有一场的时间已经过了');return}
  const b=document.querySelector('[data-ng="publish"]');if(b){if(b.disabled)return;b.disabled=true}
  nbqCreateBatch(f,days).then(d=>{if(d){CX_CLOSE();if(typeof go==='function')go('mine',true);else{UI.tab='mine';render()}bhOpen(days.length)}else if(b&&b.isConnected)b.disabled=false})}
// ---------- 入口和分享面板 ----------
const bhMine=()=>api.mine().filter(c=>c.isHost&&!c.past&&c.status!=='cancelled'&&c.visibility!=='private'&&dOff(c.start)<=7).sort((a,b)=>a.start-b.start);
const bhEntry=()=>NBQ_NAMES_ON?nmEntry():NBQ_BOARD_ON&&ME&&NBQ_NET?'<div style="display:flex;justify-content:flex-end;margin:0 0 8px"><button class="btn btn-s" data-bh="open" style="width:auto;height:34px;padding:0 14px;font-size:13px">发本周球局到群</button></div>':'';
let BH=null;
async function bhOpen(made){const gs=bhMine();
  if(!gs.length){toast('先发一场，再发到群里');openCreate();return}
  const r=await NBQ_NET.post('/api/me/board');if(!r.ok){toast(apiErrText(r.code));return}
  const D={host:{nickname:ME.name},games:gs.map(c=>({id:c.id,starts_at:c.starts_at}))};BH={code:r.data.code,title:bdTitle('',D),n:gs.length};
  SOFT_OPEN(`<div data-bh-sheet><div class="sh-t">${made?`已发布 ${made} 场`:'分享本周球局'}</div>
    <div class="mini">${av(ME)}<div style="flex:1;min-width:0"><b>${esc(BH.title)}</b><span class="s">${BH.n} 场 · 点开看时间和空位</span></div></div>
    <button class="btn btn-p w100" data-bh="wx" style="margin-top:12px">发到微信群</button>
    <button class="btn btn-s w100" data-bh="more" style="margin-top:8px">更多</button>
    <button class="btn-link" data-bh="add" style="margin-top:6px">时间或球场不同？再加几场</button></div>`)}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-bh]');if(!b)return;e.stopPropagation();const k=b.dataset.bh;
  if(k==='open')bhOpen();else if(k==='add'){CX_CLOSE();openCreate()}else if(BH)bdSend('host',k==='wx',BH.code,'',BH.title)},true);
