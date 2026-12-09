import os
from pathlib import Path
from threading import Lock
from PIL import Image
import torch
from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

_WEIGHTS_DIR = Path(__file__).resolve().parents[2] / "model_weights"
os.environ.setdefault("TORCH_HOME", str(_WEIGHTS_DIR))

# ImageNet-1K class index ranges:
# 151..268 inclusive -> dog breeds (118 classes)
# 281..285 inclusive -> domestic cat breeds (5 classes)
DOG_CLASS_START = 151
DOG_CLASS_END = 269
CAT_CLASS_START = 281
CAT_CLASS_END = 286

MODEL_NAME = "mobilenet_v3_large-imagenet1k-v2"

_model_lock = Lock()
_cached_model = None
_cached_preprocess = None


def is_classifier_loaded() -> bool:
    return _cached_model is not None


def _get_model_and_preprocess():
    global _cached_model, _cached_preprocess
    if _cached_model is None:
        with _model_lock:
            if _cached_model is None:
                weights = MobileNet_V3_Large_Weights.IMAGENET1K_V2
                model = mobilenet_v3_large(weights=weights)
                model.eval()
                _cached_model = model
                _cached_preprocess = weights.transforms()
    return _cached_model, _cached_preprocess


def _score_crops(images: list[Image.Image]) -> tuple[list[float], list[float]]:
    model, preprocess = _get_model_and_preprocess()
    batch = torch.stack([preprocess(img) for img in images])
    with torch.no_grad():
        logits = model(batch)
        probs = torch.softmax(logits, dim=1)
    dog_probs = probs[:, DOG_CLASS_START:DOG_CLASS_END].sum(dim=1).tolist()
    cat_probs = probs[:, CAT_CLASS_START:CAT_CLASS_END].sum(dim=1).tolist()
    return dog_probs, cat_probs


def classify_animal_image(rgb_image: Image.Image) -> dict:
    width, height = rgb_image.size
    crops = [rgb_image]

    # Check horizontal halves to help detect images containing both a dog and a cat.
    if width >= 120 and height >= 80:
        mid = width // 2
        crops.append(rgb_image.crop((0, 0, mid, height)))
        crops.append(rgb_image.crop((mid, 0, width, height)))

    dog_probs, cat_probs = _score_crops(crops)
    full_dog, full_cat = dog_probs[0], cat_probs[0]
    max_crop_dog = max(dog_probs)
    max_crop_cat = max(cat_probs)

    if (full_dog >= 0.25 and full_cat >= 0.25) or (
        max_crop_dog >= 0.45 and max_crop_cat >= 0.45
    ):
        species = "both"
        confidence = float(min(max_crop_dog, max_crop_cat))
    elif full_dog >= 0.35 and full_dog > full_cat:
        species = "dog"
        confidence = float(full_dog)
    elif full_cat >= 0.35 and full_cat > full_dog:
        species = "cat"
        confidence = float(full_cat)
    else:
        species = "neither"
        confidence = float(max(0.0, 1.0 - max(full_dog, full_cat)))

    return {
        "species": species,
        "confidence": round(confidence, 4),
        "dog_probability": round(float(full_dog), 4),
        "cat_probability": round(float(full_cat), 4),
        "model": MODEL_NAME,
        "disclaimer": "AI prediction is a suggestion only and must be verified by a user.",
    }
