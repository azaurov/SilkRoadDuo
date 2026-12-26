// Aramaic and Sogdian have no Azure voice, so their romanized text is rewritten into a related
// script and read by a Hebrew, Farsi or Greek voice. Only the voice sees the rewritten text.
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

// Scholarly letters the AI sometimes writes, folded to ones the tables know.
const FOLD = {
  "â": "ā", "ê": "ē", "î": "ī", "ô": "ō", "û": "ū", "ə": "e", "ḫ": "kh", "ẖ": "kh", "ḵ": "kh",
  "ʕ": "ʿ", "ʔ": "ʾ", "ă": "a", "ĕ": "e", "ŏ": "o", "ǝ": "e", "ħ": "ḥ", "ɣ": "γ", "ḍ": "d", "ḇ": "v", "ḡ": "gh", "ḏ": "dh", "ṯ": "th", "ʷ": "w", "ʰ": "",
};

function eachWord(text, convert) {
  // Drop sentence punctuation and unify apostrophe variants before converting.
  const clean = text.normalize("NFC").toLowerCase().replace(/[.,!?;:…"“”()]/g, " ").replace(/[’‘ʼ]/g, "'")
    .replace(/./gu, (c) => FOLD[c] ?? c)
    .replace(/p\u0304/g, "p"); // p with macron has no single code point
  const words = clean.split(/[\s\-]+/).filter(Boolean).map(convert);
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
  "ʾ": "α", "'": "α", "ʿ": "", "β": "β", "γ": "γ", "δ": "δ", "θ": "θ", x: "χ", h: "χ", "ḥ": "χ", w: "ου", y: "ι", z: "ζ",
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
  "ʾ": "ا", "'": "ا", "ʿ": "ع", "β": "و", "γ": "غ", "δ": "ذ", "θ": "ث", x: "خ", h: "ه", "ḥ": "ح", w: "و", y: "ی", z: "ز",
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

// Hebrew for Aramaic; for Sogdian, Farsi if the word has sh/zh/ch/j sounds, else Greek.
export function convert(lang, text) {
  // The letter name "waw" is said as in Persian; letter-by-letter conversion would not give that.
  if (lang === "sogdian" && text.trim().toLowerCase() === "waw") return { ...VOICES.fa, spoken: "واو" };
  let voice = null;
  if (lang === "aramaic") voice = "he";
  else if (lang === "sogdian") voice = /sh|[šžčǰcj]/i.test(text) ? "fa" : "el";
  if (!voice) return null;
  const to = { he: aramaicToHebrew, el: sogdianToGreek, fa: sogdianToPersian }[voice];
  const spoken = to(text);
  return spoken ? { ...VOICES[voice], spoken } : null;
}
