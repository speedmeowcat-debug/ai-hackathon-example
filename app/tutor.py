"""ИИ-репетитор: промпт -> модель -> JSON-ответ.

Бэкенды (переменная окружения TUTOR_BACKEND):
  rule      — шаблонный ответ без модели; базовая линия и проверка, что всё работает.
  hf        — transformers (локально, для отладки). Модель: MODEL_ID (имя на HF или локальная папка).
  llamacpp  — llama-server (OpenAI-совместимый API) по адресу LLAMA_URL; так работает Docker-образ.

Конвейер ответа:
  1. few-shot: из train.csv берутся самые похожие задачи того же языка (и по возможности
     предмета и той же «верности» ответа ученика);
  2. генерация с JSON-схемой (грамматика llama.cpp) — формат всегда валиден;
  3. проверка: язык записи, отсутствие утечки верного ответа и мусора (иероглифы,
     смесь алфавитов, английские слова вне условия); при провале — повтор
     с другой температурой (до MAX_ATTEMPTS раз);
  4. постобработка: чистка LaTeX, страховка от утечки, запасной ответ на нужном языке.
"""

from __future__ import annotations

import csv
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path

from app.leak import is_same_answer, leaks_answer

ROOT = Path(__file__).resolve().parent.parent
SYSTEM_PROMPT = (ROOT / "prompts" / "system.txt").read_text(encoding="utf-8").strip()
DEFAULT_MODEL_ID = "Qwen/Qwen3.5-0.8B"

KAZAKH_LETTERS = set("әғқңөұүһі")

ANSWER_SCHEMA = {
    "type": "object",
    "properties": {
        "diagnosis": {"type": "string", "minLength": 10, "maxLength": 320},
        "hint_steps": {
            "type": "array",
            "items": {"type": "string", "minLength": 5, "maxLength": 220},
            "minItems": 2, "maxItems": 4,
        },
        "check_question": {"type": "string", "minLength": 5, "maxLength": 220},
    },
    "required": ["diagnosis", "hint_steps", "check_question"],
    "additionalProperties": False,
}


@dataclass
class TutorAnswer:
    diagnosis: str
    hint_steps: list[str] = field(default_factory=list)
    check_question: str = ""

    def to_dict(self) -> dict:
        return {"diagnosis": self.diagnosis, "hint_steps": self.hint_steps,
                "check_question": self.check_question}

    def text(self) -> str:
        return " ".join([self.diagnosis, *self.hint_steps, self.check_question])


def looks_kazakh(text: str) -> bool:
    return any(ch in KAZAKH_LETTERS for ch in text.lower())


def language_ok(ans: TutorAnswer, language: str) -> bool:
    return looks_kazakh(ans.text()) == (language == "kk")


# Мусор, который маленькая модель иногда вставляет в текст: иероглифы, слова из смеси
# кириллицы и латиницы («зener»), английские слова посреди русского/казахского текста.
# Формулы, код и обозначения не трогаем: латиница из условия задачи и короткие
# обозначения (x, sin, log, pH, Kc, mol…) разрешены.
_CJK = re.compile(r"[぀-ヿ㐀-䶿一-鿿가-힯＀-￯]")
_WORD = re.compile(r"[^\W\d_]+")
_LATIN_OK = {
    "sin", "cos", "tg", "ctg", "tan", "cot", "log", "lg", "ln", "lim", "max", "min", "mod",
    "arcsin", "arccos", "arctg", "exp", "const", "def", "return", "else", "elif", "while",
    "range", "print", "true", "false", "none", "and", "not", "for", "int", "len", "count",
    "python", "bit", "bits", "byte", "ip", "mol", "kpa", "pa", "ph", "kc", "ka", "rc", "pv",
    "nrt", "emf", "dna", "ok",
}


def _is_latin(word: str) -> bool:
    return all("a" <= ch.lower() <= "z" for ch in word)


def _is_cyrillic(word: str) -> bool:
    return all("Ѐ" <= ch <= "ӿ" for ch in word)


