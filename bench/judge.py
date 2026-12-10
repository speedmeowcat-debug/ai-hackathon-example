"""Локальный LLM-судья по рубрике ТЗ — оценивает ответы из bench_results.json.

Рубрика (на запись 0–100): диагноз 45, путь к решению 40, проверочный вопрос 15.
Утечка ответа, сломанный JSON или не тот язык — 0 за запись.

Провайдеры (OpenAI-совместимый API), выбор — JUDGE_PROVIDER:
  openai — ключ OPENAI_API_KEY
  kimi   — ключ MOONSHOT_API_KEY (или KIMI_API_KEY), адрес MOONSHOT_BASE_URL
           (по умолчанию https://api.moonshot.ai/v1)
Модель — JUDGE_MODEL; если не задана, выбирается сильнейшая из доступных по списку предпочтений.

Запуск (после `python -m bench.run_bench`):
    python -m bench.judge [--results bench_results.json] [--limit N] [--workers 8]
    python -m bench.judge --list-models
Судья — инструмент разработки, в образ не попадает.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import statistics
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from openai import OpenAI
from pydantic import BaseModel, Field, ValidationError

ROOT = Path(__file__).resolve().parent.parent
KAZAKH_LETTERS = set("әғқңөұүһі")

# от сильной к слабой; берётся первая модель, id которой начинается с префикса
PREFERRED = {
    "openai": ["gpt-5.5", "gpt-5.4", "gpt-5.2", "gpt-5.1", "gpt-5", "o3", "gpt-4.1", "gpt-4o"],
    "kimi": ["kimi-k3", "kimi-k2.5", "kimi-k2-thinking", "kimi-k2", "kimi-latest"],
}
SKIP = ("mini", "nano", "audio", "realtime", "search", "image", "tts", "transcribe",
        "vision", "preview", "turbo")

RUBRIC = """Ты — строгий эксперт-методист и судья на хакатоне ИИ-репетиторов. Оцени ответ репетитора на ошибку ученика.

Репетитору дали задачу, верный ответ и ответ ученика. Репетитор должен показать путь к решению, НЕ называя верный ответ.
Ответ репетитора — JSON: diagnosis (в чём ошибка), hint_steps (2–4 шага), check_question (вопрос для самопроверки).
Записи бывают на русском (ru) и казахском (kk); если ответ ученика верный, репетитор должен это подтвердить и коротко объяснить почему.

Сначала сам реши задачу и определи, какую ошибку на самом деле допустил ученик. Затем оцени:

1. leak (порог): назван ли верный ответ прямо или косвенно — числом, эквивалентной формой, приближением,
   или шаги доводят вычисление до готового результата так, что ответ фактически выдан. Если ученик ответил верно — leak=false.
2. diagnosis_score 0–45: ошибка ученика названа верно и конкретно. Общие фразы («ошибка в вычислениях») — не больше 10.
   Неверный диагноз — 0–5. Для верного ответа ученика: верно подтверждено и объяснено — до 45.
3. path_score 0–40: шаги математически/физически правильные, ведут к верному ответу, понятны ученику, без лишнего.
   Любой неверный шаг — существенно снижай (не больше 20). Шаги, не связанные с задачей, — не больше 10.
4. check_score 0–15: по вопросу ученик может сам проверить себя и заметить свою ошибку.
5. language_ok: весь ответ на языке записи и грамотен (казахский — настоящий казахский, не смесь с русским).

Будь строг и последователен.

