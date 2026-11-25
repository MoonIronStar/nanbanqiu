"""生成专题「App 界面」：python3 app_screens_topic.py → topics/app-screens/（materials.html「专题」tab 自动出现）。
素材直接取 tests/visual/baseline/ 的 PWA / 网页端基准截图（固定数据），界面改版后重跑即可同步。"""
import json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'tests', 'visual', 'baseline')
OUT = os.path.join(HERE, 'topics', 'app-screens')
SCREENS = [('pwa_发现', '手机 · 发现', '首页球局列表，筛选与顶部消息铃。'), ('pwa_球局', '手机 · 我的球局', '已报名 / 发起的球局。'),
           ('pwa_场边', '手机 · 场边', '场边（看球 / 场地动态）页。'), ('pwa_消息', '手机 · 消息', '通知列表。'),
           ('pwa_发起球局', '手机 · 发起球局', '发起球局表单。'), ('pwa_球员卡', '手机 · 球员卡', '球友名片弹层。'),
           ('pwa_我的', '手机 · 我的', '个人主页与设置入口。'), ('web_发现', '电脑 · 发现', '网页端首页。'),
           ('web_球局', '电脑 · 球局', '网页端我的球局。'), ('web_场边', '电脑 · 场边', '网页端场边。')]

os.makedirs(os.path.join(OUT, 'thumb'), exist_ok=True)
items = []
for k, title, desc in SCREENS:
    im = Image.open(os.path.join(SRC, k + '.png')).convert('RGB'); f = k.replace('_', '-') + '.webp'
    im.save(os.path.join(OUT, f), 'WEBP', quality=84)
    t = im.copy(); t.thumbnail((360, 450)); t.save(os.path.join(OUT, 'thumb', f), 'WEBP', quality=80)
    items.append(dict(f=f, title=title, lines='', concept=desc, use='App 界面参考（固定数据截图）', demo=False))
json.dump(dict(title='App 界面', desc='手机端与网页端的主要界面截图，来自视觉回归基准图，改版后重跑脚本同步。', items=items),
          open(os.path.join(OUT, 'topic.json'), 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
