import sys, json, math, ast, re, os, random
MK = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); sys.path.insert(0, MK)
from lib import *
import footer
from footer_qr import qr_svg
OSM = json.load(open(os.path.join(MK, 'digest', 'osm_melb.json')))
src = open(os.path.join(MK, 'digest', 'treasure.py'), encoding='utf-8').read()
DEMO = ast.literal_eval(re.search(r'DEMO = (\[.*?\])\n', src, re.S).group(1))
COS = math.cos(math.radians(37.87))
PX0, PX1, PY0, PY1 = 64, 1016, 410, 1130            # 地图框
CX, CY = (PX0 + PX1) / 2, (PY0 + PY1) / 2
K, LNG_C, LAT_C = 3000, 145.072, -37.848
def P(lng, lat): return (CX + (lng - LNG_C) * K, CY + (LAT_C - lat) * K / COS)
def poly(rings): return ' '.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in map(lambda c: P(*c), r)) + 'Z' for r in rings)
def line(ls): return ''.join('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in map(lambda c: P(*c), l)) for l in ls)
def geom(k, kind):
    if k not in OSM: return ''
    return ''.join(poly(p) if kind == 'p' else '' for p in OSM[k]) if kind == 'p' else line(OSM[k])

def mapsvg(S):
    b = f'<clipPath id="plate"><rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" rx="{S.get("rx",0)}"/></clipPath>'
    b += f'<g clip-path="url(#plate)"><rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" fill="{S["land"]}"/>'
    for k in ('grass', 'wood', 'park'): b += f'<path d="{geom(k, "p")}" fill="{S["green"]}" fill-rule="evenodd"/>'
    b += f'<path d="{geom("ocean", "p")}" fill="{S["sea"]}" fill-rule="evenodd"/><path d="{geom("water", "p")}" fill="{S["sea"]}" fill-rule="evenodd"/>'
    b += f'<path d="{geom("river", "l")}" stroke="{S["sea"]}" stroke-width="3" fill="none" stroke-linecap="round"/>'
    for k, w in S['roads']: b += f'<path d="{geom(k, "l")}" fill="none" stroke="{S["road"]}" stroke-width="{w}" stroke-opacity="{S["rop"][k]}" stroke-linecap="round" stroke-linejoin="round"/>'
    if S.get('rail'): b += f'<path d="{geom("rail","l")}" fill="none" stroke="{S["road"]}" stroke-opacity=".4" stroke-width=".8" stroke-dasharray="5 4"/>'
    b += f'<path d="{geom("ocean", "p")}" fill="none" stroke="{S["coast"]}" stroke-width="2" stroke-linejoin="round"/>'
    # 球场
    random.seed(7); pins = ''
    for i, (nm, sb, lng, lat, gm, sp) in enumerate(sorted(DEMO, key=lambda v: -v[5])):
        x, y = P(lng, lat)
        if not (PX0 + 40 < x < PX1 - 40 and PY0 + 40 < y < PY1 - 40): continue
        r = 7 + sp * 1.7; t = random.random()
        for j in range(2):
            u = (t + j / 2) % 1
            pins += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*(1.2+u*3.6):.0f}" fill="none" stroke="{S["ping"]}" stroke-opacity="{.9*(1-u)**1.5:.2f}" stroke-width="{2.4-u*1.2:.1f}"/>'
        pins += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*1.9:.0f}" fill="{S["pin"]}" fill-opacity=".22"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.0f}" fill="{S["pin"]}" stroke="{S["pinring"]}" stroke-width="{S["pinw"]}"/>'
    b += pins + '</g>'
    if S.get('frame'): b += f'<rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" rx="{S.get("rx",0)}" fill="none" stroke="{S["frame"]}" stroke-width="1.6"/>'
    return b

