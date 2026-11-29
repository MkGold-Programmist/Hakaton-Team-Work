"""Tiny repository over DB-API: PostgreSQL in production (psycopg 3), SQLite for local dev/tests.

Privacy by design: scanned message text is never stored, only verdict, score and categories.
"""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Iterator

SCHEMA = """
CREATE TABLE IF NOT EXISTS players (
    id {pk},
    nickname TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
    id {pk},
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    module TEXT NOT NULL,
    item_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_results_player ON results(player_id, module, item_id);
CREATE TABLE IF NOT EXISTS scans (
    id {pk},
    verdict TEXT NOT NULL,
    score INTEGER NOT NULL,
    categories TEXT NOT NULL,
    lang TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scans_created ON scans(created_at);
CREATE TABLE IF NOT EXISTS accounts (
    player_id INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    pin_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS duels (
    code TEXT PRIMARY KEY,
    creator_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    items TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS duel_results (
    id {pk},
    code TEXT NOT NULL REFERENCES duels(code) ON DELETE CASCADE,
    player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    answers TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (code, player_id)
);
CREATE INDEX IF NOT EXISTS idx_duel_results_player ON duel_results(player_id);
CREATE TABLE IF NOT EXISTS live_rooms (
    code TEXT PRIMARY KEY,
    host_key_hash TEXT NOT NULL,
    host_player TEXT,
    items TEXT NOT NULL,
    state TEXT NOT NULL,
    idx INTEGER NOT NULL,
    started_ms BIGINT NOT NULL,
    duration INTEGER NOT NULL,
    created_ms BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS live_players (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL REFERENCES live_rooms(code) ON DELETE CASCADE,
    name TEXT NOT NULL,
    score INTEGER NOT NULL,
    streak INTEGER NOT NULL,
    joined_ms BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_live_players_code ON live_players(code);
CREATE TABLE IF NOT EXISTS live_answers (
    code TEXT NOT NULL REFERENCES live_rooms(code) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    player_id TEXT NOT NULL REFERENCES live_players(id) ON DELETE CASCADE,
    correct INTEGER NOT NULL,
    points INTEGER NOT NULL,
    PRIMARY KEY (code, idx, player_id)
);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Database:
    def __init__(self, url: str) -> None:
        self.url = url
        if url.startswith("sqlite"):
            self.dialect = "sqlite"
            self._path = url.split("sqlite:///", 1)[-1] or ":memory:"
            self._memory_conn = sqlite3.connect(":memory:", check_same_thread=False) if self._path == ":memory:" else None
        elif url.startswith(("postgresql://", "postgres://")):
            self.dialect = "postgres"
        else:
            raise ValueError(f"Unsupported DATABASE_URL: {url}")

    # ----- connection handling -----
    @contextmanager
    def _conn(self) -> Iterator[Any]:
        if self.dialect == "sqlite":
            conn = self._memory_conn or sqlite3.connect(self._path)
            conn.execute("PRAGMA foreign_keys = ON")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                if self._memory_conn is None:
                    conn.close()
        else:
            import psycopg  # imported lazily so SQLite dev mode needs no driver

            with psycopg.connect(self.url) as conn:  # commits on success, rolls back on error
                yield conn

    def _sql(self, query: str) -> str:
        return query.replace("?", "%s") if self.dialect == "postgres" else query

    def _exec(self, conn: Any, query: str, params: tuple = ()) -> Any:
        cur = conn.cursor()
        cur.execute(self._sql(query), params)
        return cur

    # ----- schema -----
    def init(self) -> None:
        pk = "INTEGER PRIMARY KEY AUTOINCREMENT" if self.dialect == "sqlite" else "SERIAL PRIMARY KEY"
        with self._conn() as conn:
            for stmt in SCHEMA.format(pk=pk).split(";"):
                if stmt.strip():
                    self._exec(conn, stmt)

    # ----- players & results -----
    def get_or_create_player(self, nickname: str) -> int:
        with self._conn() as conn:
            self._exec(conn, "INSERT INTO players (nickname, created_at) VALUES (?, ?) ON CONFLICT (nickname) DO NOTHING",
                       (nickname, _now()))
            row = self._exec(conn, "SELECT id FROM players WHERE nickname = ?", (nickname,)).fetchone()
            return int(row[0])

    def add_result(self, player_id: int, module: str, item_id: str, score: int) -> None:
        with self._conn() as conn:
            self._exec(conn, "INSERT INTO results (player_id, module, item_id, score, created_at) VALUES (?, ?, ?, ?, ?)",
                       (player_id, module, item_id, int(score), _now()))

    def best_scores(self, player_id: int) -> dict[str, dict[str, int]]:
        with self._conn() as conn:
            rows = self._exec(conn, "SELECT module, item_id, MAX(score) FROM results WHERE player_id = ? GROUP BY module, item_id",
                              (player_id,)).fetchall()
        best: dict[str, dict[str, int]] = {}
        for module, item_id, score in rows:
            best.setdefault(module, {})[item_id] = int(score)
        return best

    def all_best_scores(self) -> dict[str, dict[str, dict[str, int]]]:
        with self._conn() as conn:
            rows = self._exec(conn, """
                SELECT p.nickname, r.module, r.item_id, MAX(r.score)
                FROM results r JOIN players p ON p.id = r.player_id
                GROUP BY p.nickname, r.module, r.item_id
            """).fetchall()
        out: dict[str, dict[str, dict[str, int]]] = {}
        for nick, module, item_id, score in rows:
            out.setdefault(nick, {}).setdefault(module, {})[item_id] = int(score)
        return out

    def find_player(self, nickname: str) -> int | None:
        with self._conn() as conn:
            row = self._exec(conn, "SELECT id FROM players WHERE nickname = ?", (nickname,)).fetchone()
        return int(row[0]) if row else None

    # ----- anonymised threat intelligence -----
    def record_scan(self, verdict: str, score: int, categories: list[str], lang: str) -> None:
        with self._conn() as conn:
            self._exec(conn, "INSERT INTO scans (verdict, score, categories, lang, created_at) VALUES (?, ?, ?, ?, ?)",
                       (verdict, int(score), ",".join(categories), lang, _now()))

    def intel_stats(self, days: int = 7) -> dict[str, Any]:
        since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")
        with self._conn() as conn:
            rows = self._exec(conn, "SELECT verdict, categories, created_at FROM scans WHERE created_at >= ?",
                              (since,)).fetchall()
        verdicts = {"safe": 0, "suspicious": 0, "dangerous": 0}
        categories: dict[str, int] = {}
        per_day: dict[str, int] = {}
        for verdict, cats, created in rows:
            verdicts[verdict] = verdicts.get(verdict, 0) + 1
            for c in filter(None, cats.split(",")):
                categories[c] = categories.get(c, 0) + 1
            per_day[created[:10]] = per_day.get(created[:10], 0) + 1
        top = sorted(categories.items(), key=lambda kv: -kv[1])
        return {"days": days, "total": len(rows), "verdicts": verdicts,
                "categories": [{"category": k, "count": v} for k, v in top],
                "per_day": [{"day": d, "count": per_day[d]} for d in sorted(per_day)]}

    # ----- accounts & sessions (PIN hashes and token hashes only, never the secrets themselves) -----
    def account(self, player_id: int) -> tuple[str, str] | None:
        with self._conn() as conn:
            row = self._exec(conn, "SELECT pin_hash, salt FROM accounts WHERE player_id = ?", (player_id,)).fetchone()
        return (row[0], row[1]) if row else None

    def create_account(self, player_id: int, pin_hash: str, salt: str) -> bool:
        with self._conn() as conn:
            cur = self._exec(conn, "INSERT INTO accounts (player_id, pin_hash, salt, created_at) VALUES (?, ?, ?, ?) "
                                   "ON CONFLICT (player_id) DO NOTHING", (player_id, pin_hash, salt, _now()))
            return cur.rowcount == 1

    def add_session(self, token_hash: str, player_id: int) -> None:
        with self._conn() as conn:
            self._exec(conn, "INSERT INTO sessions (token_hash, player_id, created_at) VALUES (?, ?, ?)", (token_hash, player_id, _now()))

    def session_player(self, token_hash: str) -> tuple[int, str] | None:
        with self._conn() as conn:
            row = self._exec(conn, "SELECT p.id, p.nickname FROM sessions s JOIN players p ON p.id = s.player_id "
                                   "WHERE s.token_hash = ?", (token_hash,)).fetchone()
        return (int(row[0]), row[1]) if row else None

    def drop_session(self, token_hash: str) -> None:
        with self._conn() as conn:
            self._exec(conn, "DELETE FROM sessions WHERE token_hash = ?", (token_hash,))

    # ----- duels -----
    def create_duel(self, code: str, creator_id: int, items: list[str]) -> bool:
        with self._conn() as conn:
            cur = self._exec(conn, "INSERT INTO duels (code, creator_id, items, created_at) VALUES (?, ?, ?, ?) "
                                   "ON CONFLICT (code) DO NOTHING", (code, creator_id, ",".join(items), _now()))
            return cur.rowcount == 1

    def duel(self, code: str) -> dict[str, Any] | None:
        with self._conn() as conn:
            row = self._exec(conn, "SELECT d.code, p.nickname, d.items, d.created_at FROM duels d "
                                   "JOIN players p ON p.id = d.creator_id WHERE d.code = ?", (code,)).fetchone()
            if not row:
                return None
            results = self._exec(conn, "SELECT p.id, p.nickname, r.score, r.correct, r.answers, r.created_at FROM duel_results r "
                                       "JOIN players p ON p.id = r.player_id WHERE r.code = ? ORDER BY r.score DESC, r.created_at",
                                 (code,)).fetchall()
        return {"code": row[0], "creator": row[1], "items": row[2].split(","), "created_at": row[3],
                "results": [{"player_id": int(r[0]), "nickname": r[1], "score": int(r[2]), "correct": int(r[3]),
                             "answers": r[4], "finished_at": r[5]} for r in results]}

    def add_duel_result(self, code: str, player_id: int, score: int, correct: int, answers: str) -> bool:
        with self._conn() as conn:
            cur = self._exec(conn, "INSERT INTO duel_results (code, player_id, score, correct, answers, created_at) "
                                   "VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (code, player_id) DO NOTHING",
                             (code, player_id, int(score), int(correct), answers, _now()))
            return cur.rowcount == 1

    def player_duels(self, player_id: int, limit: int = 10) -> list[str]:
        with self._conn() as conn:
            rows = self._exec(conn, "SELECT code FROM (SELECT code, created_at FROM duels WHERE creator_id = ? "
                                    "UNION SELECT code, created_at FROM duel_results WHERE player_id = ?) t "
                                    "ORDER BY created_at DESC LIMIT ?", (player_id, player_id, limit)).fetchall()
        return list(dict.fromkeys(r[0] for r in rows))
