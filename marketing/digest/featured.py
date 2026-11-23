"""明日精选（明天只有 1–3 局时）：一局一张大卡，信息比时刻表大一号，不显得冷清。数据同 timetable（DIGEST_SNAPSHOT 或示意数据）。"""
from common import *
from timetable import GAMES as ALL, THEMES
GAMES = ALL[:3]
spots = lambda: sum(CAP[g[4]] - g[7] for g in GAMES)
EXPECT = lambda: [f'{spots()}个空位', GAMES[0][9]]
HEADLINE = lambda: (str(spots()), 'h1 .num')

def html(theme='dark'):
    T = THEMES[theme]; on = '#C6EA3D' if theme == 'dark' else '#176B4D'; n = len(GAMES); card_h = {1: 520, 2: 400, 3: 250}[n]
    cards = ''
    for t0, t1, v, sb, ty, lo, hi, have, tg, code in GAMES:
        cap = CAP[ty]; need = cap - have
        dots = ''.join(f'<em class="{"on" if k >= have else ""}"></em>' for k in range(cap))
        cards += f'''<div class="card"><div class="t"><b>{t0}</b><s>至 {t1}</s></div>
<div class="v"><b>{esc(short(v, 44, 420))}</b><s>{esc(" · ".join(x for x in (sb, TYPE[ty], tg) if x))}</s>
<div class="m"><span class="dots">{dots}</span><b>{"最后 1 位" if need == 1 else f"缺 {need} 位"}</b><i>{level_word(lo, hi)} · UTR {lo:.1f}–{hi:.1f}</i></div></div>
<div class="c"><s>球局码</s><b>{code}</b></div></div>'''
    return f'''<!doctype html><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{width:1080px;height:1440px;overflow:hidden;background:{T['bg']};color:{T['ink']};font-family:{SANS};position:relative}}
.grain{{position:absolute;inset:0;opacity:{T['gop']};mix-blend-mode:{T['grain']};pointer-events:none}}
.wrap{{position:absolute;inset:0;padding:88px 84px 0}}
.tag{{font-size:17px;letter-spacing:9px;opacity:.7;font-weight:500}} .tag+i{{display:block;width:66px;height:3px;background:{T['accent']};margin-top:16px}}
h1{{font-family:{SERIF};font-weight:700;font-size:72px;line-height:88px;letter-spacing:3px;margin-top:30px}} h1 em{{font-style:normal;color:{T['accent']}}} h1 .num{{font-family:{NUM};letter-spacing:0}}
.sub{{margin-top:22px;font-size:23px;letter-spacing:2px;color:{T['mute']}}}
.card{{display:flex;align-items:center;gap:36px;height:{card_h}px;margin-top:28px;padding:0 40px;border:1.5px solid {T['line']};border-radius:28px;background:{T['line']}}} .card+.card{{margin-top:20px}}
.card s{{text-decoration:none;display:block;color:{T['mute']};font-size:24px;margin-top:8px}}
.t b{{font-family:{NUM};font-size:88px;font-weight:600;letter-spacing:-1px;line-height:1}} .t s{{font-family:{NUM}}}
.v{{flex:1;min-width:0}} .v>b{{display:block;font-size:44px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.m{{display:flex;align-items:center;gap:14px;margin-top:22px;font-size:26px}} .dots{{display:flex;gap:9px}} .m em{{width:22px;height:22px;border-radius:50%;background:{T['dot']}}} .m em.on{{background:{on}}}
.m b{{color:{T['accent']}}} .m i{{font-style:normal;color:{T['mute']};font-size:24px}}
.c{{text-align:right}} .c s{{font-size:16px;letter-spacing:3px;margin:0 0 4px}} .c b{{font-family:{NUM};font-size:30px;font-weight:600}}
.foot{{position:absolute;left:84px;right:84px;bottom:0;height:206px;border-top:1px solid {T['line']};display:flex;align-items:center;gap:28px}}
.cta{{flex:1}} .cta b{{display:block;font-family:{SERIF};font-size:28px;font-weight:700}} .cta code{{font-family:{NUM};font-weight:600;color:{T['accent']}}}
.cta s{{text-decoration:none;display:block;font-size:18px;color:{T['mute']};margin-top:10px;line-height:1.55}}
.qr{{text-align:center;font-size:13px;color:{T['mute']};letter-spacing:1px}} .qr svg{{display:block;margin-bottom:6px}}
.wm{{text-align:right;font-weight:700;font-size:30px;letter-spacing:9px}} .wm i{{display:block;font-style:normal;font-weight:400;font-size:11px;letter-spacing:5px;opacity:.6;margin-top:4px}}
</style><body>{GRAIN_SVG}<div class="wrap">
<div class="tag">TOMORROW · MELBOURNE</div><i></i>
<h1>明天，<br><em>还有 <span class="num">{spots()}</span> 个空位。</em></h1>
<div class="sub">{DATE_ZH} · {n} 局在找人</div>{cards}
<div class="foot"><div class="cta"><b>浏览器打开 <code>{SITE}/g/球局码</code></b><s>直接看这一局、申请加入，不登录也能先看。</s></div>
<div class="qr">{qr_svg(104, light='#FBF4E3')}微信长按识别</div>
<div class="wm">南伴球<i>NANBANQIU</i></div></div></div></body>'''
def svg(): return html('dark')
