"""针孔相机：世界坐标 x 右、y 前、z 上（米）。pixel ↔ 射线，地面求交，点投影。"""
import numpy as np


class Cam:
    def __init__(s, w, h, pos, pitch_deg, fov_deg, yaw_deg=0., cy=None):
        s.w, s.h = w, h
        s.pos = np.array(pos, np.float64)
        s.th = np.radians(pitch_deg); s.yaw = np.radians(yaw_deg)
        s.f = (w / 2) / np.tan(np.radians(fov_deg) / 2)
        s.cy = h / 2 if cy is None else cy
        ct, st, cyw, syw = np.cos(s.th), np.sin(s.th), np.cos(s.yaw), np.sin(s.yaw)
        fwd = np.array([syw * ct, cyw * ct, st])
        right = np.array([cyw, -syw, 0.])
        up = np.cross(right, fwd)
        s.R = np.stack([right, up, fwd])        # 行：相机基

    def rays(s):
        py, px = np.mgrid[0:s.h, 0:s.w].astype(np.float32)
        a = (px + .5 - s.w / 2) / s.f; b = -(py + .5 - s.cy) / s.f
        d = a[..., None] * s.R[0] + b[..., None] * s.R[1] + s.R[2]
        return d.astype(np.float32)

    def floor(s, d, zf=0.):
        with np.errstate(divide='ignore', invalid='ignore'):
            t = np.where(d[..., 2] < 0, (zf - s.pos[2]) / d[..., 2], np.inf)
        return s.pos[0] + t * d[..., 0], s.pos[1] + t * d[..., 1], t

    def plane_y(s, d, y0):
        """竖直平面 y=y0 的交点：返回 (x, z, t)。"""
        with np.errstate(divide='ignore', invalid='ignore'):
            t = np.where(d[..., 1] > 1e-6, (y0 - s.pos[1]) / d[..., 1], np.inf)
        return s.pos[0] + t * d[..., 0], s.pos[2] + t * d[..., 2], t

    def proj(s, p):
        v = np.asarray(p, np.float64) - s.pos
        c = s.R @ v
        return s.w / 2 + s.f * c[0] / c[2], s.cy - s.f * c[1] / c[2], c[2]
