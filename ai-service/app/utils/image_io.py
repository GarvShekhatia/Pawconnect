from io import BytesIO
from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
import numpy as np
from app.config import settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


async def read_and_validate_image(file: UploadFile) -> tuple[bytes, Image.Image, str]:
    raw = await file.read()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty",
        )
    if len(raw) > settings.max_image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image exceeds the 5 MB size limit",
        )

    try:
        with Image.open(BytesIO(raw)) as probe:
            img_format = (probe.format or "").upper()
            probe.verify()
        if img_format not in ALLOWED_FORMATS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported image format '{img_format}'. Allowed: JPEG, PNG, WebP.",
            )
        with Image.open(BytesIO(raw)) as loaded:
            rgb_image = loaded.convert("RGB")
            rgb_image.load()
        return raw, rgb_image, img_format
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid or corrupted image file: {exc}",
        ) from exc


def pil_to_gray_array(rgb_image: Image.Image) -> np.ndarray:
    arr = np.asarray(rgb_image, dtype=np.float32)
    return 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
