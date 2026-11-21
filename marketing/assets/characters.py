from mao3 import figure3, DOWN_L, DOWN_R
from . import layer, A


@layer
def hand_pair(xm=372, xr=716, rm=150, rr=138, gy=1100, mood='happy', look=1):
    """小毛 + 小绒并排牵手（figure3 v3）。锚点：ground 脚底线、hands 牵手位置、head_top 两个头顶 y。"""
    cym, cyr = gy - 1.53 * rm, gy - 1.53 * rr
    mx, my = (xm + xr) / 2, gy - 150
    hm = ((mx - 5 - xm) / rm, (my - cym) / rm)
    hr = ((mx + 5 - xr) / rr, (my - cyr) / rr)
    a1 = figure3('m', xm, 0, rm, dict(L=DOWN_L, R=((1.32, .55), hm), legs='stand'), mood, gy=gy)
    a2 = figure3('r', xr, 0, rr, dict(L=((-1.32, .55), hr), R=DOWN_R, legs='stand'), mood, gy=gy, char='rong', look=look)
    return A(a1 + a2, ground=gy, hands=(mx, my), head_top=(cym - rm, cyr - rr))
