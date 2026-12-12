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

import base64
import json
import logging
from typing import Optional, Protocol

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models"


class AIClient(Protocol):
    async def generate_explanation(self, question: dict) -> str: ...

    async def structure_block(self, numbered_text: str) -> Optional[dict]: ...

    async def improve_question(self, question: dict, mode: str) -> Optional[dict]: ...

    async def extract_questions(self, text: str) -> Optional[list]: ...

    async def extract_questions_from_image(self, image_bytes: bytes, mime_type: str) -> Optional[list]: ...

    async def generate_questions(self, topic: str, count: int, difficulty: str) -> Optional[list]: ...

    async def chat(self, system: str, messages: list[dict]) -> Optional[str]: ...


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

    async def improve_question(self, question: dict, mode: str) -> Optional[dict]:
        return None

    async def extract_questions(self, text: str) -> Optional[list]:
        return None

    async def extract_questions_from_image(self, image_bytes: bytes, mime_type: str) -> Optional[list]:
        return None

    async def generate_questions(self, topic: str, count: int, difficulty: str) -> Optional[list]:
        return None

    async def chat(self, system: str, messages: list[dict]) -> Optional[str]:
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

    async def improve_question(self, question: dict, mode: str) -> Optional[dict]:
        """Rewrite a question the editor typed (mode "improve") or write a full
        one from a short topic line (mode "draft"). The correct answer is only
        changed when it is missing or no longer matches an option, so an
        "improve" never silently flips what the editor decided."""
        schema = {
            "type": "object",
            "properties": {
                "passage": {"type": "string"},
                "prompt": {"type": "string"},
                "options": {
                    "type": "object",
                    "properties": {k: {"type": "string"} for k in "ABCD"},
                },
                "answer": {"type": "string"},
                "domain": {"type": "string"},
                "explanation_uz": {"type": "string"},
            },
            "required": ["prompt", "answer", "explanation_uz"],
        }
        kind = "multiple-choice (options A-D)" if question.get("type") == "mcq" else "short answer (no options)"
        if mode == "draft":
            task = (
                f"Write one exam-style {kind} question about this topic: "
                f"{question.get('prompt') or question.get('domain')}. "
                "Make it clear and unambiguous with exactly one correct answer."
            )
        else:
            task = (
                f"Improve this {kind} exam question: fix grammar and wording, make it "
                "unambiguous, keep its meaning, difficulty and correct answer. "
                "Make distractor options plausible. Keep the question in its original language."
            )
        prompt = (
            f"{task}\nReturn JSON. 'explanation_uz' must be a short (2-3 sentences) "
            "explanation in Uzbek of why the answer is correct.\n\n"
            f"Current data: {json.dumps(question, ensure_ascii=False)}"
        )
        try:
            return await self._generate_json(prompt, schema)
        except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError) as exc:
            # Never log the exception text for HTTP errors: the URL carries the API key.
            logger.warning("Gemini improve_question failed: %s", type(exc).__name__)
            return None

    async def extract_questions(self, text: str) -> Optional[list]:
        """Last resort for files whose layout the numbering rules cannot read
        (no "1." markers, "Question 1", columns...). The model copies the
        questions it finds; it must not invent any or solve missing answers
        — those stay empty so the review screen flags them."""
        schema = {
            "type": "object",
            "properties": {
                "questions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "type": {"type": "string", "enum": ["mcq", "spr"]},
                            "passage": {"type": "string"},
                            "prompt": {"type": "string"},
                            "options": {
                                "type": "object",
                                "properties": {k: {"type": "string"} for k in "ABCD"},
                            },
                            "answer": {"type": "string"},
                            "domain": {"type": "string"},
                        },
                        "required": ["type", "prompt"],
                    },
                }
            },
            "required": ["questions"],
        }
        prompt = (
            "Below is text extracted from an exam question file. Extract EVERY question "
            "you can find. Copy the wording faithfully; do not invent questions. "
            "type is 'mcq' when it has lettered options (A-D), otherwise 'spr'. "
            "Put the correct answer in 'answer' ONLY if the file states it "
            "(answer key, marked option); otherwise leave it empty. "
            "If several questions share a reading text, repeat it in 'passage'.\n\n" + text
        )
        try:
            data = await self._generate_json(prompt, schema)
        except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError) as exc:
            logger.warning("Gemini extract_questions failed: %s", type(exc).__name__)
            return None
        items = data.get("questions")
        return items if isinstance(items, list) else None

    async def generate_questions(self, topic: str, count: int, difficulty: str) -> Optional[list]:
        """Writes NEW practice questions for a center teacher. The teacher must
        review them in the builder before publishing (answers can be wrong)."""
        schema = {
            "type": "object",
            "properties": {
                "questions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "prompt": {"type": "string"},
                            "options": {"type": "object", "properties": {k: {"type": "string"} for k in "ABCD"}},
                            "answer": {"type": "string", "enum": list("ABCD")},
                            "explanation": {"type": "string"},
                        },
                        "required": ["prompt", "options", "answer"],
                    },
                }
            },
            "required": ["questions"],
        }
        prompt = (
            f"Write exactly {count} multiple-choice exam questions (options A-D, one correct answer) "
            f"about: {topic}\nDifficulty: {difficulty}. Each question must be unambiguous and self-contained. "
            "Write the questions in the same language as the topic. Add a one-sentence explanation."
        )
        try:
            data = await self._generate_json(prompt, schema)
        except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError) as exc:
            logger.warning("Gemini generate_questions failed: %s", type(exc).__name__)
            return None
        items = data.get("questions")
        return items if isinstance(items, list) else None

    async def extract_questions_from_image(self, image_bytes: bytes, mime_type: str) -> Optional[list]:
        """Extract exam questions from an image using Gemini multimodal vision.
        Supports photos of printed exams, screenshots, scanned documents, etc."""
        schema = {
            "type": "object",
            "properties": {
                "questions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "type": {"type": "string", "enum": ["mcq", "spr"]},
                            "passage": {"type": "string"},
                            "prompt": {"type": "string"},
                            "options": {
                                "type": "object",
                                "properties": {k: {"type": "string"} for k in "ABCD"},
                            },
                            "answer": {"type": "string"},
                            "domain": {"type": "string"},
                        },
                        "required": ["type", "prompt"],
                    },
                }
            },
            "required": ["questions"],
        }
        b64 = base64.b64encode(image_bytes).decode()
        payload = {
            "contents": [{
                "parts": [
                    {"text": (
                        "Bu rasmda imtihon savollari bor. BARCHA savollarni aniq ko'chirib ol. "
                        "Matnni o'zgartirma — aynan ko'chirib yoz. "
                        "type 'mcq' — agar A-D variantlari bo'lsa, aks holda 'spr'. "
                        "Javob faqat faylda belgilangan bo'lsa 'answer' ga yoz, bo'lmasa bo'sh qoldir. "
                        "Agar bir nechta savol umumiy matn (passage) ga ega bo'lsa, 'passage' ga yoz."
                    )},
                    {"inline_data": {"mime_type": mime_type, "data": b64}},
                ],
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema,
                "temperature": 0,
            },
        }
        try:
            data = await self._call(payload)
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            result = json.loads(text)
            items = result.get("questions")
            return items if isinstance(items, list) else None
        except (httpx.HTTPError, KeyError, IndexError, json.JSONDecodeError) as exc:
            logger.warning("Gemini extract_questions_from_image failed: %s", type(exc).__name__)
            return None

    async def chat(self, system: str, messages: list[dict]) -> Optional[str]:
        """Multi-turn support chat: a system instruction plus the recent
        conversation. Returns None on any upstream problem so the caller can
        fall back to its offline answer instead of showing a raw error."""
        contents = [
            {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
            for m in messages
            if m.get("content")
        ]
        if not contents:
            return None
        payload = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.45, "topP": 0.95, "maxOutputTokens": 900},
        }
        try:
            data = await self._call(payload)
            candidates = data.get("candidates") or []
            if not candidates:
                return None
            parts = (candidates[0].get("content") or {}).get("parts") or []
            text = "".join(p.get("text", "") for p in parts).strip()
            return text or None
        except (httpx.HTTPError, KeyError, IndexError, TypeError) as exc:
            logger.warning("Gemini chat failed: %s", type(exc).__name__)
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
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            return resp.json()


def get_ai_client() -> AIClient:
    settings = get_settings()
    if settings.gemini_api_key:
        return GeminiAIClient(settings.gemini_api_key, settings.gemini_model)
    return NullAIClient()
