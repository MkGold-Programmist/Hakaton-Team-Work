// «Лица обмана» — a gallery of scammer personas. Front: the mask they wear. Back: who is really there,
// what they say and how to recognise them, plus a link to the matching trainer.
import type { I18n } from "../types";

const t = (ru: string, tg: string, en: string): I18n => ({ ru, tg, en });

export interface Rogue {
  id: "bank" | "police" | "boss" | "buyer" | "relative" | "prize";
  mask: I18n;
  real: I18n;
  phrases: I18n[];
  signs: I18n[];
  page: "sim" | "call";
  item: string;
}

export const ROGUES: Rogue[] = [
  {
    id: "bank", page: "call", item: "bank_security",
    mask: t("«Сотрудник банка»", "«Корманди бонк»", "\"Bank employee\""),
    real: t("Колл-центр мошенников", "Колл-маркази фиребгарон", "A scam call centre"),
    phrases: [t("По вашей карте подозрительная операция", "Дар корти шумо амалиёти шубҳанок", "There's a suspicious transaction on your card"),
      t("Продиктуйте код из SMS для отмены", "Коди SMS-ро барои бекор кардан гӯед", "Read me the SMS code to cancel it")],
    signs: [t("Звонит сам и пугает списанием", "Худаш занг зада бо гирифтани пул метарсонад", "Calls you first and scares you"),
      t("Просит код, CVV или установить приложение", "Код, CVV ё насби барнома мепурсад", "Asks for a code, CVV or an app install"),
      t("Не даёт перезвонить: «оставайтесь на линии»", "Намемонад, ки боз занг занед", "Won't let you call back: \"stay on the line\"")],
  },
  {
    id: "police", page: "call", item: "relative_police",
    mask: t("«Следователь»", "«Муфаттиш»", "\"Investigator\""),
    real: t("Мошенник на страхе за близких", "Фиребгар бо тарси наздикон", "A scammer using fear for family"),
    phrases: [t("Ваш сын попал в аварию", "Писаратон ба садама дучор шуд", "Your son had an accident"),
      t("Можно решить без суда, если заплатить сегодня", "Бе суд ҳал кардан мумкин, агар имрӯз пул диҳед", "We can settle without court if you pay today")],
    signs: [t("Шокирующая новость и спешка", "Хабари даҳшатнок ва шитоб", "Shocking news and a rush"),
      t("Запрещает звонить родным", "Ба наздикон занг заданро манъ мекунад", "Forbids calling family"),
      t("Деньги курьеру или на карту", "Пул ба қосид ё ба корт", "Money via courier or card")],
  },
  {
    id: "boss", page: "sim", item: "migrant_job",
    mask: t("«Работодатель»", "«Корфармо»", "\"Employer\""),
    real: t("Продавец несуществующих вакансий", "Фурӯшандаи ҷойҳои кории вуҷуднадошта", "A seller of jobs that don't exist"),
    phrases: [t("Работа в Москве, без опыта, жильё бесплатно", "Кор дар Маскав, бе таҷриба, манзил ройгон", "Job in Moscow, no experience, free housing"),
      t("Оплатите оформление и билет — вернём с зарплаты", "Расмиятдарорӣ ва чиптаро пардохт кунед", "Pay for paperwork and a ticket, we'll refund it")],
    signs: [t("Деньги вперёд за «оформление»", "Пул пешакӣ барои «расмиятдарорӣ»", "Money upfront for \"paperwork\""),
      t("Нет договора и офиса, только Telegram", "Шартнома ва идора нест, танҳо Telegram", "No contract or office, only Telegram"),
      t("Зарплата намного выше обычной", "Маош аз оддӣ хеле баланд", "Pay far above normal")],
  },
  {
    id: "buyer", page: "sim", item: "marketplace",
    mask: t("«Покупатель»", "«Харидор»", "\"Buyer\""),
    real: t("Ловец данных карты", "Шикорчии маълумоти корт", "A card-data catcher"),
    phrases: [t("Беру без торга, оплачу через безопасную сделку", "Бе савдо мехарам, бо савдои бехатар пардохт мекунам", "I'll buy as is, via a safe deal"),
      t("Введите данные карты, чтобы получить деньги", "Барои гирифтани пул маълумоти кортро ворид кунед", "Enter your card details to receive the money")],
    signs: [t("Ссылка на «оплату» в чате", "Истиноди «пардохт» дар чат", "A \"payment\" link in the chat"),
      t("Чтобы получить деньги, просят данные карты", "Барои гирифтани пул маълумоти корт мепурсанд", "To receive money you must give card data"),
      t("Спешит и не торгуется", "Шитоб мекунад ва савдо намекунад", "In a hurry, no haggling")],
  },
  {
    id: "relative", page: "sim", item: "relative",
    mask: t("«Родственник с нового номера»", "«Хешованд аз рақами нав»", "\"Relative on a new number\""),
    real: t("Незнакомец, который знает ваши страхи", "Бегонае, ки тарсҳои шуморо медонад", "A stranger who knows your fears"),
    phrases: [t("Мама, это я, телефон сел", "Модар, ин манам, телефон хомӯш шуд", "Mum, it's me, my phone died"),
      t("Срочно переведи, потом объясню", "Фавран гузарон, баъд мефаҳмонам", "Send money now, I'll explain later")],
    signs: [t("Новый номер и просьба о деньгах", "Рақами нав ва хоҳиши пул", "A new number asking for money"),
      t("Нельзя позвонить голосом", "Бо овоз занг задан мумкин нест", "Can't talk by voice"),
      t("«Никому не говори»", "«Ба касе нагӯ»", "\"Don't tell anyone\"")],
  },
  {
    id: "prize", page: "sim", item: "prize",
    mask: t("«Ведущая розыгрыша»", "«Барандаи бозӣ»", "\"Prize-draw host\""),
    real: t("Продавец воздуха", "Фурӯшандаи ҳаво", "A seller of thin air"),
    phrases: [t("Поздравляем! Вы выиграли смартфон", "Табрик! Шумо смартфон бурдед", "Congratulations! You've won a phone"),
      t("Оплатите только доставку до конца дня", "Танҳо интиқолро то охири рӯз пардохт кунед", "Just pay delivery by the end of the day")],
    signs: [t("Вы ни в чём не участвовали", "Шумо дар ягон чиз иштирок накардед", "You never entered anything"),
      t("За приз нужно заплатить", "Барои ҷоиза пул додан лозим", "You must pay to get the prize"),
      t("Срок «только сегодня»", "Мӯҳлат «танҳо имрӯз»", "\"Today only\" deadline")],
  },
];
