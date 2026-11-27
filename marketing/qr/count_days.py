"""把二维码的亮格数凑成指定天数（11-27，264 号「一格一天 = 365」）：
    python3 marketing/qr/count_days.py https://www.nanbanqiu.app/ 365
做法：对 version 3（29×29，非定位点亮格最接近 365）× 纠错 L/M × 8 种掩码 穷举，取亮格数最接近目标且 ≤ 目标的一组；
差几格就在「非功能区的浅格」里补几格——补格落在纠错能力之内（M 级可纠 13 个码字），ZXing 解码验证后再写进海报的 FLIPS。
结论：自然亮格数最多只有 360（URL 末尾带「/」、M 级、掩码 2），所以 365 要补 5 格；补格间距 ≥ 8 格、避开定位点 / 定时线 / 对齐块 / 格式区。"""
import sys, random, qrcode, zxingcpp, numpy as np
from qrcode import constants as C

url, target = sys.argv[1], int(sys.argv[2])
fin = lambda r, k, n: (r < 7 and k < 7) or (r < 7 and k >= n - 7) or (r >= n - 7 and k < 7)
best = None
for ec, en in ((C.ERROR_CORRECT_L, 'L'), (C.ERROR_CORRECT_M, 'M')):
    for mask in range(8):
        try:
            q = qrcode.QRCode(version=3, error_correction=ec, border=0, mask_pattern=mask); q.add_data(url); q.make(fit=False)
        except Exception:
            continue
        M = q.get_matrix(); n = len(M)
        d = sum(1 for r in range(n) for k in range(n) if M[r][k] and not fin(r, k, n))
        if d <= target and (best is None or d > best[0]):
            best = (d, en, mask, [row[:] for row in M])
d, en, mask, M = best; n = len(M)
print(f'自然亮格 {d}（纠错 {en}，掩码 {mask}），需要补 {target - d} 格')
func = lambda r, k: r == 6 or k == 6 or (r < 9 and k < 9) or (r < 9 and k >= n - 8) or (r >= n - 8 and k < 9) or (20 <= r <= 24 and 20 <= k <= 24)
cand = [(r, k) for r in range(n) for k in range(n) if not M[r][k] and not func(r, k)]
random.seed(target); random.shuffle(cand); flips = []
for rk in cand:
    if len(flips) == target - d: break
    if all(abs(rk[0] - a) + abs(rk[1] - b) >= 8 for a, b in flips): flips.append(rk)
for r, k in flips: M[r][k] = True
c = 10; img = np.full(((n + 8) * c,) * 2, 255, np.uint8)
for r in range(n):
    for k in range(n):
        if M[r][k]: img[(r + 4) * c:(r + 5) * c, (k + 4) * c:(k + 5) * c] = 0
print('FLIPS =', flips, '| 解码:', [x.text for x in zxingcpp.read_barcodes(img)])
