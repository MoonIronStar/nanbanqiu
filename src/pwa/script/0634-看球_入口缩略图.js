/* 现场墙（ADR 0035 · 方案 §4、§8 第 7 项）：发现页看球大入口带最新 3 张小图。开关 NBQ_AO_WALL_ON 打开、今天有照片时才加；
 * 读失败 / 没有照片就什么都不加，不挡首页。收成一行（.ao-row，开赛前）时不加；打码审核中的照片不上首页。 */
async function aowEntryThumbs(){const el=$('.ao-entry');if(!NBQ_AO_WALL_ON||!el||el.classList.contains('ao-row')||el.querySelector('.ao-th'))return;
  try{const h=await aoRead('/api/watch/wall/head',{}),n=h.ok&&h.data?+h.data.today||0:0;if(n<1)return;
    const r=await aoRead('/api/watch/wall',{limit:6}),ps=(r.ok&&r.data&&r.data.posts||[]).filter(p=>{const u=aowUrl(p);return u.src&&!u.held}).slice(0,3);
    const em=el.querySelector('.ao-em');if(!ps.length||!el.isConnected||!em||el.querySelector('.ao-th'))return;
    em.insertAdjacentHTML('beforeend',`<span class="ao-th">${ps.map(p=>`<img src="${esc(aowUrl(p).src)}" alt="" loading="lazy" decoding="async">`).join('')}<small>现场今天 ${n} 张</small></span>`)}catch(_){}}
if(NBQ_AO_ON)aowEntryThumbs();
