import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { handleTts, validateTtsParams, pcmToWav, TTS_MODELS } from "../src/tts.js";
import { convert } from "../src/translit.js";

const ENV = { GEMINI_API_KEY: "gem-secret-TEST" };
const WAV_B64 = Buffer.from("RIFF\x24\x00\x00\x00WAVEfmt ").toString("base64");
const OK_AUDIO = (mimeType = "audio/wav", data = WAV_B64) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType, data } }] } }] }), { status: 200 });

function req(qs = "lang=armenian&text=%D5%A2%D5%A1%D6%80%D6%87", { method = "GET", origin, ip = "1.2.3.4" } = {}) {
  const headers = { "CF-Connecting-IP": ip };
  if (origin) headers.Origin = origin;
  return new Request(`https://w.example/tts?${qs}`, { method, headers });
}

function makeCache() {
  const store = new Map();
  return {
    store,
    async match(k) { const r = store.get(k.url); return r ? r.clone() : undefined; },
    async put(k, r) { store.set(k.url, r.clone()); },
  };
}

function recorder(plan) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts, body: opts.body.startsWith("<") ? opts.body : JSON.parse(opts.body) });
    const s = plan[Math.min(calls.length - 1, plan.length - 1)];
    if (s instanceof Error) throw s;
    return s.clone();
  };
  return { calls, fetchImpl };
}

test("validates lang, text length, and script", () => {
  assert.ok(validateTtsParams(new URLSearchParams({ lang: "armenian", text: "բարև" })).ok);
  assert.ok(validateTtsParams(new URLSearchParams({ lang: "arabic", text: "مَرْحَبًا" })).ok);
  assert.ok(validateTtsParams(new URLSearchParams({ lang: "futhark", text: "þrír" })).ok);
  assert.ok(validateTtsParams(new URLSearchParams({ lang: "aramaic", text: "shlama" })).ok);
  assert.ok(validateTtsParams(new URLSearchParams({ lang: "aramaic", text: "ʿe" })).ok);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "klingon", text: "բարև" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "armenian", text: "" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "armenian", text: "hello" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "arabic", text: "marhaba" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "futhark", text: "ᚦᚱᛁᚱ" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "aramaic", text: "ܫܠܡܐ" })).ok, false);
  assert.equal(validateTtsParams(new URLSearchParams({ lang: "armenian", text: "ա".repeat(81) })).ok, false);
});

test("synthesizes arabic text with speechMetadata.style and Charon voice", async () => {
  const { calls, fetchImpl } = recorder([OK_AUDIO()]);
  const resp = await handleTts(
    req("lang=arabic&text=" + encodeURIComponent("فَاء"), { origin: "https://azaurov.github.io" }),
    ENV,
    { fetchImpl, cache: makeCache() }
  );
  assert.equal(resp.status, 200);
  const part = calls[0].body.contents[0].parts[0];
  assert.equal(part.text, "فَاء");
  assert.match(part.speechMetadata?.style || "", /Arabic/);
  assert.equal(calls[0].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Charon");
});

test("synthesizes futhark Old Norse text with speechMetadata.style and Charon voice", async () => {
  const { calls, fetchImpl } = recorder([OK_AUDIO()]);
  const resp = await handleTts(
    req("lang=futhark&text=" + encodeURIComponent("góðan dag"), { origin: "https://azaurov.github.io" }),
    ENV,
    { fetchImpl, cache: makeCache() }
  );
  assert.equal(resp.status, 200);
  const part = calls[0].body.contents[0].parts[0];
  assert.equal(part.text, "góðan dag");
  assert.match(part.speechMetadata?.style || "", /Old Norse/);
  assert.equal(calls[0].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Charon");
});

test("synthesizes bare Armenian text, returns audio/wav, and never leaks the key", async () => {
  const { calls, fetchImpl } = recorder([OK_AUDIO()]);
  const cache = makeCache();
  const resp = await handleTts(req(undefined, { origin: "https://azaurov.github.io" }), ENV, { fetchImpl, cache });
  assert.equal(resp.status, 200);
  assert.equal(resp.headers.get("Content-Type"), "audio/wav");
  assert.equal(resp.headers.get("Access-Control-Allow-Origin"), "https://azaurov.github.io");
  assert.equal(resp.headers.get("X-TTS-Cache"), "MISS");
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes(TTS_MODELS[0]));
  assert.equal(calls[0].body.contents[0].parts[0].text, "բարև");
  assert.equal(Buffer.from(await resp.arrayBuffer()).toString("base64"), WAV_B64);

  // Second request hits edge cache without calling Gemini again.
  const hit = await handleTts(req(undefined, { origin: "https://azaurov.github.io" }), ENV, { fetchImpl, cache });
  assert.equal(hit.status, 200);
  assert.equal(hit.headers.get("X-TTS-Cache"), "HIT");
  assert.equal(calls.length, 1);
});

test("falls back from lite model to full model on failure and wraps raw L16 PCM in WAV", async () => {
  const pcm = Buffer.from([1, 0, 2, 0, 3, 0, 4, 0]).toString("base64");
  const { calls, fetchImpl } = recorder([
    new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 }),
    OK_AUDIO("audio/L16;codec=pcm;rate=24000", pcm),
  ]);
  const resp = await handleTts(req(), ENV, { fetchImpl, cache: makeCache() });
  assert.equal(resp.status, 200);
  assert.equal(resp.headers.get("Content-Type"), "audio/wav");
  assert.equal(calls.length, 2);
  assert.ok(calls[1].url.includes(TTS_MODELS[1]));
  const buf = Buffer.from(await resp.arrayBuffer());
  assert.equal(buf.slice(0, 4).toString("ascii"), "RIFF");
  assert.equal(buf.length, 44 + 8);
});

