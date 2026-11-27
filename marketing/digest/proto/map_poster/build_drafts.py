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
 (8, 'r8_ball_colorways', '球版八种配色（鼠尾草、纸本米最克制，红土最有冲击力）', '选定鼠尾草；三种窗口（球 / 拍 / 大地）都要，细节要到位'),
 (9, '@marketing/mapkit.py', '定稿精修：球 / 拍 / 大地三窗口落成正式 261 / 262 / 263（引擎 mapkit，手工迭代稿，无独立脚本）', '球拍别画蛋形、按参考图（大圆头、短拍喉、短握把、稀疏拍线）；轮廓要清楚；大地要向右上延伸、渐隐、不被一刀切；「图没问题，合并吧」'),
]
# 图：(编号, 轮, 源文件名(脚本输出), 名称, 画面说明, 状态)
R9 = lambda i, n, c, s, src: (f'R9-{i}', 9, src, n, c, s, L)
ITEMS = [
 ('R0-01', 0, 'archive:r0_01_old261.webp', '261 现行版 · 红土方板地图', '红土底、奶油路网与海湾、荧光球场闪动、一处「周六 08:00 · 缺 2 位」、句号是球。', '现行（待换新方向）', L),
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
ITEMS += [
 R9('00', '总览（上：精修前 / 下：定稿 261 262 263）', '三窗口精修前后对比。', '当前主线', 'archive:r9_sheet.jpg'),
 R9('01', '球 · 精修前基线', '标题 58 号，窗外有杂乱涟漪圈，球缝是圆弧宽带，底部有一条未铺满的色带。', '被取代', 'archive:r9_base_ball.jpg'),
 R9('02', '拍 · 精修前基线', '椭圆拍头 + 粗糙拍喉 + 无细节握把，窗外涟漪圈杂乱。所有者：「拍子形状不逼真」。', '被取代', 'archive:r9_base_racket.jpg'),
 R9('03', '大地 · 精修前基线', '地图在地平线处被一刀切断。所有者：「被一根线切断」。', '被取代', 'archive:r9_base_ground.jpg'),
 R9('04', '拍 · 蛋形拍头 v1', '上宽下窄的蛋形拍头、开口拍喉。所有者：「不要蛋形，用原来的圆形」。', '已否决（蛋形）', 'archive:r9_racket_egg1.jpg'),
 R9('05', '拍 · 蛋形拍头 v2', '蛋形调整，拍喉收窄、整体放大。同样因蛋形被否决，但拍喉 / 护框 / 穿线孔的做法被后续沿用。', '已否决（蛋形）', 'archive:r9_racket_egg2.jpg'),
 R9('06', '拍 · 圆形拍头首版', '回到圆形拍头，保留新拍喉、拍线 16×19、穿线孔、顶部深色护框。', '被取代', 'archive:r9_racket_round1.jpg'),
 R9('07', '拍 · 握把半边丢失（bug）', '握把只画出右半边：clipPath id 与雾化地图的 rg 重名。已修，记入经验教训。', '被取代（含 bug）', 'archive:r9_racket_bughandle.jpg'),
 R9('08', '拍 · 握把细节版', '修好重名后：深色缠带斜纹、八角中脊线、顶部收口胶带、尾端护帽；外轮廓深色线。所有者：「比例和拍柄细节一定要到位，轮廓要清楚」。', '被取代', 'archive:r9_racket_handle.jpg'),
 R9('09', '拍 · 参考图版（定稿）', '按所有者给的 Adobe Stock 线稿图：大圆头、短拍喉（闭合三角）、短握把、稀疏 6×7 粗拍线；窗内道路调淡以便拍线分明。', '定稿（262）', 'archive:r9_racket_icon.jpg'),
 R9('10', '大地 · 加版权落款', '加 © OpenStreetMap 落款，地图仍在地平线被切断。', '被取代', 'archive:r9_ground_credit.jpg'),
 R9('11', '大地 · 首版渐隐', '蒙版渐变让大地在地平线处虚化，不再有切线，但仍只到画面中部。', '被取代', 'archive:r9_ground_fade.jpg'),
 R9('12', '大地 · 向右上延伸', '放缓透视（b 0.0009→0.0006），地图延伸到标题右侧；顶部仍残留一条横边。', '被取代', 'archive:r9_ground_extend.jpg'),
 R9('13', '大地 · 双层蒙版（定稿）', '对角蒙版（左下实 → 右上透明）× 顶部竖向蒙版，横边消失，地图自然伸向右上。', '定稿（263）', 'archive:r9_ground_final.jpg'),
 R9('F1', '正式 261 · 球窗口 · 鼠尾草', '定稿海报：球窗口、窗外雾化、半透明双瓣球缝、一处标注。', '正式上线（261）', 'img:261-map-ping.webp'),
 R9('F2', '正式 262 · 球拍窗口 · 鼠尾草', '定稿海报：参考图版球拍。', '正式上线（262）', 'img:262-map-racket.webp'),
 R9('F3', '正式 263 · 大地 · 玉绿', '定稿海报：大地向右上渐隐。', '正式上线（263）', 'img:263-map-ground.webp'),
]
SLUG = {'00': 'overview'}
def _src(sc): return '`posters/p261_map_ping.py`' if not sc else ('`' + sc[1:] + '`' if sc.startswith('@') else f'`{sc}.py`')
def render():
    shutil.rmtree(CACHE, ignore_errors=True)
    for n, sc, *_ in ROUNDS:
        if sc and not sc.startswith('@'): os.makedirs(f'{CACHE}/r{n}'); subprocess.check_call([sys.executable, os.path.join(HERE, sc + '.py'), f'{CACHE}/r{n}'], stdout=subprocess.DEVNULL)
def build():
    os.makedirs(OUT, exist_ok=True); items = []; rows = []
    rmap = {r[0]: r for r in ROUNDS}
    for iid, rd, src, name, concept, status, lines in ITEMS:
        fn = iid.replace('-', '_').lower() + '.webp'
        p = os.path.join(HERE, 'archive', src.split(':', 1)[1]) if (src or '').startswith('archive:') else os.path.join(MK, 'img', src.split(':', 1)[1]) if (src or '').startswith('img:') else (os.path.join(MK, 'img', '261-map-ping.webp') if src is None else f'{CACHE}/r{rd}/{src}')
        im = Image.open(p).convert('RGB'); w = 1500 if iid.endswith('-00') else 720; im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); im.save(f'{OUT}/{fn}', 'WEBP', quality=82)
        items.append(dict(f=fn, title=f'{iid} {name}', lines=lines, concept=f'{concept}（状态：{status}）', use=f'地图海报 261 设计草稿，第 {rd} 轮；复现与继续优化见 marketing/digest/proto/map_poster/README.md', demo=True))
        rows.append(f'| {iid} | {name} | `topics/map-poster-drafts/{fn}` | {_src(rmap[rd][1])} | {status} |')
    json.dump(dict(title='地图海报 261 · 设计草稿库', desc='「附近有局，随时开打。」9 轮设计草稿（真实 OSM 地图，演示数据）：编号 R<轮>-<序>，索引见 marketing/digest/proto/map_poster/README.md', items=items), open(f'{OUT}/topic.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    rtab = '\n'.join(f'| R{n} | {_src(sc)} | {d} | {fb} |' for n, sc, d, fb in ROUNDS)
    md = open(os.path.join(HERE, 'README.tpl.md'), encoding='utf-8').read().replace('{{ROUNDS}}', rtab).replace('{{ITEMS}}', '\n'.join(rows))
    open(os.path.join(HERE, 'README.md'), 'w', encoding='utf-8').write(md); print(len(items), 'items')
if __name__ == '__main__':
    if '--no-render' not in sys.argv: render()
    build()
