#!/usr/bin/env node
// Builds lesson packs (assets/lib/lessonPacks.js): word and phrase lists the app turns into lessons.
// Real material first: Wiktionary translations (via kaikki.org, CC BY-SA 4.0), then the hand-written
// starter lists. AI fills only what is still missing, through the deployed Worker's /lesson route.
//   node scripts/generate-lessons.mjs            real sources only
//   node scripts/generate-lessons.mjs --ai       also fill gaps with AI (uses provider quota)
//   ... --lang farsi --topic food                limit what is (re)built
// Downloads and AI replies are cached in scripts/.lesson-cache, so reruns resume where they stopped.
import fs from "node:fs";
import { register } from "node:module";
import { fileURLToPath } from "node:url";

register("data:text/javascript," + encodeURIComponent(
  `export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith(".")&&!/\\.[a-z]+$/.test(s))return n(s+".js",c);throw e}}`));
const root = fileURLToPath(new URL("..", import.meta.url));
const { cleanExercises, parseLessonText } = await import(root + "assets/lib/lessonClean.js");
const { STARTER_LESSONS } = await import(root + "assets/lib/staticLessons.js");

// Per topic: words as "english|pos|sense hint" (pos and hint optional), then everyday phrases.
const TOPICS = {
  greetings: ["hello|intj", "goodbye|intj", "yes|particle", "no|particle", "please|adv", "friend|noun", "welcome|intj", "peace|noun", "name|noun", "good|adj", "teacher|noun", "guest|noun", "today|adv", "morning|noun", "evening|noun", "night|noun"],
  food: ["bread|noun", "water|noun", "milk|noun", "meat|noun", "rice|noun", "apple|noun", "salt|noun", "tea|noun", "fruit|noun", "egg|noun", "fish|noun", "cheese|noun", "honey|noun", "wine|noun", "grape|noun", "onion|noun", "pomegranate|noun", "market|noun"],
  numbers: ["one|num", "two|num", "three|num", "four|num", "five|num", "six|num", "seven|num", "eight|num", "nine|num", "ten|num", "eleven|num", "twelve|num", "twenty|num", "thirty|num", "forty|num", "fifty|num", "hundred|num", "thousand|num"],
  family: ["mother|noun", "father|noun", "brother|noun", "sister|noun", "son|noun", "daughter|noun", "child|noun", "grandmother|noun", "grandfather|noun", "uncle|noun", "aunt|noun", "husband|noun", "wife|noun", "family|noun", "baby|noun", "cousin|noun"],
  travel: ["road|noun", "city|noun", "house|noun", "village|noun", "bridge|noun", "river|noun", "ship|noun", "horse|noun", "camel|noun", "door|noun", "money|noun", "map|noun", "left|adj|direction", "right|adj|direction", "north|noun", "south|noun", "east|noun", "west|noun"],
  nature: ["sun|noun", "moon|noun", "star|noun", "sky|noun", "mountain|noun", "sea|noun", "tree|noun", "flower|noun", "rain|noun", "snow|noun", "wind|noun", "fire|noun", "stone|noun", "dog|noun", "cat|noun", "bird|noun", "wolf|noun", "earth|noun"],
  colors: ["red|adj", "blue|adj", "green|adj", "yellow|adj", "black|adj", "white|adj", "brown|adj", "gray|adj", "pink|adj", "purple|adj", "orange|adj", "gold|noun", "silver|noun", "color|noun", "dark|adj", "light|adj"],
  time: ["day|noun", "night|noun", "week|noun", "month|noun", "year|noun", "hour|noun", "today|adv", "tomorrow|adv", "yesterday|adv", "now|adv", "Monday|proper", "Friday|proper", "Saturday|proper", "Sunday|proper", "spring|noun|season", "summer|noun", "autumn|noun", "winter|noun"],
};
const PHRASES = {
  greetings: ["good morning", "good night", "good evening", "good day", "thank you", "how are you", "what is your name", "my name is", "nice to meet you", "see you later", "good luck", "excuse me"],
  food: ["bon appétit", "I'm hungry", "I'm thirsty", "how much is it", "cheers"],
  numbers: ["how much is it", "how old are you"],
  family: ["do you have children", "I love you", "are you married", "happy birthday"],
  travel: ["where is the toilet", "where are you from", "I'm lost", "I don't understand", "can you help me", "do you speak English", "bon voyage", "how much is it"],
  nature: [],
  colors: [],
  time: ["what time is it", "see you tomorrow", "happy new year"],
};

