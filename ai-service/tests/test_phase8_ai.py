from io import BytesIO
from PIL import Image
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


client = TestClient(app)
HEADERS = {"X-Internal-Service-Token": settings.ai_service_api_key}


def _solid_image_bytes(rgb: tuple[int, int, int]) -> bytes:
    img = Image.new("RGB", (224, 224), rgb)
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_recommend_uses_spec_weights_and_ranks_best_match():
    payload = {
        "preferences": {
            "preferred_species": "DOG",
            "preferred_size": "MEDIUM",
            "min_age_months": 6,
            "max_age_months": 36,
            "living_environment": "HOUSE_WITH_YARD",
            "activity_level": "MODERATE",
            "has_other_pets": True,
            "has_dogs": True,
            "has_cats": False,
            "has_children": True,
            "pet_experience": "FIRST_TIME",
            "preferred_distance_km": 20,
        },
        "candidates": [
            {
                "animal_id": "cat-mismatch",
                "name": "Whiskers",
                "species": "CAT",
                "size": "SMALL",
                "age_months": 60,
                "activity_level": "HIGH",
                "good_with_dogs": "NO",
                "good_with_cats": "YES",
                "good_with_kids": "NO",
                "distance_km": 35.0,
            },
            {
                "animal_id": "dog-perfect",
                "name": "Bruno",
                "species": "DOG",
                "size": "MEDIUM",
                "age_months": 18,
                "activity_level": "MODERATE",
                "good_with_dogs": "YES",
                "good_with_cats": "UNKNOWN",
                "good_with_kids": "YES",
                "distance_km": 2.0,
            },
        ],
    }

    res = client.post("/ai/recommend", json=payload, headers=HEADERS)
    assert res.status_code == 200
    body = res.json()
    assert body["weights"] == {
        "species": 25,
        "size": 15,
        "age": 10,
        "activity": 20,
        "other_pets": 15,
        "distance": 15,
    }
    assert sum(body["weights"].values()) == 100
    assert len(body["recommendations"]) == 2
    top = body["recommendations"][0]
    assert top["animal_id"] == "dog-perfect"
    assert top["match_score"] > 90
    assert any("preferred species" in reason.lower() for reason in top["reasons"])
    assert any("good with" in reason.lower() for reason in top["reasons"])
    assert body["recommendations"][1]["animal_id"] == "cat-mismatch"


def test_suggest_info_returns_species_and_coat_color_without_size_or_medical_guesses():
    raw = _solid_image_bytes((150, 95, 45))
    res = client.post(
        "/ai/suggest-info",
        files={"file": ("brown_coat.jpg", raw, "image/jpeg")},
        headers=HEADERS,
    )
    assert res.status_code == 200
    body = res.json()
    assert "species_suggestion" in body
    assert body["species_suggestion"]["editable"] is True
    assert "coat_color_suggestion" in body
    assert body["coat_color_suggestion"]["editable"] is True
    assert body["coat_color_suggestion"]["value"] in {
        "Brown",
        "Golden / Tan",
        "Ginger / Reddish Brown",
    }
    assert "size_suggestion" not in body
    assert "size" not in body
    assert "age_months" in body["never_guessed_fields"]
    assert "vaccinated" in body["never_guessed_fields"]
    assert "sterilized" in body["never_guessed_fields"]
    assert "medical_condition" in body["never_guessed_fields"]
    assert "uncertain_breed" in body["never_guessed_fields"]
