from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.services.media import MEDIA_ROOT

settings = get_settings()

app = FastAPI(title="InMotion API", version="0.1.0")

# Session cookies are credentials, and a wildcard origin is rejected by the
# browser on credentialed requests — so the allowed origins are explicit.
# In practice the SPA is same-origin (Next.js proxies /api), and this list
# only matters for a separately hosted frontend.
allowed_origins = [settings.frontend_origin]
if settings.environment != "prod":
    allowed_origins += [
        "http://localhost:3000",
        "http://localhost:3006",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3006",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(set(allowed_origins)),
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
