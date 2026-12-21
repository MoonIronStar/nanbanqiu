"""把一张俯视地图贴到「地面 + 立起来的墙」上，用针孔相机渲染（numpy 光线求交）。
地面 z=0（y<Dw），墙 y=Dw（z>=0）。纹理坐标：x → tx0 + x；地面 ty = ty_fold + (Dw - y)；墙 ty = ty_fold - z。"""
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
_MK = _os.path.dirname(_HERE)
_os.makedirs('/tmp/twm', exist_ok=True)

import numpy as np
from scipy import ndimage as ndi


def render(tex, out_w, out_h, cam_h, Dw, pitch_deg, f, ty_fold, tx0=None, cy=None, wall=True, floor_dark=.9, fold_ao=60, floor_map=None):
    th = np.radians(pitch_deg)
    if tx0 is None: tx0 = tex.shape[1] / 2
    if cy is None: cy = out_h / 2
    py, px = np.mgrid[0:out_h, 0:out_w].astype(np.float32)
    a = (px - out_w / 2) / f; b = -(py - cy) / f
    # 相机坐标 → 世界：forward=(0,cos,-sin) up=(0,sin,cos) right=(1,0,0)
    dx = a
    dy = np.cos(th) + b * np.sin(th)
    dz = -np.sin(th) + b * np.cos(th)
    with np.errstate(divide='ignore', invalid='ignore'):
        tf = np.where(dz < 0, -cam_h / dz, np.inf)
    yf = tf * dy
    hit_floor = (dz < 0) & ((yf < Dw) | (not wall))
    with np.errstate(divide='ignore', invalid='ignore'):
        tw = np.where(dy > 0, Dw / dy, np.inf)
    zw = cam_h + tw * dz
    hit_wall = (~hit_floor) & wall & (dy > 0) & (zw >= 0)
    t = np.where(hit_floor, tf, tw)
    X = t * dx
    TX = tx0 + X
    dfl = (Dw - yf) if floor_map is None else floor_map(np.clip(Dw - yf, 0, None))
    TY = np.where(hit_floor, ty_fold + dfl, ty_fold - zw)
    TY = np.where(hit_floor | hit_wall, TY, 0)
    out = np.zeros((out_h, out_w, 3), np.float32)
    for c in range(3):
        out[..., c] = ndi.map_coordinates(tex[..., c].astype(np.float32), [TY, TX], order=1, mode='nearest')
    shade = np.where(hit_floor, floor_dark, 1.0)
    if wall:
        # 墙脚的接触阴影（地面上靠近墙的地方）
        ao = np.exp(-np.clip(Dw - yf, 0, None) / fold_ao) * hit_floor
        shade = shade * (1 - .42 * ao)
    out *= shade[..., None]
    return out, dict(hit_floor=hit_floor, hit_wall=hit_wall, TX=TX, TY=TY, X=X, yf=yf, zw=zw)


def project(x, y, z, out_w, out_h, cam_h, pitch_deg, f, cy=None):
    """世界点 → 屏幕（给矢量元素定位用）。"""
    th = np.radians(pitch_deg)
    if cy is None: cy = out_h / 2
    rx, ry, rz = x, y, z - cam_h
    zc = ry * np.cos(th) - rz * np.sin(th)        # 沿 forward
    yc = ry * np.sin(th) + rz * np.cos(th)        # 沿 up
    return out_w / 2 + f * rx / zc, cy - f * yc / zc, zc
