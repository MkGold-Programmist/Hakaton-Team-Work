"""CYBERGUARD TJ API — Learn. Detect. Defend.

Full guide: docs/BACKEND.md. Interactive docs when the server runs: /docs (Swagger) and /redoc.
"""
from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from . import scoring
from .analyzer import ThreatScanner, llm
from .challenge import RoomManager
from .config import settings
from .content import by_id, load_all
from .db import Database
from .ratelimit import RateLimiter
from .schemas import (
    AcademySubmit,
    AssistantReply,
    AssistantRequest,
    BlitzSubmit,
    BoardRow,
    CallSubmit,
    ExplainRequest,
    ExplainResult,
    Health,
    ImageScanRequest,
    ImageScanResult,
    IncidentSubmit,
    IntelStats,
    PlayerProgress,
    PlayerRequest,
    Progress,
    Room,
    ScanRequest,
    ScanResult,
    SimulationSubmit,
    SubmitResult,
)
from .ws_hub import Hub

VERSION = "1.1.0"
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("cyberguard")

DESCRIPTION = """
API платформы **CYBERGUARD TJ** — тренажёра защиты от мошенничества (таджикский, русский, английский).

**С чего начать**
1. `GET /api/health` — сервер жив, видно, какие движки включены.
2. `POST /api/scan` — проверить сообщение. Текст **не сохраняется**: в статистику идут только вердикт и категории.
3. `POST /api/<модуль>/submit` — отправить **сырые ответы** игрока. Сервер сам считает баллы, поэтому рейтинг нельзя подделать.

**Ошибки**: `404` — нет такого задания, `422` — неверные данные (в `detail` сказано, что именно), `429` — слишком много
запросов, повторите через `Retry-After` секунд.

Подробное руководство: `docs/BACKEND.md` в репозитории.
"""

TAGS = [
    {"name": "Сервис", "description": "Состояние сервера."},
    {"name": "Обнаружение", "description": "Проверка сообщений и ссылок: правила → ML → LLM."},
    {"name": "Обучение", "description": "Приём результатов тренировок. Баллы считает сервер по сырым ответам."},
    {"name": "Прогресс", "description": "Профиль игрока, Cyber IQ и общий рейтинг."},
    {"name": "Аналитика", "description": "Анонимная статистика проверок."},
    {"name": "Помощник", "description": "Чат-помощник и чтение скриншотов. Нужен ключ LLM (например, GEMINI_API_KEY)."},
    {"name": "Онлайн-игра", "description": "Комнаты для игры «мошенник или нет» в реальном времени (WebSocket)."},
]


class State:
    ready = False
    content: dict[str, Any]
    db: Database
    scanner: ThreatScanner
    hub: Hub


state = State()
_init_lock = threading.Lock()
scan_limiter = RateLimiter(settings.scan_rate_limit)
room_limiter = RateLimiter(settings.room_rate_limit)
assistant_limiter = RateLimiter(settings.assistant_rate_limit)


def ensure_ready() -> None:
    """Load content, open the DB and train the ML model once.

    Called from the lifespan hook and, as a fallback, from the first request: serverless platforms
    (Vercel) may not run lifespan events.
    """
    if state.ready:
        return
    with _init_lock:
        if state.ready:
            return
        if not settings.content_dir.is_dir():
            raise RuntimeError(f"Content folder not found: {settings.content_dir}. Set CONTENT_DIR to the 'shared' folder.")
        state.content = load_all(str(settings.content_dir))
        state.db = Database(settings.database_url)
        state.db.init()
        state.scanner = ThreatScanner(state.content, settings)
        ch = state.content["challenge"]
        state.hub = Hub(RoomManager(ch["items"], duration=ch["time_per_question"]))
        state.ready = True
        log.info("Ready: engines=%s db=%s", state.scanner.engines, state.db.dialect)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    ensure_ready()
    yield


app = FastAPI(
    title="CYBERGUARD TJ API",
    version=VERSION,
    summary="Learn. Detect. Defend. — проверка сообщений, тренировки и рейтинг.",
    description=DESCRIPTION,
    openapi_tags=TAGS,
    lifespan=lifespan,
)


