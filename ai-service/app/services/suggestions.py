from __future__ import annotations

import cv2
import numpy as np
from PIL import Image
from app.services.classifier import classify_animal_image


def _classify_hsv_pixel(h: float, s: float, v: float) -> str:
    # OpenCV HSV ranges: H in [0, 179], S in [0, 255], V in [0, 255]
    if v < 52:
        return "Black"
    if s < 42 and v >= 190:
        return "White"
    if s < 48:
        return "Grey"
    if h <= 11 or h >= 165:
        return "Ginger / Reddish Brown" if s >= 120 else "Brown"
    if 12 <= h <= 26:
        if v >= 195 and s < 140:
            return "Cream / Fawn"
        if v >= 145:
            return "Golden / Tan"
        return "Brown"
    if 27 <= h <= 45:
        return "Golden / Tan" if s >= 70 else "Cream / Fawn"
    return "Mixed / Other"


def extract_coat_color_suggestion(rgb_image: Image.Image) -> dict:
    width, height = rgb_image.size
    # Focus on center 60% crop where the animal is typically framed, reducing background skew
    left = int(width * 0.2)
    top = int(height * 0.2)
    right = max(left + 1, int(width * 0.8))
    bottom = max(top + 1, int(height * 0.8))
    crop = rgb_image.crop((left, top, right, bottom)).resize((64, 64))

    rgb_arr = np.asarray(crop, dtype=np.uint8)
    hsv_arr = cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2HSV)

    counts: dict[str, int] = {}
    flat = hsv_arr.reshape(-1, 3)
    for h, s, v in flat:
        bucket = _classify_hsv_pixel(float(h), float(s), float(v))
        if bucket == "Mixed / Other":
            continue
        counts[bucket] = counts.get(bucket, 0) + 1

    if not counts:
        return {
            "value": "Mixed",
            "secondary": None,
            "confidence": 0.4,
            "editable": True,
        }

    ordered = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
    total = sum(counts.values())
    primary, primary_count = ordered[0]
    secondary = ordered[1][0] if len(ordered) > 1 and ordered[1][1] >= total * 0.22 else None

    display_value = f"{primary} & {secondary}" if secondary else primary
    confidence = round(min(max(primary_count / max(total, 1), 0.35), 0.95), 2)

    return {
        "value": display_value,
        "primary": primary,
        "secondary": secondary,
        "confidence": confidence,
        "editable": True,
    }


def suggest_animal_info(rgb_image: Image.Image) -> dict:
    classification = classify_animal_image(rgb_image)
    coat_color = extract_coat_color_suggestion(rgb_image)

    species_raw = (classification.get("species") or "unknown").upper()
    species_value = species_raw if species_raw in {"DOG", "CAT"} else "UNKNOWN"
    species_conf = float(classification.get("confidence") or 0.0)

    # User & spec rule: never guess exact age, vaccination, sterilization, medical condition,
    # or uncertain breed; and explicitly exclude size suggestion.
    return {
        "species_suggestion": {
            "value": species_value,
            "confidence": round(species_conf, 4),
            "editable": True,
        },
        "coat_color_suggestion": coat_color,
        "never_guessed_fields": [
            "age_months",
            "vaccinated",
            "dewormed",
            "sterilized",
            "health_status",
            "medical_condition",
            "uncertain_breed",
        ],
        "disclaimer": (
            "Species and coat colour are editable visual hints only. "
            "Exact age, vaccination, sterilization, medical condition, and uncertain breed are never guessed from photos."
        ),
    }
