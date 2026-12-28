"""明日精选（明天只有 1–3 局时）：杂志式排版，细线分隔、大号时间。数据同 timetable（DIGEST_SNAPSHOT 或示意数据）。
小红书版：不放二维码、球局码、网址和任何站外引导（过不了审核，所有者 12-28）。"""
from common import *
from timetable import GAMES as ALL, THEMES, BRAND_CSS, brand_foot
GAMES = ALL[:3]
spots = lambda: sum(CAP[g[4]] - g[7] for g in GAMES)
EXPECT = lambda: [f'{spots()}个空位', GAMES[0][0]]
HEADLINE = lambda: (str(spots()), 'h1 .num')

def html(theme='dark'):
    T = THEMES[theme]; on = '#C6EA3D' if theme == 'dark' else '#176B4D'; n = len(GAMES)
    rows = ''
    for t0, t1, v, sb, ty, lo, hi, have, tg, _ in GAMES:
        cap = CAP[ty]; need = cap - have
        dots = ''.join(f'<em class="{"on" if k >= have else ""}"></em>' for k in range(cap))
        rows += f'''<div class="g"><div class="t"><b>{t0}</b><s>至 {t1}</s></div>
<div class="v"><b>{esc(short(v, 46, 1000))}</b><s>{esc(" · ".join(x for x in (sb, TYPE[ty], tg) if x))}</s>
<div class="m"><span class="dots">{dots}</span><b>{"最后 1 位" if need == 1 else f"缺 {need} 位"}</b><i>{level_word(lo, hi)} · UTR {lo:.1f}–{hi:.1f}</i></div></div></div>'''
    return f'''<!doctype html><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
body{{width:1080px;height:1440px;overflow:hidden;background:{T['bg']};color:{T['ink']};font-family:{SANS};position:relative}}
.grain{{position:absolute;inset:0;opacity:{T['gop']};mix-blend-mode:{T['grain']};pointer-events:none}}
.frame{{position:absolute;inset:36px;border:1px solid {T['line']}}}
.wrap{{position:absolute;left:96px;right:96px;top:104px;bottom:190px;display:flex;flex-direction:column}}
.tag{{font-size:16px;letter-spacing:10px;color:{T['mute']}}}
h1{{font-family:{SERIF};font-weight:700;font-size:92px;line-height:120px;letter-spacing:4px;margin-top:40px}} h1 em{{font-style:normal;color:{T['accent']}}} h1 .num{{font-family:{NUM};letter-spacing:0}}
.sub{{margin-top:26px;font-size:24px;letter-spacing:4px;color:{T['mute']}}}
.list{{flex:1;display:flex;flex-direction:column;justify-content:center;margin-top:30px}}
.g{{display:flex;align-items:flex-start;gap:44px;padding:{58 if n == 1 else 46 if n == 2 else 32}px 0;border-top:1px solid {T['line']}}} .g:last-child{{border-bottom:1px solid {T['line']}}}
.g s{{text-decoration:none;display:block;color:{T['mute']};font-size:23px;letter-spacing:1px;margin-top:10px}}
.t{{width:230px;flex:none}} .t b{{font-family:{NUM};font-size:78px;font-weight:300;letter-spacing:-1px;line-height:1;font-variant-numeric:tabular-nums}} .t s{{font-family:{NUM}}}
.v{{flex:1;min-width:0}} .v>b{{display:block;font-family:{SERIF};font-size:46px;line-height:60px;font-weight:700;overflow-wrap:anywhere}}
.m{{display:flex;align-items:center;gap:18px;margin-top:22px;font-size:24px;white-space:nowrap}} .dots{{display:flex;gap:9px}} .m em{{width:16px;height:16px;border-radius:50%;background:{T['dot']}}} .m em.on{{background:{on}}}
.m b{{color:{T['accent']};letter-spacing:2px}} .m i{{font-style:normal;color:{T['mute']};font-size:22px}}
{BRAND_CSS}</style><body>{GRAIN_SVG}<div class="frame"></div><div class="wrap">
<div class="tag">TOMORROW · MELBOURNE</div>
<h1>明天，<br><em>还有 <span class="num">{spots()}</span> 个空位。</em></h1>
<div class="sub">{DATE_ZH} · {n} 局在找人</div><div class="list">{rows}</div></div>{brand_foot(T)}</body>'''
def svg(): return html('dark')
