import os
import re
from pathlib import Path
from threading import Lock

import numpy as np
import timm
import torch
from fastapi import HTTPException
from PIL import Image
from pydantic import BaseModel, Field

from app.config import settings
from app.services.classifier import _get_model_and_preprocess

_WEIGHTS_DIR = Path(__file__).resolve().parents[2] / "model_weights"
_HF_CACHE_DIR = _WEIGHTS_DIR / "hf_cache"
os.environ.setdefault("TORCH_HOME", str(_WEIGHTS_DIR))
os.environ.setdefault("HF_HOME", str(_HF_CACHE_DIR))
os.environ.setdefault("HUGGINGFACE_HUB_CACHE", str(_HF_CACHE_DIR / "hub"))

DEFAULT_MODEL = "dinov2-small"
LOW_MEM_MODEL = "mobilenet-v3-large"
MODEL_ALIASES = {
    "dinov2": DEFAULT_MODEL,
    "dinov2-small": DEFAULT_MODEL,
    "vit_small_patch14_dinov2": DEFAULT_MODEL,
    "mobilenet": LOW_MEM_MODEL,
    "mobilenet-v3-large": LOW_MEM_MODEL,
    "mobilenet_v3_large-embed-v1": LOW_MEM_MODEL,
}

_dino_lock = Lock()
_dino_model = None
_dino_preprocess = None


def resolve_embedding_model_name(raw_name: str | None = None) -> str:
    candidate = (raw_name or settings.embedding_model or DEFAULT_MODEL).strip().lower()
    if candidate in MODEL_ALIASES:
        return MODEL_ALIASES[candidate]
    raise HTTPException(
        status_code=400,
        detail=f"Unsupported embedding model '{candidate}'. Use '{DEFAULT_MODEL}' or '{LOW_MEM_MODEL}'.",
    )


def _get_dinov2_and_preprocess():
    global _dino_model, _dino_preprocess
    if _dino_model is None:
        with _dino_lock:
            if _dino_model is None:
                model = timm.create_model(
                    "vit_small_patch14_dinov2.lvd142m",
                    pretrained=True,
                    num_classes=0,
                    img_size=224,
                )
                model.eval()
                data_cfg = timm.data.resolve_model_data_config(model)
                data_cfg["input_size"] = (3, 224, 224)
                _dino_preprocess = timm.data.create_transform(**data_cfg, is_training=False)
                _dino_model = model
    return _dino_model, _dino_preprocess


def get_embedding_spec(model_override: str | None = None) -> dict:
    canonical = resolve_embedding_model_name(model_override)
    if canonical == LOW_MEM_MODEL:
        from app.services.classifier import is_classifier_loaded

        return {
            "model": LOW_MEM_MODEL,
            "version": settings.embedding_version,
            "dimension": 960,
            "loaded": is_classifier_loaded(),
        }
    return {
        "model": DEFAULT_MODEL,
        "version": settings.embedding_version,
        "dimension": 384,
        "loaded": _dino_model is not None,
    }


class MatchMetadata(BaseModel):
    name: str | None = None
    species: str = "UNKNOWN"
    color: str = "Unknown"
    breed: str = "Unknown"
    description: str = ""
    event_timestamp: str | None = None


class MatchCandidate(BaseModel):
    animal_id: str
    report_id: str | None = None
    name: str | None = None
    embedding: list[float] | None = None
    embedding_model: str | None = None
    embedding_version: str | None = None
    species: str = "UNKNOWN"
    color: str = "Unknown"
    breed: str = "Unknown"
    distance_meters: float | None = None
    event_timestamp: str | None = None
    distinguishing_features: str = ""
    description: str = ""


class MatchRequest(BaseModel):
    query_embedding: list[float] | None = None
    query_embedding_model: str | None = None
    query_embedding_version: str | None = None
    query_metadata: MatchMetadata = Field(default_factory=MatchMetadata)
    candidates: list[MatchCandidate] = Field(default_factory=list)
    top_k: int = Field(default=10, ge=1, le=50)


class DuplicateRequest(BaseModel):
    query_embedding: list[float] | None = None
    query_embedding_model: str | None = None
    query_embedding_version: str | None = None
    query_metadata: MatchMetadata = Field(default_factory=MatchMetadata)
    candidates: list[MatchCandidate] = Field(default_factory=list)
    threshold: float = Field(default=0.68, ge=0.1, le=1.0)


