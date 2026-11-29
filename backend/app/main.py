"""CYBERGUARD TJ API — Learn. Detect. Defend.

Full guide: docs/BACKEND.md. Interactive docs when the server runs: /docs (Swagger) and /redoc.
"""
from __future__ import annotations

import json
import logging
import random
import threading
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field

from . import accounts, duels, scoring
from .analyzer import ThreatScanner, llm
from .challenge import RoomManager
from .config import settings
from .content import by_id, load_all
from .db import Database
from .live import LiveError, LiveRooms
from .ratelimit import RateLimiter
from .schemas import (
    AcademySubmit,
    AssistantReply,
    AssistantRequest,
    AuthRequest,
    AuthResult,
    BlitzSubmit,
    BoardRow,
    CallSubmit,
    DuelSubmit,
    DuelView,
    ExplainRequest,
    ExplainResult,
    Health,
    ImageScanRequest,
    ImageScanResult,
    IncidentSubmit,
    IntelStats,
    Me,
    PlayerProgress,
    PlayerRequest,
    Progress,
    QuizRequest,
    QuizResult,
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
    {"name": "Аккаунт", "description": "Регистрация по нику и PIN, вход и выход. Нужен для дуэлей."},
    {"name": "Дуэли", "description": "Вызов по коду: все отвечают на одни и те же 8 сообщений, сервер считает очки. Без WebSocket."},
    {"name": "Онлайн-игра", "description": "Комнаты для игры «мошенник или нет» в реальном времени (WebSocket)."},
]


class State:
    ready = False
    content: dict[str, Any]
    db: Database
    scanner: ThreatScanner
    hub: Hub
    live: LiveRooms


state = State()
_init_lock = threading.Lock()
scan_limiter = RateLimiter(settings.scan_rate_limit)
room_limiter = RateLimiter(settings.room_rate_limit)
auth_limiter = RateLimiter(10)  # PIN guessing protection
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
        state.live = LiveRooms(state.db, ch["items"], ch["time_per_question"])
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


app.add_middleware(GZipMiddleware, minimum_size=800)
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


# ---------------- ACCOUNTS ----------------
def _auth(request: Request, required: bool = True) -> tuple[int, str] | None:
    header = request.headers.get("authorization", "")
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""
    found = state.db.session_player(accounts.token_hash(token)) if token else None
    if found is None and required:
        raise HTTPException(401, "Sign in first")
    return found


def _login(pid: int, nickname: str) -> dict[str, Any]:
    token, digest = accounts.new_token()
    state.db.add_session(digest, pid)
    return {"token": token, "nickname": nickname, "progress": _progress(pid)}


@app.post("/api/auth/register", tags=["Аккаунт"], summary="Зарегистрироваться", response_model=AuthResult,
          responses={409: {"description": "Ник уже занят."}, 422: {"description": "Плохой ник или PIN."}})
def register(req: AuthRequest, request: Request) -> dict[str, Any]:
    """Если ник уже играл без регистрации, его прогресс переходит в аккаунт."""
    _limit(auth_limiter, request)
    try:
        accounts.validate_pin(req.pin)
    except accounts.AuthError as exc:
        raise HTTPException(422, str(exc)) from exc
    pid = state.db.get_or_create_player(req.nickname)
    pin_hash, salt = accounts.hash_pin(req.pin)
    if not state.db.create_account(pid, pin_hash, salt):
        raise HTTPException(409, "This nickname is already registered")
    return _login(pid, req.nickname)


@app.post("/api/auth/login", tags=["Аккаунт"], summary="Войти", response_model=AuthResult,
          responses={401: {"description": "Неверный ник или PIN."}, 429: {"description": "Слишком много попыток."}})
def login(req: AuthRequest, request: Request) -> dict[str, Any]:
    _limit(auth_limiter, request)
    pid = state.db.find_player(req.nickname)
    acc = state.db.account(pid) if pid is not None else None
    if pid is None or acc is None or not accounts.check_pin(req.pin, *acc):
        raise HTTPException(401, "Wrong nickname or PIN")
    return _login(pid, req.nickname)


