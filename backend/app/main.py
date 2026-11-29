"""CYBERGUARD TJ API — Learn. Detect. Defend."""
from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import scoring
from .analyzer import ThreatScanner
from .challenge import RoomManager
from .config import settings
from .content import by_id, load_all
from .db import Database
from .schemas import AcademySubmit, BlitzSubmit, IncidentSubmit, PlayerRequest, ScanRequest, SimulationSubmit
from .ws_hub import Hub

VERSION = "1.0.0"
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


class State:
    ready = False
    content: dict[str, Any]
    db: Database
    scanner: ThreatScanner
    hub: Hub


state = State()
_init_lock = threading.Lock()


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
        logging.getLogger("cyberguard").info("Ready: engines=%s db=%s", state.scanner.engines, state.db.dialect)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    ensure_ready()
    yield


app = FastAPI(title="CYBERGUARD TJ API", version=VERSION, lifespan=lifespan)


@app.middleware("http")
async def _ready(request: Request, call_next):  # type: ignore[no-untyped-def]
    ensure_ready()
    return await call_next(request)


app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(scoring.ScoringError)
async def _scoring_error(_: Request, exc: scoring.ScoringError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})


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


# ---------------- health ----------------
@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "version": VERSION, "engines": state.scanner.engines, "db": state.db.dialect}


# ---------------- DETECT ----------------
@app.post("/api/scan")
def scan(req: ScanRequest) -> dict[str, Any]:
    result = state.scanner.scan(req.text, req.lang, use_llm=req.use_ai)
    state.db.record_scan(result["verdict"], result["score"], result["categories"], req.lang)  # no text stored
    return result


@app.get("/api/intel/stats")
def intel(days: int = 7) -> dict[str, Any]:
    return state.db.intel_stats(max(1, min(days, 90)))


# ---------------- LEARN / DEFEND ----------------
@app.post("/api/players")
def player(req: PlayerRequest) -> dict[str, Any]:
    pid = state.db.get_or_create_player(req.nickname)
    return {"nickname": req.nickname, **_progress(pid)}


@app.get("/api/players/{nickname}/progress")
def player_progress(nickname: str) -> dict[str, Any]:
    pid = state.db.find_player(scoring.validate_nickname(nickname))
    if pid is None:
        raise HTTPException(404, "Player not found")
    return _progress(pid)


@app.post("/api/simulation/submit")
def submit_simulation(req: SimulationSubmit) -> dict[str, Any]:
    scenario = _item(state.content["scenarios"]["scenarios"], req.scenario_id, "scenario")
    return _save(req.nickname, "simulation", req.scenario_id, scoring.score_simulation(scenario, req.answers))


@app.post("/api/incident/submit")
def submit_incident(req: IncidentSubmit) -> dict[str, Any]:
    inc = state.content["incidents"]
    incident = _item(inc["incidents"], req.incident_id, "incident")
    return _save(req.nickname, "incident", req.incident_id, scoring.score_incident(incident, req.actions, inc["scoring"]))


@app.post("/api/academy/submit")
def submit_academy(req: AcademySubmit) -> dict[str, Any]:
    lesson = _item(state.content["lessons"]["lessons"], req.lesson_id, "lesson")
    return _save(req.nickname, "academy", req.lesson_id, scoring.score_quiz(lesson, req.answers))


@app.post("/api/blitz/submit")
def submit_blitz(req: BlitzSubmit) -> dict[str, Any]:
    result = scoring.score_blitz(state.content["challenge"]["items"], [a.model_dump() for a in req.answers])
    return _save(req.nickname, "blitz", "blitz", result)


@app.get("/api/leaderboard")
def leaderboard(limit: int = 20) -> list[dict[str, Any]]:
    rows = [{"nickname": nick, **scoring.cyber_iq(best, state.content)} for nick, best in state.db.all_best_scores().items()]
    rows.sort(key=lambda r: (-r["value"], r["nickname"].lower()))
    return [{"rank": i + 1, **r} for i, r in enumerate(rows[: max(1, min(limit, 100))])]


# ---------------- CHALLENGE (live) ----------------
@app.post("/api/challenge/rooms")
def create_room() -> dict[str, str]:
    room = state.hub.manager.create()
    return {"code": room.code, "host_key": room.host_key}


@app.websocket("/ws/challenge/{code}")
async def challenge_ws(ws: WebSocket, code: str) -> None:
    ensure_ready()
    await state.hub.handle(ws, code)
