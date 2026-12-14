#!/usr/bin/env bash
# 每日球局海报出图环境（marketing/digest/render.py）：只装缺的，重复跑没问题。
#   bash marketing/digest/setup.sh          装 / 补齐
#   bash marketing/digest/setup.sh --check  只检查，不装（缺什么列出来，退出码 1）
# 装到 ~/.cache/nbq-digest（Python 包、霞鹜文楷），系统字体和 OCR 用 apt。来历：11-08 会话每个新容器都重摸一遍（ADR 0018）。
set -u
C="${NBQ_DIGEST_HOME:-$HOME/.cache/nbq-digest}"; CHECK=${1:-}; miss=()
has_font() { fc-list | grep -qi "$1"; }
py() { PYTHONPATH="$C/pylib" python3 -c "import $1" 2>/dev/null; }
has_font 'Noto Serif CJK SC' || miss+=(apt:fonts-noto-cjk)
has_font 'Inter' || miss+=(apt:fonts-inter)
command -v tesseract >/dev/null && tesseract --list-langs 2>/dev/null | grep -qx chi_sim || miss+=(apt:tesseract-ocr apt:tesseract-ocr-chi-sim)
for m in playwright segno zxingcpp PIL; do py $m || miss+=(pip:$m); done
[ -f "$C/fonts/lxgw/package/lxgwwenkai-bold.css" ] || miss+=(font:lxgw)
if [ ${#miss[@]} -eq 0 ]; then echo "每日球局出图环境：齐全（${C}）"; exit 0; fi
echo "缺：${miss[*]}"; [ "$CHECK" = --check ] && exit 1
apts=$(printf '%s\n' "${miss[@]}" | sed -n 's/^apt://p' | tr '\n' ' ')
[ -n "$apts" ] && { apt-get install -y -q $apts >/dev/null 2>&1 || { apt-get update -q >/dev/null 2>&1; apt-get install -y -q $apts >/dev/null; }; }
pips=$(printf '%s\n' "${miss[@]}" | sed -n 's/^pip://p' | sed 's/^zxingcpp$/zxing-cpp/; s/^PIL$/Pillow/' | tr '\n' ' ')
[ -n "$pips" ] && pip install -q --target "$C/pylib" $pips 2>&1 | grep -v WARNING
if printf '%s\n' "${miss[@]}" | grep -q '^font:lxgw$'; then
  mkdir -p "$C/fonts/lxgw" && (cd "$C/fonts" && npm pack lxgw-wenkai-webfont@1.7.0 --silent >/dev/null && tar xzf lxgw-wenkai-webfont-1.7.0.tgz -C lxgw && rm -f lxgw-wenkai-webfont-1.7.0.tgz)
fi
exec bash "$0" --check
