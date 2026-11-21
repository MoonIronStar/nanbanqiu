"""海报资产库（#518 第 1 步）：场景 / 道具 / 文字块 = 带锚点的函数。定稿即冻结，要改就加 _v2，不动旧的。
@asset(名, **锚点)：锚点（地面线 ground_y、光源 light、安全区 safe 等）供配置层对位用，见 anchors()。
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REG = {}


def asset(name, **anchors):
    def deco(fn):
        fn.anchors = anchors; REG[name] = fn; return fn
    return deco


def anchors(name):
    return REG[name].anchors


from . import scenes, props, text  # noqa: E402,F401  注册
