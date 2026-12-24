import { useState, useEffect, useCallback, useRef, Fragment } from "react";
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, Animated, ActivityIndicator, StatusBar,
  Platform, Dimensions, Pressable, TextInput, Share, PanResponder,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import * as Speech from "expo-speech";
import * as Updates from "expo-updates";
import { useAudioPlayer, createAudioPlayer } from "expo-audio";
import { SafeAreaView, SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import {
  loadProfiles, loadActiveId, saveActiveId,
  deleteProfile as deleteProfileStore,
  updateProfileAtomic, bumpStreak, upsertProfileFromBackup,
} from "./assets/lib/profiles";
import { ProfileSelectScreen, ProfileCreateScreen, ProfileSwitcherModal } from "./assets/lib/profiles_ui";
import { recordAnswers, getPersonalization, itemKeyFor } from "./assets/lib/learning";
import { pushProfile, pullProfile } from "./assets/lib/cloudSync";
import { buildPrompt } from "./assets/lib/lessonPrompt";
import { ALPHABETS } from "./assets/lib/alphabets";
import { STROKE_PATHS } from "./assets/lib/strokePaths";
import { cleanExercises } from "./assets/lib/lessonClean";
import { futharkStaticLesson } from "./assets/lib/futharkStatic";
import { staticLesson, hasStaticLesson } from "./assets/lib/staticLessons";
import { toRunes } from "./assets/lib/runes";

const { width: SCREEN_W } = Dimensions.get("window");

// EXPO_PUBLIC_LLM_BACKEND: "groq" (default) | "openrouter" | "gemini" | "local"
const BACKEND = process.env.EXPO_PUBLIC_LLM_BACKEND || "groq";

// Demo edition (EXPO_PUBLIC_DEMO=true): serves only bundled static starter lessons
// and disables all network calls (AI lessons, cloud TTS, cloud sync, live battle).
const IS_DEMO = process.env.EXPO_PUBLIC_DEMO === "true";

// Lesson proxy (the Cloudflare Worker's /lesson route, see worker/src/lesson.js). When set, the
// provider API keys live only on the server and the app sends {langId, topicId, personalization}.
// When empty (local dev) the app calls the providers directly with EXPO_PUBLIC_*_API_KEY, which
// MUST NOT be set for a build that is published: those values are baked into the bundle.
const LESSON_PROXY_URL = process.env.EXPO_PUBLIC_LESSON_PROXY_URL || "";

// Battle server (Cloudflare Worker + Durable Object, see worker/) — http(s) base URL,
// converted to ws(s) for the live connection.
const BATTLE_SERVER_URL = process.env.EXPO_PUBLIC_BATTLE_SERVER_URL || "";
function battleHttpUrl(path) {
  return `${BATTLE_SERVER_URL.replace(/\/$/, "")}${path}`;
}
function battleWsUrl(code) {
  return `${BATTLE_SERVER_URL.replace(/\/$/, "").replace(/^http/, "ws")}/room/${code}`;
}

const HEARTS_MAX = 3;
const XP_PER_CORRECT = 10;
const POINTS_TARGETS = [50, 100, 150, 200];
const TIME_OPTIONS = [
  { label: "1 min", sec: 60 },
  { label: "2 min", sec: 120 },
  { label: "3 min", sec: 180 },
  { label: "5 min", sec: 300 },
];

/* ─── Language Config ───────────────────────────────────────────────────── */
const LANGS = [
  {
    id: "bukharian", name: "Bukharian", native: "Бухорӣ", emoji: "🕌",
    color: "#1CB0F6", shadow: "#1899D6", pale: "#EBF8FF",
    desc: "Judeo-Tajik · Silk Road Jews of Central Asia",
  },
  {
    id: "farsi", name: "Farsi", native: "فارسی", emoji: "🦁",
    color: "#58CC02", shadow: "#46A302", pale: "#F0FDE8",
    desc: "Persian · Language of Hafez & Rumi",
  },
  {
    id: "sogdian", name: "Sogdian", native: "Sogdī", emoji: "🐪",
    color: "#CE82FF", shadow: "#9C4FD1", pale: "#F7EEFF",
    desc: "Ancient · Voice of the Silk Road",
  },
  {
    id: "arabic", name: "Arabic", native: "العربية", emoji: "🌙",
    color: "#FF9600", shadow: "#E08500", pale: "#FFF8ED",
    desc: "Classical · Language of trade & scholarship",
  },
  {
    id: "uzbek", name: "Uzbek", native: "O'zbek", emoji: "🌟",
    color: "#FF4B4B", shadow: "#CC1111", pale: "#FFF0F0",
    desc: "Turkic · Heart of the ancient Silk Road",
  },
  {
    id: "hebrew", name: "Hebrew", native: "עברית", emoji: "✡️",
    color: "#4C97FF", shadow: "#3C7FCC", pale: "#EFF5FF",
    desc: "Semitic · Sacred language of Torah & Jewish tradition",
  },
  {
    id: "aramaic", name: "Aramaic", native: "ܐܪܡܝܐ", emoji: "🏺",
    color: "#26C6DA", shadow: "#00ACC1", pale: "#E0F7FA",
    desc: "Ancient · Lingua franca of the Near East",
  },
  {
    id: "futhark", name: "Futhark", native: "Fuþark", emoji: "⚔️",
    color: "#8D6E63", shadow: "#6D4C41", pale: "#EFEBE9",
    desc: "Elder Futhark runes · Old Norse of the Varangian route",
  },
  {
    id: "armenian", name: "Armenian", native: "Հայերեն", emoji: "⛰️",
    color: "#D81B60", shadow: "#AD1457", pale: "#FCE4EC",
    desc: "Eastern Armenian · Language of Ararat & ancient manuscripts",
  },
];

// Languages with a native-script TTS locale; others use device default (romanized word)
const SPEECH_LOCALE = {
  farsi:     "fa-IR",
  arabic:    "ar-SA",
  uzbek:     "uz-UZ",
  hebrew:    "he-IL",
  armenian:  "hy-AM",
};

/* ─── Lesson Topics ─────────────────────────────────────────────────────── */
const TOPICS = [
  { id: "greetings", name: "Greetings", emoji: "👋", desc: "Hello, goodbye & pleasantries" },
  { id: "food", name: "Food & Market", emoji: "🍎", desc: "Fruits, spices & market talk" },
  { id: "numbers", name: "Numbers", emoji: "🔢", desc: "Count from 1 to 100" },
  { id: "family", name: "Family", emoji: "👨‍👩‍👧", desc: "Parents, siblings & relatives" },
  { id: "travel", name: "Travel", emoji: "🗺️", desc: "Roads, cities & directions" },
  { id: "nature", name: "Nature", emoji: "🌿", desc: "Animals, plants & landscape" },
  { id: "colors", name: "Colors", emoji: "🎨", desc: "The full color spectrum" },
  { id: "time", name: "Time & Days", emoji: "📅", desc: "Days, months & telling time" },
];

/* ─── Achievements ──────────────────────────────────────────────────────── */
const ACHIEVEMENTS = [
  { id: "first_lesson", name: "First Steps", emoji: "👣", desc: "Complete your first lesson", check: (s) => s.lessons >= 1 },
  { id: "streak_3", name: "On Fire", emoji: "🔥", desc: "Reach a 3-day streak", check: (s) => s.streak >= 3 },
  { id: "streak_7", name: "Week Warrior", emoji: "⚔️", desc: "Reach a 7-day streak", check: (s) => s.streak >= 7 },
  { id: "xp_100", name: "XP Collector", emoji: "⚡", desc: "Earn 100 total XP", check: (s) => s.totalXP >= 100 },
  { id: "xp_500", name: "XP Master", emoji: "💎", desc: "Earn 500 total XP", check: (s) => s.totalXP >= 500 },
  { id: "trilingual", name: "Trilingual", emoji: "🗣️", desc: "Try all 3 core languages", check: (s) => s.bukharian_xp > 0 && s.farsi_xp > 0 && s.sogdian_xp > 0 },
  { id: "polyglot", name: "Polyglot", emoji: "🌐", desc: "Try all 9 languages", check: (s) => s.bukharian_xp > 0 && s.farsi_xp > 0 && s.sogdian_xp > 0 && s.arabic_xp > 0 && s.uzbek_xp > 0 && s.hebrew_xp > 0 && s.aramaic_xp > 0 && s.futhark_xp > 0 && s.armenian_xp > 0 },
  { id: "perfect_10", name: "Perfectionist", emoji: "🏅", desc: "Complete 10 perfect lessons", check: (s) => s.perfectLessons >= 10 },
  { id: "lessons_5", name: "Dedicated", emoji: "📚", desc: "Complete 5 lessons", check: (s) => s.lessons >= 5 },
  { id: "lessons_25", name: "Scholar", emoji: "🎓", desc: "Complete 25 lessons", check: (s) => s.lessons >= 25 },
];

/* ─── Cultural Tips ─────────────────────────────────────────────────────── */
const CULTURAL_TIPS = [
  { emoji: "✡️", text: "Bukharian Jews trace their community to the ancient Persian diaspora — their dialect preserves medieval Tajik vocabulary lost elsewhere." },
  { emoji: "📖", text: "The Radhanites were Jewish merchants of the 8th–10th centuries who monopolized long-distance trade between Christian Europe and the Islamic world, speaking Arabic, Persian, Greek, and Frankish." },
  { emoji: "🏛️", text: "In the Islamic Golden Age (8th–13th c.), Jewish scholars in Baghdad translated Greek philosophy into Arabic, preserving Aristotle and Plato for both the Islamic and later European worlds." },
  { emoji: "✡️", text: "Maimonides (1138–1204), a Jewish physician and philosopher from Córdoba, wrote medical treatises in Arabic that remained standard references in European universities for centuries." },
  { emoji: "📜", text: "The Cairo Geniza — a synagogue storeroom discovered in 1896 — held 300,000 Jewish merchant letters spanning 1,000 years, revealing a sophisticated medieval trade network across the Silk Road world." },
  { emoji: "🔬", text: "Jewish physicians dominated medieval medicine along Silk Road trade cities; in 10th-century Baghdad, most court doctors were Jewish scholars trained in Greek and Arabic medical texts." },
  { emoji: "💎", text: "Bukharian Jewish merchants controlled much of Central Asia's gem and silk trade for centuries, with family trading networks stretching from Samarkand to Constantinople and Amsterdam." },
  { emoji: "🎵", text: "Bukharian Jews developed a distinct musical tradition — Shash maqam — classical Tajik-Uzbek court music they preserved and performed as professional musicians for Silk Road rulers." },
  { emoji: "🌍", text: "Benjamin of Tudela (1130–1173) was a Jewish traveler whose 12th-century account of Jewish communities from Spain to China is one of the most detailed medieval geographic records ever written." },
  { emoji: "🐪", text: "Sogdian merchants dominated Silk Road trade from the 4th–8th centuries, leaving inscriptions from China to Constantinople." },
  { emoji: "🌹", text: "Persian poetry gave the world over 70,000 verses from Hafez alone. 'Ghazal' — a love poem form — spread from Farsi to Urdu and Turkish." },
  { emoji: "🌙", text: "Arabic became a lingua franca of science, medicine and philosophy in the medieval world — 'algebra', 'algorithm' and 'alcohol' are all Arabic loanwords." },
  { emoji: "🌟", text: "The Uzbek city of Samarkand was a key Silk Road hub where Chinese, Indian, Persian and Turkic cultures intermingled for centuries." },
  { emoji: "🧭", text: "The Silk Road was not a single road but a network of routes spanning 4,000 miles from China to the Mediterranean." },
  { emoji: "💰", text: "Sogdian merchants used sophisticated letters of credit — effectively early banking — to transfer wealth across thousands of miles without carrying gold." },
  { emoji: "⛰️", text: "Armenian merchants of New Julfa built a trade network stretching from Venice and Amsterdam to India and Manila, moving Persian silk across the Silk Road." },
];

/* ─── AI Helpers ────────────────────────────────────────────────────────── */
// buildPrompt lives in assets/lib/lessonPrompt.js (shared with the worker).

// LLM output is sometimes almost-JSON rather than JSON: raw control
// characters left unescaped inside string values ("U+0000 thru U+001F is
// not allowed in string"), a dangling trailing comma before a closing
// bracket, or the response getting cut off mid-element on hitting the
// token limit. The previous version's truncation-recovery re-parse wasn't
// itself wrapped in a try/catch, so when *that* also failed, the raw
// JSON.parse error message (e.g. "Unexpected character: ]") propagated
// uncaught all the way into the UI instead of being handled.
function parseExercisesJson(raw) {
  const cleaned = raw
    .replace(/[\u0000-\u001F]/g, " ")   // unescaped control chars inside strings
    .replace(/,\s*([\]}])/g, "$1");     // dangling trailing comma
  try {
    return JSON.parse(cleaned);
  } catch {
    // Still broken — likely truncated mid-element (hit the token limit
    // while writing an exercise). Cut back to the last complete "}," —
    // the end of a fully-closed element — rather than the last comma
    // anywhere, since exercises can contain nested arrays/objects (e.g.
    // match's "pairs") whose internal commas aren't top-level boundaries.
    const lastObjEnd = cleaned.lastIndexOf("},");
    if (lastObjEnd > 0) {
      try {
        return JSON.parse(cleaned.slice(0, lastObjEnd + 1) + "]");
      } catch {}
    }
    return [];
  }
}

function backendRequest(backend, prompt) {
  // Model IDs verified live against each provider — all three of the previous
  // ones (llama-3.3-70b-versatile, openai/gpt-oss-120b:free, gemini-2.0-flash)
  // had been retired and returned 404s.
  const configs = {
    // Smaller model on Groq: this account's on_demand tier caps at 8000 tokens
    // per minute total (prompt + completion), which openai/gpt-oss-120b at
    // max_tokens 8000 exceeds outright — 20b leaves enough headroom to fit.
    groq:        { url: "https://api.groq.com/openai/v1/chat/completions",        key: process.env.EXPO_PUBLIC_GROQ_API_KEY,        model: "openai/gpt-oss-20b", maxTokens: 6500 },
    openrouter:  { url: "https://openrouter.ai/api/v1/chat/completions",          key: process.env.EXPO_PUBLIC_OPENROUTER_API_KEY, model: "google/gemma-4-31b-it:free" },
    gemini:      { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: process.env.EXPO_PUBLIC_GEMINI_API_KEY, model: "gemini-3.6-flash" },
    local:       { url: "http://10.0.2.2:11434/v1/chat/completions",              key: "ollama",                                   model: "gemma4" },
  };
  const { url, key, model, maxTokens } = configs[backend] || configs.openrouter;
  return fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
      ...(backend === "openrouter" && { "HTTP-Referer": "https://silkroadduo.app", "X-Title": "SilkRoadDuo" }),
    },
    body: JSON.stringify({
      model, max_tokens: maxTokens || 8000, messages: [{ role: "user", content: prompt }],
      // groq's gpt-oss models spend part of max_tokens on hidden reasoning by
      // default, which can eat into the budget for a long 20-exercise JSON
      // array — keep that light so the actual output isn't truncated.
      ...(backend === "groq" && { reasoning_effort: "low" }),
    }),
  });
}

async function lessonViaProxy(langId, topicId, personalization) {
  const r = await fetch(`${LESSON_PROXY_URL.replace(/\/$/, "")}/lesson`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Only the three inputs: the server builds the prompt and picks the provider and model.
    body: JSON.stringify({
      langId, topicId: topicId || undefined,
      personalization: { difficulty: personalization?.difficulty, weakWords: personalization?.weakWords },
    }),
  });
  let d;
  try { d = await r.json(); } catch { d = { error: { message: `HTTP ${r.status}` } }; }
  return { r, d };
}

