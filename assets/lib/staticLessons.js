// Curated static starter lessons for all 9 languages, used by Demo Edition
// (EXPO_PUBLIC_DEMO=true) so the public demo works completely offline with zero
// AI API calls or billing exposure. Futhark delegates to futharkStatic.js
// (which already covers both "greetings" and "numbers" and generates runes).

import { futharkStaticLesson } from "./futharkStatic";

const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const pick = (arr, n) => shuffle(arr).slice(0, n);

export function buildLesson(pool, phrases, { hasNative = false, hint = "Arrange the words to match the English phrase." } = {}) {
  const mcqWords = pick(pool, 11);
  let m = 0;
  const mcq = () => {
    const row = mcqWords[m];
    const [word, english, native] = hasNative ? [row[0], row[2], row[1]] : [row[0], row[1], null];
    const toEn = m % 3 !== 2;
    m++;
    const others = pick(pool.filter((p) => p[0] !== word), 3);
    const base = {
      type: "mcq",
      direction: toEn ? "target_to_en" : "en_to_target",
      word,
      ...(native ? { word_native: native } : {}),
      english,
    };
    return toEn
      ? { ...base, correct: english, options: shuffle([english, ...others.map((o) => (hasNative ? o[2] : o[1]))]) }
      : { ...base, correct: word, options: shuffle([word, ...others.map((o) => o[0])]) };
  };
  const match = () => ({
    type: "match",
    pairs: pick(pool, 4).map((row) => ({ target: row[0], english: hasNative ? row[2] : row[1] })),
  });
  const blankWords = pick(pool, 3);
  let b = 0;
  const fill = () => {
    const row = blankWords[b++];
    const [word, english] = hasNative ? [row[0], row[2]] : [row[0], row[1]];
    const others = pick(pool.filter((p) => p[0] !== word), 3).map((o) => o[0]);
    return { type: "fillblank", template: `"${english}" means ___`, correct_target: word, options: shuffle([word, ...others]) };
  };
  const phr = pick(phrases, 3);
  let p = 0;
  const arrange = () => {
    const [target, english] = phr[p++];
    const order = target.split(" ");
    return { type: "wordarrange", english, words: shuffle(order), correct_order: order, hint };
  };
  const order = [mcq, mcq, match, mcq, fill, mcq, arrange, mcq, mcq, match, mcq, fill, mcq, arrange, mcq, mcq, match, mcq, fill, arrange];
  return order.map((f) => f());
}

