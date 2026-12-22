/* 邀请图的电脑入口：分享弹窗「微信群」那一栏加「保存分享图」（NBQ_SHAREQR_ON） */
if(NBQ_SHAREQR_ON){
  {const _o=openShare;openShare=function(id){const r=_o.apply(this,arguments),q=document.querySelector('.shr .shr-qr');
    if(q)q.insertAdjacentHTML('afterend',`<div class="shr-a"><button class="btn btn-o btn-sm" data-inv="${id}">保存分享图（带二维码）</button></div>`);return r}}
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-inv]');if(!b)return;const c=api.get(b.dataset.inv);
    if(!window.html2canvas){toast('图片生成中，请稍候');return}
    inviteBlob(c).then(bl=>{if(bl)imgSave(bl,`nanbanqiu-${c.share_code}.png`);else toast('保存失败'+(window.SC_ERR?'（'+SC_ERR+'）':'')+'，请截图保存')})});
}
