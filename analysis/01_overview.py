# -*- coding: utf-8 -*-
"""数据下载与数据集整体概览：下载文件清单、字段基数与取值集中度。

对应文档：1 数据下载、2.1 数据集整体概览
数据口径：未过滤的原始数据 load_raw()
产出的表与图见 data/processed/README.md；文档引用的数字由本脚本打印。
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *   # noqa

plt = apply_style()
RAW_DIR = os.path.join(ROOT, "data", "raw")
MB = 1024 * 1024


def p(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------------------
# 1. 下载文件清单
# ---------------------------------------------------------------------------
purpose = {
    "JobWanted.xlsx": "招聘数据主文件",
    "JobWanted_description.docx": "官方数据说明（字段含义）",
    "second_answerSheet.docx": "答卷模板（5 个问题）",
}
inv = []
for fn in sorted(os.listdir(RAW_DIR)):
    size = os.path.getsize(os.path.join(RAW_DIR, fn))
    with open(os.path.join(RAW_DIR, fn), "rb") as f:
        head = f.read(4)
    inv.append({"文件名": fn, "字节数": size, "大小MB": round(size / MB, 3),
                "大小KB": round(size / 1024, 1), "是否有效文件": head[:2] == b"PK",
                "用途": purpose.get(fn, "")})
inv = pd.DataFrame(inv)
inv.to_csv(os.path.join(PROCESSED_DIR, "overview_file_inventory.csv"), index=False, encoding="utf-8-sig")
p("== 文件清单 ==\n", inv.to_string(index=False))

# ---------------------------------------------------------------------------
# 2. 数据集整体概览
# ---------------------------------------------------------------------------
df = load_raw()
mem_mb = df.memory_usage(deep=True).sum() / MB
p(f"== 规模 == 行 {len(df):,} 列 {df.shape[1]} 内存 {mem_mb:.1f} MB "
  f"完全重复行 {df.duplicated().sum():,}")
role = {"job_title": "名义", "city": "名义", "salary": "数量（文本区间）",
        "experience": "有序", "education": "有序", "company": "名义", "company_type": "名义"}
rows, conc = [], []
for c in df.columns:
    s = df[c]
    vc = s.value_counts()
    share = vc / len(df)
    rows.append({"字段": c, "中文含义": COLUMNS_CN[c], "类型角色": role[c],
                 "唯一值个数": s.nunique(), "示例值": vc.index[0],
                 "空值数": int(s.isna().sum()),
                 "空串数": int((s.fillna("").str.strip() == "").sum()),
                 "字符长度范围": f"{s.str.len().min()}-{s.str.len().max()}"})
    half = int((share.cumsum() < 0.5).sum()) + 1      # 覆盖 50% 记录所需的取值个数
    conc.append({"字段": c, "中文含义": COLUMNS_CN[c], "唯一值个数": len(vc),
                 "Top1占比%": round(share.iloc[0] * 100, 2),
                 "Top10占比%": round(share.iloc[:10].sum() * 100, 2),
                 "覆盖50%记录所需取值数": half,
                 "仅出现1次的取值数": int((vc == 1).sum()),
                 "仅出现1次的取值占比%": round((vc == 1).mean() * 100, 2),
                 "平均每个取值记录数": round(len(df) / len(vc), 2)})
ov = pd.DataFrame(rows)
conc = pd.DataFrame(conc)
ov.to_csv(os.path.join(PROCESSED_DIR, "overview_fields.csv"), index=False, encoding="utf-8-sig")
conc.to_csv(os.path.join(PROCESSED_DIR, "overview_concentration.csv"), index=False, encoding="utf-8-sig")
pd.set_option("display.width", 250); pd.set_option("display.max_columns", 20)
p("== 字段概览 ==\n", ov.to_string(index=False))
p("== 集中度 ==\n", conc.to_string(index=False))
p("== 前 6 行 ==\n", df.head(6).to_string())
fl = load_flagged()
keep = 1 - fl["flag_any"].mean()
p(f"== 过滤后保留比例 {keep:.2%}（{int((~fl['flag_any']).sum()):,} 行）")

# ---------------------------------------------------------------------------
# 图：各字段唯一值个数（对数轴横向条形）
# ---------------------------------------------------------------------------
o = ov.sort_values("唯一值个数")
fig, ax = plt.subplots(figsize=(9, 3.8), constrained_layout=True)
ylab = [f"{c}（{n}）" for c, n in zip(o["字段"], o["中文含义"])]
ax.barh(ylab, o["唯一值个数"], color=PALETTE[0], height=0.62)
for i, v in enumerate(o["唯一值个数"]):
    if v > 1e5:   # 大数值标在条内，避免与参考线重叠
        ax.text(v / 1.12, i, f"{v:,}", va="center", ha="right", fontsize=9.5, color="white")
    else:
        ax.text(v * 1.12, i, f"{v:,}", va="center", fontsize=9.5, color=INK_2)
ax.set_xscale("log"); ax.set_xlim(1, 1e6)
ax.set_xlabel("唯一值个数（对数轴）"); ax.grid(axis="y", visible=False)
save_fig(fig, "reports/stage1/figs/overview_cardinality.png")

# ---------------------------------------------------------------------------
# 字段—分析问题对应矩阵（2=核心字段，1=辅助字段）
# ---------------------------------------------------------------------------
qs = ["问题1\n职位差异度", "问题2\n职位画像", "问题3\n薪酬模式", "问题4\n地域画像", "问题5\n行业动态"]
mat = pd.DataFrame(
    [[2, 2, 2, 2, 2],    # job_title
     [1, 2, 2, 2, 1],    # city
     [2, 2, 2, 1, 2],    # salary
     [2, 2, 1, 1, 1],    # experience
     [2, 2, 1, 1, 1],    # education
     [1, 1, 1, 1, 2],    # company
     [2, 1, 2, 2, 2]],   # company_type
    index=list(df.columns), columns=qs)
mat.to_csv(os.path.join(PROCESSED_DIR, "overview_field_question_matrix.csv"), encoding="utf-8-sig")
p("== 矩阵核心字段数/问题 ==", (mat == 2).sum().tolist(), "每字段核心次数", (mat == 2).sum(axis=1).to_dict())
p("done")
