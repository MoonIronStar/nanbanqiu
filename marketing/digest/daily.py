"""快照 → 海报（ADR 0018 PR 3）：按局数选版式并出图 + 自动检查。
  python3 marketing/digest/daily.py fixtures/*.json     # 每个快照出一张（1–3 精选 / 4–10 时刻表 / >10 寻宝图；0 局不出图）
  python3 marketing/digest/daily.py --test              # 只测版式边界（不需要浏览器）"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
LAYOUTS = {0: 'none', 1: 'featured', 3: 'featured', 4: 'timetable', 10: 'timetable', 11: 'treasure', 40: 'treasure', 41: 'treasure'}
SKINS = ['paper', 'night']
JOBS = {'treasure_map': ['treasure_map:paper'], 'featured': ['featured:dark', 'featured:light'], 'timetable': ['timetable:dark', 'timetable:light'], 'treasure': ['treasure:' + k for k in SKINS]}   # 寻宝图两套都出（所有者 11-22 定 D29 纸本 + D30 夜图为默认，发帖时二选一）
def layout(n): return 'none' if n <= 0 else 'featured' if n <= 3 else 'timetable' if n <= 10 else 'treasure'
if sys.argv[1:] == ['--test']:
    bad = {n: layout(n) for n, w in LAYOUTS.items() if layout(n) != w}
    sys.exit(f'版式边界错：{bad}') if bad else print(f'版式边界通过：{len(LAYOUTS)} 个')
    sys.exit(0)
ok = True
for f in sys.argv[1:]:
    snap = json.load(open(f)); n = len(snap['games']); lay = layout(n); name = os.path.basename(f)[:-5]
    if lay != 'none' and snap.get('kind') == 'week': lay = 'treasure_map'   # 周版（自然周快照，Issue #1485）：任何局数都用纸雕寻宝图，只出一套
    if lay == 'none': print(f'- {name}: 0 局 → 不出图'); continue
    env = dict(os.environ, DIGEST_SNAPSHOT=os.path.abspath(f), DIGEST_OUT=os.path.join(os.environ.get('DIGEST_OUT', '/tmp/digest_out'), name))
    r = subprocess.run([sys.executable, os.path.join(HERE, 'render.py'), *JOBS[lay]], env=env, capture_output=True, text=True)
    print(f'[{name} → {lay}]'); print('\n'.join(l[:160] for l in r.stdout.splitlines() if l[:1] in '✓✗') or r.stderr[-400:]); ok &= r.returncode == 0
sys.exit(0 if ok else 1)
