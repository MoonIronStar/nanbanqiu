// 提醒方式页不再露出「推送自检 / 最近的提醒去了哪」（11-24）：源码里不能再有这套页面代码（自愈用的 nbqPushDiag 在 0495，保留）
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n) };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0390-通知_v2.js'), 'utf8');
T('提醒方式页没有自检区块', !/nrDiag|推送自检|最近的提醒去了哪/.test(src));
T('接口层仍保留 nbqPushDiag（推送自愈用）', /async function nbqPushDiag/.test(fs.readFileSync(path.join(DIR, 'src/shared/script/0495-接口调用.js'), 'utf8')));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
