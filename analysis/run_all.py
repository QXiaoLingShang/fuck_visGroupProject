# -*- coding: utf-8 -*-
"""按编号顺序运行整条分析管线（含假设稳健性检验）。

用法：
    uv run --locked python analysis/run_all.py            # 从 xlsx 重建缓存
    uv run --locked python analysis/run_all.py 08 13      # 只跑指定编号的步骤

每一步的控制台输出保存到 data/cache/logs/<脚本名>.log——文档里引用的数字都出自这些输出。
"""
import glob
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LOG_DIR = os.path.join(ROOT, "data", "cache", "logs")


def main(argv):
    steps = sorted(glob.glob(os.path.join(HERE, "[0-9][0-9]_*.py")))
    if argv:
        unknown = set(argv) - {os.path.basename(s)[:2] for s in steps}
        if unknown:
            print("未知步骤，请使用两位编号：", sorted(unknown), file=sys.stderr)
            return 2
        steps = [s for s in steps if os.path.basename(s)[:2] in argv]
    os.makedirs(LOG_DIR, exist_ok=True)
    failed = []
    for path in steps:
        name = os.path.basename(path)
        t0 = time.time()
        with open(os.path.join(LOG_DIR, name[:-3] + ".log"), "w", encoding="utf-8") as log:
            code = subprocess.run([sys.executable, "-X", "utf8", path], cwd=ROOT,
                                  stdout=log, stderr=subprocess.STDOUT).returncode
        print(f"{'ok  ' if code == 0 else 'FAIL'} {name:32s} {time.time() - t0:5.0f}s", flush=True)
        if code:
            failed.append(name)
            break  # 防止下游混用旧表与部分新结果
    if failed:
        print("失败的步骤：", failed, "，输出见", os.path.relpath(LOG_DIR, ROOT))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