@app.get("/api/auth/me", tags=["Аккаунт"], summary="Кто я", response_model=Me, responses={401: {"description": "Не выполнен вход."}})
def me(request: Request) -> dict[str, Any]:
    pid, nick = _auth(request)  # type: ignore[misc]
    return {"nickname": nick, "progress": _progress(pid)}


@app.post("/api/auth/logout", tags=["Аккаунт"], summary="Выйти")
def logout(request: Request) -> dict[str, bool]:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        state.db.drop_session(accounts.token_hash(header[7:].strip()))
    return {"ok": True}


# ---------------- DUELS ----------------
def _duel_view(code: str, me_id: int | None) -> dict[str, Any]:
    duel = state.db.duel(code.upper())
    if duel is None:
        raise HTTPException(404, "Duel not found")
    items = state.content["challenge"]["items"]
    mine = next((r for r in duel["results"] if r["player_id"] == me_id), None)
    out_items = []
    for item_id in duel["items"]:
        item = by_id(items, item_id) or {}
        out_items.append({"id": item_id, "text": item.get("text"),
                          "scam": item.get("scam") if mine else None, "explain": item.get("explain") if mine else None})
    return {
        "code": duel["code"], "creator": duel["creator"], "seconds": state.content["challenge"]["time_per_question"],
        "items": out_items, "you_played": mine is not None,
        "your_answers": json.loads(mine["answers"]) if mine else None,
        "results": [{"nickname": r["nickname"], "score": r["score"], "correct": r["correct"], "finished_at": r["finished_at"],
                     "you": r["player_id"] == me_id} for r in duel["results"]],
    }


@app.post("/api/duels", tags=["Дуэли"], summary="Создать дуэль", response_model=DuelView, responses={401: {"description": "Нужен вход."}})
def create_duel(request: Request) -> dict[str, Any]:
    """Сервер выбирает 8 случайных сообщений и выдаёт код. Сыграйте сами и отправьте код другу."""
    pid, _ = _auth(request)  # type: ignore[misc]
    _limit(room_limiter, request)
    ids = duels.pick_items(state.content["challenge"]["items"])
    for _ in range(5):
        code = duels.new_code()
        if state.db.create_duel(code, pid, ids):
            return _duel_view(code, pid)
    raise HTTPException(503, "Could not create a duel, try again")


@app.get("/api/duels/mine", tags=["Дуэли"], summary="Мои дуэли", response_model=list[DuelView])
def my_duels(request: Request) -> list[dict[str, Any]]:
    pid, _ = _auth(request)  # type: ignore[misc]
    return [_duel_view(code, pid) for code in state.db.player_duels(pid)]


@app.get("/api/duels/{code}", tags=["Дуэли"], summary="Открыть дуэль по коду", response_model=DuelView,
         responses={404: {"description": "Нет такой дуэли."}})
def get_duel(code: str, request: Request) -> dict[str, Any]:
    """Правильные ответы и объяснения приходят только тем, кто уже сыграл эту дуэль."""
    found = _auth(request, required=False)
    return _duel_view(code, found[0] if found else None)


@app.post("/api/duels/{code}/submit", tags=["Дуэли"], summary="Отправить ответы дуэли", response_model=DuelView,
          responses={401: {"description": "Нужен вход."}, 404: {"description": "Нет такой дуэли."},
                     409: {"description": "Вы уже сыграли эту дуэль."}, 422: {"description": "Ответы не совпадают с вопросами."}})
def submit_duel(code: str, req: DuelSubmit, request: Request) -> dict[str, Any]:
    pid, _ = _auth(request)  # type: ignore[misc]
    duel = state.db.duel(code.upper())
    if duel is None:
        raise HTTPException(404, "Duel not found")
    ch = state.content["challenge"]
    try:
        result = duels.score(ch["items"], duel["items"], [a.model_dump() for a in req.answers], ch["time_per_question"])
    except duels.DuelError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not state.db.add_duel_result(duel["code"], pid, result["score"], result["correct"], json.dumps(result["detail"])):
        raise HTTPException(409, "You have already played this duel")
    state.db.add_result(pid, "blitz", "blitz", round(100 * result["correct"] / result["total"]))
    return _duel_view(duel["code"], pid)


