// Finds lesson bugs a learner would hit. Pure checks, shared by scripts/lesson-tester.mjs and its tests.
// error: the exercise is broken, unanswerable or would crash the app. warn: it works but is degraded.
import { norm } from "./lessonClean.js";

const SCRIPTS = {
  bukharian: /[\u0400-\u04FF]/, farsi: /[\u0600-\u06FF]/, arabic: /[\u0600-\u06FF]/,
  hebrew: /[\u0590-\u05FF]/, armenian: /[\u0530-\u058F]/,
};
// Scripts that must never appear in a romanized field.
const NON_LATIN = /[\u0400-\u04FF\u0530-\u05FF\u0600-\u06FF\u0700-\u074F]/;
const TARGET_IS_CYRILLIC_OK = new Set(["bukharian"]);
const isText = (s) => typeof s === "string" && s.trim() !== "";
const textList = (a, min) => Array.isArray(a) && a.length >= min && a.every(isText);
const unique = (a) => new Set(a.map(norm)).size === a.length;

export function auditExercise(ex, langId) {
  const found = [];
  const error = (msg) => found.push({ severity: "error", msg });
  const warn = (msg) => found.push({ severity: "warn", msg });
  const romanized = (label, value) => {
    if (!TARGET_IS_CYRILLIC_OK.has(langId) && NON_LATIN.test(value)) warn(`${label} should be romanized: "${value}"`);
  };
  if (!ex || typeof ex !== "object") { error("not an object"); return found; }

  if (ex.type === "mcq") {
    if (!isText(ex.word) || !isText(ex.english) || !textList(ex.options, 2)) { error("missing word, english or options"); return found; }
    if (ex.direction !== "target_to_en" && ex.direction !== "en_to_target") error(`unknown direction "${ex.direction}"`);
    if (ex.options.length !== 4) warn(`${ex.options.length} options instead of 4`);
    if (!unique(ex.options)) error(`duplicate options: ${ex.options.join(" / ")}`);
    if (!ex.options.includes(ex.correct)) error(`correct answer "${ex.correct}" is not an option, so every tap is wrong`);
    else if (ex.direction === "target_to_en" && norm(ex.correct) === norm(ex.word)) error(`asks to translate "${ex.word}" but the answer is the same word`);
    else if (ex.direction === "en_to_target" && norm(ex.correct) !== norm(ex.word)) warn(`marked answer "${ex.correct}" differs from the word "${ex.word}"`);
    romanized("word", ex.word);
    const script = SCRIPTS[langId];
    if (script && !script.test(ex.word_native || "")) warn(`"${ex.word}" has no native script (word_native: "${ex.word_native ?? ""}")`);
  } else if (ex.type === "match") {
    const pairs = ex.pairs;
    if (!Array.isArray(pairs) || pairs.length < 2 || !pairs.every((p) => p && isText(p.target) && isText(p.english))) { error("missing or incomplete pairs"); return found; }
    if (pairs.length !== 4) warn(`${pairs.length} pairs instead of 4`);
    for (const key of ["target", "english"]) {
      const values = pairs.map((p) => p[key]);
      if (!unique(values)) error(`duplicate ${key} values, so the board is ambiguous`);
      // ExerciseMatch highlights a wrong tap with startsWith/endsWith, which also hits look-alikes.
      for (const a of values) for (const b of values) {
        if (a !== b && (key === "target" ? b.startsWith(a) : b.endsWith(a))) warn(`"${a}" and "${b}" overlap: a wrong tap highlights two tiles`);
      }
    }
    pairs.forEach((p) => romanized("target", p.target));
  } else if (ex.type === "fillblank") {
    if (!isText(ex.template) || !textList(ex.options, 2)) { error("missing template or options"); return found; }
    const blanks = ex.template.split("___").length - 1;
    if (blanks !== 1) error(`template has ${blanks} blanks instead of 1`);
    if (!ex.options.includes(ex.correct_target)) error(`correct answer "${ex.correct_target}" is not an option`);
    else {
      const escaped = ex.correct_target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, "iu").test(ex.template)) warn(`the answer "${ex.correct_target}" is visible in the question`);
    }
    if (!unique(ex.options)) error(`duplicate options: ${ex.options.join(" / ")}`);
    ex.options.forEach((o) => romanized("option", o));
  } else if (ex.type === "wordarrange") {
    if (!isText(ex.english) || !textList(ex.words, 1) || !textList(ex.correct_order, 1)) { error("missing english, words or correct_order"); return found; }
    const bank = [...ex.words];
    const buildable = ex.correct_order.every((w) => { const i = bank.indexOf(w); if (i < 0) return false; bank.splice(i, 1); return true; });
    if (!buildable) error(`the answer cannot be built from the word bank [${ex.words.join(", ")}]`);
    else if (bank.length) warn(`unused words in the bank: ${bank.join(", ")}`);
    if (ex.words.length < 2) warn("only one word to arrange");
    ex.words.forEach((w) => romanized("word", w));
  } else {
    error(`unknown exercise type "${ex.type}"`);
  }
  return found;
}

export function auditLesson(exercises, langId) {
  if (!Array.isArray(exercises) || !exercises.length) return [{ severity: "error", msg: "lesson is empty" }];
  const found = [];
  if (exercises.length < 14) found.push({ severity: "error", msg: `only ${exercises.length} of 20 exercises are usable` });
  else if (exercises.length < 20) found.push({ severity: "warn", msg: `${exercises.length} of 20 exercises are usable` });
  exercises.forEach((ex, i) => auditExercise(ex, langId).forEach((f) => found.push({ ...f, msg: `#${i + 1} ${ex?.type}: ${f.msg}` })));
  return found;
}
