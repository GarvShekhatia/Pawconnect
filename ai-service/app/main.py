from datetime import datetime, timezone
from fastapi import FastAPI
from app.api.routes import router as ai_router
from app.services.classifier import MODEL_NAME, is_classifier_loaded
from app.services.embeddings import get_embedding_spec

app = FastAPI(
    title="PawConnect AI Service",
    version="0.3.0",
    description="Independent FastAPI AI microservice for PawConnect",
)

app.include_router(ai_router)


@app.get("/health")
def health() -> dict:
    return {
        "status": "UP",
        "service": "pawconnect-ai-service",
        "version": "0.3.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "models_loaded": {
            "classifier": {
                "model": MODEL_NAME,
                "loaded": is_classifier_loaded(),
            },
            "embedding": get_embedding_spec(),
        },
    }
