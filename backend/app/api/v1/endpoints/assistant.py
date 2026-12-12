"""InMotion AI assistant — the floating help widget's backend.

Public-by-default: guests may ask questions too, but the reply is role-aware
because the page buttons and the prompt depend on who is signed in.
"""

from fastapi import APIRouter, Request

from app.api.deps import DbSession, OptionalUser
from app.schemas.assistant import AssistantChatIn, AssistantChatOut
from app.services.assistant.service import answer
from app.services.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post("/chat", response_model=AssistantChatOut)
async def chat(
    payload: AssistantChatIn,
    request: Request,
    db: DbSession,
    user: OptionalUser,
) -> AssistantChatOut:
    # One budget for the whole widget: a signed-in user is limited per account,
    # a guest per IP. 40 questions per 10 minutes is plenty for a help chat and
    # still stops a script from hammering the model.
    await enforce_rate_limit(
        request,
        "assistant_chat",
        limit=40,
        window_seconds=600,
        key=f"user:{user.id}" if user else None,
    )

    history = [{"role": item.role, "content": item.content} for item in payload.history]
    result = await answer(
        db,
        user,
        message=payload.message.strip(),
        history=history,
        lang=payload.lang,
    )
    return AssistantChatOut(**result)
