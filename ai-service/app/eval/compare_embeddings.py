"""
Compare MobileNetV3-Large vs. DINOv2-Small on DIFFERENT photos of the same individual animal.

Supports two datasets (reported completely separately):
1. DogFaceNet (Zenodo 12578449, CC-BY-4.0) - face-only crops of dogs (held-out `classes_test.txt` + full pool fallback if needed).
2. Optional `--custom-dir <folder>` containing one subfolder per individual dog/cat
   with >= 2 different photos per individual.

Usage:
    python -m app.eval.compare_embeddings
    python -m app.eval.compare_embeddings --custom-dir path/to/my_pets
"""

import argparse
import json
import os
import random
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import psutil
import torch
from PIL import Image

AI_ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = AI_ROOT / ".eval_cache"
WEIGHTS_DIR = AI_ROOT / "model_weights"
os.environ.setdefault("TORCH_HOME", str(WEIGHTS_DIR))
os.environ.setdefault("HF_HOME", str(WEIGHTS_DIR / "hf_cache"))
os.environ.setdefault("HUGGINGFACE_HUB_CACHE", str(WEIGHTS_DIR / "hf_cache" / "hub"))

IMG_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def _l2_normalize(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    return vec / norm if norm > 1e-12 else vec


def _dir_size_mb(path: Path) -> float:
    if not path.exists():
        return 0.0
    total = sum(f.stat().st_size for f in path.rglob("*") if f.is_file())
    return round(total / (1024 * 1024), 2)


def _measure_rss_mb() -> float:
    return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 2)


def _load_mobilenet():
    from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

    weights = MobileNet_V3_Large_Weights.IMAGENET1K_V2
    model = mobilenet_v3_large(weights=weights)
    model.eval()
    preprocess = weights.transforms()

    def embed(img: Image.Image) -> np.ndarray:
        t = preprocess(img).unsqueeze(0)
        with torch.no_grad():
            feats = model.avgpool(model.features(t))
            vec = torch.flatten(feats, 1).squeeze(0).cpu().numpy().astype(np.float64)
        return _l2_normalize(vec)

    weight_mb = _dir_size_mb(WEIGHTS_DIR / "hub")
    return {
        "name": "mobilenet_v3_large-imagenet1k-v2",
        "license": "BSD-3-Clause",
        "dimension": 960,
        "weight_disk_mb": weight_mb,
        "embed": embed,
    }


def _load_dinov2():
    import timm

    model = timm.create_model("vit_small_patch14_dinov2.lvd142m", pretrained=True, num_classes=0, img_size=224)
    model.eval()
    data_cfg = timm.data.resolve_model_data_config(model)
    data_cfg["input_size"] = (3, 224, 224)
    preprocess = timm.data.create_transform(**data_cfg, is_training=False)

    def embed(img: Image.Image) -> np.ndarray:
        t = preprocess(img).unsqueeze(0)
        with torch.no_grad():
            vec = model(t).squeeze(0).cpu().numpy().astype(np.float64)
        return _l2_normalize(vec)

    weight_mb = _dir_size_mb(WEIGHTS_DIR / "hf_cache")
    return {
        "name": "vit_small_patch14_dinov2 (facebook/dinov2-small)",
        "license": "Apache-2.0",
        "dimension": 384,
        "weight_disk_mb": weight_mb,
        "embed": embed,
    }


def _build_pairs_from_root(root_dir: Path, allowed_ids: set[str] | None = None, max_queries: int = 150, max_distractors: int = 150):
    id_dirs = []
    for p in sorted(root_dir.rglob("*")):
        if not p.is_dir():
            continue
        if allowed_ids is not None and p.name not in allowed_ids:
            continue
        imgs = sorted(f for f in p.iterdir() if f.is_file() and f.suffix.lower() in IMG_EXTS)
        if len(imgs) >= 1:
            id_dirs.append((p.name, imgs))

    multi_photo = [(cid, imgs) for cid, imgs in id_dirs if len(imgs) >= 2]
    single_photo = [(cid, imgs) for cid, imgs in id_dirs if len(imgs) == 1]

    rng = random.Random(42)
    rng.shuffle(multi_photo)
    rng.shuffle(single_photo)

    query_individuals = multi_photo[:max_queries]
    extra_distractors = (multi_photo[max_queries:] + single_photo)[:max_distractors]

    queries = []
    gallery = []
    for cid, imgs in query_individuals:
        queries.append({"id": cid, "path": imgs[0]})
        gallery.append({"id": cid, "path": imgs[1]})
    for cid, imgs in extra_distractors:
        gallery.append({"id": cid, "path": imgs[0]})

    return {
        "queries": queries,
        "gallery": gallery,
        "query_individuals": len(query_individuals),
        "gallery_size": len(gallery),
    }


