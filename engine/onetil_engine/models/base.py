"""
The model-provider boundary.

Anything that turns a prompt into text — OpenAI today, a local model
or a different vendor tomorrow — implements `ModelProvider`. Domain
code (e.g. "write a one-paragraph interpretation of this forecast")
depends on this protocol only, never on a vendor SDK directly, so
changing providers is a one-file change. See section 9 of the
original project brief, kept in docs/ for reference.
"""

from __future__ import annotations

from typing import Protocol


class ModelProvider(Protocol):
    name: str

    def complete(self, prompt: str, *, max_tokens: int = 300) -> str:
        ...
