import pytest

from app.analyzer import analyze_rules, combine, extract_urls, verdict_for
from app.analyzer.rules_engine import mask_digits


def test_bank_phishing_is_dangerous(scanner):
    r = scanner.scan("Ваша карта заблокирована! Срочно подтвердите данные карты: http://bank-tj.secure-unlock.xyz")
    assert r["verdict"] == "dangerous"
    ids = {f["id"] for f in r["findings"]}
    assert {"account_block", "urgency", "url_risky_tld", "url_http_only", "url_keyword_host"} <= ids


def test_legit_otp_sms_is_safe(scanner):
    r = scanner.scan("Код для входа: 482913. Никому не сообщайте этот код, даже сотрудникам банка.")
    assert r["verdict"] == "safe", r


def test_everyday_messages_are_safe(scanner):
    for text in ["Встречаемся завтра в 10 у университета", "Пагоҳ соати 9 вохӯрем", "See you at 7 near the cinema"]:
        assert scanner.scan(text)["verdict"] == "safe", text


@pytest.mark.parametrize("lang", ["ru", "tg", "en"])
def test_every_scenario_message_is_flagged(scanner, content, lang):
    for sc in content["scenarios"]["scenarios"]:
        text = sc["steps"][0]["messages"][0]["text"][lang]
        assert scanner.scan(text, lang)["verdict"] != "safe", (sc["id"], lang)


@pytest.mark.parametrize("lang", ["ru", "tg", "en"])
def test_challenge_items_accuracy(scanner, content, lang):
    """Challenge items are not in the ML training data. Rules were tuned with them in view, so treat this as a smoke benchmark."""
    items = content["challenge"]["items"]
    hits = sum((scanner.scan(i["text"][lang], lang)["verdict"] != "safe") == i["scam"] for i in items)
    assert hits / len(items) >= 0.9, f"{hits}/{len(items)} in {lang}"


def test_localised_findings(scanner):
    text = "Срочно! Ваша карта заблокирована"
    assert scanner.scan(text, "tg")["findings"][0]["title"] != scanner.scan(text, "en")["findings"][0]["title"]


def test_url_extraction():
    urls = extract_urls("Тут (bit.ly/abc), тут http://192.168.0.1/x, версия 1.2.3.4 и bank.tj.")
    hosts = [u["host"] for u in urls]
    assert hosts == ["bit.ly", "192.168.0.1", "bank.tj"]


def test_url_checks(content):
    rules = content["rules"]
    r = analyze_rules("http://user@xn--80ak6aa92e.com https://a.b.c.example.top paypa1-login.com", rules)
    ids = {f["id"] for f in r["findings"]}
    assert {"url_at_symbol", "url_punycode", "url_http_only", "url_many_subdomains", "url_risky_tld",
            "url_keyword_host"} <= ids


def test_card_number_is_masked(content):
    r = analyze_rules("переведи на 4276 1234 5678 9012", content["rules"])
    card = next(f for f in r["findings"] if f["id"] == "card_number")
    assert card["evidence"] == ["4276 •••• •••• 9012"]
    assert mask_digits("1234567812345678") == "1234••••••••5678"


def test_score_is_capped(content):
    text = " ".join(k for rule in content["rules"]["rules"] if rule["weight"] > 0 for k in rule.get("keywords", [])[:2])
    assert analyze_rules(text, content["rules"])["score"] == 100


def test_combine_never_lowers_rule_score():
    assert combine(80, 0.0) == 80
    assert combine(0, 1.0) == 40
    assert combine(0, 0.5) == 0
    assert combine(-15, 0.75) == 11
    assert combine(130, None) == 100
    assert combine(30, None) == 30


def test_verdict_thresholds():
    t = {"suspicious": 25, "dangerous": 60}
    assert [verdict_for(s, t) for s in (0, 24, 25, 59, 60, 100)] == ["safe", "safe", "suspicious", "suspicious", "dangerous", "dangerous"]


def test_ml_ranks_unseen_scam_above_legit(scanner):
    clf = scanner.classifier
    assert clf.ready and clf.trained_on > 50
    scam = clf.predict_proba("Подтвердите личность, иначе счёт закроют, введите код")
    legit = clf.predict_proba("Купи, пожалуйста, хлеб по дороге домой")
    assert scam > legit
