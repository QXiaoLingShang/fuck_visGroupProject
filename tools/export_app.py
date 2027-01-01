"""按依赖顺序生成补充数据。先运行 analysis/run_all.py。"""
import argparse
from contextlib import redirect_stdout
from importlib import import_module

from exports import ROOT

# city_spectrum 复用 pay_city 的口径，overview 读取二者的导出。
STEPS = ("collection", "jobs_profile", "pay_city", "city_spectrum",
         "overview", "enterprise_titles", "title_joint", "pay_sparse", "quotes", "evidence", "title_checks", "structure")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", choices=STEPS, help="仅更新单项，依赖数据必须已生成")
    args = parser.parse_args()
    logs = ROOT / "data/cache/logs"
    logs.mkdir(parents=True, exist_ok=True)
    for name in (args.only,) if args.only else STEPS:
        path = logs / f"export_{name}.log"
        print(f"{name} → {path.relative_to(ROOT)}", flush=True)
        module = import_module(f"exports.{name}")
        with path.open("w", encoding="utf-8") as log, redirect_stdout(log):
            module.main()
            print(f"{name} 已导出")


if __name__ == "__main__":
    main()