@app.middleware("http")
async def _ready(request: Request, call_next):  # type: ignore[no-untyped-def]
    ensure_ready()
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(scoring.ScoringError)
async def _scoring_error(_: Request, exc: scoring.ScoringError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})


def _client_ip(request: Request) -> str:
    # The LAST X-Forwarded-For entry is the one added by our own proxy (nginx in Docker, Vercel's edge),
    # so a client cannot dodge the limit by sending a fake header.
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def _limit(limiter: RateLimiter, request: Request) -> None:
    wait = limiter.check(_client_ip(request))
    if wait:
        raise HTTPException(429, f"Too many requests, retry in {wait:g} s", headers={"Retry-After": str(int(wait) + 1)})


def _item(collection: list[dict[str, Any]], item_id: str, kind: str) -> dict[str, Any]:
    item = by_id(collection, item_id)
    if item is None:
        raise HTTPException(404, f"Unknown {kind}: {item_id}")
    return item


def _progress(player_id: int) -> dict[str, Any]:
    best = state.db.best_scores(player_id)
    return {"best": best, "cyber_iq": scoring.cyber_iq(best, state.content)}


def _save(nickname: str, module: str, item_id: str, result: dict[str, Any]) -> dict[str, Any]:
    pid = state.db.get_or_create_player(nickname)
    state.db.add_result(pid, module, item_id, result["score"])
    return {**result, "progress": _progress(pid)}


NOT_FOUND = {404: {"description": "Нет такого задания (неизвестный id)."}}
INVALID = {422: {"description": "Неверные данные: неизвестный вариант, не то число ответов, плохой ник."}}


# ---------------- service ----------------
@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse("/docs")


@app.get("/api/health", tags=["Сервис"], summary="Проверить, что сервер работает", response_model=Health)
def health() -> dict[str, Any]:
    """Какие движки сканера доступны и какая база данных подключена. Frontend опрашивает его раз в 30 секунд."""
    return {"status": "ok", "version": VERSION, "engines": state.scanner.engines, "db": state.db.dialect}


# ---------------- DETECT ----------------
@app.post("/api/scan", tags=["Обнаружение"], summary="Проверить сообщение на мошенничество", response_model=ScanResult,
          responses={429: {"description": "Слишком много проверок с одного адреса."}})
def scan(req: ScanRequest, request: Request) -> dict[str, Any]:
    """Возвращает вердикт (`safe`/`suspicious`/`dangerous`), риск 0–100 и **объяснение каждого признака**.

    Как считается риск: сумма весов сработавших правил (0–100). Если доступен ML, он может только **поднять** риск.
    Пороги: от 25 — подозрительно, от 60 — опасно. Номера карт в `evidence` маскируются.
    """
    _limit(scan_limiter, request)
    result = state.scanner.scan(req.text, req.lang, use_llm=req.use_ai)
    state.db.record_scan(result["verdict"], result["score"], result["categories"], req.lang)  # no text stored
    return result


@app.post("/api/scan/image", tags=["Обнаружение"], summary="Проверить скриншот сообщения", response_model=ImageScanResult,
          responses={422: {"description": "На картинке нет текста или файл повреждён."},
                     429: {"description": "Слишком много проверок."},
                     503: {"description": "Чтение картинок не настроено: нужен ключ LLM."}})
def scan_image(req: ImageScanRequest, request: Request) -> dict[str, Any]:
    """LLM читает текст со скриншота (SMS, чат, письмо), затем обычный сканер проверяет этот текст.
    Ни картинка, ни текст не сохраняются; в статистику идут только вердикт и категории."""
    if not settings.llm_enabled:
        raise HTTPException(503, "Screenshot reading needs an LLM key (GEMINI_API_KEY)")
    _limit(scan_limiter, request)
    text = llm.read_image(req.mime, req.image_base64, settings)
    if text is None:
        raise HTTPException(503, "Could not read the screenshot right now, try again later")
    if len(text.strip()) < 3:
        raise HTTPException(422, "No text found in the image")
    result = state.scanner.scan(text, req.lang, use_llm=True)
    state.db.record_scan(result["verdict"], result["score"], result["categories"], req.lang)
    return {"text": text, "result": result}


