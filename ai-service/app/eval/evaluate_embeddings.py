"""
Held-out visual embedding retrieval evaluation for PawConnect Phase 7.

Evaluates on Oxford-IIIT Pet Dataset (CC BY-SA 4.0) held-out `test` split:
1. Same-animal re-sighting retrieval (query = cropped & brightness/flip augmented view;
   gallery = 100 original test images: 50 dogs + 50 cats across breeds).
   Metrics: Recall@1, Recall@5, MRR.
2. Same-breed visual neighbor retrieval across the 100 held-out gallery images.
   Metrics: Precision@1, Precision@5, Recall@5.

Usage:
    python -m app.eval.evaluate_embeddings
"""

import json
import random
from pathlib import Path
from PIL import Image, ImageEnhance
from torchvision.datasets import OxfordIIITPet

from app.services.embeddings import cosine_similarity, extract_image_embedding, get_embedding_spec

CACHE_DIR = Path(__file__).resolve().parents[2] / ".eval_cache"


def run_embedding_evaluation(sample_size: int = 100) -> dict:
    spec = get_embedding_spec()
    pets = OxfordIIITPet(
        root=str(CACHE_DIR), split="test", target_types="category", download=False
    )

    indices = list(range(len(pets)))
    random.Random(42).shuffle(indices)
    chosen = indices[:sample_size]

    gallery = []
    for idx in chosen:
        img, breed_idx = pets[idx]
        rgb = img.convert("RGB")
        emb = extract_image_embedding(rgb)["embedding"]
        gallery.append(
            {
                "idx": idx,
                "breed": pets.classes[breed_idx],
                "img": rgb,
                "emb": emb,
            }
        )

    # 1. Re-sighting retrieval (crop 85% + slight brightness shift + horizontal flip)
    resight_r1 = 0
    resight_r5 = 0
    mrr_sum = 0.0
    for item in gallery:
        w, h = item["img"].size
        cropped = item["img"].crop((int(w * 0.08), int(h * 0.08), int(w * 0.92), int(h * 0.92)))
        aug = ImageEnhance.Brightness(cropped).enhance(1.12).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        q_emb = extract_image_embedding(aug)["embedding"]

        ranked = sorted(
            gallery,
            key=lambda g: cosine_similarity(q_emb, g["emb"]),
            reverse=True,
        )
        rank_pos = next((i + 1 for i, g in enumerate(ranked) if g["idx"] == item["idx"]), None)
        if rank_pos is not None:
            if rank_pos == 1:
                resight_r1 += 1
            if rank_pos <= 5:
                resight_r5 += 1
            mrr_sum += 1.0 / rank_pos

    # 2. Same-breed neighbor retrieval (leave-one-out over breeds with >= 2 samples)
    breed_counts: dict[str, int] = {}
    for g in gallery:
        breed_counts[g["breed"]] = breed_counts.get(g["breed"], 0) + 1

    breed_queries = 0
    p_at_1_sum = 0.0
    p_at_5_sum = 0.0
    r_at_5_sum = 0.0

    for item in gallery:
        positives_in_gallery = breed_counts[item["breed"]] - 1
        if positives_in_gallery <= 0:
            continue
        breed_queries += 1
        others = [g for g in gallery if g["idx"] != item["idx"]]
        ranked = sorted(
            others,
            key=lambda g: cosine_similarity(item["emb"], g["emb"]),
            reverse=True,
        )
        top1_hits = sum(1 for g in ranked[:1] if g["breed"] == item["breed"])
        top5_hits = sum(1 for g in ranked[:5] if g["breed"] == item["breed"])
        p_at_1_sum += top1_hits / 1.0
        p_at_5_sum += top5_hits / 5.0
        r_at_5_sum += top5_hits / min(5, positives_in_gallery)

    n = len(gallery)
    return {
        "model": spec["model"],
        "version": spec["version"],
        "dimension": spec["dimension"],
        "gallery_size": n,
        "resighting_retrieval": {
            "queries": n,
            "recall_at_1": round(resight_r1 / n, 4),
            "recall_at_5": round(resight_r5 / n, 4),
            "mrr": round(mrr_sum / n, 4),
        },
        "same_breed_retrieval": {
            "queries": breed_queries,
            "precision_at_1": round(p_at_1_sum / max(1, breed_queries), 4),
            "precision_at_5": round(p_at_5_sum / max(1, breed_queries), 4),
            "recall_at_5_capped": round(r_at_5_sum / max(1, breed_queries), 4),
        },
    }


if __name__ == "__main__":
    print(json.dumps(run_embedding_evaluation(), indent=2))