test("enforces origin allow-list, method, missing key, rate limit, and hides API key on errors", async () => {
  const { calls, fetchImpl } = recorder([new Response(JSON.stringify({ error: { message: "boom" } }), { status: 500 })]);
  assert.equal((await handleTts(req(undefined, { origin: "https://evil.example" }), ENV, { fetchImpl, cache: makeCache() })).status, 403);
  assert.equal((await handleTts(req(undefined, { method: "OPTIONS", origin: "https://azaurov.github.io" }), ENV, { fetchImpl, cache: makeCache() })).status, 204);
  assert.equal((await handleTts(req(undefined, { method: "POST" }), ENV, { fetchImpl, cache: makeCache() })).status, 405);
  assert.equal((await handleTts(req(), {}, { fetchImpl, cache: makeCache() })).status, 503);
  const limited = await handleTts(req(), { ...ENV, TTS_LIMITER: { limit: async () => ({ success: false }) } }, { fetchImpl, cache: makeCache() });
  assert.equal(limited.status, 429);
  const err = await handleTts(req(), ENV, { fetchImpl, cache: makeCache() });
  assert.equal(err.status, 502);
  assert.ok(!(await err.text()).includes(ENV.GEMINI_API_KEY));
  assert.equal(calls.length, 2);
});

test("pcmToWav writes a valid 44-byte header", () => {
  const wav = pcmToWav(new Uint8Array(100), 24000, 1, 16);
  assert.equal(wav.length, 144);
  assert.equal(Buffer.from(wav.slice(0, 4)).toString("ascii"), "RIFF");
  assert.equal(Buffer.from(wav.slice(8, 12)).toString("ascii"), "WAVE");
});

test("index.js routes /tts before generic OPTIONS reply", () => {
  const src = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
  const ttsAt = src.indexOf('url.pathname === "/tts"');
  const optionsAt = src.indexOf('request.method === "OPTIONS"');
  assert.ok(ttsAt > 0 && optionsAt > 0 && ttsAt < optionsAt);
  assert.match(src, /import \{ handleTts \} from "\.\/tts\.js"/);
});

const AZ_ENV = { ...ENV, AZURE_SPEECH_KEY: "az-secret-TEST", AZURE_SPEECH_REGION: "eastus" };
const AZ_AUDIO = () => new Response(Buffer.from("RIFFazure"), { status: 200 });

test("uses Azure first for arabic and armenian, with escaped SSML and caching", async () => {
  for (const [qs, voice] of [
    ["lang=arabic&text=" + encodeURIComponent("فَاء <&>"), "ar-SA-HamedNeural"],
    ["lang=armenian&text=" + encodeURIComponent("բարև"), "hy-AM-AnahitNeural"],
  ]) {
    const { calls, fetchImpl } = recorder([AZ_AUDIO()]);
    const cache = makeCache();
    const resp = await handleTts(req(qs), AZ_ENV, { fetchImpl, cache });
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get("X-TTS-Model"), voice);
    assert.equal(calls[0].url, "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1");
    assert.equal(calls[0].opts.headers["Ocp-Apim-Subscription-Key"], "az-secret-TEST");
    assert.ok(calls[0].body.includes(voice));
    assert.ok(!calls[0].body.includes("<&>"));
    assert.equal((await handleTts(req(qs), AZ_ENV, { fetchImpl, cache })).headers.get("X-TTS-Cache"), "HIT");
    assert.equal(calls.length, 1);
  }
});

test("falls back to Gemini when Azure errors, throws, or returns nothing", async () => {
  for (const failure of [new Response("no", { status: 401 }), new Error("down"), new Response(null, { status: 200 })]) {
    const { calls, fetchImpl } = recorder([failure, OK_AUDIO()]);
    const resp = await handleTts(req(), AZ_ENV, { fetchImpl, cache: makeCache() });
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get("X-TTS-Model"), TTS_MODELS[0]);
    assert.equal(calls.length, 2);
  }
});

test("skips Azure for other languages and for a missing or malformed region", async () => {
  for (const [qs, env] of [
    [undefined, { ...AZ_ENV, AZURE_SPEECH_REGION: "" }],
    [undefined, { ...AZ_ENV, AZURE_SPEECH_REGION: "evil.example/x" }],
  ]) {
    const { calls, fetchImpl } = recorder([OK_AUDIO()]);
    assert.equal((await handleTts(req(qs), env, { fetchImpl, cache: makeCache() })).status, 200);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /generativelanguage/);
  }
});

