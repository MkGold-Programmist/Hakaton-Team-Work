"""Live rooms over plain HTTP: the game state lives in the database and clients poll it about once a second.

Why not WebSocket: serverless hosting (Vercel) has no long-lived connections, and several function instances
must see the same room. The timer needs no background job either — when anyone reads the room after the
question time is over (or once everyone has answered), the read itself moves the room to «reveal».

Scoring is the same as the in-memory WebSocket game: a correct answer gives 500 + up to 500 for speed
+ 50 per answer in a row (max +200); a wrong answer gives 0 and resets the streak.
"""
from __future__ import annotations

import hashlib
import hmac
import random
import secrets
import string
import time
from typing import Any

from .db import Database

BASE_POINTS, SPEED_POINTS, STREAK_POINTS, MAX_STREAK_BONUS = 500, 500, 50, 4
QUESTIONS = 8
MAX_PLAYERS = 50
ROOM_TTL_MS = 6 * 3600 * 1000
ALPHABET = "".join(c for c in string.ascii_uppercase if c not in "IO")


class LiveError(ValueError):
    def __init__(self, code: str, status: int = 409) -> None:
        super().__init__(code)
        self.status = status


def now_ms() -> int:
    return int(time.time() * 1000)


def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


class LiveRooms:
    def __init__(self, db: Database, items: list[dict[str, Any]], duration: int, clock=now_ms, rng: random.Random | None = None):
        self.db, self.items, self.duration, self.clock = db, items, duration, clock
        self.rng = rng or random.SystemRandom()
        self.by_id = {i["id"]: i for i in items}

    # ---- helpers ----
    def _room(self, conn: Any, code: str) -> dict[str, Any]:
        row = self.db._exec(conn, "SELECT code, host_key_hash, host_player, items, state, idx, started_ms, duration, created_ms "
                                  "FROM live_rooms WHERE code = ?", (code.upper(),)).fetchone()
        if not row or self.clock() - int(row[8]) > ROOM_TTL_MS:
            raise LiveError("room_not_found", 404)
        return {"code": row[0], "host_key_hash": row[1], "host_player": row[2], "items": row[3].split(","), "state": row[4],
                "idx": int(row[5]), "started_ms": int(row[6]), "duration": int(row[7])}

    def _players(self, conn: Any, code: str) -> list[dict[str, Any]]:
        rows = self.db._exec(conn, "SELECT id, name, score, streak FROM live_players WHERE code = ? ORDER BY joined_ms", (code,)).fetchall()
        return [{"id": r[0], "name": r[1], "score": int(r[2]), "streak": int(r[3])} for r in rows]

    def _answered(self, conn: Any, code: str, idx: int) -> dict[str, int]:
        rows = self.db._exec(conn, "SELECT player_id, points FROM live_answers WHERE code = ? AND idx = ?", (code, idx)).fetchall()
        return {r[0]: int(r[1]) for r in rows}

    def _maybe_reveal(self, conn: Any, room: dict[str, Any], players: list[dict[str, Any]]) -> None:
        """Lazy timer: the first read after time-up (or after everyone answered) reveals the answer."""
        if room["state"] != "question":
            return
        time_up = self.clock() >= room["started_ms"] + room["duration"] * 1000 + 300
        all_in = players and len(self._answered(conn, room["code"], room["idx"])) >= len(players)
        if time_up or all_in:
            self.db._exec(conn, "UPDATE live_rooms SET state = 'reveal' WHERE code = ? AND state = 'question' AND idx = ?",
                          (room["code"], room["idx"]))
            room["state"] = "reveal"

    # ---- actions ----
    def create(self) -> dict[str, str]:
        key = secrets.token_urlsafe(12)
        ids = ",".join(i["id"] for i in self.rng.sample(self.items, min(QUESTIONS, len(self.items))))
        with self.db._conn() as conn:
            for _ in range(10):
                code = "".join(self.rng.choice(ALPHABET) for _ in range(4))
                cur = self.db._exec(conn, "INSERT INTO live_rooms (code, host_key_hash, host_player, items, state, idx, started_ms, "
                                          "duration, created_ms) VALUES (?, ?, NULL, ?, 'lobby', -1, 0, ?, ?) "
                                          "ON CONFLICT (code) DO NOTHING", (code, _hash(key), ids, self.duration, self.clock()))
                if cur.rowcount == 1:
                    return {"code": code, "host_key": key}
        raise LiveError("busy", 503)

    def join(self, code: str, name: str, host_key: str | None) -> dict[str, Any]:
        name = " ".join((name or "").split())[:24] or "Player"
        with self.db._conn() as conn:
            room = self._room(conn, code)
            players = self._players(conn, room["code"])
            if len(players) >= MAX_PLAYERS:
                raise LiveError("room_full")
            pid = secrets.token_urlsafe(9)
            self.db._exec(conn, "INSERT INTO live_players (id, code, name, score, streak, joined_ms) VALUES (?, ?, ?, 0, 0, ?)",
                          (pid, room["code"], name, self.clock()))
            is_host = bool(host_key) and hmac.compare_digest(_hash(host_key or ""), room["host_key_hash"])
            if is_host:
                self.db._exec(conn, "UPDATE live_rooms SET host_player = ? WHERE code = ?", (pid, room["code"]))
        return {"player_id": pid, "is_host": is_host, "code": room["code"]}

    def next(self, code: str, player_id: str) -> None:
        with self.db._conn() as conn:
            room = self._room(conn, code)
            if room["host_player"] != player_id:
                raise LiveError("only_host", 403)
            if room["state"] == "lobby" or room["state"] == "reveal":
                nxt = room["idx"] + 1
                if nxt >= len(room["items"]):
                    self.db._exec(conn, "UPDATE live_rooms SET state = 'finished' WHERE code = ?", (room["code"],))
                else:
                    self.db._exec(conn, "UPDATE live_rooms SET state = 'question', idx = ?, started_ms = ? WHERE code = ?",
                                  (nxt, self.clock(), room["code"]))
            elif room["state"] == "question":  # host skips the wait
                self.db._exec(conn, "UPDATE live_rooms SET state = 'reveal' WHERE code = ?", (room["code"],))

    def answer(self, code: str, player_id: str, says_scam: bool) -> int:
        with self.db._conn() as conn:
            room = self._room(conn, code)
            players = {p["id"]: p for p in self._players(conn, room["code"])}
            player = players.get(player_id)
            if player is None:
                raise LiveError("unknown_player", 404)
            elapsed = self.clock() - room["started_ms"]
            if room["state"] != "question" or elapsed > room["duration"] * 1000 + 300:
                raise LiveError("too_late")
            item = self.by_id[room["items"][room["idx"]]]
            correct = bool(says_scam) == item["scam"]
            streak = player["streak"] + 1 if correct else 0
            speed = max(0.0, 1 - elapsed / (room["duration"] * 1000))
            bonus = STREAK_POINTS * min(streak - 1, MAX_STREAK_BONUS)
            points = BASE_POINTS + round(SPEED_POINTS * speed) + bonus if correct else 0
            cur = self.db._exec(conn, "INSERT INTO live_answers (code, idx, player_id, correct, points) VALUES (?, ?, ?, ?, ?) "
                                      "ON CONFLICT (code, idx, player_id) DO NOTHING",
                                (room["code"], room["idx"], player_id, int(correct), points))
            if cur.rowcount != 1:
                raise LiveError("already_answered")
            self.db._exec(conn, "UPDATE live_players SET score = score + ?, streak = ? WHERE id = ?", (points, streak, player_id))
            return points

    def state(self, code: str, player_id: str | None) -> dict[str, Any]:
        with self.db._conn() as conn:
            room = self._room(conn, code)
            players = self._players(conn, room["code"])
            self._maybe_reveal(conn, room, players)
            answered = self._answered(conn, room["code"], room["idx"]) if room["idx"] >= 0 else {}
        ranked = sorted(players, key=lambda p: (-p["score"], p["name"].lower()))
        board = [{"id": p["id"], "name": p["name"], "score": p["score"], "rank": i + 1, "host": p["id"] == room["host_player"]}
                 for i, p in enumerate(ranked)]
        out: dict[str, Any] = {
            "code": room["code"], "state": room["state"], "index": room["idx"], "total": len(room["items"]),
            "duration": room["duration"], "players": board, "answered": len(answered),
            "you": {"is_host": player_id is not None and player_id == room["host_player"],
                    "answered": player_id in answered, "points": answered.get(player_id or "")},
            "remaining_ms": 0, "question": None, "reveal": None,
        }
        if room["state"] in ("question", "reveal") or (room["state"] == "finished" and room["idx"] >= 0):
            item = self.by_id[room["items"][room["idx"]]]
            out["question"] = item["text"]
            if room["state"] == "question":
                out["remaining_ms"] = max(0, room["started_ms"] + room["duration"] * 1000 - self.clock())
            else:
                out["reveal"] = {"scam": item["scam"], "explain": item["explain"], "last": room["idx"] == len(room["items"]) - 1}
        return out
