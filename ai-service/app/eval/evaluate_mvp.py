"""
Held-out evaluation script for PawConnect AI MVP (Phase 4).

Datasets used (free & open-source):
1. Oxford-IIIT Pet Dataset (CC BY-SA 4.0) - held-out `test` split (dogs & cats)
2. CIFAR-10 (MIT) - held-out `test` split non-animal classes (airplane, automobile, ship, truck)

Usage:
    python -m app.eval.evaluate_mvp
"""

import json
import random
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from torchvision.datasets import CIFAR10, OxfordIIITPet

from app.services.classifier import MODEL_NAME, classify_animal_image
from app.services.quality import assess_image_quality

CACHE_DIR = Path(__file__).resolve().parents[2] / ".eval_cache"
LABELS = ["dog", "cat", "neither"]


def run_evaluation(max_per_class: int = 50) -> dict:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # binary-category labels: 0 -> Cat, 1 -> Dog
    pets = OxfordIIITPet(root=str(CACHE_DIR), split="test", target_types="binary-category", download=True)
    cifar = CIFAR10(root=str(CACHE_DIR), train=False, download=True)

    indices = list(range(len(pets)))
    random.Random(42).shuffle(indices)

    dog_samples: list[Image.Image] = []
    cat_samples: list[Image.Image] = []

    for idx in indices:
        img, binary_label = pets[idx]
        if binary_label == 0:
            if len(cat_samples) < max_per_class:
                cat_samples.append(img.convert("RGB"))
        else:
            if len(dog_samples) < max_per_class:
                dog_samples.append(img.convert("RGB"))
        if len(dog_samples) >= max_per_class and len(cat_samples) >= max_per_class:
            break

    # Non-animal CIFAR-10 classes: 0=airplane, 1=automobile, 8=ship, 9=truck
    non_animal_classes = {0, 1, 8, 9}
    neither_samples: list[Image.Image] = []
    for img, label_idx in cifar:
        if label_idx in non_animal_classes:
            neither_samples.append(img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR))
            if len(neither_samples) >= max_per_class:
                break

    y_true: list[str] = []
    y_pred: list[str] = []

    for label, group in [("dog", dog_samples), ("cat", cat_samples), ("neither", neither_samples)]:
        for img in group:
            res = classify_animal_image(img)
            pred = res["species"]
            # Map "both" to "neither" for strict 3-class confusion accounting if unexpected
            y_true.append(label)
            y_pred.append(pred if pred in LABELS else "neither")

    acc = accuracy_score(y_true, y_pred)
    cm = confusion_matrix(y_true, y_pred, labels=LABELS).tolist()
    report = classification_report(y_true, y_pred, labels=LABELS, output_dict=True, zero_division=0)

    # Evaluate /ai/image-quality on clean vs blurred vs darkened held-out pet photos
    quality_subset = (dog_samples[:15] + cat_samples[:15])
    clean_ok = sum(1 for img in quality_subset if assess_image_quality(img, "JPEG")["is_acceptable"])
    blur_detected = sum(
        1
        for img in quality_subset
        if not assess_image_quality(img.filter(ImageFilter.GaussianBlur(radius=6)), "JPEG")["is_acceptable"]
    )
    dark_detected = sum(
        1
        for img in quality_subset
        if not assess_image_quality(ImageEnhance.Brightness(img).enhance(0.15), "JPEG")["is_acceptable"]
    )

    summary = {
        "model": MODEL_NAME,
        "sample_counts": {
            "dog": len(dog_samples),
            "cat": len(cat_samples),
            "neither": len(neither_samples),
            "total": len(y_true),
        },
        "classification": {
            "accuracy": round(float(acc), 4),
            "labels": LABELS,
            "confusion_matrix": cm,
            "per_class": {
                lbl: {
                    "precision": round(float(report[lbl]["precision"]), 4),
                    "recall": round(float(report[lbl]["recall"]), 4),
                    "f1": round(float(report[lbl]["f1-score"]), 4),
                    "support": int(report[lbl]["support"]),
                }
                for lbl in LABELS
            },
            "macro_f1": round(float(report["macro avg"]["f1-score"]), 4),
        },
        "image_quality": {
            "clean_tested": len(quality_subset),
            "clean_accepted": clean_ok,
            "blur_tested": len(quality_subset),
            "blur_flagged": blur_detected,
            "dark_tested": len(quality_subset),
            "dark_flagged": dark_detected,
        },
    }
    return summary


if __name__ == "__main__":
    results = run_evaluation()
    print(json.dumps(results, indent=2))
