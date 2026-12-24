import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register("data:text/javascript," + encodeURIComponent(
  `export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith(".")&&!/\\.[a-z]+$/.test(s))return n(s+".js",c);throw e}}`));
const { auditExercise, auditLesson } = await import("../assets/lib/lessonAudit.js");
const { parseLessonText, cleanExercises } = await import("../assets/lib/lessonClean.js");

const errors = (ex, lang = "uzbek") => auditExercise(ex, lang).filter((f) => f.severity === "error");
const mcq = { type: "mcq", direction: "target_to_en", word: "non", english: "bread", correct: "bread", options: ["bread", "water", "salt", "tea"] };

test("accepts good exercises and flags broken ones", () => {
  assert.deepEqual(auditExercise(mcq, "uzbek"), []);
  assert.equal(errors({ ...mcq, correct: "milk" }).length, 1);
  assert.equal(errors({ ...mcq, options: null }).length, 1);
  assert.equal(errors({ type: "fillblank", template: "no blank", correct_target: "non", options: ["non", "suv"] }).length, 1);
  assert.equal(errors({ type: "wordarrange", english: "a b", words: ["a"], correct_order: ["a", "b"] }).length, 1);
  assert.equal(errors({ type: "match", pairs: [{ target: "a", english: "x" }, { target: "a", english: "y" }] }).length, 1);
  assert.equal(errors({ type: "quiz" }).length, 1);
  assert.equal(errors(null).length, 1);
});

test("flags an empty or short lesson, and parses fenced or truncated AI output", () => {
  assert.equal(auditLesson([], "uzbek")[0].severity, "error");
  assert.ok(auditLesson([mcq], "uzbek").some((f) => f.severity === "error"));
  assert.equal(parseLessonText('```json\n[{"a":1},]\n```').length, 1);
  assert.equal(parseLessonText('[{"a":1},{"a":2},{"a"').length, 2);
});

test("cleanup drops a question whose answer is not offered", () => {
  assert.equal(cleanExercises([{ ...mcq, correct: "good (fem)" }], "hebrew").length, 0);
  assert.equal(cleanExercises([{ ...mcq }], "uzbek").length, 1);
});
