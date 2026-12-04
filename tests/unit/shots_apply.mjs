// ci_wait.sh --shots（截图基准一步更新）：只换同名基准；同一轮还有别的失败项就一张都不换；重跑通过的以重跑为准。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n) };
const put = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s) };
const run = rounds => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-shots-')), repo = path.join(d, 'repo'), rep = path.join(d, 'rep');
  for (const f of ['tools/ci_wait.sh', 'tools/lib/repo.mjs']) put(path.join(repo, f), fs.readFileSync(path.join(ROOT, f)));
  put(path.join(repo, 'tests/visual/baseline/a.png'), 'old');
  rounds.forEach((bad, i) => put(path.join(rep, 'reports-1-0', `t${i}`, 'results.json'), JSON.stringify({ results: bad.map(id => ({ id, ok: false })) })));
  put(path.join(rep, 'reports-1-0/visual/a.新.png'), 'new'); put(path.join(rep, 'reports-1-0/visual/x.新.png'), 'new');
  let code = 0; try { execFileSync('bash', [path.join(repo, 'tools/ci_wait.sh'), '--shots', '--from=' + rep], { stdio: 'pipe' }) } catch (e) { code = e.status }
  const r = { code, a: fs.readFileSync(path.join(repo, 'tests/visual/baseline/a.png'), 'utf8'), x: fs.existsSync(path.join(repo, 'tests/visual/baseline/x.png')) };
  fs.rmSync(d, { recursive: true, force: true }); return r;
};
let r = run([['visual/shots']]);
T('同名基准换成新图', r.code === 0 && r.a === 'new');
T('没有基准的图不新增', !r.x);
r = run([['visual/shots', 'frontend/card_layout']]);
T('还有别的失败项就不换', r.code === 1 && r.a === 'old');
r = run([['visual/shots', 'frontend/flaky'], ['visual/shots']]);
T('重跑通过的项不挡', r.code === 0 && r.a === 'new');
r = run([['visual/shots'], []]);
T('截图重跑通过了就不换', r.code === 1 && r.a === 'old');
console.log(`shots_apply: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
