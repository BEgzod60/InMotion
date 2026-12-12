from typing import Literal

from pydantic import BaseModel, Field


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1500)


class AssistantChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    # The client sends the last few turns; older history is not needed and
    # keeping it small keeps the prompt (and the bill) small.
    history: list[ChatTurn] = Field(default_factory=list, max_length=10)
    lang: Literal["uz", "ru", "en"] = "uz"


class AssistantLink(BaseModel):
    label: str
    href: str


class AssistantChatOut(BaseModel):
    reply: str
    links: list[AssistantLink] = Field(default_factory=list)
    # "ai" — Gemini wrote it; "offline" — the built-in answer was used.
    source: Literal["ai", "offline"] = "ai"