// Each native-script pool entry: [romanized, nativeScript, english]
// Each romanized-only pool entry: [romanized, english]
export const STARTER_LESSONS = {
  bukharian: {
    hasNative: true,
    hint: "Bukharian word order here follows the English phrase.",
    pool: [
      ["salom", "салом", "hello"],
      ["tashakur", "ташаккур", "thank you"],
      ["khub", "хуб", "good"],
      ["khayr", "хайр", "goodbye"],
      ["bale", "бале", "yes"],
      ["ne", "не", "no"],
      ["marhamat", "марҳамат", "please / welcome"],
      ["dust", "дӯст", "friend"],
      ["subh ba khayr", "субҳ ба хайр", "good morning"],
      ["shab ba khayr", "шаб ба хайр", "good night"],
      ["nomam", "номам", "my name is"],
      ["ahvolaton chi?", "аҳволатон чӣ?", "how are you?"],
    ],
    phrases: [
      ["salom dust", "hello friend"],
      ["tashakur dust", "thank you friend"],
      ["khub salom", "good hello"],
      ["khayr dust", "goodbye friend"],
      ["subh ba khayr", "good morning"],
      ["shab ba khayr", "good night"],
    ],
  },
  farsi: {
    hasNative: true,
    hint: "Build the Persian greeting word by word.",
    pool: [
      ["salam", "سلام", "hello"],
      ["mamnun", "ممنون", "thank you"],
      ["khub", "خوب", "good"],
      ["khodafez", "خداحافظ", "goodbye"],
      ["bale", "بله", "yes"],
      ["na", "نه", "no"],
      ["lotfan", "لطفاً", "please"],
      ["dust", "دوست", "friend"],
      ["sobh bekheir", "صبح بخیر", "good morning"],
      ["shab bekheir", "شب بخیر", "good night"],
      ["chetori?", "چطوری؟", "how are you?"],
      ["khosh amadid", "خوش آمدید", "welcome"],
    ],
    phrases: [
      ["salam dust", "hello friend"],
      ["mamnun dust", "thank you friend"],
      ["khodafez dust", "goodbye friend"],
      ["lotfan bale", "please yes"],
      ["sobh bekheir dust", "good morning friend"],
      ["shab bekheir dust", "good night friend"],
    ],
  },
  // Compact attested Sogdian starter vocabulary (romanized scholarly transliteration).
  sogdian: {
    hasNative: false,
    hint: "Sogdian uses scholarly transliteration; arrange the words in order.",
    pool: [
      ["ʾz", "I"],
      ["tʾw", "you"],
      ["šyr", "good"],
      ["nām", "name"],
      ["mrty", "man"],
      ["znʾkh", "woman"],
      ["βγ", "lord"],
      ["xwtʾw", "ruler / sir"],
      ["šwk", "happy"],
      ["nʾ", "no / not"],
      ["ʾyw", "one"],
      ["δyw", "two"],
      ["βrʾt", "brother"],
      ["mʾt", "mother"],
    ],
    phrases: [
      ["šyr mrty", "good man"],
      ["šyr znʾkh", "good woman"],
      ["šyr βrʾt", "good brother"],
      ["šyr mʾt", "good mother"],
      ["ʾyw mrty", "one man"],
      ["δyw βrʾt", "two brothers"],
    ],
  },
  arabic: {
    hasNative: true,
    hint: "Classical Arabic greeting words in transliteration.",
    pool: [
      ["salam", "سلام", "peace / hello"],
      ["shukran", "شكراً", "thank you"],
      ["jayyid", "جيد", "good"],
      ["ma'a as-salama", "مع السلامة", "goodbye"],
      ["na'am", "نعم", "yes"],
      ["la", "لا", "no"],
      ["min fadlak", "من فضلك", "please"],
      ["sadiq", "صديق", "friend"],
      ["sabah al-khayr", "صباح الخير", "good morning"],
      ["masa' al-khayr", "مساء الخير", "good evening"],
      ["ahlan", "أهلاً", "welcome"],
      ["kayfa haluk?", "كيف حالك؟", "how are you?"],
    ],
    phrases: [
      ["salam sadiq", "hello friend"],
      ["shukran sadiq", "thank you friend"],
      ["ahlan sadiq", "welcome friend"],
      ["sabah al-khayr sadiq", "good morning friend"],
      ["masa' al-khayr sadiq", "good evening friend"],
      ["min fadlak shukran", "please thank you"],
    ],
  },
  uzbek: {
    hasNative: false,
    hint: "Modern Latin-script Uzbek greeting phrases.",
    pool: [
      ["salom", "hello"],
      ["rahmat", "thank you"],
      ["yaxshi", "good"],
      ["xayr", "goodbye"],
      ["ha", "yes"],
      ["yo'q", "no"],
      ["iltimos", "please"],
      ["do'st", "friend"],
      ["xayrli tong", "good morning"],
      ["xayrli kech", "good evening"],
      ["xush kelibsiz", "welcome"],
      ["qandaysiz?", "how are you?"],
    ],
    phrases: [
      ["salom do'st", "hello friend"],
      ["rahmat do'st", "thank you friend"],
      ["xayr do'st", "goodbye friend"],
      ["xush kelibsiz do'st", "welcome friend"],
      ["xayrli tong do'st", "good morning friend"],
      ["xayrli kech do'st", "good evening friend"],
    ],
  },
  hebrew: {
    hasNative: true,
    hint: "Modern/classical Hebrew greeting words in transliteration.",
    pool: [
      ["shalom", "שלום", "hello / peace"],
      ["toda", "תודה", "thank you"],
      ["tov", "טוב", "good"],
      ["lehitra'ot", "להתראות", "goodbye"],
      ["ken", "כן", "yes"],
      ["lo", "לא", "no"],
      ["bevakasha", "בבקשה", "please"],
      ["chaver", "חבר", "friend"],
      ["boker tov", "בוקר טוב", "good morning"],
      ["erev tov", "ערב טוב", "good evening"],
      ["brukhim haba'im", "ברוכים הבאים", "welcome"],
      ["ma shlomkha?", "מה שלומך?", "how are you?"],
    ],
    phrases: [
      ["shalom chaver", "hello friend"],
      ["toda chaver", "thank you friend"],
      ["boker tov chaver", "good morning friend"],
      ["erev tov chaver", "good evening friend"],
      ["lehitra'ot chaver", "goodbye friend"],
      ["bevakasha toda", "please thank you"],
    ],
  },
  aramaic: {
    hasNative: false,
    hint: "Classical Syriac Aramaic in readable Latin transliteration.",
    pool: [
      ["shlama", "peace / hello"],
      ["tawdi", "thank you"],
      ["taba", "good"],
      ["push bshlama", "goodbye"],
      ["in", "yes"],
      ["la", "no"],
      ["khubba", "love"],
      ["rakhma", "friend"],
      ["sapra taba", "good morning"],
      ["ramsha taba", "good evening"],
      ["bshayn", "welcome"],
      ["malka", "king"],
    ],
    phrases: [
      ["shlama rakhma", "peace friend"],
      ["tawdi rakhma", "thank you friend"],
      ["sapra taba rakhma", "good morning friend"],
      ["ramsha taba rakhma", "good evening friend"],
      ["push bshlama rakhma", "goodbye friend"],
      ["shlama malka", "peace king"],
    ],
  },
  armenian: {
    hasNative: true,
    hint: "Eastern Armenian uses standard romanization; 'tstesutyun' has no extra 'e'.",
    pool: [
      ["barev", "բարև", "hello"],
      ["tstesutyun", "ցտեսություն", "goodbye"],
      ["shnorhakalutyun", "շնորհակալություն", "thank you"],
      ["lav", "լավ", "good"],
      ["ayo", "այո", "yes"],
      ["voch", "ոչ", "no"],
      ["khndrem", "խնդրեմ", "please / you're welcome"],
      ["ənker", "ընկեր", "friend"],
      ["bari luys", "բարի լույս", "good morning"],
      ["bari yereko", "բարի երեկո", "good evening"],
      ["bari galust", "բարի գալուստ", "welcome"],
      ["inchpes es?", "ինչպես ես?", "how are you?"],
    ],
    phrases: [
      ["barev ənker", "hello friend"],
      ["tstesutyun ənker", "goodbye friend"],
      ["shnorhakalutyun ənker", "thank you friend"],
      ["bari luys ənker", "good morning friend"],
      ["bari yereko ənker", "good evening friend"],
      ["bari galust ənker", "welcome friend"],
    ],
  },
};

export const STATIC_LANG_TOPICS = {
  bukharian: ["greetings"],
  farsi: ["greetings"],
  sogdian: ["greetings"],
  arabic: ["greetings"],
  uzbek: ["greetings"],
  hebrew: ["greetings"],
  aramaic: ["greetings"],
  futhark: ["greetings", "numbers"],
  armenian: ["greetings"],
};

export function hasStaticLesson(langId, topicId) {
  return !!STATIC_LANG_TOPICS[langId]?.includes(topicId);
}

export function staticLesson(langId, topicId) {
  if (langId === "futhark") return futharkStaticLesson(topicId);
  if (topicId !== "greetings") return null;
  const entry = STARTER_LESSONS[langId];
  if (!entry) return null;
  return buildLesson(entry.pool, entry.phrases, { hasNative: entry.hasNative, hint: entry.hint });
}