async function fetchLesson(langId, topicId, personalization) {
  if (IS_DEMO) {
    const fixed = staticLesson(langId, topicId);
    if (!fixed) throw new Error("This topic is available in the full version.");
    return fixed;
  }
  // Futhark numbers/greetings use a hand-checked curriculum (the AI gets Old Norse wrong there).
  if (langId === "futhark") {
    const fixed = futharkStaticLesson(topicId);
    if (fixed) return fixed;
  }
  const prompt = LESSON_PROXY_URL ? null : buildPrompt(langId, topicId, personalization);
  // Fallback chain: try all backends in order, starting with the configured
  // one, and fall through to the next on ANY failure (rate/size limits, a
  // retired or misnamed model returning 404, a transient 5xx, ...) — one
  // backend erroring must never surface as fatal while the others are fine.
  const ALL_BACKENDS = ["groq", "openrouter", "gemini"];
  const chain = [BACKEND, ...ALL_BACKENDS.filter(b => b !== BACKEND)];
  let r, d;
  if (LESSON_PROXY_URL) {
    ({ r, d } = await lessonViaProxy(langId, topicId, personalization));
  } else {
    for (const backend of chain) {
      r = await backendRequest(backend, prompt);
      d = await r.json();
      if (r.ok && !d.error) break;
    }
  }
  if (!r.ok || d.error) {
    if (r.status === 429 || r.status === 413) {
      throw new Error("All AI backends are rate-limited. Please wait a moment and try again.");
    }
    throw new Error(`${r.status}: ${d.error?.message || JSON.stringify(d)}`);
  }
  const raw = d.choices?.[0]?.message?.content || "[]";
  let jsonStr = raw.replace(/```json|```/g, "").trim();
  const start = jsonStr.indexOf("[");
  const end = jsonStr.lastIndexOf("]");
  if (start !== -1 && end > start) jsonStr = jsonStr.slice(start, end + 1);
  const exercises = parseExercisesJson(jsonStr);
  return cleanExercises(exercises, langId);
}

/* ─── Animated Heart ────────────────────────────────────────────────────── */
function Heart({ filled }) {
  return <Text style={{ fontSize: 22, opacity: filled ? 1 : 0.25 }}>❤️</Text>;
}

/* ─── Progress Bar ──────────────────────────────────────────────────────── */
function ProgressBar({ current, total, color }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0.04, current / total), duration: 400, useNativeDriver: false }).start();
  }, [current]);
  const width = anim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <View style={{ flex: 1, height: 14, backgroundColor: "#E5E5E5", borderRadius: 7, overflow: "hidden" }}>
      <Animated.View style={{ height: "100%", width, backgroundColor: color, borderRadius: 7 }} />
    </View>
  );
}

// Detect which bundled font covers the script characters (Sogdian U+10F30-U+10F6F vs Old Uyghur U+10F70-U+10FAF)
function sogdianFont(text = "") {
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x10F70 && cp <= 0x10FAF) return "NotoSansOldUyghur";
    if (cp >= 0x10F00 && cp <= 0x10F6F) return "NotoSansSogdian";
  }
  return "NotoSansSogdian";
}

// Futhark: target-language answers are shown as runes only (comparison logic still uses the
// romanized strings). English is shown only where the answer itself is a translation.
const showTarget = (lang, s) => (lang?.id === "futhark" ? toRunes(s) : s);
const runeFont = (lang) => (lang?.id === "futhark" ? { fontFamily: "NotoSansRunic", fontWeight: "400" } : null);
function feedbackAnswerText(langId, ex) {
  const isTarget = !(ex.type === "mcq" && ex.direction === "target_to_en");
  const raw = ex.correct || ex.correct_target || (ex.correct_order && ex.correct_order.join(" "));
  return langId === "futhark" && isTarget && raw ? toRunes(raw) : raw;
}

