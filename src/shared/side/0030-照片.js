/* ===== 照片：只画真照片 <img>；字符串键（旧示意图）不再内置，画空占位（#369 D2b） ===== */
// 竖图（设计稿 v35：竖拍的照片在列表 / 详情是 4:5 的高卡片，不压成扁条）：按真实宽高认
const isPt=p=>!!(p&&p.ph&&p.w>0&&p.h>p.w*1.05);
// 框的宽高比 = 照片宽高比，限在 4:5 到 1.91:1，超出才裁；缺宽高按 4:3。开关关 = ''（各处沿用原来的规则）
const sbRatio=p=>{if(typeof NBQ_SBRATIO_ON==='undefined'||!NBQ_SBRATIO_ON||!(p&&p.ph))return '';return Math.min(1.91,Math.max(.8,+p.w>0&&+p.h>0?p.w/p.h:4/3)).toFixed(3)};
// 框的附加标记（开关开时）：sbt = 偏高的框，电脑端限高后整张缩进去不裁；arx = 缺宽高，载入后按真实尺寸校正（sbFix）
const sbBox=(p,sr)=>!sr?'':(+sr<1.2?' sbt':'')+(+p.w>0&&+p.h>0?'':' arx');
const sbFix=img=>{const box=img.closest('.arx'),w=img.naturalWidth,h=img.naturalHeight;if(!box||!(w>0&&h>0))return;const hp=img.closest('.hp');if(hp&&hp.previousElementSibling)return;
  const r=sbRatio({ph:1,w,h});if(!r)return;box.classList.remove('arx');box.classList.toggle('sbt',+r<1.2);if(box.classList.contains('hero'))box.style.aspectRatio=r;else box.style.setProperty('--ar',r)};
// 左右滑的后几张：比例和首图（= 框）差得多的，整张显示不裁
const sbFit=(p,first)=>{const a=sbRatio(first);if(!a||p===first)return '';return +p.w>0&&+p.h>0&&Math.abs(p.w/p.h/a-1)<.04?'':' fit'};
// 真照片（#450）：n 是 {ph:1,t,u,b} 对象时画 <img>（band 列表行用缩略 t；hero 详情和 full 大图用 u（1600 边，缩略放大会糊）；打码的只有 b）；字符串键仍走内置插画
// 地址只认 blob: / https: / 站内 /api/（接口签名地址、本地缩略图），其余一律不画（xss_static 白名单：phSrc）
const phOk=u=>{u=String(u||'');return /^(blob:|https:\/\/|\/api\/)/.test(u)?esc(u):''};
const phSrc=(n,crop)=>phOk((n.u||n.t)||n.b);
// 列表卡片图（#488）：o.sz = 卡片实际渲染宽（CSS 宽，别乘 DPR；浏览器自己乘）。有 o.sz 且 t(960 边) / u(1600 边) 两档都是站内签名地址、能算出各自真实宽（w 描述符 = 变体真实宽，不放大）才出 srcset；
//   缺宽高 / 两档一样宽（原图本来就小）/ 只有一档（打码图只给 b）/ blob 本地预览 → 不出，行为同改前（只用 u）。旧测试库里 480 边的旧 t 图描述符会偏大一档（正式站照片发布仍关，无存量）。o.lazy = 屏外延迟加载（原生 loading，距离由浏览器定）
const PHE={t:960,u:1600};
const phW=(n,k)=>{const w=+n.w,h=+n.h;return w>0&&h>0?Math.max(1,Math.round(w*Math.min(1,PHE[k]/Math.max(w,h)))):0};
const phSet=(n,o)=>{if(!o||!o.sz)return '';const a=phOk(n.t),b=phOk(n.u),wt=phW(n,'t'),wu=phW(n,'u');return a&&b&&a!==b&&!/^blob:/.test(a+b)&&wt&&wu>wt?` srcset="${a} ${wt}w, ${b} ${wu}w" sizes="${esc(o.sz)}"`:''};
// 列表卡片观感（#492 ③④，v2）：只对带 o.sz 的列表卡片生效。①48px 的 b 图放大虚化当「氛围底」（整张卡带着这张图的主色，也是加载占位）；②主图 onload 后「显影」淡入（见 0070 的 load 监听，3 秒兜底必显示）；③统一调色 + 加强颗粒（CSS，.ln.pc .tn.am）；④原图宽 < 600（变体不放大，说明源图本来就小）且宽高比在 0.6–1.8（极端比例不走相框，居中留白会发飘）→ 不满铺，居中摆成相框，不把小图拉糊
// 视觉框模式（#492）：cover 满铺｜tall 竖图（hero 用 .pt 版式）｜frame 低清小图相框；列表卡片只分 cover / frame
const phMode=(n,o)=>{if(!(n&&n.ph))return 'cover';const r=+n.h/+n.w;return phAm(n,o)&&+n.w>0&&+n.w<600&&!n.bl&&r>=.6&&r<=1.8?'frame':isPt(n)?'tall':'cover'};
const phAm=(n,o)=>o&&o.sz&&o.am!==0&&phOk(n.b)?phOk(n.b):'';  // o.am===0：只要 srcset / 懒加载，不要氛围底和相框（话题方格、胶囊缩略）
const SB_REV=new Set(),sbRevSeen=k=>{if(k){SB_REV.add(k);if(SB_REV.size>400)SB_REV.delete(SB_REV.values().next().value)}};
// 列表入场编排（#504 静光）：只入场一次的帖子 id（上限 400）；节奏表、图片显影时刻见 docs/design/列表入场编排.md §四
const SB_ENT=new Set(),sbEntSeen=k=>{if(k){SB_ENT.add(k);if(SB_ENT.size>400)SB_ENT.delete(SB_ENT.values().next().value)}};
const SB_TEMPO={start:320,gap:[300,240,200,200,220,260],dur:1.5};
const sbEnterPlan=(n,fresh)=>{let t=SB_TEMPO.start*(fresh?.6:1);return Array.from({length:n},(_,i)=>{const d=Math.round(t);t+=SB_TEMPO.gap[Math.min(i,SB_TEMPO.gap.length-1)];return d})};   // 每张卡片的延迟 ms（自上而下）
const sbRevealPlan=(ds,has)=>{let last=-1e9;return ds.map((d,i)=>has[i]?(last=Math.max(d+SB_TEMPO.dur*900+240,last+260)):null)};   // 图片显影时刻：晚于自己的卡片、保持上下顺序
const PIC=(n,crop='full',tone,o)=>{if(!(n&&n.ph))return `<div class="tn${tone?' t-'+tone:''}"></div>`;
  const am=phAm(n,o),sm=phMode(n,o)==='frame';
  return `<div class="tn${tone?' t-'+tone:''}${am?' am':''}${sm?' sm':''}"><img class="mi${am&&SB_REV.has(phSrc(n,crop).replace(/&amp;/g,'&'))?' ld':''}" src="${phSrc(n,crop)}"${phSet(n,o)} alt="" decoding="async"${o&&o.lazy?' loading="lazy"':''} style="width:100%;height:100%;object-fit:cover;display:block">${am?`<i class="amb" style="background-image:url(&quot;${am}&quot;)"></i>`:''}${n.bl?'<span class="blh">已打码</span>':''}</div>`};

