"""Request and response models. They validate input and drive the OpenAPI docs at /docs."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .scoring import ScoringError, validate_nickname

Lang = Literal["ru", "tg", "en"]
Verdict = Literal["safe", "suspicious", "dangerous"]
Level = Literal["novice", "careful", "defender", "guardian", "expert"]

NICK = Field(description="Ник игрока: 2–24 символа, буквы, цифры, пробел, '.', '_' или '-'.", examples=["Guardian_01"])


# ---------------------------------------------------------------- requests
class ScanRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000, description="Текст SMS, сообщения или ссылка. Не сохраняется.")
    lang: Lang = Field("ru", description="Язык объяснений в ответе.")
    use_ai: bool = Field(True, description="Просить у LLM объяснение (если на сервере задан ключ).")

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "text": "Ваша карта заблокирована. Срочно подтвердите данные: http://bank-tj.secure-unlock.xyz",
        "lang": "ru",
    }]})


class _WithNick(BaseModel):
    nickname: str = NICK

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
    scenario_id: str = Field(examples=["bank_sms"])
    answers: list[str] = Field(min_length=1, max_length=20, description="id выбранного варианта на каждом шаге.", examples=[["c"]])


class IncidentSubmit(_WithNick):
    incident_id: str = Field(examples=["card_leak"])
    actions: list[str] = Field(min_length=1, max_length=50, description="id действий в том порядке, в каком их выбрали.")


class AcademySubmit(_WithNick):
    lesson_id: str = Field(examples=["phishing_basics"])
    answers: list[int] = Field(min_length=1, max_length=20, description="Индекс выбранного ответа на каждый вопрос теста.")


class BlitzAnswer(BaseModel):
    id: str = Field(examples=["c1"])
    scam: bool = Field(description="Ответ игрока: true — «мошенник».")


class BlitzSubmit(_WithNick):
    answers: list[BlitzAnswer] = Field(min_length=1, max_length=50)


class CallSubmit(_WithNick):
    call_id: str = Field(examples=["bank_security"])
    answers: list[str] = Field(min_length=1, max_length=20,
                               description="id выбранных реплик по ходу звонка; последняя должна завершать звонок.",
                               examples=[["verify", "hangup"]])


# ---------------------------------------------------------------- responses
class Engines(BaseModel):
    rules: bool = Field(description="Правила из shared/rules.json — работают всегда.")
    ml: bool = Field(description="ML-классификатор (нужен scikit-learn).")
    llm: bool = Field(description="Объяснения LLM (нужны LLM_PROVIDER и LLM_API_KEY).")


class Health(BaseModel):
    status: Literal["ok"]
    version: str
    engines: Engines
    db: Literal["sqlite", "postgres"]


class Finding(BaseModel):
    id: str = Field(description="id правила или url_<проверка> для ссылок.")
    category: str
    weight: int = Field(description="Сколько баллов риска добавил признак (может быть отрицательным).")
    title: str
    explain: str
    evidence: list[str] = Field(description="Что именно сработало. Цифры карт замаскированы.")


class UrlReport(BaseModel):
    url: str
    host: str
    checks: list[str] = Field(description="Сработавшие проверки ссылки: ip_host, shortener, punycode, …")


class AiExplanation(BaseModel):
    summary: str
    advice: list[str]


class ScanResult(BaseModel):
    verdict: Verdict
    score: int = Field(ge=0, le=100, description="Итоговый риск: правила, поднятые ML (если доступен).")
    rule_score: int = Field(ge=0, le=100, description="Риск только по правилам.")
    ml_probability: float | None = Field(description="Вероятность мошенничества по ML или null.")
    findings: list[Finding]
    urls: list[UrlReport]
    categories: list[str]
    ai: AiExplanation | None
    engines: Engines


class CyberIQ(BaseModel):
    value: int = Field(ge=0, le=100)
    level: Level
    parts: dict[str, int] = Field(description="Средний лучший результат по каждому модулю, 0–100.")


class Progress(BaseModel):
    best: dict[str, dict[str, int]] = Field(description="Лучший результат: модуль → id задания → баллы.")
    cyber_iq: CyberIQ


class PlayerProgress(Progress):
    nickname: str


class SubmitResult(BaseModel):
    """Score of one attempt plus the player's updated progress. Module-specific details are added as extra fields."""
    score: int = Field(ge=0, le=100)
    progress: Progress
    model_config = ConfigDict(extra="allow")


