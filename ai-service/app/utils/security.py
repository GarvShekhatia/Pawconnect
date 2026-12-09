import hmac
from fastapi import Header, HTTPException, status
from app.config import settings


def verify_internal_token(
    x_internal_service_token: str | None = Header(default=None),
) -> None:
    if not x_internal_service_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing internal service token",
        )
    if not hmac.compare_digest(x_internal_service_token, settings.ai_service_api_key):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid internal service token",
        )
