"""从清洗后的表独立核算市场探索的同条件比较，生成答卷数字的核查日志。"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "analysis"))
from enrich import load_enriched


def compare(df, levels, minimum):
    if not isinstance(minimum, int) or isinstance(minimum, bool) or minimum < 1 or not levels:
        raise ValueError("请指定分层字段和正整数样本下限")
    if set(df.job_family.dropna()) != {"J44", "J38"}:
        return ["两组须均有记录，无法比较。"]
    grouped = df.groupby([*levels, "job_family"], observed=True).salary_mid_k
    n = grouped.size().unstack().fillna(0)
    weight = n.min(axis=1)
    weight = weight[weight >= minimum]
    means = grouped.mean().unstack().loc[weight.index]
    n = n.loc[weight.index]
    raw = df.groupby("job_family", observed=True).salary_mid_k.agg(["size", "mean"])
    out = [f"分层 {levels} 最小记录 {minimum} 层数 {len(n)} 总权重 {weight.sum():,.0f}"]
    if weight.empty:
        gap = raw.loc["J44", "mean"] - raw.loc["J38", "mean"]
        return out + [f"原始差距 {gap:.2f} 千元", "无共同层，保留和调整差距不可估计。"]
    covered = n.sum() / raw["size"]
    retained = (means * n).sum() / n.sum()
    adjusted = means.mul(weight, axis=0).sum() / weight.sum()
    if weight.sum() < 30:
        out.append("共同权重不足 30，仅供探索。")
    for family in raw.index:
        out.append(f"{family} 样本 {raw['size'][family]:,} 覆盖 {covered[family]:.1%} "
                   f"原始 {raw['mean'][family]:.4f} 保留 {retained[family]:.4f} 调整 {adjusted[family]:.4f}")
    for name, values in [("原始", raw["mean"]), ("保留", retained), ("调整", adjusted)]:
        gap = values["J44"] - values["J38"]
        out.append(f"{name}差距 {gap:.2f} 千元（{gap * 1000:,.0f} 元）")
    return out


def main():
    rows = load_enriched()
    sample = rows.loc[rows.job_family.isin(["J44", "J38"]) & ~rows.is_parttime]
    lines = []
    for fields in [[], ["city"], ["company_type"], ["city", "company_type"]]:
        for minimum in (5, 10, 30):
            lines.extend(compare(sample, ["edu_level", "exp_level", *fields], minimum))
    log = ROOT / "data/cache/logs/check_match.log"
    log.parent.mkdir(exist_ok=True, parents=True)
    log.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:30]))


if __name__ == "__main__":
    main()
