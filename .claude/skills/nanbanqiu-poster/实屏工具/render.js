// 批量出海报：node render.js <poster.html> <输出目录> <张数> [版式…]，例：node render.js poster.html out 5 '' b d
const {chromium}=require('playwright');(async()=>{const [,,file,out,n,...vs]=process.argv;const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1080,height:1440}});
for(const v of (vs.length?vs:[''])) for(let i=1;i<=+n;i++){await p.goto(`file://${file}?p=${i}&v=${v}`);await p.waitForTimeout(600);await p.screenshot({path:`${out}/海报${v?'_'+v:''}_${i}.png`});}
await b.close()})();
