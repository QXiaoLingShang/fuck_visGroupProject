# 职数洞见 · 多变量招聘数据可视分析

数据可视化课程的小组项目（5 人），选题为 **ChinaVis 2024 数据可视化竞赛 赛道 1-Ⅱ「职数洞见」多变量招聘数据可视分析挑战赛**：用 43 万条脱敏招聘记录回答职位差异度、职位画像、薪酬模式、地域画像、行业动态与新兴职位五个问题。

## JobAtlas 可视分析系统

用桌面浏览器打开 [app/index.html](app/index.html) 即可离线使用。开发时在项目根目录运行 `uv run --locked python tools/preview_app.py`，访问 `http://127.0.0.1:8852/`。本机服务只提供 `app/`，刷新即重新读取文件。

[视图与操作](docs/design.md) · [企业侧筛查](docs/q5-signals.md) · [具体职位复核](docs/q5-emergence.md) · [行业重叠与企业内部报价](docs/q5-structure.md) · [结果复核](docs/validation.md) · [课程项目长卷](reports/final/course.md) · [竞赛短卷](reports/final/answer.md) · [协作规范](docs/conventions.md)

标题下的横排列出本专题视图，当前项保留并高亮。顶栏「视图导航」每问列出两张图，另有全景总览和采集条码。月薪分布在标题旁切换职位族、城市和行业，薪酬剖面可从单档拆分连续进入跨档追踪和抽出组合。工作台可直接打开[多族组合](app/index.html#scene=jobs&jview=sets)、[职位偏好的两城对照](app/index.html#scene=city&cityView=facets&city=F047&city2=P949&cseg=S2&fam=J45)、[条件筛查](app/index.html#scene=check&test=6)和[报价口径对照](app/index.html#scene=check&test=7&spec=no_industry)。

具体职位、行业和全国城市的散点支持框选，探索书签保存完整选区。具体职位的双码联合门槛和单文件构建需要[本机生成的联合索引](docs/validation.md#具体职位联合视图)。该索引和含索引的单文件只供本机使用。

## 开发与验证

使用 uv 管理 Python 3.11 和依赖。首次在项目根目录执行以下命令。表和浏览器数据放在项目目录中，单纯查看系统无需安装依赖。

```bash
uv sync --locked
uv run --locked python -m unittest discover -s tests -p test_boundaries.py -v
```

要从原表完整复算，依次执行以下命令。只改前端时直接做[浏览器检查](docs/validation.md#浏览器检查)。

```bash
uv run --locked python analysis/run_all.py
uv run --locked python tools/export_app.py
uv run --locked python tools/check_match.py
uv run --locked python -m unittest discover -s tests -v
uv run --locked python tools/check_sensitive.py
```

[验证指南](docs/validation.md) 说明了每步输入、输出与排错方法。依赖变更使用 `uv add` 或 `uv remove`，同步检查 `pyproject.toml` 和 `uv.lock`。不要在系统 Python 中逐个安装依赖。

### 预览与交付

开发时打开 `app/index.html`，改完后刷新页面。顶栏「视图导航」可直达各专题，下方标明源码或单文件。单文件是生成时的快照，改源码不会自动更新它。只更新及核对工作台预览时运行

```bash
uv run --locked python tools/build_answer.py --app-only
uv run --locked python tools/build_answer.py --check-preview
```

重新打开 `build/preview/JobAtlas.html` 即可检查离线效果。需要同时生成答卷预览时运行

```bash
uv run --locked python tools/build_answer_figs.py
uv run --locked python tools/build_answer.py --preview
```

竞赛短卷的每题使用一幅系统视图和一幅统计图。课程长卷在 reports/final/course.md 中另列分析流程、数据处理与案例。上面的命令沿用已保存的截图。若改动了工作台视图，先按[答卷图表复核](docs/validation.md#答卷图表复核)更新截图。

预览件生成在 `build/preview/`。仓库中的长短卷是可复现的匿名稿，与组内排版定稿有差异。省略 `--preview` 会写入并覆盖 `deliverables/final/` 中的答卷和单文件系统，先确认本机组员配置及需要保留的表头内容。代表图独立维护。

## 从哪里看起

| 想知道 | 看 |
| --- | --- |
| 数据是什么、已经得出了哪些结论 | [docs/findings.md](docs/findings.md) |
| 接下来要做什么、最终交什么 | [docs/roadmap.md](docs/roadmap.md)、[docs/requirements/](docs/requirements/) |
| 写文档、画图、写分析代码的约定 | [docs/conventions.md](docs/conventions.md) |
| 有哪些现成的结果表 | [data/processed/README.md](data/processed/README.md) |
| 第一阶段文档的正文 | `reports/stage1/sections/` |

## 目录

```
app/                 正式入口、前端源码、导出数据、字体和本地资源
analysis/            分析管线，00~28 按编号顺序运行
  common.py            取数、薪酬折算、过滤规则、图表样式
  enrich.py            假设 H1~H3、采集批次、职位族；load_enriched() 是行级数据的入口
  city_lib.py          城市分析的公共函数
  run_all.py           一键重跑
data/
  raw/                 竞赛原始数据与说明文档
  reference/           招聘平台公开筛选项快照（理解脱敏编码的外部对照）
  processed/           分析结果表（见其中的 README）
  cache/               可重建的缓存与运行日志（不入库）
reports/stage1/      第一阶段文档的文稿（sections/）与配图（figs/）
reports/final/       最终答卷文稿与配图
tools/               构建、检查与补充导出入口，exports/ 按主题拆分
tests/               边界、真实数据和浏览器回归
docs/                成果摘要、路线图、约定、课程与竞赛要求
build/               本地预览、核对基线和历史归档（不入库）
deliverables/        正式提交件，含姓名学号（不入库）
```

## 分析步骤

按编号执行。已有前置结果时可用 `uv run --locked python analysis/run_all.py 10 13` 单跑指定步骤。日志在 `data/cache/logs/`，只运行指定步骤不会自动更新下游导出。

| 步骤 | 内容 | 对应文档章节 |
| --- | --- | --- |
| 00 | 从 xlsx 构建分析数据集，恢复职位族 | — |
| 01 | 下载文件清单与字段概览 | 1、2.1 |
| 02 | 采集结构（批次、城市块、查询段） | 2.2、2.6 |
| 03 | 经验 / 学历编码的语义（假设 H1） | 2.3 |
| 04 | 城市分组（假设 H2） | 2.4 |
| 05 | 薪酬写法与标准化 | 2.5、4.1 |
| 06、07 | 质量规则与分析口径 | 3 |
| 08 | 问题 2：职位族与职位画像 | 4.2 |
| 09 | 问题 1：职位差异度 | 4.3 |
| 10 | 问题 3：薪酬模式 | 4.4 |
| 11、12 | 问题 4：地域画像（核心城市、全国） | 4.5 |
| 13、14 | 问题 5：行业动态与新兴职位 | 4.6 |
| 15 | 导出可视分析系统的基础数据 | — |
| 16 | 早期经验与计酬方式的交叉分析、排名敏感性 | — |
| 17 | 企业共招置换对照、联合探索数据 | — |
| 18 | 查询段、职位族重建敏感性及整城留出 | [稳健性分析](docs/robustness.md) |
| 19 | 学历与经验编码、城市分组、指标替换 | 同上 |
| 20 | 薪酬模型对比、企业分折与整簇重抽、逐城剔除 | 同上 |
| 21 | 未归族记录、按构成加权、缺失归属边界 | [选择偏差与查询段](docs/selection.md) |
| 22 | 稀有编码跨城复现与跨批次验证 | 同上 |
| 23 | 同城同段的共同样本、共招、距离及薪酬比较 | 同上 |
| 24 | 第五问企业报价、覆盖、人才门槛与口径敏感性 | [企业侧筛查](docs/q5-signals.md) |
| 25 | 第五问具体职位的跨行业复现、企业等量比较与同族对照 | [能否识别新兴职位](docs/q5-emergence.md) |
| 26 | 行业间招聘重叠、同码复现和职位专业化 | [行业结构与企业内部报价](docs/q5-structure.md) |
| 27 | 职位编码和职位族的企业内外报价对照 | 同上 |
| 28 | 长卷案例补充统计，含联合门槛、固定样本回算、行业复现与企业交集 | [长卷案例复核](docs/validation.md#长卷案例复核) |

## 组信息与第一阶段文档

姓名、学号属于个人信息，只存在本机的 `.env` 里，不入库：

```powershell
Copy-Item .env.example .env   # 仅首次配置，已有 .env 时跳过
uv run --locked python tools/build_stage1_report.py        # 生成 build/ 下的 Word 文档
```

小节稿与 2026-11-24 的提交稿正文一致，用它构建出的文档在文字、表格和配图上与提交稿相同。没有 `.env` 时也能构建，署名为占位符。

## 提交 git 之前

```bash
uv run --locked python tools/check_sensitive.py
```

检查将要入库的文件里有没有真实姓名学号、本机绝对路径和密钥，以及不该入库的文件。本仓库是公开的。

## 数据说明

数据为竞赛提供的脱敏数据：职位、城市、经验、学历、企业、行业都是虚拟编码，真实含义未知。文档里的学历 / 经验语义、城市分组、职位族及各种类型名称都是基于数据的推断或小组的命名，不代表官方含义。
