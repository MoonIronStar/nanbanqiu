"""快照 → 海报（ADR 0018 PR 3）：按局数选版式并出图 + 自动检查。
  python3 marketing/digest/daily.py fixtures/*.json     # 每个快照出一张（1–3 精选 / 4–10 时刻表；0 与 >10 暂不出，见 PR 4）
  python3 marketing/digest/daily.py --test              # 只测版式边界（不需要浏览器）"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
LAYOUTS = {0: 'none', 1: 'featured', 3: 'featured', 4: 'timetable', 10: 'timetable', 11: 'treasure', 40: 'treasure', 41: 'treasure'}
def layout(n): return 'none' if n <= 0 else 'featured' if n <= 3 else 'timetable' if n <= 10 else 'treasure'
if sys.argv[1:] == ['--test']:
    bad = {n: layout(n) for n, w in LAYOUTS.items() if layout(n) != w}
    sys.exit(f'版式边界错：{bad}') if bad else print(f'版式边界通过：{len(LAYOUTS)} 个')
    sys.exit(0)
ok = True
for f in sys.argv[1:]:
    n = len(json.load(open(f))['games']); lay = layout(n); name = os.path.basename(f)[:-5]
    if lay not in ('featured', 'timetable'): print(f'- {name}: {n} 局 → {lay}（本 PR 不出图）'); continue
    env = dict(os.environ, DIGEST_SNAPSHOT=os.path.abspath(f), DIGEST_OUT=os.path.join(os.environ.get('DIGEST_OUT', '/tmp/digest_out'), name))
    r = subprocess.run([sys.executable, os.path.join(HERE, 'render.py'), f'{lay}:dark', f'{lay}:light'], env=env, capture_output=True, text=True)
    print(f'[{name} → {lay}]'); print('\n'.join(l[:160] for l in r.stdout.splitlines() if l[:1] in '✓✗') or r.stderr[-400:]); ok &= r.returncode == 0
sys.exit(0 if ok else 1)
