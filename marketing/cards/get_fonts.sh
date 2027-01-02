#!/usr/bin/env bash
# 信息图字体：思源黑体 SC 4 个字重 + Inter（静态 OTF，kit.py 按文件名找）。装过的跳过，Mac / Linux 通用。
set -e
if [ "$(uname)" = Darwin ]; then D=~/Library/Fonts; else D=~/.fonts; fi
mkdir -p "$D"
for w in Black Bold Medium Regular; do
  f="$D/NotoSansSC-${w}.otf"
  [ -s "$f" ] || curl -sSfL -o "$f" "https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/SubsetOTF/SC/NotoSansSC-${w}.otf"
done
if [ ! -s "$D/InterDisplay-Black.otf" ]; then
  t=$(mktemp -d); curl -sSfL -o "$t/i.zip" https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip
  unzip -q -j -o "$t/i.zip" 'extras/otf/InterDisplay-Bold.otf' 'extras/otf/InterDisplay-Black.otf' \
    'extras/otf/Inter-SemiBold.otf' 'extras/otf/Inter-Medium.otf' -d "$D"
fi
echo "字体好了：$D"
