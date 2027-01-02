# 2027-01-02 复盘取数

中间数据（含对话摘录）只放临时目录 `S`，不入库。会话数据只覆盖运行脚本的这台电脑。

1. CI：按小时取 `actions/runs`（单次查询上限 1000 条），每行 tsv 字段
   `path conclusion event head_branch run_started_at updated_at run_attempt head_sha display_title id`，存 `$S/runs.tsv`。
2. PR：`gh api 'repos/{owner}/{repo}/pulls?state=all&per_page=100&sort=updated&direction=desc' --paginate > $S/pulls.json`
3. 周报：`GH_TOKEN=$(gh auth token) node tools/weekly_metrics.mjs --days=7`
4. 会话总量：`~/Documents/AI协作复盘/通用工程包/scripts/session_stats.py --since 2026-12-27 --until 2027-01-02 --out $S/w.json`
5. `S=<目录> python3 -I ci.py`；`python3 -I breakdown.py 2026-12-27T00:00:00`（需 `S`）；`S=<目录> python3 -I more.py`（起点日期写在脚本里）

口径限制：任务类型按会话标题关键词分；「工具时间」是多会话并行相加，含权限等待。
