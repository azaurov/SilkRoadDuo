import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

// lib files use extensionless imports (Metro style); let plain node resolve them.
register("data:text/javascript," + encodeURIComponent(
  `export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith(".")&&!/\\.[a-z]+$/.test(s))return n(s+".js",c);throw e}}`));

const { LESSON_LANGS } = await import("../../assets/lib/lessonPrompt.js");
const { staticLesson, hasStaticLesson, STATIC_LANG_TOPICS } = await import("../../assets/lib/staticLessons.js");
const { toRunes } = await import("../../assets/lib/runes.js");

const ORDER = "mcq mcq match mcq fillblank mcq wordarrange mcq mcq match mcq fillblank mcq wordarrange mcq mcq match mcq fillblank wordarrange".split(" ");
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const ARMENIAN_SCRIPT = /[\u0530-\u058F]/;
const SYRIAC_SCRIPT = /[\u0700-\u074F]/;
const uniq = (a) => new Set(a).size === a.length;

test("every language has at least one static starter lesson", () => {
  for (const langId of LESSON_LANGS) {
    const topics = STATIC_LANG_TOPICS[langId] || [];
    assert.ok(topics.length >= 1, `${langId} should have a starter topic`);
    for (const topicId of topics) {
      assert.equal(hasStaticLesson(langId, topicId), true);
    }
    assert.equal(hasStaticLesson(langId, "food"), false);
    assert.equal(staticLesson(langId, "food"), null);
  }
});

test("all static starter lessons are well-formed across 20 shuffles each", () => {
  for (const langId of LESSON_LANGS) {
    for (const topicId of STATIC_LANG_TOPICS[langId]) {
      for (let run = 0; run < 20; run++) {
        const ex = staticLesson(langId, topicId);
        assert.ok(Array.isArray(ex), `${langId}/${topicId}`);
        assert.equal(ex.length, 20, `${langId}/${topicId} length`);

        const targets = new Set();
        for (const x of ex) {
          if (x.type === "mcq") targets.add(x.word.toLowerCase());
          if (x.type === "match") x.pairs.forEach((p) => targets.add(p.target.toLowerCase()));
          if (x.type === "fillblank") targets.add(x.correct_target.toLowerCase());
        }

        ex.forEach((x, i) => {
          const at = `${langId}/${topicId} #${i + 1} ${x.type}`;
          assert.equal(x.type, ORDER[i], at);
          if (x.type === "mcq") {
            assert.equal(x.options.length, 4, at);
            assert.ok(uniq(x.options), `${at} duplicate options`);
            assert.ok(x.options.includes(x.correct), `${at} missing correct`);
            if (x.direction === "target_to_en") {
              assert.notEqual(x.correct.toLowerCase(), x.word.toLowerCase(), at);
              for (const o of x.options) assert.ok(!targets.has(o.toLowerCase()), `${at} leaked target ${o}`);
            }
            if (langId === "futhark") assert.equal(x.word_native, toRunes(x.word), at);
            if (langId === "armenian") assert.match(x.word_native, ARMENIAN_SCRIPT, at);
            if (langId === "bukharian") assert.doesNotMatch(JSON.stringify(x), ARABIC_SCRIPT, at);
            if (langId === "aramaic") assert.doesNotMatch(JSON.stringify(x), SYRIAC_SCRIPT, at);
            if (langId === "sogdian") assert.equal(x.word_native, undefined, at);
          }
          if (x.type === "match") {
            assert.equal(x.pairs.length, 4, at);
            assert.ok(uniq(x.pairs.map((p) => p.english)), `${at} dup english`);
            assert.ok(uniq(x.pairs.map((p) => p.target)), `${at} dup target`);
          }
          if (x.type === "fillblank") {
            assert.ok(x.template.includes("___"), at);
            assert.ok(x.options.includes(x.correct_target), at);
            assert.ok(uniq(x.options), at);
          }
          if (x.type === "wordarrange") {
            assert.equal([...x.words].sort().join("|"), [...x.correct_order].sort().join("|"), at);
          }
        });
      }
    }
  }
});
