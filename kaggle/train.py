"""LoRA-дообучение Qwen3.5-0.8B на SFT-данных (kaggle/prepare_data.py) и слияние весов.

Loss считается только по ответу ассистента (JSON), промпт замаскирован.
Формат промпта — тот же chat template с enable_thinking=False, что и в сервисе.

Запуск:
    python kaggle/train.py --model Qwen/Qwen3.5-0.8B --data data/sft --out out
Результат:
    out/lora/    — адаптер LoRA
    out/merged/  — полная модель с влитыми весами (вход для convert_hf_to_gguf.py)
"""

from __future__ import annotations

import argparse
import json
import math
import random
import shutil
import time
from pathlib import Path

import torch
from peft import LoraConfig, get_peft_model
from torch.utils.data import DataLoader
from transformers import AutoModelForCausalLM, AutoTokenizer, get_cosine_schedule_with_warmup

TARGET_MODULES = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj",
                  "in_proj_qkv", "in_proj_z", "out_proj"]


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.open(encoding="utf-8") if line.strip()]


def encode(tok, messages: list[dict], max_len: int) -> dict | None:
    prompt = tok.apply_chat_template(messages[:-1], tokenize=False, add_generation_prompt=True,
                                     enable_thinking=False)
    target = messages[-1]["content"] + "<|im_end|>\n"
    p_ids = tok(prompt, add_special_tokens=False)["input_ids"]
    t_ids = tok(target, add_special_tokens=False)["input_ids"]
    ids = p_ids + t_ids
    if len(ids) > max_len:
        return None
    return {"input_ids": ids, "labels": [-100] * len(p_ids) + t_ids}


def safe_eval(model, loader, device, label: str) -> None:
    try:
        print(f"{label}: {evaluate(model, loader, device):.4f}", flush=True)
    except Exception as e:  # оценка вспомогательная — обучение из-за неё не прерываем
        print(f"{label}: пропущено ({type(e).__name__}: {e})", flush=True)


def collate(batch: list[dict], pad_id: int) -> dict:
    n = max(len(b["input_ids"]) for b in batch)
    ids = torch.full((len(batch), n), pad_id, dtype=torch.long)
    labels = torch.full((len(batch), n), -100, dtype=torch.long)
    mask = torch.zeros((len(batch), n), dtype=torch.long)
    for i, b in enumerate(batch):
        k = len(b["input_ids"])
        ids[i, :k] = torch.tensor(b["input_ids"])
        labels[i, :k] = torch.tensor(b["labels"])
        mask[i, :k] = 1
    return {"input_ids": ids, "labels": labels, "attention_mask": mask}


