// МЕМДЕР мен ДЫБЫСТАР тізімі. Нақты файлдар келгенде тек осы файлды өзгертесің.
//
// Мем түрлері:
//   { emoji: "🤔", text: {kk, ru} }               — уақытша эмодзи-мем
//   { img: "memes/think1.webp", text: {kk, ru} }   — сурет (public/memes/ ішіне сал)
//   { video: "memes/x.mp4", text: {kk, ru} }       — қысқа видео (дыбыссыз)
//   ms: 3000                                        — қанша уақыт көрінеді (міндетті емес)
//
// Дыбыстар: "synth:chime" — кодпен жасалған дыбыс,
//           "sounds/wow.mp3" — нақты файл (public/sounds/ ішіне сал).

const m = (emoji, kk, ru) => ({ emoji, text: { kk, ru } });

export const MEMES = {
  // 5 секунд ойланып қалғанда (жоғарыдан кішкентай болып түседі)
  think: [
    m("🤔", "Ойланып қалдың ба?..", "Задумался?.."),
    m("🐢", "Тасбақа да тезірек жүреді 😅", "Даже черепаха быстрее 😅"),
    m("🧠💨", "Ми қызып кетті…", "Мозг перегрелся…"),
    m("👀", "Серігің сені күтіп отыр", "Партнёр тебя ждёт"),
    m("⏳", "Тік-так, тік-так…", "Тик-так, тик-так…"),
  ],
  match: [
    m("🥳", "Бір жүрек, бір ой!", "Одно сердце — одна мысль!"),
    m("💘", "Телепатия!", "Телепатия!"),
    m("🔥", "Міне, бұл — пара!", "Вот это пара!"),
  ],
  mismatch: [
    m("🙈", "Бұл туралы сөйлесу керек 😂", "Надо поговорить 😂"),
    m("🤨", "Сен шынымен солай ойлайсың ба?", "Ты серьёзно так думаешь?"),
    m("😅", "Ештеңе етпейді, келесіде!", "Ничего, в следующий раз!"),
  ],
  scene_market: [m("🎄🛍️", "Базарға келдік! Әмиянды ұста 😄", "На ярмарке! Держи кошелёк 😄")],
  scene_mountain: [m("🏔️❄️", "Тауға шықтық! Қолыңды жылыт", "В горах! Грей руки")],
  scene_city: [m("🌃✨", "Түнгі қала сендікі", "Ночной город ваш")],
  scene_home: [m("🏠🩴", "Үйге жеттік! Тапочкаңды ки", "Дома! Надевай тапочки")],
  scene_tree: [m("🎄⭐", "Шыршаның жанында…", "У ёлки…")],
  win: [
    m("🏆", "Жарайсыңдар!", "Вы молодцы!"),
    m("🎉💞", "Махаббат жеңді!", "Любовь победила!"),
  ],
};

// ---------- ВИДЕО-МЕМДЕР (дыбысымен) ----------
// Файлдар: public/memes/<атауы>.mp4. Жаңасын қосу: файлды сал да, осында тірке.
const v = (file, kk, ru) => ({ video: `memes/${file}.mp4`, text: { kk, ru } });
export const CLIPS = {
  yay: v("yay-babushka", "Ееее! 🥳", "Ееее! 🥳"),
  cryLaugh: v("cry-laugh", "Жыласам ба, күлсем бе 😂", "Плакать или смеяться 😂"),
  dance: v("dance-stage", "Бірге билейміз! 💃", "Танцуем! 💃"),
  poolLaugh: v("pool-laugh", "😂😂😂", "😂😂😂"),
  risitas: v("risitas", "Күлкіден жығылдым 🤣", "Упал со смеху 🤣"),
  make: v("make", "Мәке, қатты кетіп барасыз 🔥", "Мәке, вы слишком 🔥"),
  tired: v("tired", "Шаршап кеттім…", "Я устал…"),
  kaif: v("kaif", "Кайфавать етіп отырмыз 😌", "Кайфуем 😌"),
  quarrel: v("quarrel", "Ұрысқаннан кейін… 📱", "После ссоры… 📱"),
  passport: v("passport", "Төлқұжат дайын ✈️", "Загран готов ✈️"),
  aldar: v("aldar-think", "Алдар Көсе есептеп жатыр 🤔", "Алдар Косе считает 🤔"),
  kairosh: v("kairosh", "Қайрош билейді! 🕺", "Кайрош танцует! 🕺"),
  facepalm: v("facepalm", "🤦", "🤦"),
  clap: v("clap", "👏👏👏", "👏👏👏"),
  hasbulla: v("hasbulla", "Хасбулла риза 😂", "Хасбулла доволен 😂"),
  astagfir: v("astagfirullah", "Астағфируллаһ 😳", "Астагфируллах 😳"),
  later: v("later", "Үш сағаттан кейін… ⏳", "Три часа спустя… ⏳"),
  marmot: v("marmot", "АААА! 😱", "АААА! 😱"),
  homelander: v("homelander", "Жарайсыңдар 👏", "Браво 👏"),
  crying: v("crying", "Жүрегім ауырды 😭", "Сердце разбито 😭"),
  dada: v("dada", "Да, да, да! ✅", "Да, да, да! ✅"),
  net: v("net", "НЕТ ❌", "НЕТ ❌"),
  cheee: v("cheee", "Чёёё? 🤨", "Чёёё? 🤨"),
  sad: v("sad", "Это печально 😔", "Это печально 😔"),
  babka: v("babka-dance", "Әже де билеп кетті 💃", "Бабушка пустилась в пляс 💃"),
  goodnight: v("goodnight", "Тәтті түс 😴", "Спокойной ночи 😴"),
  bear: v("bear", "…үнсіздік 🐻", "…тишина 🐻"),
  derzost: v("derzost", "Міне, батылдық! 😎", "Вот это дерзость! 😎"),
  panda: v("panda", "Қалай екенін білмеймін 🐼", "Как — я не знаю 🐼"),
  dymzhok: v("dym-zhok", "Биыл дым жоқ 🤷", "В этом году — ничего 🤷"),
};

