// 压测脚本守卫（#136）：只能打测试环境；统计函数正确；本地假服务器上跑得通，且 5xx 会被记成错误
import http from 'node:http'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const { assertStaging, pct, run, runAgainst } = await import(pathToFileURL(path.join(DIR, 'tests/lib/loadtest.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const rejects = u => { try { assertStaging(u); return false } catch { return true } };
T('守卫：放行 staging 与分支预览', assertStaging('https://staging.nanbanqiu-preview.pages.dev') === 'https://staging.nanbanqiu-preview.pages.dev' && !rejects('https://loadtest-x.nanbanqiu-preview.pages.dev/api'));
for (const u of ['https://nanbanqiu.app', 'https://www.nanbanqiu.app', 'https://nanbanqiu-preview.pages.dev', 'http://staging.nanbanqiu-preview.pages.dev', 'https://staging.nanbanqiu-preview.pages.dev.evil.com', 'https://evil.com/staging.nanbanqiu-preview.pages.dev', 'https://x.nanbanqiu.app', 'localhost', ''])
  T(`守卫：拒绝 ${u || '（空）'}`, rejects(u), u);
T('统计：p50 / p95 / p99（最近秩法）', pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50) === 5 && pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95) === 10 && pct([], 95) === 0);
let threw = false; try { await run({ base: 'http://127.0.0.1:1', rps: 1, secs: 1 }) } catch { threw = true }
T('run()：非 staging 地址直接抛错，不发任何请求', threw);
// 本地假服务器：/api/games 每 4 个里 1 个 503，/api/venues 固定慢 60ms；验证按接口统计、错误率、状态码分类
{ let g = 0; const srv = http.createServer((q, r) => { if (q.url.startsWith('/api/games')) { r.statusCode = (++g % 4 === 0) ? 503 : 200; return r.end('{}') }
    if (q.url.startsWith('/api/venues')) return setTimeout(() => r.end('{}'), 60); r.end('{}') });
  await new Promise(r => srv.listen(0, r)); const o = await runAgainst('http://127.0.0.1:' + srv.address().port, { rps: 20, secs: 2, code: 'abc123' }); srv.close();
  const by = Object.fromEntries(o.rows.map(r => [r.path.split('?')[0], r]));
  T('压测：每个会话请求 4 个接口（含 --code 的球局详情）', o.rows.length === 4 && o.sessions >= 20, [o.rows.length, o.sessions]);
  T('压测：/api/games 的 503 记成错误（约 25%）且状态码分类里有 503', by['/api/games'].err > 15 && by['/api/games'].err < 35 && by['/api/games'].status[503] > 0, by['/api/games']);
  T('压测：正常接口错误率 0；慢接口 p50 ≥ 60ms 而快接口远小于它', by['/api/version'].err === 0 && by['/api/venues'].p50 >= 60 && by['/api/version'].p50 < 40, [by['/api/version'], by['/api/venues']]);
  let net = await runAgainst('http://127.0.0.1:1', { rps: 5, secs: 1 }); T('压测：连不上记成网络错误（错误率 100%，状态 net）', net.rows.every(r => r.err === 100 && r.status.net === r.n), net.rows[0]); }
// 命令行入口（复核发现）：含空格 / 中文 / 软链接 / 相对路径时必须真的运行并拒绝正式站（exit 2 且有输出），不能静默 exit 0
{ const fs = await import('node:fs'), os = await import('node:os'), { spawnSync } = await import('node:child_process');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lt ')), sub = path.join(d, '文稿 南伴球'); fs.mkdirSync(sub); const f = path.join(sub, 'lt.mjs'); fs.copyFileSync(path.join(DIR, 'tests/lib/loadtest.mjs'), f);
  const link = path.join(d, 'link.mjs'); fs.symlinkSync(f, link);
  for (const [n, file, cwd] of [['含空格与中文的路径', f, '/'], ['相对路径', 'lt.mjs', sub], ['软链接', link, '/']]) { const r = spawnSync(process.execPath, [file, '--base=https://nanbanqiu.app'], { cwd, encoding: 'utf8' });
    T(`命令行入口：${n}也会运行并拒绝正式站（exit 2、有输出）`, r.status === 2 && /只允许压测测试环境/.test(r.stderr), [r.status, r.stderr.slice(0, 80)]) }
  fs.rmSync(d, { recursive: true, force: true }) }
console.log(`loadtest_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
