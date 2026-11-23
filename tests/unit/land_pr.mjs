// land_pr.sh 旗标与「只检查不合并」（11-24 逃逸：land_pr.sh <N> --check 旗标被忽略、全绿就真合并了）
// 覆盖：未知旗标 / 缺 PR 号 / 多个 PR 号 → 退出 2 · --dry 与 --check 同义被认 · 已合并的 PR 照旧「无事可做」· 脚本结构：--dry 分支在任何会改东西的命令之前，「将合并」首行在转 Ready / 推 / 合并之前
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x ? ' ' + JSON.stringify(x) : '')) };
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), SH = path.join(ROOT, 'tools/land_pr.sh');
const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'land_pr_'));
fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\necho "closed true false some-branch abc1234"\n', { mode: 0o755 });   // 假 gh：永远是「已合并」的 PR，不碰网络
const run = (...a) => spawnSync('bash', [SH, ...a], { encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH } });
const r1 = run('9', '--bogus'), r2 = run(), r3 = run('9', '10'), r4 = run('--bogus');
T('未知旗标 → 退出 2 并说明', r1.status === 2 && /不认识的旗标/.test(r1.stdout), r1.stdout);
T('只有旗标没有 PR 号 → 退出 2', r4.status === 2);
T('没给 PR 号 → 退出 2 并给用法', r2.status === 2 && /用法/.test(r2.stdout), r2.stdout);
T('两个 PR 号 → 退出 2', r3.status === 2 && /多余参数/.test(r3.stdout), r3.stdout);
for (const f of ['--dry', '--check']) { const r = run('9', f); T(`${f} 被认（已合并的 PR → 退出 0，无事可做）`, r.status === 0 && /已合并/.test(r.stdout), r.stdout + r.stderr) }
T('旗标可放在 PR 号前', run('--dry', '9').status === 0);
const src = fs.readFileSync(SH, 'utf8'), at = re => src.search(re);
const dry = at(/if \[ "\$DRY" = 1 \]/), hdr = at(/将合并 #\$N/), ready = at(/pr_state\.sh "\$N" ready/), push = at(/git push -q/), merge = at(/bash tools\/pr_merge\.sh "\$N"; rc/);
T('--dry 分支在转 Ready / 推 / 合并之前', dry > 0 && dry < ready && dry < push && dry < merge, { dry, ready, push, merge });
T('--dry 分支里只跑 pr_merge --check，不合并', /DRY" = 1 \]; then[\s\S]*?pr_merge\.sh "\$N" --check[\s\S]*?\nfi\n/.test(src) && !/DRY" = 1 \]; then[\s\S]*?\nfi\n/.exec(src)[0].match(/pr_state\.sh|git push|pr_merge\.sh "\$N";/));
T('「将合并」首行在转 Ready 之前、在 --dry 分支之后', hdr > dry && hdr < at(/pr_state\.sh "\$N" ready/), { dry, hdr, ready });
fs.rmSync(bin, { recursive: true, force: true });
console.log(`\nland_pr: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
