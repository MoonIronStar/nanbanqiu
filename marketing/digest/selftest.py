"""出图检查的自测：故意做坏的几张图，render.py 必须全部报错（退出码 1、每张 ✗）。改了 render.py 的检查后跑一次：
  python3 marketing/digest/selftest.py
来历（11-08）：检查漏报过三次（HTML 文字互压、插画压字、内容溢出边框），都是手工反例才发现。"""
import os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
BAD = {
  'bad_overlap': '<div style="position:absolute;left:100px;top:100px;font-size:40px">文字一号</div><div style="position:absolute;left:110px;top:108px;font-size:40px">文字二号</div>',
  'bad_art': '<div style="position:absolute;left:100px;top:300px;font-size:40px">被压住的字</div><svg style="position:absolute;inset:0" width="1080" height="1440"><g class="art"><rect x="90" y="290" width="300" height="80" fill="red"/></g></svg>',
  'bad_overflow': '<div style="position:absolute;left:100px;top:600px;width:400px;height:80px;border:2px solid #000;overflow:hidden"><p style="font-size:30px;margin:0">第一行</p><p style="font-size:30px;margin:0">第二行</p><p style="font-size:30px;margin:0">第三行</p></div>',
  'bad_edge': '<div style="position:absolute;left:1060px;top:900px;font-size:40px;white-space:nowrap">出界了</div>',
}
with tempfile.TemporaryDirectory() as d:
    for name, body in BAD.items():
        open(os.path.join(d, name + '.py'), 'w').write(f"def html():\n    return '''<!doctype html><meta charset=utf-8><body style=\"margin:0;width:1080px;height:1440px;position:relative;background:#fff\">{body}</body>'''\n")
    env = dict(os.environ, PYTHONPATH=d + os.pathsep + os.environ.get('PYTHONPATH', ''), DIGEST_OUT=os.path.join(d, 'out'))
    r = subprocess.run([sys.executable, os.path.join(HERE, 'render.py'), *BAD], env=env, capture_output=True, text=True)
lines = [l for l in r.stdout.splitlines() if l[:1] in '✓✗']
miss = [l.split()[1] for l in lines if l.startswith('✓')]
print('\n'.join(l[:110] for l in lines))
if r.returncode != 1 or miss or len(lines) != len(BAD):
    sys.exit(f'自测失败：检查没拦住 {miss or "（输出不全）"}\n{r.stderr[-400:]}')
print(f'自测通过：{len(BAD)} 张坏图全部被拦下')
