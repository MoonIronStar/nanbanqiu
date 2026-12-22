#!/bin/bash
cd "$(dirname "$0")"
for i in "$@"; do case $i in a) n=聊赠一枝夏;; b) n=一束夏天;; c) n=夏天很长;; d) n=窗里的圣诞;; e) n=一棵树;; esac
 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=1080,1440 --virtual-time-budget=30000 --screenshot="$PWD/$n.png" "file://$PWD/$i.html" >/dev/null 2>&1
 sips -Z 960 -s format jpeg -s formatOptions 65 $n.png --out $n-看.jpg >/dev/null; ls -l $n-看.jpg
done
