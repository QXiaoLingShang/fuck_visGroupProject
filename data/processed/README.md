# data/processed：分析结果表

全部由 `analysis/` 下的脚本生成，重跑 `uv run --locked python analysis/run_all.py` 可复现。CSV，`utf-8-sig` 编码。

编码类的列统一含义：`city` 城市编码，`job_family` 职位族编号（J01~J51），`company_type` 行业编码，薪酬单位都是千元/月。带「占比 / share」的列是 0~1 的比例，除非列名注明 `%`。

行级数据和交叉表使用带 `type_` 前缀的行业编码，行业画像表和溢价表省略前缀。跨表关联前应统一编码，并检查未匹配的记录。`job_family_profile.fresh_share` 只含在校或应届，`q5_family_indicators.fresh_share` 另含一年以内，两者不可混用。

## 做可视化最常用的表

| 表 | 行 | 内容 | 生成脚本 |
| --- | --- | --- | --- |
| `job_family_profile.csv` | 51 族 | 职位族画像（记录数、薪酬分位数、学历与经验构成、13 薪占比、Top1 行业）与统一名称 `family_label` | 00 |
| `job_family_titles.csv` | 5,803 职位 | 锚点职位 → 职位族 | 00 |
| `q1_family_distance.csv` | 1,275 族对 | 职位族两两在薪酬、经验、学历、行业、地域上的差异度与综合差异度 | 09 |
| `q1_title_features.csv` | 978 职位 | 出现不少于 30 次的高频职位的画像与所属职位族 | 09 |
| `q2_family_types.csv` | 51 族 | 10 项画像指标及其所属的 6 个类型 | 08 |
| `q3_premium_coefs.csv` | 48 项 | 学历、经验、城市组各水平的月薪溢价与 95% 区间 | 10 |
| `q3_premium_industry.csv` / `q3_premium_family.csv` | 152 行业 / 51 族 | 行业、职位族的溢价与区间 | 10 |
| `q3_pay_pattern_by_group.csv` | 132 组 | 5 种薪酬模式在各城市组、职位族等分组中的占比 | 10 |
| `q4_city_profile.csv` | 385 行 | 城市画像，`caliber` 列区分全国可比口径（批次 A）与核心城市口径 | 12 |
| `q4_core_similarity.csv` | 91 城市对 | 14 个核心城市两两的相似度、抽样区间与三个分项距离 | 11 |
| `q4_core_family_lq.csv` | 14 城 × 51 族 | 核心城市在各职位族上的区位熵（空值为该城未采到） | 11 |
| `q5_industry_indicators.csv` | 152 行业 | 行业的规模、溢价、门槛、应届友好度、一线集中度与类型 | 13 |
| `q5_signals.csv` | 51 族 | 第五问的报价、覆盖、门槛及企业重抽区间 | 24 |
| `q5_family_score.csv` | 51 族 | 历史对照实验，合成得分的各分量、得分、排名与权重扰动下的稳健性 | 14 |

## 其余的表

**数据概览（01）**：`overview_fields.csv` 字段概览；`overview_concentration.csv` 各字段取值集中度；`overview_file_inventory.csv` 下载文件清单；`overview_field_question_matrix.csv` 字段与五个问题的对应关系。

**采集结构（00、02）**：`structure_city_blocks.csv` 原始行序上的 429 个城市块（批次、起止行号）；`structure_batch_summary.csv` 三个批次的概况；`structure_core_batch_gap.csv` 核心城市在批次 A 与 B+C 中的差异；`structure_block_autocorr.csv`、`structure_title_position.csv` 大块内部职位聚集的证据；`structure_platform_match.csv` 与真实平台公开配置的取值个数对照；`query_segments.csv` 核心城市每个批次所属的查询段。

**编码语义与城市分组（03、04）**：`codes_semantics.csv` 假设 H1 的编码—语义对照及各编码的薪酬、占比；`codes_industry_level_compare.csv` 两种编码顺序下行业平均门槛等级的对比；`citygroup_core_rank.csv` 14 个核心城市的薪酬与本科占比排序；`citygroup_table.csv` 五个城市分组的概况。

**薪酬基础（05）**：`salary_form_summary.csv` 9 种写法类别折算前后的概况；`salary_months_summary.csv` 按年发薪月数汇总；`salary_band_summary.csv` 按薪酬分档汇总。

**问题 2（00、08）**：`job_family_diagnostics.csv` 职位族恢复的诊断数字（模块度、覆盖率、留一一致率）；`q2_family_validation.csv` 职位族有效性检验；`q2_type_summary.csv` 6 个类型的汇总；`q2_title_profile_example.csv` 示例职位族内高频职位的画像。

