// local-tests 工作流基线：matrix 启动有先后，必须都固定在同一 main SHA，避免改动集/分片随 main 漂移。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import vm from 'node:vm';
import { cleanGitEnv } from '../lib/git_env.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/local-tests.yml'), 'utf8');
let pass = 0, fail = 0;
const T = (name, ok, detail) => { ok ? pass++ : fail++; if (!ok) console.log(`FAIL ${name}${detail === undefined ? '' : ' ' + JSON.stringify(detail)}`) };

function stepScript(name) {
  const marker = `      - name: ${name}\n`, start = workflow.indexOf(marker);
  if (start < 0) return '';
  const rest = workflow.slice(start + marker.length), next = rest.search(/\n      - (?:name|uses|id):/);
  const step = next < 0 ? rest : rest.slice(0, next);
  const run = step.match(/        run: \|\n((?:          .*\n)+)/);
  return run ? run[1].split('\n').filter(Boolean).map(line => line.slice(10)).join('\n') : '';
}

const resolveScript = stepScript('Resolve main test baseline');
const pinScript = stepScript('Pin shared main test baseline');
const baselineStart = workflow.indexOf('\n  baseline:');
const localStart = workflow.indexOf('\n  local:');
const baselineJob = workflow.slice(baselineStart, localStart);
const localJob = workflow.slice(localStart);
T('matrix waits for one baseline output and injects it into every shard', /needs: baseline/.test(localJob) && /BASE_SHA: \$\{\{ needs\.baseline\.outputs\.sha \}\}/.test(localJob));
T('baseline resolver reads main once and validates a full commit SHA', /commits\/main/.test(resolveScript) && /\{40\}/.test(resolveScript) && /GITHUB_OUTPUT/.test(resolveScript));
T('each runner pins origin/main before running the changed selection', /cat-file -e "\$BASE_SHA\^\{commit\}"/.test(pinScript) && /update-ref refs\/remotes\/origin\/main "\$BASE_SHA"/.test(pinScript) && /--changed=origin\/main --shard="\$SHARD"/.test(localJob));
const groupMatch = workflow.match(/^\s+group: local-tests-\$\{\{ (.+) \}\}$/m);
const cancelMatch = workflow.match(/^\s+cancel-in-progress: \$\{\{ (.+) \}\}$/m);
const format = (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a[i]);
const groupFor = inputs => 'local-tests-' + vm.runInNewContext(groupMatch?.[1] || "''", { inputs, format });
const cancels = inputs => vm.runInNewContext(cancelMatch?.[1] || 'false', { inputs });
const I = (pr, sha, grep = '', only = '') => ({ pr, sha, grep, only });
T('no-PR same-filter bisect requests share one group across SHAs and never cancel', !!groupMatch && !!cancelMatch && groupFor(I('', 'a', 'r69')) === groupFor(I('', 'b', 'r69')) && !cancels(I('', 'a', 'r69')));
T('same-PR different grep/only diagnostics get separate groups (no cross-cancel)', groupFor(I('10', 'a', 'r69')) !== groupFor(I('10', 'a', 'r70')) && groupFor(I('10', 'a', 'r69')) !== groupFor(I('10', 'a', '', 'unit')) && groupFor(I('', 'a', 'r69')) !== groupFor(I('', 'a', 'r70')));
T('same-PR same-filter newer head replaces older run', groupFor(I('10', 'a', 'r69')) === groupFor(I('10', 'b', 'r69')) && cancels(I('10', 'a', 'r69')));
T('PR full vs selected and different PRs stay isolated; full never cancelled by selected', groupFor(I('10', 'a')) !== groupFor(I('10', 'a', 'r69')) && groupFor(I('10', 'a')) !== groupFor(I('11', 'a')) && cancels(I('10', 'a')));
T('no-PR full runs stay SHA-keyed; same-SHA duplicate cancels as before', groupFor(I('', 'a')) !== groupFor(I('', 'b')) && cancels(I('', 'a')));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-local-tests-base-'));
const repo = path.join(tmp, 'repo'), bin = path.join(tmp, 'bin'), output = path.join(tmp, 'output');
const gitEnv = { ...cleanGitEnv(), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.invalid' };
const git = (...args) => {
  const result = spawnSync('git', args, { cwd: repo, env: gitEnv, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
};
const write = (file, text) => { const target = path.join(repo, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, text) };
try {
  fs.mkdirSync(bin);
  fs.mkdirSync(repo);
  git('init', '-q', '-b', 'main');
  write('src/base.js', 'base\n'); git('add', '-A'); git('commit', '-qm', 'base');
  const baseSha = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/remotes/origin/main', baseSha);
  git('switch', '-q', '-c', 'feature');
  write('src/pr-change.js', 'feature\n'); git('add', '-A'); git('commit', '-qm', 'feature change');
  git('switch', '-q', 'main');
  write('docs/main-a.md', 'main moved after baseline resolution\n'); git('add', '-A'); git('commit', '-qm', 'main moved once');
  const movedSha = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/remotes/origin/main', movedSha);
  git('switch', '-q', 'feature');

  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nprintf \"%s\\\\n\" \"$EXPECTED_SHA\"\n', { mode: 0o755 });
  const resolve = spawnSync('bash', ['-e', '-c', resolveScript], {
    cwd: repo, encoding: 'utf8',
    env: { ...gitEnv, PATH: bin + path.delimiter + process.env.PATH, GH_TOKEN: 'test', REPOSITORY: 'owner/repo', EXPECTED_SHA: baseSha, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: path.join(tmp, 'summary') }
  });
  const resolvedSha = fs.readFileSync(output, 'utf8').trim().replace(/^sha=/, '');
  T('resolver step emits one captured main SHA', resolve.status === 0 && resolvedSha === baseSha, resolve.stderr);

  const pin = () => spawnSync('bash', ['-e', '-c', pinScript], { cwd: repo, encoding: 'utf8', env: { ...gitEnv, BASE_SHA: resolvedSha } });
  const firstPin = pin(), firstSet = git('diff', '--name-only', 'origin/main', 'HEAD');
  T('runner pins an already-advanced origin/main to the captured base', firstPin.status === 0 && git('rev-parse', 'origin/main') === baseSha && firstSet === 'src/pr-change.js', firstPin.stderr);

  git('switch', '-q', 'main');
  write('docs/main-b.md', 'main moved again\n'); git('add', '-A'); git('commit', '-qm', 'main moved twice');
  git('update-ref', 'refs/remotes/origin/main', git('rev-parse', 'HEAD'));
  git('switch', '-q', 'feature');
  const secondPin = pin(), secondSet = git('diff', '--name-only', 'origin/main', 'HEAD');
  T('later matrix runner restores same selection after main advances again', secondPin.status === 0 && git('rev-parse', 'origin/main') === baseSha && secondSet === firstSet, secondPin.stderr);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`local_tests_workflow: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