test("uses Azure for farsi and hebrew and rejects the wrong script", async () => {
  for (const [lang, text, voice] of [["farsi", "سلام", "fa-IR-FaridNeural"], ["hebrew", "שָׁלוֹם", "he-IL-AvriNeural"]]) {
    const { fetchImpl } = recorder([AZ_AUDIO()]);
    const resp = await handleTts(req(`lang=${lang}&text=${encodeURIComponent(text)}`), AZ_ENV, { fetchImpl, cache: makeCache() });
    assert.equal(resp.headers.get("X-TTS-Model"), voice);
    assert.equal(validateTtsParams(new URLSearchParams({ lang, text: "salam" })).ok, false);
  }
});

test("uses the Azure Icelandic voice for futhark", async () => {
  const { fetchImpl } = recorder([AZ_AUDIO()]);
  const resp = await handleTts(req("lang=futhark&text=" + encodeURIComponent("góðan dag")), AZ_ENV, { fetchImpl, cache: makeCache() });
  assert.equal(resp.headers.get("X-TTS-Model"), "is-IS-GunnarNeural");
});

test("uzbek and bukharian use Azure; only Azure gets the Russian letter mapping", async () => {
  const uz = recorder([AZ_AUDIO()]);
  const r1 = await handleTts(req("lang=uzbek&text=salom"), AZ_ENV, { fetchImpl: uz.fetchImpl, cache: makeCache() });
  assert.equal(r1.headers.get("X-TTS-Model"), "uz-UZ-MadinaNeural");

  const qs = "lang=bukharian&text=" + encodeURIComponent("Ҷӯра");
  const bk = recorder([new Response("no", { status: 500 }), OK_AUDIO()]);
  assert.equal((await handleTts(req(qs), AZ_ENV, { fetchImpl: bk.fetchImpl, cache: makeCache() })).status, 200);
  assert.match(bk.calls[0].body, />Джура</);
  assert.equal(bk.calls[1].body.contents[0].parts[0].text, "Ҷӯра");
});

test("aramaic and sogdian are rewritten for Azure and never call Gemini", async () => {
  for (const [lang, text, voice, spoken] of [
    ["aramaic", "malka!", "he-IL-AvriNeural", "מַלְכָּא"],
    ["sogdian", "δyw", "el-GR-NestorasNeural", "διου"],
    ["sogdian", "šyr", "fa-IR-FaridNeural", "شیر"],
  ]) {
    const qs = `lang=${lang}&text=${encodeURIComponent(text)}`;
    const { calls, fetchImpl } = recorder([AZ_AUDIO()]);
    const resp = await handleTts(req(qs), AZ_ENV, { fetchImpl, cache: makeCache() });
    assert.equal(resp.headers.get("X-TTS-Model"), voice);
    assert.ok(calls[0].body.normalize("NFC").includes(`>${spoken.normalize("NFC")}<`), calls[0].body);
    const failing = recorder([new Response("no", { status: 500 }), OK_AUDIO()]);
    assert.equal((await handleTts(req(qs), AZ_ENV, { fetchImpl: failing.fetchImpl, cache: makeCache() })).status, 502);
    assert.equal(failing.calls.length, 1);
  }
});

test("every Aramaic and Sogdian letter name and starter word converts", async () => {
  const load = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  const { ALPHABETS } = new Function(load("../../assets/lib/alphabets.js").replace(/export /g, "") + ";return { ALPHABETS };")();
  for (const lang of ["aramaic", "sogdian"]) {
    for (const e of ALPHABETS[lang]) assert.ok(convert(lang, e.spoken || e.name), `${lang} ${e.name}`);
    const src = load("../../assets/lib/staticLessons.js");
    const block = src.slice(src.indexOf(`  ${lang}: {`), src.indexOf("phrases:", src.indexOf(`  ${lang}: {`)));
    const words = [...block.matchAll(/\["([^"]+)", "[^"]*"\]/g)].map((m) => m[1]);
    assert.ok(words.length > 5);
    for (const w of words) assert.ok(convert(lang, w), `${lang} ${w}`);
  }
});

test("the Sogdian letter waw is read by the Farsi voice as in Persian", () => {
  assert.deepEqual(convert("sogdian", "waw"), { locale: "fa-IR", voice: "fa-IR-FaridNeural", spoken: "واو" });
});

test("scholarly letters from AI lessons still convert", () => {
  for (const [lang, word] of [["aramaic", "qelû"], ["aramaic", "sāḫ"], ["sogdian", "pʰa"], ["sogdian", "kʷar"], ["aramaic", "sap̄ra"]]) {
    assert.ok(convert(lang, word), word);
  }
});

test("letters the AI uses in packs are still speakable", () => {
  for (const [lang, word] of [["sogdian", "mēḍ"], ["sogdian", "mōɣ"], ["sogdian", "lǝn"], ["aramaic", "milħa’"], ["aramaic", "'ăkha"], ["aramaic", "'ăḇa"], ["aramaic", "shaʕta’"]]) {
    assert.ok(convert(lang, word), `${lang} ${word}`);
  }
});
