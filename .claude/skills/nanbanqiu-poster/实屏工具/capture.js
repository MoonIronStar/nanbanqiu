// 原型实屏截图。用法：NODE_PATH=~/.cache/nbq-tests/node_modules node capture.js <原型.html> <输出目录> <shots.json>
// shots.json：[{"name":"1_home","click":["[data-tab=grow]"],"fill":[".ci","示例句"],"top":[".pen",23],"js":"…"}]
// top=[选择器, 距屏顶 pt]：把该元素滚到离顶部这么远；js 在截图前执行（如打开弹层、给动画帧加 .seen）。
const {chromium}=require('playwright');const fs=require('fs');
const [,,html,out,cfg]=process.argv;const shots=JSON.parse(fs.readFileSync(cfg,'utf8'));
(async()=>{const b=await chromium.launch({channel:'chrome'});
for(const s of shots){const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,colorScheme:'light'});
 await p.goto('file://'+html);await p.waitForTimeout(800);
 await p.addStyleTag({content:'.demo{display:none!important}::-webkit-scrollbar{display:none}*{transition:none!important}'});
 for(const c of s.click||[]){await p.evaluate(q=>document.querySelector(q).click(),c);await p.waitForTimeout(400)}
 if(s.fill){await p.fill(s.fill[0],s.fill[1]);await p.evaluate(()=>document.activeElement.blur())}
 if(s.top)await p.evaluate(([q,o])=>{const e=document.querySelector(q);scrollTo(0,e.getBoundingClientRect().top+scrollY-o)},s.top);
 if(s.js)await p.evaluate(s.js);await p.waitForTimeout(600);
 await p.screenshot({path:`${out}/${s.name}.png`});await p.close();}
await b.close()})();
