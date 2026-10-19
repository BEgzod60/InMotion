from fastapi import APIRouter

from app.api.v1.endpoints import admin, admin_imports, attempts, auth, tests, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(tests.router)
api_router.include_router(attempts.router)
api_router.include_router(admin.router)
api_router.include_router(admin_imports.router)