/* ─── MCQ Exercise ──────────────────────────────────────────────────────── */
function ExerciseMCQ({ ex, lang, onAnswer, disabled, availableTtsLocales }) {
  const [selected, setSelected] = useState(null);
  const isNative = ex.direction === "target_to_en";
  const ttsLocale = SPEECH_LOCALE[lang.id];
  const localePrefix = ttsLocale?.split("-")[0].toLowerCase();
  // Only use native-script TTS if the device actually has that voice installed
  const nativeVoiceAvailable = !!(ttsLocale && availableTtsLocales?.has(localePrefix));

  const handle = (opt) => {
    if (disabled || selected) return;
    setSelected(opt);
    setTimeout(() => onAnswer(opt === ex.correct, opt), 350);
  };

  const speak = () => {
    stopCloudTts();
    Speech.stop();
    const fallback = () => {
      if (lang.id === "bukharian") {
        speakBukharianWord(ex.word_native || ex.word, ex.word);
      } else if (nativeVoiceAvailable) {
        Speech.speak(lang.id === "futhark" ? ex.word : (ex.word_native || ex.word), { language: ttsLocale });
      } else {
        Speech.speak(ex.word, {});
      }
    };
    const isLatinCloud = LATIN_CLOUD_TTS_LANGS.has(lang.id);
    const cloudTtsText = isLatinCloud ? ex.word : ex.word_native;
    const cloudTtsValid = (CLOUD_TTS_SCRIPT_RE[lang.id] || /[\u0530-\u058F]/).test(cloudTtsText || "");
    if (CLOUD_TTS_LANGS.has(lang.id) && cloudTtsValid) {
      playCloudTts(lang.id, cloudTtsText, fallback);
      return;
    }
    fallback();
  };

  const optStyle = (opt) => {
    if (!selected) return [styles.optionBtn, { borderColor: "#E5E5E5" }];
    if (opt === ex.correct) return [styles.optionBtn, styles.optionCorrect];
    if (opt === selected) return [styles.optionBtn, styles.optionWrong];
    return [styles.optionBtn, { borderColor: "#E5E5E5", opacity: 0.4 }];
  };
  const optTextStyle = (opt) => {
    if (!selected) return styles.optionText;
    if (opt === ex.correct) return [styles.optionText, { color: "#2A7C00" }];
    if (opt === selected) return [styles.optionText, { color: "#8B0000" }];
    return [styles.optionText, { color: "#AFAFAF" }];
  };

  return (
    <View style={styles.exerciseContainer}>
      <View style={[styles.promptCard, { backgroundColor: lang.pale, borderColor: lang.color + "44" }]}>
        <Text style={[styles.promptWord, { fontSize: isNative ? 38 : 26 }, lang.id === "sogdian" && { fontFamily: sogdianFont(ex.word_native || ex.word) }, lang.id === "futhark" && isNative && ex.word_native && { fontFamily: "NotoSansRunic" }]}>
          {isNative ? (ex.word_native || ex.word) : ex.english}
        </Text>
        {isNative && lang.id !== "futhark" && ex.word_native && ex.word !== ex.word_native && (
          <Text style={styles.promptRomanized}>{ex.word}</Text>
        )}
        <TouchableOpacity onPress={speak} style={styles.speakBtn} activeOpacity={0.7}>
          <Text style={[styles.speakBtnText, { color: lang.color }]}>🔊</Text>
        </TouchableOpacity>
      </View>
      <View style={{ gap: 10 }}>
        {ex.options.map((opt, i) => (
          <TouchableOpacity key={i} style={optStyle(opt)} onPress={() => handle(opt)} activeOpacity={0.7}>
            <Text style={[optTextStyle(opt), !isNative && runeFont(lang)]}>{isNative ? opt : showTarget(lang, opt)}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/* ─── Fill in the Blank ─────────────────────────────────────────────────── */
function ExerciseFillBlank({ ex, lang, onAnswer, disabled }) {
  const [selected, setSelected] = useState(null);
  const rawParts = ex.template.split("___");
  const parts = rawParts.length >= 2 ? rawParts : [ex.template, ""];

  const handle = (opt) => {
    if (disabled || selected) return;
    setSelected(opt);
    setTimeout(() => onAnswer(opt === ex.correct_target, opt), 350);
  };

  const optStyle = (opt) => {
    if (!selected) return [styles.optionBtn, { borderColor: "#E5E5E5" }];
    if (opt === ex.correct_target) return [styles.optionBtn, styles.optionCorrect];
    if (opt === selected) return [styles.optionBtn, styles.optionWrong];
    return [styles.optionBtn, { borderColor: "#E5E5E5", opacity: 0.4 }];
  };
  const optTextStyle = (opt) => {
    if (!selected) return styles.optionText;
    if (opt === ex.correct_target) return [styles.optionText, { color: "#2A7C00" }];
    if (opt === selected) return [styles.optionText, { color: "#8B0000" }];
    return [styles.optionText, { color: "#AFAFAF" }];
  };

  return (
    <View style={styles.exerciseContainer}>
      <View style={[styles.promptCard, { backgroundColor: lang.pale, borderColor: lang.color + "44" }]}>
        <Text style={styles.fillText}>
          {parts[0]}
          <Text style={[styles.fillBlank, runeFont(lang), { color: selected ? lang.color : "#AFAFAF", borderBottomColor: selected ? lang.color : "#AFAFAF" }]}>
            {selected ? ` ${showTarget(lang, selected)} ` : "  ___  "}
          </Text>
          {parts[1]}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {ex.options.map((opt, i) => (
          <TouchableOpacity key={i} style={[optStyle(opt), { flex: 1, minWidth: "45%" }]} onPress={() => handle(opt)} activeOpacity={0.7}>
            <Text style={[optTextStyle(opt), runeFont(lang)]}>{showTarget(lang, opt)}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/* ─── Match Exercise ────────────────────────────────────────────────────── */
function ExerciseMatch({ ex, lang, onComplete }) {
  const [selLeft, setSelLeft] = useState(null);
  const [selRight, setSelRight] = useState(null);
  const [matched, setMatched] = useState([]);
  const [wrong, setWrong] = useState(null);
  const [shuffled] = useState(() => ({
    left: [...ex.pairs].sort(() => Math.random() - 0.5),
    right: [...ex.pairs].sort(() => Math.random() - 0.5),
  }));

  useEffect(() => {
    if (!selLeft || !selRight) return;
    if (selLeft.english === selRight.english) {
      const next = [...matched, selLeft.target];
      setMatched(next);
      setSelLeft(null); setSelRight(null);
      if (next.length === ex.pairs.length) setTimeout(() => onComplete(), 500);
    } else {
      setWrong(`${selLeft.target}|${selRight.english}`);
      setTimeout(() => { setSelLeft(null); setSelRight(null); setWrong(null); }, 600);
    }
  }, [selLeft, selRight]);

  const tileStyle = (active, isMatched, isWrong) => [
    styles.matchTile,
    active && { borderColor: lang.color, backgroundColor: lang.pale },
    isMatched && styles.matchMatched,
    isWrong && styles.matchWrong,
  ];

  return (
    <View style={styles.exerciseContainer}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, gap: 10 }}>
          {shuffled.left.map((p, i) => {
            const isMatched = matched.includes(p.target);
            const active = selLeft?.target === p.target;
            const isWrong = wrong?.startsWith(p.target);
            return (
              <TouchableOpacity key={i} style={tileStyle(active, isMatched, isWrong)}
                onPress={() => !isMatched && setSelLeft(p)} activeOpacity={0.7}>
                <Text style={[styles.matchText, isMatched && { color: "#AFAFAF", textDecorationLine: "line-through" }, active && { color: lang.color }, runeFont(lang)]}>
                  {showTarget(lang, p.target)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          {shuffled.right.map((p, i) => {
            const isMatched = matched.includes(p.target);
            const active = selRight?.english === p.english;
            const isWrong = wrong?.endsWith(p.english);
            return (
              <TouchableOpacity key={i} style={tileStyle(active, isMatched, isWrong)}
                onPress={() => !isMatched && setSelRight(p)} activeOpacity={0.7}>
                <Text style={[styles.matchText, isMatched && { color: "#AFAFAF", textDecorationLine: "line-through" }, active && { color: lang.color }]}>
                  {p.english}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginTop: 16 }}>
        {ex.pairs.map((_, i) => (
          <View key={i} style={{
            width: 10, height: 10, borderRadius: 5,
            backgroundColor: i < matched.length ? lang.color : "#E5E5E5",
          }} />
        ))}
      </View>
    </View>
  );
}

/* ─── Word Arrange Exercise ─────────────────────────────────────────────── */
function ExerciseWordArrange({ ex, lang, onAnswer, disabled }) {
  const [placed, setPlaced] = useState([]);
  const [bank, setBank] = useState(() => [...ex.words].sort(() => Math.random() - 0.5));
  const [submitted, setSubmitted] = useState(false);
  const [correct, setCorrect] = useState(null);

  const addWord = (word, idx) => {
    if (submitted) return;
    setPlaced(p => [...p, word]);
    setBank(b => b.filter((_, i) => i !== idx));
  };

  const removeWord = (word, idx) => {
    if (submitted) return;
    setBank(b => [...b, word]);
    setPlaced(p => p.filter((_, i) => i !== idx));
  };

  const submit = () => {
    if (placed.length < ex.correct_order.length) return;
    const isCorrect = placed.join("|") === ex.correct_order.join("|");
    setCorrect(isCorrect);
    setSubmitted(true);
    setTimeout(() => onAnswer(isCorrect, placed.join(" ")), 500);
  };

  return (
    <View style={styles.exerciseContainer}>
      <View style={[styles.promptCard, { backgroundColor: lang.pale, borderColor: lang.color + "44" }]}>
        <Text style={styles.arrangeEnglish}>{ex.english}</Text>
        {ex.hint && <Text style={styles.arrangeHint}>💡 {ex.hint}</Text>}
      </View>

      {/* Answer zone */}
      <View style={[styles.arrangeZone, submitted && (correct ? styles.arrangeCorrect : styles.arrangeWrong)]}>
        {placed.length === 0 ? (
          <Text style={styles.arrangePlaceholder}>Tap words to build the sentence</Text>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {placed.map((w, i) => (
              <TouchableOpacity key={i} onPress={() => removeWord(w, i)}
                style={[styles.wordChip, { backgroundColor: lang.color }]} activeOpacity={0.7}>
                <Text style={[styles.wordChipText, runeFont(lang)]}>{showTarget(lang, w)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Word bank */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {bank.map((w, i) => (
          <TouchableOpacity key={i} onPress={() => addWord(w, i)}
            style={styles.wordBankChip} activeOpacity={0.7}>
            <Text style={[styles.wordBankChipText, runeFont(lang)]}>{showTarget(lang, w)}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Submit button */}
      {!submitted && placed.length >= ex.correct_order.length && (
        <TouchableOpacity style={[styles.submitBtn, { backgroundColor: lang.color, borderBottomColor: lang.shadow }]}
          onPress={submit} activeOpacity={0.85}>
          <Text style={styles.submitBtnText}>CHECK</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/* ─── Feedback Bar ──────────────────────────────────────────────────────── */
function FeedbackBar({ correct, funFact, onContinue, lang, correctAnswer }) {
  const slideAnim = useRef(new Animated.Value(200)).current;
  const insets = useSafeAreaInsets();
  useEffect(() => {
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 10 }).start();
  }, []);

  return (
    <Animated.View style={[styles.feedbackBar, { backgroundColor: correct ? "#D7FFB8" : "#FFD0D0", borderTopColor: correct ? "#58CC02" : "#FF4B4B", paddingBottom: Math.max(insets.bottom + 12, 24), transform: [{ translateY: slideAnim }] }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
        <Text style={{ fontSize: 28 }}>{correct ? "🎉" : "💡"}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.feedbackTitle, { color: correct ? "#2A7C00" : "#8B0000" }]}>
            {correct ? "Excellent!" : "Correct answer:"}
          </Text>
          {!correct && correctAnswer && (
            <Text style={[styles.feedbackAnswer, lang.id === "futhark" && correctAnswer && /[\u16A0-\u16FF]/.test(correctAnswer) && { fontFamily: "NotoSansRunic", fontWeight: "400" }]}>{correctAnswer}</Text>
          )}
        </View>
      </View>
      {correct && funFact && (
        <Text style={styles.funFact}>✦ {funFact}</Text>
      )}
      <TouchableOpacity
        style={[styles.continueBtn, { backgroundColor: correct ? "#58CC02" : "#FF4B4B", borderBottomColor: correct ? "#46A302" : "#CC1111" }]}
        onPress={onContinue} activeOpacity={0.85}>
        <Text style={styles.continueBtnText}>CONTINUE</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

/* ─── Result Screen ─────────────────────────────────────────────────────── */
function ResultScreen({ lang, correct, total, xpEarned, onHome, onRetry, newAchievements }) {
  const pct = Math.round((correct / total) * 100);
  const perfect = correct === total;
  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 60, friction: 8 }).start();
  }, []);

  return (
    <SafeAreaView style={styles.resultScreen}>
      <StatusBar barStyle="dark-content" />
      <Animated.View style={[{ alignItems: "center" }, { transform: [{ scale: scaleAnim }] }]}>
        <Text style={{ fontSize: 80 }}>{perfect ? "🏆" : pct >= 60 ? "⭐" : lang.emoji}</Text>
        <Text style={styles.resultTitle}>{perfect ? "Perfect!" : pct >= 60 ? "Well done!" : "Keep going!"}</Text>
        <Text style={styles.resultSubtitle}>Lesson Complete</Text>
      </Animated.View>

      <View style={styles.statsRow}>
        {[
          { icon: "⚡", label: "Total XP", value: `+${xpEarned}`, color: "#FFD700" },
          { icon: "🎯", label: "Accuracy", value: `${pct}%`, color: lang.color },
          { icon: "✅", label: "Correct", value: `${correct}/${total}`, color: "#58CC02" },
        ].map((s, i) => (
          <View key={i} style={styles.statCard}>
            <Text style={{ fontSize: 22 }}>{s.icon}</Text>
            <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      {newAchievements && newAchievements.length > 0 && (
        <View style={styles.achievementUnlock}>
          <Text style={styles.achievementUnlockTitle}>🏅 Achievement Unlocked!</Text>
          {newAchievements.map((a) => (
            <View key={a.id} style={styles.achievementRow}>
              <Text style={{ fontSize: 22 }}>{a.emoji}</Text>
              <View>
                <Text style={styles.achievementName}>{a.name}</Text>
                <Text style={styles.achievementDesc}>{a.desc}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ gap: 12, width: "100%" }}>
        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: lang.color, borderBottomColor: lang.shadow }]} onPress={onRetry} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Practice Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={onHome} activeOpacity={0.85}>
          <Text style={styles.secondaryBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/* ─── Loading Screen ────────────────────────────────────────────────────── */
function LoadingScreen({ lang, topic }) {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 600, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    ).start();
  }, []);
  const topicObj = TOPICS.find(t => t.id === topic);

  return (
    <SafeAreaView style={[styles.loadingScreen, { backgroundColor: lang.pale }]}>
      <StatusBar barStyle="dark-content" />
      <Animated.Text style={[{ fontSize: 72 }, { transform: [{ scale: pulseAnim }] }]}>{lang.emoji}</Animated.Text>
      <Text style={styles.loadingTitle}>Building your lesson</Text>
      <Text style={[styles.loadingSubtitle, { color: lang.color }]}>{lang.name}</Text>
      {topicObj && <Text style={styles.loadingTopic}>{topicObj.emoji} {topicObj.name}</Text>}
      <ActivityIndicator size="large" color={lang.color} style={{ marginTop: 16 }} />
    </SafeAreaView>
  );
}

/* ─── Topic Picker Screen ───────────────────────────────────────────────── */
function TopicScreen({ lang, onSelect, onBack }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.topicHeader, { backgroundColor: lang.color }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.topicHeaderTitle}>{lang.emoji} {lang.name}</Text>
          <Text style={styles.topicHeaderSub}>{IS_DEMO ? "Demo starter topic" : "Choose a topic"}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        {!IS_DEMO && (
          <TouchableOpacity style={styles.topicCardRandom} onPress={() => onSelect(null)} activeOpacity={0.8}>
            <Text style={{ fontSize: 28 }}>🎲</Text>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.topicCardName}>Random Lesson</Text>
              <Text style={styles.topicCardDesc}>Surprise me with mixed vocabulary</Text>
            </View>
            <Text style={[styles.langArrowText, { color: lang.color }]}>→</Text>
          </TouchableOpacity>
        )}
        {TOPICS.map((topic) => {
          const locked = IS_DEMO && !hasStaticLesson(lang.id, topic.id);
          return (
            <TouchableOpacity
              key={topic.id}
              style={[styles.topicCard, locked && { opacity: 0.5 }]}
              onPress={() => !locked && onSelect(topic.id)}
              disabled={locked}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 26 }}>{locked ? "🔒" : topic.emoji}</Text>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.topicCardName}>{topic.name}</Text>
                <Text style={styles.topicCardDesc}>{locked ? "Full version" : topic.desc}</Text>
              </View>
              {IS_DEMO && !locked ? (
                <Text style={{ fontSize: 11, fontWeight: "800", color: "#46A302", backgroundColor: "#E8F9D8", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>FREE</Text>
              ) : (
                <Text style={[styles.langArrowText, { color: locked ? "#AFAFAF" : lang.color }]}>{locked ? "🔒" : "→"}</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── Alphabet: letter sounds ───────────────────────────────────────────── */
// Every letter in every language is playable. Where the device has a voice for the script
// (Farsi/Arabic/Hebrew/Uzbek natively, Bukharian via a Russian voice for its Cyrillic), the
// letter itself is spoken; otherwise the letter's romanized name is spoken instead, so the
// button never goes silent or reads a glyph the voice can't handle.
const LETTER_VOICE = { farsi: "fa-IR", arabic: "ar-SA", uzbek: "uz-UZ", hebrew: "he-IL", armenian: "hy-AM" };
// Bukharian: Russian voice first (speaks the Russian-style letter name in `spoken`), else a Tajik
// voice (reads the actual Cyrillic letter, incl. Ғ Қ Ӣ Ӯ Ҳ Ҷ natively), else the romanized name.
const LETTER_VOICE_FALLBACKS = { bukharian: [{ loc: "ru-RU", useSpoken: true }, { loc: "tg-TJ", useSpoken: false }] };
let deviceVoiceLangs = null;
async function deviceHasVoice(prefix) {
  if (!deviceVoiceLangs) {
    try {
      const v = await Speech.getAvailableVoicesAsync();
      deviceVoiceLangs = new Set(v.map(x => String(x.language || "").split(/[-_]/)[0].toLowerCase()));
    } catch { return false; }
  }
  return deviceVoiceLangs.has(prefix);
}
// Tajik-only Cyrillic letters -> nearest Russian letters, so a Russian voice can read Bukharian words.
const TAJIK_TO_RUSSIAN = { "ғ": "г", "Ғ": "Г", "қ": "к", "Қ": "К", "ҳ": "х", "Ҳ": "Х", "ҷ": "дж", "Ҷ": "Дж", "ӣ": "и", "Ӣ": "И", "ӯ": "у", "Ӯ": "У" };
// Bukharian words/phrases: Russian voice first (Tajik-only letters mapped as above), else a Tajik
// voice reading the original Cyrillic, else the romanized word in the default voice.
async function speakBukharianWord(cyrillic, romanized) {
  if (!/[\u0400-\u04FF]/.test(cyrillic || "")) {
    Speech.speak(romanized || cyrillic || "", {}); // no Cyrillic to hand a Russian/Tajik voice
  } else if (await deviceHasVoice("ru")) {
    Speech.speak(cyrillic.replace(/[ҒғҚқҲҳҶҷӢӣӮӯ]/g, c => TAJIK_TO_RUSSIAN[c]), { language: "ru-RU" });
  } else if (await deviceHasVoice("tg")) {
    Speech.speak(cyrillic, { language: "tg-TJ" });
  } else {
    Speech.speak(romanized || cyrillic, {});
  }
}
// Cloud TTS (Gemini TTS via Worker GET /tts) for high-quality native speech (Armenian, Arabic, Farsi, Hebrew, Futhark, Aramaic, Uzbek, Bukharian, Sogdian).
const TTS_BASE_URL = (LESSON_PROXY_URL || BATTLE_SERVER_URL).replace(/\/$/, "");
const CLOUD_TTS_LANGS = new Set(["armenian", "arabic", "farsi", "hebrew", "futhark", "aramaic", "uzbek", "bukharian", "sogdian"]);
const LATIN_CLOUD_TTS_LANGS = new Set(["futhark", "aramaic", "uzbek", "sogdian"]);
const CLOUD_TTS_SCRIPT_RE = {
  armenian: /[\u0530-\u058F]/,
  arabic: /[\u0600-\u06FF]/,
  farsi: /[\u0600-\u06FF]/,
  hebrew: /[\u0590-\u05FF]/,
  uzbek: /[A-Za-z]/,
  bukharian: /[\u0400-\u04FF]/,
  futhark: /[A-Za-zÀ-ÿĀ-žþÞðÐ]/,
  aramaic: /[A-Za-zÀ-ÿĀ-žʾʿ]/,
  sogdian: /[A-Za-zÀ-ÿĀ-žʾʿβγδθ]/,
};
let activeWebTtsAudio = null;
let activeNativeTtsPlayer = null;
// Longer than the Worker's Azure timeout plus a Gemini retry.
const NATIVE_TTS_TIMEOUT_MS = 12000;
function stopCloudTts() {
  if (activeWebTtsAudio) {
    try { activeWebTtsAudio.pause(); activeWebTtsAudio.currentTime = 0; } catch {}
    activeWebTtsAudio = null;
  }
  if (activeNativeTtsPlayer) {
    try { activeNativeTtsPlayer.pause(); activeNativeTtsPlayer.remove(); } catch {}
    activeNativeTtsPlayer = null;
  }
}
function playCloudTts(langId, text, onFallback) {
  if (IS_DEMO || !TTS_BASE_URL || !CLOUD_TTS_LANGS.has(langId) || !text) { onFallback(); return; }
  stopCloudTts();
  Speech.stop();
  // `v` makes browsers drop clips they cached (up to 7 days) before a voice changed; bump it when one does.
  const url = `${TTS_BASE_URL}/tts?lang=${encodeURIComponent(langId)}&text=${encodeURIComponent(text)}&v=2`;
  if (Platform.OS === "web" && typeof Audio !== "undefined") {
    const audio = new Audio(url);
    activeWebTtsAudio = audio;
    audio.onerror = () => { if (activeWebTtsAudio === audio) { activeWebTtsAudio = null; onFallback(); } };
    audio.onended = () => { if (activeWebTtsAudio === audio) activeWebTtsAudio = null; };
    audio.play().catch(() => { if (activeWebTtsAudio === audio) { activeWebTtsAudio = null; onFallback(); } });
    return;
  }
  try {
    const player = createAudioPlayer({ uri: url });
    activeNativeTtsPlayer = player;
    // A failed download doesn't throw: watch for the player's error event, or never loading.
    let timer = null;
    const fail = () => {
      clearTimeout(timer);
      if (activeNativeTtsPlayer !== player) return; // superseded or already handled
      stopCloudTts();
      onFallback();
    };
    timer = setTimeout(fail, NATIVE_TTS_TIMEOUT_MS);
    player.addListener("playbackStatusUpdate", (status) => {
      if (status.error) fail();
      else if (status.isLoaded) clearTimeout(timer);
    });
    player.play();
  } catch {
    onFallback();
  }
}

async function speakLetter(lang, entry) {
  stopCloudTts();
  Speech.stop();
  const fallback = async () => {
    const candidates = LETTER_VOICE_FALLBACKS[lang.id]
      || (LETTER_VOICE[lang.id] ? [{ loc: LETTER_VOICE[lang.id], useSpoken: true }] : []);
    for (const { loc, useSpoken } of candidates) {
      if (await deviceHasVoice(loc.split("-")[0])) {
        const text = useSpoken ? (entry.spoken || entry.letter) : entry.letter.split(" ").pop();
        Speech.speak(text, { language: loc });
        return;
      }
    }
    Speech.speak(entry.name, { language: "en-US" });
  };
  const isLatinCloud = LATIN_CLOUD_TTS_LANGS.has(lang.id);
  const letterTtsText = isLatinCloud ? (entry.spoken || entry.name) : entry.spoken;
  const letterTtsValid = (CLOUD_TTS_SCRIPT_RE[lang.id] || /[\u0530-\u058F]/).test(letterTtsText || "");
  if (CLOUD_TTS_LANGS.has(lang.id) && letterTtsValid) {
    playCloudTts(lang.id, letterTtsText, fallback);
    return;
  }
  await fallback();
}

// Bundled Regular Noto fonts ensure identical glyph metrics and pixel-exact
// tracing-guide alignment across web, Android, and iOS.
const ALPHABET_FONT = {
  futhark: "NotoSansRunic",
  aramaic: "NotoSansSyriac",
  hebrew: "NotoSansHebrew",
  armenian: "NotoSansArmenian",
  arabic: "NotoSansArabic",
  farsi: "NotoSansArabic",
  bukharian: "NotoSans",
  uzbek: "NotoSans",
  sogdian: "NotoSans",
};
const alphabetFontStyle = (langId) => ALPHABET_FONT[langId] ? { fontFamily: ALPHABET_FONT[langId], fontWeight: "400" } : null;

/* ─── Alphabet: letter grid ─────────────────────────────────────────────── */
function AlphabetListScreen({ lang, onBack, onSelectLetter }) {
  const letters = ALPHABETS[lang.id] || [];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.topicHeader, { backgroundColor: lang.color }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.topicHeaderTitle}>{lang.emoji} {lang.name}</Text>
          <Text style={styles.topicHeaderSub}>The alphabet</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {letters.map((entry, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.letterTile, { borderColor: lang.color + "55", backgroundColor: lang.pale }]}
              onPress={() => onSelectLetter(i)}
              activeOpacity={0.8}
            >
              <Text style={[styles.letterTileGlyph, { color: lang.color }, alphabetFontStyle(lang.id)]}>
                {entry.letter}
              </Text>
              <Text style={styles.letterTileName}>{entry.name}</Text>
              <Pressable onPress={() => speakLetter(lang, entry)} style={{ position: "absolute", top: 0, right: 0, padding: 5 }} hitSlop={6} accessibilityLabel={`Play sound of ${entry.name}`}>
                <Text style={{ fontSize: 13 }}>🔊</Text>
              </Pressable>
            </TouchableOpacity>
          ))}
        </View>
        {letters.length === 0 && (
          <Text style={{ textAlign: "center", color: "#AFAFAF", marginTop: 40 }}>
            No alphabet data yet for {lang.name}.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── Alphabet: guided tracing geometry ─────────────────────────────────── */
// 1cm in React Native's density-independent points: RN dimensions are already
// dp (1/160 inch) on every platform, so this constant is physical-size-
// consistent across devices without any PixelRatio conversion.
const TRACE_SNAP_RADIUS_PT = 28; // "really close" snap tolerance in the 240x240 canvas
const TRACE_BUCKETS = 12;
const TRACE_COMPLETE_RATIO = 0.88;
const TRACE_BORDER_PX = 2;

function tracePathLength(pts) {
  let total = 0;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(total);
  }
  return { total, cum };
}

// Point and tangent angle (degrees) along the polyline at fraction `at` (0..1).
function pointAtFraction(pts, cum, total, at) {
  const clamped = Math.max(0, Math.min(1, at));
  const targetLen = clamped * total;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < targetLen) i++;
  const a = pts[i - 1], b = pts[i];
  const segLen = cum[i] - cum[i - 1] || 1;
  const u = segLen > 0 ? (targetLen - cum[i - 1]) / segLen : 0;
  return {
    x: a.x + u * (b.x - a.x),
    y: a.y + u * (b.y - a.y),
    angle: Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI),
  };
}

// Nearest point (px, py) on the polyline within fraction window [minT, maxT]
// to (x, y). Using a forward-biased window mid-stroke keeps self-crossing
// letters (tet, semkat, qop, shin, taw, etc.) locked onto the active path
// instead of jumping backwards onto an earlier overlapping segment.
function projectToPath(pts, cum, total, x, y, minT = 0, maxT = 1) {
  let best = { dist: Infinity, t: minT, px: pts[0].x, py: pts[0].y };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const t0 = total > 0 ? cum[i - 1] / total : 0;
    const t1 = total > 0 ? cum[i] / total : 0;
    if (t1 < minT || t0 > maxT) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const segLen2 = dx * dx + dy * dy || 1;
    const span = t1 - t0;
    const uMin = span > 0 ? Math.max(0, (minT - t0) / span) : 0;
    const uMax = span > 0 ? Math.min(1, (maxT - t0) / span) : 1;
    let u = ((x - a.x) * dx + (y - a.y) * dy) / segLen2;
    u = Math.max(uMin, Math.min(uMax, u));
    const px = a.x + u * dx, py = a.y + u * dy;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) {
      best = { dist, t: t0 + u * span, px, py };
    }
  }
  return best;
}

// Mark coverage bucket(s) between prevT and t. projectToPath enforces a forward
// window (wider on short strokes so quick flicks across serifs/ticks complete
// cleanly), so fill every bucket swept between prevT and t.
function markBuckets(targetSet, prevT, t, maxJump = 0.45) {
  const toIdx = (v) => Math.max(0, Math.min(TRACE_BUCKETS - 1, Math.floor(v * TRACE_BUCKETS)));
  const idx = toIdx(t);
  if (prevT == null || Math.abs(t - prevT) > maxJump) {
    targetSet.add(idx);
    return;
  }
  const a = toIdx(prevT);
  const lo = Math.min(a, idx);
  const hi = Math.max(a, idx);
  for (let k = lo; k <= hi; k++) targetSet.add(k);
}

// Small triangle arrowhead pointing along the local tangent at path
// fraction `at` (0..1) — this is the "indicate the direction" affordance.
function ArrowHead({ pts, cum, total, at, color }) {
  const { x: cx, y: cy, angle } = pointAtFraction(pts, cum, total, at);
  return (
    <Path
      d="M -9,-6 L 9,0 L -9,6 Z"
      fill={color}
      transform={`translate(${cx}, ${cy}) rotate(${angle})`}
    />
  );
}

// Guided tracing: supports single (`strokePath`) or multi-stroke (`strokePaths`,
// including 1-point tap-dots for letters like dalat and resh). An animated helper
// arrow glides along the active stroke; strokes within TRACE_SNAP_RADIUS_PT snap
// onto the line, while off-track/backwards strokes show "Try again". Falls back
// to free tracing when no guide is supplied.
function TracingCanvas({ letter, fontFamily, color, size = 240, strokePath, strokePaths, measureRef, onTracingChange }) {
  const [paths, setPaths] = useState([]);
  const [progress, setProgress] = useState(0);
  const [strokeIdx, setStrokeIdx] = useState(0);
  const [statusMsg, setStatusMsg] = useState(null); // null | "off" | "backwards"
  const [helperAt, setHelperAt] = useState(0);
  const [activelyDrawing, setActivelyDrawing] = useState(false);
  const currentPath = useRef("");
  const coveredBuckets = useRef(new Set());
  const strokeBuckets = useRef(new Set());
  const strokeIdxRef = useRef(0);
  const lastT = useRef(null);
  const strokeFailed = useRef(false);
  const failReason = useRef(null);
  const progressRef = useRef(0);
  const [, forceRender] = useState(0);
  // pageX/pageY (always populated, unlike locationX/Y which can come back
  // unset in capture-phase handlers on Android) minus this offset gives
  // box-local coords. On web we read getBoundingClientRect() synchronously.
  const boxOffset = useRef({ x: 0, y: 0 });
  const boxRef = useRef(null);

  const strokes = Array.isArray(strokePaths) && strokePaths.length > 0
    ? strokePaths.map((sp) => sp.map((p) => ({ x: p.x * size, y: p.y * size })))
    : (Array.isArray(strokePath) && strokePath.length > 0 ? [strokePath.map((p) => ({ x: p.x * size, y: p.y * size }))] : []);
  const guided = strokes.length > 0;
  const strokeMetas = strokes.map((pts) => {
    const isDot = pts.length === 1;
    const { total, cum } = isDot ? { total: 0, cum: [0] } : tracePathLength(pts);
    return { pts, isDot, total, cum };
  });
  const activeIdx = Math.min(strokeIdx, Math.max(0, strokeMetas.length - 1));
  const activeMeta = guided ? strokeMetas[activeIdx] : null;
  const complete = guided && progress >= 1;

  // Gentle looping guide arrow showing start → end direction on the active stroke.
  useEffect(() => {
    if (!guided || complete || activelyDrawing || activeMeta?.isDot) return;
    let rafId;
    let startTs = null;
    const cycleMs = 2600;
    const tick = (ts) => {
      if (startTs == null) startTs = ts;
      const elapsed = (ts - startTs) % cycleMs;
      const frac = Math.min(1, elapsed / (cycleMs * 0.8));
      setHelperAt(frac);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [guided, complete, activelyDrawing, activeIdx, activeMeta?.isDot]);

  const measureBox = useCallback(() => {
    const el = boxRef.current;
    if (!el) return;
    if (Platform.OS === "web" && typeof el.getBoundingClientRect === "function") {
      const rect = el.getBoundingClientRect();
      const sx = typeof window !== "undefined" ? window.scrollX || 0 : 0;
      const sy = typeof window !== "undefined" ? window.scrollY || 0 : 0;
      boxOffset.current = {
        x: rect.left + sx + (el.clientLeft || TRACE_BORDER_PX),
        y: rect.top + sy + (el.clientTop || TRACE_BORDER_PX),
      };
      return;
    }
    if (typeof el.measureInWindow === "function") {
      el.measureInWindow((wx, wy) => {
        if (typeof wx === "number" && typeof wy === "number") {
          boxOffset.current = { x: wx + TRACE_BORDER_PX, y: wy + TRACE_BORDER_PX };
        }
      });
    } else {
      el.measure?.((x, y, width, height, pageX, pageY) => {
        if (typeof pageX === "number" && typeof pageY === "number") {
          boxOffset.current = { x: pageX + TRACE_BORDER_PX, y: pageY + TRACE_BORDER_PX };
        }
      });
    }
  }, []);

  useEffect(() => {
    if (measureRef) measureRef.current = measureBox;
    return () => {
      if (measureRef) measureRef.current = null;
      onTracingChange?.(false);
    };
  }, [measureRef, measureBox, onTracingChange]);

  const toLocal = (evt) => {
    const el = boxRef.current;
    if (Platform.OS === "web" && el && typeof el.getBoundingClientRect === "function") {
      const rect = el.getBoundingClientRect();
      const sx = typeof window !== "undefined" ? window.scrollX || 0 : 0;
      const sy = typeof window !== "undefined" ? window.scrollY || 0 : 0;
      const bl = el.clientLeft || TRACE_BORDER_PX;
      const bt = el.clientTop || TRACE_BORDER_PX;
      const iw = el.clientWidth || (size - bl * 2);
      const ih = el.clientHeight || (size - bt * 2);
      return {
        x: ((evt.nativeEvent.pageX - sx - rect.left - bl) / iw) * size,
        y: ((evt.nativeEvent.pageY - sy - rect.top - bt) / ih) * size,
      };
    }
    return {
      x: evt.nativeEvent.pageX - boxOffset.current.x,
      y: evt.nativeEvent.pageY - boxOffset.current.y,
    };
  };

  const advanceCompletedStroke = () => {
    const nextIdx = strokeIdxRef.current + 1;
    coveredBuckets.current = new Set();
    strokeBuckets.current = new Set();
    if (nextIdx >= strokeMetas.length) {
      progressRef.current = 1;
      setProgress(1);
    } else {
      strokeIdxRef.current = nextIdx;
      setStrokeIdx(nextIdx);
      const ratio = nextIdx / strokeMetas.length;
      progressRef.current = ratio;
      setProgress(ratio);
    }
    setStatusMsg(null);
  };

  const finishStroke = () => {
    const finished = currentPath.current;
    const failed = strokeFailed.current;
    const reason = failReason.current;
    currentPath.current = "";
    lastT.current = null;
    strokeFailed.current = false;
    failReason.current = null;
    setActivelyDrawing(false);

    if (guided && progressRef.current < 1) {
      const meta = strokeMetas[Math.min(strokeIdxRef.current, strokeMetas.length - 1)];
      if (failed) {
        setStatusMsg(reason || "off");
      } else if (meta.isDot && finished.startsWith("DOT:")) {
        setPaths((prev) => [...prev, finished]);
        advanceCompletedStroke();
      } else if (finished.includes("L")) {
        setPaths((prev) => [...prev, finished]);
        for (const b of strokeBuckets.current) coveredBuckets.current.add(b);
        const cov = coveredBuckets.current.size / TRACE_BUCKETS;
        if (cov >= TRACE_COMPLETE_RATIO) {
          advanceCompletedStroke();
        } else {
          const ratio = (strokeIdxRef.current + cov) / strokeMetas.length;
          progressRef.current = ratio;
          setProgress(ratio);
          setStatusMsg(null);
        }
      } else {
        setStatusMsg("off");
      }
    } else if (!guided && finished.includes("L")) {
      setPaths((prev) => [...prev, finished]);
    }
    strokeBuckets.current = new Set();
    onTracingChange?.(false);
    forceRender((n) => n + 1);
  };

  const appendPoint = (x, y) => {
    if (guided) {
      if (strokeFailed.current || progressRef.current >= 1) return;
      const meta = strokeMetas[Math.min(strokeIdxRef.current, strokeMetas.length - 1)];
      if (meta.isDot) return; // tap-dot completes on grant/release
      // Mid-stroke: search a forward-biased window around lastT (at least 0.35,
      // or ~90px worth on short ticks/serifs so quick swipes never get clamped
      // short of the end while long looping letters stay locked against crossings).
      const prevT = lastT.current;
      const maxAdv = meta.total > 0 ? Math.max(0.35, 90 / meta.total) : 1;
      const hit = prevT !== null
        ? projectToPath(meta.pts, meta.cum, meta.total, x, y, Math.max(0, prevT - 0.08), Math.min(1, prevT + maxAdv))
        : projectToPath(meta.pts, meta.cum, meta.total, x, y);
      if (hit.dist > TRACE_SNAP_RADIUS_PT) {
        const full = prevT !== null ? projectToPath(meta.pts, meta.cum, meta.total, x, y) : hit;
        strokeFailed.current = true;
        failReason.current = prevT !== null && full.dist <= TRACE_SNAP_RADIUS_PT && full.t < prevT - 0.14
          ? "backwards"
          : "off";
        currentPath.current = "";
        setStatusMsg(failReason.current);
        return;
      }
      const { t, px, py } = hit;
      // Really close to the guide line: snap directly onto (px, py).
      currentPath.current += currentPath.current
        ? ` L${px.toFixed(1)},${py.toFixed(1)}`
        : `M${px.toFixed(1)},${py.toFixed(1)}`;
      markBuckets(strokeBuckets.current, prevT, t, maxAdv + 0.1);
      lastT.current = t;
      const combined = new Set(coveredBuckets.current);
      for (const b of strokeBuckets.current) combined.add(b);
      const cov = Math.min(1, combined.size / TRACE_BUCKETS);
      const liveRatio = (strokeIdxRef.current + cov) / strokeMetas.length;
      if (currentPath.current.includes("L") && liveRatio > progressRef.current && cov < TRACE_COMPLETE_RATIO) {
        progressRef.current = liveRatio;
        setProgress(liveRatio);
      }
    } else {
      currentPath.current += currentPath.current
        ? ` L${x.toFixed(1)},${y.toFixed(1)}`
        : `M${x.toFixed(1)},${y.toFixed(1)}`;
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt) => {
        onTracingChange?.(true);
        setActivelyDrawing(true);
        measureBox();
        strokeBuckets.current = new Set();
        lastT.current = null;
        strokeFailed.current = false;
        failReason.current = null;
        const { x, y } = toLocal(evt);
        if (guided) {
          if (progressRef.current >= 1) return;
          const meta = strokeMetas[Math.min(strokeIdxRef.current, strokeMetas.length - 1)];
          if (meta.isDot) {
            const d = meta.pts[0];
            if (Math.hypot(x - d.x, y - d.y) <= TRACE_SNAP_RADIUS_PT) {
              currentPath.current = `DOT:${d.x.toFixed(1)},${d.y.toFixed(1)}`;
              setStatusMsg(null);
            } else {
              strokeFailed.current = true;
              failReason.current = "off";
              currentPath.current = "";
              setStatusMsg("off");
            }
          } else {
            // On a fresh stroke, prefer the start of the path [0, 0.35] so
            // letters that cross or loop near the start lock onto t ≈ 0.
            let hit = coveredBuckets.current.size === 0
              ? projectToPath(meta.pts, meta.cum, meta.total, x, y, 0, 0.35)
              : projectToPath(meta.pts, meta.cum, meta.total, x, y);
            if (hit.dist > TRACE_SNAP_RADIUS_PT && coveredBuckets.current.size === 0) {
              hit = projectToPath(meta.pts, meta.cum, meta.total, x, y);
            }
            const { dist, t, px, py } = hit;
            if (dist <= TRACE_SNAP_RADIUS_PT) {
              currentPath.current = `M${px.toFixed(1)},${py.toFixed(1)}`;
              markBuckets(strokeBuckets.current, null, t);
              lastT.current = t;
              setStatusMsg(null);
            } else {
              strokeFailed.current = true;
              failReason.current = "off";
              currentPath.current = "";
              setStatusMsg("off");
            }
          }
        } else {
          currentPath.current = `M${x.toFixed(1)},${y.toFixed(1)}`;
        }
        forceRender((n) => n + 1);
      },
      onPanResponderMove: (evt) => {
        const { x, y } = toLocal(evt);
        appendPoint(x, y);
        forceRender((n) => n + 1);
      },
      onPanResponderRelease: (evt) => {
        if (evt?.nativeEvent?.pageX != null && evt?.nativeEvent?.pageY != null) {
          const { x, y } = toLocal(evt);
          appendPoint(x, y);
        }
        finishStroke();
      },
      onPanResponderTerminate: finishStroke,
    })
  ).current;

  const clear = () => {
    setPaths([]);
    setProgress(0);
    setStrokeIdx(0);
    strokeIdxRef.current = 0;
    setStatusMsg(null);
    progressRef.current = 0;
    coveredBuckets.current = new Set();
    strokeBuckets.current = new Set();
    lastT.current = null;
    strokeFailed.current = false;
    failReason.current = null;
    currentPath.current = "";
    forceRender((n) => n + 1);
  };

  const traced = paths.length > 0;
  const isError = guided && !!statusMsg;
  const guideColor = complete ? "#58CC02" : isError ? "#FF4B4B" : "#B0B0B0";
  const helperPt = guided && !complete && !activelyDrawing && activeMeta && !activeMeta.isDot
    ? pointAtFraction(activeMeta.pts, activeMeta.cum, activeMeta.total, helperAt)
    : null;
  const pct = Math.min(100, Math.round(progress * 100));
  const multi = strokeMetas.length > 1;
  const renderUserMark = (d, key) => {
    if (d.startsWith("DOT:")) {
      const [dx, dy] = d.slice(4).split(",").map(Number);
      return <Path key={key} d={`M ${dx - 8},${dy} a 8,8 0 1,0 16,0 a 8,8 0 1,0 -16,0`} fill={complete ? "#58CC02" : color} />;
    }
    return <Path key={key} d={d} stroke={complete ? "#58CC02" : color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  };

  return (
    <View style={{ alignItems: "center" }}>
      <View
        ref={boxRef}
        onLayout={measureBox}
        style={[
          styles.tracingBox,
          { width: size, height: size },
          isError && { borderColor: "#FF4B4B", backgroundColor: "#FFF5F5" },
          complete && { borderColor: "#58CC02", backgroundColor: "#F5FDEC" },
          Platform.OS === "web" && { touchAction: "none", userSelect: "none", cursor: "crosshair" },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Always show the real glyph as a faint reference — the dashed
            strokePath overlay (when present) is a simplified directional
            practice aid, not a replacement for seeing the actual letter. */}
        <Text
          selectable={false}
          pointerEvents="none"
          style={[
            styles.tracingGuide,
            { fontSize: size * (String(letter).replace(/[\u0591-\u05C7]/g, "").length >= 2 ? 0.5 : 0.65), lineHeight: size, color: "#00000022" },
            fontFamily && { fontFamily, fontWeight: "400" },
            Platform.OS === "web" && { userSelect: "none", pointerEvents: "none" },
          ]}
        >
          {letter}
        </Text>
        <Svg
          style={[StyleSheet.absoluteFill, Platform.OS === "web" && { pointerEvents: "none" }]}
          pointerEvents="none"
          width={size - TRACE_BORDER_PX * 2}
          height={size - TRACE_BORDER_PX * 2}
          viewBox={`0 0 ${size} ${size}`}
        >
          {guided && strokeMetas.map((meta, idx) => {
            const isActive = !complete && idx === activeIdx;
            const isDone = complete || idx < activeIdx;
            const sc = isDone ? "#58CC02" : isActive ? guideColor : "#D4D4D4";
            if (meta.isDot) {
              const d = meta.pts[0];
              return (
                <Path
                  key={`g-${idx}`}
                  d={`M ${d.x - 10},${d.y} a 10,10 0 1,0 20,0 a 10,10 0 1,0 -20,0`}
                  fill={isDone ? "#58CC02" : isActive ? "#58CC0255" : "#E5E5E5"}
                  stroke={sc}
                  strokeWidth={isActive ? 2.5 : 1.5}
                />
              );
            }
            return (
              <Fragment key={`g-${idx}`}>
                <Path
                  d={`M${meta.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L")}`}
                  stroke={sc}
                  strokeWidth={isActive ? 3.5 : 2.5}
                  strokeDasharray="9,7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                {isActive && (
                  <>
                    {/* start marker */}
                    <Path d={`M ${meta.pts[0].x - 7},${meta.pts[0].y} a 7,7 0 1,0 14,0 a 7,7 0 1,0 -14,0`} fill="#58CC02" />
                    {/* direction arrows along the active stroke */}
                    <ArrowHead pts={meta.pts} cum={meta.cum} total={meta.total} at={0.32} color={sc} />
                    <ArrowHead pts={meta.pts} cum={meta.cum} total={meta.total} at={0.68} color={sc} />
                    <ArrowHead pts={meta.pts} cum={meta.cum} total={meta.total} at={0.95} color={sc} />
                  </>
                )}
              </Fragment>
            );
          })}
          {/* animated tracer helper gliding along the active stroke */}
          {helperPt && (
            <>
              <Path
                d={`M ${helperPt.x - 13},${helperPt.y} a 13,13 0 1,0 26,0 a 13,13 0 1,0 -26,0`}
                fill={color + "33"}
              />
              <Path
                d="M -6,-4.5 L 7,0 L -6,4.5 Z"
                fill={color}
                transform={`translate(${helperPt.x}, ${helperPt.y}) rotate(${helperPt.angle})`}
              />
            </>
          )}
          {paths.map((d, i) => renderUserMark(d, i))}
          {currentPath.current ? renderUserMark(currentPath.current, "cur") : null}
        </Svg>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 }}>
        <TouchableOpacity style={[styles.btnSecondary, { paddingHorizontal: 20 }]} onPress={clear}>
          <Text style={styles.btnSecondaryText}>Clear</Text>
        </TouchableOpacity>
        {guided && (
          <Text style={{ fontSize: 13, fontWeight: "800", color: complete ? "#46A302" : isError ? "#CC1111" : "#6B7280" }}>
            {complete ? "100% ✓" : isError ? "Try again" : multi ? `Step ${activeIdx + 1}/${strokeMetas.length} · ${pct}%` : `${pct}%`}
          </Text>
        )}
      </View>
      <Text style={[styles.tracingHint, isError && { color: "#CC1111", fontWeight: "700" }]}>
        {guided
          ? (complete
              ? "Great — you traced the whole letter! Clear to try again."
              : statusMsg === "backwards"
                ? "Try again — follow the arrow direction from the green dot."
                : statusMsg === "off"
                  ? (activeMeta?.isDot ? "Try again — tap right on the highlighted dot." : "Try again — stay right on the dashed line.")
                  : activeMeta?.isDot
                    ? "Now tap the highlighted dot to finish the letter."
                    : multi && activeIdx > 0
                      ? `Now trace stroke ${activeIdx + 1} from the green dot.`
                      : "Start at the green dot and follow the moving arrow.")
          : (traced ? "Nice — trace again as many times as you like." : "Trace the letter with your finger.")}
      </Text>
    </View>
  );
}

/* ─── Alphabet: letter detail ───────────────────────────────────────────── */
function AlphabetLetterScreen({ lang, letterIndex, onBack, onNext, onPrev }) {
  const letters = ALPHABETS[lang.id] || [];
  const entry = letters[letterIndex];
  const [isTracing, setIsTracing] = useState(false);
  const measureTraceRef = useRef(null);
  if (!entry) return null;
  const speak = () => speakLetter(lang, entry);
  const remeasure = () => measureTraceRef.current?.();
  // For "A a" / "А а" / "Ա ա" / "Sh sh" pairs, trace the primary glyph so it fills the canvas.
  const traceGlyph = entry.letter.includes(" ") ? entry.letter.split(" ")[0] : entry.letter;
  const traceStrokes = entry.strokePaths || STROKE_PATHS[lang.id]?.[traceGlyph] || STROKE_PATHS[lang.id]?.[entry.letter];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.topicHeader, { backgroundColor: lang.color }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.topicHeaderTitle}>{lang.emoji} {lang.name}</Text>
          <Text style={styles.topicHeaderSub}>Letter {letterIndex + 1} of {letters.length}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView
        scrollEnabled={Platform.OS === "web" || !isTracing}
        onScroll={remeasure}
        onScrollEndDrag={remeasure}
        onMomentumScrollEnd={remeasure}
        scrollEventThrottle={100}
        onContentSizeChange={remeasure}
        contentContainerStyle={{ padding: 20, alignItems: "center", paddingBottom: 40 }}
      >
        <View style={[styles.promptCard, { backgroundColor: lang.pale, borderColor: lang.color + "44", width: "100%" }]}>
          <Text style={[styles.letterBigGlyph, { color: lang.color }, alphabetFontStyle(lang.id)]}>
            {entry.letter}
          </Text>
          <Text style={styles.promptRomanized}>{entry.name}</Text>
          <TouchableOpacity onPress={speak} style={styles.speakBtn} activeOpacity={0.7} accessibilityLabel="Play letter sound">
            <Text style={[styles.speakBtnText, { color: lang.color }]}>🔊</Text>
          </TouchableOpacity>
        </View>

        <View style={{ width: "100%", marginTop: 16, gap: 10 }}>
          <View style={styles.alphaInfoRow}>
            <Text style={styles.alphaInfoLabel}>SOUND</Text>
            <Text style={styles.alphaInfoText}>{entry.sound}</Text>
          </View>
          <View style={styles.alphaInfoRow}>
            <Text style={styles.alphaInfoLabel}>CLOSEST ENGLISH SOUND</Text>
            <Text style={styles.alphaInfoText}>{entry.englishLike}</Text>
          </View>
        </View>

        <View style={{ marginTop: 24, width: "100%", alignItems: "center" }}>
          <Text style={styles.sectionLabel}>PRACTICE WRITING IT</Text>
          <View style={{ height: 10 }} />
          <TracingCanvas
            // Force a full remount per letter: PanResponder.create() is
            // captured once via useRef, so without a key change its touch
            // handlers would keep closing over the previous letter's guide
            // geometry (and drawn strokes/progress) after Next/Prev.
            key={`${lang.id}-${letterIndex}`}
            letter={traceGlyph}
            fontFamily={ALPHABET_FONT[lang.id]}
            color={lang.color}
            strokePath={entry.strokePath}
            strokePaths={traceStrokes}
            measureRef={measureTraceRef}
            onTracingChange={setIsTracing}
          />
        </View>

        <View style={{ flexDirection: "row", gap: 12, marginTop: 28, width: "100%" }}>
          <TouchableOpacity
            style={[styles.btnSecondary, { flex: 1, opacity: letterIndex === 0 ? 0.4 : 1 }]}
            onPress={onPrev}
            disabled={letterIndex === 0}
          >
            <Text style={styles.btnSecondaryText}>← Prev</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.btn, { flex: 1, backgroundColor: lang.color, opacity: letterIndex === letters.length - 1 ? 0.4 : 1 }]}
            onPress={onNext}
            disabled={letterIndex === letters.length - 1}
          >
            <Text style={[styles.btnText, { color: "#fff" }]}>Next →</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── Achievements Screen ───────────────────────────────────────────────── */
function AchievementsScreen({ stats, onBack }) {
  const unlocked = ACHIEVEMENTS.filter(a => a.check(stats));
  const locked = ACHIEVEMENTS.filter(a => !a.check(stats));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.achieveHeader}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={[styles.backBtnText, { color: "#3C3C3C" }]}>←</Text>
        </TouchableOpacity>
        <Text style={styles.achieveHeaderTitle}>🏅 Achievements</Text>
        <Text style={styles.achieveHeaderCount}>{unlocked.length}/{ACHIEVEMENTS.length}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {unlocked.length > 0 && (
          <>
            <Text style={styles.achieveSectionLabel}>UNLOCKED</Text>
            <View style={{ gap: 10, marginBottom: 24 }}>
              {unlocked.map(a => (
                <View key={a.id} style={[styles.achieveCard, styles.achieveCardUnlocked]}>
                  <Text style={{ fontSize: 28 }}>{a.emoji}</Text>
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <Text style={styles.achieveCardName}>{a.name}</Text>
                    <Text style={styles.achieveCardDesc}>{a.desc}</Text>
                  </View>
                  <Text style={{ color: "#58CC02", fontSize: 18 }}>✓</Text>
                </View>
              ))}
            </View>
          </>
        )}
        {locked.length > 0 && (
          <>
            <Text style={styles.achieveSectionLabel}>LOCKED</Text>
            <View style={{ gap: 10 }}>
              {locked.map(a => (
                <View key={a.id} style={[styles.achieveCard, styles.achieveCardLocked]}>
                  <Text style={{ fontSize: 28, opacity: 0.3 }}>{a.emoji}</Text>
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <Text style={[styles.achieveCardName, { color: "#AFAFAF" }]}>{a.name}</Text>
                    <Text style={styles.achieveCardDesc}>{a.desc}</Text>
                  </View>
                  <Text style={{ color: "#AFAFAF", fontSize: 18 }}>🔒</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── Lesson Screen ─────────────────────────────────────────────────────── */
function LessonScreen({ lang, topicId, exercises, onComplete, onQuit, availableTtsLocales }) {
  const [idx, setIdx] = useState(0);
  const [hearts, setHearts] = useState(HEARTS_MAX);
  const [xp, setXp] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [isPerfect, setIsPerfect] = useState(true);
  const answersRef = useRef([]);

  const ex = exercises[idx];

  const logAnswer = (correct) => {
    const item = itemKeyFor(ex);
    if (item != null) answersRef.current.push({ type: ex.type, item, correct });
  };

  const handleAnswer = useCallback((correct, answer) => {
    logAnswer(correct);
    if (correct) {
      setXp(x => x + XP_PER_CORRECT);
      setCorrectCount(c => c + 1);
      setFeedback({ correct: true, funFact: ex.fun_fact || null });
    } else {
      const newHearts = hearts - 1;
      setHearts(newHearts);
      setIsPerfect(false);
      setFeedback({ correct: false, correctAnswer: feedbackAnswerText(lang.id, ex) });
      if (newHearts <= 0) {
        setTimeout(() => onComplete({ correctCount, xp, isPerfect: false, outOfHearts: true, topicId, answers: answersRef.current }), 1200);
      }
    }
  }, [ex, hearts, correctCount, xp, topicId]);

  const handleMatchComplete = useCallback(() => {
    setXp(x => x + XP_PER_CORRECT);
    setCorrectCount(c => c + 1);
    setFeedback({ correct: true, funFact: "Matching pairs builds deep vocabulary recall!" });
  }, []);

  const handleContinue = () => {
    setFeedback(null);
    if (idx + 1 >= exercises.length) {
      onComplete({ correctCount, xp, isPerfect, topicId, answers: answersRef.current });
      return;
    }
    setIdx(i => i + 1);
  };

  const exerciseLabel = {
    mcq: ex.direction === "target_to_en" ? "What does this mean?" : "How do you say this?",
    fillblank: "Fill in the blank",
    match: "Match the pairs",
    wordarrange: "Arrange the words",
  }[ex.type] || "Complete the exercise";

  return (
    <SafeAreaView style={styles.lessonScreen}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onQuit} style={styles.quitBtn}>
          <Text style={styles.quitBtnText}>✕</Text>
        </TouchableOpacity>
        <ProgressBar current={idx} total={exercises.length} color={lang.color} />
        <View style={{ flexDirection: "row", gap: 3 }}>
          {Array.from({ length: HEARTS_MAX }).map((_, i) => <Heart key={i} filled={i < hearts} />)}
        </View>
      </View>

      <View style={{ alignItems: "flex-end", paddingHorizontal: 20, marginBottom: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: "800", color: "#FFD700" }}>⚡ {xp} XP</Text>
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: feedback ? 200 : 24 }}>
        <Text style={styles.exerciseLabel}>{exerciseLabel}</Text>
        {ex.type === "mcq" && <ExerciseMCQ key={idx} ex={ex} lang={lang} onAnswer={handleAnswer} disabled={!!feedback} availableTtsLocales={availableTtsLocales} />}
        {ex.type === "fillblank" && <ExerciseFillBlank key={idx} ex={ex} lang={lang} onAnswer={handleAnswer} disabled={!!feedback} />}
        {ex.type === "match" && <ExerciseMatch key={idx} ex={ex} lang={lang} onComplete={handleMatchComplete} />}
        {ex.type === "wordarrange" && <ExerciseWordArrange key={idx} ex={ex} lang={lang} onAnswer={handleAnswer} disabled={!!feedback} />}
      </ScrollView>

      {feedback && (
        <FeedbackBar correct={feedback.correct} funFact={feedback.funFact}
          onContinue={handleContinue} lang={lang} correctAnswer={feedback.correctAnswer} />
      )}
    </SafeAreaView>
  );
}


/* ─── Battle Screen ─────────────────────────────────────────────────────── */
// 1v1 remote battle over a Cloudflare Worker + Durable Object relay (see worker/).
// Internal step machine: menu → create/join → lobby → live → result.
// The DO is the authoritative referee — this screen renders whatever room_state /
// game_over it broadcasts rather than deciding the outcome locally.
function BattleScreen({ profile, stopTheme, resumeTheme, availableTtsLocales, onXpEarned, onExit }) {
  const [step, setStep] = useState("menu");
  const [role, setRole] = useState(null);
  const [code, setCode] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [selLang, setSelLang] = useState(null);
  const [selTopic, setSelTopic] = useState(null);
  const [modeType, setModeType] = useState("points");
  const [pointsTarget, setPointsTarget] = useState(100);
  const [durationSec, setDurationSec] = useState(120);
  const [room, setRoom] = useState(null);
  const [connError, setConnError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exercises, setExercises] = useState([]);
  const [idx, setIdx] = useState(0);
  const [myScore, setMyScore] = useState(0);
  const [myCorrect, setMyCorrect] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [gameOver, setGameOver] = useState(null);
  const [xpApplied, setXpApplied] = useState(false);
  const [startTimestamp, setStartTimestamp] = useState(null);
  const [now, setNow] = useState(Date.now());

  const wsRef = useRef(null);

  useEffect(() => {
    if (step !== "live" || room?.mode?.type !== "time") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step, room?.mode?.type]);

  const handleServerMessage = useCallback((msg) => {
    if (msg.type === "room_state") {
      setRoom(msg);
      setStep((prev) => (prev === "create" || prev === "join" ? "lobby" : prev));
    } else if (msg.type === "start") {
      setExercises(msg.exercises || []);
      setIdx(0);
      setMyScore(0);
      setMyCorrect(0);
      setFeedback(null);
      setGameOver(null);
      setXpApplied(false);
      setStartTimestamp(msg.startTimestamp);
      // The guest never picked a language/topic — take it from the host via the
      // server broadcast so both sides render exercises with the right lang config.
      if (msg.langId) {
        const lang = LANGS.find((l) => l.id === msg.langId);
        if (lang) setSelLang(lang);
      }
      setSelTopic(msg.topicId ?? null);
      setStep("live");
      stopTheme();
    } else if (msg.type === "game_over") {
      setGameOver(msg);
      setStep("result");
    } else if (msg.type === "error") {
      setConnError(msg.message);
    }
  }, [stopTheme]);

  useEffect(() => {
    return () => {
      try {
        wsRef.current?.send(JSON.stringify({ type: "leave" }));
        wsRef.current?.close();
      } catch (_) {}
    };
  }, []);

  const connect = (roleArg, codeArg) => new Promise((resolve, reject) => {
    let settled = false;
    let ws;
    try {
      ws = new WebSocket(battleWsUrl(codeArg));
    } catch (e) {
      reject(new Error("Could not reach the battle server."));
      return;
    }
    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: "join", role: roleArg,
        name: profile?.name || "Player",
        avatar: profile?.avatar || "🙂",
        color: profile?.color || "#58CC02",
      }));
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      handleServerMessage(msg);
      if (!settled && msg.type === "room_state") { settled = true; resolve(ws); }
      if (!settled && msg.type === "error") { settled = true; reject(new Error(msg.message)); }
    };
    ws.onerror = () => { if (!settled) { settled = true; reject(new Error("Connection failed.")); } };
    ws.onclose = () => { wsRef.current = null; };
  });

  const handleCreateRoom = async () => {
    setBusy(true); setConnError(null);
    try {
      const res = await fetch(battleHttpUrl("/room"), { method: "POST" });
      if (!res.ok) throw new Error("Battle server unavailable.");
      const data = await res.json();
      const ws = await connect("host", data.code);
      wsRef.current = ws;
      setRole("host"); setCode(data.code); setStep("lobby");
      ws.send(JSON.stringify({
        type: "set_mode",
        mode: modeType === "points" ? { type: "points", target: pointsTarget } : { type: "time", durationSec },
      }));
    } catch (e) {
      setConnError(e.message || "Could not create room.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    const codeArg = joinCodeInput.trim().toUpperCase();
    if (codeArg.length < 4) { setConnError("Enter a valid room code."); return; }
    setBusy(true); setConnError(null);
    try {
      const ws = await connect("guest", codeArg);
      wsRef.current = ws;
      setRole("guest"); setCode(codeArg); setStep("lobby");
    } catch (e) {
      setConnError(e.message || "Could not join room.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartBattle = async () => {
    setBusy(true); setConnError(null);
    try {
      const exs = await fetchLesson(selLang.id, selTopic);
      if (!Array.isArray(exs) || exs.length === 0) throw new Error("empty");
      wsRef.current?.send(JSON.stringify({ type: "start_exercises", exercises: exs, langId: selLang.id, topicId: selTopic }));
    } catch (e) {
      setConnError(e.message || "Could not generate the lesson.");
    } finally {
      setBusy(false);
    }
  };

  const sendScore = (score, correct) => {
    wsRef.current?.send(JSON.stringify({ type: "score_update", score, correct, idx }));
  };

  const handleAnswer = (correct) => {
    if (feedback) return;
    const ex = exercises[idx];
    if (correct) {
      const newScore = myScore + XP_PER_CORRECT, newCorrect = myCorrect + 1;
      setMyScore(newScore); setMyCorrect(newCorrect);
      setFeedback({ correct: true, funFact: ex.fun_fact || null });
      sendScore(newScore, newCorrect);
    } else {
      setFeedback({ correct: false, correctAnswer: feedbackAnswerText(selLang.id, ex) });
      sendScore(myScore, myCorrect);
    }
  };

  const handleMatchComplete = () => {
    if (feedback) return;
    const newScore = myScore + XP_PER_CORRECT, newCorrect = myCorrect + 1;
    setMyScore(newScore); setMyCorrect(newCorrect);
    setFeedback({ correct: true, funFact: "Matching pairs builds deep vocabulary recall!" });
    sendScore(newScore, newCorrect);
  };

  const handleContinue = () => {
    setFeedback(null);
    if (idx + 1 < exercises.length) setIdx(i => i + 1);
  };

  const handleShareCode = () => {
    Share.share({ message: `Join my Silk Road Duo battle! Room code: ${code}` }).catch(() => {});
  };

  const resetToMenu = () => {
    try { wsRef.current?.send(JSON.stringify({ type: "leave" })); wsRef.current?.close(); } catch (_) {}
    wsRef.current = null;
    setStep("menu"); setRole(null); setCode(""); setJoinCodeInput("");
    setRoom(null); setConnError(null); setExercises([]); setGameOver(null);
    resumeTheme();
  };

  const handleExit = () => {
    resetToMenu();
    onExit();
  };

  // Award XP/streak/achievements exactly once, as soon as the match ends — regardless
  // of whether the player stays on the result screen or backs out immediately.
  useEffect(() => {
    if (step === "result" && gameOver && !xpApplied) {
      setXpApplied(true);
      onXpEarned({
        correctCount: myCorrect, xp: myScore,
        isPerfect: exercises.length > 0 && myCorrect === exercises.length,
        total: exercises.length, langId: selLang?.id,
      });
    }
  }, [step, gameOver, xpApplied, myCorrect, myScore, exercises.length, selLang, onXpEarned]);

  const my = role === "host" ? room?.players?.host : room?.players?.guest;
  const opp = role === "host" ? room?.players?.guest : room?.players?.host;
  const iWon = gameOver && gameOver.winner === role;
  const isDraw = gameOver && gameOver.winner === null;

  /* ── menu ── */
  if (step === "menu") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
        <StatusBar barStyle="dark-content" />
        <View style={[styles.topicHeader, { backgroundColor: "#FF4B4B" }]}>
          <TouchableOpacity onPress={onExit} style={styles.backBtn}>
            <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={styles.topicHeaderTitle}>⚔️ Battle Mode</Text>
            <Text style={styles.topicHeaderSub}>Race a friend to the finish</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: 20, gap: 14 }}>
          {connError && <Text style={styles.errorText}>{connError}</Text>}
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: "#FF4B4B", borderBottomColor: "#CC1111" }]}
            onPress={() => { setConnError(null); setStep("create"); }} activeOpacity={0.85}>
            <Text style={styles.primaryBtnText}>Create Battle</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn}
            onPress={() => { setConnError(null); setStep("join"); }} activeOpacity={0.85}>
            <Text style={styles.secondaryBtnText}>Join Battle</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /* ── create (host: pick language, topic, win condition) ── */
  if (step === "create") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
        <StatusBar barStyle="dark-content" />
        <View style={[styles.topicHeader, { backgroundColor: "#FF4B4B" }]}>
          <TouchableOpacity onPress={() => setStep("menu")} style={styles.backBtn}>
            <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={styles.topicHeaderTitle}>Create Battle</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }}>
          {connError && <Text style={styles.errorText}>{connError}</Text>}

          <View>
            <Text style={styles.sectionLabel}>LANGUAGE</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {LANGS.map((lang) => (
                <TouchableOpacity key={lang.id}
                  style={[styles.choiceChip, selLang?.id === lang.id && { backgroundColor: lang.color, borderColor: lang.color }]}
                  onPress={() => setSelLang(lang)} activeOpacity={0.8}>
                  <Text style={[styles.choiceChipText, selLang?.id === lang.id && { color: "#fff" }]}>{lang.emoji} {lang.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <Text style={styles.sectionLabel}>TOPIC</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.choiceChip, selTopic === null && { backgroundColor: "#3C3C3C", borderColor: "#3C3C3C" }]}
                onPress={() => setSelTopic(null)} activeOpacity={0.8}>
                <Text style={[styles.choiceChipText, selTopic === null && { color: "#fff" }]}>🎲 Random</Text>
              </TouchableOpacity>
              {TOPICS.map((topic) => (
                <TouchableOpacity key={topic.id}
                  style={[styles.choiceChip, selTopic === topic.id && { backgroundColor: "#3C3C3C", borderColor: "#3C3C3C" }]}
                  onPress={() => setSelTopic(topic.id)} activeOpacity={0.8}>
                  <Text style={[styles.choiceChipText, selTopic === topic.id && { color: "#fff" }]}>{topic.emoji} {topic.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <Text style={styles.sectionLabel}>WIN CONDITION</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TouchableOpacity style={[styles.modeTab, modeType === "points" && styles.modeTabActive]}
                onPress={() => setModeType("points")} activeOpacity={0.8}>
                <Text style={[styles.modeTabText, modeType === "points" && styles.modeTabTextActive]}>🎯 Target Points</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modeTab, modeType === "time" && styles.modeTabActive]}
                onPress={() => setModeType("time")} activeOpacity={0.8}>
                <Text style={[styles.modeTabText, modeType === "time" && styles.modeTabTextActive]}>⏱️ Time Limit</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {modeType === "points" ? POINTS_TARGETS.map((t) => (
                <TouchableOpacity key={t} style={[styles.choiceChip, pointsTarget === t && { backgroundColor: "#FF4B4B", borderColor: "#FF4B4B" }]}
                  onPress={() => setPointsTarget(t)} activeOpacity={0.8}>
                  <Text style={[styles.choiceChipText, pointsTarget === t && { color: "#fff" }]}>{t} pts</Text>
                </TouchableOpacity>
              )) : TIME_OPTIONS.map((t) => (
                <TouchableOpacity key={t.sec} style={[styles.choiceChip, durationSec === t.sec && { backgroundColor: "#FF4B4B", borderColor: "#FF4B4B" }]}
                  onPress={() => setDurationSec(t.sec)} activeOpacity={0.8}>
                  <Text style={[styles.choiceChipText, durationSec === t.sec && { color: "#fff" }]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: "#FF4B4B", borderBottomColor: "#CC1111" }, (!selLang || busy) && { opacity: 0.5 }]}
            onPress={handleCreateRoom} disabled={!selLang || busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Create Room</Text>}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ── join (guest: enter a code) ── */
  if (step === "join") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
        <StatusBar barStyle="dark-content" />
        <View style={[styles.topicHeader, { backgroundColor: "#FF4B4B" }]}>
          <TouchableOpacity onPress={() => setStep("menu")} style={styles.backBtn}>
            <Text style={styles.backBtnText}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={styles.topicHeaderTitle}>Join Battle</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ padding: 20, gap: 16 }}>
          {connError && <Text style={styles.errorText}>{connError}</Text>}
          <Text style={styles.sectionLabel}>ROOM CODE</Text>
          <TextInput
            value={joinCodeInput}
            onChangeText={(t) => setJoinCodeInput(t.toUpperCase())}
            placeholder="ABCDE"
            placeholderTextColor="#CCC"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            style={styles.codeInput}
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: "#FF4B4B", borderBottomColor: "#CC1111" }, busy && { opacity: 0.5 }]}
            onPress={handleJoinRoom} disabled={busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Join</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /* ── lobby (waiting to start) ── */
  if (step === "lobby") {
    const bothConnected = room?.players?.host?.connected && room?.players?.guest?.connected;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
        <StatusBar barStyle="dark-content" />
        <View style={{ flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 20 }}>
          {connError && <Text style={styles.errorText}>{connError}</Text>}
          {role === "host" && (
            <TouchableOpacity onPress={handleShareCode} style={styles.codeDisplay} activeOpacity={0.8}>
              <Text style={styles.codeDisplayLabel}>ROOM CODE · TAP TO SHARE</Text>
              <Text style={styles.codeDisplayText}>{code}</Text>
            </TouchableOpacity>
          )}
          <View style={{ flexDirection: "row", gap: 24 }}>
            {["host", "guest"].map((r) => {
              const p = room?.players?.[r];
              return (
                <View key={r} style={{ alignItems: "center", opacity: p?.connected ? 1 : 0.35 }}>
                  <Text style={{ fontSize: 36 }}>{p?.connected ? (p.avatar || "🙂") : "❔"}</Text>
                  <Text style={{ fontWeight: "800", color: "#3C3C3C", marginTop: 4 }}>{p?.connected ? p.name : "Waiting…"}</Text>
                </View>
              );
            })}
          </View>
          {room && (
            <Text style={{ color: "#AFAFAF", fontWeight: "700" }}>
              {room.mode.type === "points" ? `First to ${room.mode.target} points` : `${Math.round(room.mode.durationSec / 60)} min · highest score wins`}
            </Text>
          )}
          {role === "host" ? (
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: "#58CC02", borderBottomColor: "#46A302", width: "100%" }, (!bothConnected || busy) && { opacity: 0.5 }]}
              onPress={handleStartBattle} disabled={!bothConnected || busy} activeOpacity={0.85}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>{bothConnected ? "Start Battle" : "Waiting for opponent…"}</Text>}
            </TouchableOpacity>
          ) : (
            <Text style={{ color: "#AFAFAF", fontWeight: "700" }}>Waiting for the host to start…</Text>
          )}
          <TouchableOpacity onPress={handleExit}><Text style={{ color: "#AFAFAF", fontWeight: "700" }}>Cancel</Text></TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /* ── live (answering exercises) ── */
  if (step === "live") {
    const ex = exercises[idx];
    const isPoints = room?.mode?.type === "points";
    const sharedMax = isPoints ? room.mode.target : Math.max(myScore, opp?.score || 0, 10);
    const remainingSec = !isPoints && startTimestamp
      ? Math.max(0, Math.ceil((startTimestamp + room.mode.durationSec * 1000 - now) / 1000))
      : null;
    return (
      <SafeAreaView style={styles.lessonScreen}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleExit} style={styles.quitBtn}>
            <Text style={styles.quitBtnText}>✕</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, gap: 4 }}>
            <ProgressBar current={myScore} total={sharedMax} color={selLang?.color || "#58CC02"} />
            <ProgressBar current={opp?.score || 0} total={sharedMax} color="#AFAFAF" />
          </View>
          {remainingSec !== null && (
            <Text style={{ fontSize: 15, fontWeight: "900", color: remainingSec <= 10 ? "#FF4B4B" : "#3C3C3C" }}>
              {Math.floor(remainingSec / 60)}:{String(remainingSec % 60).padStart(2, "0")}
            </Text>
          )}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, marginBottom: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "800", color: selLang?.color || "#58CC02" }}>You: ⚡ {myScore}{isPoints ? ` / ${room.mode.target}` : ""}</Text>
          <Text style={{ fontSize: 13, fontWeight: "800", color: "#AFAFAF" }}>{opp?.name || "Opponent"}: ⚡ {opp?.score || 0}</Text>
        </View>

        {ex ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: feedback ? 200 : 24 }}>
            <Text style={styles.exerciseLabel}>
              {{ mcq: ex.direction === "target_to_en" ? "What does this mean?" : "How do you say this?", fillblank: "Fill in the blank", match: "Match the pairs", wordarrange: "Arrange the words" }[ex.type] || "Complete the exercise"}
            </Text>
            {ex.type === "mcq" && <ExerciseMCQ key={idx} ex={ex} lang={selLang} onAnswer={handleAnswer} disabled={!!feedback} availableTtsLocales={availableTtsLocales} />}
            {ex.type === "fillblank" && <ExerciseFillBlank key={idx} ex={ex} lang={selLang} onAnswer={handleAnswer} disabled={!!feedback} />}
            {ex.type === "match" && <ExerciseMatch key={idx} ex={ex} lang={selLang} onComplete={handleMatchComplete} />}
            {ex.type === "wordarrange" && <ExerciseWordArrange key={idx} ex={ex} lang={selLang} onAnswer={handleAnswer} disabled={!!feedback} />}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
            <Text style={{ fontSize: 40 }}>⏳</Text>
            <Text style={{ marginTop: 12, fontWeight: "800", color: "#3C3C3C", textAlign: "center" }}>
              You've answered every exercise — waiting for the match to end…
            </Text>
          </View>
        )}

        {feedback && (
          <FeedbackBar correct={feedback.correct} funFact={feedback.funFact}
            onContinue={handleContinue} lang={selLang} correctAnswer={feedback.correctAnswer} />
        )}
      </SafeAreaView>
    );
  }

  /* ── result ── */
  return (
    <SafeAreaView style={styles.resultScreen}>
      <StatusBar barStyle="dark-content" />
      <Text style={{ fontSize: 80 }}>{isDraw ? "🤝" : iWon ? "🏆" : "😅"}</Text>
      <Text style={styles.resultTitle}>{isDraw ? "It's a draw!" : iWon ? "Victory!" : "Good effort!"}</Text>
      <Text style={styles.resultSubtitle}>
        {gameOver?.reason === "forfeit" ? "Opponent disconnected" : gameOver?.reason === "time_up" ? "Time's up" : "Target reached"}
      </Text>
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={{ fontSize: 22 }}>{profile?.avatar || "🙂"}</Text>
          <Text style={[styles.statValue, { color: selLang?.color || "#58CC02" }]}>{my?.score ?? myScore}</Text>
          <Text style={styles.statLabel}>You</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={{ fontSize: 22 }}>{opp?.avatar || "🙂"}</Text>
          <Text style={[styles.statValue, { color: "#AFAFAF" }]}>{opp?.score ?? 0}</Text>
          <Text style={styles.statLabel}>{opp?.name || "Opponent"}</Text>
        </View>
      </View>
      <View style={{ gap: 12, width: "100%" }}>
        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: "#FF4B4B", borderBottomColor: "#CC1111" }]} onPress={resetToMenu} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Battle Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={handleExit} activeOpacity={0.85}>
          <Text style={styles.secondaryBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/* ─── Home Screen ───────────────────────────────────────────────────────── */
function HomeScreen({ musicOn, onToggleMusic, onSelect, onAlphabet, stats, onAchievements, onBattle, profile, onSwitchProfile }) {
  const dailyTip = CULTURAL_TIPS[new Date().getDate() % CULTURAL_TIPS.length];
  const unlockedCount = ACHIEVEMENTS.filter(a => a.check(stats)).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <StatusBar barStyle="light-content" backgroundColor="#58CC02" />
      <ScrollView>
        {/* Header */}
        <View style={styles.homeHeader}>
          <Pressable
            onPress={() => Platform.OS === "web" ? window.location.reload() : Updates.reloadAsync()}
            style={styles.reloadBtn}
            accessibilityLabel="Reload app"
          >
            <Text style={styles.reloadBtnText}>↺</Text>
          </Pressable>
          <Pressable
            onPress={onToggleMusic}
            style={[styles.reloadBtn, { right: 58 }]}
            accessibilityLabel={musicOn ? "Pause music" : "Play music"}
          >
            <Text style={[styles.reloadBtnText, { fontSize: 16 }]}>{musicOn ? "⏸" : "▶"}</Text>
          </Pressable>
          <Text style={styles.homeHeaderEyebrow}>{IS_DEMO ? "THE SILK ROAD · DEMO" : "THE SILK ROAD"}</Text>
          <Text style={styles.homeTitle}>Language Lab</Text>
          <Text style={styles.homeSubtitle}>Nine Silk Road languages, one modern method</Text>
          {profile && (
            <Pressable
              onPress={onSwitchProfile}
              style={styles.profilePill}
              accessibilityLabel={`Active profile: ${profile.name}. Tap to switch.`}
            >
              <View style={[styles.profilePillAvatar, { backgroundColor: profile.color }]}>
                <Text style={styles.profilePillEmoji}>{profile.avatar}</Text>
              </View>
              <Text style={styles.profilePillName}>{profile.name}</Text>
              <Text style={styles.profilePillChevron}>⇅</Text>
            </Pressable>
          )}
        </View>

        {/* Stats */}
        <View style={styles.statsBar}>
          {[
            { icon: "🔥", label: "Streak", value: stats.streak },
            { icon: "⚡", label: "Total XP", value: stats.totalXP },
            { icon: "🏆", label: "Lessons", value: stats.lessons },
          ].map((s, i) => (
            <View key={i} style={{ alignItems: "center", flex: 1 }}>
              <Text style={{ fontSize: 20 }}>{s.icon}</Text>
              <Text style={styles.statBarValue}>{s.value}</Text>
              <Text style={styles.statBarLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Cultural tip of the day */}
        <View style={styles.tipCard}>
          <Text style={styles.tipLabel}>SILK ROAD FACT</Text>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <Text style={{ fontSize: 26 }}>{dailyTip.emoji}</Text>
            <Text style={styles.tipText}>{dailyTip.text}</Text>
          </View>
        </View>

        {/* Achievements button */}
        <TouchableOpacity style={styles.achieveBtn} onPress={onAchievements} activeOpacity={0.8}>
          <Text style={{ fontSize: 22 }}>🏅</Text>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.achieveBtnTitle}>Achievements</Text>
            <Text style={styles.achieveBtnSub}>{unlockedCount} of {ACHIEVEMENTS.length} unlocked</Text>
          </View>
          <Text style={styles.langArrowText}>→</Text>
        </TouchableOpacity>

        {/* Battle button */}
        <TouchableOpacity
          style={[styles.achieveBtn, { marginTop: 10 }, IS_DEMO && { opacity: 0.5 }]}
          onPress={onBattle}
          disabled={IS_DEMO}
          activeOpacity={0.8}
        >
          <Text style={{ fontSize: 22 }}>{IS_DEMO ? "🔒" : "⚔️"}</Text>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.achieveBtnTitle}>Battle Mode</Text>
            <Text style={styles.achieveBtnSub}>{IS_DEMO ? "Full version" : "Race a friend to the finish"}</Text>
          </View>
          <Text style={styles.langArrowText}>{IS_DEMO ? "🔒" : "→"}</Text>
        </TouchableOpacity>

        {/* Language cards */}
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={styles.sectionLabel}>CHOOSE A LANGUAGE</Text>
          {LANGS.map((lang) => (
            <TouchableOpacity key={lang.id} style={styles.langCard} onPress={() => onSelect(lang)} activeOpacity={0.8}>
              <View style={[styles.langIcon, { backgroundColor: lang.pale }]}>
                <Text style={{ fontSize: 30 }}>{lang.emoji}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 3 }}>
                  <Text style={styles.langName}>{lang.name}</Text>
                  <Text style={styles.langNative}>{lang.native}</Text>
                </View>
                <Text style={styles.langDesc}>{lang.desc}</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
                  <View style={{ flex: 1, height: 5, backgroundColor: "#E5E5E5", borderRadius: 3, overflow: "hidden" }}>
                    <View style={{
                      height: "100%", backgroundColor: lang.color,
                      width: `${Math.min(100, (stats[lang.id + "_xp"] || 0) / 2)}%`,
                      borderRadius: 3,
                    }} />
                  </View>
                  <Text style={[styles.langXP, { color: lang.color }]}>{stats[lang.id + "_xp"] || 0} XP</Text>
                </View>
              </View>
              <TouchableOpacity
                style={[styles.langAlphaBtn, { backgroundColor: lang.pale }]}
                onPress={(e) => { e.stopPropagation?.(); onAlphabet(lang); }}
                activeOpacity={0.7}
                accessibilityLabel={`${lang.name} alphabet`}
              >
                <Text style={styles.langAlphaBtnText}>🔤</Text>
              </TouchableOpacity>
              <View style={[styles.langArrow, { backgroundColor: lang.pale }]}>
                <Text style={[styles.langArrowText, { color: lang.color }]}>→</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.footer}>{IS_DEMO ? "Demo Edition · Offline starter lessons" : "Powered by AI · Fresh content each lesson"}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ─── App Root ──────────────────────────────────────────────────────────── */
export default function App() {
  const [fontsLoaded] = useFonts({
    NotoSansSogdian: require("./assets/fonts/NotoSansSogdian-Regular.ttf"),
    NotoSansOldUyghur: require("./assets/fonts/NotoSansOldUyghur-Regular.ttf"),
    NotoSansRunic: require("./assets/fonts/NotoSansRunic-Regular.ttf"),
    NotoSansSyriac: require("./assets/fonts/NotoSansSyriac-Regular.ttf"),
    NotoSansHebrew: require("./assets/fonts/NotoSansHebrew-Regular.ttf"),
    NotoSansArabic: require("./assets/fonts/NotoSansArabic-Regular.ttf"),
    NotoSansArmenian: require("./assets/fonts/NotoSansArmenian-Regular.ttf"),
    NotoSans: require("./assets/fonts/NotoSans-Regular.ttf"),
  });

  const [screen, setScreen] = useState("home");
  const [activeLang, setActiveLang] = useState(null);
  const [activeTopic, setActiveTopic] = useState(null);
  const [activeLetterIndex, setActiveLetterIndex] = useState(0);
  const [exercises, setExercises] = useState([]);
  const [error, setError] = useState(null);
  const [stats, setStatsState] = useState({ streak: 0, totalXP: 0, lessons: 0, perfectLessons: 0, lastActiveDate: null });
  const [resultData, setResultData] = useState(null);
  const [availableTtsLocales, setAvailableTtsLocales] = useState(new Set());

  // ── Profile state ────────────────────────────────────────────────────────
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [profileBootstrapped, setProfileBootstrapped] = useState(false);
  const [showProfilePicker, setShowProfilePicker] = useState(false);
  const [showProfileCreate, setShowProfileCreate] = useState(false);
  const [editingProfile, setEditingProfile] = useState(null);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;

  // setStats wrapper: updates in-memory state and persists to active profile
  const setStats = useCallback((newStats) => {
    setStatsState(newStats);
    if (activeProfileId) {
      updateProfileAtomic(activeProfileId, { stats: newStats }).catch((err) =>
        console.warn("[profiles] persist stats failed:", err)
      );
      setProfiles((prev) =>
        prev.map((p) => p.id === activeProfileId ? { ...p, stats: { ...newStats } } : p)
      );
    }
  }, [activeProfileId]);
  const prefetchedLesson = useRef(null);
  const themePlayer = useAudioPlayer(require("./assets/prince_of_persia.mp3"));
  // Music starts off; the header button toggles it. The ref lets resumeTheme honor the choice.
  const [musicOn, setMusicOn] = useState(false);
  const musicOnRef = useRef(false);

  useEffect(() => {
    try {
      themePlayer.loop = true;
      themePlayer.volume = 0.5;
    } catch (_) {}
  }, []);

  // Android TTS engine initialises asynchronously — retry until voices populate
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
      if (cancelled) return;
      if (voices.length > 0) {
        const locales = new Set(voices.map(v => v.language?.split("-")[0].toLowerCase()).filter(Boolean));
        setAvailableTtsLocales(locales);
      } else {
        setTimeout(check, 1500);
      }
    };
    check();
    return () => { cancelled = true; };
  }, []);

  // ── Profile bootstrap ────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadProfiles();
        if (cancelled) return;
        setProfiles(stored);
        if (stored.length > 0) {
          const savedId = await loadActiveId();
          const exists = stored.find((p) => p.id === savedId) || stored[0];
          if (!cancelled) {
            setActiveProfileId(exists.id);
            setStatsState(exists.stats || { streak: 0, totalXP: 0, lessons: 0, perfectLessons: 0, lastActiveDate: null });
          }
        }
      } catch (err) {
        console.warn("[profiles] bootstrap failed:", err);
      } finally {
        if (!cancelled) setProfileBootstrapped(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Profile actions ──────────────────────────────────────────────────────
  const handleSelectProfile = async (id) => {
    const p = profiles.find((x) => x.id === id);
    setActiveProfileId(id);
    setStatsState(p?.stats || { streak: 0, totalXP: 0, lessons: 0, perfectLessons: 0, lastActiveDate: null });
    await saveActiveId(id);
    setShowProfilePicker(false);
  };

  const handleCreateProfile = () => {
    setShowProfilePicker(false);
    setEditingProfile(null);
    setShowProfileCreate(true);
  };

  const handleEditProfile = (profile) => {
    setShowProfilePicker(false);
    setEditingProfile(profile);
    setShowProfileCreate(true);
  };

  const handleProfileCreated = async (profile) => {
    const fresh = await loadProfiles();
    setProfiles(fresh);
    if (!editingProfile) {
      setActiveProfileId(profile.id);
      await saveActiveId(profile.id);
      setStatsState(profile.stats);
    } else if (profile.id === activeProfileId) {
      setStatsState(profile.stats);
    }
    setEditingProfile(null);
    setShowProfileCreate(false);
  };

  const handleRestoreProfile = async (profileId, syncToken) => {
    if (IS_DEMO) return false;
    const data = await pullProfile(profileId, syncToken);
    if (!data) return false;
    const restored = await upsertProfileFromBackup(profileId, syncToken, data);
    const fresh = await loadProfiles();
    setProfiles(fresh);
    setActiveProfileId(restored.id);
    setStatsState(restored.stats || { streak: 0, totalXP: 0, lessons: 0, perfectLessons: 0, lastActiveDate: null });
    await saveActiveId(restored.id);
    return true;
  };

  const handleDeleteProfile = async (id) => {
    const fresh = await deleteProfileStore(id);
    setProfiles(fresh);
    if (activeProfileId === id) {
      const next = fresh[0]?.id ?? null;
      setActiveProfileId(next);
      await saveActiveId(next);
      const nextProfile = fresh.find((p) => p.id === next);
      setStatsState(nextProfile?.stats || { streak: 0, totalXP: 0, lessons: 0, perfectLessons: 0, lastActiveDate: null });
      if (!next) setProfileBootstrapped(true); // stay on picker
    }
  };

  const triggerPrefetch = (langId, topicId) => {
    fetchLesson(langId, topicId, getPersonalization(activeProfile, langId))
      .then(exs => { prefetchedLesson.current = { langId, topicId, exs }; })
      .catch(() => {});
  };

  const stopTheme = () => { try { themePlayer.pause(); } catch (_) {} };
  const resumeTheme = () => { if (!musicOnRef.current) return; try { themePlayer.play(); } catch (_) {} };
  const toggleMusic = () => {
    const next = !musicOnRef.current;
    musicOnRef.current = next;
    setMusicOn(next);
    try { next ? themePlayer.play() : themePlayer.pause(); } catch (_) {}
  };

  const startLesson = async (lang, topicId) => {
    stopTheme();
    setActiveLang(lang); setActiveTopic(topicId); setError(null);
    const cached = prefetchedLesson.current;
    if (cached && cached.langId === lang.id && cached.topicId === topicId) {
      prefetchedLesson.current = null;
      setExercises(cached.exs);
      setScreen("lesson");
      triggerPrefetch(lang.id, topicId);
      return;
    }
    setScreen("loading");
    try {
      const exs = await fetchLesson(lang.id, topicId, getPersonalization(activeProfile, lang.id));
      if (!Array.isArray(exs) || exs.length === 0) throw new Error("empty");
      setExercises(exs);
      setScreen("lesson");
      triggerPrefetch(lang.id, topicId);
    } catch (e) {
      setError(e.message || "Unknown error. Check Expo logs for details.");
      setScreen("home");
    }
  };

  // Shared by solo lessons and battle matches: updates XP/streak/achievements and
  // persists to the active profile. Returns the newly-unlocked achievements.
  const applyProgress = useCallback(({ xp, isPerfect, langId, topicId, answers }) => {
    const { streak, lastActiveDate } = bumpStreak(stats.streak, stats.lastActiveDate);
    const newStats = {
      ...stats,
      totalXP: stats.totalXP + xp,
      lessons: stats.lessons + 1,
      perfectLessons: stats.perfectLessons + (isPerfect ? 1 : 0),
      streak,
      lastActiveDate,
      [langId + "_xp"]: (stats[langId + "_xp"] || 0) + xp,
    };
    const prevUnlocked = new Set(ACHIEVEMENTS.filter(a => a.check(stats)).map(a => a.id));
    const newAchievements = ACHIEVEMENTS.filter(a => a.check(newStats) && !prevUnlocked.has(a.id));
    const newAchievementIds = [
      ...(activeProfile?.achievements || []),
      ...newAchievements.map(a => a.id),
    ];
    // Weak-spot / difficulty tracking (see assets/lib/learning.js) — only
    // meaningful when we know which topic was played and have answer-level data.
    const learningPatch = (topicId && answers && activeProfile)
      ? recordAnswers(activeProfile, { langId, topicId, answers })
      : null;
    // Update UI state immediately
    setStatsState(newStats);
    setProfiles((prev) =>
      prev.map((p) => p.id === activeProfileId
        ? { ...p, stats: { ...newStats }, achievements: newAchievementIds, ...(learningPatch || {}) }
        : p)
    );
    // Single atomic write — avoids the race between a stats write and an
    // achievements write each loading the same stale snapshot and clobbering
    // each other (always fires on first lesson which unlocks "First Steps").
    if (activeProfileId) {
      updateProfileAtomic(activeProfileId, {
        stats: newStats,
        achievements: newAchievementIds,
        ...(learningPatch || {}),
      }).then((saved) => { if (saved && !IS_DEMO) pushProfile(saved); })
        .catch((err) => console.warn("[profiles] persist failed:", err));
    }
    return newAchievements;
  }, [stats, activeProfileId, activeProfile]);

  const handleLessonComplete = useCallback(({ correctCount, xp, isPerfect, topicId, answers }) => {
    const newAchievements = applyProgress({ xp, isPerfect, langId: activeLang.id, topicId, answers });
    setResultData({ correctCount, total: exercises.length, xpEarned: xp, newAchievements });
    setScreen("result");
  }, [applyProgress, activeLang, exercises]);

  const handleBattleXpEarned = useCallback(({ xp, isPerfect, langId }) => {
    if (langId) applyProgress({ xp, isPerfect, langId });
  }, [applyProgress]);

  if (!fontsLoaded) return null;

  // Show profile picker until bootstrapped and a profile is active
  if (!profileBootstrapped) return null;
  if (profileBootstrapped && !activeProfileId) {
    if (showProfileCreate) {
      return (
        <SafeAreaProvider>
          <ProfileCreateScreen
            initial={editingProfile}
            onCreated={handleProfileCreated}
            onCancel={() => { setShowProfileCreate(false); setEditingProfile(null); }}
          />
        </SafeAreaProvider>
      );
    }
    return (
      <SafeAreaProvider>
        <ProfileSelectScreen
          profiles={profiles}
          activeId={activeProfileId}
          onSelectProfile={handleSelectProfile}
          onCreateNew={handleCreateProfile}
          onDeleteProfile={handleDeleteProfile}
          onEditProfile={handleEditProfile}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {showProfileCreate && (
          <ProfileCreateScreen
            initial={editingProfile}
            onCreated={handleProfileCreated}
            onCancel={() => { setShowProfileCreate(false); setEditingProfile(null); }}
          />
        )}
        {showProfilePicker && !showProfileCreate && (
          <ProfileSwitcherModal
            visible={showProfilePicker}
            profiles={profiles}
            activeId={activeProfileId}
            onClose={() => setShowProfilePicker(false)}
            onSwitch={handleSelectProfile}
            onAddNew={handleCreateProfile}
            onDelete={handleDeleteProfile}
            onEdit={handleEditProfile}
            onRestore={handleRestoreProfile}
          />
        )}
        {screen === "home" && !showProfileCreate && (
          <HomeScreen
            musicOn={musicOn}
            onToggleMusic={toggleMusic}
            onSelect={(lang) => { setActiveLang(lang); setScreen("topic"); }}
            onAlphabet={(lang) => { setActiveLang(lang); setScreen("alphabetList"); }}
            stats={stats}
            onAchievements={() => setScreen("achievements")}
            onBattle={() => setScreen("battle")}
            profile={activeProfile}
            onSwitchProfile={() => setShowProfilePicker(true)}
          />
        )}
        {screen === "alphabetList" && activeLang && (
          <AlphabetListScreen
            lang={activeLang}
            onBack={() => setScreen("home")}
            onSelectLetter={(i) => { setActiveLetterIndex(i); setScreen("alphabetLetter"); }}
          />
        )}
        {screen === "alphabetLetter" && activeLang && (
          <AlphabetLetterScreen
            lang={activeLang}
            letterIndex={activeLetterIndex}
            onBack={() => setScreen("alphabetList")}
            onNext={() => setActiveLetterIndex((i) => Math.min(i + 1, (ALPHABETS[activeLang.id]?.length || 1) - 1))}
            onPrev={() => setActiveLetterIndex((i) => Math.max(i - 1, 0))}
          />
        )}
        {screen === "battle" && (
          <BattleScreen
            profile={activeProfile}
            stopTheme={stopTheme}
            resumeTheme={resumeTheme}
            availableTtsLocales={availableTtsLocales}
            onXpEarned={handleBattleXpEarned}
            onExit={() => { setScreen("home"); resumeTheme(); }}
          />
        )}
        {screen === "topic" && activeLang && (
          <TopicScreen lang={activeLang} onSelect={(topicId) => startLesson(activeLang, topicId)}
            onBack={() => setScreen("home")} />
        )}
        {screen === "achievements" && (
          <AchievementsScreen stats={stats} onBack={() => setScreen("home")} />
        )}
        {screen === "loading" && activeLang && <LoadingScreen lang={activeLang} topic={activeTopic} />}
        {screen === "lesson" && activeLang && exercises.length > 0 && (
          <LessonScreen lang={activeLang} topicId={activeTopic} exercises={exercises}
            onComplete={handleLessonComplete} onQuit={() => { setScreen("home"); resumeTheme(); }}
            availableTtsLocales={availableTtsLocales} />
        )}
        {screen === "result" && activeLang && resultData && (
          <ResultScreen
            lang={activeLang}
            correct={resultData.correctCount}
            total={resultData.total}
            xpEarned={resultData.xpEarned}
            newAchievements={resultData.newAchievements}
            onRetry={() => startLesson(activeLang, activeTopic)}
            onHome={() => { setScreen("home"); resumeTheme(); }}
          />
        )}
      </View>
    </SafeAreaProvider>
  );
}

/* ─── Styles ────────────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  lessonScreen: { flex: 1, backgroundColor: "#fff" },
  topBar: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, paddingTop: 8 },
  quitBtn: { padding: 8 },
  quitBtnText: { fontSize: 18, color: "#AFAFAF", fontWeight: "800" },
  exerciseLabel: { fontSize: 20, fontWeight: "800", color: "#3C3C3C", paddingHorizontal: 20, marginBottom: 20 },

  exerciseContainer: { paddingHorizontal: 20, gap: 16 },
  promptCard: { borderRadius: 20, padding: 28, alignItems: "center", borderWidth: 2 },
  promptWord: { fontWeight: "900", color: "#3C3C3C", textAlign: "center" },
  promptRomanized: { fontSize: 15, color: "#AFAFAF", marginTop: 6, fontStyle: "italic" },

  optionBtn: { padding: 16, borderRadius: 16, borderWidth: 2, borderColor: "#E5E5E5", backgroundColor: "#fff" },
  optionCorrect: { borderColor: "#58CC02", backgroundColor: "#D7FFB8" },
  optionWrong: { borderColor: "#FF4B4B", backgroundColor: "#FFD0D0" },
  optionText: { fontSize: 16, fontWeight: "700", color: "#3C3C3C" },

  fillText: { fontSize: 20, fontWeight: "700", color: "#3C3C3C", textAlign: "center", lineHeight: 34 },
  fillBlank: { fontWeight: "900", textDecorationLine: "underline" },

  matchTile: { padding: 14, borderRadius: 14, borderWidth: 2, borderColor: "#E5E5E5", backgroundColor: "#fff", alignItems: "center" },
  matchText: { fontSize: 14, fontWeight: "700", color: "#3C3C3C", textAlign: "center" },
  matchMatched: { borderColor: "#E5E5E5", backgroundColor: "#F7F7F7", opacity: 0.4 },
  matchWrong: { borderColor: "#FF4B4B", backgroundColor: "#FFD0D0" },

  // Word arrange
  arrangeEnglish: { fontSize: 22, fontWeight: "800", color: "#3C3C3C", textAlign: "center", marginBottom: 6 },
  arrangeHint: { fontSize: 13, color: "#AFAFAF", fontWeight: "600", textAlign: "center", marginTop: 4 },
  arrangeZone: {
    minHeight: 64, borderRadius: 16, borderWidth: 2, borderColor: "#E5E5E5",
    backgroundColor: "#FAFAFA", padding: 12, justifyContent: "center",
  },
  arrangeCorrect: { borderColor: "#58CC02", backgroundColor: "#D7FFB8" },
  arrangeWrong: { borderColor: "#FF4B4B", backgroundColor: "#FFD0D0" },
  arrangePlaceholder: { color: "#AFAFAF", fontWeight: "600", textAlign: "center" },
  wordChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  wordChipText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  wordBankChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12,
    borderWidth: 2, borderColor: "#E5E5E5", backgroundColor: "#fff",
    borderBottomWidth: 3, borderBottomColor: "#E5E5E5",
  },
  wordBankChipText: { color: "#3C3C3C", fontWeight: "700", fontSize: 15 },
  submitBtn: { padding: 14, borderRadius: 14, alignItems: "center", borderBottomWidth: 4, marginTop: 4 },
  submitBtnText: { color: "#fff", fontSize: 16, fontWeight: "900", letterSpacing: 0.5 },

  feedbackBar: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    padding: 20,
    borderTopWidth: 4,
  },
  feedbackTitle: { fontSize: 18, fontWeight: "900" },
  feedbackAnswer: { fontSize: 16, fontWeight: "700", color: "#3C3C3C", marginTop: 2 },
  funFact: { fontSize: 13, color: "#3C3C3C", opacity: 0.75, marginBottom: 12, lineHeight: 18, textAlign: "left", writingDirection: "ltr" },
  continueBtn: { padding: 16, borderRadius: 16, alignItems: "center", borderBottomWidth: 4 },
  continueBtnText: { color: "#fff", fontSize: 17, fontWeight: "900", letterSpacing: 0.5 },

  resultScreen: { flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", padding: 24, gap: 20 },
  resultTitle: { fontSize: 32, fontWeight: "900", color: "#3C3C3C", marginTop: 8 },
  resultSubtitle: { fontSize: 16, color: "#AFAFAF", fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 12 },
  statCard: { flex: 1, backgroundColor: "#F7F7F7", borderRadius: 16, padding: 16, alignItems: "center", borderWidth: 2, borderColor: "#E5E5E5" },
  statValue: { fontSize: 22, fontWeight: "900", marginTop: 4 },
  statLabel: { fontSize: 11, fontWeight: "700", color: "#AFAFAF", marginTop: 2 },
  primaryBtn: { padding: 16, borderRadius: 16, alignItems: "center", borderBottomWidth: 4 },
  primaryBtnText: { color: "#fff", fontSize: 17, fontWeight: "900" },
  secondaryBtn: { padding: 16, borderRadius: 16, alignItems: "center", borderWidth: 2, borderColor: "#E5E5E5", borderBottomWidth: 4, borderBottomColor: "#E5E5E5" },
  secondaryBtnText: { color: "#AFAFAF", fontSize: 17, fontWeight: "900" },

  achievementUnlock: { width: "100%", backgroundColor: "#FFF8E1", borderRadius: 16, padding: 16, borderWidth: 2, borderColor: "#FFD700" },
  achievementUnlockTitle: { fontSize: 15, fontWeight: "900", color: "#856300", marginBottom: 10 },
  achievementRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  achievementName: { fontSize: 14, fontWeight: "800", color: "#3C3C3C" },
  achievementDesc: { fontSize: 12, color: "#AFAFAF", fontWeight: "600" },

  loadingScreen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingTitle: { fontSize: 22, fontWeight: "900", color: "#3C3C3C" },
  loadingSubtitle: { fontSize: 16, fontWeight: "700" },
  loadingTopic: { fontSize: 14, color: "#AFAFAF", fontWeight: "700" },

  homeHeader: { backgroundColor: "#58CC02", padding: 28, paddingTop: 20, alignItems: "center" },
  reloadBtn: { position: "absolute", top: 14, right: 14, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.15)", alignItems: "center", justifyContent: "center" },
  reloadBtnText: { color: "#fff", fontSize: 22, lineHeight: 24 },
  homeHeaderEyebrow: { color: "rgba(255,255,255,0.8)", fontWeight: "900", letterSpacing: 2, fontSize: 12, marginBottom: 6 },
  homeTitle: { color: "#fff", fontSize: 34, fontWeight: "900", letterSpacing: -0.5 },
  homeSubtitle: { color: "rgba(255,255,255,0.8)", fontWeight: "700", marginTop: 4, fontSize: 14 },
  profilePill: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.18)", borderRadius: 20,
    paddingVertical: 6, paddingHorizontal: 10, marginTop: 12, gap: 7,
  },
  profilePillAvatar: {
    width: 28, height: 28, borderRadius: 14,
    justifyContent: "center", alignItems: "center",
  },
  profilePillEmoji: { fontSize: 16 },
  profilePillName: { color: "#fff", fontWeight: "800", fontSize: 14 },
  profilePillChevron: { color: "rgba(255,255,255,0.7)", fontSize: 14, fontWeight: "700" },
  statsBar: { flexDirection: "row", padding: 16, borderBottomWidth: 2, borderBottomColor: "#E5E5E5" },
  statBarValue: { fontSize: 18, fontWeight: "900", color: "#3C3C3C" },
  statBarLabel: { fontSize: 11, fontWeight: "700", color: "#AFAFAF" },

  tipCard: { margin: 16, marginTop: 14, backgroundColor: "#FFFBEA", borderRadius: 16, padding: 16, borderWidth: 2, borderColor: "#FFE066" },
  tipLabel: { fontSize: 10, fontWeight: "900", color: "#C8960C", letterSpacing: 1.5, marginBottom: 8 },
  tipText: { fontSize: 13, color: "#5C4A00", lineHeight: 20, fontWeight: "600", flex: 1 },

  achieveBtn: { marginHorizontal: 16, marginBottom: 4, flexDirection: "row", alignItems: "center", backgroundColor: "#F7F7F7", borderRadius: 16, padding: 16, borderWidth: 2, borderColor: "#E5E5E5" },
  achieveBtnTitle: { fontSize: 16, fontWeight: "800", color: "#3C3C3C" },
  achieveBtnSub: { fontSize: 12, color: "#AFAFAF", fontWeight: "600", marginTop: 2 },

  sectionLabel: { fontSize: 13, fontWeight: "800", color: "#AFAFAF", letterSpacing: 1, marginBottom: 4 },
  langCard: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#fff", borderWidth: 2, borderColor: "#E5E5E5", borderBottomWidth: 4, borderBottomColor: "#E5E5E5", borderRadius: 20, padding: 18 },
  langIcon: { width: 60, height: 60, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  langName: { fontSize: 18, fontWeight: "900", color: "#3C3C3C" },
  langNative: { fontSize: 13, color: "#AFAFAF", fontWeight: "700" },
  langDesc: { fontSize: 12, color: "#AFAFAF", fontWeight: "700" },
  langXP: { fontSize: 12, fontWeight: "800" },
  langArrow: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  langArrowText: { fontSize: 18, fontWeight: "900", color: "#AFAFAF" },
  footer: { textAlign: "center", padding: 20, color: "#AFAFAF", fontSize: 11, fontWeight: "700" },

  // Topic screen
  topicHeader: { flexDirection: "row", alignItems: "center", padding: 16, paddingTop: 12 },
  topicHeaderTitle: { fontSize: 20, fontWeight: "900", color: "#fff" },
  topicHeaderSub: { fontSize: 13, color: "rgba(255,255,255,0.8)", fontWeight: "600" },
  topicCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderWidth: 2, borderColor: "#E5E5E5", borderBottomWidth: 4, borderBottomColor: "#E5E5E5", borderRadius: 16, padding: 16 },
  topicCardRandom: { flexDirection: "row", alignItems: "center", backgroundColor: "#F7F7F7", borderWidth: 2, borderColor: "#E5E5E5", borderBottomWidth: 4, borderBottomColor: "#E5E5E5", borderRadius: 16, padding: 16 },
  topicCardName: { fontSize: 16, fontWeight: "800", color: "#3C3C3C" },
  topicCardDesc: { fontSize: 12, color: "#AFAFAF", fontWeight: "600", marginTop: 2 },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  backBtnText: { fontSize: 22, fontWeight: "800", color: "#fff" },

  // Achievements screen
  achieveHeader: { flexDirection: "row", alignItems: "center", padding: 16, paddingTop: 12, borderBottomWidth: 2, borderBottomColor: "#E5E5E5" },
  achieveHeaderTitle: { flex: 1, fontSize: 20, fontWeight: "900", color: "#3C3C3C", textAlign: "center" },
  achieveHeaderCount: { fontSize: 14, fontWeight: "800", color: "#AFAFAF" },
  achieveSectionLabel: { fontSize: 11, fontWeight: "900", color: "#AFAFAF", letterSpacing: 1.5, marginBottom: 10 },
  achieveCard: { flexDirection: "row", alignItems: "center", borderRadius: 16, padding: 14, borderWidth: 2 },
  achieveCardUnlocked: { backgroundColor: "#F0FDE8", borderColor: "#58CC02" },
  achieveCardLocked: { backgroundColor: "#F7F7F7", borderColor: "#E5E5E5" },
  achieveCardName: { fontSize: 15, fontWeight: "800", color: "#3C3C3C" },
  achieveCardDesc: { fontSize: 12, color: "#AFAFAF", fontWeight: "600", marginTop: 2 },

  errorBanner: {
    position: "absolute", top: 50, left: 20, right: 20, zIndex: 999,
    backgroundColor: "#FFD0D0", borderWidth: 2, borderColor: "#FF4B4B",
    borderRadius: 12, padding: 12,
  },
  errorText: { color: "#8B0000", fontWeight: "700", textAlign: "center", fontSize: 13 },

  speakBtn: { position: "absolute", top: 10, right: 10, padding: 6 },
  speakBtnText: { fontSize: 22 },

  // Battle screen
  choiceChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, borderWidth: 2, borderColor: "#E5E5E5", backgroundColor: "#fff" },
  choiceChipText: { fontSize: 13, fontWeight: "800", color: "#3C3C3C" },
  modeTab: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 2, borderColor: "#E5E5E5", backgroundColor: "#fff", alignItems: "center" },
  modeTabActive: { backgroundColor: "#3C3C3C", borderColor: "#3C3C3C" },
  modeTabText: { fontSize: 14, fontWeight: "800", color: "#3C3C3C" },
  modeTabTextActive: { color: "#fff" },
  codeInput: {
    borderWidth: 2, borderColor: "#E5E5E5", borderRadius: 16, padding: 16,
    fontSize: 24, fontWeight: "900", letterSpacing: 4, textAlign: "center", color: "#3C3C3C",
  },
  codeDisplay: { alignItems: "center", backgroundColor: "#F7F7F7", borderRadius: 20, borderWidth: 2, borderColor: "#E5E5E5", padding: 20, paddingHorizontal: 32 },
  codeDisplayLabel: { fontSize: 11, fontWeight: "900", color: "#AFAFAF", letterSpacing: 1.5, marginBottom: 6 },
  codeDisplayText: { fontSize: 36, fontWeight: "900", color: "#3C3C3C", letterSpacing: 6 },

  /* Alphabet */
  langAlphaBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  langAlphaBtnText: { fontSize: 17 },
  letterTile: {
    width: 82, height: 82, borderRadius: 16, borderWidth: 2,
    alignItems: "center", justifyContent: "center", gap: 2,
  },
  letterTileGlyph: { fontSize: 28, fontWeight: "800" },
  letterTileName: { fontSize: 11, color: "#6B7280", fontWeight: "700" },
  letterBigGlyph: { fontSize: 64, fontWeight: "800" },
  alphaInfoRow: {
    backgroundColor: "#F7F7F7", borderRadius: 14, borderWidth: 1, borderColor: "#E5E5E5",
    padding: 14,
  },
  alphaInfoLabel: { fontSize: 11, fontWeight: "900", color: "#AFAFAF", letterSpacing: 1, marginBottom: 4 },
  alphaInfoText: { fontSize: 15, color: "#3C3C3C", fontWeight: "600" },
  tracingBox: {
    backgroundColor: "#FAFAFA", borderRadius: 20, borderWidth: 2, borderColor: "#E5E5E5",
    alignItems: "center", justifyContent: "center", overflow: "hidden",
  },
  tracingGuide: { fontWeight: "800", textAlign: "center" },
  tracingHint: { fontSize: 12, color: "#AFAFAF", fontWeight: "600", marginTop: 10, textAlign: "center" },
  btn: { borderRadius: 14, paddingVertical: 14, alignItems: "center" },
  btnText: { fontSize: 15, fontWeight: "800" },
  btnSecondary: { borderRadius: 14, paddingVertical: 14, alignItems: "center", backgroundColor: "#F7F7F7", borderWidth: 2, borderColor: "#E5E5E5" },
  btnSecondaryText: { fontSize: 15, fontWeight: "800", color: "#6B7280" },
});

