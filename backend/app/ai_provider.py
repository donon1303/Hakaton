"""Single server-side boundary for optional, read-only model calls."""
import json
import logging
import os

from openai import OpenAI, OpenAIError
from pydantic import BaseModel, ValidationError

from app.access import fail

# The SDK's debug logger includes complete request bodies, including chat history.
logging.getLogger("openai").setLevel(logging.WARNING)


def require_key() -> str:
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key:
        fail(503, "AI_UNAVAILABLE", "Для модели не задан серверный ключ")
    return key


def generate[T: BaseModel](instructions: str, context: dict, output_type: type[T]) -> T:
    key = require_key()
    try:
        # store=False also disables storage of this response in the Responses API.
        with OpenAI(api_key=key, timeout=30, max_retries=0) as client:
            response = client.responses.parse(
                model=os.getenv("OPENAI_MODEL") or "gpt-4.1-mini",
                instructions=instructions, input=json.dumps(context, ensure_ascii=False),
                text_format=output_type, store=False,
            )
    except (OpenAIError, ValidationError, ValueError):
        fail(503, "AI_UNAVAILABLE", "Не удалось получить ответ модели")
    if response.output_parsed is None:
        fail(503, "AI_UNAVAILABLE", "Модель не вернула структурированный ответ")
    return response.output_parsed
