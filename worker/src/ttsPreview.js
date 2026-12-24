// TRIAL route, not used by the app. Aramaic and Sogdian have no Azure voice, so their romanized text
// is rewritten into a related script and read by a Hebrew, Greek or Farsi voice. Azure only.
//   GET /tts-preview                              listening page
//   GET /tts-preview?lang=sogdian&text=βγ&voice=el  one clip (voice: he | el | fa, default auto)
import { azureTts } from "./tts.js";

export const VOICES = {
  he: { locale: "he-IL", voice: "he-IL-AvriNeural" },
  el: { locale: "el-GR", voice: "el-GR-NestorasNeural" },
  fa: { locale: "fa-IR", voice: "fa-IR-FaridNeural" },
};

// Splits a word into known units, longest first. Returns null if any character is unknown.
function tokenize(word, table) {
  const out = [];
  for (let i = 0; i < word.length; ) {
    const two = word.slice(i, i + 2);
    const unit = two.length === 2 && two in table ? two : word[i];
    if (!(unit in table)) return null;
    out.push(unit);
    i += unit.length;
  }
  return out;
}

function eachWord(text, convert) {
  const words = text.normalize("NFC").toLowerCase().split(/[\s\-]+/).filter(Boolean).map(convert);
  return words.length && words.every(Boolean) ? words.join(" ") : null;
}

/* Aramaic -> pointed Hebrew */
const HE_CONSONANTS = {
  sh: "שׁ", kh: "כ", gh: "ג", th: "ת", dh: "ד", bh: "ב", ph: "פ",
  "ʾ": "א", "'": "א", b: "בּ", v: "ב", g: "ג", d: "ד", h: "ה", w: "ו", z: "ז", "ḥ": "ח", "ṭ": "ט", y: "י",
  k: "כּ", l: "ל", m: "מ", n: "נ", s: "ס", "ʿ": "ע", p: "פּ", f: "פ", "ṣ": "צ", q: "ק", r: "ר", "š": "שׁ", t: "ת",
};
const HE_VOWELS = { a: "\u05B7", e: "\u05B6", i: "\u05B4י", o: "וֹ", u: "וּ", "ā": "\u05B8", "ē": "\u05B5", "ī": "\u05B4י", "ō": "וֹ", "ū": "וּ" };
const HE_FINALS = { "כ": "ך", "מ": "ם", "נ": "ן", "פ": "ף", "צ": "ץ" };
const SHEVA = "\u05B0";

export function aramaicToHebrew(text) {
  return eachWord(text, (word) => {
    const units = tokenize(word, { ...HE_CONSONANTS, ...HE_VOWELS });
    if (!units) return null;
    let out = "";
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const next = units[i + 1];
      const last = i === units.length - 1;
      if (u in HE_VOWELS) {
        if (i === 0 || units[i - 1] in HE_VOWELS) out += "א"; // a vowel needs a carrier letter
        // Final -a is written qamats + alef, as in Aramaic "malka".
        out += last && u === "a" ? "\u05B8א" : HE_VOWELS[u];
        continue;
      }
      if (next === u) continue; // doubled consonant: write it once
      let c = HE_CONSONANTS[u];
      if (last && i > 0 && c[0] in HE_FINALS) c = HE_FINALS[c[0]] + c.slice(1);
      out += c;
      if (!last && !(next in HE_VOWELS)) out += SHEVA;
    }
    return out;
  });
}

/* Sogdian -> Greek. Greek has no sh/zh/ch, so those are approximated by s/z/ts. */
const GREEK = {
  th: "θ", dh: "δ", kh: "χ", ph: "φ", sh: "σ",
  "ʾ": "α", "ʿ": "", "β": "β", "γ": "γ", "δ": "δ", "θ": "θ", x: "χ", h: "χ", "ḥ": "χ", w: "ου", y: "ι", z: "ζ",
  "ž": "ζ", k: "κ", q: "κ", l: "λ", m: "μ", n: "ν", s: "σ", "š": "σ", p: "π", f: "φ", b: "μπ", d: "ντ", g: "γκ",
  c: "τσ", "č": "τσ", j: "τζ", "ǰ": "τζ", r: "ρ", t: "τ", v: "β",
  a: "α", "ā": "α", e: "ε", "ē": "ε", i: "ι", "ī": "ι", o: "ο", "ō": "ο", u: "ου", "ū": "ου",
};

export function sogdianToGreek(text) {
  return eachWord(text, (word) => {
    const units = tokenize(word, GREEK);
    return units && units.map((u) => GREEK[u]).join("").replace(/σ$/, "ς");
  });
}

