// GET /tts?lang=armenian&text=<native-script> -- synthesizes short native-script pronunciations
// so languages lacking OS/browser voices (e.g., Armenian) get real speech on web, iOS, and Android
// while keeping provider keys strictly on the server. Languages with an Azure voice use Azure
// Speech first (AZURE_SPEECH_KEY + AZURE_SPEECH_REGION) and fall back to Gemini TTS.
//
// Deliberately narrow: allowlisted languages, script-checked text, capped length, per-IP rate
// limit on cache misses, and Cloudflare edge caching (caches.default) so repeated words and the
// 39 alphabet letters are synthesized once and served fast without burning quota.

import { convert } from "./translit.js";

export const ALLOWED_ORIGINS = [
  "https://azaurov.github.io",
  "http://localhost:8081",
  "http://localhost:19006",
];

export const TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
];

export const TTS_LANGS = {
  armenian: { voice: "Kore", scriptRe: /[\u0530-\u058F]/, azure: { locale: "hy-AM", voice: "hy-AM-AnahitNeural" } },
  arabic: {
    voice: "Charon",
    azure: { locale: "ar-SA", voice: "ar-SA-HamedNeural" },
    scriptRe: /[\u0600-\u06FF]/,
    style: "Clear Modern Standard Arabic pronunciation: distinct emphatic consonants (sad, dad, ta, za), deep pharyngeal ha and ayn, uvular qaf, rolled ra, and accurate long vowels.",
  },
  farsi: { voice: "Charon", scriptRe: /[\u0600-\u06FF]/, azure: { locale: "fa-IR", voice: "fa-IR-FaridNeural" } },
  hebrew: { voice: "Charon", scriptRe: /[\u0590-\u05FF]/, azure: { locale: "he-IL", voice: "he-IL-AvriNeural" } },
  uzbek: { voice: "Kore", scriptRe: /[A-Za-z]/, azure: { locale: "uz-UZ", voice: "uz-UZ-MadinaNeural" } },
  bukharian: {
    voice: "Charon",
    scriptRe: /[\u0400-\u04FF]/,
    style: "Clear Tajik (Bukharian Jewish) pronunciation of the Cyrillic text.",
    // Azure has no Tajik voice: a Russian one reads it, with Tajik-only letters mapped to Russian.
    azure: {
      locale: "ru-RU",
      voice: "ru-RU-DmitryNeural",
      replace: { "ғ": "г", "Ғ": "Г", "қ": "к", "Қ": "К", "ҳ": "х", "Ҳ": "Х", "ҷ": "дж", "Ҷ": "Дж", "ӣ": "и", "Ӣ": "И", "ӯ": "у", "Ӯ": "У" },
    },
  },
  futhark: {
    voice: "Charon",
    // Azure has no Old Norse voice; Icelandic is the closest living language (modern pronunciation).
    azure: { locale: "is-IS", voice: "is-IS-GunnarNeural" },
    scriptRe: /[A-Za-zÀ-ÿĀ-žþÞðÐ]/,
    style: "Clear classical Old Norse pronunciation: j as y, þ as unvoiced th, ð as voiced th, long accented vowels, rolled r.",
  },
  // No Azure voice exists for these two: their text is rewritten first (translit.js). No Gemini.
  aramaic: { scriptRe: /[A-Za-zÀ-ÿĀ-žʾʿ]/, translit: true },
  sogdian: { scriptRe: /[A-Za-zÀ-ÿĀ-žʾʿβγδθ]/, translit: true },
};

const MAX_TEXT_LEN = 80;
const CACHE_MAX_AGE = 604800; // 7 days
const AZURE_TIMEOUT_MS = 6000;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function fail(status, message, headers) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export function validateTtsParams(searchParams) {
  const lang = (searchParams.get("lang") || "").trim().toLowerCase();
  const cfg = TTS_LANGS[lang];
  if (!cfg) return { ok: false, error: "unsupported language" };

  const text = (searchParams.get("text") || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  if (!text) return { ok: false, error: "missing text" };
  if (text.length > MAX_TEXT_LEN) return { ok: false, error: "text too long" };
  if (!cfg.scriptRe.test(text)) return { ok: false, error: "text must use native script" };

  return { ok: true, value: { lang, text, voice: cfg.voice, style: cfg.style } };
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Gemini TTS currently returns audio/wav directly; keep this wrapper in case it ever falls back
// to raw 16-bit mono PCM (audio/L16;codec=pcm;rate=24000).
export function pcmToWav(pcmBytes, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) wav[off + i] = s.charCodeAt(i); };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function escapeXml(s) {
  return s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Returns WAV bytes, or null on any failure so the caller can fall back to Gemini.
async function azureTts(env, { locale, voice, replace }, text, fetchImpl) {
  const key = env.AZURE_SPEECH_KEY?.trim();
  const region = env.AZURE_SPEECH_REGION?.trim().toLowerCase();
  // The region becomes part of the hostname the key is sent to, so accept only a bare region name.
  if (!key || !region || !/^[a-z0-9]+$/.test(region)) return null;
  const spoken = replace ? Array.from(text, (c) => replace[c] ?? c).join("") : text;
  try {
    const resp = await fetchImpl(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm",
        "User-Agent": "silk-road-duo",
      },
      body: `<speak version="1.0" xml:lang="${locale}"><voice name="${voice}">${escapeXml(spoken)}</voice></speak>`,
      signal: AbortSignal.timeout(AZURE_TIMEOUT_MS),
    });
    if (!resp.ok) {
      console.warn(`azure tts failed: HTTP ${resp.status}`);
      return null;
    }
    const bytes = new Uint8Array(await resp.arrayBuffer());
    return bytes.length ? bytes : null;
  } catch {
    console.warn("azure tts failed: network error or timeout");
    return null;
  }
}

