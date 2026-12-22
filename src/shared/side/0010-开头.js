const SB_CSS=`:host{--st:50px;
  --bg:#F2F4F2;--sf:#FFFFFF;--ink:#1B2620;--ink2:#44504A;--mut:#5F6D66;--dim:#7F8882;--hair:rgba(27,38,32,.09);
  --acc:#176B4D;--new:#E4F1A6;--lime:#C6EA3D;
  --glass:rgba(255,255,255,.8);--gb:blur(24px) saturate(1.8);
  --gs:inset 0 0 0 .5px rgba(255,255,255,.9),0 0 0 .5px rgba(20,21,22,.1),0 14px 34px -16px rgba(20,21,22,.36);
  --noise:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .04 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  --spring:cubic-bezier(.3,1.35,.5,1);--out:cubic-bezier(.2,.85,.2,1);
}
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
:host{display:block;font:14px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;font-feature-settings:"tnum"}
button,input{font:inherit;color:inherit}button{border:0;background:none;cursor:pointer}
svg.i{width:18px;height:18px;flex:none}

/* ===== 稿纸 ===== */
.doc{max-width:1500px;margin:0 auto;padding:68px 44px 120px}
.ey{font-size:11.5px;font-weight:600;letter-spacing:.22em;color:var(--acc);text-transform:uppercase}
.intro{display:grid;grid-template-columns:1fr 1fr;gap:64px;align-items:end}
.intro h1{font-size:50px;font-weight:700;letter-spacing:-.04em;line-height:1.1;margin-top:14px}
.intro h1 span{color:var(--mut)}
.intro p{font-size:15px;line-height:1.9;color:var(--ink2)}
.det6{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:var(--hair);border-radius:18px;overflow:hidden;margin-top:44px}
.det6 div{background:var(--bg);padding:22px 24px}
.det6 span{font-size:11px;font-weight:600;letter-spacing:.14em;color:var(--mut)}
.det6 b{display:block;font-size:15px;font-weight:650;margin:7px 0 6px}.det6 p{font-size:13px;color:var(--ink2);line-height:1.75}
.sec{margin-top:84px}.sec>h2{font-size:22px;font-weight:700;letter-spacing:-.02em}.sec>.sub{color:var(--ink2);margin-top:6px;font-size:14px;line-height:1.75;max-width:920px}
.phones{display:grid;grid-template-columns:repeat(3,max-content);gap:48px 56px;margin-top:30px;justify-content:center}
@media(max-width:1300px){.phones{grid-template-columns:repeat(2,max-content)}}@media(max-width:860px){.phones,.intro,.story{grid-template-columns:1fr!important}}
.ph{display:flex;flex-direction:column;gap:12px}.ph>small{font-size:12.5px;font-weight:650;padding-left:6px}.ph>small i{font-style:normal;color:var(--mut);font-weight:500;margin-left:8px}
.dev{width:375px;height:812px;border-radius:48px;background:var(--bg);position:relative;overflow:hidden;overflow:clip;box-shadow:0 0 0 10px #141617,0 0 0 11px #2D3031,0 46px 84px -36px rgba(23,25,26,.5);transition:background .5s}
.island{position:absolute;top:11px;left:50%;transform:translateX(-50%);width:118px;height:34px;border-radius:20px;background:#090A0B;z-index:95}

/* 拆开看 */
.story{display:grid;grid-template-columns:400px 1fr;gap:40px;margin-top:30px;align-items:start}
.demo{background:var(--bg);border-radius:26px;box-shadow:0 0 0 1px #D4D7D4,0 30px 60px -40px rgba(23,25,26,.45);overflow:hidden}
.demo .dh{display:flex;align-items:center;padding:18px 22px 6px;font-size:12px;color:var(--mut);gap:8px}
.demo .dh b{color:var(--ink);font-size:14px;font-weight:700;margin-right:auto}
.demo .rp2{height:28px;padding:0 12px;border-radius:14px;background:var(--ink);color:#fff;font-size:12px;font-weight:600}
.demo .dl{height:400px;overflow:hidden;display:flex;flex-direction:column;padding-top:6px}
.frames{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.fr{background:var(--bg);border-radius:18px;padding:26px 24px 18px;box-shadow:0 0 0 1px #D7DAD7;min-height:150px;display:flex;flex-direction:column}
.fr .stage{flex:1;position:relative;padding-top:6px}
.fr small{display:flex;gap:8px;font-size:12px;color:var(--mut);margin-top:12px}.fr small b{color:var(--ink);font-weight:650}

/* ===== App ===== */
.sbar{position:absolute;left:0;right:0;top:0;height:50px;display:flex;align-items:center;justify-content:space-between;padding:4px 28px 0 34px;font-size:14.5px;font-weight:600;z-index:90;pointer-events:none;color:var(--ink);transition:color .4s}
.view{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--bg);overflow:hidden;transform-origin:50% 0;transition:transform .55s var(--out),border-radius .55s var(--out),filter .55s}
.hd{padding:calc(var(--st) + 10px) 24px 6px;display:flex;align-items:flex-end}
.hd h3{font-size:22px;font-weight:700;letter-spacing:-.03em;line-height:1.1}
.hd .sub{font-size:11.5px;color:var(--mut);margin-top:5px;display:flex;align-items:center;gap:7px}
.dot{width:6px;height:6px;border-radius:50%;background:#2F9E6A;flex:none;position:relative}.dot::after{content:"";position:absolute;inset:0;border-radius:50%;background:#2F9E6A;opacity:0;animation:pu 2.4s infinite;will-change:transform,opacity}
@keyframes pu{0%{transform:scale(1);opacity:.45}70%,100%{transform:scale(3.2);opacity:0}}
.hd .sp{flex:1}
.seg{display:flex;background:#E4E7E4;border-radius:10px;padding:2px;font-size:12px;font-weight:600;position:relative}
.seg::before{content:"";position:absolute;top:2px;bottom:2px;left:2px;width:calc(50% - 2px);background:var(--sf);border-radius:8px;box-shadow:0 1px 2px rgba(0,0,0,.07);transition:transform .45s var(--spring)}
.seg.far::before{transform:translateX(100%)}
.seg button{position:relative;height:26px;width:46px;border-radius:8px;color:var(--ink2);transition:color .25s}
.seg button.on{color:var(--ink)}
.scroll{flex:1;overflow-y:auto;overscroll-behavior:contain;§§scrollbar-width:none;padding:6px 0 200px}.scroll::-webkit-scrollbar{display:none}
[data-s]{display:flex;flex-direction:column}

/* 一行 */
.slot{flex:none}
.ln{position:relative;padding:15px 24px 14px;cursor:pointer;transition:background-color .25s,transform .2s;flex:none}
.ln::after{content:"";position:absolute;left:24px;right:24px;bottom:0;height:1px;background:var(--hair)}
.ln:has(+.pc)::after,.ln:has(+.slot>.pc)::after,.slot:has(+.pc)>.ln::after,.slot:has(+.slot>.pc)>.ln::after{display:none}
.ln:active{transform:scale(.988)}
.bd{position:relative;min-width:0}
.t{line-height:0}
.tx{display:inline-block;max-width:100%;font-size:15.5px;font-weight:500;line-height:1.5;letter-spacing:-.005em;color:rgba(23,25,26,var(--a,1));transform-origin:0 100%;vertical-align:top}
.c{display:inline-block;white-space:pre}
.tx.bub{position:relative;isolation:isolate;padding:7px 13px;margin:-7px -13px;max-width:calc(100% + 26px);border-radius:17px 17px 17px 5px}
.tx>.bb{position:absolute;inset:0;z-index:-1;border-radius:inherit;background:var(--sf);box-shadow:0 0 0 1px rgba(23,25,26,.05),0 10px 24px -14px rgba(23,25,26,.45);pointer-events:none}
.tx.bub.sm{padding:5px 10px;margin:-5px -10px;max-width:calc(100% + 20px);border-radius:13px 13px 13px 4px}

.rp{display:flex;gap:8px;align-items:flex-start;margin-top:6px;color:rgba(23,25,26,calc(var(--a,1)*.6))}
.rp .q{flex:none;width:8px;height:7px;margin-top:7px;border:1.4px solid currentColor;opacity:.55;border-radius:4px 4px 4px 1px}
.rp .tx{font-size:13.5px;font-weight:400;line-height:1.5;color:inherit}
.m{display:flex;align-items:center;gap:7px;margin-top:5px;font-size:11px;line-height:16px;color:rgba(23,25,26,calc(var(--a,1)*.42))}
.m i{font-style:normal}
.pl{letter-spacing:.08em;text-transform:uppercase;font-weight:600;cursor:pointer;transition:color .2s}
.pl:hover{color:var(--acc)}
.sp{flex:1}
.cnt{display:inline-flex;align-items:center;gap:4px;margin-right:4px}.cnt svg{width:13px;height:13px;color:var(--dim)}

/* 照片做底 */
.ln.pc{margin:7px 14px;padding:0;border-radius:18px;min-height:138px;display:flex;overflow:hidden;color:#fff;isolation:isolate}
.ln.pc::after{display:none}
.pc .bg{position:absolute;inset:0;background:#2E3231;z-index:-1}
.pc .bg img{object-position:50% 36%}
.desk .ln.pc.lnar{aspect-ratio:var(--ar)}
.bg svg{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:calc(.42 + .58*var(--a,1));filter:saturate(calc(.25 + .75*var(--a,1)))}
.pc .bg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,15,15,0) 18%,rgba(14,15,15,.5) 60%,rgba(14,15,15,.68)),linear-gradient(90deg,rgba(14,15,15,.22),rgba(14,15,15,0) 70%)}
.pc .bd{align-self:flex-end;width:100%;padding:16px 18px 13px}
.pc .tx{color:#fff;text-shadow:0 1px 14px rgba(0,0,0,.28)}
.pc .tx>.bb{background:rgba(255,255,255,.2);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:none}

.pc .rp{color:rgba(255,255,255,.78)}
.pc .m{color:rgba(255,255,255,.7)}.pc .cnt svg,.pc .ball svg{color:rgba(255,255,255,.8)}

/* 正在说… */
.typing{position:absolute;display:flex;align-items:center;gap:4px;height:30px;padding:0 12px;border-radius:15px 15px 15px 5px;background:var(--sf);box-shadow:0 0 0 1px rgba(23,25,26,.05),0 10px 22px -12px rgba(23,25,26,.42);transform-origin:0 100%;z-index:3;pointer-events:none}
.typing i{width:5px;height:5px;border-radius:50%;background:var(--ink2);animation:td 1.05s infinite ease-in-out}
.typing i:nth-child(2){animation-delay:.14s}.typing i:nth-child(3){animation-delay:.28s}
.typing.sm{height:22px;padding:0 9px;gap:3px;border-radius:11px 11px 11px 4px}.typing.sm i{width:4px;height:4px}
@keyframes td{0%,60%,100%{transform:none;opacity:.3}30%{transform:translateY(-3px);opacity:.85}}

/* 网球 */
.ball{display:inline-flex;align-items:center;gap:4px;color:inherit;padding:2px 0 2px 4px;position:relative}
.bw{position:relative;display:inline-flex}
.ball svg{width:14px;height:14px;color:var(--dim);transition:color .2s}
.ball:hover svg{color:var(--ink2)}
.ring{position:absolute;inset:-1px;border-radius:50%;border:1.5px solid var(--lime);pointer-events:none}
.odo{display:inline-block;height:16px;line-height:16px;overflow:hidden;font-weight:600;min-width:6px}
.odo b,.roll b{display:block;font-weight:600;height:16px}.roll{display:block}
.ball.big{height:34px;padding:0 13px 0 11px;border-radius:17px;background:var(--sf);box-shadow:0 0 0 1px rgba(23,25,26,.06);gap:6px;font-size:13px;color:var(--ink)}
.ball.big svg{width:17px;height:17px}

/* 底部输入 */
.bar{position:absolute;left:0;right:0;bottom:0;padding:36px 14px 26px;background:linear-gradient(rgba(242,244,242,0),var(--bg) 36%);z-index:20}
.box{display:flex;align-items:center;gap:6px;height:50px;border-radius:25px;background:var(--sf);padding:0 5px 0 16px;box-shadow:0 0 0 1px rgba(0,0,0,.04),0 14px 30px -18px rgba(23,25,26,.4);position:relative}
.box input{flex:1;border:0;outline:0;background:none;font-size:16px;min-width:0;position:relative;z-index:2}
.box .hint{position:absolute;left:16px;right:186px;top:0;bottom:0;line-height:50px;color:var(--mut);font-size:15px;pointer-events:none;transition:opacity .35s,transform .35s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.box .hint.out{opacity:0;transform:translateY(-6px)}
[data-att]{display:contents}.att{width:30px;height:30px;border-radius:9px;overflow:hidden;position:relative;flex:none;margin-left:-8px;box-shadow:0 0 0 1px rgba(0,0,0,.06)}.att svg{width:100%;height:100%;display:block}
.cam,.where{flex:none;height:32px;border-radius:16px;display:flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:var(--ink2);padding:0 9px;overflow:hidden}
.cam{width:34px;padding:0;justify-content:center;transition:color .2s}.cam.on{color:var(--acc)}.cam svg,.where svg{width:16px;height:16px}
.where{background:var(--bg);letter-spacing:.04em}
.send{width:40px;height:40px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;flex:none;transition:transform .25s var(--spring),opacity .2s;overflow:hidden}
.send svg{width:17px;height:17px}.send:disabled{opacity:.14}
.tap .send:disabled{pointer-events:none}
.tap .box .open{position:absolute;inset:0;border-radius:25px;z-index:1;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.tap .box .open:active{background:rgba(20,21,22,.035)}
.tap .box .where,.tap .box .cam,.tap .box .send{position:relative;z-index:2}
.tap .box .where{margin-left:auto}
.tap .box .hh{position:static;flex:1;min-width:0;line-height:normal}
.where{max-width:46%}
.where .plv{min-width:0}
.tap .box .ghost{position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0}.send:not(:disabled):active{transform:scale(.88)}
.tabs{display:flex;justify-content:space-around;padding-top:14px;font-size:10px;font-weight:600;color:var(--mut)}
.tabs span{display:flex;flex-direction:column;align-items:center;gap:3px}.tabs svg{width:21px;height:21px}.tabs .on{color:var(--ink)}
.more{position:absolute;left:50%;top:calc(var(--st) + 56px);transform:translate(-50%,-10px);opacity:0;pointer-events:none;height:30px;padding:0 13px;border-radius:999px;background:var(--ink);color:#fff;font-size:12px;font-weight:600;z-index:30;transition:all .4s var(--spring)}
.more.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.court .more,.wall .more{z-index:5}

/* 详情：升起的卡片 */
.scrim{position:absolute;inset:0;background:rgba(14,15,15,.42);opacity:0;pointer-events:none;transition:opacity .45s;z-index:55}
.sheet{position:absolute;left:0;right:0;bottom:0;top:calc(var(--st) + 8px);background:var(--bg);border-radius:28px 28px 0 0;transform:translateY(102%);transition:transform .55s var(--out);z-index:60;display:flex;flex-direction:column;box-shadow:0 -14px 40px -24px rgba(0,0,0,.35)}
.dev.sheeting{background:#0F1011}
.sheeting .scrim{opacity:1;pointer-events:auto}
.sheeting .sheet{transform:none}
.dev.sheeting .sbar{color:#fff}
.dev.sheeting .home,.dev.sheeting.incourt .court{transform:translateY(12px) scale(.93);border-radius:24px;filter:brightness(.8)}
.grab{width:38px;height:5px;border-radius:3px;background:#CFD2CF;margin:9px auto 0;flex:none}
.sh-top{display:flex;align-items:center;gap:7px;padding:14px 18px 10px 24px;font-size:11.5px;color:var(--mut);flex:none}
.sh-top i{font-style:normal}
.ib2{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;color:var(--ink2);transition:background .2s}.ib2:hover{background:rgba(23,25,26,.05)}
.shx{display:grid;background:rgba(20,21,22,.06);color:var(--ink)}.shx:active{background:rgba(20,21,22,.12)}.sheet .sh-top,.sheet .grab{touch-action:none}.sheet.dragging{transition:none!important}
.sh-sc{flex:1;overflow-y:auto;overscroll-behavior:contain;§§scrollbar-width:none;padding:0 24px 130px}.sh-sc::-webkit-scrollbar{display:none}
.hero{border-radius:16px;overflow:hidden;aspect-ratio:4/3;position:relative;margin:2px -6px 18px;cursor:zoom-in;background:#2E3231}
.hero svg{position:absolute;inset:0;width:100%;height:100%}
.sh-t{font-size:21px;font-weight:550;line-height:1.45;letter-spacing:-.015em}
.life{display:flex;align-items:center;gap:16px;margin-top:16px;padding-bottom:20px;border-bottom:1px solid var(--hair)}
.lf{flex:1;font-size:11.5px;color:var(--mut)}
.lf b{display:block;height:2px;border-radius:2px;background:var(--hair);margin-top:7px;overflow:hidden}
.lf b i{display:block;height:100%;background:var(--ink2);border-radius:2px;transform-origin:0 0;animation:life 1.1s var(--out) both .25s}
@keyframes life{from{transform:scaleX(0)}}
.rh{font-size:11.5px;font-weight:600;color:var(--mut);margin:18px 0 12px;letter-spacing:.02em}
.rs{display:flex;flex-direction:column;gap:12px}
.rr{display:flex;flex-direction:column;align-items:flex-start;gap:4px;position:relative}
.rr .tx{background:var(--sf);padding:8px 13px;border-radius:18px 18px 18px 5px;font-size:14.5px;font-weight:450;line-height:1.5;box-shadow:0 0 0 1px rgba(23,25,26,.04);max-width:84%}
.rr small{font-size:10.5px;color:var(--mut);padding:0 4px}.rr small b{color:var(--acc);font-weight:650}
.rr.me{align-items:flex-end}.rr.me .tx{background:var(--ink);color:#fff;border-radius:18px 18px 5px 18px;transform-origin:100% 100%}
.rr .typing{background:var(--sf)}
.sheet .bar{padding-bottom:var(--barpb,30px);transition:padding .2s}
.empty{padding:18px 24px;color:var(--mut);font-size:13px}
.sbpg{display:block;width:100%;min-height:2px;text-align:center;font-size:13px;color:var(--mut)}.sbpg:not(:empty){padding:14px 24px}
  .sbe{display:flex;flex-direction:column;align-items:center;text-align:center;max-width:460px;margin:0 auto;padding:36px 20px 24px}.desk .sbe{padding-top:13vh}.sbe .k{display:block;font-size:12px;letter-spacing:.04em;color:var(--mut);margin-bottom:10px}.sbe b{display:block;font-size:22px;line-height:1.25;font-weight:700;letter-spacing:-.01em;color:var(--ink)}.sbe p{margin:8px 0 22px;font-size:15px;line-height:1.5;color:var(--mut)}.sbe .sts{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-bottom:26px}.sbe .st{display:inline-block;width:auto;line-height:1.4;text-align:center;border:1px solid var(--hair);background:var(--sf);border-radius:999px;padding:8px 14px;font:inherit;font-size:13.5px;color:var(--ink2);transition:transform .25s var(--spring),border-color .2s}.sbe .st:last-child{border-bottom:1px solid var(--hair)}.sbe .st:hover{border-color:rgba(27,38,32,.25);color:var(--ink)}.sbe .st:active{transform:scale(.96)}.sbe .ebt{display:flex;gap:10px;justify-content:center}.sbe .ebt button{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 24px;border:1px solid var(--hair);background:var(--sf);border-radius:22px;font:inherit;font-size:15px;font-weight:600;color:var(--ink);transition:transform .25s var(--spring)}.sbe .ebt button:active{transform:scale(.96)}.sbe .ebt .go{background:var(--ink);color:#fff!important;border-color:var(--ink)}
.rail:empty{display:none}.desk.norail .home .scroll{padding-right:0}.desk.norail .home .hd,.desk.norail .home .bar{right:0}

/* 菜单 */
.acts{position:absolute;inset:0;z-index:80;display:flex;flex-direction:column;justify-content:flex-end;padding:0 10px 28px;background:rgba(14,15,15,.3);opacity:0;pointer-events:none;transition:opacity .3s}
.acts .g{background:var(--sf);border-radius:16px;overflow:hidden;transform:translateY(24px);transition:transform .4s var(--out)}
.acting .acts{opacity:1;pointer-events:auto}.acting .acts .g{transform:none}
.acts button{display:block;width:100%;height:54px;font-size:15.5px}.acts .g button+button{border-top:1px solid var(--hair)}
.acts .warn{color:#B4412F}.acts .g2{margin-top:8px}.acts .g2 button{font-weight:600}

/* 照片：全屏 */
.viewer{position:absolute;inset:0;background:#0F1011;z-index:70;display:flex;flex-direction:column;opacity:0;pointer-events:none;transition:opacity .35s}
.viewing .viewer{opacity:1;pointer-events:auto}
.viewing .sbar{color:#fff}
.viewer .x{position:absolute;top:calc(var(--st) + 8px);right:18px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center;z-index:2}
.viewer .img{flex:1;min-height:0;display:flex;align-items:stretch;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.viewer .img::-webkit-scrollbar{display:none}
.viewer .vd{position:static;transform:none;align-self:center;margin-top:8px}
.viewer .img>div{flex:none;width:calc(100% - 28px);margin:0 14px;scroll-snap-align:center;margin-top:calc(var(--st) + 8px);border-radius:4px;overflow:hidden;position:relative;transform:scale(.96);transition:transform .5s var(--out)}
.viewer .img svg{position:absolute;inset:0;width:100%;height:100%}
.viewer .img img{object-fit:contain!important}
.viewer .vn{display:none}
.desk .viewer .vn{display:grid;position:absolute;top:50%;width:40px;height:40px;margin-top:-20px;border-radius:50%;background:rgba(255,255,255,.12);color:#fff;place-items:center;z-index:2;transition:opacity .2s,background .2s}
.desk .viewer .vn:hover{background:rgba(255,255,255,.24)}
.desk .viewer .vn.l{left:16px}
.desk .viewer .vn.r{right:16px}
.desk .viewer .vn.r svg{transform:scaleX(-1)}
.desk .viewer .vn.off{opacity:.25;pointer-events:none}
.viewing .viewer .img>div{transform:none}
.viewer .cap{padding:16px 24px 44px;color:#fff}
.viewer .cap .tx{color:#fff}
.viewer .cap .m{color:rgba(255,255,255,.45)}.viewer .ball svg{color:rgba(255,255,255,.7)}

/* 球场页 */
.court{transform:translateX(100%);z-index:40}
.incourt .court{transform:none}
.cnav{padding:calc(var(--st) + 6px) 14px 0;display:flex;justify-content:space-between}
.ib{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--sf);box-shadow:0 0 0 1px rgba(0,0,0,.04)}
.ch{padding:14px 24px 0}
.ch .k{font-size:11px;letter-spacing:.14em;color:var(--mut);font-weight:600;text-transform:uppercase}
.ch h3{font-size:28px;font-weight:700;letter-spacing:-.035em;margin-top:6px}
.facts{display:grid;grid-template-columns:repeat(4,1fr);margin:18px 24px 0;border-top:1px solid var(--hair);border-bottom:1px solid var(--hair)}
.facts div{padding:12px 0;font-size:11px;color:var(--mut)}.facts div+div{padding-left:12px;border-left:1px solid var(--hair)}
.facts b{display:block;font-size:15px;color:var(--ink);font-weight:600;margin-top:1px}
.mod{margin:26px 0 0}
.mh{display:flex;align-items:center;gap:8px;padding:0 24px 4px}
.mh b{font-size:13px;font-weight:650}.mh small{margin-left:auto;font-size:11px;color:var(--mut)}
.games{display:flex;align-items:center;margin:20px 24px 0;padding:14px 16px;border-radius:14px;background:var(--sf);font-size:13.5px;box-shadow:0 0 0 1px rgba(0,0,0,.03)}
.games b{font-weight:600}.games small{margin-left:auto;color:var(--mut)}
.toast{position:absolute;left:50%;top:calc(var(--st) + 50px);transform:translate(-50%,-8px);background:var(--ink);color:#fff;font-size:12px;font-weight:600;padding:8px 14px;border-radius:999px;opacity:0;transition:all .3s;z-index:96;white-space:nowrap;pointer-events:none}
.toast.show{opacity:1;transform:translate(-50%,0)}

/* 电脑：左列表，右边球场页 / 详情 */
.web{margin-top:30px;border-radius:20px;overflow:hidden;background:var(--bg);box-shadow:0 46px 84px -38px rgba(23,25,26,.45),0 0 0 1px #D4D7D4}
.wtop{height:58px;display:flex;align-items:center;gap:28px;padding:0 28px;border-bottom:1px solid var(--hair);background:var(--sf)}
.logo{display:flex;align-items:center;gap:8px;font-weight:700;font-size:17px;color:var(--acc)}.logo svg{width:26px;height:26px}
.wnav{display:flex;gap:26px;height:100%}.wnav a{display:flex;align-items:center;font-weight:600;color:var(--ink2);position:relative;font-size:14px}
.wnav a.on{color:var(--ink)}.wnav a.on::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--ink)}
.wb{height:840px;position:relative;max-width:1240px;margin:0 auto}
.desk{position:absolute;inset:0;overflow:hidden}
.desk .home{right:420px}
.desk .hd{padding-top:28px}
.desk .court,.desk .sheet{left:auto;width:420px;border-left:1px solid var(--hair)}
.desk .court{transform:none}
.desk .sheet{top:0;border-radius:0;transform:translateX(102%);box-shadow:none;transition:transform .55s var(--out),box-shadow .55s}
.desk.sheeting .sheet{transform:none;box-shadow:-24px 0 40px -34px rgba(0,0,0,.4)}
.desk .home .box{max-width:740px;margin:0 auto}
.desk .scrim,.desk .cnav,.desk .grab{display:none}
.desk .ch{padding-top:30px}
.desk .shx{display:grid}.desk .sh-top{padding-top:20px}
.desk .bar{padding-bottom:20px}
.desk .ln.pc{min-height:156px}
.desk [data-s="home"],.desk .home .hd{width:100%;max-width:740px;margin:0 auto}.desk .home .hd{padding-left:24px;padding-right:24px}
.fr .ln::after{display:none}

.nots{display:flex;gap:28px;align-items:baseline;margin-top:18px;padding:16px 4px 0;font-size:12.5px;color:var(--ink2);flex-wrap:wrap}
.nots span{font-size:11px;font-weight:600;letter-spacing:.14em;color:var(--mut)}.nots b{color:var(--ink);font-weight:600}
/* 照片调色：只调光和色 */
.tn{position:absolute;inset:0}.tn svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.t-warm{filter:sepia(.22) saturate(1.15) brightness(1.03)}
.t-film{filter:contrast(.9) saturate(.76) sepia(.14) brightness(1.03)}
.t-dawn{filter:brightness(1.08) saturate(.82) hue-rotate(-8deg) contrast(.94)}
/* 竖图：4:5，不裁 */
.ln.pc.pt{aspect-ratio:4/5;min-height:0}
.pn{position:absolute;top:12px;right:12px;height:20px;padding:0 8px;border-radius:10px;font-size:10.5px;font-weight:600;line-height:20px;color:#fff;background:rgba(20,22,22,.32);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.sig{font-weight:500;letter-spacing:.01em}
.sig2{color:var(--ink2);font-weight:500}
.hero.pt{aspect-ratio:4/5}
.hs{position:absolute;inset:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.hs::-webkit-scrollbar{display:none}
.hp{flex:none;width:100%;height:100%;position:relative;scroll-snap-align:start}
.hd2{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);display:flex;gap:5px;padding:6px 8px;border-radius:9px;background:rgba(20,22,22,.3);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);pointer-events:none}
.hd2 i{width:5px;height:5px;border-radius:3px;background:rgba(255,255,255,.5);transition:all .35s var(--spring)}.hd2 i.on{background:#fff;width:15px}
.seen{display:flex;align-items:center;gap:6px;margin-top:12px;font-size:12.5px;color:var(--ink2)}.seen svg{width:15px;height:15px}
.seen b{font-weight:650;color:var(--ink);min-width:24px}.seen span{margin-left:4px;font-size:11px;color:var(--mut)}
/* 发图页 */
.compose{position:absolute;inset:0;z-index:66;background:var(--bg);transform:translateY(102%);transition:transform .3s cubic-bezier(.4,0,1,1);will-change:transform;display:flex;flex-direction:column}
.composing .compose{transform:none;transition-duration:.42s;transition-timing-function:cubic-bezier(.22,1,.36,1)}
.cmp-top{display:flex;align-items:center;justify-content:space-between;padding:calc(var(--st) + 4px) 16px 10px;font-size:14px;color:var(--ink2);flex:none}
.cmp-top b{font-size:15px;font-weight:650;color:var(--ink)}
.go{height:32px;padding:0 16px;border-radius:16px;background:var(--ink);color:#fff!important;font-weight:600;font-size:13px;transition:transform .25s var(--spring)}.go:active{transform:scale(.92)}
.cmp-sc{flex:1;overflow-y:auto;overscroll-behavior:none;scrollbar-width:none;padding:4px 16px 36px}.cmp-sc::-webkit-scrollbar{display:none}
.pv{position:relative;border-radius:18px;overflow:hidden;aspect-ratio:16/10;background:#2E3231;color:#fff;display:flex;align-items:flex-end;transition:aspect-ratio .4s}
.pv.pt{aspect-ratio:4/5}
.pv .tn{transition:filter .45s}
.pv::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,15,15,0) 45%,rgba(14,15,15,.58))}
.pv.np{background:var(--sf);color:var(--ink);aspect-ratio:auto;min-height:96px;box-shadow:0 0 0 1px rgba(0,0,0,.04)}.pv.np::after{display:none}
.pvt{position:relative;z-index:1;padding:16px 18px 14px;width:100%}
.pvt .tx{color:inherit;--a:1}.pvt .tx.ph0{opacity:.55}
.pv .m{color:rgba(255,255,255,.72)}.pv.np .m{color:var(--mut)}
.pvn{position:absolute;top:12px;left:12px;z-index:1;height:20px;line-height:20px;padding:0 8px;border-radius:10px;font-size:10.5px;font-weight:600;letter-spacing:.04em;color:#fff;background:rgba(20,22,22,.32);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}.pvn:empty{display:none}
.pk{display:flex;gap:8px;margin-top:12px}
.pkb{width:60px;height:60px;border-radius:12px;overflow:hidden;position:relative;opacity:1;transition:opacity .25s,box-shadow .25s,transform .3s var(--spring)}
.pkb.on{opacity:1;box-shadow:0 0 0 2px var(--bg),0 0 0 3.5px var(--ink)}.pkb:active{transform:scale(.92)}
.pkb i{position:absolute;top:4px;right:4px;width:18px;height:18px;border-radius:50%;background:var(--ink);color:#fff;font-size:10.5px;font-style:normal;font-weight:700;display:grid;place-items:center;z-index:1}
.pkb i:empty{background:rgba(255,255,255,.55);box-shadow:inset 0 0 0 1.5px #fff}
.tones{display:flex;gap:16px;margin-top:16px;padding-left:2px}
.tb{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:11px;color:var(--mut);transition:color .2s}
.tb span{width:50px;height:50px;border-radius:50%;overflow:hidden;position:relative;transition:box-shadow .25s,transform .35s var(--spring)}
.tb.on{color:var(--ink);font-weight:600}.tb.on span{box-shadow:0 0 0 2px var(--bg),0 0 0 3.5px var(--ink);transform:scale(1.04)}
.cin{margin-top:18px;display:flex;align-items:center;gap:8px;background:var(--sf);border-radius:14px;padding:0 14px;height:50px;box-shadow:0 0 0 1px rgba(0,0,0,.04)}
.cin input{flex:1;border:0;outline:0;background:none;font-size:16px;min-width:0}.cin small{color:var(--mut);font-size:11px}
.opts{margin-top:12px;background:var(--sf);border-radius:14px;box-shadow:0 0 0 1px rgba(0,0,0,.04)}
.op{display:flex;align-items:center;gap:12px;padding:13px 14px;font-size:14px;cursor:pointer}.op+.op{border-top:1px solid var(--hair)}
.op>div{flex:1}.op b{font-weight:550}.op p{font-size:11.5px;color:var(--mut);margin-top:2px;line-height:1.5}
.op .v{margin-left:auto;color:var(--ink2);font-size:13px}.op .v small{color:var(--mut);font-size:11px;margin-left:6px}.op>svg{width:15px;height:15px;color:var(--mut)}
.tg{flex:none;width:46px;height:28px;border-radius:14px;background:#DCD9D1;position:relative;transition:background .3s}
.tg::after{content:"";position:absolute;left:2px;top:2px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.18);transition:transform .4s var(--spring)}
.tg.on{background:var(--acc)}.tg.on::after{transform:translateX(18px)}
.seg2{display:flex;background:#ECE9E2;border-radius:9px;padding:2px}.seg2 button{height:26px;padding:0 10px;border-radius:7px;font-size:12px;font-weight:600;color:var(--ink2);transition:all .25s}.seg2 .on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.07)}
.note{font-size:11.5px;color:var(--mut);text-align:center;margin-top:16px}
/* 带走一张图 */
.share{position:absolute;inset:0;z-index:76;background:#121314;display:flex;flex-direction:column;align-items:center;opacity:0;pointer-events:none;transition:opacity .35s}
.sharing .share{opacity:1;pointer-events:auto}.sharing .sbar{color:#fff!important}
.sh2-top{width:100%;display:flex;align-items:center;justify-content:space-between;padding:calc(var(--st) + 4px) 16px 0;color:#fff;flex:none}.sh2-top b{font-size:14.5px;font-weight:600}
.ib3{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center}
.stage2{flex:1;display:flex;align-items:center;justify-content:center;width:100%}
.sc{width:232px;height:412px;border-radius:14px;overflow:hidden;position:relative;box-shadow:0 30px 60px -24px rgba(0,0,0,.75);transform:scale(.92) translateY(10px);opacity:0;transition:transform .55s var(--out),opacity .4s}
.sharing .sc{transform:none;opacity:1}
.sc .fill{position:absolute;inset:0}
.sc .scg{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,11,11,.18),rgba(10,11,11,0) 22%,rgba(10,11,11,0) 55%,rgba(10,11,11,.66))}
.mk{display:flex;align-items:center;gap:5px;font-size:10px;font-weight:700;letter-spacing:.14em}.mk svg{width:12px;height:12px}.mk span{margin-left:auto;opacity:.45;font-weight:600}
.t-photo .mk{position:absolute;top:14px;left:15px;right:15px;color:#fff}
.scb{position:absolute;left:16px;right:16px;bottom:16px;color:#fff}
.s1{font-size:15px;font-weight:550;line-height:1.45;letter-spacing:-.01em}
.s2{font-size:8.5px;letter-spacing:.14em;opacity:.62;margin-top:7px;font-weight:600;text-transform:uppercase}
.s3{font-size:9.5px;opacity:.7;margin-top:3px}
.t-paper,.t-night{padding:16px 16px 14px;display:flex;flex-direction:column}
.t-paper{background:#F3F1EC;color:#17191A}.t-night{background:#141617;color:#F1EFEA}
.t-paper .mk,.t-night .mk{margin-bottom:12px}
.ph2{position:relative;aspect-ratio:4/5;border-radius:3px;overflow:hidden;flex:none}
.t-paper .s1,.t-night .s1{margin-top:14px;font-size:14px}
.ft{margin-top:auto;display:flex;justify-content:space-between;font-size:8.5px;opacity:.5;letter-spacing:.06em}
.tpls{display:flex;gap:4px;background:rgba(255,255,255,.08);padding:3px;border-radius:12px;margin-top:4px}
.tpls button{height:30px;padding:0 16px;border-radius:9px;font-size:12.5px;color:rgba(255,255,255,.6);font-weight:600;transition:all .25s}.tpls .on{background:#fff;color:var(--ink)}
.outs{display:flex;gap:10px;margin-top:18px;width:100%;padding:0 16px}
.outs button{flex:1;display:flex;flex-direction:column;align-items:center;gap:7px;padding:13px 0;border-radius:14px;background:rgba(255,255,255,.07);color:#fff;font-size:11px;transition:background .2s,transform .25s var(--spring)}
.outs button:active{transform:scale(.95)}.outs button:hover{background:rgba(255,255,255,.12)}.outs svg{width:20px;height:20px}
.snote{font-size:10.5px;color:rgba(255,255,255,.36);margin:14px 0 30px}

/* ===== v10 ===== */
.h24{font-size:.34em;font-weight:650;letter-spacing:0;color:var(--acc);margin-left:.08em;position:relative;top:-1.05em;vertical-align:baseline;line-height:0;font-feature-settings:"tnum"}
.h24.sm{font-size:9.5px;top:-.9em;margin-left:2px}
.intro h1 .h24{font-size:.3em;top:-1.6em}
.pal{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}
.sw{width:150px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px rgba(20,21,22,.05)}
.sw i{display:block;height:60px}.sw div{padding:9px 12px;font-size:12px;color:var(--ink2)}.sw b{display:block;font-size:12.5px;color:var(--ink);font-weight:650}
.view,.sheet,.compose{background-image:var(--noise)}
/* 大标题：往下滑收成一行 */
.home .hd{position:absolute;top:0;left:0;right:0;z-index:12;padding:calc(var(--st) + 8px) 24px 12px;transition:background-color .35s,box-shadow .35s,padding .4s var(--out)}
.hd h3{font-size:27px;letter-spacing:-.035em;transform-origin:0 70%;transition:transform .45s var(--out)}
.hd h3 .h24{font-size:11.5px;top:-1.15em;margin-left:3px}
.hd .sub{font-size:12px;max-height:22px;overflow:hidden;transition:opacity .25s,max-height .4s var(--out),margin .4s var(--out)}
.sub .n{display:inline-block;height:16px;line-height:16px;overflow:hidden;vertical-align:-3px;color:var(--ink);font-weight:650}
.sub .n b,.sub .roll b{display:block;height:16px;font-weight:650}
.sub [data-left]{color:var(--ink2);font-weight:550}
.cond .home .hd{background:rgba(242,244,242,.72);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:0 .5px 0 rgba(20,21,22,.12);padding-top:var(--st);padding-bottom:8px}
.cond .hd h3{transform:scale(.68)}
.cond .hd .sub{opacity:0;max-height:0;margin-top:0}
.home>.scroll{padding-top:calc(var(--st) + 68px)}
/* 悬浮的磨砂玻璃 */
.bar{background:linear-gradient(rgba(242,244,242,0),var(--bg) 42%);padding:28px 12px 22px}
.embed .home .bar{padding-bottom:10px}
.box{background:var(--glass);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:var(--gs)}
.tabs{margin:10px 4px 0;height:58px;border-radius:29px;align-items:center;padding:0 6px;background:var(--glass);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:var(--gs);color:var(--mut)}
.tabs span{position:relative;z-index:0;width:64px}
.tabs .on::before{content:"";position:absolute;inset:-7px -4px;border-radius:21px;background:rgba(20,21,22,.06);z-index:-1}
.pl{font-size:10.5px;letter-spacing:.1em}
.ln .m{font-size:11px}
.where{background:rgba(20,21,22,.05)}
/* 电脑：右边是我的球场；没有就不显示 */
.desk .home{right:0;transition:right .55s var(--out)}
.desk.incourt .home,.desk.sheeting .home{right:420px}
.desk .court{transform:translateX(102%);transition:transform .55s var(--out)}
.desk.incourt .court{transform:none}
.desk .home .hd{padding-top:28px}.desk.cond .home .hd{padding-top:18px}
.desk .home>.scroll{padding-top:100px}
.dnav{padding:20px 18px 0;flex:none}
.backto{display:inline-flex;align-items:center;gap:3px;height:30px;padding:0 12px 0 7px;border-radius:15px;background:var(--sf);font-size:12.5px;font-weight:600;color:var(--ink2);box-shadow:0 0 0 1px var(--hair);transition:transform .25s var(--spring)}
.backto:active{transform:scale(.95)}.backto svg{width:15px;height:15px}
.dnav+.scroll .ch{padding-top:14px}
.desk .home .ln.pc.pt{aspect-ratio:auto;height:440px}
.mk .h24{font-size:7px;top:-.9em;color:inherit;opacity:.8}
.wtg{display:inline-flex;gap:3px;margin-top:16px;background:rgba(20,21,22,.06);padding:3px;border-radius:11px}
.wtg button{height:30px;padding:0 14px;border-radius:8px;font-size:12.5px;font-weight:600;color:var(--ink2);transition:all .25s}
.wtg .on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.07)}

/* ===== v11：话题、盖楼 ===== */
.week{display:grid;grid-template-columns:auto repeat(7,1fr);gap:8px;margin-top:18px;align-items:stretch}
.week .wk-l{font-size:11px;font-weight:600;letter-spacing:.14em;color:var(--mut);align-self:center;padding-right:8px}
.week div{background:rgba(255,255,255,.55);border-radius:12px;padding:10px 12px;font-size:12.5px;font-weight:600;line-height:1.4;box-shadow:0 0 0 1px var(--hair)}
.week small{display:block;font-size:10.5px;color:var(--mut);font-weight:600;margin-bottom:3px}
.week .on{background:var(--ink);color:#fff;box-shadow:none}.week .on small{color:var(--lime)}
@media(max-width:1100px){.week{grid-template-columns:repeat(4,1fr)}.week .wk-l{grid-column:1/-1}}
/* 列表里的话题卡 */
.tpc{margin:8px 14px;padding:16px 14px 16px 18px;border-radius:18px;background:var(--sf);box-shadow:0 0 0 1px var(--hair),0 12px 28px -20px rgba(20,21,22,.35);display:flex;align-items:center;gap:10px;cursor:pointer;flex:none;transition:transform .25s var(--spring)}
.tpc:active{transform:scale(.985)}
.ln:has(+.tpc)::after,.slot:has(+.tpc)>.ln::after{display:none}
.tpc .k{font-size:10.5px;font-weight:650;letter-spacing:.1em;color:var(--acc)}
.tpc .tt{display:block;font-size:17px;font-weight:700;letter-spacing:-.02em;margin-top:3px}
.tpc small{display:block;font-size:11.5px;color:var(--mut);margin-top:3px}
.tpc small .n{display:inline-block;height:16px;line-height:16px;overflow:hidden;vertical-align:-3px;color:var(--ink);font-weight:650}
.tpc small .n b,.tpc small .roll b{display:block;height:16px;font-weight:650}
.stk{position:relative;width:92px;height:66px;flex:none;margin-left:auto}
.stk i{position:absolute;top:3px;width:46px;height:58px;border-radius:8px;overflow:hidden;background:#2E3231;box-shadow:0 0 0 2px #fff,0 8px 16px -8px rgba(0,0,0,.45);transition:transform .55s var(--spring)}
.stk i:nth-child(1){left:2px;transform:rotate(-9deg)}.stk i:nth-child(2){left:23px;transform:rotate(-1deg) translateY(-2px)}.stk i:nth-child(3){left:44px;transform:rotate(8deg)}
.tpc:hover .stk i:nth-child(1){transform:rotate(-15deg) translateX(-6px)}.tpc:hover .stk i:nth-child(3){transform:rotate(14deg) translateX(6px)}
/* 照片左上角：#话题 · 楼 */
.flr{position:absolute;top:12px;left:12px;z-index:2;max-width:68%;height:22px;line-height:22px;padding:0 9px;border-radius:11px;font-size:11px;font-weight:600;color:#fff;background:rgba(20,22,22,.3);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.tpl{color:var(--acc);font-weight:600;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ln .m{min-width:0}
/* 话题墙 */
.wall{transform:translateX(100%);z-index:44}
.inwall .wall{transform:none}
.dev.sheeting.inwall .wall{transform:translateY(12px) scale(.93);border-radius:24px;filter:brightness(.8)}
.wh{padding:10px 24px 4px}
.wh .k{font-size:11px;letter-spacing:.12em;color:var(--acc);font-weight:650}
.wh h3{font-size:28px;font-weight:700;letter-spacing:-.035em;line-height:1.15;margin-top:6px}
.wh p{font-size:14px;color:var(--ink2);margin-top:6px}
.ws{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mut);margin-top:12px}.ws b{color:var(--ink);font-weight:650}
.wg{columns:2;column-gap:8px;padding:16px 14px 140px}
.wt{break-inside:avoid;margin-bottom:8px;position:relative;border-radius:14px;overflow:hidden;background:#2E3231;cursor:pointer;transition:transform .25s var(--spring)}
.wt:active{transform:scale(.97)}
.wt .fl{position:absolute;left:10px;bottom:8px;font-size:10.5px;font-weight:650;color:#fff;letter-spacing:.02em;text-shadow:0 1px 8px rgba(0,0,0,.45)}
.wt.tx2{background:var(--sf);box-shadow:inset 0 0 0 1px var(--hair)}.wt.tx2 p{padding:14px 14px 34px;font-size:14px;font-weight:500;line-height:1.5}.wt.tx2 .fl{color:var(--mut);text-shadow:none}
.wt.ed{background:var(--ink);cursor:default}.wt.ed p{color:#fff;font-weight:600;font-size:15px}.wt.ed .fl{color:var(--lime)}
.wt.nw{animation:nw .7s var(--spring)}@keyframes nw{from{transform:scale(.6);opacity:0}}
.wfab{position:absolute;left:16px;right:16px;bottom:28px;height:52px;border-radius:26px;background:var(--ink);color:#fff;font-weight:600;font-size:14.5px;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 18px 34px -14px rgba(0,0,0,.55);z-index:5;transition:transform .25s var(--spring)}
.wfab:active{transform:scale(.97)}.wfab svg{width:18px;height:18px}
.desk .wall{left:auto;width:420px;border-left:1px solid var(--hair)}
.desk.inwall .home{right:420px}
.desk .wall .cnav{display:flex;padding-top:18px}
/* 详情：第几楼 */
.floorbar{display:flex;gap:8px;margin-top:14px}
.fb1{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:10px 10px 10px 12px;border-radius:12px;background:var(--sf);box-shadow:0 0 0 1px var(--hair);text-align:left;font-size:13px}
.fb1 b{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.fb1 span{color:var(--mut);font-size:11.5px;margin-left:auto;white-space:nowrap}.fb1 svg{width:13px;height:13px;color:var(--mut);flex:none}
.fb2{flex:none;display:flex;align-items:center;gap:5px;padding:0 13px;border-radius:12px;background:var(--ink);color:#fff;font-size:12.5px;font-weight:600;transition:transform .25s var(--spring)}
.fb2:active{transform:scale(.95)}.fb2 svg{width:15px;height:15px}
/* 发图页：填空、话题 */
.lbl{display:flex;font-size:11.5px;color:var(--mut);margin:16px 2px 8px}.lbl span{margin-left:auto}
.fills{display:flex;gap:8px;overflow-x:auto;margin:0 -16px;padding:2px 16px;scrollbar-width:none}.fills::-webkit-scrollbar{display:none}
.fill2{flex:none;padding:10px 12px;border-radius:12px;background:var(--sf);box-shadow:0 0 0 1px var(--hair);font-size:13px;color:var(--ink2);white-space:nowrap;transition:transform .25s var(--spring)}
.fill2:active{transform:scale(.95)}
.fill2 u{display:inline-block;width:26px;border-bottom:1.5px solid #C9CBC6;margin-left:3px;text-decoration:none;vertical-align:-2px}
.tps{display:flex;gap:6px;flex-wrap:wrap}
.tp{height:32px;padding:0 12px;border-radius:16px;background:rgba(20,21,22,.05);font-size:12.5px;font-weight:550;color:var(--ink2);transition:all .25s}
.tp.on{background:var(--ink);color:#fff}.tp em{font-style:normal;font-size:10px;font-weight:700;margin-right:5px;color:var(--acc)}.tp.on em{color:var(--lime)}
/* 带走：楼 / 整栋楼 */
.t-floor,.t-wall{background:#F0F3F0;color:var(--ink);padding:15px 16px 13px;display:flex;flex-direction:column}
.flh{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin:12px 0 10px}
.flh b{font-size:14px;font-weight:700;letter-spacing:-.01em;line-height:1.3}
.flh span{font-size:8.5px;font-weight:650;letter-spacing:.12em;color:var(--ink2);white-space:nowrap}
.flh em{font-style:normal;font-size:32px;font-weight:300;letter-spacing:-.05em;color:var(--ink);margin-left:2px;line-height:.85}
.t-floor .ph2{aspect-ratio:1/1}
.t-floor .s1{font-size:13.5px;margin-top:10px}
.ft2{margin-top:auto;display:flex;justify-content:space-between;font-size:8px;font-weight:600;letter-spacing:.08em;color:var(--ink2)}
.wtt{margin:12px 0 10px}.wtt b{display:block;font-size:16px;font-weight:700;letter-spacing:-.015em}.wtt small{font-size:8.5px;letter-spacing:.12em;font-weight:650;color:var(--ink2)}
.wgr{display:grid;grid-template-columns:repeat(3,1fr);gap:3px}
.wgr i{position:relative;aspect-ratio:3/4;overflow:hidden;border-radius:2px;background:#2E3231}
.wgr em{position:absolute;left:4px;bottom:2px;font-size:7.5px;font-style:normal;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.5)}
.t-wall .ft{margin-top:auto}

/* ===== v12：留给自己 ===== */
.remind{position:absolute;left:12px;right:12px;top:calc(var(--st) + 62px);z-index:13;display:flex;gap:12px;align-items:flex-start;padding:12px;border-radius:18px;background:var(--glass);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:var(--gs);transform:translateY(-14px) scale(.97);opacity:0;pointer-events:none;transition:transform .55s var(--spring),opacity .35s}
.remind.show{transform:none;opacity:1;pointer-events:auto}
.remind .th{width:48px;height:60px;border-radius:10px;overflow:hidden;position:relative;flex:none}
.remind p{font-size:12.5px;line-height:1.5;color:var(--ink2)}.remind p b{color:var(--ink);font-weight:600}
.remind .bt{display:flex;gap:6px;margin-top:9px}
.remind .bt button{height:28px;padding:0 13px;border-radius:14px;font-size:12px;font-weight:600;background:rgba(20,21,22,.06);color:var(--ink2);transition:transform .25s var(--spring)}
.remind .bt button:active{transform:scale(.94)}.remind .bt .k1{background:var(--ink);color:#fff}
.keep{display:flex;align-items:center;gap:12px;margin-top:14px;padding:12px 14px;border-radius:14px;background:var(--sf);box-shadow:0 0 0 1px var(--hair);cursor:pointer}
.keep>div{flex:1}.keep b{font-size:13.5px;font-weight:600}.keep p{font-size:11.5px;color:var(--mut);margin-top:2px}
.undo{position:absolute;left:50%;bottom:158px;transform:translate(-50%,14px);opacity:0;z-index:25;display:flex;align-items:center;gap:12px;height:40px;padding:0 5px 0 16px;border-radius:20px;background:var(--ink);color:#fff;font-size:12.5px;font-weight:600;overflow:hidden;white-space:nowrap;pointer-events:none;transition:transform .5s var(--spring),opacity .3s;box-shadow:0 14px 30px -14px rgba(0,0,0,.5)}
.undo.solo{padding:0 16px}
.undo.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.undo button{height:30px;padding:0 13px;border-radius:15px;background:rgba(255,255,255,.14);color:#fff;font-weight:650}
.undo i{position:absolute;left:0;bottom:0;height:2px;width:100%;background:var(--lime);transform-origin:0 0}
.desk .undo{bottom:96px}
.album{transform:translateX(100%);z-index:46}
.inalbum .album{transform:none}
.ah{padding:10px 24px 2px}
.ah .k{display:flex;align-items:center;gap:5px;font-size:11px;letter-spacing:.1em;color:var(--acc);font-weight:650}.ah .k svg{width:12px;height:12px}
.ah h3{font-size:28px;font-weight:700;letter-spacing:-.035em;margin-top:6px}
.ah p{font-size:13.5px;color:var(--ink2);margin-top:6px;line-height:1.6}
.pend{margin:18px 14px 0;padding:10px 14px 10px 10px;border-radius:14px;background:var(--sf);box-shadow:0 0 0 1px var(--hair);display:flex;align-items:center;gap:12px;font-size:12.5px;color:var(--ink2);line-height:1.5}
.pend .th{width:40px;height:50px;border-radius:8px;overflow:hidden;position:relative;flex:none}.pend b{color:var(--ink);font-weight:600}
.mon{font-size:11.5px;font-weight:650;color:var(--mut);padding:22px 24px 8px;letter-spacing:.06em}
.ag{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;padding:0 14px}
.at{position:relative;aspect-ratio:4/5;overflow:hidden;border-radius:6px;background:#2E3231;cursor:zoom-in;transition:transform .25s var(--spring)}
.at:active{transform:scale(.96)}
.at em{position:absolute;left:7px;bottom:6px;font-style:normal;font-size:10px;font-weight:650;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.5)}
.at.tx3{background:var(--sf);box-shadow:inset 0 0 0 1px var(--hair);cursor:default}.at.tx3 p{padding:10px;font-size:12px;line-height:1.45;font-weight:500}.at.tx3 em{color:var(--mut);text-shadow:none}
.tabs [data-me]{cursor:pointer}

/* ===== v13：文案对照、时间圆圈 ===== */
.cpy{margin-top:40px;border-radius:18px;overflow:hidden;background:var(--hair);display:grid;gap:1px}
.cpy>div{display:grid;grid-template-columns:120px 1fr 1fr;gap:20px;background:var(--bg);padding:13px 22px;font-size:13.5px;align-items:baseline}
.cpy>div>span{font-size:11.5px;font-weight:600;color:var(--mut);letter-spacing:.04em}
.cpy s{color:var(--mut);text-decoration-color:rgba(20,21,22,.25)}
.cpy b{font-weight:600}
.cpy .ch2{background:rgba(255,255,255,.5);padding-top:10px;padding-bottom:10px}.cpy .ch2 span{font-size:11px;letter-spacing:.12em}
@media(max-width:860px){.cpy>div{grid-template-columns:1fr}}
.lr{position:relative;display:inline-flex;width:15px;height:15px;cursor:help}
.lr svg{width:15px;height:15px;transform:rotate(-90deg)}
.lr .r0{fill:none;stroke:rgba(20,21,22,.12);stroke-width:2.2}
.lr .r1{fill:none;stroke:var(--acc);stroke-width:2.2;stroke-linecap:round;stroke-dasharray:38.96 38.96;animation:rIn 1.1s var(--out) both .25s}
@keyframes rIn{from{stroke-dashoffset:38.96}}
.lr::after{content:attr(data-tip);position:absolute;left:50%;top:-30px;transform:translate(-50%,4px);white-space:nowrap;background:var(--ink);color:#fff;font-size:11px;font-weight:600;padding:4px 9px;border-radius:8px;opacity:0;pointer-events:none;transition:all .25s var(--spring);letter-spacing:0;text-transform:none}
.lr:hover::after,.lr:active::after,.lr.tip::after{opacity:1;transform:translate(-50%,0)}
.life .seen{margin-top:0;flex:1}.life>span:first-child{flex:1}

/* ===== v14 ===== */
.av{display:inline-grid;place-items:center;border-radius:50%;flex:none;color:#3A3F3C;font-weight:650;line-height:1;letter-spacing:0;text-transform:none;box-shadow:inset 0 0 0 1px rgba(20,21,22,.05)}
.av.an{background:#E1E4E1!important;color:#A3A6A1}.av.an::before{content:"";width:42%;height:42%;border-radius:50%;border:1.5px solid currentColor}
.av.of{background:var(--ink)!important}.av.of::before{content:"";width:40%;height:40%;border-radius:50%;background:var(--lime)}
.m .av{margin-right:0}
.un{font-weight:600;color:rgba(20,21,22,calc(var(--a,1)*.66));white-space:nowrap;cursor:pointer}
.pc .un{color:rgba(255,255,255,.92)}
.sh-top{gap:10px;padding-top:12px;padding-bottom:12px}
.who{display:flex;flex-direction:column;gap:2px;min-width:0}
.who b{font-size:14px;font-weight:650;color:var(--ink);cursor:pointer}
.who small{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--mut)}.who i{font-style:normal}
.who .lr,.who .lr svg{width:12px;height:12px}
.rs{gap:18px}
.rr{flex-direction:row;align-items:flex-start;gap:10px;cursor:pointer}
.rr.me{align-items:flex-start}
.rb{flex:1;min-width:0}
.rn{display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:3px}
.rn b{font-weight:650;cursor:pointer}
.rn em{font-style:normal;font-size:10px;font-weight:700;color:var(--acc);background:rgba(30,90,68,.09);padding:1px 6px;border-radius:5px}
.rn em.me{color:var(--ink2);background:rgba(20,21,22,.06)}
.rn small{color:var(--mut);font-size:11px}
.rr .tx,.rr.me .tx{background:none;color:var(--ink);padding:0;border-radius:0;box-shadow:none;max-width:none;font-size:14.5px;font-weight:450;transform-origin:0 50%}
.rt .to{color:var(--mut);font-size:13.5px}
.scr{margin:18px 0 0;padding:12px 12px 14px;border-radius:14px;background:var(--sf);box-shadow:0 0 0 1px var(--hair)}
.scr-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12.5px}.scr-h b{font-weight:650}
.scr-h svg{width:12px;height:12px;color:var(--acc)}.scr-h span{flex-basis:100%;font-size:11px;color:var(--mut)}
.scr-r{display:flex;align-items:center;gap:10px;margin-top:12px}.scr-r>div{flex:1;min-width:0}
.scr-r b{font-size:12px;font-weight:650}.scr-r p{font-size:13.5px}
.scr-r button{height:28px;padding:0 11px;border-radius:14px;font-size:12px;font-weight:600;background:rgba(20,21,22,.06);color:var(--ink2)}
.scr-r button[data-scok]{background:var(--ink);color:#fff}
/* 网球：抛球 */
.bsh{position:absolute;left:50%;bottom:-3px;width:12px;height:3px;margin-left:-6px;border-radius:50%;background:rgba(20,21,22,.4);opacity:0;pointer-events:none}
.ln,.hero{-webkit-user-select:none;user-select:none}
.bigb{position:absolute;left:50%;top:50%;width:66px;height:66px;z-index:6;pointer-events:none;filter:drop-shadow(0 10px 16px rgba(0,0,0,.32))}
.bigb svg{width:100%;height:100%;display:block}
/* 菜单与小名片 */
.acts .ah2{font-size:11.5px;color:var(--mut);text-align:center;padding:12px 16px 11px;border-bottom:1px solid var(--hair)}
.acts .g button{height:auto;min-height:54px;padding:9px 16px}
.acts .g button small{display:block;font-size:11px;color:var(--mut);font-weight:400;margin-top:1px}
.acts .g .ah2+button{border-top:0}
.uc{display:flex;flex-direction:column;align-items:center;gap:6px;padding:22px 20px 16px;border-bottom:1px solid var(--hair);text-align:center}
.uc b{font-size:17px;font-weight:700;margin-top:4px}.uc p{font-size:12.5px;color:var(--ink2)}.uc small{font-size:11px;color:var(--mut)}
/* 地点 */
.pick{position:absolute;inset:0;z-index:5;background:var(--bg);background-image:var(--noise);display:flex;flex-direction:column;transform:translateY(102%);transition:transform .5s var(--out)}
.pick.on{transform:none}
.pk-h{display:flex;align-items:center;justify-content:space-between;padding:calc(var(--st) + 4px) 16px 10px;font-size:14px}
.pk-h b{font-size:15px;font-weight:650}.pk-h button{color:var(--acc);font-weight:650}
.pk-s{display:flex;align-items:center;gap:8px;margin:4px 16px 0;height:40px;border-radius:12px;background:rgba(20,21,22,.05);padding:0 12px;color:var(--mut);font-size:14px}.pk-s svg{width:16px;height:16px}
.pk-s input{flex:1;min-width:0;border:0;background:none;outline:0;font:inherit;font-size:16px;color:var(--ink)}
.pk-b{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:0 16px 30px;scrollbar-width:none}
.pk-n{margin:14px 2px 0;padding:12px 14px;border-radius:12px;background:rgba(30,90,68,.07);color:var(--acc);font-size:12.5px;line-height:1.55}
.pk-l{font-size:11.5px;color:var(--mut);margin:18px 4px 8px;font-weight:600}
.pk-g{background:var(--sf);border-radius:14px;box-shadow:0 0 0 1px rgba(0,0,0,.04);overflow:hidden}
.pi{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;text-align:left}
.pi+.pi{border-top:1px solid var(--hair)}
.pi .pin2{width:32px;height:32px;border-radius:50%;background:rgba(20,21,22,.05);display:grid;place-items:center;color:var(--ink2);flex:none}.pi .pin2 svg{width:16px;height:16px}
.pi.here .pin2{background:var(--acc);color:#fff}
.pi>div{flex:1;min-width:0}.pi b{display:block;font-size:14px;font-weight:550}.pi small{font-size:11.5px;color:var(--mut)}
.pi>svg{width:18px;height:18px;color:var(--acc);opacity:0}.pi.on>svg{opacity:1}
.pk-f{font-size:11px;color:var(--mut);text-align:center;margin-top:18px;line-height:1.6}

/* ===== v15 ===== */
.it{position:relative;flex:none}
.it::after{content:"";position:absolute;left:24px;right:24px;bottom:0;height:1px;background:var(--hair)}
.it.itp,.it.itc{padding:12px 14px}
.ln::after{content:none!important}
.ln.pc{margin:0}
.tpc{margin:0}
.slot>.it:last-child::after{display:block}
.pl.ar{cursor:default}.pl.ar:hover{color:inherit}
.bigb{width:40px;height:40px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.28))}
.bgs{position:absolute;width:36px;height:9px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.5),rgba(0,0,0,0));pointer-events:none;z-index:5}
.rr{border-radius:12px;margin:-6px -8px;padding:6px 8px}
.rtc{display:inline-flex;align-items:center;gap:4px;margin:0 0 8px 4px;height:28px;padding:0 4px 0 12px;border-radius:14px;background:var(--glass);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:var(--gs);font-size:12px;color:var(--ink2)}
.rtc:empty{display:none}.rtc b{color:var(--ink);font-weight:600;margin-left:3px}
.rtc button{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;color:var(--mut)}.rtc svg{width:12px;height:12px}
.cinfo{display:inline-block;margin:10px 24px 0;font-size:12.5px;color:var(--acc);font-weight:600;cursor:pointer}
.hc{display:flex;gap:6px;padding:4px 24px 0;overflow-x:auto;scrollbar-width:none}
.hc button{flex:none;height:30px;padding:0 12px;border-radius:15px;font-size:12.5px;font-weight:600;color:var(--ink2);background:rgba(20,21,22,.05);white-space:nowrap;transition:all .25s}
.hc .on{background:var(--ink);color:#fff}
.mod{margin-top:22px}
.desk .hc{padding-top:24px}.desk .hc+.ch{padding-top:18px}
/* ===== v16 ===== */
/* 闪动：不再对整页做滤镜动画，只用遮罩变暗 */
.view{transition:transform .55s var(--out),border-radius .55s var(--out);will-change:transform}
.sheet{will-change:transform}
.dev.sheeting .home,.dev.sheeting.incourt .court,.dev.sheeting.inwall .wall{filter:none}
.scrim{background:rgba(14,15,15,.46)}
.ln:active{transform:none}
.ln:not(.pc):active{background:rgba(20,21,22,.025)}
/* 分隔：不用线，用留白 */
.it::after{display:none}
.it{padding:2px 0}
.it.itp,.it.itc{padding:9px 14px}
.ln{padding:15px 24px 16px}
.ln.pc{padding:0}
/* 叠放与散开：多图标记 */
.mst{position:absolute;top:11px;right:12px;width:50px;height:32px;z-index:2;pointer-events:none}
.mst i{position:absolute;top:1px;width:22px;height:29px;border-radius:5px;overflow:hidden;background:#2E3231;box-shadow:0 0 0 1.5px rgba(255,255,255,.92),0 5px 10px -4px rgba(0,0,0,.45);transition:transform .5s var(--spring)}
.mst i:nth-last-child(1){right:0;transform:rotate(7deg)}.mst i:nth-last-child(2){right:11px;transform:rotate(-1deg) translateY(-1px)}.mst i:nth-last-child(3){right:22px;transform:rotate(-9deg)}
.ln.pc:hover .mst i:nth-last-child(1){transform:rotate(13deg) translateX(4px)}.ln.pc:hover .mst i:nth-last-child(3){transform:rotate(-15deg) translateX(-5px)}
/* 双击：命中、迸开、飞回、+1 */
.fxw{position:absolute;width:70px;height:70px;border-radius:50%;border:2.5px solid #fff;z-index:88;pointer-events:none;box-shadow:0 0 14px rgba(255,255,255,.55)}
.fxw.l{border-color:var(--lime);border-width:2px;box-shadow:none}
.fxs{position:absolute;width:7px;height:7px;border-radius:50%;background:var(--lime);z-index:88;pointer-events:none;box-shadow:0 0 6px rgba(198,234,61,.7)}
.fxs.w{background:#fff;width:4px;height:4px;box-shadow:0 0 5px rgba(255,255,255,.8)}
.fxb{position:absolute;width:48px;height:48px;z-index:89;pointer-events:none;filter:drop-shadow(0 7px 12px rgba(0,0,0,.32))}
.fxb svg{width:100%;height:100%;display:block}
.fxw,.fxs,.fxb,.fxp{opacity:0}
.fxp{position:absolute;z-index:89;pointer-events:none;font-size:13px;font-weight:800;color:var(--acc);letter-spacing:-.02em;text-shadow:0 1px 0 #fff}
/* 发一条：先写字 */
.cmp-top{padding:calc(var(--st) + 2px) 14px 6px}
.cmp-sc{padding:4px 18px 40px}
.cmp-sc textarea{width:100%;border:0;outline:0;background:none;resize:none;font:inherit;font-size:20px;font-weight:500;line-height:1.45;letter-spacing:-.01em;color:var(--ink);padding:6px 2px 0;min-height:92px;display:block}
.cmp-sc textarea::placeholder{color:var(--mut);font-size:17px;font-weight:400}
.fills{margin:4px -18px 0;padding:2px 18px}
.fill2{padding:7px 11px;font-size:12.5px;border-radius:15px;background:rgba(20,21,22,.045);box-shadow:none;color:var(--ink2)}
.phs{display:flex;gap:8px;margin-top:18px;align-items:flex-end;flex-wrap:wrap}
.ph1{position:relative;width:100px;aspect-ratio:1/1;border-radius:12px;overflow:hidden;flex:none;background:rgba(20,21,22,.06);animation:phin .22s ease-out}
@keyframes phin{from{opacity:0}to{opacity:1}}
.ph1.pt{aspect-ratio:4/5}
.ph1 .tn{transition:filter .4s}
.phx{position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;background:rgba(20,22,22,.42);color:#fff;display:grid;place-items:center;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);z-index:2}
.phx svg{width:10px;height:10px}
.phadd{width:64px;height:64px;border-radius:12px;border:1.5px dashed rgba(20,21,22,.18);display:grid;place-items:center;color:var(--mut);transition:all .2s}
.phadd:hover{border-color:rgba(20,21,22,.35);color:var(--ink2)}.phadd svg{width:20px;height:20px}
.phadd.big{width:100%;height:96px;grid-auto-flow:row;align-content:center;gap:2px;border-color:rgba(23,107,77,.4);color:var(--acc);background:rgba(23,107,77,.05)}
.phadd.big svg{width:26px;height:26px;margin:0 auto}
.phadd.big b{font-size:15px;font-weight:600}
.phadd.big small{font-size:12px;color:var(--mut)}
.chip.pri{background:var(--ink);color:#fff}
.phs{margin:6px 0 10px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
.phs::-webkit-scrollbar{display:none}
.ph1.cov::before{content:'封面';position:absolute;left:6px;top:6px;z-index:1;padding:2px 7px;border-radius:12px;font-size:11px;color:#fff;background:rgba(20,22,22,.55)}
.ph1.drag{transform:scale(1.07);box-shadow:0 10px 24px -8px rgba(20,21,22,.5);z-index:3;transition:transform .15s}
.ph1[data-u]{-webkit-touch-callout:none;user-select:none}
.phs .ph1.pt{width:112px}
.phs{scroll-snap-type:x proximity;padding-right:24px;scroll-padding-left:0}
.phs .ph1.pt{width:148px;height:188px;aspect-ratio:auto;border-radius:16px;scroll-snap-align:start}
.phs .phx{top:8px;right:8px}
.phst.up{height:3px;padding:0;font-size:0;background:rgba(255,255,255,.3)}
.phst.up i{display:block;height:100%;background:#fff;transition:width .2s}
.chip.ico:has(span){width:auto;padding:0 12px;gap:6px}
/* 11-25 发布页工具条：药丸换成安静的图标（对标 Threads / iOS 原生）。没内容只显示图标，有内容才显示小字；照片用强调色，球场灰色；点按区 44pt；iOS 弹系统菜单时那块黑方框只剩图标大小（Issue 677） */
.compose .ctool{gap:0;margin-left:-10px}
.compose .ctool button.chip{height:44px;min-width:44px;padding:0 10px;gap:4px;justify-content:center;border-radius:22px;background:none;color:var(--mut);max-width:none;transition:background-color .12s,color .2s}
.compose .ctool button.chip svg{width:22px;height:22px}
.compose .ctool button.chip:active{background:rgba(20,21,22,.05)}
.compose .ctool button.chip.pri,.compose .ctool button.chip.set{color:var(--acc)}
.compose .ctool button.chip.pri span,.compose .ctool button.chip:not(.ico):not(.set) span{display:none}
.phst{position:absolute;left:0;right:0;bottom:0;padding:5px 0;text-align:center;font-size:12px;color:#fff;background:rgba(20,22,22,.5);z-index:1}
.phst button{color:#fff;text-decoration:underline}
.phst.bad{left:auto;right:auto;top:8px;bottom:auto;left:8px;width:10px;height:10px;padding:0;border-radius:50%;background:#E5484D;outline:2px solid #fff}
.phfw:empty{display:none}
.phfw button{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--ink2);padding:2px 0 8px;min-height:32px}
.phfw button:before{content:"";width:8px;height:8px;border-radius:50%;background:#E5484D}
.cmp-top .go.dis{opacity:.45}
.lib{display:flex;gap:6px;margin-top:10px}
.tones2{display:flex;gap:2px;margin-top:12px}
.tones2 button{height:28px;padding:0 11px;border-radius:14px;font-size:12px;font-weight:600;color:var(--mut);transition:all .25s}
.tones2 .on{background:var(--ink);color:#fff}

.ctool{display:flex;align-items:center;gap:8px;padding:10px 0 0}
.compose.cmp-ty .ctool{padding-top:8px}
.cqk{display:none;gap:8px;padding:8px 0 0;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.cqk.on{display:flex}
.cqk::-webkit-scrollbar{display:none}
.cq{flex:none;height:32px;padding:0 13px;border-radius:16px;background:rgba(20,21,22,.05);font-size:13px;font-weight:600;color:var(--ink2);white-space:nowrap}
.cq.on{background:rgba(30,90,68,.1);color:var(--acc)}
.cnote{margin:2px 2px 0;padding:0;font-size:13px;font-weight:400;color:var(--dim)}
.chip{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 13px;border-radius:17px;background:rgba(20,21,22,.05);font-size:13px;font-weight:600;color:var(--ink2);max-width:48%;transition:all .25s}
.chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chip svg{width:15px;height:15px;flex:none}
.chip.set{background:rgba(30,90,68,.1);color:var(--acc)}
.chip.ico{width:34px;padding:0;justify-content:center}
.csh{position:absolute;inset:0;z-index:6;pointer-events:none}
.csh-b{position:absolute;inset:0;background:rgba(14,15,15,.28);opacity:0;transition:opacity .3s}
.csh-p{position:absolute;left:8px;right:8px;bottom:8px;background:var(--sf);border-radius:22px;padding:4px 6px 10px;transform:translateY(calc(100% + 48px));transition:transform .45s var(--out);box-shadow:0 -10px 30px -16px rgba(0,0,0,.3)}
.csh.on{pointer-events:auto}.csh.on .csh-b{opacity:1}.csh.on .csh-p{transform:none}
.csh-t{font-size:12px;color:var(--mut);text-align:center;padding:12px 0 6px}
.csh-p .op{padding:13px 12px}.csh-p .op+.op{border-top:1px solid var(--hair)}
.csh-p .pin2{font-weight:700;font-size:15px}
/* 我的球场：融进信息流 */
.myc{display:flex;align-items:center;gap:6px;padding:2px 20px 12px;overflow-x:auto;scrollbar-width:none;flex:none}.myc::-webkit-scrollbar{display:none}
.myc .lb{font-size:11px;color:var(--mut);font-weight:600;white-space:nowrap;margin-right:2px}
.myc button{flex:none;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:16px;background:rgba(20,21,22,.05);font-size:12.5px;font-weight:600;color:var(--ink2);transition:all .25s}
.myc button b{font-weight:650;color:var(--acc)}
.myc .on{background:var(--ink);color:#fff}.myc .on b{color:var(--lime)}
.myc .dot{width:5px;height:5px}
.cfh{display:flex;align-items:center;gap:14px;padding:2px 24px 10px;font-size:12px;color:var(--mut);flex:none}
.cfh a{color:var(--acc);font-weight:600;cursor:pointer}
.pl.mc{color:var(--acc)}.pc .pl.mc{color:var(--lime)}
/* 电脑：一列 */
.desk .home{right:0!important}
.desk .court{display:none}
.desk [data-s="home"],.desk .home .hd,.desk .home .box{max-width:680px}
.desk .scrim{display:block;background:rgba(14,15,15,.14)}
.desk .home .ln.pc.pt{height:460px}
/* ===== v17 ===== */
.beat{position:relative;height:58px;margin:26px 8px 0;border-top:1.5px solid var(--hair)}
.beat div{position:absolute;top:10px;transform:translateX(-50%);font-size:12px;color:var(--ink2);white-space:nowrap;text-align:center}
.beat div:first-child{transform:none;text-align:left}.beat div:last-child{transform:translateX(-100%);text-align:right}
.beat div::before{content:"";position:absolute;top:-15px;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:var(--mut)}
.beat div:first-child::before{left:0;margin-left:0}.beat div:last-child::before{left:auto;right:0}
.beat b{display:block;font-size:11px;color:var(--mut);font-weight:650}
.beat .k{color:var(--acc);font-weight:650}.beat .k::before{background:var(--lime);box-shadow:0 0 0 3px rgba(198,234,61,.3)}
/* 纯文字：一张纸片 */
.it.itt,.it.itp,.it.itc{padding:5px 14px}
.itt .ln{background:var(--sf);border-radius:18px;padding:15px 18px 14px;box-shadow:0 0 0 1px rgba(20,21,22,.035),0 1px 3px rgba(20,21,22,.045)}
.itt .ln:active{background:#FBFBF9}
.itt .bd .t{padding-right:20px}
.itt .tx>.bb{background:#ECEFEC}
.cic{position:absolute;top:15px;right:15px;width:16px;height:16px;color:var(--dim);pointer-events:none}.cic svg{width:16px;height:16px;display:block}
/* 我的球场：墨绿的小圆点 */
.pl.mc::before{content:"";display:inline-block;width:5px;height:5px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:1px}
/* 双击：一次发球 */
.fxb{width:56px;height:56px}
.fxsh{position:absolute;width:54px;height:13px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.55),rgba(0,0,0,0));z-index:87;pointer-events:none;opacity:0}
.fxr{position:absolute;width:64px;height:22px;border-radius:50%;border:2px solid var(--lime);z-index:87;pointer-events:none;opacity:0;box-shadow:0 0 10px rgba(198,234,61,.45)}
.fxr.w{border-color:rgba(255,255,255,.85);border-width:1.5px;box-shadow:none}
.fxd{position:absolute;width:5px;height:5px;border-radius:50%;background:var(--lime);z-index:88;pointer-events:none;opacity:0}
.fxd.w{background:#fff;width:4px;height:4px}
/* 电脑：球场从右边滑出 */
.desk .court{display:flex;transform:translateX(102%);transition:transform .55s var(--out);box-shadow:-24px 0 40px -34px rgba(0,0,0,.4)}
.desk.incourt .court{transform:none}
/* ===== v19 ===== */
.desk .court{box-shadow:none;transition:transform .55s var(--out),box-shadow .55s}.desk.incourt .court{box-shadow:-24px 0 40px -34px rgba(0,0,0,.4)}
.slot>.it:last-child::after{display:none}
.cic{display:none}.itt .bd .t{padding-right:0}
.ln .m{white-space:nowrap}.ln .m>*{flex:none}.ln .m .tpl{flex:0 1 auto;min-width:0}
.m .pl{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.tpt{display:block;width:fit-content;max-width:calc(100% - 32px);margin-bottom:2px;font-size:11px;line-height:16px}
/* 纸片：一张几乎透明的薄纸 */
.it.itt,.it.itp{padding:4px 14px}
.itt .ln{background:rgba(255,255,255,.42);box-shadow:none;border-radius:14px;padding:15px 17px 13px}
.itt .ln:active{background:rgba(255,255,255,.62)}
.itt .tx{font-size:16px;font-weight:450;line-height:1.55}
.itt .tx>.bb{background:#fff}
/* 帖子字数放宽到 300（12-09）：换行照原样；长帖在列表 / 照片卡 / 看图 / 分享图里截行，详情页给全文 */
.ln .t .tx{white-space:pre-line}
.ln .t .tx.lg{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden}
.ln.pc .t .tx.lg{-webkit-line-clamp:3}
.viewer .cap .tx{white-space:pre-line;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}
.sh-t{white-space:pre-line;overflow-wrap:anywhere}.sh-t.lg{font-size:17px;line-height:1.55}
.s1{white-space:pre-line;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden}
.wt.tx2 p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden}
.cmp-sc textarea{max-height:min(46vh,340px)}
/* 网球：没有框，没有空位 */
.odo{min-width:0}.odo:empty{display:none}
.ball.big{height:auto;padding:4px 2px 4px 6px;background:none;box-shadow:none;border-radius:0;gap:7px;font-size:15px;font-weight:600;color:var(--ink)}
.ball.big svg{width:22px;height:22px}
.ball.big .odo{height:20px;line-height:20px}.ball.big .odo b,.ball.big .roll b{height:20px}
/* 抛球 */
.fxb{width:60px;height:60px;margin:-30px 0 0 -30px;opacity:1;filter:drop-shadow(0 8px 12px rgba(0,0,0,.28))}
.fxb svg{transform-origin:50% 50%}
/* 只看我的球场 */
.mine-t{flex:none;height:30px;padding:0 12px 0 10px;border-radius:15px;font-size:12px;font-weight:600;color:var(--ink2);background:rgba(20,21,22,.05);display:inline-flex;align-items:center;gap:7px;white-space:nowrap;transition:background .3s var(--out),color .3s;align-self:center;margin-bottom:2px}
.mine-t i{width:8px;height:8px;border-radius:50%;box-shadow:inset 0 0 0 1.5px currentColor;transition:all .35s var(--spring)}
.mine-t.on{background:var(--ink);color:#fff}.mine-t.on i{background:var(--lime);box-shadow:inset 0 0 0 0 var(--lime);transform:scale(1.15)}
.cond .mine-t{transform:scale(.92)}
/* 电脑：右边一列「此刻」 */
.rail{display:none}
.desk .rail{display:block;position:absolute;top:30px;right:36px;width:272px;bottom:16px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;z-index:12}
.desk .home .scroll{padding-right:330px}
.desk .home .hd{right:330px}
.desk .home .bar{right:330px}
.desk [data-s="home"],.desk .home .hd,.desk .home .box{max-width:640px}
.rs1 .tpc{margin:0}
.rh2{display:flex;align-items:baseline;justify-content:space-between;font-size:12.5px;font-weight:650;color:var(--ink);margin:28px 4px 8px}
.rh2 small{font-size:11px;color:var(--mut);font-weight:500}
.rc{display:grid;grid-template-columns:minmax(0,1fr) 64px 20px;align-items:center;gap:10px;width:100%;padding:8px 4px;text-align:left;font-size:13.5px;color:var(--ink);border-radius:8px;transition:background .2s}
.rc:hover,.rt2:hover{background:rgba(20,21,22,.04)}
.rn2{display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mdot{width:5px;height:5px;border-radius:50%;background:var(--acc);flex:none}
.rb2{height:3px;border-radius:2px;background:rgba(20,21,22,.06);overflow:hidden}.rb2 i{display:block;height:100%;background:var(--acc);opacity:.5;border-radius:2px;transition:width .6s var(--out)}
.rc b,.rt2 b{font-size:12px;color:var(--mut);font-weight:600;text-align:right;font-feature-settings:"tnum"}
.rt2{display:flex;justify-content:space-between;gap:10px;width:100%;padding:8px 4px;font-size:13.5px;color:var(--ink);border-radius:8px;text-align:left;transition:background .2s}
.rt2 span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rf{font-size:11px;color:var(--mut);margin:18px 4px 0;line-height:1.6}
/* ===== v20 ===== */
.tx.bub{padding:7px 13px 5px;margin:-7px -13px -5px}
.ln .m{overflow:visible}
.sh-sc{position:relative}
/* 筛选：信息流顶部的一个标签 */
.fbar{display:flex;align-items:center;gap:10px;padding:2px 18px 10px;font-size:12px;color:var(--mut);flex:none;animation:nw .45s var(--spring)}
.fchip{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 8px 0 12px;border-radius:15px;background:var(--ink);color:#fff;font-size:12.5px;font-weight:600;white-space:nowrap}
.fchip svg{width:11px;height:11px;opacity:.7}
.fbar a{margin-left:auto;color:var(--acc);font-weight:600;cursor:pointer;white-space:nowrap}
.rc.on,.rt2.on{background:rgba(20,21,22,.06)}
.rc.on .rn2,.rt2.on span{font-weight:650}
.rc.on .rb2 i{opacity:.9}
.rt2 small{font-size:11px;color:var(--mut);font-weight:500;margin-left:6px}
/* ===== v21 ===== */
.tx.bub{padding:7px 13px 3px;margin:-7px -13px -3px}
.ln .bd>.m{margin-top:8px}
.ln .m{height:18px;align-items:center}.ln .m .ball{height:18px;padding-top:0;padding-bottom:0}.ln .m .odo{height:16px}
.fq{font-size:12.5px;color:var(--ink2);padding:0 20px 10px;margin-top:-4px;flex:none}
/* Club Social Night 入口（0631 画，样子和发现页那张一样）：手机在地图那一行上面，电脑右栏最上面多列两三场 */
.csn-slot:empty{display:none}.csn-slot{margin:10px 20px 0}.rail .csn-slot{margin:0 0 12px}
.csn-entry{display:flex;align-items:center;gap:12px;width:100%;padding:12px;border-radius:12px;background:var(--sf);border:.5px solid var(--hair);text-align:left}
.csn-ic{flex:none;width:40px;height:40px;border-radius:12px;overflow:hidden;background:linear-gradient(160deg,rgba(255,255,255,.1),rgba(0,0,0,.3)),var(--acc)}
.csn-ic svg{display:block;width:40px;height:40px}.csn-ic .m{fill:#fff;opacity:.92}.csn-ic .st{fill:#fff;opacity:.6}.csn-ic .b{fill:var(--lime)}.csn-ic .sm{fill:none;stroke:var(--acc);stroke-width:1.4;stroke-linecap:round;opacity:.7}
.csn-et{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}.csn-et b{font-size:15px}.csn-et small{font-size:13px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.csn-ch{flex:none;width:18px;height:18px;fill:none;stroke:var(--mut);stroke-width:2;stroke-linecap:round}
.csn-rail{display:flex;flex-direction:column;padding:12px 6px 6px;border-radius:16px;background:var(--sf);border:.5px solid var(--hair)}
.csn-rh{display:flex;align-items:center;gap:12px;padding:0 10px 8px;text-align:left}
.csn-rr{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:10px;text-align:left;font-size:15px}.csn-rr:hover{background:var(--bg)}
.csn-rr b{flex:none;width:46px;font-variant-numeric:tabular-nums}.csn-rr span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.csn-rr small{flex:none;font-size:13px;color:var(--mut)}
.csn-rm{display:flex;justify-content:space-between;margin:4px 10px 4px;padding-top:8px;border-top:.5px solid var(--hair);font-size:13px;font-weight:600;color:var(--acc)}
.csn-entry:focus-visible,.csn-rr:focus-visible,.csn-rh:focus-visible,.csn-rm:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.fmap{display:flex;align-items:center;gap:10px;margin:0 20px 10px;padding:10px 12px;border-radius:12px;background:var(--sf);border:.5px solid var(--hair);text-align:left;flex:none}
.fmap .i{color:var(--acc)}.fmap span{flex:1;min-width:0;display:flex;flex-direction:column}.fmap b{font-size:13.5px}.fmap small{font-size:11.5px;color:var(--mut)}
.fmap0{width:calc(100% - 40px);margin-top:10px}.fmap svg.mpi{width:32px;height:32px;flex:none}.rail .fmap0{width:100%;margin:0 0 12px}
.fmap2{display:flex;gap:10px;margin:10px 20px 10px}.fmap2 .fmap0{flex:1;width:auto;min-width:0;margin:0;padding:10px;gap:8px}.fmap2 svg.mpi{width:28px;height:28px}.fmap2 b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}   /* 两格并排：390 宽手机上「墨尔本公共网球场」8 个字放得下（CI 截图里原尺寸会被截成省略号） */.rail .fmap2{flex-direction:column;gap:8px;margin:0 0 12px}.rail .fmap2 .fmap0{margin:0}
.vw{margin-left:auto;display:inline-flex;gap:2px;background:rgba(20,21,22,.05);border-radius:10px;padding:2px}
.vw button{width:30px;height:26px;border-radius:8px;display:grid;place-items:center;color:var(--mut);transition:all .25s}
.vw button svg{width:15px;height:15px}.vw .on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.07)}
.itg .wg{padding:2px 14px 20px}
/* 手机：信息流里的引导 */
.itm{padding:16px 0 10px}
.mh3{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;color:var(--ink2);padding:0 20px 10px}
.hs3{display:flex;gap:8px;overflow-x:auto;padding:0 14px 2px;scrollbar-width:none}.hs3::-webkit-scrollbar{display:none}
.hc2,.ht3{flex:none;display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:11px 14px 10px;border-radius:14px;background:rgba(255,255,255,.55);text-align:left;transition:transform .25s var(--spring),background .2s}
.hc2:active,.ht3:active{transform:scale(.96)}.hc2:hover,.ht3:hover{background:rgba(255,255,255,.85)}
.hc2 b,.ht3 b{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600;color:var(--ink);white-space:nowrap}
.hc2 small,.ht3 small{font-size:11px;color:var(--mut)}
/* ===== v22 ===== */
/* 1. 网球钉在原地：数字在左边 */
.ball,.cnt{flex-direction:row-reverse}
.ball{padding:2px 0 2px 4px}
.ln .m .cnt{margin-right:8px}
.ball.big{padding:4px 0 4px 6px}
/* 2. 纸片里的回复：一行旁注 */
.ln .rp{display:block;margin-top:8px;padding-left:10px;border-left:2px solid rgba(20,21,22,.09);white-space:nowrap;font-size:13px;line-height:1.5;color:rgba(23,24,26,calc(var(--a,1)*.5))}
.ln .rp .q{display:none}
.ln .rp b{font-weight:600;color:rgba(23,24,26,calc(var(--a,1)*.68));margin-right:6px}
.ln .rp em{font-style:normal;font-size:10px;font-weight:700;color:var(--acc);margin-right:6px}
.ln .rp .tx{display:inline-block;max-width:calc(100% - 5.5em);vertical-align:bottom;font-size:13px;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
.pc .rp{border-left-color:rgba(255,255,255,.35);color:rgba(255,255,255,.75)}.pc .rp b{color:rgba(255,255,255,.92)}.pc .rp em{color:var(--lime)}
/* 3. 筛选标签不自带动画 */
.fbar{animation:none}
/* 4. 颗粒纹理：一张共享的图片，代替每张照片实时计算 */
.tn .blh{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:3px 8px;border-radius:8px;background:rgba(27,38,32,.55);color:#fff;font-size:11px;line-height:1.3;white-space:nowrap;z-index:1}
.ln.pc .bg:has(.tn.am)::after{background:linear-gradient(180deg,rgba(14,15,15,0) 18%,rgba(14,15,15,.5) 60%,rgba(14,15,15,.72)),radial-gradient(120% 90% at 50% 40%,rgba(14,15,15,0) 58%,rgba(14,15,15,.26)),linear-gradient(90deg,rgba(14,15,15,.22),rgba(14,15,15,0) 70%)}
.ln.pc .tn.am .amb{position:absolute;inset:-12%;background-size:cover;background-position:center;filter:blur(24px) saturate(1.35) brightness(.92);z-index:0;pointer-events:none}
.ln.pc .tn.am .mi{position:relative;z-index:1;opacity:0;transform:scale(1.025);filter:blur(5px) contrast(1.05) saturate(.78) brightness(.97);transition:opacity calc(1.7s*var(--k)) var(--eo),filter calc(1.8s*var(--k)) var(--eo),transform calc(2.2s*var(--k)) var(--ease);animation:miShow 0s calc(6s*var(--k)) forwards}
.ln.pc .tn.am .mi.ld{opacity:1;transform:none;filter:contrast(1.05) saturate(1.08)}
@media (prefers-reduced-motion:reduce){.ln.pc .tn.am .mi{transition:none;transform:none;filter:contrast(1.05) saturate(1.08)}}
@keyframes miShow{to{opacity:1;transform:none;filter:contrast(1.05) saturate(1.08)}}
.ln.pc .tn.am::after{z-index:2;background-image:var(--noise),var(--noise),var(--noise);background-size:180px,127px,91px}
.ln.pc .tn.am.sm{display:flex;align-items:center;justify-content:center}
.ln.pc .tn.am.sm .mi{width:auto!important;height:auto!important;max-width:72%;max-height:66%;object-fit:contain!important;border-radius:12px;box-shadow:var(--gs);outline:1px solid rgba(255,255,255,.22);margin-top:-6%}
.tn::after{content:"";position:absolute;inset:0;background-image:var(--noise);background-size:180px;pointer-events:none}
/* ===== v23 ===== */
/* 网球与回复按钮：图标在前，数字在后，数字位固定三个字符宽 */
.ball,.cnt{flex-direction:row}
.ball{display:inline-flex;align-items:center;gap:4px;padding:2px 0 2px 4px}
.ball .odo,.cnt .n{display:inline-block!important;width:3.1ch;min-width:3.1ch;text-align:left;font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.ball .odo:empty{display:inline-block!important}
.cnt{display:inline-flex;align-items:center;gap:4px}
.ln .m .cnt{margin-right:2px}
.ball.big{gap:6px;padding:4px 0 4px 6px}
.ball.big .odo{width:3.1ch;min-width:3.1ch}
/* 交叉淡化 */
.xfade{position:absolute;left:0;right:0;pointer-events:none;z-index:6;overflow:hidden}
/* ===== v24 ===== */
/* 深色底上，悬停只提亮，不染深 */
.pc .ball:hover svg,.viewer .ball:hover svg{color:#fff}
/* 回复数按两位数留宽，网球紧跟 */
.cnt .n{width:auto!important;min-width:2ch!important}
.ln .m .cnt{margin-right:1px}
.ln .m .ball{padding-left:0}
.ball .odo{color:var(--mut);letter-spacing:.01em;transition:color .5s ease}
.ball.on .odo{color:var(--acc)}
.pc .ball .odo,.viewer .ball .odo{color:rgba(255,255,255,.88)}
.pc .ball.on .odo,.viewer .ball.on .odo{color:#fff}
.ball::after{content:"";position:absolute;inset:-10px -4px}
.xfade .fbar{visibility:hidden}
/* ===== v25 ===== */
/* 文档：引导一整套 */
.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:var(--hair);border-radius:18px;overflow:hidden;margin-top:24px}
.g3c{background:var(--bg);padding:22px 24px}.g3c i{font-style:normal;font-size:11px;font-weight:700;color:var(--acc);letter-spacing:.1em}
.g3c b{display:block;font-size:15px;font-weight:650;margin:6px 0}.g3c p{font-size:13px;color:var(--ink2);line-height:1.75}
.g3c em,.tcal em,.tev em{display:inline-block;margin-top:12px;font-style:normal;font-size:12.5px;color:var(--ink2);background:var(--sf);border-radius:14px;padding:6px 12px;box-shadow:0 0 0 1px var(--hair)}
.h3{font-size:15px;font-weight:650;margin:44px 0 0}
.ctab{margin-top:14px;border-radius:14px;overflow:hidden;box-shadow:0 0 0 1px var(--hair);background:var(--sf)}
.cr{display:grid;grid-template-columns:200px 1fr;gap:16px;padding:12px 18px;font-size:13px;line-height:1.7;color:var(--ink2)}
.cr+.cr{border-top:1px solid var(--hair)}.cr span:first-child{color:var(--ink);font-weight:550}.cr.hd{font-size:11px;letter-spacing:.1em;color:var(--mut);background:rgba(20,21,22,.025)}.cr.hd span{color:var(--mut)!important;font-weight:600}
.cr u{text-decoration:none;border-bottom:1px dashed #B9BBB6}
.tcal{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:16px}
.tcal>div,.tev>div{background:var(--sf);border-radius:14px;padding:14px 14px 16px;box-shadow:0 0 0 1px var(--hair)}
.tcal span,.tev span{font-size:10.5px;letter-spacing:.12em;color:var(--mut);font-weight:600}
.tcal b,.tev b{display:block;font-size:13.5px;font-weight:650;margin:6px 0 4px;line-height:1.4}
.tcal p,.tev p{font-size:12px;color:var(--ink2);line-height:1.6}
.tcal em,.tev em{font-size:11.5px;padding:4px 9px;margin-top:10px;background:var(--bg)}
.tcal small{display:block;margin-top:10px;font-size:11px;color:var(--mut);line-height:1.6}
.tcal .on{background:var(--ink);box-shadow:none}.tcal .on b,.tcal .on p{color:#fff}.tcal .on span,.tcal .on small{color:rgba(255,255,255,.55)}.tcal .on em{background:rgba(255,255,255,.12);color:#fff;box-shadow:none}
.tev{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-top:8px}
.tev .lim{background:none;box-shadow:inset 0 0 0 1px var(--hair)}
@media (max-width:1100px){.tcal{grid-template-columns:repeat(4,1fr)}.tev{grid-template-columns:repeat(3,1fr)}.g3{grid-template-columns:1fr}}
/* 底栏：球场在相机左边 */
.where{color:var(--mut);background:rgba(20,21,22,.05);max-width:132px}
.where span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.where.set{color:var(--acc);background:rgba(30,90,68,.09)}
.where.open{box-shadow:inset 0 0 0 1.5px rgba(30,90,68,.25)}
/* 球场小单子 */
.lp{position:absolute;right:44px;bottom:calc(100% + 10px);width:268px;max-height:470px;overflow:auto;scrollbar-width:none;padding:6px;border-radius:18px;background:var(--sf);box-shadow:0 0 0 1px rgba(0,0,0,.05),0 26px 50px -22px rgba(23,25,26,.42);transform-origin:80% 100%;opacity:0;transform:translateY(6px) scale(.97);pointer-events:none;transition:opacity .18s,transform .3s var(--out);z-index:30}
.lp.on{opacity:1;transform:none;pointer-events:auto}
.lp-h{font-size:13px;font-weight:650;color:var(--ink);padding:10px 10px 2px}
.lp-l{font-size:10.5px;letter-spacing:.1em;color:var(--mut);padding:10px 10px 3px;font-weight:600}
.lq{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:10px;text-align:left;font-size:13.5px;color:var(--ink)}
.lq:hover{background:rgba(20,21,22,.04)}
.lq .dt{width:6px;height:6px;border-radius:50%;background:#CFD1CC;flex:none}.lq.here .dt{background:var(--acc);box-shadow:0 0 0 3px rgba(30,90,68,.14)}.lq.no .dt{background:none;box-shadow:inset 0 0 0 1.2px #C2C4BF}
.lq b{font-weight:550;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lq small{font-size:11px;color:var(--mut);font-variant-numeric:tabular-nums}
.lq .ck{width:15px;height:15px;color:var(--acc);opacity:0;flex:none}.lq.on .ck{opacity:1}
.lq.on b{color:var(--acc)}
.lp-f{font-size:11px;color:var(--mut);line-height:1.6;padding:9px 10px 6px;border-top:1px solid var(--hair);margin-top:6px}
/* 回复某人：被回复的那条浮起一层淡绿 */
.rr{transition:background-color .3s}
.rr.tgt{background:rgba(198,234,61,.17)}
.sheet .box .hint{transition:opacity .2s}
.story{grid-template-columns:minmax(0,400px) minmax(0,1fr)}
@media (max-width:760px){.story{grid-template-columns:minmax(0,1fr)!important}.demo{max-width:100%}.frames{grid-template-columns:repeat(2,minmax(0,1fr))}.fr{min-width:0;overflow:hidden}}
.fsh{margin-left:auto;width:30px;height:30px;border-radius:15px;display:grid;place-items:center;color:var(--mut)}.fsh svg{width:16px;height:16px}.fsh+.vw{margin-left:6px}
.fxb.fxg{z-index:88}
/* 发布页：卡片式全屏 */
.dev .compose{top:calc(var(--st) - 4px);border-radius:16px 16px 0 0;overflow:hidden;box-shadow:0 -10px 40px -18px rgba(18,19,20,.38)}
.dev .compose::before{content:"";position:absolute;top:7px;left:50%;width:36px;height:4px;margin-left:-18px;border-radius:2px;background:rgba(20,21,22,.14);z-index:2}
.dev .cmp-top{padding-top:18px}
.cscrim{position:absolute;inset:0;z-index:65;background:rgba(18,19,20,.24);opacity:0;pointer-events:none;transition:opacity .3s ease}
.composing .cscrim{opacity:1;pointer-events:auto;transition-duration:.42s}
.desk .compose{left:50%;right:auto;width:600px;margin-left:-300px;top:36px;bottom:36px;border-radius:20px;overflow:hidden;box-shadow:0 30px 80px -30px rgba(18,19,20,.45);transform:translateY(calc(100% + 60px))}
.desk.composing .compose{transform:none}
.cmpclosing .compose{pointer-events:none}
.cmpclosing .compose [data-cx]{opacity:.45;transition:opacity .12s}
.desk .cmp-top{padding-top:18px}
.pkb{background:rgba(20,21,22,.06)}
/* ===== v26 ===== */
/* 球场按钮：文字交叉过渡，颜色渐变 */
.where{position:relative;transition:background-color .3s,color .3s}
.where .plv,.where .plv-out{display:inline-block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 发布页：话题在最上面，下面是问题和三个开头 */
.ctop{display:inline-flex;align-items:center;gap:4px;height:30px;margin:8px 0 2px;padding:0 4px 0 0;font-size:14px;color:var(--mut);transition:color .2s}
.ctop em{font-style:normal;font-weight:700;color:var(--mut)}.ctop b{font-weight:600}
.ctop .cv{width:14px;height:14px;transform:rotate(90deg);opacity:.55}
.ctop.on{color:var(--acc)}.ctop.on em{color:var(--acc)}
.cmp-sc textarea{min-height:64px}
.cmp-sc textarea{font-size:17px;font-weight:400;line-height:1.4;letter-spacing:0}
.cmp-top [data-cx]{min-height:44px;margin:-10px 0 -10px -8px;padding:0 8px;font-size:17px;color:var(--ink2);transition:opacity .12s}
.cmp-top .go{font-size:15px}
.cmp-top [data-cx]:active{opacity:.5}
.cmp-top .go:active{transform:scale(.96);transition:transform .12s}
/* 类名 cmp-ty 不用 typing：.typing 是聊天「正在输入」气泡（height:30px、absolute），重名会把整张发布页压成 30px。 打字时（输入框有焦点）：版面不动；键盘上方什么都不放；照片 / 球场 / 设置是正文下面的一行，跟内容一起滚，三者互不影响，「公开 24 小时」只在没写字时淡淡显示（11-20 所有者定，取代当天早些时候的固定工具条）。 */.cmp-sc textarea{min-height:120px}
.sts{margin-top:10px}
.stl{font-size:13.5px;color:var(--mut);margin:0 2px 4px;line-height:1.5}
.st{display:block;width:100%;text-align:left;padding:10px 2px;font-size:15px;color:var(--mut);line-height:1.45;border-bottom:1px solid var(--hair);transition:color .15s}
.st:last-child{border-bottom:0}.st i{font-style:normal;opacity:.6}
.st:hover,.st:active{color:var(--ink)}
.tsg{display:flex;flex-direction:column}
.tsg button{display:flex;align-items:baseline;gap:10px;width:100%;text-align:left;padding:10px 2px;border-bottom:1px solid var(--hair);font-size:14.5px}
.tsg button b{font-weight:600;color:var(--acc);white-space:nowrap}.tsg button span{color:var(--mut);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tsg .more{border-bottom:0;color:var(--mut);font-size:13px;align-items:center;gap:2px}.tsg .more .cv{width:13px;height:13px;opacity:.6}
/* 底栏：直接写，也可以展开 */
.qtp{display:flex;align-items:center;gap:8px;height:0;opacity:0;overflow:hidden;padding:0 4px;transform:translateY(6px);transition:height .26s var(--out),opacity .2s,transform .26s var(--out),margin .26s var(--out)}
.qing .qtp{height:30px;opacity:1;transform:none;margin-bottom:8px}
.qtp .sp{flex:1}
.qt,.qx{display:inline-flex;align-items:center;height:28px;border-radius:14px;background:var(--glass);-webkit-backdrop-filter:var(--gb);backdrop-filter:var(--gb);box-shadow:var(--gs);font-size:12.5px;white-space:nowrap}
.qt{gap:2px;padding:0 3px 0 11px;font-weight:600;color:var(--acc);max-width:70%;overflow:hidden}
.qt button{width:22px;height:22px;display:grid;place-items:center;color:var(--mut);flex:none}.qt svg{width:11px;height:11px}
.qx{gap:1px;padding:0 8px 0 12px;color:var(--ink2)}.qx .cv{width:13px;height:13px;opacity:.6}
/* 加个话题 */
.tq{display:flex;align-items:center;gap:6px;height:40px;border-radius:12px;background:rgba(20,21,22,.05);padding:0 12px;margin:2px 0 4px}
.tq span{color:var(--acc);font-weight:700}.tq input{flex:1;border:0;outline:0;background:none;font:inherit;font-size:16px;min-width:0}
.csh-p .tl{max-height:min(330px,calc(var(--vvh,100vh) - 230px));overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px}
.csh-p .tl .pk-l{margin:14px 4px 4px}
.tnew .pin2{background:var(--acc)!important;color:#fff!important}
.tnew.no{font-size:12.5px;color:var(--mut);padding:12px 4px;line-height:1.6}.tnew.no b{color:var(--ink)}
/* 文档 */
.tev8{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:16px}
.tev8>div{background:var(--sf);border-radius:14px;padding:14px 14px 16px;box-shadow:0 0 0 1px var(--hair)}
.tev8 b{display:block;font-size:13.5px;font-weight:650;line-height:1.4}.tev8 p{font-size:12px;color:var(--ink2);line-height:1.6;margin-top:4px}
.tev8 em{display:inline-block;margin-top:10px;font-style:normal;font-size:11.5px;color:var(--ink2);background:var(--bg);border-radius:14px;padding:4px 9px}
.tcal.r>div{padding:12px 12px 14px}
.tcal.r b{font-size:12.5px}
@media (max-width:1100px){.tev8{grid-template-columns:repeat(2,1fr)}}
/* ===== 嵌入正式 App（第八批）===== */
.dev.embed{--st:calc(var(--sb,0px) + var(--wx,0px) + 3px);width:100%;height:100%;border-radius:0;box-shadow:none}
.dev.embed .tabsp{height:calc(var(--tabh,58px) + var(--hb,0px));flex:none;transition:height .2s}
.dev.embed .hd{padding-right:54px}
/* 右上角消息：和 App 其他页同一个位置（离顶 状态栏 + 7px，离右 8px）、同样大小，红点同一套样式 */
.hd .bell{position:absolute;top:calc(var(--st) + 4px);right:8px;width:38px;height:38px;display:grid;place-items:center;color:var(--nbq-ink,var(--ink));z-index:2}
.hd .bell svg{width:23px;height:23px}
.hd .bell b{position:absolute;top:3px;right:1px;box-sizing:border-box;min-width:16px;height:16px;padding:0 3px;border-radius:9px;border:1.5px solid #fff;background:#E5484D;color:#fff;font:700 10px/13px -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Arial,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.2px;text-align:center}
.hd .bell b[hidden]{display:none}

.hd h3[data-gohome]{cursor:pointer;outline:none}
.hd h3[data-gohome]:focus-visible,.bkh:focus-visible{outline:2px solid var(--acc);outline-offset:3px;border-radius:6px}
.bkh{font-size:13px;font-weight:700;letter-spacing:-.02em;color:var(--ink2);padding:6px 10px;border-radius:14px;cursor:pointer;outline:none}
.cnav .bkh{margin:0 auto 0 4px;align-self:center}
.cmp-top .bkh{flex:none}
.sheet>.bkh{position:absolute;top:6px;left:10px;z-index:3;font-size:11px;line-height:14px;padding:6px 8px}
.desk .cnav .bkh,.desk .sheet>.bkh{display:none}
.real [data-cam]{display:none}
:host{--k:1;--dur:1.5s;--ease:cubic-bezier(.19,1,.22,1);--eo:cubic-bezier(.33,0,.2,1)}
/* 列表入场编排（静光，参数见 docs/design/列表入场编排.md §四）：卡片 pre → go，--d 由 JS 一次写好，时间交给 transition */
.it::before{content:'';position:absolute;inset:2px 0;border-radius:14px;background:var(--bg);opacity:0;pointer-events:none;z-index:3}
.it.pre{opacity:0;transform:translateY(6px) scale(.994);transform-origin:50% 0;will-change:opacity,transform}
.it.pre::before{opacity:.16}
.it.pre .ln>*{opacity:0}
.it.ent-go{opacity:1;transform:none;transition:opacity calc(var(--dur)*var(--k)) var(--eo) calc(var(--d,0ms)*var(--k)),transform calc(var(--dur)*1.3*var(--k)) var(--ease) calc(var(--d,0ms)*var(--k))}
.it.ent-go::before{opacity:0;transition:opacity calc(var(--dur)*1.8*var(--k)) var(--eo) calc(var(--d,0ms)*var(--k))}
.it.ent-go .ln>*{opacity:1;transition:opacity calc(var(--dur)*.8*var(--k)) var(--eo) calc(var(--d,0ms)*var(--k))}
.it.ent-go .ln>:nth-child(2){transition-delay:calc((var(--d,0ms) + 120ms)*var(--k))}
.it.ent-go .ln>:nth-child(3){transition-delay:calc((var(--d,0ms) + 240ms)*var(--k))}
.it.ent-go .ln>:nth-child(n+4){transition-delay:calc((var(--d,0ms) + 360ms)*var(--k))}
.it.lit::after{content:'';display:block;position:absolute;inset:2px 0;height:auto;border-radius:14px;pointer-events:none;z-index:3;opacity:0;background:linear-gradient(104deg,transparent 18%,color-mix(in srgb,var(--acc) 2.2%,transparent) 50%,transparent 82%) 130% 0/300% 100%;animation:sbSheen calc(var(--dur)*3.6*var(--k)) cubic-bezier(.4,0,.2,1) calc(var(--d,0ms)*var(--k)) both}
@keyframes sbSheen{0%{opacity:0;background-position:130% 0}20%{opacity:1}75%{opacity:1}100%{opacity:0;background-position:-30% 0}}
@media (prefers-reduced-motion:reduce){.it.pre{opacity:1;transform:none}.it.pre::before{opacity:0}.it.pre .ln>*{opacity:1}}
.it.fresh>.ln::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;background:linear-gradient(color-mix(in srgb,var(--lime) 70%,transparent),color-mix(in srgb,var(--lime) 70%,transparent)) left/1.5px 100% no-repeat,color-mix(in srgb,var(--new) 11%,transparent)}
.it.fresh.settle>.ln::before{opacity:0;transition:opacity calc(3.2s*var(--k)) var(--eo)}
.nwdiv{flex:none;display:flex;align-items:center;gap:10px;padding:2px 20px;font-size:11px;letter-spacing:.16em;color:var(--mut);opacity:0;transition:opacity calc(1s*var(--k)) var(--eo)}
.nwdiv::before,.nwdiv::after{content:'';flex:1;height:1px;background:var(--hair)}
.nwdiv.on{opacity:1}
/* 空状态（11-24）：一条都没有时只留一张邀请，垂直居中在标题与输入栏之间；字号 / 颜色层级：小标题强调色、话题名大而重、提问用次要墨色（对比度够）、芯片轻阴影、主次按钮同高。电脑端保持原样 */
.dev:not(.desk) [data-s=home].emp{display:flex;flex-direction:column;min-height:100%}
.dev:not(.desk) [data-s=home].emp>.sbe{margin:auto;padding:0 20px 5vh}
.sbe .k{font-size:11.5px;font-weight:650;letter-spacing:.1em;color:var(--acc);margin-bottom:10px}
.sbe b{font-size:27px;line-height:1.2;font-weight:700;letter-spacing:-.025em}
.sbe p{margin:10px 0 24px;font-size:15px;line-height:1.55;color:var(--ink2)}
.sbe .sts{gap:10px;margin-bottom:28px}
.sbe .st{font-size:14px;padding:9px 16px;color:var(--ink2)}
.sbe .ebt{gap:12px}
.sbe .ebt button{padding:0 28px}
.hd .sub.quiet .dot{background:var(--dim)}.hd .sub.quiet .dot::after{display:none}`;
const SB_SVG="<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\">\n  <defs>\n    <linearGradient id=\"gSky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#5D6584\"/><stop offset=\".36\" stop-color=\"#A58A9A\"/><stop offset=\".56\" stop-color=\"#DDA287\"/><stop offset=\".64\" stop-color=\"#F1C495\"/></linearGradient>\n    <radialGradient id=\"gSun\"><stop offset=\"0\" stop-color=\"#FFE9BE\" stop-opacity=\".95\"/><stop offset=\".3\" stop-color=\"#F7C891\" stop-opacity=\".5\"/><stop offset=\"1\" stop-color=\"#F2B58A\" stop-opacity=\"0\"/></radialGradient>\n    <linearGradient id=\"gCourtS\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#5B5E5D\"/><stop offset=\"1\" stop-color=\"#2C3332\"/></linearGradient>\n    <linearGradient id=\"gNight\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#0D1118\"/><stop offset=\"1\" stop-color=\"#1D2532\"/></linearGradient>\n    <radialGradient id=\"gFlood\"><stop offset=\"0\" stop-color=\"#FFF6DA\" stop-opacity=\".95\"/><stop offset=\".22\" stop-color=\"#F3E7C0\" stop-opacity=\".38\"/><stop offset=\"1\" stop-color=\"#F3E7C0\" stop-opacity=\"0\"/></radialGradient>\n    <linearGradient id=\"gLit\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4F7F67\"/><stop offset=\"1\" stop-color=\"#26443A\"/></linearGradient>\n    <linearGradient id=\"gRain\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#55615F\"/><stop offset=\"1\" stop-color=\"#2A3534\"/></linearGradient>\n    <radialGradient id=\"gWarm\"><stop offset=\"0\" stop-color=\"#FFE3B8\" stop-opacity=\".42\"/><stop offset=\"1\" stop-color=\"#FFE3B8\" stop-opacity=\"0\"/></radialGradient>\n    <filter id=\"grain\" x=\"0\" y=\"0\" width=\"100%\" height=\"100%\"><feTurbulence type=\"fractalNoise\" baseFrequency=\".85\" numOctaves=\"2\" seed=\"4\" stitchTiles=\"stitch\"/><feColorMatrix values=\"0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .1 0\"/></filter>\n    <clipPath id=\"rk2\"><ellipse cx=\"0\" cy=\"0\" rx=\"50\" ry=\"68\"/></clipPath><clipPath id=\"rk\"><ellipse cx=\"160\" cy=\"350\" rx=\"61\" ry=\"81\"/></clipPath>\n    <filter id=\"soft\"><feGaussianBlur stdDeviation=\"5\"/></filter>\n  </defs>\n    <symbol id=\"ballR\" viewBox=\"0 0 100 100\"><defs><radialGradient id=\"bgRG\" cx=\"36%\" cy=\"30%\" r=\"75%\"><stop offset=\"0\" stop-color=\"#EEFB9A\"/><stop offset=\".45\" stop-color=\"#D3EE4C\"/><stop offset=\".85\" stop-color=\"#B9DA30\"/><stop offset=\"1\" stop-color=\"#9EC021\"/></radialGradient><radialGradient id=\"bgRH\"><stop offset=\"0\" stop-color=\"#fff\" stop-opacity=\".55\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></radialGradient><clipPath id=\"bgRC\"><circle cx=\"50\" cy=\"50\" r=\"40\"/></clipPath></defs><circle cx=\"50\" cy=\"50\" r=\"40\" fill=\"url(#bgRG)\"/><g clip-path=\"url(#bgRC)\"><g transform=\"translate(50 50) rotate(28)\"><g transform=\"translate(0 1.2)\" stroke=\"rgba(70,100,0,.32)\" stroke-width=\"7.6\" fill=\"none\" stroke-linecap=\"round\"><path d=\"M-26.8 -29.7C-12 -13.6 -12 13.6 -26.8 29.7\"/><path d=\"M26.8 -29.7C12 -13.6 12 13.6 26.8 29.7\"/></g><g stroke=\"#FBFDF3\" stroke-width=\"4.6\" fill=\"none\" stroke-linecap=\"round\"><path d=\"M-26.8 -29.7C-12 -13.6 -12 13.6 -26.8 29.7\"/><path d=\"M26.8 -29.7C12 -13.6 12 13.6 26.8 29.7\"/></g></g><ellipse cx=\"37\" cy=\"34\" rx=\"17\" ry=\"10.5\" fill=\"url(#bgRH)\" transform=\"rotate(-28 37 34)\"/></g><circle cx=\"50\" cy=\"50\" r=\"39.4\" fill=\"none\" stroke=\"#000\" stroke-opacity=\".09\" stroke-width=\"1.4\"/></symbol>\n  <symbol id=\"ball\" viewBox=\"0 0 100 100\"><defs><clipPath id=\"bkC\"><circle cx=\"50\" cy=\"50\" r=\"40\"/></clipPath><radialGradient id=\"bkG\" cx=\"38%\" cy=\"34%\" r=\"70%\"><stop offset=\"0\" stop-color=\"#D6F052\"/><stop offset=\".7\" stop-color=\"#C6E63A\"/><stop offset=\"1\" stop-color=\"#B5D82E\"/></radialGradient></defs><circle cx=\"50\" cy=\"50\" r=\"40\" fill=\"url(#bkG)\"/><g clip-path=\"url(#bkC)\"><g transform=\"translate(50 50) rotate(28)\" stroke=\"#FBFDF2\" stroke-width=\"6\" fill=\"none\"><path d=\"M-34 -40C-12 -13.6 -12 13.6 -34 40\"/><path d=\"M34 -40C12 -13.6 12 13.6 34 40\"/></g></g></symbol>\n  <symbol id=\"ball0\" viewBox=\"0 0 100 100\"><defs><clipPath id=\"bk0C\"><circle cx=\"50\" cy=\"50\" r=\"38\"/></clipPath></defs><g fill=\"none\" stroke=\"currentColor\"><circle cx=\"50\" cy=\"50\" r=\"38\" stroke-width=\"7\"/><g clip-path=\"url(#bk0C)\"><g transform=\"translate(50 50) rotate(28)\" stroke-width=\"6\"><path d=\"M-34 -40C-12 -13.6 -12 13.6 -34 40\"/><path d=\"M34 -40C12 -13.6 12 13.6 34 40\"/></g></g></g></symbol>\n  <symbol id=\"up\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 19V5M6.5 10.5 12 5l5.5 5.5\"/></symbol>\n  <symbol id=\"pin\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z\"/><circle cx=\"12\" cy=\"9.5\" r=\"2.4\"/></symbol>\n  <symbol id=\"cam\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 8.5A2 2 0 0 1 6 6.5h2l1.4-2h5.2L16 6.5h2a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z\"/><circle cx=\"12\" cy=\"12.5\" r=\"3.4\"/></symbol>\n  <symbol id=\"bub\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"><path d=\"M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z\"/></symbol>\n  <symbol id=\"x\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6 6 18\"/></symbol>\n  <symbol id=\"dots\" viewBox=\"0 0 24 24\" fill=\"currentColor\"><circle cx=\"5.5\" cy=\"12\" r=\"1.7\"/><circle cx=\"12\" cy=\"12\" r=\"1.7\"/><circle cx=\"18.5\" cy=\"12\" r=\"1.7\"/></symbol>\n  <symbol id=\"share\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 15V3.5M7.5 8 12 3.5 16.5 8\"/><path d=\"M8 11H6.5A2.5 2.5 0 0 0 4 13.5v5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-5a2.5 2.5 0 0 0-2.5-2.5H16\"/></symbol>\n  <symbol id=\"eye\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></symbol>\n  <symbol id=\"down\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14\"/></symbol>\n  <symbol id=\"story\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\"><rect x=\"4\" y=\"3.5\" width=\"16\" height=\"17\" rx=\"4.5\"/><circle cx=\"12\" cy=\"12\" r=\"3.6\"/><circle cx=\"16.6\" cy=\"7.3\" r=\".6\" fill=\"currentColor\"/></symbol>\n  <symbol id=\"book\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z\"/><path d=\"M12 6v13\"/></symbol>\n  <symbol id=\"chev\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m9 6 6 6-6 6\"/></symbol>\n  <symbol id=\"lock\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><rect x=\"5\" y=\"10.5\" width=\"14\" height=\"10\" rx=\"2.5\"/><path d=\"M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5\"/></symbol>\n  <symbol id=\"search\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"m16 16 4 4\"/></symbol>\n  <symbol id=\"check\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m5 12.5 4.5 4.5L19 7.5\"/></symbol>\n  <symbol id=\"nopin\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z\"/><path d=\"M4 4l16 16\"/></symbol>\n  <symbol id=\"plus\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M12 5v14M5 12h14\"/></symbol>\n  <symbol id=\"sliders\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M4 7h10M18 7h2M4 17h4M12 17h8\"/><circle cx=\"16\" cy=\"7\" r=\"2.2\"/><circle cx=\"10\" cy=\"17\" r=\"2.2\"/></symbol>\n  <symbol id=\"i-weather\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 3.5V5M3.5 8.5H5M4.8 4.8l1 1M11.2 4.8l-1 1\"/><path d=\"M10.8 9.6A3.4 3.4 0 0 0 4.7 9.8\"/><path d=\"M7.5 19.5h9.5a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.7 1.2A3.1 3.1 0 0 0 7.5 19.5z\"/></symbol>\n  <symbol id=\"i-court\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"4.5\" y=\"3.5\" width=\"15\" height=\"17\" rx=\"1.5\"/><path d=\"M4.5 12h15M8 3.5v17M16 3.5v17M8 8h8M8 16h8\"/></symbol>\n  <symbol id=\"i-tag\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3.5 12.2V5A1.5 1.5 0 0 1 5 3.5h7.2l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-7.1 7.1a1.5 1.5 0 0 1-2.1 0z\"/><circle cx=\"8\" cy=\"8\" r=\"1.4\"/></symbol>\n  <symbol id=\"i-found\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z\"/><path d=\"m4 8.5 8 4.5 8-4.5M12 13v7\"/></symbol>\n  <symbol id=\"i-grid\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linejoin=\"round\"><rect x=\"4\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"4\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"4\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13\" y=\"13\" width=\"7\" height=\"7\" rx=\"1.5\"/></symbol>\n  <symbol id=\"i-list\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\"><path d=\"M5 7h14M5 12h14M5 17h14\"/></symbol>\n  <symbol id=\"back\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m15 5-7 7 7 7\"/></symbol>\n  <symbol id=\"i-compass\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9.5\"/><path d=\"m15.5 8.5-2 5-5 2 2-5z\"/></symbol>\n  <symbol id=\"i-cal\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"3\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/></symbol>\n  <symbol id=\"i-side\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\"><path d=\"M4 7h16M4 12h11M4 17h7\"/></symbol>\n  <symbol id=\"i-user\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4.5 20.5c1.4-3.8 4.2-5.5 7.5-5.5s6.1 1.7 7.5 5.5\"/></symbol>\n  <symbol id=\"i-bell\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z\"/><path d=\"M10 20.5a2.2 2.2 0 0 0 4 0\"/></symbol>\n</svg>";

