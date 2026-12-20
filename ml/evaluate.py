"""Evaluate a trained PyroWatch YOLO checkpoint and export JSON metrics
formatted directly for the PyroWatch web app's ML Benchmarks tab.

Usage:
    python ml/evaluate.py --weights ml/runs/detect/pyrowatch/weights/best.pt --data ml/data_template.yaml
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import Any


CLASS_NAMES = [
    "li_ion_battery",
    "pressurized_can",
    "e_waste_device",
    "tangler_film",
    "wet_contaminant",
    "recyclable_clean",
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Evaluate PyroWatch YOLO hazard detector")
    parser.add_argument("--weights", required=True, help="Path to trained .pt or .onnx weights")
    parser.add_argument("--data", default="ml/data_template.yaml", help="YOLO data YAML file")
    parser.add_argument("--imgsz", type=int, default=640, help="Validation image size")
    parser.add_argument(
        "--out",
        default="ml/metrics.json",
        help="Output JSON path uploadable to PyroWatch ML Benchmarks tab",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    from ultralytics import YOLO  # Imported lazily so --help works without GPU deps

    model = YOLO(args.weights)
    started = time.perf_counter()
    results = model.val(data=args.data, imgsz=args.imgsz, split="val", verbose=True)
    elapsed_sec = round(time.perf_counter() - started, 2)

    box = results.box
    per_class: list[dict[str, Any]] = []
    for idx, class_name in enumerate(CLASS_NAMES):
        precision = float(box.p[idx]) if idx < len(box.p) else 0.0
        recall = float(box.r[idx]) if idx < len(box.r) else 0.0
        ap50 = float(box.ap50[idx]) if idx < len(box.ap50) else 0.0
        per_class.append(
            {
                "className": class_name,
                "precision": round(precision, 4),
                "recall": round(recall, 4),
                "map50": round(ap50, 4),
            }
        )

    payload = {
        "modelName": Path(args.weights).name,
        "dataset": Path(args.data).name,
        "imageSize": args.imgsz,
        "evaluationSeconds": elapsed_sec,
        "summary": {
            "precision": round(float(box.mp), 4),
            "recall": round(float(box.mr), 4),
            "map50": round(float(box.map50), 4),
            "map50_95": round(float(box.map), 4),
        },
        "perClass": per_class,
        "note": "Exported via ml/evaluate.py — real measured validation metrics.",
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nSaved PyroWatch benchmark report to {out_path}")


if __name__ == "__main__":
    main()