// Қай сұраққа қай видео (әр 2–3 сұрақ сайын). ok — сәйкес келсе, no — келмесе.
const C = CLIPS;
export const Q_MEMES = {
  // «Біздің тарих»
  "story:impr": { ok: C.dada, no: C.cheee },
  "story:vibe": { ok: C.hasbulla, no: C.bear },
  "story:funny": { ok: C.risitas, no: C.cryLaugh },
  "story:money": { ok: C.kaif, no: C.dymzhok },
  "story:sorry": { ok: C.quarrel, no: C.facepalm },
  "story:romance": { ok: C.make, no: C.astagfir },
  "story:trip": { ok: C.passport, no: C.net },
  "story:wish": { ok: C.homelander, no: C.sad },
  // «Мені қаншалықты білесің»
  "know:morning": { ok: C.yay, no: C.tired },
  "know:gift": { ok: C.babka, no: C.net },
  "know:spend": { ok: C.derzost, no: C.dymzhok },
  "know:annoy": { ok: C.homelander, no: C.facepalm },
  "know:fear": { ok: C.marmot, no: C.cheee },
  "know:power": { ok: C.dance, no: C.panda },
  "know:dish": { ok: C.kaif, no: C.cheee },
  "know:nye": { ok: C.kairosh, no: C.goodnight },
  // «Жаңа жыл квесті»
  "quest:m2": { ok: C.yay, no: C.bear },
  "quest:t2": { ok: C.dance, no: C.marmot },
  "quest:c2": { ok: C.kairosh, no: C.sad },
  "quest:h2": { ok: C.kaif, no: C.cheee },
  "quest:e2": { ok: C.make, no: C.crying },
};

// МӘТІН БОЙЫНША МЕМ: жауаптың ішінде осы сөздердің бірі болса — осы видео.
// Сөздің басын жазсаң жеткілікті ("ұйықта" → ұйықтадым, ұйықтаймын…).
// Жоғарыдағысы бірінші тексеріледі.
export const TEXT_MEMES = [
  { words: ["сүйіс", "сүйд", "поцел", "целов", "төсек", "постел", "секс", "кис", "обним", "құша"], clip: C.make },
  { words: ["ақша", "теңге", "тенге", "5к", "деньг", "бабк", "кредит", "қарыз", "долг"], clip: C.dymzhok },
  { words: ["ұрыс", "ссор", "руга", "ренж", "обид", "ашулан", "злюсь", "злил"], clip: C.quarrel },
  { words: ["жыла", "плак", "слез", "көз жас"], clip: C.crying },
  { words: ["қорық", "страш", "бою", "боял", "үрей"], clip: C.marmot },
  { words: ["ұйқы", "ұйықта", "спать", "сплю", "сон ", "дрем"], clip: C.goodnight },
  { words: ["кешік", "опозд", "күттір", "ждал", "күттім"], clip: C.later },
  { words: ["шетел", "ұшақ", "самол", "виза", "турци", "түркия", "египет", "корея", "жапон", "итали", "париж", "еуроп", "европ", "америк", "дубай", "грузи", "заграниц", "отпуск"], clip: C.passport },
  { words: ["би ", "биле", "танц", "клуб", "той"], clip: C.kairosh },
  { words: ["тамақ", "еда", "еды", "пицц", "бешбармақ", "палау", "плов", "шашлык", "кафе", "бургер"], clip: C.kaif },
  { words: ["күлді", "күлкі", "смея", "смех", "ржал", "хаха", "😂"], clip: C.risitas },
  { words: ["білмеймін", "не знаю", "есімде жоқ", "не помню", "ұмыт"], clip: C.panda },
  { words: ["жоқ", "нет", "ничего", "никогда", "ешқашан"], clip: C.net },
  { words: ["шаршад", "устал", "жұмыс", "работ"], clip: C.tired },
];

// «Өз ойының» және басқа сұрақтар үшін кездейсоқ видеолар
export const CLIP_POOLS = {
  ok: [C.dada, C.clap, C.hasbulla, C.kairosh, C.yay, C.homelander, C.poolLaugh],
  no: [C.net, C.facepalm, C.sad, C.cheee, C.crying, C.cryLaugh],
  think: [C.aldar, C.later, C.tired, C.panda, C.bear],
  win: [C.dance, C.babka],
};

export const SOUNDS = {
  scene: ["synth:chime"],
  match: ["synth:match"],
  mismatch: ["synth:fail"],
  think: ["synth:boop"],
  win: ["synth:fanfare"],
};
