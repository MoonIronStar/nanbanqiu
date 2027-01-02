// 「留个时间」的界面文案标准（12-25 用户提出）：一句只说一件事（发生了什么 / 能做什么），书面、平实；
// 不安慰、不自我解释（「很正常」「要点运气」），不用口语（「碰上了」「聊一句」「马上知道」）。
// 12-28 起功能名叫「随缘约球」，语气要有期待感（共同所有者决定）。查界面脚本、推送文字和本功能的开通知提示。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');   // 注释里讲规则可以用口语
const SRC = [...['0624-留个时间_数据', '0625-留个时间_页面', '0626-留个时间_接线', '0628-留个时间_邀请接线'].map(n => [n, bare(read(`src/shared/script/${n}.js`))]),
  ['推送引导（留个时间）', bare(read('src/shared/script/0496-推送引导.js')).split('\n').filter(l => /PN_AVAIL_SUB=|avail:\[/.test(l)).join('\n').replace(/game:\[[^\]]*\],invite:\[[^\]]*\],|,applied:\[[^\]]*\]/g, '')],
  ['推送文字', bare(read('server/notify/rules.mjs')).split('\n').filter(l => /avail/.test(l)).map(l => l.replace(/soon: \[.*$/, '')).join('\n')]];
const BAD = ['很正常', '运气', '碰到', '碰上', '聊一', '去聊\'', '马上知道', '不想自己', '点开看看', '帮你', '好的'];
let ok = 0, bad = 0;
for (const [name, s] of SRC) for (const w of BAD) { const l = s.split('\n').find(x => x.includes(w)); if (l) { bad++; console.log(`FAIL ${name} 出现「${w.replace("'", '')}」：${l.trim().slice(Math.max(0, l.trim().indexOf(w) - 40), l.trim().indexOf(w) + 30)}`) } else ok++ }
// 例外只此一处：空日卡邀请末尾的「没有也不打扰」（定稿 12-29），别处不许再解释「没有结果会怎样」
const all = SRC.map(x => x[1]).join('\n');
if (all.split('没有也不打扰').length === 2) ok++; else { bad++; console.log('FAIL 「没有也不打扰」应当只在空日卡出现一次') }
console.log(`avail_copy: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
