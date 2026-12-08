#!/bin/bash
# 把几张海报拼成一条 JPG 供 AI 一次看完（别 Read 原图）：bash strip.sh 输出.jpg a.png b.png …
out=$1; shift; t=$(mktemp -d); h=$t/s.html
echo "<body style='margin:0;background:#666;display:flex;gap:8px'>" > $h
for f in "$@"; do echo "<img src='$(cd "$(dirname "$f")";pwd)/$(basename "$f")' style='width:392px'>" >> $h; done
cat > $t/s.js <<'JS'
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({channel:'chrome'});const p=await b.newPage({viewport:{width:2000,height:523}});await p.goto('file://'+process.argv[2]);await p.waitForTimeout(600);await p.screenshot({path:process.argv[3]});await b.close()})();
JS
NODE_PATH=~/.cache/nbq-tests/node_modules node $t/s.js $h $t/s.png && sips -s format jpeg $t/s.png --out "$out" >/dev/null && echo "$out"