/* Sogdian -> Persian script */
const PERSIAN = {
  th: "ث", dh: "ذ", kh: "خ", ph: "ف", sh: "ش",
  "ʾ": "ا", "ʿ": "ع", "β": "و", "γ": "غ", "δ": "ذ", "θ": "ث", x: "خ", h: "ه", "ḥ": "ح", w: "و", y: "ی", z: "ز",
  "ž": "ژ", k: "ک", q: "ق", l: "ل", m: "م", n: "ن", s: "س", "š": "ش", p: "پ", f: "ف", b: "ب", d: "د", g: "گ",
  c: "چ", "č": "چ", j: "ج", "ǰ": "ج", r: "ر", t: "ت", v: "و",
  a: "\u064E", "ā": "ا", e: "\u0650", "ē": "ی", i: "\u0650", "ī": "ی", o: "\u064F", "ō": "و", u: "و", "ū": "و",
};
const PERSIAN_INITIAL = { a: "اَ", "ā": "آ", e: "اِ", i: "اِ", "ē": "ای", "ī": "ای", o: "اُ", u: "او", "ō": "او", "ū": "او", "ʾ": "آ" };

export function sogdianToPersian(text) {
  return eachWord(text, (word) => {
    const units = tokenize(word, PERSIAN);
    return units && units.map((u, i) => (i === 0 && PERSIAN_INITIAL[u]) || PERSIAN[u]).join("");
  });
}

// auto: Hebrew for Aramaic; for Sogdian, Farsi if the word has sh/zh/ch/j sounds, else Greek.
export function convert(lang, text, voice = "auto") {
  let pick = voice;
  if (lang === "aramaic") pick = voice === "auto" || voice === "he" ? "he" : null;
  else if (lang === "sogdian") {
    if (voice === "auto") pick = /sh|[šžčǰcj]/i.test(text) ? "fa" : "el";
    else if (voice !== "el" && voice !== "fa") pick = null;
  } else pick = null;
  if (!pick) return null;
  const to = { he: aramaicToHebrew, el: sogdianToGreek, fa: sogdianToPersian }[pick];
  const spoken = to(text);
  return spoken ? { voice: pick, spoken } : null;
}

const SAMPLES = {
  aramaic: ["shlama", "tawdi", "taba", "push bshlama", "malka", "khubba", "sapra taba", "alap", "gamal", "semkat", "ʿe", "shin"],
  sogdian: ["ʾz", "tʾw", "šyr", "nām", "mrty", "znʾkh", "βγ", "xwtʾw", "δyw", "βrʾt", "šyr mrty", "aleph", "daleth"],
};

function page() {
  const rows = Object.entries(SAMPLES).map(([lang, words]) => {
    const voices = lang === "aramaic" ? ["he"] : ["el", "fa"];
    const body = words.map((w) => `<tr><td>${w}</td>${voices.map((v) =>
      `<td><audio controls preload="none" src="/tts-preview?lang=${lang}&voice=${v}&text=${encodeURIComponent(w)}"></audio><br><small dir="auto">${convert(lang, w, v)?.spoken ?? "-"}</small></td>`
    ).join("")}</tr>`).join("");
    const head = voices.map((v) => `<th>${VOICES[v].voice}</th>`).join("");
    return `<h2>${lang}</h2><table><tr><th>word</th>${head}</tr>${body}</table>`;
  }).join("");
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>TTS trial</title><style>body{font:16px sans-serif;margin:16px}td{padding:6px 8px;border-top:1px solid #ddd}audio{width:220px}</style>
<h1>Aramaic and Sogdian voice trial</h1>${rows}`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function handleTtsPreview(request, env, { fetchImpl = fetch } = {}) {
  if (request.method !== "GET") return new Response("GET only", { status: 405 });
  const q = new URL(request.url).searchParams;
  if (!q.has("lang")) return page();
  const text = (q.get("text") || "").trim();
  const result = text && text.length <= 80 ? convert(q.get("lang"), text, q.get("voice") || "auto") : null;
  if (!result) return new Response("cannot convert this text", { status: 400 });
  if (env.TTS_LIMITER) {
    const { success } = await env.TTS_LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
    if (!success) return new Response("too many requests; wait a minute", { status: 429 });
  }
  const bytes = await azureTts(env, VOICES[result.voice], result.spoken, fetchImpl);
  if (!bytes) return new Response("azure tts failed", { status: 502 });
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "public, max-age=3600",
      "X-TTS-Model": VOICES[result.voice].voice,
    },
  });
}
