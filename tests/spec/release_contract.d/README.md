# release_contract.d

新开关、止血开关、存储键、接口登记，各写一个小 JSON 放这里，不再往 `../release_contract.json` 末尾加（那个文件同时被很多 PR 改，合并时互相冲突）。

- 文件名用开关名或功能名，比如 `NBQ_MAP_ON.json`。
- 内容是主文件顶层键的一部分，比如 `{"flags":{"NBQ_MAP_ON":false},"flag_meta":{"NBQ_MAP_ON":{"owner":"MDD1102","review_by":"2027-03-01","remove_when":"…"}}}`。
- 同一个键不能在主文件和这里同时出现（读取时报错）。删开关时删掉整个文件。
- 读取入口：`tests/lib/release_contract.mjs` 的 `loadReleaseContract()`。
