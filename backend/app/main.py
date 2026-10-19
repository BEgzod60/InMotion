from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.services.media import MEDIA_ROOT

settings = get_settings()

app = FastAPI(title="UPscore API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if settings.environment != "prod" else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

# Question figures. Tech spec serves these from S3 behind presigned URLs;
# until credentials exist they're written to ./media by app.services.media
# and served from here so imports and the exam screen work end to end.
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)
app.mount("/api/media", StaticFiles(directory=MEDIA_ROOT), name="media")


@app.get("/api/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "environment": settings.environment}