class BoardRow(CyberIQ):
    rank: int
    nickname: str


class CategoryCount(BaseModel):
    category: str
    count: int


class DayCount(BaseModel):
    day: str
    count: int


class IntelStats(BaseModel):
    days: int = Field(description="За сколько последних дней статистика.")
    total: int
    verdicts: dict[str, int]
    categories: list[CategoryCount]
    per_day: list[DayCount]


class Room(BaseModel):
    code: str = Field(description="4 буквы — их вводят участники.", examples=["KQZT"])
    host_key: str = Field(description="Секрет ведущего: передайте его в сообщении join, чтобы управлять игрой.")


# ---------------------------------------------------------------- assistant & screenshots
class AssistantTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AssistantRequest(BaseModel):
    messages: list[AssistantTurn] = Field(min_length=1, max_length=12, description="Последние реплики чата; последняя — от пользователя.")
    lang: Lang = "ru"

    model_config = ConfigDict(json_schema_extra={"examples": [{
        "messages": [{"role": "user", "content": "Мне позвонили из банка и просят код из SMS. Что делать?"}],
        "lang": "ru",
    }]})


class AssistantReply(BaseModel):
    reply: str | None = Field(description="Ответ помощника. null — LLM не настроен или не ответил: сайт отвечает сам, по правилам.")
    actions: list[str] = Field(description="Разделы сайта, куда стоит перейти: scan, hunt, call, sim, lab, academy.")
    scan: ScanResult | None = Field(description="Если последняя реплика похожа на пересланное сообщение — результат его проверки.")
    source: Literal["llm", "none"]


class ImageScanRequest(BaseModel):
    image_base64: str = Field(min_length=100, max_length=4_000_000, description="Картинка в base64 без префикса data:. До ~3 МБ.")
    mime: Literal["image/png", "image/jpeg", "image/webp"] = "image/jpeg"
    lang: Lang = "ru"


class ImageScanResult(BaseModel):
    text: str = Field(description="Текст, распознанный на скриншоте. Не сохраняется.")
    result: ScanResult


class ExplainRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    lang: Lang = "ru"


class ExplainResult(BaseModel):
    ai: AiExplanation | None = Field(description="null — LLM не настроен или не ответил вовремя.")


# ---------------------------------------------------------------- accounts, duels, AI quizzes
class AuthRequest(_WithNick):
    pin: str = Field(min_length=4, max_length=32, description="PIN или пароль: 4–32 символа без пробелов. Хранится только хеш.")


class AuthResult(BaseModel):
    token: str = Field(description="Передавайте в заголовке Authorization: Bearer <token>.")
    nickname: str
    progress: Progress


class Me(BaseModel):
    nickname: str
    progress: Progress


class I18nText(BaseModel):
    ru: str
    tg: str
    en: str


class DuelItem(BaseModel):
    id: str
    text: I18nText
    scam: bool | None = Field(None, description="Правильный ответ — виден только тем, кто уже сыграл.")
    explain: I18nText | None = None


class DuelPlayer(BaseModel):
    nickname: str
    score: int
    correct: int
    finished_at: str
    you: bool


class DuelView(BaseModel):
    code: str
    creator: str
    seconds: int = Field(description="Время на один вопрос.")
    items: list[DuelItem]
    results: list[DuelPlayer]
    you_played: bool
    your_answers: list[dict] | None = None


class DuelAnswer(BaseModel):
    id: str
    scam: bool | None = Field(description="Ответ: true — мошенник, false — безопасно, null — не успел.")
    ms: int = Field(ge=0, le=120_000, description="Сколько миллисекунд думал игрок.")


class DuelSubmit(BaseModel):
    answers: list[DuelAnswer] = Field(min_length=1, max_length=20)


class QuizRequest(BaseModel):
    topic: str = Field("", max_length=120, description="Тема теста, например «звонки из банка». Пусто — смешанный тест.")
    lang: Lang = "ru"
    count: int = Field(5, ge=3, le=8)


class QuizQuestionOut(BaseModel):
    q: str
    options: list[str]
    answer: int
    explain: str


class QuizResult(BaseModel):
    source: Literal["llm", "bank"] = Field(description="llm — придумал ИИ, bank — собран из готовых вопросов (ИИ недоступен).")
    title: str
    quiz: list[QuizQuestionOut]