def extract_image_embedding(rgb_image: Image.Image, model_override: str | None = None) -> dict:
    spec = get_embedding_spec(model_override)
    canonical = spec["model"]

    if canonical == LOW_MEM_MODEL:
        model, preprocess = _get_model_and_preprocess()
        tensor = preprocess(rgb_image).unsqueeze(0)
        with torch.no_grad():
            feats = model.features(tensor)
            pooled = model.avgpool(feats)
            vec = torch.flatten(pooled, 1).squeeze(0).cpu().numpy().astype(np.float64)
    else:
        model, preprocess = _get_dinov2_and_preprocess()
        tensor = preprocess(rgb_image).unsqueeze(0)
        with torch.no_grad():
            vec = model(tensor).squeeze(0).cpu().numpy().astype(np.float64)

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec = vec / norm

    return {
        "embedding": [round(float(x), 6) for x in vec.tolist()],
        "dimension": spec["dimension"],
        "model": canonical,
        "version": spec["version"],
    }


def cosine_similarity(vec_a: list[float] | None, vec_b: list[float] | None) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    a = np.asarray(vec_a, dtype=np.float64)
    b = np.asarray(vec_b, dtype=np.float64)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom <= 1e-12:
        return 0.0
    raw = float(np.dot(a, b) / denom)
    return max(0.0, min(1.0, raw))


def _validate_same_embedding_model(req: MatchRequest | DuplicateRequest) -> dict:
    active = get_embedding_spec()
    expected_model = (
        resolve_embedding_model_name(req.query_embedding_model)
        if req.query_embedding_model
        else active["model"]
    )
    expected_version = req.query_embedding_version or active["version"]
    expected_dim = get_embedding_spec(expected_model)["dimension"]

    if req.query_embedding is not None and len(req.query_embedding) != expected_dim:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Query embedding dimension {len(req.query_embedding)} does not match "
                f"{expected_model}:{expected_version} ({expected_dim}-dim). Re-embed images first."
            ),
        )

    for cand in req.candidates:
        if cand.embedding is None:
            continue
        c_model = (
            resolve_embedding_model_name(cand.embedding_model)
            if cand.embedding_model
            else expected_model
        )
        c_ver = cand.embedding_version or expected_version
        if c_model != expected_model or c_ver != expected_version:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Embedding model mismatch: cannot compare {c_model}:{c_ver} "
                    f"against {expected_model}:{expected_version}. Run scripts/reembed_images.js first."
                ),
            )
        if len(cand.embedding) != expected_dim:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Candidate {cand.animal_id} embedding dimension {len(cand.embedding)} "
                    f"does not match {expected_model}:{expected_version} ({expected_dim}-dim)."
                ),
            )

    return {"model": expected_model, "version": expected_version, "dimension": expected_dim}


def _token_jaccard(text_a: str, text_b: str) -> float:
    tokens_a = {t for t in re.findall(r"[a-z0-9]{3,}", (text_a or "").lower())}
    tokens_b = {t for t in re.findall(r"[a-z0-9]{3,}", (text_b or "").lower())}
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a | tokens_b)


def _norm_str(val: str | None) -> str:
    return (val or "").strip().lower()


