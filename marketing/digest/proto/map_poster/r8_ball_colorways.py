import sys
from r4_bold import *
def mkpal(bg, g_green, g_sea, g_road, g_ro, wl, wg, wr, ws, t1, t2, ink, outl, ping, dot=LIME):
    base = dict(ink='#000', rc='sptm', rail=False, labels=False, npins=9, gap=95, chip=LIME, chipdot=DEEP, chiptx=DEEP)
    win = dict(base, bg=bg, land=wl, green=wg, sea=ws, road=wr, ro=.9, ping=LIME)
    gh = dict(base, bg=bg, land=bg, green=g_green, sea=g_sea, road=g_road, ro=g_ro, ping=ping, ghost=True, rs=1.7, npins=16, gap=70)
    return dict(bg=bg, win=win, gh=gh, t1=t1, t2=t2, ink=ink, outl=outl, dot=dot)
PALS = {
 '红土': mkpal('#C95F36', '#C25830', '#D0704A', '#EE9B76', .36, '#0B3B2A', '#14503A', '#F4E7D0', '#F4E7D0', '#F4E7D0', '#0B3B2A', '#F4E7D0', '#F4E7D0', '#F4E7D0'),
 '澳网蓝': mkpal('#2C68AE', '#2862A5', '#3A78BE', '#8FB6E3', .45, '#0E2A4D', '#143761', '#EAF3FC', '#EAF3FC', '#F2F8FF', '#0E2A4D', '#F2F8FF', '#F2F8FF', '#F2F8FF'),
 '鼠尾草': mkpal('#A8B79B', '#9EAE91', '#B7C5AB', '#7D8F70', .5, '#0B3B2A', '#14503A', '#F4EBD7', '#F4EBD7', '#0B3B2A', '#B4532A', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '纸本米': mkpal('#EFE6D2', '#E6DCC3', '#F6EFDD', '#CDBF9F', .6, '#0B3B2A', '#14503A', '#F4EBD7', '#F4EBD7', '#0B3B2A', '#C2410C', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '夜玉': mkpal('#176B4D', '#14604A', '#1D7857', '#4FA27F', .5, '#0A3325', '#0F4331', '#E9F7E0', '#E9F7E0', '#F4E7D0', '#C6EA3D', '#F4E7D0', '#F4E7D0', '#F4E7D0'),
 '雾蓝': mkpal('#8FA8B8', '#869FB0', '#9DB4C2', '#6F8CA0', .5, '#12304A', '#1A3E5E', '#EAF0F5', '#EAF0F5', '#12304A', '#B4532A', '#12304A', '#12304A', '#12304A', '#12304A'),
 '蜜桃': mkpal('#E9BBA8', '#E3B09B', '#F0C8B8', '#C9806A', .5, '#0B3B2A', '#14503A', '#FBEDE0', '#FBEDE0', '#0B3B2A', '#C2410C', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
 '芥黄': mkpal('#DDA93F', '#D6A038', '#E6B857', '#B07F1E', .5, '#0B3B2A', '#14503A', '#FFF3D6', '#FFF3D6', '#0B3B2A', '#8A3A12', '#0B3B2A', '#0B3B2A', '#0B3B2A', '#0B3B2A'),
}
def BALLP(P):
    cx, cy, r = 540, 690, 440; w, g = P['win'], P['gh']
    b = f'<rect width="{W}" height="{H}" fill="{P["bg"]}"/>' + mapl(g, (0, cy - 675, W, cy + 675), 3500, 145.085, -37.855, 'bg', chip=False)
    b += f'<circle cx="{cx+18}" cy="{cy+18}" r="{r}" fill="none" stroke="{P["outl"]}" stroke-width="3.5" opacity=".9"/>'
    b += f'<clipPath id="bc"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath><g clip-path="url(#bc)">{mapl(w, (0, cy-r, W, cy+r), 3500, 145.085, -37.855, "bm", chip=False)}'
    k = 1.3; R2 = 1.06 * r; sc = w['road']
    b += ''.join(f'<circle cx="{cx+sg*k*r}" cy="{cy}" r="{R2}" fill="none" stroke="{sc}" stroke-width="34" stroke-opacity=".26"/>' for sg in (-1, 1))
    b += ''.join(f'<circle cx="{cx+sg*k*r}" cy="{cy}" r="{R2+dr}" fill="none" stroke="{sc}" stroke-width="1.8" stroke-opacity=".8"/>' for sg in (-1, 1) for dr in (-17, 17)) + '</g>'
    b += footer.top_lockup(color=P['ink'], y=84)
    b += f'<text x="84" y="172" font-family="{SERIF}" font-weight="700" font-size="58" letter-spacing="3" fill="{P["t1"]}">附近有局，<tspan fill="{P["t2"]}">随时开打</tspan>。</text>'
    b += footer_row(P['ink'], P['dot'], P['bg'], P['ink'])
    return b
def light(c): c = c.lstrip('#'); r, g, b = (int(c[i:i+2], 16) for i in (0, 2, 4)); return (r * .3 + g * .59 + b * .11) > 150
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image, ImageDraw, ImageFont
    out = sys.argv[1]; names = sys.argv[2:] or list(PALS)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for i, n in enumerate(names):
            P = PALS[n]; open(f'{out}/K{i}.html', 'w', encoding='utf-8').write(page(BALLP(P) + grain(.1, light=light(P['bg'])), bg=P['bg'])); pg.goto(f'file://{out}/K{i}.html'); pg.screenshot(path=f'{out}/K{i}.png')
        br.close()
    tw, th, cols = 450, 562, 4; rows = math.ceil(len(names) / cols)
    sh = Image.new('RGB', (tw * cols, (th + 30) * rows), '#222'); d = ImageDraw.Draw(sh); ft = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc', 18, index=2)
    for i, n in enumerate(names):
        x, y = (i % cols) * tw, (i // cols) * (th + 30); sh.paste(Image.open(f'{out}/K{i}.png').convert('RGB').resize((tw, th)), (x, y + 30)); d.text((x + 10, y + 4), f'{i+1} {n}', fill='#fff', font=ft)
    sh.save(f'{out}/sheet8.jpg', quality=82)
