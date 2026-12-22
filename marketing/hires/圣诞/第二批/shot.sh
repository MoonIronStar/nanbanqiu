#!/bin/bash
cd "$(dirname "$0")"
names=(x 夏天的圣诞 灯还亮着 南半球的圣诞 辛苦了 一盏灯等你 带一点雪给你)
for i in "$@"; do
 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=1080,1440 --virtual-time-budget=20000 --screenshot="$PWD/$i-${names[$i]}.png" "file://$PWD/p$i.html" >/dev/null 2>&1
 sips -Z 960 -s format jpeg -s formatOptions 72 "$i-${names[$i]}.png" --out "$i-${names[$i]}-看.jpg" >/dev/null && echo ok $i
done