async function audioResponse(bytes, contentType, model, headers, cache, cacheKey) {
  const audioResp = new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": `public, max-age=${CACHE_MAX_AGE}`,
      "X-TTS-Model": model,
      "X-TTS-Cache": "MISS",
      ...headers,
    },
  });
  if (cache) {
    try {
      // Cache with wildcard CORS so any allowed origin can clone it safely on hit.
      const toCache = audioResp.clone();
      toCache.headers.set("Access-Control-Allow-Origin", "*");
      await cache.put(cacheKey, toCache);
    } catch {}
  }
  return audioResp;
}

export async function handleTts(request, env, { fetchImpl = fetch, cache = globalThis.caches?.default } = {}) {
  const origin = request.headers.get("Origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return fail(403, "origin not allowed", {});
  const headers = cors(origin);

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return fail(405, "GET only", headers);

  const url = new URL(request.url);
  const checked = validateTtsParams(url.searchParams);
  if (!checked.ok) return fail(400, checked.error, headers);

  const { lang, text, voice, style } = checked.value;
  // Normalize cache key so query parameter order or extra params don't fragment the cache.
  const cacheKeyUrl = new URL(url.origin + "/tts");
  cacheKeyUrl.searchParams.set("lang", lang);
  cacheKeyUrl.searchParams.set("text", text);
  // Keeps audio cached from the previous (Gemini) voice from being served.
  if (TTS_LANGS[lang].translit) cacheKeyUrl.searchParams.set("v", "3");
  const cacheKey = new Request(cacheKeyUrl.toString(), { method: "GET" });

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const outHeaders = new Headers(hit.headers);
      for (const [k, v] of Object.entries(headers)) outHeaders.set(k, v);
      outHeaders.set("X-TTS-Cache", "HIT");
      return new Response(hit.body, { status: 200, headers: outHeaders });
    }
  }

  const limiter = env.TTS_LIMITER || env.LESSON_LIMITER;
  if (limiter) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success } = await limiter.limit({ key: ip });
    if (!success) return fail(429, "too many tts requests; wait a moment", { ...headers, "Retry-After": "60" });
  }

  const { azure, translit } = TTS_LANGS[lang];
  if (translit) {
    const converted = convert(lang, text);
    if (!converted) return fail(400, "cannot convert this text", headers);
    const bytes = await azureTts(env, converted, converted.spoken, fetchImpl);
    if (!bytes) return fail(502, "TTS backend failed", headers);
    return audioResponse(bytes, "audio/wav", converted.voice, headers, cache, cacheKey);
  }
  if (azure) {
    const bytes = await azureTts(env, azure, text, fetchImpl);
    if (bytes) return audioResponse(bytes, "audio/wav", azure.voice, headers, cache, cacheKey);
  }

  if (!env.GEMINI_API_KEY) return fail(503, "TTS backend is not configured", headers);

  let lastStatus = 502;
  let lastMessage = "all TTS models failed";
  for (const model of TTS_MODELS) {
    let resp;
    try {
      resp = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            // Bare native text avoids the model speaking English framing instructions aloud;
            // optional speechMetadata.style guides pronunciation (e.g., Old Norse in Latin script).
            contents: [{ parts: [style ? { text, speechMetadata: { style } } : { text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        }
      );
    } catch {
      lastMessage = `${model}: network error`;
      continue;
    }

    let data;
    try { data = await resp.json(); } catch { data = null; }
    const part = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (resp.ok && part?.data) {
      let audioBytes = base64ToBytes(part.data);
      let contentType = part.mimeType || "audio/wav";
      if (/^audio\/L16\b/i.test(contentType)) {
        const rateMatch = /rate=(\d+)/i.exec(contentType);
        audioBytes = pcmToWav(audioBytes, rateMatch ? Number(rateMatch[1]) : 24000);
        contentType = "audio/wav";
      }
      return audioResponse(audioBytes, contentType, model, headers, cache, cacheKey);
    }

    lastStatus = resp.status >= 400 ? resp.status : 502;
    lastMessage = `${model}: ${data?.error?.message || `HTTP ${resp.status}`}`.slice(0, 200);
  }

  return fail(lastStatus === 429 ? 429 : 502, lastMessage, headers);
}
