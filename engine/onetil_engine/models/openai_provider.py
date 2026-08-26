"""
OpenAI adapter — not yet wired to a real environment.

Two things are deliberately absent, and both are decisions, not
oversights:

1. No hardcoded model name. OpenAI's model lineup has moved from
   GPT-4 to GPT-5.x within the life of this project's planning
   alone; hardcoding today's flagship name would just be next year's
   dead string. `model` must be passed explicitly or set via
   `ONETIL_OPENAI_MODEL` — see https://platform.openai.com/docs/models
   for the current list before choosing one.

2. No API key default. `OPENAI_API_KEY` must be set in the
   environment (see .env.example). Never hardcode a key, and never
   let one reach client-side code — this class is only ever called
   from server-side pipeline code.

Activate with `pip install -e ".[openai]"`.
"""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class OpenAIProvider:
    model: str | None = None
    name: str = "openai"

    def complete(self, prompt: str, *, max_tokens: int = 300) -> str:
        try:
            from openai import OpenAI
        except ImportError as exc:
            raise ImportError(
                "OpenAIProvider requires the optional 'openai' extra: "
                'pip install -e ".[openai]"'
            ) from exc

        model = self.model or os.environ.get("ONETIL_OPENAI_MODEL")
        if not model:
            raise RuntimeError(
                "No model specified. Pass OpenAIProvider(model=...) or set "
                "ONETIL_OPENAI_MODEL. See https://platform.openai.com/docs/models "
                "for the current lineup — deliberately not hardcoded here."
            )

        api_key = os.environ.get("OPENAI_API_KEY")
        if not api_key:
            raise RuntimeError("OPENAI_API_KEY is not set — see .env.example")

        client = OpenAI(api_key=api_key)
        response = client.chat.completions.create(
            model=model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.choices[0].message.content or ""