**问题 3（10）**：`q3_explained_variance.csv` 各因素的方差解释比例与累计 R²；`q3_pay_pattern_summary.csv` 5 种薪酬模式的概况；`q3_interaction_returns.csv` 学历与经验回报在城市组之间的差异；`q3_family_tier_gap.csv` 各职位族在一线型与新一线型之间的薪酬差距。

**问题 4（11、12）**：`q4_core_segments.csv` 采集组 × 批次的查询段与记录数；`q4_core_pref.csv` 各核心城市的偏好职位族、偏好行业与最近邻城市；`q4_batchA_vs_core.csv` 核心城市批次 A 与 B+C 的画像对比；`q4_nation_types.csv` 全国口径四种城市类型的概况。

**问题 5（13、14）**：`q5_family_indicators.csv` 职位族的截面指标（14 的输入）；`q5_industry_types.csv` 五类行业的汇总；`q5_emerging_titles.csv` 排名靠前职位族内的代表性高频职位；`q5_score_checks.csv` 得分的稳健性数字；`q5_segment_check.csv` 批次差异来自查询段的核对数字。

**早期经验与行业交叉（16）**：`q2_entry_check.csv` 按职位族与经验、计酬条件列出记录数、企业数和月薪分位数。各组有重叠，share_all 的分母为该族全部记录。剔除短期计酬后的早期经验占比用 early_regular 的记录数除以 regular 的记录数。`q5_family_industry.csv` 是职位族与行业的交叉记录数，仅含可归族的核心城市记录。

`q5_entry_sensitivity.csv`（16）给出仅替换早期经验分量前后的占比和综合排名。

**企业共招（17）**：`q1_cohire.csv` 按职位族对汇总共同企业、企业与城市组合数、企业集合交并比、同城同行业同查询段置换的均值与分位数。共招含短期计酬，差异度沿用问题一的月薪样本。

## 稳健性检验

这些表用于复核假设，正式系统仍使用基准口径。解释与限制见 [稳健性分析](../../docs/robustness.md)。除排名、记录数和明确注明的单位外，占比、效应和覆盖率均以小数保存。

| 表 | 行单位与关键字段 |
| --- | --- |
| `audit_h3_segments.csv` | 锚点子集。rep=0 用全体，其他用随机半数。selected 是平均轮廓系数最大的段数，ari 比较固定段数的划分 |
| `audit_h3_stability.csv` | H3 参数方案。coverage 为清洗后 B、C 核心记录归族率，ari 仅在双方均归族的 common_n 行上计算，below_half 为最佳匹配交并比低于一半的族数 |
| `audit_h3_matches.csv` | 方案与原族。candidate 为交并比最高的候选，允许多对一。shared 为两族交集，rank 为候选在该方案的综合排名 |
| `audit_h3_effects.csv` | 每套划分按匹配族重算四维距离（d38、d03 分别相对 J44）和 J44 相对 J38 的回归差异及企业聚类区间。无法区分的族对留空 |
| `audit_h3_holdout.csv` | 留出城市、批次与扰动。shuffle=0 原序，正数为整块置乱，−1 为局部置乱。eligible、accepted、hits 依次为训练图能查到、邻居能投出和两者一致的清洗记录数。unmapped、both、agree 对应无训练标签记录的双侧检验，只在原序和局部置乱时计算 |
| `audit_h1_order.csv` | 同城同族、另一门槛相同的相邻档比较。relative_gap 为加权平均对数差取指数减一，positive_share 按共同权重计算 |
| `audit_h2_specs.csv` | 各指标的前组成员和最大相邻间隔所在名次。boundary_gap 使用各指标本身的单位 |
| `audit_h2_resampling.csv` | 重抽或企业分折。same_top 比较固定前组大小时的成员，selected_k 为自选切点，gap 为两组城市极值之差（千元/月） |
| `audit_rank_scenarios.csv` | 替代口径下的第一名、两族排名和基准前十重合数。monthly_refit 对月薪样本完整重拟合，其余非基准行只替换一个分量 |
| `audit_q3_contrast.csv` | 模型规格。effect 为 J44 相对 J38 的估计差异，lo、hi 为企业聚类稳健区间，log_se 为对数差标准误 |
| `audit_q3_prediction.csv` | 企业分折预测。pooled_r2 在拼接后的折外预测上计算，median_factor 是绝对对数误差中位数的指数 |
| `audit_q3_overlap.csv` | 月薪样本范围与匹配字段。gap 为加权均薪差（千元/月），usable_share 为共同权重达标的重抽比例。支持不足时留空 |
| `audit_q5_bootstrap.csv`、`audit_q5_gap.csv` | 各族重抽名次分位与入选频率，以及两族综合分差分位与 J44 领先频率。分差在标准化得分尺度上 |
| `audit_leave_city.csv` | 逐城剔除后的条件差异、基准综合排名和仅替换早期经验分量后的第一名 |

