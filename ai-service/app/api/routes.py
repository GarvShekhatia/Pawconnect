from fastapi import APIRouter, Depends, File, UploadFile
from app.services.classifier import classify_animal_image
from app.services.embeddings import (
    DuplicateRequest,
    MatchRequest,
    detect_duplicate_listings,
    extract_image_embedding,
    rank_lost_found_matches,
)
from app.services.quality import assess_image_quality
from app.services.recommendations import RecommendRequest, rank_recommendations
from app.services.suggestions import suggest_animal_info
from app.utils.image_io import read_and_validate_image
from app.utils.security import verify_internal_token

router = APIRouter(
    prefix="/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_token)],
)


@router.post("/classify")
async def classify_image(file: UploadFile = File(...)) -> dict:
    _, rgb_image, _ = await read_and_validate_image(file)
    return classify_animal_image(rgb_image)


@router.post("/image-quality")
async def check_image_quality(file: UploadFile = File(...)) -> dict:
    _, rgb_image, img_format = await read_and_validate_image(file)
    return assess_image_quality(rgb_image, img_format)


@router.post("/embeddings")
async def create_embedding(file: UploadFile = File(...)) -> dict:
    _, rgb_image, _ = await read_and_validate_image(file)
    return extract_image_embedding(rgb_image)


@router.post("/match")
async def match_lost_found(payload: MatchRequest) -> dict:
    return rank_lost_found_matches(payload)


@router.post("/duplicates")
async def check_duplicates(payload: DuplicateRequest) -> dict:
    return detect_duplicate_listings(payload)


@router.post("/recommend")
async def recommend_adoptions(payload: RecommendRequest) -> dict:
    return rank_recommendations(payload)


@router.post("/suggest-info")
async def suggest_info(file: UploadFile = File(...)) -> dict:
    _, rgb_image, _ = await read_and_validate_image(file)
    return suggest_animal_info(rgb_image)
