"""地图海报 261 设计草稿库：一张表 → 专题页（topics/map-poster-drafts）+ 索引文档（README.md）。
  python3 marketing/digest/proto/map_poster/build_drafts.py          # 跑各轮脚本出图 → 转 webp → 写 topic.json 和 README.md
新一轮草稿：加一个 r<N>_xxx.py，再在下面 ROUNDS / ITEMS 各追加几行即可。编号一经使用不改（R<轮>-<序>），已被取代的标「被取代」不删。"""
import json, os, subprocess, sys, shutil
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); MK = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(MK, 'topics', 'map-poster-drafts'); CACHE = '/tmp/mp_drafts'
L = '附近有局，随时开打。'; L0 = '地图上闪着的，都是球局。'
# 轮次：(轮, 脚本, 一句话, 所有者反馈)
ROUNDS = [
 (0, None, '已提交的 261 号：红土方板地图版', '后续要求跳出「四方在正中」'),
 (1, 'r1_directions', '四种风格思路：纸本 / 玉绿 / 荧光 / 红土，真实 OSM 底图，纯色平涂', '「不错」；不要重色渐变；红土为主推'),
 (2, 'r2_layouts', '三种版式：X 竖排栏 / Y 巨字+出血地图 / Z 标题即图例', '「都非常不错」；推荐 Y'),
 (3, 'r3_colorways', '版式 Y 的七种配色', '「有点中规中矩」，要更大胆'),
 (4, 'r4_bold', '三个大胆概念：局 / 球场城 / 孔版套印', '「局」字不要；要干净、简单、有力量、自然好看'),
 (5, 'r5_clean', '简化版：只留海岸 / 河道 / 主干道，7 个球场，一处标注', '要跳出方板'),
 (6, 'r6_ground', '大地透视：地图从下沿左右出血，海岸线即地平线', '「不错」'),
 (7, 'r7_ball_racket', '大网球 / 网球拍当窗口，地图透过它显现（窗外为同色系雾化地图）', '窗外别完全遮住；球缝别实心；要自然和谐、克制'),
 (8, 'r8_ball_colorways', '球版八种配色（鼠尾草、纸本米最克制，红土最有冲击力）', '待选'),
]
# 图：(编号, 轮, 源文件名(脚本输出), 名称, 画面说明, 状态)
ITEMS = [
 ('R0-01', 0, None, '261 现行版 · 红土方板地图', '红土底、奶油路网与海湾、荧光球场闪动、一处「周六 08:00 · 缺 2 位」、句号是球。', '现行（待换新方向）', L),
 ('R1-00', 1, 'sheet.jpg', '总览', '四方向并排。', '被取代', L0),
 ('R1-A', 1, 'A_paper.png', '纸本印刷', '奶油纸面、浅玉海湾、白色道路、深绿图框。', '候选', L0),
 ('R1-B', 1, 'B_jade.png', '玉绿线稿', '整页南伴绿，奶油细线路网。', '候选', L0),
 ('R1-C', 1, 'C_lime.png', '荧光负形', '整页荧光黄绿，深绿墨线路网。', '候选（海湾偏重）', L0),
 ('R1-D', 1, 'D_clay.png', '红土球场', '红土底，奶油道路，海湾留白。', '采用为主色', L0),
 ('R2-00', 2, 'sheet2-看.jpg', '总览', '三种版式。', '被取代', L),
 ('R2-X', 2, 'L_X.png', '版式 X 竖排栏', '红土窄栏竖排标题，地图通高出血。', '候选', L),
 ('R2-Y', 2, 'L_Y.png', '版式 Y 巨字+出血地图', '156 号大标题，地图通栏出血，奶油图例卡落款。', '候选（推荐）', L),
 ('R2-Z', 2, 'L_Z.png', '版式 Z 标题即图例', '满版地图，标题装进奶油图例框。', '候选', L),
 ('R3-00', 3, 'sheet3.jpg', '总览（含 261 现行版）', '七种配色。', '被取代', L),
 ('R3-01', 3, 'C_clay.png', '配色 · 红土', '版式 Y。', '被取代', L), ('R3-02', 3, 'C_blue.png', '配色 · 澳网蓝', '版式 Y。', '被取代', L),
 ('R3-03', 3, 'C_grass.png', '配色 · 草地', '版式 Y。', '被取代', L), ('R3-04', 3, 'C_blush.png', '配色 · 蜜桃', '版式 Y。', '被取代', L),
 ('R3-05', 3, 'C_jade.png', '配色 · 玉绿', '版式 Y。', '被取代', L), ('R3-06', 3, 'C_lime.png', '配色 · 荧光', '版式 Y。', '被取代', L), ('R3-07', 3, 'C_paper.png', '配色 · 纸本', '版式 Y。', '被取代', L),
 ('R4-00', 4, 'sheet4.jpg', '总览', '三个大胆概念。', '被取代', L),
 ('R4-A', 4, 'B_GLYPH.png', '局（已否决）', '巨大「局」字，字里透出地图。', '已否决', L),
 ('R4-B', 4, 'B_COURT.png', '球场城', '地图裁成横向球场，场线压地图，标题在球网两侧。', '候选（未选）', L),
 ('R4-C', 4, 'B_RISO.png', '孔版套印', '荧光黄绿 + 深青两版套色错位、网点、纸纹。', '候选（质感最强）', L),
 ('R5-00', 5, 'sheet5.jpg', '总览', '简化版三配色。', '被取代', L),
 ('R5-01', 5, 'N_clay.png', '简化 · 红土', '只留主干道，7 个球场，一处标注。', '被取代', L), ('R5-02', 5, 'N_blue.png', '简化 · 澳网蓝', '同上。', '被取代', L), ('R5-03', 5, 'N_paper.png', '简化 · 纸本', '同上。', '被取代', L),
 ('R6-00', 6, 'sheet6.jpg', '总览', '大地透视三配色。', '候选', L),
 ('R6-01', 6, 'V_clay.png', '大地 · 红土', '地图出血、近大远小、球立在地面、涟漪为地面椭圆。', '候选', L), ('R6-02', 6, 'V_blue.png', '大地 · 澳网蓝', '同上。', '候选', L), ('R6-03', 6, 'V_jade.png', '大地 · 草地绿', '同上。', '候选', L),
 ('R7-00', 7, 'sheet7.jpg', '总览（v2）', '球 / 球拍。', '当前主线', L),
 ('R7-01', 7, 'archive:ball_racket_v1.jpg', '球 / 球拍 v1（窗外纯色，球缝实心）', '历史稿：当前脚本不再复现。', '被取代', L),
 ('R7-A', 7, 'H_BALL.png', '网球 v2', '窗内深绿路网，窗外同色系雾化地图；球缝半透明宽带加细线。', '当前主线', L),
 ('R7-B', 7, 'H_RACKET.png', '球拍 v2', '倾斜球拍，拍线淡淡笼着地图；错位描边。', '当前主线', L),
 ('R8-00', 8, 'sheet8.jpg', '总览', '球版八种配色。', '当前主线', L),
] + [(f'R8-0{i+1}', 8, f'K{i}.png', f'球版 · {n}', '球版配色单张。', s, L) for i, (n, s) in enumerate([('红土', '候选'), ('澳网蓝', '候选'), ('鼠尾草', '候选（最克制）'), ('纸本米', '候选（最克制）'), ('夜玉', '候选'), ('雾蓝', '候选'), ('蜜桃', '候选'), ('芥黄', '候选')])]
SLUG = {'00': 'overview'}
def render():
    shutil.rmtree(CACHE, ignore_errors=True)
    for n, sc, *_ in ROUNDS:
        if sc: os.makedirs(f'{CACHE}/r{n}'); subprocess.check_call([sys.executable, os.path.join(HERE, sc + '.py'), f'{CACHE}/r{n}'], stdout=subprocess.DEVNULL)