### 选择偏差与跨段验证

[检验方法和限制](../../docs/selection.md)。频次按清洗前核心 B、C 记录计算，所有样本量和覆盖率在清洗后计算。

| 表 | 粒度与关键字段 |
| --- | --- |
| `audit_selection.csv` | 按变量和取值汇总。few 为邻域有效票不足两票，split 为其余未通过者。missing_share 以全部未归族记录为分母 |
| `audit_selection_calibration.csv` | 按分层方案、指标比较全部记录、可覆盖目标、已归族、加权和未归族均值。excluded 是无已归族行的记录数，ess 为按记录权重算出的有效样本量 |
| `audit_selection_bounds.csv` | 共同段内每个族和指标的候选数、基准及可达上下界。any_missing、one_vote、two_votes 为无票数下限、至少一票、至少两票 |
| `audit_selection_scenarios.csv` | 改投票或过滤条件后的保留记录数、族数、排名、早期占比和 J44 相对 J38 的回归差异 |
| `audit_rare_repeat.csv` | 低频重复编码按同段与否和置乱方式汇总，both 为双侧可归族的记录对数，agreement 对编码等权 |
| `audit_single_transfer.csv` | 按目标来源、置乱方式、预测字段汇总。loss 为按族预测的多类别 Brier 损失，block_loss 为按来源城市与段预测的损失。gain_vs_block 及 gain_lo、gain_hi 是相对后者的改善和重抽区间。relative_gain 相对置乱，changed 为标签确实变化的比例 |
| `audit_segment_pairs.csv` | 每族对各门槛下的原始距离 pooled、共同块数量与覆盖、统一构成后的距离 balanced、块内距离加权均值 within。无共同块则距离留空 |
| `audit_segment_trio.csv` | 三族使用相同块和最小条数权重。cover_a 为 J44 覆盖率，cover_b 为对照族覆盖率 |
| `audit_segment_resampling.csv` | 企业重抽或剔除城市。gap 为 J44 对 J38 的距离减去对 J03 的距离 |
| `audit_segment_within.csv` | 同城同族的两个查询段之间的距离，与保持各段样本量的同城同族置乱比较 |
| `audit_segment_cohire.csv` | 含短期记录。每对族分别统计任意共同企业、同城、同段和同城同段共同企业数。均按企业去重 |
| `audit_segment_models.csv` | 按计酬范围和控制项、查询范围、编码频次重拟合的条件差及企业聚类区间，n44、n38 是比较双方样本数 |
| `audit_segment_interaction.csv` | 重复编码的 J44/J38 条件报价比除以单次编码的对应比再减一，区间保留跨组同企业协方差 |

## 行级数据

逐条记录的数据不存成 CSV，用 `analysis/enrich.py` 的 `load_enriched()` 取（过滤后的 429,086 行，带薪酬派生列、语义标签、批次、城市分组、职位族等，各列含义见该文件开头）。首次调用会在 `data/cache/` 生成缓存。

## 第五问企业筛查（24）

- `q5_signals.csv` 以 job_family 为键。premium 为对数月薪残差先按族内企业平均、再等权平均后取指数减一。n 为记录数，firms 为去重企业数。front 标示两轴前沿，lo、hi 是按企业整簇重抽的中央 95% 溢价区间，frequency 为 draws 次重抽中进入前沿的频率，city_hits、city_trials 是逐城剔除后的前沿次数和有效次数。
- degree、senior 表示本科起、三年起，college、five 改为大专起、五年起。both 要求同条记录达到两项默认门槛。early 为企业等权的月薪早期占比，仅用于相关性诊断。后缀 known 表示排除该项零档，record 表示按记录平均。cities、blocks、industries 分别为城市数、城市查询段组合数、行业数。effective 与 sectors 分别为有效企业数、有效行业数。presence 为各有观测块的族内企业数除以该块全部企业数后等权平均。
- `q5_signal_corr.csv` 为以上数值指标和替代模型溢价的 Spearman 秩相关矩阵。`q5_signal_checks.csv` 为 scenario × job_family 的条件溢价、覆盖、记录数与前沿。base 为全段月薪，record 改按记录汇总，no_industry 不控行业，city 只用城市替代采集块，assigned 只用已归族拟合，repeated 排除单次编码，trim 排除族内发布最多的企业及并列者，short 纳入短期折算，low、high 使用月薪上下限。S1 至 S3 各自拟合，未观测族不补零。omit_ 加城市编码为逐城剔除。完整解释见[企业侧筛查](../../docs/q5-signals.md)。

