import cv2
import numpy as np
from PIL import Image
from app.config import settings
from app.utils.image_io import pil_to_gray_array


def assess_image_quality(rgb_image: Image.Image, img_format: str) -> dict:
    width, height = rgb_image.size
    gray = pil_to_gray_array(rgb_image).astype(np.uint8)

    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))

    warnings: list[str] = []
    if width < settings.min_dimension or height < settings.min_dimension:
        warnings.append(f"Image resolution is very small ({width}x{height})")
    if blur_score < settings.blur_threshold:
        warnings.append("Image appears blurry")
    if brightness < settings.min_brightness:
        warnings.append("Image appears too dark")
    elif brightness > settings.max_brightness:
        warnings.append("Image appears overexposed")

    is_acceptable = len(warnings) == 0
    message = "Image quality is acceptable" if is_acceptable else "; ".join(warnings)

    return {
        "is_acceptable": is_acceptable,
        "blur_score": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "format": img_format,
        "width": width,
        "height": height,
        "warnings": warnings,
        "message": message,
    }
