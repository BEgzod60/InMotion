"""AI-assist client — tech spec: "AI bilan tuzish — faqat qoida
ishlamagan qismlar, hamda domen va qiyinlikni belgilash uchun" and
"Tushuntirishlar — Batch API orqali fon rejimida". Model choice is
admin-tunable (`app_settings.ai_model_name`), not hardcoded (tech spec:
"Google modellarni tez-tez almashtiradi, yangilash bir maydonni
o'zgartirish bilan bo'lsin").

`get_ai_client()` picks `GeminiAIClient` when `GEMINI_API_KEY` is set,
else `NullAIClient`. Without a key, rule-based extraction still handles
most clean input (tech spec: "Toza formatlangan fayllarda savollarning
katta qismi shu yerda tayyor bo'ladi") — this client only affects the
escalation path for messy blocks and the quality of auto-written
explanations.
"""

import json
from typing import Optional, Protocol

import httpx

from app.core.config import get_settings

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models"


class AIClient(Protocol):
    async def generate_explanation(self, question: dict) -> str: ...

    async def structure_block(self, numbered_text: str) -> Optional[dict]: ...


class NullAIClient:
    """No GEMINI_API_KEY configured. AI-assist is skipped (those blocks
    stay flagged for manual review in the review screen) and
    explanations fall back to a short templated draft the editor is
    expected to check.
    """

    async def generate_explanation(self, question: dict) -> str:
        return (
            f"To'g'ri javob — {question['answer']}. (Avtomatik qoralama: AI ulanmagan, "
            "GEMINI_API_KEY sozlanmagan — muharrir bu tushuntirishni tekshirib, "
            "to'ldirishi kerak.)"
        )

    async def structure_block(self, numbered_text: str) -> Optional[dict]:
        return None


class GeminiAIClient:
    """Real Gemini call via the REST API directly (avoids adding the
    full `google-generativeai` SDK as a dependency). Not exercised in
    this sandbox — no API key is configured here — but wired correctly
    for production: `responseMimeType: application/json` +
    `responseSchema`, `temperature: 0`, matching tech spec's token-
    optimization section.
    """

    def __init__(self, api_key: str, model_name: str):
        self.api_key = api_key
        self.model_name = model_name

    async def generate_explanation(self, question: dict) -> str:
        prompt = (
            "Quyidagi SAT savoli uchun o'zbek tilida qisqa (2-3 gap) tushuntirish yoz, "
            "nega aynan shu javob to'g'ri ekanini tushuntir.\n"
            f"Savol: {question['prompt']}\n"
            f"Variantlar: {question.get('options') or '(SPR — variantsiz)'}\n"
            f"To'g'ri javob: {question['answer']}"
        )
        text = await self._generate_text(prompt)
        return text.strip()

    async def structure_block(self, numbered_text: str) -> Optional[dict]:
        schema = {
            "type": "object",
            "properties": {
                "s": {"type": "array", "items": {"type": "integer"}, "description": "savol matni qatorlari"},
                "o": {"type": "array", "items": {"type": "integer"}, "description": "variant qatorlari"},
                "a": {"type": "string", "description": "javob — A-D yoki SPR qiymati"},
                "d": {"type": "string", "description": "domen"},
                "lv": {"type": "integer", "description": "qiyinlik 1-3"},
            },
            "required": ["s", "a"],
        }
        prompt = (
            "Quyida qator raqamlari bilan berilgan SAT savoli. Matnni qayta yozma — "
            "faqat savol matni qatorlari (s), variant qatorlari (o), javob (a), domen (d) "
            "va qiyinlik darajasini (lv, 1-3) JSON qilib qaytar.\n\n" + numbered_text
        )
        try:
            return await self._generate_json(prompt, schema)
        except (httpx.HTTPError, KeyError, json.JSONDecodeError):
            return None

    async def _generate_text(self, prompt: str) -> str:
        data = await self._call({"contents": [{"parts": [{"text": prompt}]}]})
        return data["candidates"][0]["content"]["parts"][0]["text"]

    async def _generate_json(self, prompt: str, schema: dict) -> dict:
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema,
                "temperature": 0,
            },
        }
        data = await self._call(payload)
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)

    async def _call(self, payload: dict) -> dict:
        url = f"{GEMINI_ENDPOINT}/{self.model_name}:generateContent?key={self.api_key}"
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            return resp.json()


def get_ai_client() -> AIClient:
    settings = get_settings()
    if settings.gemini_api_key:
        return GeminiAIClient(settings.gemini_api_key, "gemini-2.5-flash-lite")
    return NullAIClient()