def _evaluate_dataset(embed_fn, dataset: dict) -> dict:
    if not dataset or dataset["query_individuals"] == 0 or dataset["gallery_size"] < 2:
        return None

    # Warmup once on first image so timing reflects steady-state inference
    with Image.open(dataset["gallery"][0]["path"]) as im0:
        _ = embed_fn(im0.convert("RGB"))

    rss_before = _measure_rss_mb()
    timings_ms = []

    gallery_vecs = []
    for item in dataset["gallery"]:
        with Image.open(item["path"]) as im:
            rgb = im.convert("RGB")
            t0 = time.perf_counter()
            vec = embed_fn(rgb)
            timings_ms.append((time.perf_counter() - t0) * 1000.0)
            gallery_vecs.append(vec)

    query_vecs = []
    for item in dataset["queries"]:
        with Image.open(item["path"]) as im:
            rgb = im.convert("RGB")
            t0 = time.perf_counter()
            vec = embed_fn(rgb)
            timings_ms.append((time.perf_counter() - t0) * 1000.0)
            query_vecs.append(vec)

    rss_after = _measure_rss_mb()
    gal_mat = np.stack(gallery_vecs, axis=0)
    gal_ids = [g["id"] for g in dataset["gallery"]]

    r1 = 0
    r5 = 0
    mrr_sum = 0.0
    n_q = len(dataset["queries"])
    gallery_size = dataset["gallery_size"]

    for idx, q in enumerate(dataset["queries"]):
        sims = gal_mat @ query_vecs[idx]
        order = np.argsort(-sims)
        rank_pos = next((pos + 1 for pos, g_idx in enumerate(order) if gal_ids[g_idx] == q["id"]), None)
        if rank_pos is not None:
            if rank_pos == 1:
                r1 += 1
            if rank_pos <= 5:
                r5 += 1
            mrr_sum += 1.0 / rank_pos

    return {
        "queries": n_q,
        "gallery_size": gallery_size,
        "recall_at_1": round(r1 / n_q, 4),
        "recall_at_5": round(r5 / n_q, 4),
        "mrr": round(mrr_sum / n_q, 4),
        "avg_inference_ms": round(sum(timings_ms) / len(timings_ms), 2),
        "rss_before_mb": rss_before,
        "rss_after_mb": rss_after,
    }


def _load_datasets(custom_dir: str | None) -> tuple[dict | None, dict | None, dict]:
    dfn_root = CACHE_DIR / "dogfacenet" / "extracted"
    test_txt = CACHE_DIR / "dogfacenet" / "classes_test.txt"
    notes = {}

    dfn_dataset = None
    if dfn_root.exists():
        allowed = None
        if test_txt.exists():
            # classes_test.txt lines may be folder names or "split/id" paths; extract final folder token
            parsed_ids = {Path(line.strip()).name for line in test_txt.read_text().splitlines() if line.strip()}
            if parsed_ids:
                allowed = parsed_ids
        dfn_dataset = _build_pairs_from_root(dfn_root, allowed_ids=allowed, max_queries=150, max_distractors=150)
        if not dfn_dataset or dfn_dataset["query_individuals"] < 20:
            dfn_dataset = _build_pairs_from_root(dfn_root, allowed_ids=None, max_queries=150, max_distractors=150)
            notes["dogfacenet_split"] = "all extracted folders (test list <20 multi-photo matches)"
        else:
            notes["dogfacenet_split"] = "held-out classes_test.txt"
        notes["dogfacenet_scope"] = "DogFaceNet contains face-only crops of dogs (CC-BY-4.0, DOI 10.5281/zenodo.12578449)."

    custom_dataset = None
    if custom_dir:
        cpath = Path(custom_dir)
        if cpath.exists():
            custom_dataset = _build_pairs_from_root(cpath, allowed_ids=None, max_queries=200, max_distractors=200)
            notes["custom_dir"] = str(cpath.resolve())

    return dfn_dataset, custom_dataset, notes


def run_single_model(model_key: str, custom_dir: str | None) -> dict:
    t_load0 = time.perf_counter()
    info = _load_mobilenet() if model_key == "mobilenet" else _load_dinov2()
    load_ms = round((time.perf_counter() - t_load0) * 1000.0, 1)

    dfn_ds, custom_ds, notes = _load_datasets(custom_dir)
    dfn_metrics = _evaluate_dataset(info["embed"], dfn_ds)
    custom_metrics = _evaluate_dataset(info["embed"], custom_ds)

    return {
        "model": info["name"],
        "license": info["license"],
        "dimension": info["dimension"],
        "model_load_ms": load_ms,
        "weight_disk_mb": info["weight_disk_mb"],
        "process_rss_peak_mb": _measure_rss_mb(),
        "dogfacenet": dfn_metrics,
        "custom_photos": custom_metrics,
        "notes": notes,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--custom-dir", type=str, default=None, help="Directory with one folder per individual animal (>=2 photos)")
    parser.add_argument("--only-model", choices=["mobilenet", "dinov2"], default=None)
    args = parser.parse_args()

    if args.only_model:
        print(json.dumps(run_single_model(args.only_model, args.custom_dir), indent=2))
        return

    # Run each model in an isolated subprocess so memory (RSS) & timing do not leak between models.
    results = {}
    for key in ["mobilenet", "dinov2"]:
        cmd = [sys.executable, "-m", "app.eval.compare_embeddings", "--only-model", key]
        if args.custom_dir:
            cmd.extend(["--custom-dir", args.custom_dir])
        proc = subprocess.run(cmd, capture_output=True, text=True, check=True)
        results[key] = json.loads(proc.stdout)

    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
