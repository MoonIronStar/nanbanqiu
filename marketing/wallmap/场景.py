"""3D 墨尔本：直接打开存好的场景换机位出图，不用重新建模（约 20 秒一张小图）。
场景 素材/墨尔本3D.blend 由 p8_雅拉江山.py far --save=... 导出：真实路网 / 河 / 地形 / 18 处球场 / 逐栋地标，贴图已打包。
坐标：原点在市中心附近，x 向东、y 向北、z 向上，单位公里；城外按 1:5 收进来，楼高夸张 2.75 倍。雾按离镜头 4~16 公里算，机位太近会没雾。
跑：python3 -B 场景.py 输出.png [宽 540] [采样 12] [--cam=x,y,z] [--at=x,y,z] [--lens=41] [--size=宽比高，如 16:9]
海报机位（默认）：--cam=-3.45,-1.0,2.35 --at=2,.02,.85 --lens=41。画面要署名：地图 © OpenStreetMap contributors；地形 Terrain Tiles, © Geoscience Australia"""
import os, sys
import bpy
from mathutils import Vector
A = [a for a in sys.argv[1:] if not a.startswith('--')]; K = dict(a[2:].split('=') for a in sys.argv[1:] if a.startswith('--')); V = lambda k, d: Vector([float(v) for v in K.get(k, d).split(',')])
bpy.ops.wm.open_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), '素材', '墨尔本3D.blend')); sc = bpy.context.scene; c = sc.camera
if 'cam' in K or 'at' in K: c.location = V('cam', '-3.45,-1.0,2.35'); c.rotation_euler = (V('at', '2,.02,.85') - c.location).to_track_quat('-Z', 'Y').to_euler()
if 'lens' in K: c.data.lens = float(K['lens'])
W = int(A[1]) if len(A) > 1 else 540; a, b = map(float, K.get('size', '4:5').split(':')); r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = W, round(W * b / a), 100
sc.cycles.device = 'CPU'; sc.cycles.samples = int(A[2]) if len(A) > 2 else 12; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.filepath = os.path.abspath(A[0]); bpy.ops.render.render(write_still=True)