## 第五问具体职位复核（25）

限定 S2 月薪。所有编码计算用完整 job_title，表中 title 为前 8 位，读入时按字符串保留前导零。行业编码省略 type_。案例与识别限制见[第五问新兴职位检验](../../docs/q5-emergence.md)。

- `q5_name_overlap.csv` 按职位族、范围 scope 和另抽的企业数 peers，给出其余企业均未出现所选编码的概率 absent。S2 在段内抽，common_city 在三族共同有足够企业的城市内抽再对城市等权。cities 仅对后一种范围有意义。
- `q5_title_breadth.csv` 按职位编码、固定抽取企业数 draw_firms，给出期望覆盖行业数 industries 和城市数 cities。允许同一家企业有多个标签。
- `q5_title_support.csv` 在全部 S2 月薪记录中筛选覆盖至少 30 家企业的编码。records、firms、cities、industries 为实际记录、企业、城市和行业数，bachelor 为记录等权本科起比例。leading 为覆盖企业最多的两个行业，outside 为其余行业涉及的不同企业数。minimum 为相同城市、行业、学历码、经验码层内最少参考企业数，排除该编码的全部发布企业。matched、coverage 为目标侧匹配企业数及覆盖比例。gap 为企业等权对数差取指数减一，higher 为企业内平均差为正的匹配企业占比。outside_ 前缀表示只看主要行业以外的目标行。无匹配时留空差值及方向比例。
- `q5_title_peers.csv` 在同样的目标行上对比全部职位与 J44 内部参照。family_ 前缀为同族结果。coverage 的分母仍是该编码在 S2 的全部月薪企业数。

### 行业重叠和内部报价（26、27）

详见[分析口径与案例](../../docs/q5-structure.md)。均为核心城市月薪记录。第 26 步的 core 只保留全段内标签唯一的企业，S2 从中再取共同查询段，multi 放回多标签企业。行业省略 type_。采集块指城市与查询段的组合。

- `q5_structure_core.csv`、`q5_structure_S2.csv` 为行业与职位族交叉票数。mass 为块内企业在不同族间平分的票数之和，expected 保留块内行业与职位族边际。实际和期望均为零的格省略。
- `q5_sectors.csv`、`q5_specialization.csv` 分别按行业、职位族比较实际和期望份额。tv 为总变差距离，null、p95 为置换均值和第 95 百分位，excess 为 tv 减 null。multi 不置换。lead 是正偏差最大的类别，share、expected 是对应份额。行业表 firms 为不同企业数，coverage 为逐行归族率，degree、senior 为企业等权明示门槛。
- `q5_sharing.csv` 的 blocks 为双方各至少 10 家有归族企业的共同块数，weight 为每块较小企业数之和，overlap 为按此权重平均的族重叠度。shared 是双方各至少两家企业发布同码的块与编码组合数，hit_blocks 是有复现的块数，largest 是单块最大复现数。null、p95 为块内置换结果，size_ 前缀还固定企业的不同编码数。
- `q5_title_specialization.csv` 在 S2 对达到企业数下限的编码做行业分布检验，含未归族。firms 跨城去重，mass 为各城企业数之和，rank 按 excess 降序。
- `q5_internal_family.csv`、`q5_internal_title.csv`、`q5_internal_paired.csv` 按 segment 分段。族表 inside 用同企业其他编码，different 还要求归属其他族。编码表列所有有内部参照的编码。配对表再要求同层有至少 minimum 家未发布目标编码的外部企业。title 按字符串读取，前 8 位碰撞时延至 16 位。
- 三张表的 firms、matched、coverage 是该段目标企业总数、匹配数及其比值。gap 是企业等权内部对数报价差取指数减一，higher 为正差企业占比，drop_lo、drop_hi 是逐一删去目标企业的极值，只有一家时留空。配对表 external 是同一批目标行的外部报价差，low、high 为上下限各自的内部差。小样本行保留供核对，排名另设支持下限。
