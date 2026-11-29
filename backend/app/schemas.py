from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .scoring import ScoringError, validate_nickname

Lang = Literal["ru", "tg", "en"]


class ScanRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    lang: Lang = "ru"
    use_ai: bool = True


class _WithNick(BaseModel):
    nickname: str

    @field_validator("nickname")
    @classmethod
    def _nick(cls, v: str) -> str:
        try:
            return validate_nickname(v)
        except ScoringError as exc:
            raise ValueError(str(exc)) from exc


class PlayerRequest(_WithNick):
    pass


class SimulationSubmit(_WithNick):
    scenario_id: str
    answers: list[str] = Field(min_length=1, max_length=20)


class IncidentSubmit(_WithNick):
    incident_id: str
    actions: list[str] = Field(min_length=1, max_length=50)


class AcademySubmit(_WithNick):
    lesson_id: str
    answers: list[int] = Field(min_length=1, max_length=20)


class BlitzAnswer(BaseModel):
    id: str
    scam: bool


class BlitzSubmit(_WithNick):
    answers: list[BlitzAnswer] = Field(min_length=1, max_length=50)
