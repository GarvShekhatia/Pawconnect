import io
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from app.config import settings
from app.main import app

client = TestClient(app)
HEADERS = {"X-Internal-Service-Token": settings.ai_service_api_key}


def make_pattern_bytes(color_a: tuple[int, int, int], color_b: tuple[int, int, int], shape: str) -> bytes:
    img = Image.new("RGB", (224, 224), color=color_a)
    draw = ImageDraw.Draw(img)
    if shape == "circle":
        draw.ellipse([40, 40, 184, 184], fill=color_b)
    else:
        draw.rectangle([20, 90, 204, 140], fill=color_b)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_embeddings_default_dinov2_and_low_memory_mobilenet_option(monkeypatch):
    img_bytes = make_pattern_bytes((240, 220, 200), (80, 40, 20), "circle")

    unauth = client.post("/ai/embeddings", files={"file": ("a.jpg", img_bytes, "image/jpeg")})
    assert unauth.status_code == 401

    res = client.post(
        "/ai/embeddings",
        headers=HEADERS,
        files={"file": ("a.jpg", img_bytes, "image/jpeg")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["model"] == "dinov2-small"
    assert body["version"] == "v1"
    assert body["dimension"] == 384
    assert len(body["embedding"]) == 384
    norm_sq = sum(x * x for x in body["embedding"])
    assert 0.98 <= norm_sq <= 1.02

    # Verify low-memory configurable option
    monkeypatch.setattr(settings, "embedding_model", "mobilenet-v3-large")
    low_mem = client.post(
        "/ai/embeddings",
        headers=HEADERS,
        files={"file": ("a.jpg", img_bytes, "image/jpeg")},
    )
    assert low_mem.status_code == 200
    low_body = low_mem.json()
    assert low_body["model"] == "mobilenet-v3-large"
    assert low_body["dimension"] == 960
    assert len(low_body["embedding"]) == 960


def test_match_and_duplicates_rank_identical_embedding_highest_and_reject_mixed_models():
    img_a = make_pattern_bytes((245, 240, 230), (110, 60, 20), "circle")
    img_b = make_pattern_bytes((20, 40, 80), (220, 230, 50), "rect")

    emb_a_res = client.post(
        "/ai/embeddings", headers=HEADERS, files={"file": ("a.jpg", img_a, "image/jpeg")}
    ).json()
    emb_b_res = client.post(
        "/ai/embeddings", headers=HEADERS, files={"file": ("b.jpg", img_b, "image/jpeg")}
    ).json()

    emb_a = emb_a_res["embedding"]
    emb_b = emb_b_res["embedding"]

    match_res = client.post(
        "/ai/match",
        headers=HEADERS,
        json={
            "query_embedding": emb_a,
            "query_embedding_model": "dinov2-small",
            "query_embedding_version": "v1",
            "query_metadata": {"species": "DOG", "color": "Brown", "breed": "Indie"},
            "candidates": [
                {
                    "animal_id": "an-diff",
                    "report_id": "r-diff",
                    "embedding": emb_b,
                    "embedding_model": "dinov2-small",
                    "embedding_version": "v1",
                    "species": "DOG",
                    "color": "Black",
                    "distance_meters": 5000,
                },
                {
                    "animal_id": "an-same",
                    "report_id": "r-same",
                    "embedding": emb_a,
                    "embedding_model": "dinov2-small",
                    "embedding_version": "v1",
                    "species": "DOG",
                    "color": "Brown",
                    "distance_meters": 800,
                },
            ],
            "top_k": 5,
        },
    )
    assert match_res.status_code == 200
    matches = match_res.json()["matches"]
    assert matches[0]["animal_id"] == "an-same"
    assert matches[0]["visual_similarity"] >= 0.99

    # Mixing dinov2-small query with mobilenet-v3-large candidate must fail clearly with 409
    mixed_match = client.post(
        "/ai/match",
        headers=HEADERS,
        json={
            "query_embedding": emb_a,
            "query_embedding_model": "dinov2-small",
            "query_embedding_version": "v1",
            "query_metadata": {"species": "DOG"},
            "candidates": [
                {
                    "animal_id": "an-legacy",
                    "report_id": "r-legacy",
                    "embedding": [0.0] * 960,
                    "embedding_model": "mobilenet-v3-large",
                    "embedding_version": "v1",
                    "species": "DOG",
                }
            ],
        },
    )
    assert mixed_match.status_code == 409
    assert "mismatch" in mixed_match.json()["detail"].lower()

    dup_res = client.post(
        "/ai/duplicates",
        headers=HEADERS,
        json={
            "query_embedding": emb_a,
            "query_embedding_model": "dinov2-small",
            "query_embedding_version": "v1",
            "query_metadata": {
                "species": "DOG",
                "color": "Brown",
                "description": "Friendly brown dog found near Central Park gate",
            },
            "candidates": [
                {
                    "animal_id": "an-same",
                    "embedding": emb_a,
                    "embedding_model": "dinov2-small",
                    "embedding_version": "v1",
                    "species": "DOG",
                    "color": "Brown",
                    "description": "Brown dog spotted near Central Park gate",
                    "distance_meters": 500,
                },
                {
                    "animal_id": "an-diff",
                    "embedding": emb_b,
                    "embedding_model": "dinov2-small",
                    "embedding_version": "v1",
                    "species": "DOG",
                    "color": "White",
                    "description": "Tiny white puppy near airport",
                    "distance_meters": 15000,
                },
            ],
            "threshold": 0.68,
        },
    )
    assert dup_res.status_code == 200
    dups = dup_res.json()["potential_duplicates"]
    assert len(dups) >= 1
    assert dups[0]["animal_id"] == "an-same"

    mixed_dup = client.post(
        "/ai/duplicates",
        headers=HEADERS,
        json={
            "query_embedding": emb_a,
            "query_embedding_model": "dinov2-small",
            "query_embedding_version": "v1",
            "query_metadata": {"species": "DOG", "description": "Dog"},
            "candidates": [
                {
                    "animal_id": "an-old",
                    "embedding": [0.0] * 960,
                    "embedding_model": "mobilenet-v3-large",
                    "embedding_version": "v1",
                    "species": "DOG",
                }
            ],
        },
    )
    assert mixed_dup.status_code == 409


def test_compare_embeddings_custom_dir_reports_separate_dataset(tmp_path):
    from app.eval.compare_embeddings import _build_pairs_from_root, _evaluate_dataset
    import numpy as np

    for pet_id, colors in [("dog_1", ((240, 220, 200), (80, 40, 20))), ("cat_1", ((30, 50, 90), (210, 220, 70)))]:
        pdir = tmp_path / pet_id
        pdir.mkdir()
        (pdir / "img1.jpg").write_bytes(make_pattern_bytes(colors[0], colors[1], "circle"))
        (pdir / "img2.jpg").write_bytes(make_pattern_bytes(colors[0], colors[1], "circle"))

    ds = _build_pairs_from_root(tmp_path)
    assert ds["query_individuals"] == 2
    assert ds["gallery_size"] == 2

    def fake_embed(img):
        arr = np.asarray(img, dtype=np.float64).mean(axis=(0, 1))
        norm = np.linalg.norm(arr)
        return arr / norm if norm > 0 else arr

    metrics = _evaluate_dataset(fake_embed, ds)
    assert metrics["gallery_size"] == 2
    assert metrics["recall_at_1"] == 1.0


def test_duplicates_scores_name_and_breed_even_without_embeddings():
    dup_res = client.post(
        "/ai/duplicates",
        headers=HEADERS,
        json={
            "query_embedding": None,
            "query_metadata": {
                "name": "coco",
                "species": "DOG",
                "breed": "Golden Retriever",
                "color": "Unknown",
                "description": "missing near raja park",
            },
            "candidates": [
                {
                    "animal_id": "an-coco-1",
                    "name": "Coco",
                    "species": "DOG",
                    "breed": "Golden Retriever",
                    "color": "Golden",
                    "description": "golden dog",
                    "distance_meters": 250,
                }
            ],
            "threshold": 0.45,
        },
    )
    assert dup_res.status_code == 200
    dups = dup_res.json()["potential_duplicates"]
    assert len(dups) == 1
    assert dups[0]["animal_id"] == "an-coco-1"
    assert any("Same animal name" in r for r in dups[0]["reasons"])
