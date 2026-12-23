"""补充导出的共用路径与数据读取。"""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
APP_DATA = ROOT / "app/data"
PROCESSED = ROOT / "data/processed"
sys.path.insert(0, str(ROOT / "analysis"))


def read_app_data(name, variable):
    """读取生成的 JS 数据赋值，不执行浏览器脚本。"""
    source = (APP_DATA / name).read_text(encoding="utf-8")
    _, marker, payload = source.partition(f"window.{variable}")
    if not marker or not payload.lstrip().startswith("="):
        raise ValueError(f"{name} 未找到 {variable} 数据")
    return json.loads(payload.lstrip()[1:].strip().removesuffix(";"))