@app.post("/api/scan/explain", tags=["Обнаружение"], summary="Объяснение ИИ к проверке", response_model=ExplainResult,
          responses={429: {"description": "Слишком много запросов."}})
def scan_explain(req: ExplainRequest, request: Request) -> dict[str, Any]:
    """Отдельный медленный шаг: сайт сначала сразу показывает вердикт (`/api/scan` с `use_ai=false`),
    а объяснение LLM догружает этим запросом. В статистику не записывается."""
    _limit(assistant_limiter, request)
    if not settings.llm_enabled:
        return {"ai": None}
    rules = state.scanner.scan(req.text, req.lang, use_llm=False)
    return {"ai": llm.explain(req.text, req.lang, rules["verdict"], rules["findings"], settings)}


def _looks_like_forwarded(text: str) -> bool:
    return len(text) >= 25 and ("http" in text or "www." in text or ".tj" in text or text.count("\n") >= 1 or len(text) >= 80)


@app.post("/api/assistant", tags=["Помощник"], summary="Задать вопрос помощнику", response_model=AssistantReply,
          responses={429: {"description": "Слишком много сообщений."}})
def assistant(req: AssistantRequest, request: Request) -> dict[str, Any]:
    """Короткий чат о безопасности. Если последняя реплика похожа на пересланное сообщение (длинная или со ссылкой),
    сервер сначала проверяет её сканером и передаёт результат помощнику. Цифры маскируются, переписка не сохраняется.

    Если LLM не настроен или не ответил, `reply` = null и `source` = "none": сайт отвечает сам по правилам."""
    _limit(assistant_limiter, request)
    last = req.messages[-1]
    if last.role != "user":
        raise HTTPException(422, "The last message must be from the user")
    scan = None
    if _looks_like_forwarded(last.content):
        scan = state.scanner.scan(last.content, req.lang, use_llm=False)
        if scan["score"] < 25 and not scan["urls"]:
            scan = None  # an ordinary question, not a forwarded message
    answer = llm.assistant([m.model_dump() for m in req.messages], req.lang, scan, settings)
    if answer is None:
        return {"reply": None, "actions": ["scan"] if scan else [], "scan": scan, "source": "none"}
    return {**answer, "scan": scan, "source": "llm"}


@app.get("/api/intel/stats", tags=["Аналитика"], summary="Статистика проверок", response_model=IntelStats)
def intel(days: int = Query(7, ge=1, le=90, description="За сколько последних дней.")) -> dict[str, Any]:
    """Сколько было проверок, с каким вердиктом, какие типы угроз и по дням. Без текстов сообщений."""
    return state.db.intel_stats(days)


# ---------------- LEARN / DEFEND ----------------
@app.post("/api/players", tags=["Прогресс"], summary="Создать игрока или получить его прогресс", response_model=PlayerProgress)
def player(req: PlayerRequest) -> dict[str, Any]:
    pid = state.db.get_or_create_player(req.nickname)
    return {"nickname": req.nickname, **_progress(pid)}


@app.get("/api/players/{nickname}/progress", tags=["Прогресс"], summary="Прогресс игрока", response_model=Progress,
         responses={404: {"description": "Игрок не найден."}})
def player_progress(nickname: str) -> dict[str, Any]:
    pid = state.db.find_player(scoring.validate_nickname(nickname))
    if pid is None:
        raise HTTPException(404, "Player not found")
    return _progress(pid)


@app.post("/api/simulation/submit", tags=["Обучение"], summary="Результат симуляции переписки",
          response_model=SubmitResult, responses={**NOT_FOUND, **INVALID})
