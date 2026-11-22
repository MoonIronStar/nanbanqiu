# 小橘猫：扁平插画，橘身 + 深橘条纹 + 奶油胸口，五官用深棕细线（只给海报用，不改 lib）
O, D, CR, INK, PK = '#EE9340', '#C9691F', '#FBEBCF', '#2A1608', '#F4A5A0'

def _face(cx, cy, s, look=(0, 0), sleep=False):
    e = 27 * s
    if sleep:
        eyes = ''.join(f'<path d="M{cx+d*e-13*s} {cy}Q{cx+d*e} {cy+11*s} {cx+d*e+13*s} {cy}" fill="none" stroke="{INK}" stroke-width="{4*s}" stroke-linecap="round"/>' for d in (-1, 1))
    else:
        lx, ly = look[0] * 5 * s, look[1] * 5 * s
        eyes = ''.join(f'<ellipse cx="{cx+d*e}" cy="{cy}" rx="{12*s}" ry="{15*s}" fill="{INK}"/><circle cx="{cx+d*e+lx+3*s}" cy="{cy+ly-5*s}" r="{4.5*s}" fill="#fff"/>' for d in (-1, 1))
    return f'''{eyes}
<path d="M{cx-7*s} {cy+19*s}h{14*s}l{-7*s} {9*s}z" fill="{PK}"/>
<path d="M{cx} {cy+28*s}v{6*s}M{cx} {cy+34*s}q{-9*s} {9*s} {-18*s} {2*s}M{cx} {cy+34*s}q{9*s} {9*s} {18*s} {2*s}" fill="none" stroke="{INK}" stroke-width="{3*s}" stroke-linecap="round"/>
<g stroke="{INK}" stroke-width="{2.4*s}" stroke-linecap="round" opacity=".7" fill="none">
<path d="M{cx-38*s} {cy+22*s}l{-34*s} {-6*s}M{cx-38*s} {cy+30*s}l{-34*s} {4*s}M{cx+38*s} {cy+22*s}l{34*s} {-6*s}M{cx+38*s} {cy+30*s}l{34*s} {4*s}"/></g>
<ellipse cx="{cx-50*s}" cy="{cy+24*s}" rx="{11*s}" ry="{7*s}" fill="#F08A7C" opacity=".5"/><ellipse cx="{cx+50*s}" cy="{cy+24*s}" rx="{11*s}" ry="{7*s}" fill="#F08A7C" opacity=".5"/>'''

def _head(cx, cy, s, look=(0, 0), sleep=False, tilt=0):
    ears = ''.join(f'<path d="M{cx+d*20*s} {cy-48*s}L{cx+d*58*s} {cy-100*s}L{cx+d*70*s} {cy-30*s}Z" fill="{O}" stroke="{D}" stroke-width="{3*s}" stroke-linejoin="round"/><path d="M{cx+d*34*s} {cy-52*s}L{cx+d*56*s} {cy-84*s}L{cx+d*62*s} {cy-44*s}Z" fill="{PK}"/>' for d in (-1, 1))
    stripes = f'<g stroke="{D}" stroke-width="{5*s}" stroke-linecap="round"><path d="M{cx} {cy-58*s}v{16*s}M{cx-16*s} {cy-55*s}l{3*s} {13*s}M{cx+16*s} {cy-55*s}l{-3*s} {13*s}"/><path d="M{cx-72*s} {cy+2*s}h{16*s}M{cx-70*s} {cy+14*s}h{14*s}M{cx+72*s} {cy+2*s}h{-16*s}M{cx+70*s} {cy+14*s}h{-14*s}"/></g>'
    return f'<g transform="rotate({tilt} {cx} {cy})">{ears}<ellipse cx="{cx}" cy="{cy}" rx="{74*s}" ry="{64*s}" fill="{O}" stroke="{D}" stroke-width="{3*s}"/><ellipse cx="{cx}" cy="{cy+30*s}" rx="{34*s}" ry="{24*s}" fill="{CR}"/>{stripes}{_face(cx, cy, s, look, sleep)}</g>'

