"""二维码海报出图后的扫码自检（11-27，264 号踩坑后补）：
    python3 marketing/qr/verify_scan.py marketing/img/264-scan-card.webp [--normal]
默认按「反色码」（浅点深底）测：原尺寸 / 720 / 360 / 手机拍屏（480 宽 + 轻微模糊）四档，ZXing 解码。
--normal：正常极性（深点浅底）。依赖：pip install zxing-cpp pillow。
注意：OpenCV 的 QRCodeDetector 对反色 / 渐变码很弱，别拿它当唯一判据；ZXing 通过 ≠ 所有扫码器都通过，
反色码只有微信 / iPhone 相机等一部分扫码器认——真机实扫仍是必须的最后一步。"""
import sys
import zxingcpp
from PIL import Image, ImageFilter, ImageOps

path = sys.argv[1]
normal = '--normal' in sys.argv
im = Image.open(path).convert('RGB')
W, H = im.size


def rs(w):
    return im.resize((w, round(H * w / W)), Image.LANCZOS)


cases = [('原尺寸', im), ('720 宽', rs(720)), ('360 宽', rs(360)), ('手机拍屏', rs(480).filter(ImageFilter.GaussianBlur(1.1)))]
ok = True
for name, i in cases:
    g = i.convert('L') if normal else ImageOps.invert(i.convert('L'))
    txt = [r.text for r in zxingcpp.read_barcodes(g)]
    ok &= bool(txt)
    print(f'{name:6s}', txt or '✗ 读不出')
sys.exit(0 if ok else 1)
