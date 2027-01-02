/* 看澳网收成一行（Issue #1676 · 功能 2 · 开关 NBQ_AOROW_ON）：手机发现页的大入口改成一行「一起看澳网 …… 89 天 ›」，临近开赛（明天 / 进行中）保持原大卡。
 * 只改已经插好的 .ao-entry；点击仍是 data-ao="open"。网页端本来就是顶部一个标签，不改。 */
if(NBQ_AOROW_ON){
  const el=$('.ao-entry'),i=aoEntryInfo(Date.now());
  if(el&&(i.k==='pre'||i.k==='over')){
    el.className='ao-entry ao-row';
    el.innerHTML=`<b>一起看澳网</b><span>${i.date?i.date+' · ':''}${i.k==='pre'?i.big+' 天':'回看'} ›</span>`}
}
