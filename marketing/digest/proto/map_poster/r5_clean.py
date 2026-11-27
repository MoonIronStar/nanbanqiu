import sys
from r3_colorways import *
CLAY, CREAM, DEEP, LIME = '#C95F36', '#F4E7D0', '#0B3B2A', '#C6EA3D'
def CLEAN(k):
    k = dict(k, rc='stpm', rw=1.0, rail=False, labels=False, npins=7, gap=130)
    b = f'<rect width="{W}" height="{H}" fill="{k["bg"]}"/>' + mapl(k, (0, 500, W, 1110), 3500, 145.07, -37.862, 'mc', chip_dy=-92)
    fs = 112
    b += f'<text x="80" y="262" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{k["t1"]}">附近有局<tspan>，</tspan></text>'
    b += f'<text x="80" y="388" font-family="{SERIF}" font-weight="700" font-size="{fs}" letter-spacing="2" fill="{k["t2"]}">随时开打</text>' + ball('cd', 80 + 4 * (fs + 2) + 30, 388 - 18, 20, -22)
    b += footer.top_lockup(color=k['t1'], y=84)
    b += f'<g transform="translate(-380 -2)">{footer.mark(1236, k["t1"], ring=k["bg"], dots=k["dot"])}</g>' + qr(884, 1156, 100, k['t1']).replace('fill="#C6EA3D"', f'fill="{k["dot"]}"')
    return b
CP = {
 'clay':  dict(bg='#C95F36', land='#C95F36', green='#C95F36', sea='#F4E7D0', road='#FFE9D0', ping='#F4E7D0', ink='#0B3B2A', t1='#F4E7D0', t2='#0B3B2A', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F4E7D0', dot='#C6EA3D', light=True),
 'blue':  dict(bg='#2C68AE', land='#2C68AE', green='#2C68AE', sea='#E3EEF8', road='#F2F8FF', ping='#F2F8FF', ink='#0E2A4D', t1='#F2F8FF', t2='#C6EA3D', chip='#0E2A4D', chipdot='#C6EA3D', chiptx='#F2F8FF', dot='#C6EA3D', light=False),
 'paper': dict(bg='#F3ECDC', land='#F3ECDC', green='#F3ECDC', sea='#BFD9CB', road='#0B3B2A', ro=.9, rw=.8, ping='#0B3B2A', ink='#0B3B2A', t1='#0B3B2A', t2='#C2410C', chip='#0B3B2A', chipdot='#C6EA3D', chiptx='#F3ECDC', dot='#0B3B2A', light=True),
}
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    from PIL import Image
    out = sys.argv[1]; names = sys.argv[2:] or list(CP)
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--no-sandbox']); pg = br.new_page(viewport={'width': W, 'height': H})
        for n in names:
            open(f'{out}/N_{n}.html', 'w', encoding='utf-8').write(page(CLEAN(CP[n]) + grain(.08, light=CP[n]['light']), bg=CP[n]['bg'])); pg.goto(f'file://{out}/N_{n}.html'); pg.screenshot(path=f'{out}/N_{n}.png')
        br.close()
    ims = [Image.open(f'{out}/N_{n}.png').convert('RGB').resize((520, 650)) for n in names]
    sh = Image.new('RGB', (520 * len(ims), 650)); [sh.paste(im, (520 * i, 0)) for i, im in enumerate(ims)]; sh.save(f'{out}/sheet5.jpg', quality=82)
