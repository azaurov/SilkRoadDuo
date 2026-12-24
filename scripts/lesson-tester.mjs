#!/usr/bin/env node
// Scrutinizes lessons for bugs a learner would hit.
//   node scripts/lesson-tester.mjs            built-in lessons + alphabet audio (offline)
//   node scripts/lesson-tester.mjs --live     also generate AI lessons: one topic per language, rotating daily
//   node scripts/lesson-tester.mjs --live --lang farsi --topic food
//   node scripts/lesson-tester.mjs --live --all     every language x topic (slow, uses lots of provider quota)
// Writes lesson-report.md (and the GitHub job summary). Exit code 1 if any error was found.
import fs from "node:fs";
import { register } from "node:module";
import { fileURLToPath } from "node:url";

// The app's lib files use extensionless imports (Metro style).
register("data:text/javascript," + encodeURIComponent(
  `export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith(".")&&!/\\.[a-z]+$/.test(s))return n(s+".js",c);throw e}}`));

const root = fileURLToPath(new URL("..", import.meta.url));
const lib = (p) => import(root + p);
const { auditLesson } = await lib("assets/lib/lessonAudit.js");
const { cleanExercises, parseLessonText } = await lib("assets/lib/lessonClean.js");
const { staticLesson, STATIC_LANG_TOPICS } = await lib("assets/lib/staticLessons.js");
const { LESSON_LANGS } = await lib("assets/lib/lessonPrompt.js");
const { packLesson } = await lib("assets/lib/packLesson.js");
const { LESSON_PACKS } = await lib("assets/lib/lessonPacks.js");
const { ALPHABETS } = await lib("assets/lib/alphabets.js");
const { validateTtsParams } = await lib("worker/src/tts.js");
const { convert } = await lib("worker/src/translit.js");

const app = fs.readFileSync(root + "App.js", "utf8");
const TOPICS = [...app.match(/const TOPICS = \[([\s\S]*?)\n\];/)[1].matchAll(/id: "(\w+)"/g)].map((m) => m[1]);
const setFromApp = (name) => new Set([...app.match(new RegExp(`const ${name} = new Set\\(\\[(.*?)\\]\\)`))[1].matchAll(/"(\w+)"/g)].map((m) => m[1]));
const CLOUD = setFromApp("CLOUD_TTS_LANGS");
const LATIN = setFromApp("LATIN_CLOUD_TTS_LANGS");

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const PROXY = process.env.LESSON_PROXY_URL || "https://silk-road-duo-battle.azaurov.workers.dev";
const findings = new Map(); // "severity|where|msg" -> {severity, where, msg}
const add = (where, severity, msg) => findings.set(`${severity}|${where}|${msg.replace(/^#\d+ /, "")}`, { severity, where, msg: msg.replace(/^#\d+ /, "") });
let checked = 0;
const notRun = [];

// Mirrors App.js: what would be sent to /tts for this word, and would the server accept it?
function checkAudio(where, langId, text, label) {
  if (!CLOUD.has(langId)) return;
  const result = validateTtsParams(new URLSearchParams({ lang: langId, text: text || "" }));
  if (!result.ok) add(where, "warn", `${label}: no cloud audio (${result.error}: "${text ?? ""}")`);
  else if ((langId === "aramaic" || langId === "sogdian") && !convert(langId, result.value.text)) add(where, "warn", `${label}: no cloud audio (cannot convert "${text}")`);
}
function checkLesson(where, langId, exercises) {
  checked++;
  for (const f of auditLesson(exercises, langId)) add(where, f.severity, f.msg);
  exercises.forEach((ex, i) => {
    if (ex?.type === "mcq") checkAudio(where, langId, LATIN.has(langId) ? ex.word : ex.word_native, `#${i + 1} mcq "${ex.word}"`);
  });
}

// 1. Built-in lessons are shuffled, so run each many times.
for (const [langId, topics] of Object.entries(STATIC_LANG_TOPICS)) {
  for (const topic of topics) {
    for (let run = 0; run < 100; run++) {
      try { checkLesson(`built-in ${langId}/${topic}`, langId, cleanExercises(staticLesson(langId, topic), langId)); }
      catch (e) { add(`built-in ${langId}/${topic}`, "error", `crashed: ${e.message}`); break; }
    }
  }
}
// Generated packs are shuffled too.
for (const [langId, topics] of Object.entries(LESSON_PACKS)) {
  for (const topic of Object.keys(topics)) {
    for (let run = 0; run < 20; run++) {
      try { checkLesson(`pack ${langId}/${topic}`, langId, cleanExercises(packLesson(langId, topic), langId)); }
      catch (e) { add(`pack ${langId}/${topic}`, "error", `crashed: ${e.message}`); break; }
    }
  }
}
// 2. Every alphabet letter should have cloud audio.
for (const [langId, letters] of Object.entries(ALPHABETS)) {
  for (const e of letters) checkAudio(`alphabet ${langId}`, langId, LATIN.has(langId) ? e.spoken || e.name : e.spoken, `letter ${e.name}`);
}

// 3. AI lessons, through the same Worker route and cleanup the app uses.
async function generate(langId, topicId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`${PROXY}/lesson`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ langId, topicId }), signal: AbortSignal.timeout(150000),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && !d.error) return d.choices?.[0]?.message?.content || "[]";
    if (r.status !== 429 || attempt === 2) throw new Error(`HTTP ${r.status}: ${(d.error?.message || "").slice(0, 120)}`);
    await new Promise((f) => setTimeout(f, 65000));
  }
}

