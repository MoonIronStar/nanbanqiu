# 二维码 / 海报落款样式

官网 https://www.banbanqiu.app 的二维码与海报落款。生成：`gen_qr.py`（独立二维码）、`gen_cards.py`（海报卡）、`../footer_qr.py`（海报落款）。依赖 `qrcode`、Pillow、playwright；验证用 `opencv-contrib-python-headless` 的微信解码器。

## 「邀球角标」（所有者定名，样式 C）
海报**右上角**一枚透明底二维码，**不加底板**，码点颜色随海报底色取奶白（深底）/ 深绿（浅底），贴合画面；码正下方一行小字「● 一起打网球」（左边一颗荧光黄绿点，不用 🎾 表情）。海报底部原落款不动。

- 生成：`python3 marketing/footer_qr.py <海报号…> --top`
- 参数：码 128px，右、上边距 58px；亮度阈值 150 决定码色。
- 预览图：`落款样式C-右上角_*`。

其他样式（备选）：A 右下角（logo 居中 + 码右下）、B 并排居中（logo 与码左右并排），加 `--noplate [--corner]`，预览见 `落款样式A/B-*`。

注意：反色（浅码点落在深底）个别老扫码软件可能认不出，印刷用深绿码点版。

**15 号雷达的变体（11-26）**：底部居中落款，logo 在左、码在右（码 116px，上下居中对齐），码色 `#B5D3BF`，码下「扫码加入球局」与码同宽（`textLength`）；写法见 `posters/p15_radar.py`，没抽进 `footer_qr.py`（还只有这一张用）。
**⚠ 链接待确认**：`footer_qr.py` / `gen_qr.py` / `gen_cards.py` 里编的是 `www.banbanqiu.app`，仓库其余处的正式域名都是 `nanbanqiu.app`，疑似打错；确认前别拿带码的图对外发（owner_todos `qr-url-nanbanqiu`）。