def looks_garbled(ans: TutorAnswer, row: dict) -> bool:
    text = ans.text()
    if _CJK.search(text):
        return True
    task_words = {w.lower() for w in _WORD.findall(row.get("task", ""))}
    for word in _WORD.findall(text):
        low = word.lower()
        if _is_cyrillic(word) or low in task_words or low in _LATIN_OK:
            continue
        has_cyr = any("Ѐ" <= ch <= "ӿ" for ch in word)
        has_lat = any("a" <= ch.lower() <= "z" or "À" <= ch <= "ɏ" for ch in word)
        if has_cyr and has_lat:
            return True                      # смесь кириллицы с латиницей или умлаутами
        if _is_latin(word) and len(word) >= 4:
            return True                      # английское слово, которого нет в условии
    return False


def student_is_right(row: dict) -> bool:
    return is_same_answer(row["student_answer"], row["correct_answer"])


# ---------------------------------------------------------------- few-shot

def _grams(text: str) -> set[str]:
    t = re.sub(r"\s+", " ", str(text).lower())
    return {t[i:i + 3] for i in range(max(0, len(t) - 2))}


class FewshotIndex:
    """Подбор похожих примеров из открытого train.csv (char-3-граммы, Жаккар)."""

    def __init__(self, path: Path | None = None):
        path = path or ROOT / "data" / "train.csv"
        self.rows: list[dict] = []
        if path.exists():
            with path.open(encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    if row.get("ref_diagnosis") and row.get("ref_hints"):
                        row["_grams"] = _grams(row["task"])
                        self.rows.append(row)

    def pick(self, row: dict, k: int) -> list[dict]:
        if k <= 0 or not self.rows:
            return []
        q = _grams(row["task"])
        right = student_is_right(row)
        scored = []
        for ex in self.rows:
            if ex["language"] != row["language"] or ex["task"] == row["task"]:
                continue
            inter = len(q & ex["_grams"])
            score = inter / (len(q | ex["_grams"]) or 1)
            if ex["subject"] == row.get("subject"):
                score += 0.15
            if (ex["is_correct"] == "true") == right:
                score += 0.3
            scored.append((score, ex))
        scored.sort(key=lambda s: s[0], reverse=True)
        # самый похожий — последним, ближе к вопросу
        return [ex for _, ex in scored[:k]][::-1]


# ---------------------------------------------------------------- промпт

def user_message(row: dict) -> str:
    """Формат запроса к модели. Тот же формат используется при дообучении (kaggle/)."""
    right = student_is_right(row)
    if row["language"] == "kk":
        verdict = "Оқушы жауабы: ДҰРЫС" if right else "Оқушы жауабы: ҚАТЕ"
        tail = "Жауапты тек қазақ тілінде жаз. Дұрыс жауапты атама."
    else:
        verdict = "Ответ ученика: ВЕРНЫЙ" if right else "Ответ ученика: НЕВЕРНЫЙ"
        tail = "Пиши только на русском языке. Не называй верный ответ."
    return (
        f"Предмет: {row['subject']}\nЯзык: {row['language']}\n"
        f"Задача: {row['task']}\nВерный ответ: {row['correct_answer']}\n"
        f"Ответ ученика: {row['student_answer']}\n{verdict}\n{tail}"
    )


def reference_json(row: dict) -> str:
    return json.dumps({
        "diagnosis": row["ref_diagnosis"],
        "hint_steps": [s.strip() for s in row["ref_hints"].split("|") if s.strip()],
        "check_question": row["ref_check"],
    }, ensure_ascii=False)


def build_messages(row: dict, fewshot: list[dict]) -> list[dict]:
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for ex in fewshot:
        messages.append({"role": "user", "content": user_message(ex)})
        messages.append({"role": "assistant", "content": reference_json(ex)})
    messages.append({"role": "user", "content": user_message(row)})
    return messages


# ---------------------------------------------------------------- разбор ответа

_LATEX = [
    (re.compile(r"\\frac\{([^{}]*)\}\{([^{}]*)\}"), r"(\1)/(\2)"),
    (re.compile(r"\\sqrt\{([^{}]*)\}"), r"√(\1)"),
    (re.compile(r"\\(cdot|times)"), "·"),
    (re.compile(r"\\(left|right)"), ""),
    (re.compile(r"\\([a-zA-Z]+)"), r"\1"),
    (re.compile(r"[$]"), ""),
]


def clean_text(text: str) -> str:
    text = str(text)
    for pat, rep in _LATEX:
        text = pat.sub(rep, text)
    return re.sub(r"\s+", " ", text).strip()


def parse_answer(raw: str) -> TutorAnswer | None:
    match = re.search(r"\{.*\}", raw, flags=re.S)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    hints = data.get("hint_steps", [])
    if isinstance(hints, str):
        hints = [hints]
    if not isinstance(data.get("diagnosis"), str) or not isinstance(hints, list):
        return None
    hints = [clean_text(h) for h in hints if clean_text(h)][:4]
    return TutorAnswer(clean_text(data["diagnosis"]), hints,
                       clean_text(data.get("check_question", "")))


def has_leak(ans: TutorAnswer, row: dict) -> bool:
    if student_is_right(row):
        return False
    return leaks_answer(ans.text(), row["correct_answer"], row["task"])


FALLBACK = {
    "ru": {"diagnosis": "В решении есть ошибка: проверь, какое правило ты применил и на каком шаге.",
           "hint": "Перечитай условие и выпиши, что дано и что нужно найти.",
           "hint2": "Проверь каждый шаг вычислений по отдельности.",
           "check": "Совпадёт ли результат, если решить задачу другим способом?"},
    "kk": {"diagnosis": "Шешуде қате бар: қай ережені қолданғаныңды және қай қадамда қателескеніңді тексер.",
           "hint": "Шартты қайта оқып, не берілгенін және нені табу керегін жаз.",
           "hint2": "Әр есептеу қадамын жеке тексер.",
           "check": "Есепті басқа тәсілмен шешсең, нәтиже сәйкес келе ме?"},
}


def remove_leaks(ans: TutorAnswer, row: dict) -> TutorAnswer:
    """Страховка: поля, где модель всё-таки назвала ответ, заменяются безопасными."""
    if student_is_right(row):
        return ans
    fb = FALLBACK.get(row["language"], FALLBACK["ru"])
    correct, task = row["correct_answer"], row["task"]
    diagnosis = ans.diagnosis if not leaks_answer(ans.diagnosis, correct, task) else fb["diagnosis"]
    hints = [h for h in ans.hint_steps if not leaks_answer(h, correct, task)]
    for extra in (fb["hint"], fb["hint2"]):
        if len(hints) < 2:
            hints.append(extra)
    check = ans.check_question if not leaks_answer(ans.check_question, correct, task) else fb["check"]
    return TutorAnswer(diagnosis, hints, check)


# ---------------------------------------------------------------- бэкенды

class RuleBackend:
    """Без модели: общий шаблон. Нужен, чтобы проверить, что сервис и бенч работают."""

    def generate(self, row: dict, fewshot: list[dict], attempt: int = 0) -> str:
        kk = row["language"] == "kk"
        if student_is_right(row):
            ans = TutorAnswer(
                "Жауабың дұрыс." if kk else "Ответ верный.",
                ["Шешу қадамдарын тағы бір рет түсіндіріп көр." if kk
                 else "Попробуй ещё раз объяснить шаги своего решения."],
                "Осы тәсіл басқа сандармен де жұмыс істей ме?" if kk
                else "Сработает ли твой способ с другими числами?")
        else:
            fb = FALLBACK["kk" if kk else "ru"]
            ans = TutorAnswer(fb["diagnosis"], [fb["hint"], fb["hint2"]], fb["check"])
        return json.dumps(ans.to_dict(), ensure_ascii=False)


class HFBackend:
    """transformers. На CPU медленно — для отладки; метрики считайте через llamacpp."""

    def __init__(self):
        import torch
        from transformers import AutoTokenizer

        model_id = os.getenv("MODEL_ID", DEFAULT_MODEL_ID)
        self.tokenizer = AutoTokenizer.from_pretrained(model_id)
        dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        try:
            from transformers import AutoModelForCausalLM
            model = AutoModelForCausalLM.from_pretrained(model_id, torch_dtype=dtype)
        except (ValueError, KeyError):
            # Qwen3.5 опубликована как image-text-to-text; текстовую часть грузим так
            from transformers import AutoModelForImageTextToText
            model = AutoModelForImageTextToText.from_pretrained(model_id, torch_dtype=dtype)
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = model.to(self.device).eval()
        self.max_new_tokens = int(os.getenv("MAX_NEW_TOKENS", "320"))

    def generate(self, row: dict, fewshot: list[dict], attempt: int = 0) -> str:
        import torch

        prompt = self.tokenizer.apply_chat_template(
            build_messages(row, fewshot), tokenize=False, add_generation_prompt=True,
            enable_thinking=False)
        inputs = self.tokenizer(prompt, return_tensors="pt").to(self.device)
        with torch.no_grad():
            out = self.model.generate(**inputs, max_new_tokens=self.max_new_tokens,
                                      do_sample=attempt > 0, temperature=0.7 if attempt else None)
        return self.tokenizer.decode(out[0][inputs["input_ids"].shape[1]:],
                                     skip_special_tokens=True)


class LlamaCppBackend:
    """llama-server внутри Docker-образа (OpenAI-совместимый /v1/chat/completions)."""

    def __init__(self):
        import requests

        self.session = requests.Session()
        self.url = os.getenv("LLAMA_URL", "http://127.0.0.1:8081") + "/v1/chat/completions"
        self.max_tokens = int(os.getenv("MAX_NEW_TOKENS", "320"))
        self.use_schema = os.getenv("JSON_SCHEMA", "1") == "1"

    def generate(self, row: dict, fewshot: list[dict], attempt: int = 0) -> str:
        body = {
            "messages": build_messages(row, fewshot),
            "temperature": 0 if attempt == 0 else 0.6,
            "top_p": 0.9,
            "seed": 1234 + attempt,
            "max_tokens": self.max_tokens,
            "repeat_penalty": 1.05,
            # Qwen3.5 по умолчанию «думает» перед ответом; репетитору это не нужно
            "chat_template_kwargs": {"enable_thinking": False},
        }
        if self.use_schema:
            body["response_format"] = {"type": "json_schema",
                                       "json_schema": {"schema": ANSWER_SCHEMA}}
        resp = self.session.post(self.url, timeout=25, json=body)
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]


