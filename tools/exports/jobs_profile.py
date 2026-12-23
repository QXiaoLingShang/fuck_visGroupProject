"""导出职位工作台的薪酬比较与来源行业数据。运行 uv run python tools/export_app.py。"""
from . import ROOT
import json


from enrich import load_enriched


def main():
    frame = load_enriched()
    profile = frame.loc[frame["job_family"].notna()]
    monthly = profile.loc[~profile["is_parttime"]]
    families = {}
    for job_family, group in monthly.groupby("job_family", sort=True, observed=True):
        families[job_family] = {
            "n": len(group),
            "sal": group["salary_mid_k"].quantile([0.25, 0.5, 0.75]).round(2).tolist(),
            "bachelor": round(float(group["edu_level"].ge(4).mean()), 4),
        }
    for job_family, group in profile.groupby("job_family", sort=True, observed=True):
        counts = group["company_type"].value_counts().sort_index()
        families[job_family]["industries"] = {
            industry.removeprefix("type_"): int(count)
            for industry, count in counts.items() if count > 0
        }

    output = {
        "monthly": {
            "n": len(monthly),
            "mean": round(float(monthly["salary_mid_k"].mean()), 2),
            "median": round(float(monthly["salary_mid_k"].median()), 2),
            "bachelor": round(float(monthly["edu_level"].ge(4).mean()), 4),
        },
        "families": families,
    }
    target = ROOT / "app" / "data" / "jobs-profile.js"
    header = "// 由 tools/export_app.py 生成，请勿手工编辑\n"
    data = json.dumps(output, ensure_ascii=False, separators=(",", ":"))
    target.write_text(header + "window.JOBVIS_JOBS_PROFILE = " + data + ";\n", encoding="utf-8", newline="\n")
    print(f"{target.relative_to(ROOT).as_posix()} · {len(families)} 个职位族，月薪口径 n={len(monthly):,}")
