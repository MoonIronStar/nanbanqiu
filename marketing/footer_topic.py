"""生成专题「落款模板」：python3 footer_topic.py → topics/footer-templates/（materials.html 的「专题」tab 自动出现）。
把 2 张现有海报（深色 p99、浅色 p19）各套 7 种落款，海报原有的 wordmark 在渲染时去掉。"""
import importlib.util, io, json, os, re
from lib import W, H, page
import footer
from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'topics', 'footer-templates')
POSTERS = [('p99_confiscated.py', 'dark', '深色海报'), ('p19_coffee.py', 'light', '浅色海报')]
KINDS = [('plain', '纯 logo', '没有底栏，logo 直接落在海报底部，最极简。'),
         ('glass-dark', '磨砂·深', '弧形底栏，把海报底部模糊后压深绿，颜色跟着海报走。'),
         ('glass-light', '磨砂·浅', '弧形底栏，磨砂压奶油，字深绿，浅色海报首选。'),
         ('solid', '深绿底栏', '弧形底栏，纯深绿，最稳。'),
         ('cream', '奶油底栏', '弧形底栏，纯奶油，字深绿。'),
         ('lime', '黄绿底栏', '弧形底栏，荧光黄绿，节日、活泼。'),
         ('fade', '渐隐', '没有弧线，底部自然暗下去。')]


def body_of(fn):
    spec = importlib.util.spec_from_file_location('pp', os.path.join(HERE, 'posters', fn)); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    if hasattr(m, 'wordmark'): m.wordmark = lambda *a, **k: ''
    html = m.svg()
    return re.search(r'<defs>.*?</defs>(.*)</svg>', html, re.S).group(1), m.META


if __name__ == '__main__':
    os.makedirs(os.path.join(OUT, 'thumb'), exist_ok=True)
    items = []
    with sync_playwright() as p:
        pre = '/opt/pw-browsers/chromium'
        br = p.chromium.launch(executable_path=pre, args=['--no-sandbox']) if os.path.exists(pre) else p.chromium.launch()
        pg = br.new_page(viewport={'width': W, 'height': H})
        for fn, tone, tname in POSTERS:
            body, meta = body_of(fn)
            ink = '#fff' if tone == 'dark' else '#0B3B2A'
            for kd, name, desc in KINDS:
                html = page(body + footer.mark(1262, ink, ring='#0B3B2A' if tone == 'dark' else '#F3EBDD')) if kd == 'plain' else page(footer.with_footer(body, kd))
                pg.set_content(html); pg.wait_for_timeout(300)
                im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
                f = f'{kd}-{tone}.webp'
                im.save(os.path.join(OUT, f), 'WEBP', quality=84)
                im.resize((360, 450)).save(os.path.join(OUT, 'thumb', f), 'WEBP', quality=80)
                items.append(dict(f=f, title=f'{name} · {tname}', lines='', concept=desc, use='海报底部落款：footer.py', demo=False))
        br.close()
    json.dump(dict(title='落款模板', desc='海报底部 logo 的 7 种固定样式：纯 logo、六种弧形底栏，一行调用，自动适配海报配色。', items=items),
              open(os.path.join(OUT, 'topic.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'items')
