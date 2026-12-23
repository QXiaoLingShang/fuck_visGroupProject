# 给协作 agent 的说明

先读 `README.md`（目录与运行方式），再按任务读：

- 做设计、写答卷或 PPT：`docs/findings.md` → `docs/roadmap.md` → `docs/requirements/`
- 写任何会进提交物的文字或图：`docs/conventions.md`
- 用现成结果：`data/processed/README.md`；要行级数据用 `analysis/enrich.py` 的 `load_enriched()`

## 必须遵守

- **仓库是公开的。** 真实姓名、学号只在本机 `.env`、`build/`、`deliverables/` 里出现，这三处都被忽略。入库文件里不能写真实姓名学号，也不能写本机绝对路径。提交前跑 `uv run --locked python tools/check_sensitive.py`。
- **数字只来自脚本输出。** 文档里的每个数字都要能在 `data/cache/logs/` 的某个日志或 `data/processed/` 的某张表里找到，不凭记忆写。
- **假设只有一个出处。** H1~H3 的常量在 `analysis/enrich.py`，过滤规则与薪酬折算在 `analysis/common.py`，不要在别处另写一份。
- **口径不能混。** 跨城市等级比较用全国可比口径，职位族与 14 城互比用核心城市口径；记录数不代表招聘需求，批次 B、C 的差异不代表时间变化。细节见 `docs/findings.md`。
- **`reports/stage1/` 是已提交的成果。** 其文稿与提交稿一致，不要再改；后续阶段的文稿另放 `reports/final/`。
- **课程交付物保持精简。** 只做要求内的内容；文档独立成文，不写过程、不提参考作品。

## 验证

使用 `uv sync --locked` 准备环境。回归与证据见 `docs/validation.md`，目录和协作约定见 `docs/conventions.md`。补充数据统一用 `uv run --locked python tools/export_app.py` 导出。执行 `uv run --locked python -m unittest discover -s tests -v` 检查边界和真实数据。

改动 `analysis/` 后运行 `uv run --locked python analysis/run_all.py`（约 4 分钟）。若只是重构而不改分析逻辑，重跑后 `git status` 在 `data/processed/` 和 `reports/stage1/figs/` 下应当是干净的——图和表会逐字节复现。
