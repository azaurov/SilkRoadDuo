import assert from "node:assert/strict";
import test from "node:test";

import { aramaicToHebrew, sogdianToGreek, sogdianToPersian, convert, handleTtsPreview } from "../src/ttsPreview.js";

const ENV = { AZURE_SPEECH_KEY: "az-secret-TEST", AZURE_SPEECH_REGION: "eastus" };

test("converts Aramaic, Sogdian and rejects unknown characters", () => {
  assert.equal(aramaicToHebrew("shlama"), "שׁ\u05B0ל\u05B7מ\u05B8א");
  assert.match(aramaicToHebrew("malka"), /^מ.ל.כּ.א$/);
  assert.equal(sogdianToGreek("δyw"), "διου");
  assert.equal(sogdianToPersian("šyr"), "شیر");
  for (const f of [aramaicToHebrew, sogdianToGreek, sogdianToPersian]) assert.equal(f("abc<"), null);
});

test("picks a voice per word", () => {
  assert.equal(convert("aramaic", "taba").voice, "he");
  assert.equal(convert("sogdian", "βγ").voice, "el");
  assert.equal(convert("sogdian", "šyr").voice, "fa");
  assert.equal(convert("aramaic", "taba", "el"), null);
  assert.equal(convert("klingon", "taba"), null);
});

test("serves audio from Azure only, and a listening page", async () => {
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return new Response("RIFFx"); };
  const ok = await handleTtsPreview(new Request("https://w.example/tts-preview?lang=aramaic&text=taba"), ENV, { fetchImpl });
  assert.equal(ok.headers.get("X-TTS-Model"), "he-IL-AvriNeural");
  assert.ok(urls.every((u) => u.includes("speech.microsoft.com")));
  assert.match(await (await handleTtsPreview(new Request("https://w.example/tts-preview"), ENV)).text(), /<audio/);
  assert.equal((await handleTtsPreview(new Request("https://w.example/tts-preview?lang=aramaic&text=%3C"), ENV)).status, 400);
});