if (args.includes("--live")) {
  const day = Math.floor(Date.now() / 86400000);
  const langs = option("--lang") ? [option("--lang")] : LESSON_LANGS;
  const jobs = langs.flatMap((langId, i) => {
    const topics = option("--topic") ? [option("--topic")] : args.includes("--all") ? TOPICS : [TOPICS[(day + i) % TOPICS.length]];
    return topics.map((topic) => [langId, topic]);
  });
  const started = Date.now();
  const budget = Number(process.env.LESSON_TEST_MINUTES || 160) * 60000;
  let failures = 0; // in a row
  for (const [n, [langId, topic]] of jobs.entries()) {
    // Stop early, with a report, when the quota is evidently gone or time is nearly up.
    if (failures >= 6 || Date.now() - started > budget) {
      const why = failures >= 6 ? "stopped after 6 failures in a row" : "out of time";
      notRun.push(...jobs.slice(n).map(([l, t]) => `AI ${l}/${t}: ${why}`));
      break;
    }
    if (n) await new Promise((f) => setTimeout(f, 30000)); // free provider tiers cap tokens per minute
    const where = `AI ${langId}/${topic}`;
    let text;
    try { text = await generate(langId, topic); failures = 0; }
    catch (e) { failures++; notRun.push(`${where}: ${e.message}`); console.log(`${where}: not run`); continue; }
    try {
      const raw = parseLessonText(text);
      const kept = cleanExercises(structuredClone(raw), langId);
      if (raw.length > kept.length) add(where, "info", `the app's cleanup dropped ${raw.length - kept.length} of ${raw.length} exercises from the AI`);
      checkLesson(where, langId, kept);
    } catch (e) { add(where, "error", `the app would crash on this lesson: ${e.message}`); }
    console.log(`${where}: checked`);
  }
  if (jobs.length && notRun.length === jobs.length) add("AI lessons", "error", "no AI lesson could be generated");
}

const all = [...findings.values()];
const count = (s) => all.filter((f) => f.severity === s).length;
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ");
const report = [
  "# Lesson test report",
  ...(args.includes("--live") ? [`AI lessons that could not be generated: ${notRun.length}.`] : []),
  `${checked} lesson runs checked: **${count("error")} errors**, ${count("warn")} warnings, ${count("info")} notes.`,
  ...["error", "warn", "info"].filter(count).flatMap((s) => [
    `\n## ${s}`, "| Lesson | Problem |", "|---|---|",
    ...all.filter((f) => f.severity === s).slice(0, 150).map((f) => `| ${cell(f.where)} | ${cell(f.msg)} |`),
  ]),
  ...(notRun.length ? ["\n## Not checked", ...notRun.map((n) => `- ${n}`)] : []),
  "\nThis checks structure, answerability, scripts and audio. It cannot tell whether a translation is correct.",
].join("\n");
fs.writeFileSync(root + "lesson-report.md", report + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
console.log(`\n${report}`);
process.exit(count("error") ? 1 : 0);
