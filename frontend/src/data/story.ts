// «История одной семьи» — the story campaign. Each level is a family member's real-life scam;
// the player helps by passing an existing trainer. Levels open one after another.
import type { I18n, Module } from "../types";

export type StoryHero = "anor" | "chinor" | "bodom" | "zardolu" | "sebak";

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
  anor: t("Бабушка Анор", "Бибӣ Анор", "Grandma Anor"),
  chinor: t("Дедушка Чинор", "Бобо Чинор", "Grandpa Chinor"),
  bodom: t("Бодом, внук", "Бодом, набера", "Bodom, grandson"),
  zardolu: t("Зардолу, внучка", "Зардолу, набера", "Zardolu, granddaughter"),
  sebak: t("Тётя Себак", "Хола Себак", "Aunt Sebak"),
};

export const LEVELS: Level[] = [
  {
    id: "l1", hero: "anor", page: "sim", item: "bank_sms", module: "simulation",
    title: t("SMS о блокировке", "SMS дар бораи бастан", "The «card blocked» SMS"),
    story: t(
      "Бабушке Анор пришло SMS: «Ваша карта заблокирована, подтвердите данные по ссылке». Она уже ищет очки, чтобы ввести номер карты. Подскажите ей, что делать.",
      "Ба бибӣ Анор SMS омад: «Корти шумо баста шуд, маълумотро аз рӯи истинод тасдиқ кунед». Ӯ айнакашро меҷӯяд, то рақами кортро ворид кунад. Ба ӯ гӯед, чӣ бояд кард.",
      "Grandma Anor got an SMS: \"Your card is blocked, confirm your details via the link\". She is already looking for her glasses to type in her card number. Tell her what to do.",
    ),
  },
  {
    id: "l2", hero: "bodom", page: "hunt", module: "hunt",
    title: t("Глаз стража", "Чашми посбон", "The guardian's eye"),
    story: t(
      "Бодом хочет научиться замечать обман сам, а не звонить вам каждый раз. Отметьте в сообщениях слова, которые выдают мошенника.",
      "Бодом мехоҳад фиребро худаш пай барад. Дар паёмҳо калимаҳоеро қайд кунед, ки фиребгарро фош мекунанд.",
      "Bodom wants to spot scams on his own instead of calling you every time. Mark the words that give a scammer away.",
    ),
  },
  {
    id: "l3", hero: "chinor", page: "call", item: "bank_security", module: "call",
    title: t("Звонок «из банка»", "Занг «аз бонк»", "A call «from the bank»"),
    story: t(
      "Дедушке Чинору звонит «служба безопасности банка». Голос вежливый и уверенный, говорят, что с карты списывают деньги. Возьмите трубку вместо него.",
      "Ба бобо Чинор «хадамоти амнияти бонк» занг мезанад. Овоз боадабу боварибахш, мегӯянд, ки аз корт пул мегиранд. Ба ҷойи ӯ гӯширо гиред.",
      "Grandpa Chinor gets a call from the \"bank security service\". The voice is polite and sure: money is being taken from his card. Take the call for him.",
    ),
  },
  {
    id: "l4", hero: "bodom", page: "sim", item: "migrant_job", module: "simulation",
    title: t("Работа мечты", "Кори орзу", "The dream job"),
    story: t(
      "Бодом ищет работу в России. В Telegram пишут: зарплата высокая, жильё бесплатно, нужно лишь оплатить «оформление». Помогите ему не потерять деньги.",
      "Бодом дар Русия кор меҷӯяд. Дар Telegram менависанд: маош баланд, манзил ройгон, танҳо «расмиятдарорӣ»-ро пардохт кунед. Кӯмак кунед, ки пулашро аз даст надиҳад.",
      "Bodom is looking for work in Russia. A Telegram message promises a high salary and free housing, just pay for the \"paperwork\". Help him keep his money.",
    ),
  },
  {
    id: "l5", hero: "zardolu", page: "sim", item: "marketplace", module: "simulation",
    title: t("«Безопасная сделка»", "«Савдои бехатар»", "The «safe deal»"),
    story: t(
      "Зардолу продаёт велосипед. Покупатель из другого города готов купить без торга и присылает ссылку на «безопасную сделку». Слишком хорошо, чтобы быть правдой?",
      "Зардолу велосипед мефурӯшад. Харидор аз шаҳри дигар бе савдо мехарад ва истинод ба «савдои бехатар» мефиристад. Аз ҳад зиёд хуб нест?",
      "Zardolu is selling a bike. A buyer from another city agrees without haggling and sends a \"safe deal\" link. Too good to be true?",
    ),
  },
  {
    id: "l6", hero: "anor", page: "sim", item: "relative", module: "simulation",
    title: t("«Мама, это я»", "«Модар, ин манам»", "«Mum, it's me»"),
    story: t(
      "С незнакомого номера бабушке пишет «внук»: телефон сел, срочно нужны деньги, потом всё объяснит. Сердце бабушки готово помочь. Помогите сначала проверить.",
      "Аз рақами ношинос ба бибӣ «набера» менависад: телефон хомӯш шуд, фавран пул лозим. Дили бибӣ ёрӣ доданӣ аст. Аввал санҷед.",
      "A \"grandson\" texts Grandma from an unknown number: his phone died and he needs money urgently. Her heart wants to help. Help her check first.",
    ),
  },
  {
    id: "l7", hero: "sebak", page: "call", item: "relative_police", module: "call",
    title: t("Ночной звонок", "Занги шабона", "The late-night call"),
    story: t(
      "Поздно вечером тёте Себак звонит «следователь»: её сын попал в аварию, вопрос можно решить деньгами, но никому нельзя звонить. Ей страшно. Будьте рядом.",
      "Бегоҳии дер ба хола Себак «муфаттиш» занг мезанад: писараш ба садама дучор шуд, масъаларо бо пул ҳал кардан мумкин, вале ба касе занг задан мумкин нест. Ӯ метарсад. Бо ӯ бошед.",
      "Late at night an \"investigator\" calls Aunt Sebak: her son had an accident, it can be settled with money, but she must not call anyone. She is scared. Stay with her.",
    ),
  },
  {
    id: "l8", hero: "zardolu", page: "lab", item: "card_leak", module: "incident",
    title: t("Когда уже поздно", "Вақте ки дер шуд", "When it's too late"),
    story: t(
      "Зардолу всё-таки ввела данные карты на поддельном сайте и плачет. Не время ругать — время действовать. Остановите ущерб в правильном порядке.",
      "Зардолу ба ҳар ҳол маълумоти кортро дар сомонаи қалбакӣ ворид кард ва гиря мекунад. Вақти сарзаниш нест — вақти амал аст. Зарарро бо тартиби дуруст боздоред.",
      "Zardolu did type her card details into a fake site and is crying. No time for blame, it's time to act. Stop the damage in the right order.",
    ),
  },
  {
    id: "l9", hero: "chinor", page: "challenge", module: "blitz",
    title: t("Экзамен стража", "Имтиҳони посбон", "The guardian's exam"),
    story: t(
      "Вся семья собралась за дастарханом. Дедушка Чинор улыбается: «Покажи, чему научился». Отличите обман от честных сообщений за секунды.",
      "Тамоми оила дар сари дастархон ҷамъ омад. Бобо Чинор табассум мекунад: «Нишон деҳ, чӣ омӯхтӣ». Фиребро аз паёмҳои ростқавл дар сонияҳо фарқ кунед.",
      "The whole family is gathered at the dastarkhan. Grandpa Chinor smiles: \"Show me what you've learned\". Tell scams from honest messages in seconds.",
    ),
  },
];

export const PASS = 60;

/** 0 = not passed, 1–3 stars. */
export function starsFor(score: number | undefined): number {
  if (score === undefined || score < PASS) return 0;
  return score >= 90 ? 3 : score >= 75 ? 2 : 1;
}
