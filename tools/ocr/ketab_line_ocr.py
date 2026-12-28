#!/usr/bin/env python3
"""Run Ketab OCR (ONNX, ~28 MB for line mode) over page images.

Examples:
    python tools/ocr/ketab_line_ocr.py --out .ael-work/ocr page1.png page2.png
    python tools/ocr/ketab_line_ocr.py --version v10 scan.jpg
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

from ketab_ocr import KetabOCR


def main() -> int:
    parser = argparse.ArgumentParser(description="Persian line OCR with Ketab OCR (ONNX).")
    parser.add_argument("images", nargs="+", help="Input image files (PNG/JPG/TIFF/WEBP).")
    parser.add_argument("--out", help="Output directory (default: next to each image).")
    parser.add_argument("--version", default="v10", help="Reader model version (default: v10).")
    parser.add_argument(
        "--model",
        help="Path to a local reader .onnx file (skips the Hub download of the reader).",
    )
    args = parser.parse_args()

    out_dir = Path(args.out) if args.out else None
    if out_dir:
        out_dir.mkdir(parents=True, exist_ok=True)

    started = time.time()
    ocr = KetabOCR(args.model) if args.model else KetabOCR.from_hub(args.version)
    print(f"reader ready in {time.time() - started:.1f}s", flush=True)

    for image in args.images:
        path = Path(image)
        t0 = time.time()
        text = ocr.read(path)
        target_dir = out_dir or path.parent
        target = target_dir / f"{path.stem}.txt"
        target.write_text(text, encoding="utf-8")
        print(f"{path.name}: {len(text)} chars in {time.time() - t0:.1f}s -> {target}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
