from io import BytesIO
from fastapi.testclient import TestClient
import numpy as np
from PIL import Image, ImageDraw

from app.config import settings
from app.main import app

client = TestClient(app)
TOKEN_HEADERS = {"X-Internal-Service-Token": settings.ai_service_api_key}


def _to_png_bytes(img: Image.Image) -> bytes:
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_ai_endpoints_require_internal_service_token():
    img = Image.new("RGB", (120, 120), color=(120, 140, 110))
    raw = _to_png_bytes(img)

    no_hdr = client.post("/ai/image-quality", files={"file": ("test.png", raw, "image/png")})
    assert no_hdr.status_code == 401

    bad_hdr = client.post(
        "/ai/classify",
        headers={"X-Internal-Service-Token": "wrong-token"},
        files={"file": ("test.png", raw, "image/png")},
    )
    assert bad_hdr.status_code == 403


def test_image_quality_flags_dark_and_blurry_and_accepts_sharp_bright():
    # Dark image
    dark = Image.new("RGB", (200, 200), color=(5, 5, 5))
    res_dark = client.post(
        "/ai/image-quality",
        headers=TOKEN_HEADERS,
        files={"file": ("dark.png", _to_png_bytes(dark), "image/png")},
    )
    assert res_dark.status_code == 200
    assert res_dark.json()["is_acceptable"] is False
    assert "dark" in res_dark.json()["message"].lower()

    # Flat uniform bright image -> zero edges (blurry)
    flat = Image.new("RGB", (200, 200), color=(140, 140, 140))
    res_blur = client.post(
        "/ai/image-quality",
        headers=TOKEN_HEADERS,
        files={"file": ("blur.png", _to_png_bytes(flat), "image/png")},
    )
    assert res_blur.status_code == 200
    assert res_blur.json()["is_acceptable"] is False
    assert "blurry" in res_blur.json()["message"].lower()

    # High-contrast checkerboard -> sharp & well-lit
    arr = np.full((200, 200, 3), 180, dtype=np.uint8)
    arr[::4, ::4] = 30
    sharp = Image.fromarray(arr)
    res_ok = client.post(
        "/ai/image-quality",
        headers=TOKEN_HEADERS,
        files={"file": ("sharp.png", _to_png_bytes(sharp), "image/png")},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["is_acceptable"] is True


def test_image_quality_rejects_spoofed_non_image_bytes():
    res = client.post(
        "/ai/image-quality",
        headers=TOKEN_HEADERS,
        files={"file": ("fake.jpg", b"not actually a jpeg", "image/jpeg")},
    )
    assert res.status_code == 400


def test_classify_returns_expected_schema_and_neither_on_geometric_pattern():
    img = Image.new("RGB", (224, 224), color=(230, 230, 240))
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 40, 180, 180], fill=(30, 90, 160))

    res = client.post(
        "/ai/classify",
        headers=TOKEN_HEADERS,
        files={"file": ("shape.png", _to_png_bytes(img), "image/png")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["species"] in {"dog", "cat", "both", "neither"}
    assert body["species"] == "neither"
    assert 0.0 <= body["confidence"] <= 1.0
    assert "model" in body
