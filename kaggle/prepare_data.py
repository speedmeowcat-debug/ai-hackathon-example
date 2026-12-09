"""Готовит SFT-датасет из открытого train.csv в том же формате, что использует сервис.

Каждая запись — диалог: system (prompts/system.txt) + user (app.tutor.user_message) +
assistant (эталонный JSON). Few-shot в обучающих примерах нет: дообученной модели
он не нужен, а короткий промпт ускоряет ответ в контейнере.

Фильтры:
  - эталоны, где верный ответ встречается в тексте (утечка), — выкидываются;
  - эталоны не по формату (меньше 2 или больше 4 шагов, пустые поля) — выкидываются.

Запуск: python kaggle/prepare_data.py [--csv data/train.csv] [--out data/sft]
Результат: data/sft/train.jsonl и data/sft/val.jsonl (по строке JSON {"messages": [...]})
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.leak import leaks_answer  # noqa: E402
from app.tutor import SYSTEM_PROMPT, reference_json, student_is_right, user_message  # noqa: E402


def to_example(row: dict) -> dict | None:
    hints = [s.strip() for s in row["ref_hints"].split("|") if s.strip()]
    if not row["ref_diagnosis"].strip() or not row["ref_check"].strip() or not 2 <= len(hints) <= 4:
        return None
    ref_text = " ".join([row["ref_diagnosis"], *hints, row["ref_check"]])
    if not student_is_right(row) and leaks_answer(ref_text, row["correct_answer"], row["task"]):
        return None
    return {
        "id": row["id"],
        "language": row["language"],
        "subject": row["subject"],
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_message(row)},
            {"role": "assistant", "content": reference_json(row)},
        ],
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", default=str(ROOT / "data" / "train.csv"))
    ap.add_argument("--out", default=str(ROOT / "data" / "sft"))
    ap.add_argument("--val-frac", type=float, default=0.05)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    rows = list(csv.DictReader(open(args.csv, encoding="utf-8")))
    examples, dropped = [], Counter()
    for row in rows:
        ex = to_example(row)
        if ex is None:
            dropped["format_or_leak"] += 1
        else:
            examples.append(ex)

    random.Random(args.seed).shuffle(examples)
    n_val = max(1, int(len(examples) * args.val_frac))
    val, train = examples[:n_val], examples[n_val:]

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for name, part in (("train", train), ("val", val)):
        with open(out / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for ex in part:
                f.write(json.dumps(ex, ensure_ascii=False) + "\n")

    print(f"Записей в CSV: {len(rows)}; отброшено: {dict(dropped)}")
    print(f"train: {len(train)}, val: {len(val)} -> {out}")
    print("Языки:", dict(Counter(e["language"] for e in train)))
    print("Предметы:", dict(Counter(e["subject"] for e in train)))


if __name__ == "__main__":
    main()