const LANGS = {
  bukharian: { codes: ["tg"], native: /^[\u0400-\u04FF ?!'-]+$/, hasNative: true },
  farsi: { codes: ["fa"], native: /^[\u0600-\u06FF\u200C ؟?!]+$/, hasNative: true },
  sogdian: { codes: ["sog"], hasNative: false },
  arabic: { codes: ["ar"], native: /^[\u0600-\u06FF ؟?!]+$/, hasNative: true },
  uzbek: { codes: ["uz"], native: /^[A-Za-zʻʼ‘’' ?!-]+$/, hasNative: false },
  hebrew: { codes: ["he"], native: /^[\u0590-\u05FF ?!'"-]+$/, hasNative: true },
  aramaic: { codes: ["syc", "arc"], hasNative: false },
  futhark: { codes: ["non"], native: /^[A-Za-zÀ-ÿǪǫœŒ ?!'-]+$/, hasNative: false },
  armenian: { codes: ["hy"], native: /^[\u0530-\u058F ՞՜?!-]+$/, hasNative: true },
};

const TAJIK = { а: "a", б: "b", в: "v", г: "g", ғ: "gh", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", ӣ: "i", й: "y", к: "k", қ: "q", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ӯ: "u", ф: "f", х: "kh", ҳ: "h", ч: "ch", ҷ: "j", ш: "sh", ъ: "'", э: "e", ю: "yu", я: "ya" };
// Scholarly romanization -> the plain spelling the app's lessons use.
const PLAIN = {
  arabic: [["ḵ", "kh"], ["ḡ", "gh"], ["š", "sh"], ["ṯ", "th"], ["ḏ", "dh"], ["ʕ", "'"], ["ʔ", "'"]],
  farsi: [["â", "a"], ["ā", "a"], ["š", "sh"], ["č", "ch"], ["ž", "zh"], ["x", "kh"], ["ǰ", "j"]],
  hebrew: [["ḥ", "ch"], ["š", "sh"], ["ʿ", "'"], ["ʾ", "'"]],
  armenian: [["cʻ", "ts"], ["čʻ", "ch"], ["tʻ", "t"], ["pʻ", "p"], ["kʻ", "k"], ["c", "ts"], ["č", "ch"], ["š", "sh"], ["ž", "zh"], ["x", "kh"], ["ġ", "gh"], ["ǰ", "j"]],
  aramaic: [["ḥ", "kh"], ["š", "sh"], ["ṭ", "t"], ["ṣ", "s"], ["ā", "a"], ["ē", "e"], ["ō", "o"], ["ū", "u"], ["ʿ", "'"], ["ʾ", "'"]],
};
const UNWANTED = /-Arabic|archaic|obsolete|rare|dated|colloquial|informal|regional|literary|poetic|slang|vulgar/i;

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const cacheDir = root + "scripts/.lesson-cache/";
fs.mkdirSync(cacheDir, { recursive: true });
const sleep = (ms) => new Promise((f) => setTimeout(f, ms));

async function wiktionary(word) {
  const file = cacheDir + "wikt-" + encodeURIComponent(word) + ".jsonl";
  if (!fs.existsSync(file)) {
    const path = [word[0], word.slice(0, 2), word].map(encodeURIComponent).join("/");
    const r = await fetch(`https://kaikki.org/dictionary/English/meaning/${path}.jsonl`, { headers: { "User-Agent": "lesson-generator" }, signal: AbortSignal.timeout(120000) });
    if (!r.ok && r.status !== 404) throw new Error(`HTTP ${r.status} for "${word}"`);
    fs.writeFileSync(file, r.ok ? await r.text() : "");
    await sleep(500);
  }
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

// The translations of the word's main meaning: the sense that most languages translate.
async function translations(spec) {
  const [word, pos, hint] = spec.split("|");
  const groups = new Map();
  for (const entry of await wiktionary(word)) {
    if (entry.word !== word) continue;
    const list = [...(entry.translations || []), ...(entry.senses || []).flatMap((s) => (s.translations || []).map((t) => ({ sense: s.glosses?.[0], ...t })))];
    for (const t of list) {
      const key = `${entry.pos}|${t.sense || ""}`;
      if (!groups.has(key)) groups.set(key, { pos: entry.pos, sense: (t.sense || "").toLowerCase(), list: [] });
      groups.get(key).list.push(t);
    }
  }
  let found = [...groups.values()];
  if (pos && found.some((g) => g.pos === pos)) found = found.filter((g) => g.pos === pos);
  if (hint) found = found.filter((g) => g.sense.includes(hint));
  return found.sort((a, b) => b.list.length - a.list.length)[0]?.list || [];
}

function romanize(langId, native, roman) {
  if (langId === "uzbek" || langId === "futhark") return native;
  if (langId === "bukharian") return [...native.toLowerCase()].map((c) => TAJIK[c] ?? c).join("");
  let out = (roman || "").split(/[,;/(]/)[0].trim().normalize("NFC");
  for (const [from, to] of PLAIN[langId] || []) out = out.replaceAll(from, to);
  return out;
}

// -> { word (romanized), native, english } or null
function entryFor(langId, list, english) {
  const cfg = LANGS[langId];
  for (const code of cfg.codes) {
    for (const t of list) {
      if ((t.code || t.lang_code) !== code || !t.word || (t.tags || []).some((tag) => UNWANTED.test(tag))) continue;
      const native = t.word.normalize("NFC").trim();
      if (cfg.native && !cfg.native.test(native)) continue;
      const word = romanize(langId, native, t.roman).replace(/[?!.؟՞՜]/g, "").trim();
      if (word && /^[\p{Script=Latin}\p{M}ʼʻʾʿ'’‘ -]+$/u.test(word)) return { word, native, english };
    }
  }
  return null;
}

let aiFailures = 0;
async function aiLesson(langId, topic, attempt) {
  const file = `${cacheDir}ai-${langId}-${topic}-${attempt}.txt`;
  if (!fs.existsSync(file)) {
    if (!args.includes("--ai") || aiFailures >= 6) return [];
    const proxy = process.env.LESSON_PROXY_URL || "https://silk-road-duo-battle.azaurov.workers.dev";
    await sleep(30000); // free provider tiers cap tokens per minute
    try {
      const r = await fetch(`${proxy}/lesson`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ langId, topicId: topic }), signal: AbortSignal.timeout(150000) });
      const d = await r.json();
      const text = d.choices?.[0]?.message?.content;
      if (!r.ok || !text) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(file, text);
      aiFailures = 0;
    } catch (e) { aiFailures++; console.log(`  AI ${langId}/${topic}: ${e.message.slice(0, 80)}`); return []; }
  }
  return cleanExercises(parseLessonText(fs.readFileSync(file, "utf8")), langId);
}

const MIN_WORDS = 12;
const MIN_PHRASES = 3;
const clean = (s) => String(s || "").replace(/[.?!]+$/g, "").trim();
const LATIN = /^[\p{Script=Latin}\p{M}ʼʻʾʿ'’‘ -]+$/u;

async function buildPack(langId, topic) {
  const cfg = LANGS[langId];
  const words = [], phrases = [], seenWord = new Set(), seenEnglish = new Set();
  const counts = { wiktionary: 0, starter: 0, ai: 0 };
  const addWord = (e, source) => {
    const w = e.word.toLowerCase(), en = e.english.toLowerCase();
    // AI sometimes hands back the English word as its own "translation", which gives the answer away.
    if (source === "ai" && (w === en || en.includes(";"))) return;
    if (seenWord.has(w) || seenEnglish.has(en) || (cfg.hasNative && !cfg.native.test(e.native || ""))) return;
    seenWord.add(w); seenEnglish.add(en); counts[source]++;
    words.push(cfg.hasNative ? [e.word, e.native, e.english] : [e.word, e.english]);
  };
  const addPhrase = (target, english, source) => {
    if (target.split(" ").length < 2 || !LATIN.test(target) || phrases.some((p) => p[0] === target || p[1] === english)) return;
    counts[source]++;
    phrases.push([target, english]);
  };

  for (const spec of TOPICS[topic]) {
    const english = spec.split("|")[0];
    const found = entryFor(langId, await translations(spec), english);
    if (found) addWord(found, "wiktionary");
  }
  for (const english of PHRASES[topic]) {
    const found = entryFor(langId, await translations(english), english);
    if (!found) continue;
    if (found.word.includes(" ")) addPhrase(found.word, english, "wiktionary");
    else addWord(found, "wiktionary");
  }
  const starter = topic === "greetings" && STARTER_LESSONS[langId];
  if (starter) {
    for (const row of starter.pool) addWord(starter.hasNative ? { word: row[0], native: row[1], english: row[2] } : { word: row[0], english: row[1] }, "starter");
    for (const [target, english] of starter.phrases) addPhrase(target, english, "starter");
  }
  for (let attempt = 1; attempt <= 2 && (words.length < MIN_WORDS || phrases.length < MIN_PHRASES); attempt++) {
    for (const ex of await aiLesson(langId, topic, attempt)) {
      if (ex.type === "wordarrange") addPhrase(ex.correct_order.map(clean).join(" "), clean(ex.english), "ai");
      else if (words.length >= MIN_WORDS) continue;
      else if (ex.type === "match") for (const p of ex.pairs) { if (!cfg.hasNative && LATIN.test(p.target)) addWord({ word: p.target, english: p.english }, "ai"); }
      else if (ex.type === "mcq" && ex.english && LATIN.test(ex.word || "")) addWord({ word: ex.word, native: ex.word_native, english: ex.english }, "ai");
    }
  }
  return { words, phrases, counts };
}

const file = root + "assets/lib/lessonPacks.js";
const packs = fs.existsSync(file) ? (await import(file)).LESSON_PACKS : {};
const rows = [];
for (const langId of option("--lang") ? [option("--lang")] : Object.keys(LANGS)) {
  for (const topic of option("--topic") ? [option("--topic")] : Object.keys(TOPICS)) {
    const { words, phrases, counts } = await buildPack(langId, topic);
    const complete = words.length >= MIN_WORDS && phrases.length >= MIN_PHRASES;
    packs[langId] ||= {};
    if (complete) packs[langId][topic] = { pool: words, phrases, sources: counts };
    else delete packs[langId][topic]; // the app keeps generating this one live
    rows.push(`${langId}/${topic}: ${words.length} words, ${phrases.length} phrases (wiktionary ${counts.wiktionary}, starter ${counts.starter}, ai ${counts.ai})${complete ? "" : "  INCOMPLETE"}`);
    console.log(rows.at(-1));
  }
}
const body = Object.entries(packs).map(([lang, topics]) => `  ${lang}: {\n${Object.entries(topics).map(([t, p]) => `    ${t}: ${JSON.stringify(p)},`).join("\n")}\n  },`).join("\n");
fs.writeFileSync(file, `// Generated by scripts/generate-lessons.mjs. Do not edit by hand.\n// Vocabulary marked "wiktionary" is from Wiktionary via kaikki.org, licensed CC BY-SA 4.0.\nexport const LESSON_PACKS = {\n${body}\n};\n`);
const done = Object.values(packs).reduce((n, t) => n + Object.keys(t).length, 0);
console.log(`\n${done} lesson packs written`);
