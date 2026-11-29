"""LLM layer (Gemini/Anthropic/OpenAI request shapes), the chat assistant and screenshot scanning.
Network calls are replaced with fakes: no key or internet is needed."""
import json

import pytest

from app.analyzer import llm
from app.config import Settings

GEMINI = Settings(llm_provider="gemini", llm_api_key="test-key")


class FakePost:
    def __init__(self, reply_text, provider="gemini"):
        self.calls = []
        self.reply_text = reply_text
        self.provider = provider

    def __call__(self, url, headers, body, timeout):
        self.calls.append({"url": url, "headers": headers, "body": body})
        if self.provider == "gemini":
            return {"candidates": [{"content": {"parts": [{"text": self.reply_text}]}}]}
        if self.provider == "anthropic":
            return {"content": [{"type": "text", "text": self.reply_text}]}
        return {"choices": [{"message": {"content": self.reply_text}}]}


def test_gemini_request_shape_and_masking(monkeypatch):
    fake = FakePost('{"summary": "Похоже на мошенничество", "advice": ["Позвоните в банк"]}')
    monkeypatch.setattr(llm, "_post", fake)
    out = llm.explain("Карта 4276 1234 5678 9012 заблокирована", "ru", "dangerous", [{"title": "Угроза"}], GEMINI)
    assert out == {"summary": "Похоже на мошенничество", "advice": ["Позвоните в банк"]}
    call = fake.calls[0]
    assert call["url"].endswith("/models/gemini-3.5-flash:generateContent")
    assert call["headers"] == {"x-goog-api-key": "test-key"}
    assert call["body"]["generationConfig"]["responseMimeType"] == "application/json"
    assert "4276" not in json.dumps(call["body"], ensure_ascii=False)  # digits never leave the server


@pytest.mark.parametrize("provider", ["anthropic", "openai"])
def test_other_providers_still_work(monkeypatch, provider):
    monkeypatch.setattr(llm, "_post", FakePost('{"reply": "Положите трубку.", "actions": ["call", "nope"]}', provider))
    out = llm.assistant([{"role": "user", "content": "Звонят из банка"}], "ru", None, Settings(llm_provider=provider, llm_api_key="k"))
    assert out == {"reply": "Положите трубку.", "actions": ["call"]}  # unknown action ids are dropped


def test_image_is_attached_to_the_request(monkeypatch):
    fake = FakePost("Ваша карта заблокирована: http://x.xyz")
    monkeypatch.setattr(llm, "_post", fake)
    assert llm.read_image("image/png", "QUJD", GEMINI) == "Ваша карта заблокирована: http://x.xyz"
    parts = fake.calls[0]["body"]["contents"][0]["parts"]
    assert parts[0] == {"inline_data": {"mime_type": "image/png", "data": "QUJD"}}


def test_failures_return_none(monkeypatch):
    def boom(*_a, **_k):
        raise TimeoutError("slow")
    monkeypatch.setattr(llm, "_post", boom)
    assert llm.assistant([{"role": "user", "content": "hi"}], "ru", None, GEMINI) is None
    assert llm.read_image("image/png", "QUJD", GEMINI) is None
    assert llm.complete("s", [{"role": "user", "content": "x"}], Settings(llm_provider="", llm_api_key="")) is None


def test_gemini_key_alone_enables_gemini(monkeypatch):
    monkeypatch.delenv("LLM_PROVIDER", raising=False)
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "abc")
    cfg = Settings()
    assert cfg.llm_provider == "gemini" and cfg.llm_api_key == "abc" and cfg.llm_enabled


# ---------------- API ----------------
@pytest.fixture()
def api(tmp_path, monkeypatch):
    import importlib

    from fastapi.testclient import TestClient

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'a.db'}")
    import app.config
    import app.main
    importlib.reload(app.config)
    main = importlib.reload(app.main)
    return main, TestClient(main.app)


def test_assistant_without_llm_returns_null_reply_and_scan(api):
    main, client = api
    main.settings = Settings(llm_provider="", llm_api_key="")
    forwarded = "Ваша карта заблокирована. Срочно подтвердите данные: http://bank-tj.secure-unlock.xyz"
    body = client.post("/api/assistant", json={"messages": [{"role": "user", "content": forwarded}]}).json()
    assert body["reply"] is None and body["source"] == "none"
    assert body["scan"]["verdict"] == "dangerous" and body["actions"] == ["scan"]
    plain = client.post("/api/assistant", json={"messages": [{"role": "user", "content": "Как защитить родителей?"}]}).json()
    assert plain["scan"] is None


def test_assistant_with_llm(api, monkeypatch):
    main, client = api
    main.settings = GEMINI
    monkeypatch.setattr(llm, "_post", FakePost('{"reply": "Не называйте код.", "actions": ["call"]}'))
    body = client.post("/api/assistant", json={"messages": [{"role": "user", "content": "Просят код из SMS"}], "lang": "ru"}).json()
    assert body == {"reply": "Не называйте код.", "actions": ["call"], "scan": None, "source": "llm"}
    wrong = {"messages": [{"role": "assistant", "content": "Привет"}]}
    assert client.post("/api/assistant", json=wrong).status_code == 422


def test_scan_image(api, monkeypatch):
    main, client = api
    payload = {"image_base64": "A" * 200, "mime": "image/png"}
    main.settings = Settings(llm_provider="", llm_api_key="")
    assert client.post("/api/scan/image", json=payload).status_code == 503
    main.settings = GEMINI
    monkeypatch.setattr(llm, "_post", FakePost("Срочно! Карта заблокирована, назовите CVV http://bank.tj.secure-login.xyz"))
    body = client.post("/api/scan/image", json=payload).json()
    assert body["text"].startswith("Срочно") and body["result"]["verdict"] == "dangerous"
    monkeypatch.setattr(llm, "_post", FakePost("  "))
    assert client.post("/api/scan/image", json=payload).status_code == 422


def test_gemini_falls_back_to_lite_model(monkeypatch):
    import urllib.error

    calls = []

    def flaky(url, headers, body, timeout):
        calls.append(url)
        if "gemini-3.5-flash:" in url:
            raise urllib.error.HTTPError(url, 503, "busy", None, None)
        return {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}
    monkeypatch.setattr(llm, "_post", flaky)
    assert llm.complete("s", [{"role": "user", "content": "x"}], GEMINI) == "ok"
    assert calls[1].endswith("/models/gemini-3.5-flash-lite:generateContent")


def test_scan_explain(api, monkeypatch):
    main, client = api
    main.settings = Settings(llm_provider="", llm_api_key="")
    assert client.post("/api/scan/explain", json={"text": "привет"}).json() == {"ai": None}
    main.settings = GEMINI
    monkeypatch.setattr(llm, "_post", FakePost('{"summary": "Мошенничество", "advice": ["Не переходите"]}'))
    assert client.post("/api/scan/explain", json={"text": "Карта заблокирована"}).json()["ai"]["summary"] == "Мошенничество"