# ---------------- AI QUIZZES ----------------
def _quiz_from_bank(lang: str, count: int) -> dict[str, Any]:
    from .content import localize

    pool = [q for lesson in state.content["lessons"]["lessons"] for q in lesson["quiz"]]
    picked = random.sample(pool, min(count, len(pool)))
    return {"source": "bank", "title": {"ru": "Смешанный тест", "tg": "Тести омехта", "en": "Mixed quiz"}[lang],
            "quiz": [{"q": localize(q["q"], lang), "options": [localize(o, lang) for o in q["options"]],
                      "answer": q["answer"], "explain": localize(q["explain"], lang)} for q in picked]}


@app.post("/api/quiz/generate", tags=["Обучение"], summary="Новый тест от ИИ", response_model=QuizResult,
          responses={429: {"description": "Слишком много запросов."}})
def generate_quiz(req: QuizRequest, request: Request) -> dict[str, Any]:
    """ИИ придумывает свежие вопросы-ситуации на заданную тему. Без ключа LLM или при сбое тест собирается
    из готовых вопросов уроков (`source: "bank"`), так что ответ есть всегда."""
    _limit(assistant_limiter, request)
    quiz = llm.generate_quiz(req.topic, req.lang, req.count, settings) if settings.llm_enabled else None
    return {"source": "llm", **quiz} if quiz else _quiz_from_bank(req.lang, req.count)


# ---------------- CHALLENGE (live) ----------------
# ---------------- LIVE ROOMS over HTTP (work on serverless hosting too) ----------------
class LiveJoin(BaseModel):
    name: str = Field(min_length=1, max_length=24)
    host_key: str | None = None


class LivePlayer(BaseModel):
    player_id: str = Field(min_length=4, max_length=40)


class LiveAnswer(LivePlayer):
    scam: bool


def _live(fn):  # type: ignore[no-untyped-def]
    try:
        return fn()
    except LiveError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@app.post("/api/live", tags=["Онлайн-игра"], summary="Создать комнату", response_model=Room,
          responses={429: {"description": "Слишком много комнат с одного адреса."}})
def live_create(request: Request) -> dict[str, str]:
    """Комната живёт в базе данных, игроки опрашивают `GET /api/live/{code}` примерно раз в секунду.
    Работает и на Vercel (нужен общий `DATABASE_URL`, чтобы все экземпляры видели одну комнату)."""
    _limit(room_limiter, request)
    return _live(state.live.create)


@app.post("/api/live/{code}/join", tags=["Онлайн-игра"], summary="Войти в комнату",
          responses={404: {"description": "Нет такой комнаты."}, 409: {"description": "Комната заполнена."}})
def live_join(code: str, req: LiveJoin) -> dict[str, Any]:
    """Ведущий передаёт `host_key`, полученный при создании. В ответе `player_id` — его передают в остальные запросы."""
    return _live(lambda: state.live.join(code, req.name, req.host_key))


@app.get("/api/live/{code}", tags=["Онлайн-игра"], summary="Состояние комнаты")
def live_state(code: str, player: str | None = None) -> dict[str, Any]:
    """state: lobby → question → reveal → … → finished. Пока идёт вопрос, `remaining_ms` — сколько осталось.
    Когда время вышло или ответили все, первый же запрос переводит комнату в reveal."""
    return _live(lambda: state.live.state(code, player))


@app.post("/api/live/{code}/next", tags=["Онлайн-игра"], summary="Следующий шаг (только ведущий)",
          responses={403: {"description": "Это может только ведущий."}})
def live_next(code: str, req: LivePlayer) -> dict[str, Any]:
    _live(lambda: state.live.next(code, req.player_id))
    return state.live.state(code, req.player_id)


@app.post("/api/live/{code}/answer", tags=["Онлайн-игра"], summary="Ответить на вопрос",
          responses={409: {"description": "Уже ответили или время вышло."}})
def live_answer(code: str, req: LiveAnswer) -> dict[str, int]:
    return {"points": _live(lambda: state.live.answer(code, req.player_id, req.scam))}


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
