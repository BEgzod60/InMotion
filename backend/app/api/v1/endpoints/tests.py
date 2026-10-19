from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DbSession
from app.models.test import Module, Test
from app.schemas.test import ModuleOut, TestOut

router = APIRouter(prefix="/tests", tags=["tests"])


@router.get("", response_model=list[TestOut])
async def list_tests(db: DbSession) -> list[Test]:
    result = await db.execute(select(Test).where(Test.status == "published"))
    return list(result.scalars().all())


@router.get("/{test_id}/modules", response_model=list[ModuleOut])
async def list_modules(test_id: str, db: DbSession) -> list[Module]:
    test = await db.get(Test, test_id)
    if test is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Test topilmadi")

    result = await db.execute(
        select(Module).where(Module.test_id == test_id).options(selectinload(Module.questions))
    )
    return list(result.scalars().all())
