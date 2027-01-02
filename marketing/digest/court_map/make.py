"""公共网球场地图海报一条命令出图：python3 marketing/digest/court_map/make.py <工作目录> <输出.png|.webp>
工作目录放缓存（court.json / melb_wide.json，约 6MB，不进仓库）；缺了自动下载。要换最新球场数据就删掉缓存目录。系统 Chrome，不装依赖。"""
import base64, json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
S, OUT = os.path.abspath(sys.argv[1]), sys.argv[2]
os.makedirs(S, exist_ok=True)
if not os.path.exists(S + '/melb_wide.json'):
    subprocess.run([sys.executable, HERE + '/fetch.py', S], check=True)
if not os.path.exists(S + '/court.json'):
    subprocess.run(['curl', '-sSf', '-m', '60', '-o', S + '/court.json', 'https://www.nanbanqiu.app/api/map/court'], check=True)
d = json.load(open(S + '/court.json')); places = d.get('places') or d['data']['places']
courts = [dict(n=p['name'].replace(' Public Tennis Court', '').replace(' Tennis Courts', '').replace(' Tennis Court', ''),
               s=p.get('suburb') or 'Werribee', lng=float(p['lng']), lat=float(p['lat']), c=int((p.get('attrs') or {}).get('courts') or 1)) for p in places]
sys.path.insert(0, HERE + '/../../assets')
from newball import JS as BALL
js = BALL + '\n' + open(HERE + '/render.js').read()
if OUT.endswith('.webp'):
    js = js.replace("toDataURL('image/png')", "toDataURL('image/webp',0.92)")
geo = open(S + '/melb_wide.json').read()
html = S + '/poster.html'
open(html, 'w').write('<!doctype html><meta charset="utf-8"><canvas id="c" width="2160" height="2880"></canvas>'
                      f'<script>const GEO={geo},COURTS={json.dumps(courts)};\n{js}</script>')
r = subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--disable-gpu',
                    f'--user-data-dir={S}/chrome', '--dump-dom', 'file://' + html], check=True, capture_output=True, timeout=300)
dom = r.stdout.decode(); i = dom.index('<pre id="out">') + 14
data = base64.b64decode(dom[i:dom.index('</pre>', i)])
if OUT.endswith('.webp') and data[12:16] == b'VP8X':  # Chrome 会带 ICC 头，物料检查只认纯 VP8，去掉
    j = 12
    while data[j:j + 4] != b'VP8 ':
        n = int.from_bytes(data[j + 4:j + 8], 'little'); j += 8 + n + (n & 1)
    data = b'RIFF' + (len(data) - j + 4).to_bytes(4, 'little') + b'WEBP' + data[j:]
open(OUT, 'wb').write(data)
print(OUT, len(places), '处', sum(c['c'] for c in courts), '片')
