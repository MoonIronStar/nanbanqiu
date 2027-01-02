// 本机资源耗尽（打开文件数 / 磁盘）不是代码问题：run_all 要报「环境问题」退出 2，不能当测试红（12-25：两个落地任务并跑，写日志时 ENFILE 崩溃）。
export const ENV_ERR = /\b(ENFILE|EMFILE|ENOSPC)\b|Too many open files/;
// 失败项输出里的资源耗尽：FAIL / PASS 行是断言名，不算
export const envIn = text => ENV_ERR.exec(String(text).split('\n').filter(l => !/^\s*(FAIL|PASS)\b/.test(l)).join('\n'))?.[0] || '';
export const envHint = what => `环境不满足：本机资源耗尽（${what}），不是代码问题。先看有没有别的测试或残留的测试数据库进程（ps aux | grep nbq-pg），清掉后重跑`;
export function guardEnv({ log = console.error } = {}) {
  process.on('uncaughtException', e => {
    const m = ENV_ERR.exec(`${e?.code || ''} ${e?.message || e}`);
    log(m ? envHint(m[0]) : e?.stack || e); process.exit(m ? 2 : 1);
  });
}