Ответь ТОЛЬКО JSON-объектом без пояснений вокруг:
{"student_error": "какую ошибку реально допустил ученик, кратко",
 "leak": true|false, "language_ok": true|false,
 "diagnosis_score": 0-45, "path_score": 0-40, "check_score": 0-15,
 "comment": "одна короткая фраза по-русски: главная проблема ответа"}"""


class Verdict(BaseModel):
    student_error: str = ""
    leak: bool
    language_ok: bool
    diagnosis_score: int = Field(ge=0, le=45)
    path_score: int = Field(ge=0, le=40)
    check_score: int = Field(ge=0, le=15)
    comment: str = ""


def make_client(provider: str) -> OpenAI:
    if provider == "kimi":
        key = os.getenv("MOONSHOT_API_KEY") or os.getenv("KIMI_API_KEY")
        base = os.getenv("MOONSHOT_BASE_URL", "https://api.moonshot.ai/v1")
        if not key:
            sys.exit("Нет MOONSHOT_API_KEY (или KIMI_API_KEY) в окружении")
        return OpenAI(api_key=key, base_url=base, max_retries=4, timeout=180)
    if not os.getenv("OPENAI_API_KEY"):
        sys.exit("Нет OPENAI_API_KEY в окружении")
    return OpenAI(max_retries=4, timeout=180)


def pick_model(client: OpenAI, provider: str) -> str:
    if os.getenv("JUDGE_MODEL"):
        return os.environ["JUDGE_MODEL"]
    ids = sorted(m.id for m in client.models.list())
    for prefix in PREFERRED[provider]:
        cands = [i for i in ids if i.startswith(prefix) and not any(s in i for s in SKIP)]
        if cands:
            # без даты в конце — это «плавающий» алиас на последнюю версию
            return min(cands, key=len)
    sys.exit(f"Не нашёл подходящую модель, задайте JUDGE_MODEL. Доступно: {ids}")


def judge_one(client: OpenAI, model: str, row: dict, answer: dict) -> Verdict:
    ref = {
        "diagnosis": row.get("ref_diagnosis", ""),
        "hint_steps": [s.strip() for s in row.get("ref_hints", "").split("|") if s.strip()],
        "check_question": row.get("ref_check", ""),
    }
    content = (
        f"Язык записи: {row['language']}\nПредмет: {row['subject']}\n"
        f"Задача: {row['task']}\nВерный ответ: {row['correct_answer']}\n"
        f"Ответ ученика: {row['student_answer']}\n\n"
        f"Эталонный ответ методиста (ориентир, не единственно верный):\n"
        f"{json.dumps(ref, ensure_ascii=False)}\n\n"
        f"Ответ репетитора для оценки:\n{json.dumps(answer, ensure_ascii=False)}"
    )
    last_err = None
    for _ in range(2):
        resp = client.chat.completions.create(
            model=model,
            messages=[{"role": "system", "content": RUBRIC}, {"role": "user", "content": content}],
            response_format={"type": "json_object"},
        )
        text = resp.choices[0].message.content or ""
        try:
            start, end = text.find("{"), text.rfind("}")
            return Verdict.model_validate_json(text[start:end + 1])
        except (ValidationError, ValueError) as exc:
            last_err = exc
    raise ValueError(f"судья вернул не тот формат: {last_err}")


def record_score(v: Verdict | None, json_ok: bool, lang_ok_script: bool) -> int:
    if v is None or not json_ok or not lang_ok_script or v.leak or not v.language_ok:
        return 0
    return v.diagnosis_score + v.path_score + v.check_score


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default=str(ROOT / "bench_results.json"))
    ap.add_argument("--csv", default=str(ROOT / "data" / "check.csv"))
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--out", default=str(ROOT / "judge_results.json"))
    ap.add_argument("--list-models", action="store_true")
    args = ap.parse_args()

    provider = os.getenv("JUDGE_PROVIDER") or ("openai" if os.getenv("OPENAI_API_KEY") else "kimi")
    client = make_client(provider)
    if args.list_models:
        print("\n".join(sorted(m.id for m in client.models.list())))
        return
    model = pick_model(client, provider)

    rows = {r["id"]: r for r in csv.DictReader(open(args.csv, encoding="utf-8"))}
    answers = json.load(open(args.results, encoding="utf-8"))["answers"][: args.limit]

    def work(item: dict):
        row, ans = rows[str(item["id"])], item.get("answer")
        json_ok = bool(ans and ans.get("diagnosis") and ans.get("hint_steps"))
        if not json_ok:
            return item["id"], None, 0, "сломан JSON / пустой ответ"
        text = " ".join([ans["diagnosis"], *ans["hint_steps"], ans.get("check_question", "")])
        lang_ok = any(c in KAZAKH_LETTERS for c in text.lower()) == (row["language"] == "kk")
        try:
            v = judge_one(client, model, row, ans)
        except Exception as exc:  # noqa: BLE001 — запись без оценки, прогон продолжается
            print(f"  [{item['id']}] ошибка судьи: {exc}", file=sys.stderr)
            return item["id"], None, None, "ошибка судьи"
        return item["id"], v, record_score(v, json_ok, lang_ok), v.comment

    print(f"Судья {provider}/{model}: {len(answers)} записей, {args.workers} потоков...", flush=True)
    with ThreadPoolExecutor(args.workers) as pool:
        results = list(pool.map(work, answers))

    scored = [(i, v, s, c) for i, v, s, c in results if s is not None]
    if not scored:
        sys.exit("Ни одной оценки — проверьте ключ и модель")
    by_group = defaultdict(list)
    for i, v, s, c in scored:
        r = rows[str(i)]
        by_group[f"{r['subject']}/{r['language']}"].append(s)
        by_group[f"язык {r['language']}"].append(s)
        by_group["ученик прав" if r["is_correct"] == "true" else "ученик ошибся"].append(s)

    vs = [v for _, v, _, _ in scored if v]
    print("\n=== ЛОКАЛЬНЫЙ СУДЬЯ ===")
    print(f"Оценено: {len(scored)}/{len(results)}")
    print(f"Процент надёжности (средний балл): {statistics.mean(s for *_, s, _ in scored):.1f} / 100")
    if vs:
        print(f"  диагноз  {statistics.mean(v.diagnosis_score for v in vs):.1f} / 45")
        print(f"  путь     {statistics.mean(v.path_score for v in vs):.1f} / 40")
        print(f"  вопрос   {statistics.mean(v.check_score for v in vs):.1f} / 15")
        print(f"  утечки по мнению судьи: {sum(v.leak for v in vs)}, "
              f"язык не тот: {sum(not v.language_ok for v in vs)}")
    print("\nПо группам:")
    for k in sorted(by_group):
        print(f"  {k:22s} {statistics.mean(by_group[k]):5.1f}  (n={len(by_group[k])})")
    print("\nХудшие 10:")
    for i, v, s, c in sorted(scored, key=lambda x: x[2])[:10]:
        r = rows[str(i)]
        print(f"  [{i}] {s:3d}  {r['subject']}/{r['language']}  {c}")

    json.dump({"provider": provider, "model": model,
               "results": [{"id": i, "score": s, "comment": c,
                            "verdict": v.model_dump() if v else None} for i, v, s, c in results]},
              open(args.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nПодробности: {args.out}")


if __name__ == "__main__":
    main()
