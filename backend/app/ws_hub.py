"""WebSocket glue for live challenge rooms. Game rules live in challenge.py."""
from __future__ import annotations

import asyncio
import contextlib
import logging
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from .challenge import Room, RoomError, RoomManager

log = logging.getLogger(__name__)


class Hub:
    def __init__(self, manager: RoomManager) -> None:
        self.manager = manager
        self.sockets: dict[str, dict[str, WebSocket]] = {}  # room code -> player id -> socket
        self.timers: dict[str, asyncio.Task[None]] = {}

    async def broadcast(self, code: str, message: dict[str, Any]) -> None:
        dead = []
        for pid, ws in list(self.sockets.get(code, {}).items()):
            try:
                await ws.send_json(message)
            except Exception:  # client vanished mid-send
                dead.append(pid)
        for pid in dead:
            self.sockets.get(code, {}).pop(pid, None)

    async def _reveal(self, room: Room) -> None:
        if room.state == "question":
            await self.broadcast(room.code, room.reveal())

    def _start_timer(self, room: Room, index: int) -> None:
        async def countdown() -> None:
            await asyncio.sleep(room.duration + 0.5)
            if room.state == "question" and room.index == index:
                await self._reveal(room)
        old = self.timers.pop(room.code, None)
        if old:
            old.cancel()
        self.timers[room.code] = asyncio.create_task(countdown())

    async def handle(self, ws: WebSocket, code: str) -> None:
        await ws.accept()
        try:
            room = self.manager.get(code)
        except RoomError as exc:
            await ws.send_json({"type": "error", "message": str(exc)})
            await ws.close()
            return

        player_id: str | None = None
        try:
            while True:
                msg = await ws.receive_json()
                if not isinstance(msg, dict):
                    continue
                kind = msg.get("type")
                try:
                    if kind == "join" and player_id is None:
                        player = room.join(str(msg.get("name", "")), msg.get("host_key"))
                        player_id = player.id
                        self.sockets.setdefault(room.code, {})[player_id] = ws
                        await ws.send_json({"type": "joined", "player_id": player_id, "is_host": room.is_host(player_id)})
                        await self.broadcast(room.code, room.lobby())
                    elif player_id is None:
                        raise RoomError("join_first")
                    elif kind == "next":
                        out = room.next_question(player_id)
                        await self.broadcast(room.code, out)
                        if out["type"] == "question":
                            self._start_timer(room, room.index)
                    elif kind == "answer":
                        points = room.answer(player_id, bool(msg.get("scam")))
                        await ws.send_json({"type": "answer_ack", "points": points})
                        await self.broadcast(room.code, {"type": "progress",
                                                         "answered": sum(room.index in p.answered for p in room.players.values()),
                                                         "total": len(room.players)})
                        if room.everyone_answered():
                            await self._reveal(room)
                    else:
                        raise RoomError("unknown_message")
                except RoomError as exc:
                    await ws.send_json({"type": "error", "message": str(exc)})
        except (WebSocketDisconnect, RuntimeError, ValueError):
            pass
        finally:
            if player_id:
                room.leave(player_id)
                self.sockets.get(room.code, {}).pop(player_id, None)
                with contextlib.suppress(Exception):
                    await self.broadcast(room.code, room.lobby())
            if not room.players:
                timer = self.timers.pop(room.code, None)
                if timer:
                    timer.cancel()
                self.sockets.pop(room.code, None)
                self.manager.drop_if_empty(room.code)
