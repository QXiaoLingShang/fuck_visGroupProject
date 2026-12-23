# JobAtlas 验证指南

实现正确性与统计稳健性分别检查。关于假设、样本选择、替代模型及不确定性，见 [稳健性分析](robustness.md)。已有完整同版缓存和基础表时，可运行 `uv run --locked python analysis/run_all.py 18 19 20 21 22 23 24 25 26 27` 单独更新稳健性检验。未归族记录、稀有编码和跨查询段的判断见[选择偏差与查询段](selection.md)。

[行业重叠与企业内部报价](q5-structure.md)由第 26、27 步生成，复用第 25 步的外部参照方法。`tests/test_q5_structure.py` 独立检查行业和族的票数边际、跨行业同码复现、全部可比编码分母、重复目标排除、同码跨族和单企业边界。按查询段比较时始终使用完整编码，注意极少量短码碰撞。

更新视图运行 `uv run --locked python tools/export_app.py --only structure`，依赖同版行级缓存、第 09、25、26、27 步。导出每块的行业企业数与族份额，不包含企业标识。单元测试用块内较小份额重建每个行业对的重叠度，按段和两种企业下限核对达标编码及内外报价。浏览器测试覆盖行业对换段、键盘选族、具体编码往返和匹配门槛调整。分析表保留全部可比编码，浏览器只加载可能达到最低展示门槛的编码及 S2 具体职位复核所需的记录。

## 先选对样本

行级数据统一从 `analysis/enrich.py` 的 `load_enriched()` 取得。以下基数用于定位误差，不能相加。出处为 `data/cache/logs/` 中的 `07_analysis_scope.log`、`13_q5_industry.log`、`17_explorer.log`、`24_q5_signals.log`、`25_q5_title_checks.log` 和 `export_overview.log`。

| 范围 | 记录数 | 适用问题 |
| --- | ---: | --- |
| 清洗后全量 | 429,086 | 质量检查、总体计酬模式 |
| 批次 A 剔除异常块 | 103,956 | 全国城市等级比较与城市分型 |
| 全国可比月薪 | 102,351 | 总览、全国月薪分布 |
| 核心城市 B、C 清洗记录 | 323,315 | 行业指标、核心城市整体画像，包括未归族记录 |
| 其中可归族 | 294,166 | 企业共招、职位族画像、第三问薪酬模型、历史评分实验 |
| 核心城市 B、C 月薪 | 317,302 | 第五问企业报价参照模型，含未归族 |
| 其中可归族且按月计酬 | 288,727 | 差异度、市场默认分布、报价拆解、具体职位、企业报价与门槛汇总 |
| S2 全部月薪 | 113,727 | 具体职位条件报价与等量覆盖，包含未归族。编码分散及同族参照另外限制归属 |

“月薪”筛选排除日、时、周计酬。第三问模型包含折算后的短期报价并单设标记。全国分型的城市画像也含折算记录，与总览的月薪分布不宜直接比较。全国表保留部分异常城市用于说明，统计已分型城市时取 `region_type` 非空的全国行。城市连接要同时使用城市编码和口径。

## 五题怎样核对

| 问题 | 复算与证据 | 解释限制 |
| --- | --- | --- |
| 职位差异 | 用各族归一化频率复算全部分项距离，对照 `q1_family_distance.csv`。用企业集合交集复算 `q1_cohire.csv` | 地域默认权重为零。共招含短期计酬，企业数和企业城市组合数含义不同。置换分位点用作探索参照，未做多重比较校正 |
| 职位画像 | 按编码核对 `q1_title_features.csv` 的总量、主族占比、中位数。按族核对 `q2_entry_check.csv` 的分子与分母 | 职位编码可跨族。按最常见族展示时保留同编码的其他族记录。学历、经验和族名都基于推断，无法还原技能 |
| 薪酬 | 交替求各组平均残差，独立复算回归解释比例和职位族、行业的中心化溢价。对照 `q3_explained_variance.csv`、`q3_premium_*.csv`、`check_match.log` | 报价中点与实际发薪不同。置信区间重叠不能代替组间差异检验。城市等级本身由薪酬分组，组间差距不能证明城市等级的因果效应 |
| 地域 | 按记录数核对分型范围，复算三项标准化距离的综合相似度，检查 `q4_core_similarity.csv`、`q4_core_family_lq.csv` 的覆盖 | 职位族区位熵参照同采集组同查询段的新一线型城市平均份额。行业与门槛按查询段、职位族构成校正。相似度的零点为平均距离，缺测和疑似漏采不补零 |
| 行业与职位筛查 | 独立复算行业残差和月薪固定效应，核对 `q5_signals.csv`、`q5_signal_corr.csv` 和全部情景的前沿。历史综合排名另对照 `q5_entry_sensitivity.csv` | [报价与覆盖](q5-signals.md)只作筛查。重抽频率不代表真实紧缺概率。没有时间轴，不能断言增长 |