def rank_lost_found_matches(req: MatchRequest) -> dict:
    model_info = _validate_same_embedding_model(req)
    q_species = _norm_str(req.query_metadata.species)
    q_color = _norm_str(req.query_metadata.color)
    q_breed = _norm_str(req.query_metadata.breed)

    scored = []
    for cand in req.candidates:
        vis_sim = cosine_similarity(req.query_embedding, cand.embedding)
        reasons = []

        if req.query_embedding and cand.embedding:
            reasons.append(f"Visual similarity score: {round(vis_sim * 100)}%")

        meta_score = 0.0
        c_species = _norm_str(cand.species)
        if q_species != "unknown" and c_species == q_species:
            meta_score += 0.35
        elif c_species == "unknown" or q_species == "unknown":
            meta_score += 0.15

        c_color = _norm_str(cand.color)
        if q_color and q_color != "unknown" and c_color and (q_color in c_color or c_color in q_color):
            meta_score += 0.25
            reasons.append(f"Color match ({cand.color})")

        c_breed = _norm_str(cand.breed)
        if q_breed and q_breed != "unknown" and c_breed and (q_breed in c_breed or c_breed in q_breed):
            meta_score += 0.15
            reasons.append(f"Breed hint ({cand.breed})")

        if cand.distance_meters is not None:
            dist_factor = max(0.0, 1.0 - min(cand.distance_meters, 25000.0) / 25000.0)
            meta_score += 0.25 * dist_factor
            reasons.append(f"~{cand.distance_meters / 1000.0:.1f} km apart")

        if req.query_embedding and cand.embedding:
            combined = 0.65 * vis_sim + 0.35 * min(1.0, meta_score)
        else:
            combined = min(1.0, meta_score)

        scored.append(
            {
                "animal_id": cand.animal_id,
                "report_id": cand.report_id,
                "visual_similarity": round(vis_sim, 4) if (req.query_embedding and cand.embedding) else None,
                "combined_score": round(float(combined), 4),
                "score_label": "Model similarity score (not identity probability)",
                "explanation": " · ".join(reasons) if reasons else "Nearby candidate report",
            }
        )

    scored.sort(key=lambda item: item["combined_score"], reverse=True)
    return {
        "model": model_info["model"],
        "version": model_info["version"],
        "matches": scored[: req.top_k],
    }


def detect_duplicate_listings(req: DuplicateRequest) -> dict:
    model_info = _validate_same_embedding_model(req)
    q_name = _norm_str(req.query_metadata.name)
    q_breed = _norm_str(req.query_metadata.breed)
    q_color = _norm_str(req.query_metadata.color)
    q_desc = req.query_metadata.description or ""

    potential_duplicates = []
    for cand in req.candidates:
        vis_sim = cosine_similarity(req.query_embedding, cand.embedding)
        text_sim = _token_jaccard(q_desc, cand.description or cand.distinguishing_features)
        reasons = []

        meta_bonus = 0.0
        if req.query_embedding and cand.embedding and vis_sim >= 0.65:
            reasons.append(f"Visual similarity score: {round(vis_sim * 100)}%")

        c_name = _norm_str(cand.name)
        if q_name and c_name:
            if q_name == c_name:
                meta_bonus += 0.35
                reasons.append(f"Same animal name ({cand.name})")
            elif len(q_name) >= 3 and len(c_name) >= 3 and (q_name in c_name or c_name in q_name):
                meta_bonus += 0.2
                reasons.append(f"Similar animal name ({cand.name})")

        c_breed = _norm_str(cand.breed)
        if q_breed and q_breed != "unknown" and c_breed and c_breed != "unknown":
            if q_breed == c_breed or q_breed in c_breed or c_breed in q_breed:
                meta_bonus += 0.15
                reasons.append(f"Matching breed ({cand.breed})")

        c_color = _norm_str(cand.color)
        if q_color and q_color != "unknown" and c_color and (q_color in c_color or c_color in q_color):
            meta_bonus += 0.15
            reasons.append("Matching coat color")

        if text_sim >= 0.2:
            meta_bonus += 0.25 * text_sim
            reasons.append("Similar description keywords")

        if cand.distance_meters is not None and cand.distance_meters <= 3000:
            meta_bonus += 0.15
            reasons.append(f"Reported within {(cand.distance_meters / 1000.0):.1f} km")

        if req.query_embedding and cand.embedding:
            score = min(1.0, 0.72 * vis_sim + meta_bonus)
        else:
            score = min(1.0, text_sim * 0.7 + meta_bonus)

        if score >= req.threshold:
            potential_duplicates.append(
                {
                    "animal_id": cand.animal_id,
                    "similarity_score": round(float(score), 4),
                    "visual_similarity": round(vis_sim, 4) if (req.query_embedding and cand.embedding) else None,
                    "reasons": reasons or ["Nearby same-species listing"],
                }
            )

    potential_duplicates.sort(key=lambda d: d["similarity_score"], reverse=True)
    return {
        "model": model_info["model"],
        "version": model_info["version"],
        "potential_duplicates": potential_duplicates[:5],
    }
