/* ===== 选文件（ADR 0037 决定 4；方案 docs/design/前端统一模块_方案与复盘.md §三 M4）=====
 * nbqPick({accept,multiple,max,capture,onOver}) → Promise<File[]>：每次新建一个一次性的隐藏 input，选完就摘掉，不用记得清 value、页面里不留一堆。
 *   必须在用户点按的同一个事件里同步调用（iOS / Safari 只认用户手势里的 click）；调用方别在它前面 await。
 *   取消 = []：认 input 的 cancel 事件（Chrome 113+、Safari 16.4+）。更老的浏览器取消时没有任何事件，这个 Promise 就不结算，
 *     直到下一次 nbqPick 把它结算成 []——所以调用方只在拿到文件时做事，别在后面接「必须做」的收尾。
 *     不用「回到页面 1 秒没选到 = 取消」的猜法：iOS 选 HEIC 照片要先转码，change 可能晚好几秒，猜法会把用户刚选的照片丢掉。
 *   max = 最多几个：多选超了只取前 max 个，并调 onOver(max)（提示文案交给调用方）。
 *   入口按钮另有约定：iOS 点 file 入口会在被点元素上画黑框，入口做成 44pt 纯图标（frontend-state-ui-consistency §九 第 11 条），这里不画按钮。
 *   选图片用 nbqPick.img(o)（见文件末尾为什么）。照片的解码 / 去 EXIF / 压缩 / 上传仍走场边 SB.photo（0068），这里只负责「拿到文件」。 */
const nbqPick=(()=>{let last=null;
  return o=>{o=o||{};if(last)last([]);
    return new Promise(res=>{const i=document.createElement('input');let done=false;
      i.type='file';if(o.accept)i.accept=o.accept;i.multiple=!!o.multiple;if(o.capture)i.setAttribute('capture',o.capture);
      i.hidden=true;i.setAttribute('aria-hidden','true');i.tabIndex=-1;i.setAttribute('data-nbqpick','');
      const end=fs=>{if(done)return;done=true;if(last===end)last=null;i.remove();res(fs)};last=end;
      i.addEventListener('change',()=>{let fs=Array.from(i.files||[]);const m=+o.max||0;if(m&&fs.length>m){fs=fs.slice(0,m);if(typeof o.onOver==='function')o.onOver(m)}end(fs)});
      i.addEventListener('cancel',()=>end([]));
      document.body.appendChild(i);i.click()})}})();
/* 选图片：nbqPick.img({max,…})。accept 的「image 斜杠 星号」不写成字面量——静态守卫的去注释（src_scan blank）会把字符串里的「斜杠星号」当成块注释开头，
   一路盖到下一个「星号斜杠」，把中间的代码都当注释（场边 0070 踩过；地图 0621 迁移时又让 nbq_pend_guard 的登记键对不上）。 */
nbqPick.IMG=['image','*'].join('/');nbqPick.img=o=>nbqPick(Object.assign({accept:nbqPick.IMG},o));
