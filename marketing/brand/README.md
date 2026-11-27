# marketing/brand：标志规范 v1.0 入库

来源：claude.ai 页面 `HsgcFhsvmiunzDJ6CM9LMH`（11-10）。几何、比例、字形都从页面数据重建，与页面里的横式 / 竖式 / 签名式 SVG 变换完全一致（符号平移与缩放逐项相同）。

- `logo.py`：`mark()` 符号、`horizontal()` 横式、`stacked()` 竖式、`signature()` 签名式、`avatar()` 头像（竖式居中，占宽 52%）。`python3 marketing/brand/logo.py [输出目录]` 出 5 个 SVG。
- `glyphs.json`：「南伴球」与英文 NANBANQIU 的转曲字形（字身 1000，y 向上）。
- 几何：大球 r₁26 (40,40)、小球 r₂16.5 (67,66)、留白环 3.2、球缝 −22° / +28°、线宽 .14r，平涂单色。
- 竖式不含英文行（页面里的竖式带英文，字形已存，需要时再加）。守卫：`tests/unit/brand_logo.mjs`。
