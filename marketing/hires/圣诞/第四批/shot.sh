#!/bin/bash
cd "$(dirname "$0")"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=1080,1440 --virtual-time-budget=30000 --screenshot="$PWD/来了就好.png" "file://$PWD/p.html" >/dev/null 2>&1
sips -Z 1200 -s format jpeg -s formatOptions 62 来了就好.png --out 来了就好-看.jpg >/dev/null; ls -l 来了就好-看.jpg
