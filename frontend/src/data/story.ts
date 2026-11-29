// «Семья Каримовых» — the story campaign. Each level is a family member's real-life scam;
// the player helps by passing an existing trainer. Levels open one after another.
import type { I18n, Module } from "../types";

export type StoryHero = "mohira" | "rustam" | "farrukh" | "dilnoza" | "zarina";

export interface Level {
  id: string;
  hero: StoryHero;
  title: I18n;
  story: I18n;
  /** Where the task opens and which result counts. "hunt" uses the local hunt record. */
  page: "sim" | "call" | "lab" | "hunt" | "challenge";
  item?: string;
  module: Module | "hunt";
}

const t = (ru: string, tg: string, en: string): I18n => ({ ru, tg, en });

export const HEROES: Record<StoryHero, I18n> = {
  mohira: t("Бабушка Мохира", "Бибӣ Моҳира", "Grandma Mohira"),
  rustam: t("Дедушка Рустам", "Бобо Рустам", "Grandpa Rustam"),
  farrukh: t("Фаррух, внук", "Фаррух, набера", "Farrukh, grandson"),
  dilnoza: t("Дилноза, внучка", "Дилноза, набера", "Dilnoza, granddaughter"),
  zarina: t("Тётя Зарина", "Хола Зарина", "Aunt Zarina"),
};