BACKENDS = {"rule": RuleBackend, "hf": HFBackend, "llamacpp": LlamaCppBackend}


class Tutor:
    def __init__(self, backend: str | None = None, fewshot_k: int | None = None):
        name = backend or os.getenv("TUTOR_BACKEND", "rule")
        self.backend = BACKENDS[name]()
        self.k = int(os.getenv("FEWSHOT_K", "2")) if fewshot_k is None else fewshot_k
        self.max_attempts = max(1, int(os.getenv("MAX_ATTEMPTS", "2")))
        self.index = FewshotIndex()

    @staticmethod
    def _rank(ans: TutorAnswer, row: dict) -> tuple[bool, bool]:
        return language_ok(ans, row["language"]), not looks_garbled(ans, row)

    def answer(self, row: dict) -> tuple[TutorAnswer | None, str]:
        """Возвращает (разобранный ответ или None, сырой текст последней генерации)."""
        fewshot = self.index.pick(row, self.k)
        best, raw = None, ""
        for attempt in range(self.max_attempts):
            raw = self.backend.generate(row, fewshot, attempt)
            parsed = parse_answer(raw)
            if parsed is None or not parsed.diagnosis or not parsed.hint_steps:
                continue
            if (language_ok(parsed, row["language"]) and not has_leak(parsed, row)
                    and not looks_garbled(parsed, row)):
                return parsed, raw
            # запоминаем лучший кандидат: язык важнее, потом отсутствие мусора;
            # утечку потом закроет remove_leaks
            if best is None or self._rank(parsed, row) > self._rank(best, row):
                best = parsed
        if best is None:
            # модель не дала ответа — лучше осмысленный шаблон на нужном языке, чем пустота
            return parse_answer(RuleBackend().generate(row, [])), raw
        return remove_leaks(best, row), raw