def submit_simulation(req: SimulationSubmit) -> dict[str, Any]:
    """Балл = среднее по шагам (у каждого варианта ответа 0–100 баллов)."""
    scenario = _item(state.content["scenarios"]["scenarios"], req.scenario_id, "scenario")
    return _save(req.nickname, "simulation", req.scenario_id, scoring.score_simulation(scenario, req.answers))


@app.post("/api/incident/submit", tags=["Обучение"], summary="Результат лаборатории «Если взломали»",
          response_model=SubmitResult, responses={**NOT_FOUND, **INVALID})
def submit_incident(req: IncidentSubmit) -> dict[str, Any]:
    """Порядок важен: критичное действие вовремя даёт больше баллов, чем с опозданием; вредное — штраф."""
    inc = state.content["incidents"]
    incident = _item(inc["incidents"], req.incident_id, "incident")
    return _save(req.nickname, "incident", req.incident_id, scoring.score_incident(incident, req.actions, inc["scoring"]))


@app.post("/api/academy/submit", tags=["Обучение"], summary="Результат теста в уроке",
          response_model=SubmitResult, responses={**NOT_FOUND, **INVALID})
def submit_academy(req: AcademySubmit) -> dict[str, Any]:
    lesson = _item(state.content["lessons"]["lessons"], req.lesson_id, "lesson")
    return _save(req.nickname, "academy", req.lesson_id, scoring.score_quiz(lesson, req.answers))


@app.post("/api/blitz/submit", tags=["Обучение"], summary="Результат блица «мошенник или нет»",
          response_model=SubmitResult, responses=INVALID)
def submit_blitz(req: BlitzSubmit) -> dict[str, Any]:
    result = scoring.score_blitz(state.content["challenge"]["items"], [a.model_dump() for a in req.answers])
    return _save(req.nickname, "blitz", "blitz", result)


@app.post("/api/call/submit", tags=["Обучение"], summary="Результат тренажёра «Входящий звонок»",
          response_model=SubmitResult, responses={**NOT_FOUND, **INVALID})
def submit_call(req: CallSubmit) -> dict[str, Any]:
    """Сервер проходит по дереву звонка выбранными репликами.

    Балл = **худший** ответ на пути: одна роковая реплика (назвать код, заплатить) обнуляет результат,
    а положить трубку сразу — 100. В ответе есть `path` и `point_of_no_return` — шаг, где всё было потеряно.
    """
    call = _item(state.content["calls"]["calls"], req.call_id, "call")
    return _save(req.nickname, "call", req.call_id, scoring.score_call(call, req.answers))


@app.get("/api/leaderboard", tags=["Прогресс"], summary="Рейтинг по Cyber IQ", response_model=list[BoardRow])
def leaderboard(limit: int = Query(20, ge=1, le=100)) -> list[dict[str, Any]]:
    """Cyber IQ = взвешенное среднее лучших результатов: симуляции 30%, академия 25%, инциденты 20%, звонки 15%, блиц 10%."""
    rows = [{"nickname": nick, **scoring.cyber_iq(best, state.content)} for nick, best in state.db.all_best_scores().items()]
    rows.sort(key=lambda r: (-r["value"], r["nickname"].lower()))
    return [{"rank": i + 1, **r} for i, r in enumerate(rows[:limit])]


# ---------------- CHALLENGE (live) ----------------
@app.post("/api/challenge/rooms", tags=["Онлайн-игра"], summary="Создать комнату", response_model=Room,
          responses={429: {"description": "Слишком много комнат с одного адреса."}})
def create_room(request: Request) -> dict[str, str]:
    """Дальше подключайтесь по WebSocket к `/ws/challenge/{code}` (протокол — в docs/BACKEND.md).
    Комнаты живут в памяти одного процесса, на Vercel WebSocket не работает."""
    _limit(room_limiter, request)
    room = state.hub.manager.create()
    return {"code": room.code, "host_key": room.host_key}


@app.websocket("/ws/challenge/{code}")
async def challenge_ws(ws: WebSocket, code: str) -> None:
    ensure_ready()
    await state.hub.handle(ws, code)
