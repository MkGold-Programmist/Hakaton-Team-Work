"""Lightweight ML classifier: character n-gram TF-IDF + logistic regression.

Character n-grams work across Russian, Tajik and English without tokenizers and are robust
to typos and creative spelling ("п0дтвердите", "bl0cked"). Training takes well under a second,
so the model is trained at startup from a seed dataset plus the scam texts in the shared content.
Grow SEED_DATA (or load a CSV) to improve quality.
"""
from __future__ import annotations

import logging
from typing import Any

log = logging.getLogger(__name__)

# label 1 = scam / phishing, 0 = legitimate
SEED_DATA: list[tuple[str, int]] = [
    # --- scam (ru) ---
    ("Ваша карта заблокирована. Для разблокировки перейдите по ссылке и введите данные", 1),
    ("Служба безопасности банка. Продиктуйте код из смс для отмены операции", 1),
    ("Поздравляем! Вы выиграли приз. Оплатите доставку по ссылке", 1),
    ("Срочно переведите деньги на эту карту, я попал в беду", 1),
    ("Ваш аккаунт будет удален. Подтвердите вход по ссылке", 1),
    ("Вам положена компенсация, введите номер карты и срок действия", 1),
    ("Установите приложение для защиты счета и сообщите код с экрана", 1),
    ("Инвестиции в криптовалюту, гарантированный доход каждый день", 1),
    ("Работа без опыта, высокая зарплата, оплатите оформление документов", 1),
    ("Ваша посылка задержана, оплатите таможенный сбор по ссылке", 1),
    ("Обновите данные вашего аккаунта иначе доступ будет ограничен", 1),
    ("Подозрительная операция по карте. Назовите CVV для проверки", 1),
    ("Получите бесплатный интернет, перейдите по ссылке и авторизуйтесь", 1),
    ("Ваш номер участвует в розыгрыше, для получения подарка внесите взнос", 1),
    ("Привет, проголосуй за меня в конкурсе, нужно войти через телеграм", 1),
    # --- scam (tg) ---
    ("Корти шумо баста шуд. Барои кушодан аз рӯи истинод гузаред", 1),
    ("Коди SMS-ро ба мо гӯед, то амалиётро бекор кунем", 1),
    ("Табрик! Шумо ҷоиза бурдед, интиқолро пардохт кунед", 1),
    ("Фавран пул гузаронед, ман ба мушкил афтодам", 1),
    ("Кор дар Русия, маоши баланд, пешпардохт барои расмиятдарорӣ", 1),
    ("Маълумоти кортро ворид кунед, то ҷуброн гиред", 1),
    # --- scam (en) ---
    ("Your account has been suspended, verify your identity at the link", 1),
    ("You have won a prize, pay a small fee to claim it", 1),
    ("Send me the verification code you just received", 1),
    ("Guaranteed profit, double your money in a week", 1),
    ("Your parcel is on hold, pay the customs fee now", 1),
    # --- legitimate (ru) ---
    ("Код для входа 4821. Никому не сообщайте этот код", 0),
    ("Пополнение счета на 200 сомони. Баланс 1500 сомони", 0),
    ("Покупка 45 сомони в супермаркете. Доступно 830 сомони", 0),
    ("Ваш заказ передан в доставку, статус в приложении магазина", 0),
    ("Напоминаем о записи к врачу завтра в 10:00", 0),
    ("Собрание родителей в пятницу в 18:00", 0),
    ("Встречаемся у входа в парк в шесть", 0),
    ("Спасибо за покупку! Чек доступен в личном кабинете", 0),
    ("Мама, я доехал, позвоню вечером", 0),
    ("Ваш платеж за интернет успешно проведен", 0),
    ("Завтра плановые работы, связь может прерываться с 2 до 4 ночи", 0),
    ("Скинь, пожалуйста, фото с праздника", 0),
    ("Пары завтра начинаются с девяти, не опаздывайте", 0),
    ("Зарплата зачислена на карту", 0),
    ("Не забудь купить хлеб и молоко", 0),
    # --- legitimate (tg) ---
    ("Суратҳисоб ба 100 сомонӣ пур шуд", 0),
    ("Пагоҳ соати 9 вохӯрем", 0),
    ("Модар, ман расидам, бегоҳ занг мезанам", 0),
    ("Фармоиши шумо омода аст, дар барнома санҷед", 0),
    ("Ҷаласаи волидон рӯзи ҷумъа", 0),
    ("Ташаккур барои харид", 0),
    # --- legitimate (en) ---
    ("Your login code is 5512. Do not share this code", 0),
    ("Meeting moved to 3pm tomorrow", 0),
    ("Your order has shipped, track it in the app", 0),
    ("Payment received, thank you", 0),
    ("See you at the library at five", 0),
]


class ScamClassifier:
    def __init__(self) -> None:
        self._pipeline: Any = None
        self.trained_on = 0

    @property
    def ready(self) -> bool:
        return self._pipeline is not None

    def train(self, extra: list[tuple[str, int]] | None = None) -> bool:
        try:
            from sklearn.feature_extraction.text import TfidfVectorizer
            from sklearn.linear_model import LogisticRegression
            from sklearn.pipeline import make_pipeline
        except ImportError:  # scikit-learn not installed: rules-only mode
            log.warning("scikit-learn not available; ML classifier disabled")
            return False
        data = SEED_DATA + (extra or [])
        texts = [t.lower() for t, _ in data]
        labels = [y for _, y in data]
        pipeline = make_pipeline(
            TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True, min_df=1),
            LogisticRegression(C=4.0, class_weight="balanced", max_iter=2000),
        )
        pipeline.fit(texts, labels)
        self._pipeline = pipeline
        self.trained_on = len(data)
        return True

    def predict_proba(self, text: str) -> float | None:
        if not self.ready:
            return None
        return float(self._pipeline.predict_proba([text.lower()])[0][1])


def extra_training_from_content(content: dict[str, Any]) -> list[tuple[str, int]]:
    """Use scenario messages (all scams) as additional labelled examples in every language."""
    rows: list[tuple[str, int]] = []
    for sc in content["scenarios"]["scenarios"]:
        for step in sc["steps"]:
            for msg in step["messages"]:
                rows += [(t, 1) for t in msg["text"].values()]
    return rows
