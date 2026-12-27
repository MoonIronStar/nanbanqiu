// 本机偶发红只重跑失败项一次（#1296），口径同 tests.yml：重跑通过按通过算并记进偶发清单，两次都红还是红。
//   只在会盖测试戳的跑法上做（CI 有自己的重跑）；一次红超过 LIMIT 项多半是真坏了，不重跑。NBQ_NO_RETRY=1 关掉。
import fs from 'fs';
export const LIMIT = 5;
export const shouldRetry = ({ failed, env = process.env, stampable }) => !env.CI && !env.NBQ_NO_RETRY && !!stampable && failed > 0 && failed <= LIMIT;
// results 原地改：失败项换成重跑结果；返回偶发（首跑红、重跑绿）清单。check(t) 会往 results 末尾追加一条
export async function retryFailed({ results, list, check, log = console.log, file, stamp, keep = () => {} }) {
  const first = results.filter(r => !r.ok), flaky = [];
  log(`\n本机重跑失败的 ${first.length} 项一次（同 tests.yml；偶发红不该挡住测试戳）`);
  for (const f of first) {
    const t = list.find(x => x.id === f.id); if (!t) continue;
    const at = results.indexOf(f); keep(f); await check(t);   // keep：重跑会盖掉首跑日志
    const again = results.pop(); results[at] = again;
    if (!again.ok && !f.env) again.env = '';   // 首跑是代码红、重跑碰上资源耗尽：仍按代码红算，不让整批退出 2 报成环境问题（#1695 独立复核）
    if (again.ok) { again.note = `偶发：首跑失败、重跑通过（首跑：${f.why.join('；').slice(0, 200)}）`; flaky.push({ id: f.id, at: stamp, why: f.why, fails: f.fails || [] }) }
  }
  if (flaky.length) {
    log(`⚠️ 偶发失败（重跑通过）：${flaky.map(x => x.id).join('、')}——请顺手记到对应 Issue`);
    let old = []; try { old = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { }
    try { fs.writeFileSync(file, JSON.stringify([...old, ...flaky].slice(-200), null, 1) + '\n') } catch { }
  }
  return flaky;
}
