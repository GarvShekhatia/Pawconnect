from __future__ import annotations

from pydantic import BaseModel, Field


class AdopterPreferencePayload(BaseModel):
    preferred_species: str = "ANY"
    preferred_size: str = "ANY"
    min_age_months: int | None = None
    max_age_months: int | None = None
    living_environment: str = "ANY"
    activity_level: str = "MODERATE"
    has_other_pets: bool = False
    has_dogs: bool = False
    has_cats: bool = False
    has_children: bool = False
    pet_experience: str = "FIRST_TIME"
    preferred_distance_km: float = 25.0


class RecommendationCandidate(BaseModel):
    animal_id: str
    name: str | None = None
    species: str = "UNKNOWN"
    size: str = "UNKNOWN"
    age_months: int | None = None
    activity_level: str = "UNKNOWN"
    good_with_dogs: str = "UNKNOWN"
    good_with_cats: str = "UNKNOWN"
    good_with_kids: str = "UNKNOWN"
    distance_km: float | None = None


class RecommendRequest(BaseModel):
    preferences: AdopterPreferencePayload
    candidates: list[RecommendationCandidate] = Field(default_factory=list)
    limit: int = Field(default=20, ge=1, le=50)


def _score_species(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    wanted = (pref.preferred_species or "ANY").upper()
    actual = (cand.species or "UNKNOWN").upper()
    if wanted == "ANY":
        return 25.0, "Open to any species"
    if actual == wanted:
        return 25.0, f"Matches preferred species ({actual.title()})"
    if actual == "UNKNOWN":
        return 12.5, "Species listed as unknown"
    return 0.0, None


def _score_size(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    wanted = (pref.preferred_size or "ANY").upper()
    actual = (cand.size or "UNKNOWN").upper()
    if wanted == "ANY":
        return 15.0, None
    if actual == wanted:
        return 15.0, f"Matches preferred size ({actual.title()})"
    if actual == "UNKNOWN":
        return 7.5, None
    order = {"SMALL": 0, "MEDIUM": 1, "LARGE": 2}
    if wanted in order and actual in order and abs(order[wanted] - order[actual]) == 1:
        return 7.5, f"Close to preferred size ({actual.title()})"
    return 0.0, None


def _score_age(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    min_age = pref.min_age_months
    max_age = pref.max_age_months
    if min_age is None and max_age is None:
        return 10.0, None
    if cand.age_months is None:
        return 5.0, None
    low = min_age if min_age is not None else 0
    high = max_age if max_age is not None else 360
    if low <= cand.age_months <= high:
        return 10.0, "Within your preferred age range"
    gap = (low - cand.age_months) if cand.age_months < low else (cand.age_months - high)
    if gap <= 12:
        return 5.0, "Near your preferred age range"
    return 0.0, None


def _score_activity(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    wanted = (pref.activity_level or "MODERATE").upper()
    actual = (cand.activity_level or "UNKNOWN").upper()
    env = (pref.living_environment or "ANY").upper()

    if wanted == "ANY":
        if env == "APARTMENT" and actual == "HIGH":
            return 14.0, "High-energy pet (may need extra outdoor exercise from an apartment)"
        return 20.0, None

    if actual == "UNKNOWN":
        return 10.0, None

    if actual == wanted:
        if env == "APARTMENT" and actual == "HIGH":
            return 16.0, "Matches high activity preference (apartment living may require daily exercise)"
        return 20.0, f"Compatible activity level ({actual.title()})"

    order = {"LOW": 0, "MODERATE": 1, "HIGH": 2}
    if wanted in order and actual in order and abs(order[wanted] - order[actual]) == 1:
        return 12.0, f"Moderately compatible activity level ({actual.title()})"
    return 3.0, None


def _score_other_pets(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    checks: list[tuple[str, str]] = []
    if pref.has_dogs or (pref.has_other_pets and not pref.has_dogs and not pref.has_cats):
        checks.append(("dogs", (cand.good_with_dogs or "UNKNOWN").upper()))
    if pref.has_cats or (pref.has_other_pets and not pref.has_dogs and not pref.has_cats):
        checks.append(("cats", (cand.good_with_cats or "UNKNOWN").upper()))
    if pref.has_children:
        checks.append(("children", (cand.good_with_kids or "UNKNOWN").upper()))

    if not checks:
        return 15.0, None

    per_check = 15.0 / len(checks)
    total = 0.0
    positive_labels: list[str] = []
    incompatible = False
    for label, flag in checks:
        if flag == "YES":
            total += per_check
            positive_labels.append(label)
        elif flag == "UNKNOWN":
            total += per_check * 0.5
        else:
            incompatible = True

    if incompatible and total == 0.0:
        return 0.0, None
    if positive_labels:
        return round(total, 2), f"Good with {', '.join(positive_labels)}"
    return round(total, 2), "Household pet/child compatibility partly unconfirmed"


def _score_distance(pref: AdopterPreferencePayload, cand: RecommendationCandidate) -> tuple[float, str | None]:
    if cand.distance_km is None:
        return 7.5, None
    max_km = max(float(pref.preferred_distance_km or 25.0), 1.0)
    dist = max(float(cand.distance_km), 0.0)
    if dist <= max_km:
        score = 15.0 * (1.0 - 0.35 * (dist / max_km))
        return round(score, 2), f"Close to your saved location ({dist:.1f} km away)"
    if dist <= max_km * 2.0:
        score = 9.75 * (1.0 - ((dist - max_km) / max_km))
        return round(max(score, 0.0), 2), f"Within extended range ({dist:.1f} km away)"
    return 0.0, None


def rank_recommendations(payload: RecommendRequest) -> dict:
    scored: list[dict] = []
    prefs = payload.preferences

    for cand in payload.candidates:
        s_species, r_species = _score_species(prefs, cand)
        s_size, r_size = _score_size(prefs, cand)
        s_age, r_age = _score_age(prefs, cand)
        s_activity, r_activity = _score_activity(prefs, cand)
        s_pets, r_pets = _score_other_pets(prefs, cand)
        s_dist, r_dist = _score_distance(prefs, cand)

        total = round(s_species + s_size + s_age + s_activity + s_pets + s_dist, 1)
        reasons = [r for r in (r_species, r_size, r_activity, r_age, r_pets, r_dist) if r]
        if not reasons:
            reasons.append("Partial compatibility based on your saved preferences")

        scored.append(
            {
                "animal_id": cand.animal_id,
                "match_score": total,
                "reasons": reasons,
                "score_breakdown": {
                    "species": round(s_species, 1),
                    "size": round(s_size, 1),
                    "age": round(s_age, 1),
                    "activity": round(s_activity, 1),
                    "other_pets": round(s_pets, 1),
                    "distance": round(s_dist, 1),
                },
            }
        )

    scored.sort(
        key=lambda item: (
            item["match_score"],
            item["score_breakdown"]["distance"],
        ),
        reverse=True,
    )

    return {
        "weights": {
            "species": 25,
            "size": 15,
            "age": 10,
            "activity": 20,
            "other_pets": 15,
            "distance": 15,
        },
        "disclaimer": (
            "Recommendation score is a matching aid based on weighted preferences; "
            "humans always make adoption decisions."
        ),
        "recommendations": scored[: payload.limit],
    }