新增证据由 `uv run --locked python tools/export_app.py --only evidence` 生成，依赖同版第 16、18、20、21、23、24 步及问题 1、5 的表。`tests/test_evidence.py` 独立以企业内记录数倒数加权，核对残差溢价、企业数、取舍候选以及覆盖和归族数据。浏览器回归另检查 A/B 交换、段内跳转、无可比块、行业控制、单段缺样本、排除单次编码、门槛分母与新人机会。

第 25 步的[具体编码检验](q5-emergence.md)独立于职位族前沿筛查。更新复核面板运行 `uv run --locked python tools/export_app.py --only title_checks`，依赖同版第 09、25 步和行级缓存。检查 `export_title_checks.log` 中 392 个达标编码和 388 个可关联全段画像的编码。浏览器回归检查双向跳转、同族参照变化、无其他行业、无高频画像及键盘选点。`tests/test_q5_titles.py` 枚举小样本企业组合核对未见概率和期望覆盖，用直接排除整家企业的算法复算案例匹配差，并检查同族和全体参照是否使用相同目标行。

有两项行级检验用于界定结论。`tests/test_selection.py` 按查询段检查 Y633 和 S542 的 [J31 学历分布](selection.md#相似城市可以共用职位初筛条件吗)。`tests/test_q5_titles.py` 在相同目标记录上比较全部职位、J03 与 J44，另取同时有企业内外参照的记录检查[企业整体报价的影响](q5-emergence.md#报价差来自具体职位专业分工还是企业)。两组比较各自取交集，覆盖率不能混用。

### 容易混用的结果

- `quotes.log` 和 `q1_title_features.csv` 显示，4453098d 的 84 条可归族月薪记录中，82 条属于 J44。21.5 千元的中位数对应全部 84 条。第 25 步的 S2 月薪样本恰好也是 84 条，含 1 条未归族。两者分母不能互换。
- `check_match.log` 中，J44 与 J38 按学历、经验分层，每侧至少 10 条时，原始、保留可比层、统一权重后的均薪差分别为 6.97、5.55、2.02 千元。每侧下限改成 5 或 30 条，调整值分别为 2.10 和 2.17 千元。若再按城市、行业分层且下限为 10 条，覆盖率仅为 1.3% 和 0.7%，共同权重只有 22。低覆盖下的方向变化不能推广到总体。
- `q3_premium_family.csv` 的 J44 条件溢价为 40.2%，使用可归族样本并控制行业等因素。`q5_family_score.csv` 的 41.9% 来自核心城市批次模型的族内平均残差，未将行业、职位族作为控制项。二者回答不同问题。
- `16_entry_check.log` 和 `q5_entry_sensitivity.csv` 中，J44 的早期经验占比从 12.1% 降至 5.8%，占比排名由第 2 降至第 31。在历史评分实验中只替换这一分量，综合排名从第 1 降至第 2。J38 升至综合第 1。其他分量仍沿用原样本。

## 复现和排错

在项目根目录运行 [README](../README.md) 的完整验证命令。更新原始表、清洗或推断代码后，先跑完整管线。单跑下游只适合已有同版前置结果时定位问题。

| 现象 | 优先检查 |
| --- | --- |
| 找不到模块或图形改变 | 先执行 `uv sync --locked`。检查 Python 版本和系统中文字体。同一环境下按字节比对，跨平台先比 CSV，再看字体、换行和图像渲染 |
| 分析中断 | 查看 `data/cache/logs/<步骤名>.log`。修复后重跑，失败后不要混用中间产物。第 00 步强制从 xlsx 重建所有缓存 |
| 表正确，界面数据旧 | 第 15 至 17 步写入基础数据、早期经验和行级列存。再运行 `uv run --locked python tools/export_app.py`，按依赖更新补充数据，日志为 `export_<主题>.log`。核对浏览器缓存及单文件生成时间 |
| 源码有新图，单文件预览仍旧 | 运行 `uv run --locked python tools/build_answer.py --check-preview`。它会重新内联脚本、样式、字体与数据，按文本核对 `build/preview/JobAtlas.html`。过期时加 `--app-only` 代替检查参数，重新打开文件。正式交付件独立维护 |
| 答卷第一题的职位对日志缺失 | 运行 `uv run --locked python analysis/run_all.py 09`，再生成答卷配图 |
| 答卷改动 | `tools/build_answer_figs.py` 读取处理表及第 09 步职位差异日志，并按可归族月薪样本核对三个职位出现最多的城市，写入 `data/cache/logs/answer_profiles.log`。用 `tools/build_answer.py --preview` 检查字图数、分页和单文件。个人信息只放本机配置和忽略目录 |

`tests/test_boundaries.py` 是合成输入测试。`tests/test_robustness.py` 覆盖同编码排除、跨划分匹配、重抽分母、聚类标准误与共同样本不足。`tests/test_selection.py` 检查缺失归属边界、跨企业配对、预测损失、共同块及模型对比。`tests/test_evidence.py` 读取真实记录、结果表和前端列存，基准只适用于当前赛题。测试失败时先确认分析逻辑和来源，避免直接修改预期数。统计复算能发现口径和实现错误，不能验证脱敏编码的真实含义，也没有独立重复所有区间估计与置换实验。

### 答卷图表复核

每题的系统截图保存在 `reports/final/figs/view-1.png` 至 `view-5.png`。改动工作台后，在本地预览服务已启动时从仓库根目录运行以下命令。截图使用浅色主题，检查所选对象的关键读数后保存整页。重新生成答卷时，在 Word 中核对原题和两张图是否同页。

```bash
playwright-cli -s=answer open http://127.0.0.1:8852/index.html --browser=chrome
playwright-cli -s=answer run-code --filename=tools/answer_views.js
playwright-cli -s=answer close
uv run --locked python tools/build_answer_figs.py
uv run --locked python tools/build_answer.py --preview
```

- 甲乙按第 09 步的同组近薪案例选取，先限制记录数与薪酬分布距离，再按学历分布距离降序取首对。图 2 右图另以月薪中位数相等为条件，比较本科及以上占比的绝对差。学历分布距离与本科占比差不是同一个量。职位对可能共享职位，排名只描述该样本。
- 图 4 以职位等权给出各列中位数。丙取自企业等权调整报价最高的组，按组内全部记录数选择首个编码。组内频次、全段可分组月薪记录数和同段企业数分别统计。案例选择、分位数及行业覆盖基准见 `data/cache/logs/answer_profiles.log`，行级核对见 `test_answer_case_selection`。
- 图 6 用可分组记录拟合回归，含短期折算。图 9 右图用企业等权汇总月薪模型残差，图 10 仅比较同时满足两种参照的记录。三个百分比的参照不同，不能相减。

## 浏览器检查

可直接打开 [正式入口](../app/index.html)。自动回归使用独立的 Playwright CLI 会话，会在该会话保存测试书签。需要 Node.js、Chrome 和 Playwright CLI。先按 README 启动回环地址的本地服务，再在另一个终端执行以下命令。CLI 未安装时可以用 `npx --package @playwright/cli@0.1.25 playwright-cli` 代替命令名。

```bash
playwright-cli -s=atlas-validation open http://127.0.0.1:8852/index.html --browser=chrome
playwright-cli -s=atlas-validation run-code --filename=tests/browser.js
playwright-cli -s=atlas-validation close
```

检查返回的 `errors` 为空且没有断言报错。脚本覆盖无效参数、空筛选、低权重、无共同层、书签、后退和不同屏宽下的视图。人工再检查长标签、拖框、缩放、键盘焦点和减少动态效果设置。刷新后若仍是旧界面，关闭隔离会话再重开。

### 图形实验室

独立原型的检查使用同一个本地服务。测试脚本核对月薪阈值与小样本、共招合计、平行坐标轴范围及刷选、分面与城市的对应关系、模型顺序反转和缺失状态。截图存入 `output/playwright/`，供检查文字碰撞和图形辨识度。

```bash
playwright-cli -s=atlas-gallery open http://127.0.0.1:8852/prototypes/gallery.html --browser=chrome
playwright-cli -s=atlas-gallery run-code --filename=tests/gallery.js
playwright-cli -s=atlas-gallery close
```

### 工作台联动视图

在正式入口运行以下检查。`tests/workspace.js` 检查五问与全部入口同屏、行业主视图与图旁核查、图例切换 A/B、亮线选对后进入共招、矩阵近邻预览对称格、权重调节与全零防护、报价图下表格联动、从具体职位到新人机会、编码往返、各段未达 S2 门槛时保留原编码及学历和经验各行区间，验证旧相似图链接按指定参照族进入差异矩阵，核对首行距离单调递增，检查旧敏感性书签进入完整口径对照。`tests/selection.js` 检查图例与图形选组、单看读数、刷新恢复、Shift 追加、Esc 退出待选、同组城市限制、成对样本与窄屏点选。`tests/details.js` 另按企业逐族取城市集合与城市查询段集合的交集，独立核对多族分组和三种共招范围。检查组合下钻与刷新、城市宽屏分区与窄屏换行、菱形换对照、最大分歧定位、同组对照带入偏好矩阵、低覆盖补充、切段和分城月薪链接。`tests/compare.js` 检查轴上刷选、精确范围输入、书签恢复、旧门槛链接、切换门槛后的交集与排序、市场月薪标线、共同可比族位次、跨口径追踪、基准重抽、缺席职位族和后续核查入口。

```bash
playwright-cli -s=atlas-trial open http://127.0.0.1:8852/index.html --browser=chrome
playwright-cli -s=atlas-trial run-code --filename=tests/details.js
playwright-cli -s=atlas-trial run-code --filename=tests/compare.js
playwright-cli -s=atlas-trial run-code --filename=tests/workspace.js
playwright-cli -s=atlas-trial run-code --filename=tests/selection.js
playwright-cli -s=atlas-trial close
```