@torch.no_grad()
def evaluate(model, loader, device) -> float:
    model.eval()
    total, count = 0.0, 0
    for batch in loader:
        batch = {k: v.to(device) for k, v in batch.items()}
        out = model(**batch)
        n = (batch["labels"] != -100).sum().item()
        total += out.loss.item() * n
        count += n
    model.train()
    return total / max(count, 1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="Qwen/Qwen3.5-0.8B")
    ap.add_argument("--data", default="data/sft")
    ap.add_argument("--out", default="out")
    ap.add_argument("--epochs", type=float, default=2.0)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--grad-accum", type=int, default=4)
    ap.add_argument("--rank", type=int, default=32)
    ap.add_argument("--alpha", type=int, default=64)
    ap.add_argument("--dropout", type=float, default=0.05)
    ap.add_argument("--max-len", type=int, default=1024)
    ap.add_argument("--max-steps", type=int, default=0, help="для смоук-теста; 0 = по эпохам")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="взять первые N train-примеров (после перемешивания); 0 = все")
    ap.add_argument("--val-limit", type=int, default=0, help="ограничить val; 0 = весь")
    ap.add_argument("--no-grad-ckpt", action="store_true", help="без gradient checkpointing (быстрее, больше памяти)")
    args = ap.parse_args()

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        device = "cuda"
        # T4 не умеет bf16 — учим в fp32 (0.8B помещается), на Ampere+ — bf16
        dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
    elif torch.backends.mps.is_available():
        device, dtype = "mps", torch.float32
    else:
        device, dtype = "cpu", torch.float32
    print(f"device={device} dtype={dtype}")

    tok = AutoTokenizer.from_pretrained(args.model)
    pad_id = tok.pad_token_id if tok.pad_token_id is not None else tok.eos_token_id

    data = Path(args.data)
    train = [e for e in (encode(tok, x["messages"], args.max_len) for x in load_jsonl(data / "train.jsonl")) if e]
    val = [e for e in (encode(tok, x["messages"], args.max_len) for x in load_jsonl(data / "val.jsonl")) if e]
    if args.limit:
        random.Random(args.seed).shuffle(train)
        train = train[: args.limit]
    if args.val_limit:
        val = val[: args.val_limit]
    lens = sorted(len(e["input_ids"]) for e in train)
    print(f"train={len(train)} val={len(val)} len median={lens[len(lens)//2]} max={lens[-1]}")

    # use_kernels=False: не подгружать ядра из HF Hub (на T4 они упираются в shared memory)
    model = AutoModelForCausalLM.from_pretrained(args.model, dtype=dtype, use_kernels=False).to(device)
    model.config.use_cache = False
    if not args.no_grad_ckpt:
        model.gradient_checkpointing_enable()
        model.enable_input_require_grads()
    model = get_peft_model(model, LoraConfig(
        r=args.rank, lora_alpha=args.alpha, lora_dropout=args.dropout,
        target_modules=TARGET_MODULES, task_type="CAUSAL_LM"))
    model.print_trainable_parameters()

    train_loader = DataLoader(train, batch_size=args.batch, shuffle=True,
                              collate_fn=lambda b: collate(b, pad_id))
    val_loader = DataLoader(val, batch_size=args.batch, collate_fn=lambda b: collate(b, pad_id))
    steps_per_epoch = math.ceil(len(train_loader) / args.grad_accum)
    total_steps = args.max_steps or int(steps_per_epoch * args.epochs)
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=args.lr,
                            weight_decay=0.0)
    sched = get_cosine_schedule_with_warmup(opt, int(0.05 * total_steps), total_steps)

    safe_eval(model, val_loader, device, "val loss до обучения")
    step, micro, t0 = 0, 0, time.time()
    model.train()
    while step < total_steps:
        for batch in train_loader:
            batch = {k: v.to(device) for k, v in batch.items()}
            loss = model(**batch).loss / args.grad_accum
            loss.backward()
            micro += 1
            if micro % args.grad_accum:
                continue
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            opt.zero_grad(set_to_none=True)
            step += 1
            if step % 10 == 0 or step == 1:
                print(f"step {step}/{total_steps} loss {loss.item() * args.grad_accum:.4f} "
                      f"lr {sched.get_last_lr()[0]:.2e} {time.time() - t0:.0f}s", flush=True)
            if step % max(1, steps_per_epoch // 2) == 0 and step < total_steps:
                safe_eval(model, val_loader, device, "  val loss")
            if step >= total_steps:
                break
    out = Path(args.out)
    model.save_pretrained(out / "lora")  # сохраняем до финальной оценки, чтобы её сбой не потерял веса
    safe_eval(model, val_loader, device, "val loss после обучения")
    merged = model.merge_and_unload()
    merged.config.use_cache = True
    merged = merged.to(torch.float32 if dtype == torch.float32 else dtype)
    merged.save_pretrained(out / "merged", safe_serialization=True)
    tok.save_pretrained(out / "merged")
    # chat template исходной модели — чтобы llama.cpp положил его в GGUF
    src = Path(args.model) / "chat_template.jinja"
    if src.exists():
        shutil.copy(src, out / "merged" / "chat_template.jinja")
    print(f"Готово: {out / 'merged'}")


if __name__ == "__main__":
    main()