export const LEVELS: Level[] = [
  {
    id: "l1", hero: "mohira", page: "sim", item: "bank_sms", module: "simulation",
    title: t("SMS о блокировке", "SMS дар бораи бастан", "The «card blocked» SMS"),
    story: t(
      "Бабушке Мохире пришло SMS: «Ваша карта заблокирована, подтвердите данные по ссылке». Она уже ищет очки, чтобы ввести номер карты. Подскажите ей, что делать.",
      "Ба бибӣ Моҳира SMS омад: «Корти шумо баста шуд, маълумотро аз рӯи истинод тасдиқ кунед». Ӯ айнакашро меҷӯяд, то рақами кортро ворид кунад. Ба ӯ гӯед, чӣ бояд кард.",
      "Grandma Mohira got an SMS: \"Your card is blocked, confirm your details via the link\". She is already looking for her glasses to type in her card number. Tell her what to do.",
    ),
  },
  {
    id: "l2", hero: "farrukh", page: "hunt", module: "hunt",
    title: t("Глаз стража", "Чашми посбон", "The guardian's eye"),
    story: t(
      "Фаррух хочет научиться замечать обман сам, а не звонить вам каждый раз. Отметьте в сообщениях слова, которые выдают мошенника.",
      "Фаррух мехоҳад фиребро худаш пай барад. Дар паёмҳо калимаҳоеро қайд кунед, ки фиребгарро фош мекунанд.",
      "Farrukh wants to spot scams on his own instead of calling you every time. Mark the words that give a scammer away.",
    ),
  },
  {
    id: "l3", hero: "rustam", page: "call", item: "bank_security", module: "call",
    title: t("Звонок «из банка»", "Занг «аз бонк»", "A call «from the bank»"),
    story: t(
      "Дедушке Рустаму звонит «служба безопасности банка». Голос вежливый и уверенный, говорят, что с карты списывают деньги. Возьмите трубку вместо него.",
      "Ба бобо Рустам «хадамоти амнияти бонк» занг мезанад. Овоз боадабу боварибахш, мегӯянд, ки аз корт пул мегиранд. Ба ҷойи ӯ гӯширо гиред.",
      "Grandpa Rustam gets a call from the \"bank security service\". The voice is polite and sure: money is being taken from his card. Take the call for him.",
    ),
  },
  {
    id: "l4", hero: "farrukh", page: "sim", item: "migrant_job", module: "simulation",
    title: t("Работа мечты", "Кори орзу", "The dream job"),
    story: t(
      "Фаррух ищет работу в России. В Telegram пишут: зарплата высокая, жильё бесплатно, нужно лишь оплатить «оформление». Помогите ему не потерять деньги.",
      "Фаррух дар Русия кор меҷӯяд. Дар Telegram менависанд: маош баланд, манзил ройгон, танҳо «расмиятдарорӣ»-ро пардохт кунед. Кӯмак кунед, ки пулашро аз даст надиҳад.",
      "Farrukh is looking for work in Russia. A Telegram message promises a high salary and free housing, just pay for the \"paperwork\". Help him keep his money.",
    ),
  },
  {
    id: "l5", hero: "dilnoza", page: "sim", item: "marketplace", module: "simulation",
    title: t("«Безопасная сделка»", "«Савдои бехатар»", "The «safe deal»"),
    story: t(
      "Дилноза продаёт велосипед. Покупатель из другого города готов купить без торга и присылает ссылку на «безопасную сделку». Слишком хорошо, чтобы быть правдой?",
      "Дилноза велосипед мефурӯшад. Харидор аз шаҳри дигар бе савдо мехарад ва истинод ба «савдои бехатар» мефиристад. Аз ҳад зиёд хуб нест?",
      "Dilnoza is selling a bike. A buyer from another city agrees without haggling and sends a \"safe deal\" link. Too good to be true?",
    ),
  },
  {
    id: "l6", hero: "mohira", page: "sim", item: "relative", module: "simulation",
    title: t("«Мама, это я»", "«Модар, ин манам»", "«Mum, it's me»"),
    story: t(
      "С незнакомого номера бабушке пишет «внук»: телефон сел, срочно нужны деньги, потом всё объяснит. Сердце бабушки готово помочь. Помогите сначала проверить.",
      "Аз рақами ношинос ба бибӣ «набера» менависад: телефон хомӯш шуд, фавран пул лозим. Дили бибӣ ёрӣ доданӣ аст. Аввал санҷед.",
      "A \"grandson\" texts Grandma from an unknown number: his phone died and he needs money urgently. Her heart wants to help. Help her check first.",
    ),
  },
  {
    id: "l7", hero: "zarina", page: "call", item: "relative_police", module: "call",
    title: t("Ночной звонок", "Занги шабона", "The late-night call"),
    story: t(
      "Поздно вечером тёте Зарине звонит «следователь»: её сын попал в аварию, вопрос можно решить деньгами, но никому нельзя звонить. Ей страшно. Будьте рядом.",
      "Бегоҳии дер ба хола Зарина «муфаттиш» занг мезанад: писараш ба садама дучор шуд, масъаларо бо пул ҳал кардан мумкин, вале ба касе занг задан мумкин нест. Ӯ метарсад. Бо ӯ бошед.",
      "Late at night an \"investigator\" calls Aunt Zarina: her son had an accident, it can be settled with money, but she must not call anyone. She is scared. Stay with her.",
    ),
  },
  {
    id: "l8", hero: "dilnoza", page: "lab", item: "card_leak", module: "incident",
    title: t("Когда уже поздно", "Вақте ки дер шуд", "When it's too late"),
    story: t(
      "Дилноза всё-таки ввела данные карты на поддельном сайте и плачет. Не время ругать — время действовать. Остановите ущерб в правильном порядке.",
      "Дилноза ба ҳар ҳол маълумоти кортро дар сомонаи қалбакӣ ворид кард ва гиря мекунад. Вақти сарзаниш нест — вақти амал аст. Зарарро бо тартиби дуруст боздоред.",
      "Dilnoza did type her card details into a fake site and is crying. No time for blame, it's time to act. Stop the damage in the right order.",
    ),
  },
  {
    id: "l9", hero: "rustam", page: "challenge", module: "blitz",
    title: t("Экзамен стража", "Имтиҳони посбон", "The guardian's exam"),
    story: t(
      "Вся семья собралась за дастарханом. Дедушка Рустам улыбается: «Покажи, чему научился». Отличите обман от честных сообщений за секунды.",
      "Тамоми оила дар сари дастархон ҷамъ омад. Бобо Рустам табассум мекунад: «Нишон деҳ, чӣ омӯхтӣ». Фиребро аз паёмҳои ростқавл дар сонияҳо фарқ кунед.",
      "The whole family is gathered at the dastarkhan. Grandpa Rustam smiles: \"Show me what you've learned\". Tell scams from honest messages in seconds.",
    ),
  },
];

export const PASS = 60;

/** 0 = not passed, 1–3 stars. */
export function starsFor(score: number | undefined): number {
  if (score === undefined || score < PASS) return 0;
  return score >= 90 ? 3 : score >= 75 ? 2 : 1;
}
