"""Live multiplayer 'Scam or Safe?' rooms. Pure logic, no I/O, so it is unit-testable.

The WebSocket layer (ws_hub.py) only moves JSON between sockets and this state machine.
"""
from __future__ import annotations

import random
import secrets
import string
import time
from dataclasses import dataclass, field
from typing import Any, Callable

MAX_PLAYERS = 60
BASE_POINTS = 500
SPEED_POINTS = 500


class RoomError(ValueError):
    pass


@dataclass
class Player:
    id: str
    name: str
    score: int = 0
    streak: int = 0
    answered: dict[int, bool] = field(default_factory=dict)


@dataclass
class Room:
    code: str
    host_key: str
    items: list[dict[str, Any]]
    duration: int
    clock: Callable[[], float] = time.monotonic
    players: dict[str, Player] = field(default_factory=dict)
    state: str = "lobby"  # lobby -> question -> reveal -> ... -> finished
    index: int = -1
    started_at: float = 0.0
    host_id: str | None = None

    # ----- lobby -----
    def join(self, name: str, host_key: str | None = None) -> Player:
        name = " ".join(name.split())[:24]
        if len(name) < 2:
            raise RoomError("name_too_short")
        if len(self.players) >= MAX_PLAYERS:
            raise RoomError("room_full")
        if any(p.name.lower() == name.lower() for p in self.players.values()):
            raise RoomError("name_taken")
        player = Player(id=secrets.token_hex(4), name=name)
        self.players[player.id] = player
        if host_key and secrets.compare_digest(host_key, self.host_key) and self.host_id is None:
            self.host_id = player.id
        return player

    def leave(self, player_id: str) -> None:
        self.players.pop(player_id, None)
        if player_id == self.host_id:  # promote the next player so the game never gets stuck
            self.host_id = next(iter(self.players), None)

    def is_host(self, player_id: str) -> bool:
        return player_id == self.host_id

    # ----- game flow -----
    def next_question(self, player_id: str) -> dict[str, Any]:
        if not self.is_host(player_id):
            raise RoomError("host_only")
        if self.state == "question":
            raise RoomError("question_running")
        if self.state == "finished":
            raise RoomError("finished")
        self.index += 1
        if self.index >= len(self.items):
            self.state = "finished"
            return {"type": "finished", "leaderboard": self.leaderboard()}
        self.state = "question"
        self.started_at = self.clock()
        item = self.items[self.index]
        return {"type": "question", "index": self.index, "total": len(self.items),
                "text": item["text"], "duration": self.duration}

    def answer(self, player_id: str, says_scam: bool) -> int:
        if self.state != "question":
            raise RoomError("no_question")
        player = self.players.get(player_id)
        if player is None:
            raise RoomError("unknown_player")
        if self.index in player.answered:
            raise RoomError("already_answered")
        elapsed = self.clock() - self.started_at
        if elapsed > self.duration:
            raise RoomError("too_late")
        correct = bool(says_scam) == self.items[self.index]["scam"]
        player.answered[self.index] = correct
        if not correct:
            player.streak = 0
            return 0
        player.streak += 1
        speed = max(0.0, 1 - elapsed / self.duration)
        points = BASE_POINTS + round(SPEED_POINTS * speed) + 50 * min(player.streak - 1, 4)
        player.score += points
        return points

    def everyone_answered(self) -> bool:
        return bool(self.players) and all(self.index in p.answered for p in self.players.values())

    def reveal(self) -> dict[str, Any]:
        if self.state != "question":
            raise RoomError("no_question")
        self.state = "reveal"
        item = self.items[self.index]
        return {"type": "reveal", "index": self.index, "scam": item["scam"], "explain": item["explain"],
                "last": self.index == len(self.items) - 1, "leaderboard": self.leaderboard()}

    def leaderboard(self) -> list[dict[str, Any]]:
        ranked = sorted(self.players.values(), key=lambda p: (-p.score, p.name.lower()))
        return [{"id": p.id, "name": p.name, "score": p.score, "rank": i + 1} for i, p in enumerate(ranked)]

    def lobby(self) -> dict[str, Any]:
        return {"type": "lobby", "code": self.code, "state": self.state,
                "players": [{"id": p.id, "name": p.name, "host": p.id == self.host_id} for p in self.players.values()]}


class RoomManager:
    def __init__(self, items: list[dict[str, Any]], duration: int, questions: int = 8,
                 clock: Callable[[], float] = time.monotonic, rng: random.Random | None = None) -> None:
        self.items = items
        self.duration = duration
        self.questions = min(questions, len(items))
        self.clock = clock
        self.rng = rng or random.Random()
        self.rooms: dict[str, Room] = {}

    def _code(self) -> str:
        alphabet = "".join(c for c in string.ascii_uppercase if c not in "IO")
        while True:
            code = "".join(self.rng.choice(alphabet) for _ in range(4))
            if code not in self.rooms:
                return code

    def create(self) -> Room:
        room = Room(code=self._code(), host_key=secrets.token_urlsafe(12),
                    items=self.rng.sample(self.items, self.questions), duration=self.duration, clock=self.clock)
        self.rooms[room.code] = room
        return room

    def get(self, code: str) -> Room:
        room = self.rooms.get(code.upper())
        if room is None:
            raise RoomError("room_not_found")
        return room

    def drop_if_empty(self, code: str) -> None:
        room = self.rooms.get(code)
        if room is not None and not room.players:
            del self.rooms[code]
