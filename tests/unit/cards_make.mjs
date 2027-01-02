// 信息图卡片工具（marketing/cards，信息图卡片流程.md）：示例内容自查全绿；坏内容被自查拦下（退出码 1、说清哪张哪里）。
//   缺 Pillow / pyyaml / 字体（CI 没装 Inter）时跳过，不算失败。
import { spawnSync } from 'child_process'; import { mkdtempSync, writeFileSync } from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAKE = path.join(ROOT, 'marketing', 'cards', 'make.py');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 400) : '')) };
const run = (file, ...a) => spawnSync('python3', [MAKE, file, '--check', ...a], { cwd: ROOT, encoding: 'utf8' });
const ok = run(path.join(ROOT, 'marketing/cards/content/ao-guide-2.yaml'), '--today', '2026-12-30');
const miss = /缺字体|缺 Pillow|缺 pyyaml/.exec((ok.stderr || '') + (ok.stdout || ''));
if (miss) console.log('SKIP 信息图自查（本机' + miss[0] + '）');
else {
  T('示例内容自查 0 错 0 提醒、退出码 0', ok.status === 0 && /自查：0 错，0 提醒/.test(ok.stdout), ok.stdout + ok.stderr);
  const stale = run(path.join(ROOT, 'marketing/cards/content/ao-guide-2.yaml'), '--today', '2027-01-09');
  T('核对日期过 3 天只提醒、不拦', stale.status === 0 && /出图当天再核/.test(stale.stdout), stale.stdout);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cards-'));
  const bad = path.join(dir, 'bad.json');
  writeFileSync(bad, JSON.stringify({ series: '测试', unofficial: true, pages: [
    { title: '这个标题实在太长了一定会出界的吧', blocks: [{ note: '打造一站式体验' }] },
    { title: '太满', blocks: [{ cards: [['一', '一'], ['二', '二'], ['三', '三'], ['四', '四'], ['五', '五']] }], tip: '小贴士' }] }));
  const r = run(bad);
  const want = ['没写 checked', '01 出界', '01 没有来源行', '营销腔「打造」', '02 内容太长', '02 末张建议写「以官网为准」'];
  T('坏内容退出码 1', r.status === 1, r.stdout + r.stderr);
  for (const w of want) T('坏内容报：' + w, r.stdout.includes(w), r.stdout);
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