def build():
    os.makedirs(OUT, exist_ok=True); items = []; rows = []
    rmap = {r[0]: r for r in ROUNDS}
    for iid, rd, src, name, concept, status, lines in ITEMS:
        fn = iid.replace('-', '_').lower() + '.webp'
        p = os.path.join(HERE, 'archive', src.split(':', 1)[1]) if (src or '').startswith('archive:') else (os.path.join(MK, 'img', '261-map-ping.webp') if src is None else f'{CACHE}/r{rd}/{src}')
        im = Image.open(p).convert('RGB'); w = 1500 if iid.endswith('-00') else 720; im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); im.save(f'{OUT}/{fn}', 'WEBP', quality=82)
        items.append(dict(f=fn, title=f'{iid} {name}', lines=lines, concept=f'{concept}（状态：{status}）', use=f'地图海报 261 设计草稿，第 {rd} 轮；复现与继续优化见 marketing/digest/proto/map_poster/README.md', demo=True))
        rows.append(f'| {iid} | {name} | `topics/map-poster-drafts/{fn}` | {("`" + rmap[rd][1] + ".py`") if rmap[rd][1] else "`posters/p261_map_ping.py`"} | {status} |')
    json.dump(dict(title='地图海报 261 · 设计草稿库', desc='「附近有局，随时开打。」8 轮设计草稿（真实 OSM 地图，演示数据）：编号 R<轮>-<序>，索引见 marketing/digest/proto/map_poster/README.md', items=items), open(f'{OUT}/topic.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    rtab = '\n'.join(f'| R{n} | {"`" + sc + ".py`" if sc else "`posters/p261_map_ping.py`"} | {d} | {fb} |' for n, sc, d, fb in ROUNDS)
    md = open(os.path.join(HERE, 'README.tpl.md'), encoding='utf-8').read().replace('{{ROUNDS}}', rtab).replace('{{ITEMS}}', '\n'.join(rows))
    open(os.path.join(HERE, 'README.md'), 'w', encoding='utf-8').write(md); print(len(items), 'items')
if __name__ == '__main__':
    if '--no-render' not in sys.argv: render()
    build()