def sitting(cx, gy, s=1.0, look=(0, 0), paw=None, tilt=0):
    """坐姿正面。paw=(x,y) 时右前爪抬起搭在该点。"""
    tail = f'<path d="M{cx+70*s} {gy-30*s}q{95*s} {5*s} {85*s} {-95*s}q{-5*s} {-40*s} {-35*s} {-35*s}" fill="none" stroke="{O}" stroke-width="{26*s}" stroke-linecap="round"/><path d="M{cx+70*s} {gy-30*s}q{95*s} {5*s} {85*s} {-95*s}q{-5*s} {-40*s} {-35*s} {-35*s}" fill="none" stroke="{D}" stroke-width="{26*s}" stroke-linecap="round" stroke-dasharray="{8*s} {24*s}"/>'
    body = f'<ellipse cx="{cx}" cy="{gy-100*s}" rx="{88*s}" ry="{104*s}" fill="{O}" stroke="{D}" stroke-width="{3*s}"/><ellipse cx="{cx}" cy="{gy-84*s}" rx="{42*s}" ry="{62*s}" fill="{CR}"/><g stroke="{D}" stroke-width="{6*s}" stroke-linecap="round" fill="none"><path d="M{cx-86*s} {gy-130*s}q{18*s} {6*s} {26*s} {22*s}M{cx-84*s} {gy-98*s}q{18*s} {4*s} {24*s} {18*s}M{cx+86*s} {gy-130*s}q{-18*s} {6*s} {-26*s} {22*s}M{cx+84*s} {gy-98*s}q{-18*s} {4*s} {-24*s} {18*s}"/></g>'
    lf = f'<rect x="{cx-52*s}" y="{gy-62*s}" width="{34*s}" height="{58*s}" rx="{17*s}" fill="{O}" stroke="{D}" stroke-width="{3*s}"/><ellipse cx="{cx-35*s}" cy="{gy-6*s}" rx="{24*s}" ry="{12*s}" fill="{CR}" stroke="{D}" stroke-width="{3*s}"/>'
    if paw:
        px, py = paw
        rf = f'<path d="M{cx+30*s} {gy-80*s}L{px} {py}" stroke="{D}" stroke-width="{38*s}" stroke-linecap="round"/><path d="M{cx+30*s} {gy-80*s}L{px} {py}" stroke="{O}" stroke-width="{32*s}" stroke-linecap="round"/><ellipse cx="{px}" cy="{py}" rx="{22*s}" ry="{16*s}" fill="{CR}" stroke="{D}" stroke-width="{3*s}"/>'
    else:
        rf = f'<rect x="{cx+18*s}" y="{gy-62*s}" width="{34*s}" height="{58*s}" rx="{17*s}" fill="{O}" stroke="{D}" stroke-width="{3*s}"/><ellipse cx="{cx+35*s}" cy="{gy-6*s}" rx="{24*s}" ry="{12*s}" fill="{CR}" stroke="{D}" stroke-width="{3*s}"/>'
    return tail + body + lf + _head(cx, gy-215*s, s, look, tilt=tilt), rf

def curled(cx, gy, s=1.0):
    """蜷成一团睡觉，整体近似一个圆。"""
    r = 125 * s
    cy = gy - r
    stripes = f'<g stroke="{D}" stroke-width="{9*s}" stroke-linecap="round" fill="none"><path d="M{cx+10*s} {cy-r+4*s}v{30*s}M{cx+55*s} {cy-r+18*s}l{-8*s} {28*s}M{cx+98*s} {cy-r+50*s}l{-20*s} {22*s}M{cx+118*s} {cy-8*s}l{-28*s} {6*s}M{cx+108*s} {cy+40*s}l{-26*s} {-8*s}"/></g>'
    tail = f'<path d="M{cx+95*s} {cy+85*s}Q{cx+10*s} {cy+150*s} {cx-90*s} {cy+90*s}" fill="none" stroke="{D}" stroke-width="{34*s}" stroke-linecap="round"/><path d="M{cx+95*s} {cy+85*s}Q{cx+10*s} {cy+150*s} {cx-90*s} {cy+90*s}" fill="none" stroke="{O}" stroke-width="{28*s}" stroke-linecap="round"/>'
    body = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{O}" stroke="{D}" stroke-width="{3*s}"/>{stripes}'
    head = _head(cx-52*s, cy+20*s, .78*s, sleep=True, tilt=-8)
    paw = f'<ellipse cx="{cx+30*s}" cy="{cy+62*s}" rx="{36*s}" ry="{20*s}" fill="{CR}" stroke="{D}" stroke-width="{3*s}" transform="rotate(-10 {cx+30*s} {cy+62*s})"/>'
    return body + tail + head + paw
