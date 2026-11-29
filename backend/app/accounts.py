"""Аккаунты: ник + PIN. В базе только хеши PIN и токенов."""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets

PIN_RE = re.compile(r"^\S{4,32}$")
ITERATIONS = 120_000


class AuthError(ValueError):
    pass


def validate_pin(pin: str) -> str:
    if not PIN_RE.match(pin or ""):
        raise AuthError("PIN must be 4-32 characters without spaces")
    return pin


def hash_pin(pin: str, salt: str | None = None) -> tuple[str, str]:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return digest, salt


def check_pin(pin: str, pin_hash: str, salt: str) -> bool:
    return hmac.compare_digest(hash_pin(pin, salt)[0], pin_hash)


def new_token() -> tuple[str, str]:
    """(токен для клиента, хеш для базы)"""
    token = secrets.token_urlsafe(32)
    return token, token_hash(token)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