def poster(S):
    qs = 116; qx = 578; qy = 1160; ty = qy + qs + 30
    ribbon = f'<g>{qr_svg(qx, qy, qs, ink=S["ink2"], hole=None)}<circle cx="{qx+6}" cy="{ty-5.5}" r="6" fill="{S["dot"]}" stroke="{S["ink2"]}" stroke-opacity=".55" stroke-width="1.2"/><text x="{qx+19}" y="{ty}" textLength="{qs-19}" lengthAdjust="spacing" font-family="{SANS}" font-weight="600" font-size="15.5" fill="{S["ink2"]}">扫码加入球局</text></g>'
    body = f'''<rect width="{W}" height="{H}" fill="{S["bg"]}"/>{mapsvg(S)}
<g>{footer.top_lockup(color=S["t1"])}
 <text x="80" y="222" font-family="{SERIF}" font-weight="700" font-size="70" letter-spacing="3" fill="{S["t1"]}">地图上闪着的<tspan>，</tspan></text>
 <text x="80" y="310" font-family="{SERIF}" font-weight="700" font-size="70" letter-spacing="3" fill="{S["t2"]}">都是球局。</text>
 <text x="84" y="364" font-family="{SANS}" font-size="25" font-weight="500" letter-spacing="6" fill="{S["t1"]}" opacity=".8">在南伴球<tspan dx="-9">，</tspan><tspan dx="-12">看见附近的网球局</tspan></text></g>
{ribbon}<g transform="translate(-80 0)">{footer.mark(1226, S["t1"], ring=S["bg"], dots=S["dot"])}</g>{grain(.10, light=S["light"])}'''
    return page(body, bg=S["bg"])

RO = lambda a, b, c, d, e, f: dict(zip('mtpsrn', (a, b, c, d, e, f)))
STY = {
 'A_paper': dict(bg='#F4ECDB', land='#EADFC4', green='#D9DFB6', sea='#BCD6C9', coast='#7FA593', road='#FFFBF0', roads=[('n', .9), ('r', 1.2), ('s', 1.8), ('p', 2.6), ('t', 3.2), ('m', 3.8)], rop=RO(1, 1, 1, 1, 1, .9), rail=False,
   pin='#C6EA3D', pinring='#0B3B2A', pinw=2.4, ping='#0B3B2A', frame='#0B3B2A', t1='#0B3B2A', t2='#C2410C', ink2='#0B3B2A', dot='#0B3B2A', light=True),
 'B_jade': dict(bg='#176B4D', land='#176B4D', green='#1D7857', sea='#0F5A41', coast='#9FE3BF', road='#E9F7E0', roads=[('n', .7), ('r', .9), ('s', 1.3), ('p', 1.9), ('t', 2.4), ('m', 3)], rop=RO(.75, .7, .55, .4, .22, .12), rail=True,
   pin='#C6EA3D', pinring='#C6EA3D', pinw=0, ping='#C6EA3D', frame=None, t1='#F7EBD6', t2='#C6EA3D', ink2='#B5D3BF', dot='#C6EA3D', light=False),
 'C_lime': dict(bg='#C6EA3D', land='#C6EA3D', green='#B3D92E', sea='#0B3B2A', coast='#0B3B2A', road='#0B3B2A', roads=[('n', .6), ('r', .8), ('s', 1.2), ('p', 1.8), ('t', 2.4), ('m', 3.2)], rop=RO(.95, .9, .75, .55, .4, .28), rail=False,
   pin='#F7EBD6', pinring='#0B3B2A', pinw=3, ping='#0B3B2A', frame=None, t1='#0B3B2A', t2='#0B3B2A', ink2='#0B3B2A', dot='#0B3B2A', light=True),
 'D_clay': dict(bg='#C95F36', land='#C95F36', green='#BE5530', sea='#F4E7D0', coast='#F4E7D0', road='#FFE9D0', roads=[('n', .7), ('r', .9), ('s', 1.3), ('p', 1.9), ('t', 2.4), ('m', 3)], rop=RO(.9, .85, .65, .45, .28, .18), rail=False,
   pin='#C6EA3D', pinring='#0B3B2A', pinw=2.4, ping='#FFF3DF', frame=None, t1='#FFF3DF', t2='#0B3B2A', ink2='#FFE9D0', dot='#C6EA3D', light=False),
}
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    out = sys.argv[1]; names = sys.argv[2:] or list(STY)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            open(f'{out}/{n}.html', 'w', encoding='utf-8').write(poster(STY[n])); pg.goto(f'file://{out}/{n}.html'); pg.screenshot(path=f'{out}/{n}.png')
        br.close()
    from PIL import Image
    ims = [Image.open(f'{out}/{n}.png').convert('RGB').resize((540, 675)) for n in names]
    sh = Image.new('RGB', (540 * len(ims), 675)); [sh.paste(im, (540 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet.jpg', quality=88)
