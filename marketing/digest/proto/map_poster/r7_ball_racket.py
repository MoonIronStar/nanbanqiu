import sys
from r4_bold import *
PAL = dict(bg=CLAY, land=DEEP, green='#14503A', sea=CREAM, road='#F4E7D0', ro=.9, ping=LIME, ink=CREAM, chip=LIME, chipdot=DEEP, chiptx=DEEP, rc='sptm', rail=False, labels=False, npins=9, gap=95)
GHOST = dict(PAL, land='#C95F36', green='#C25830', sea='#D0704A', road='#EE9B76', ro=.36, ping='#F4E7D0', ghost=True, rs=1.7, npins=16, gap=70, rc='sptm')
def frame_text():
    return (footer.top_lockup(color=CREAM, y=84) +
            f'<text x="84" y="172" font-family="{SERIF}" font-weight="700" font-size="58" letter-spacing="3" fill="{CREAM}">附近有局，<tspan fill="{DEEP}">随时开打</tspan>。</text>' +
            footer_row(CREAM, LIME, CLAY, '#FFE9D0'))

def BALL():
    cx, cy, r = 540, 690, 440
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>' + mapl(GHOST, (0, cy - 675, W, cy + 675), 3500, 145.085, -37.855, 'bg', chip=False)
    b += f'<circle cx="{cx+18}" cy="{cy+18}" r="{r}" fill="none" stroke="{CREAM}" stroke-width="3.5" opacity=".95"/>'
    b += f'<clipPath id="bc"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath><g clip-path="url(#bc)">{mapl(PAL, (0, cy-r, W, cy+r), 3500, 145.085, -37.855, "bm", chip=False)}'
    k = 1.3
    R2 = 1.06 * r
    band = ''.join(f'<circle cx="{cx+sg*k*r}" cy="{cy}" r="{R2}" fill="none" stroke="{CREAM}" stroke-width="34" stroke-opacity=".26"/>' for sg in (-1, 1))
    edge = ''.join(f'<circle cx="{cx+sg*k*r}" cy="{cy}" r="{R2+dr}" fill="none" stroke="{CREAM}" stroke-width="1.8" stroke-opacity=".8"/>' for sg in (-1, 1) for dr in (-17, 17))
    b += band + edge + '</g>'
    return b + frame_text(), CLAY, False

def RACKET():
    th = 24                      # 倾角（度）：拍头朝右上，拍柄朝左下
    cx, cy, rx, ry = 560, 600, 285, 355
    b = f'<rect width="{W}" height="{H}" fill="{CLAY}"/>' + mapl(GHOST, (0, 625 - 675, W, 625 + 675), 3300, 145.075, -37.85, 'rg', chip=False)
    def rk(extra=''):
        # 局部坐标：拍头中心为原点，竖直
        return (f'<ellipse rx="{rx}" ry="{ry}" {extra}/>')
    # 错位描边（整支球拍）
    b += (f'<g transform="translate({cx+18} {cy+18}) rotate({th})" fill="none" stroke="{CREAM}" stroke-width="3.5">'
          f'<ellipse rx="{rx+14}" ry="{ry+14}"/><path d="M-40 {ry+8} L-24 {ry+110} L24 {ry+110} L40 {ry+8}"/><rect x="-26" y="{ry+110}" width="52" height="250" rx="12"/></g>')
    # 地图（只在拍头里）
    b += f'<clipPath id="rh"><ellipse transform="translate({cx} {cy}) rotate({th})" rx="{rx}" ry="{ry}"/></clipPath><g clip-path="url(#rh)">{mapl(PAL, (0, 190, W, 1060), 3300, 145.075, -37.85, "rm", chip=False)}</g>'
    # 拍线
    sl = ''.join(f'<line x1="{x}" y1="{-ry}" x2="{x}" y2="{ry}"/>' for x in range(-rx + 40, rx, 48)) + ''.join(f'<line x1="{-rx}" y1="{y}" x2="{rx}" y2="{y}"/>' for y in range(-ry + 40, ry, 48))
    b += f'<g transform="translate({cx} {cy}) rotate({th})"><clipPath id="rl"><ellipse rx="{rx}" ry="{ry}"/></clipPath><g clip-path="url(#rl)" stroke="{CREAM}" stroke-width="2" stroke-opacity=".38">{sl}</g>'
    # 拍喉、拍柄先画，拍框盖在上面（接口干净）
    b += f'<path d="M-62 {ry-30} Q-34 {ry+70} -26 {ry+112} L26 {ry+112} Q34 {ry+70} 62 {ry-30} Z" fill="{CREAM}"/><rect x="-26" y="{ry+104}" width="52" height="256" rx="12" fill="{CREAM}"/>'
    b += ''.join(f'<line x1="-26" y1="{y}" x2="26" y2="{y+14}" stroke="{CLAY}" stroke-width="3" stroke-opacity=".6"/>' for y in range(ry + 134, ry + 350, 26))
    b += f'<ellipse rx="{rx+4}" ry="{ry+4}" fill="none" stroke="{CREAM}" stroke-width="28"/>'
    b += '</g>'
    return b + frame_text(), CLAY, False

if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image
    out = sys.argv[1]; names = sys.argv[2:] or ['BALL', 'RACKET']
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            body, bg, light = globals()[n]()
            open(f'{out}/H_{n}.html', 'w', encoding='utf-8').write(page(body + grain(.1, light=light), bg=bg)); pg.goto(f'file://{out}/H_{n}.html'); pg.screenshot(path=f'{out}/H_{n}.png')
        br.close()
    ims = [Image.open(f'{out}/H_{n}.png').convert('RGB').resize((620, 775)) for n in names]
    sh = Image.new('RGB', (620 * len(ims), 775)); [sh.paste(im, (620 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet7.jpg', quality=82)
