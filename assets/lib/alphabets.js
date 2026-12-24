// Curated (not AI-generated) alphabet reference data — one entry per letter:
//   letter      — the native letterform (isolated form where scripts have positional variants)
//   name        — the letter's own name (romanized)
//   sound       — plain-language description of the sound
//   englishLike — the closest English letter/sound, as a quick mnemonic
//   spoken      — (optional) text fed to the device TTS voice instead of the glyph, for letters
//                 the voice can't pronounce (Bukharian's Tajik-only Cyrillic letters, silent ъ)
//
// This is standard reference linguistics, not app-generated lesson content —
// still worth a native/heritage-speaker spot check before treating as gospel,
// same caveat as everything else in this app that touches script accuracy
// (see the Aramaic word_native fix in fetchLesson()).

export const ALPHABETS = {
  uzbek: [
    { letter: "A a",   name: "a",   sound: "open, like 'a' in \"father\"",              englishLike: "a — father" },
    { letter: "B b",   name: "be",  sound: "voiced lip stop",                           englishLike: "b — bed" },
    { letter: "D d",   name: "de",  sound: "voiced tongue-tip stop",                    englishLike: "d — dog" },
    { letter: "E e",   name: "e",   sound: "mid front vowel",                           englishLike: "e — bed" },
    { letter: "F f",   name: "ef",  sound: "voiceless lip fricative",                   englishLike: "f — fish" },
    { letter: "G g",   name: "ge",  sound: "voiced back stop",                          englishLike: "g — go" },
    { letter: "G' g'", name: "g'e", sound: "voiced uvular fricative, further back than g", englishLike: "like French 'r' in \"Paris\"" },
    { letter: "H h",   name: "he",  sound: "voiceless glottal fricative",               englishLike: "h — hat" },
    { letter: "I i",   name: "i",   sound: "close front vowel",                         englishLike: "i — machine" },
    { letter: "J j",   name: "je",  sound: "voiced postalveolar affricate",             englishLike: "j — jam" },
    { letter: "K k",   name: "ka",  sound: "voiceless back stop",                       englishLike: "k — kite" },
    { letter: "L l",   name: "el",  sound: "alveolar lateral",                          englishLike: "l — lamp" },
    { letter: "M m",   name: "em",  sound: "bilabial nasal",                            englishLike: "m — mom" },
    { letter: "N n",   name: "en",  sound: "alveolar nasal",                            englishLike: "n — no" },
    { letter: "O o",   name: "o",   sound: "open back rounded vowel",                   englishLike: "o — hot (British)" },
    { letter: "O' o'", name: "o'e", sound: "mid rounded vowel, between 'o' and 'u'",     englishLike: "like 'aw' in \"saw\"" },
    { letter: "P p",   name: "pe",  sound: "voiceless lip stop",                        englishLike: "p — pen" },
    { letter: "Q q",   name: "qa",  sound: "voiceless uvular stop, deeper than 'k'",    englishLike: "k, but further back in the throat" },
    { letter: "R r",   name: "er",  sound: "alveolar trill/tap",                        englishLike: "rolled r, like Spanish 'r'" },
    { letter: "S s",   name: "es",  sound: "voiceless alveolar fricative",              englishLike: "s — sun" },
    { letter: "Sh sh", name: "sha", sound: "voiceless postalveolar fricative",          englishLike: "sh — shoe" },
    { letter: "T t",   name: "te",  sound: "voiceless alveolar stop",                   englishLike: "t — top" },
    { letter: "U u",   name: "u",   sound: "close back rounded vowel",                  englishLike: "u — flute" },
    { letter: "V v",   name: "ve",  sound: "voiced lip-teeth fricative",                englishLike: "v — van" },
    { letter: "X x",   name: "xa",  sound: "voiceless velar fricative",                 englishLike: "ch — Scottish \"loch\"" },
    { letter: "Y y",   name: "ye",  sound: "palatal glide",                             englishLike: "y — yes" },
    { letter: "Z z",   name: "ze",  sound: "voiced alveolar fricative",                 englishLike: "z — zoo" },
    { letter: "Ch ch", name: "che", sound: "voiceless postalveolar affricate",          englishLike: "ch — chair" },
    { letter: "Ng ng", name: "nge", sound: "velar nasal",                               englishLike: "ng — sing" },
  ],

  hebrew: [
    { letter: "א", name: "alef",  sound: "silent (glottal stop) — carries whatever vowel is marked", englishLike: "closest to the catch in \"uh-oh\"" },
    { letter: "ב", name: "bet",   sound: "b, or v when marked without a dot",           englishLike: "b — boy" },
    { letter: "ג", name: "gimel", sound: "hard g",                                      englishLike: "g — go" },
    { letter: "ד", name: "dalet", sound: "d",                                           englishLike: "d — dog" },
    { letter: "ה", name: "he",    sound: "h, often silent at word end",                 englishLike: "h — hat" },
    { letter: "ו", name: "vav",   sound: "v, or the vowel 'oo'/'o'",                    englishLike: "v — van" },
    { letter: "ז", name: "zayin", sound: "z",                                           englishLike: "z — zoo" },
    { letter: "ח", name: "het",   sound: "raspy throat fricative",                      englishLike: "ch — Scottish \"loch\"" },
    { letter: "ט", name: "tet",   sound: "emphatic t",                                  englishLike: "t — top" },
    { letter: "י", name: "yod",   sound: "y, or the vowel 'ee'",                        englishLike: "y — yes" },
    { letter: "כ", name: "kaf",   sound: "k, or 'kh' when marked without a dot",        englishLike: "k — kite" },
    { letter: "ל", name: "lamed", sound: "l",                                           englishLike: "l — lamp" },
    { letter: "מ", name: "mem",   sound: "m",                                           englishLike: "m — mom" },
    { letter: "נ", name: "nun",   sound: "n",                                           englishLike: "n — no" },
    { letter: "ס", name: "samekh",sound: "s",                                           englishLike: "s — sun" },
    { letter: "ע", name: "ayin",  sound: "deep throat catch, often silent in modern speech", englishLike: "no true English equivalent" },
    { letter: "פ", name: "pe",    sound: "p, or f when marked without a dot",           englishLike: "p — pen" },
    { letter: "צ", name: "tsadi", sound: "ts",                                          englishLike: "ts — cats" },
    { letter: "ק", name: "qof",   sound: "k, further back in the throat",               englishLike: "k — kite" },
    { letter: "ר", name: "resh",  sound: "guttural r",                                  englishLike: "rolled/throaty r, like French 'r'" },
    { letter: "ש", name: "shin",  sound: "sh, or s when marked on the left",            englishLike: "sh — shoe" },
    { letter: "ת", name: "tav",   sound: "t",                                           englishLike: "t — top" },
  ],

  arabic: [
    { letter: "ا", name: "alif",  sound: "long 'aa' vowel, or a glottal stop carrier",  englishLike: "a — father" },
    { letter: "ب", name: "ba",    sound: "b",                                           englishLike: "b — boy" },
    { letter: "ت", name: "ta",    sound: "t",                                           englishLike: "t — top" },
    { letter: "ث", name: "tha",   sound: "voiceless 'th'",                              englishLike: "th — think" },
    { letter: "ج", name: "jim",   sound: "j",                                           englishLike: "j — jam" },
    { letter: "ح", name: "ha",    sound: "breathy h from deep in the throat",           englishLike: "stronger than English 'h'" },
    { letter: "خ", name: "kha",   sound: "raspy throat fricative",                      englishLike: "ch — Scottish \"loch\"" },
    { letter: "د", name: "dal",   sound: "d",                                           englishLike: "d — dog" },
    { letter: "ذ", name: "dhal",  sound: "voiced 'th'",                                 englishLike: "th — this" },
    { letter: "ر", name: "ra",    sound: "rolled r",                                    englishLike: "rolled r, like Spanish 'r'" },
    { letter: "ز", name: "zay",   sound: "z",                                           englishLike: "z — zoo" },
    { letter: "س", name: "sin",   sound: "s",                                           englishLike: "s — sun" },
    { letter: "ش", name: "shin",  sound: "sh",                                          englishLike: "sh — shoe" },
    { letter: "ص", name: "sad",   sound: "emphatic s",                                  englishLike: "s — sun, said more forcefully" },
    { letter: "ض", name: "dad",   sound: "emphatic d",                                  englishLike: "d — dog, said more forcefully" },
    { letter: "ط", name: "ta (emphatic)", sound: "emphatic t",                          englishLike: "t — top, said more forcefully" },
    { letter: "ظ", name: "za (emphatic)", sound: "emphatic voiced 'th'",                englishLike: "th — this, said more forcefully" },
    { letter: "ع", name: "ayn",   sound: "deep throat catch",                           englishLike: "no true English equivalent" },
    { letter: "غ", name: "ghayn", sound: "voiced uvular fricative",                     englishLike: "like French 'r' in \"Paris\"" },
    { letter: "ف", name: "fa",    sound: "f",                                           englishLike: "f — fish" },
    { letter: "ق", name: "qaf",   sound: "k, deep in the throat",                       englishLike: "k — kite, said further back" },
    { letter: "ك", name: "kaf",   sound: "k",                                           englishLike: "k — kite" },
    { letter: "ل", name: "lam",   sound: "l",                                           englishLike: "l — lamp" },
    { letter: "م", name: "mim",   sound: "m",                                           englishLike: "m — mom" },
    { letter: "ن", name: "nun",   sound: "n",                                           englishLike: "n — no" },
    { letter: "ه", name: "ha",    sound: "h",                                           englishLike: "h — hat" },
    { letter: "و", name: "waw",   sound: "w, or a long 'oo' vowel",                     englishLike: "w — win" },
    { letter: "ي", name: "ya",    sound: "y, or a long 'ee' vowel",                     englishLike: "y — yes" },
  ],

  farsi: [
    { letter: "ا", name: "alef",  sound: "long 'aa' vowel, or a glottal stop carrier",  englishLike: "a — father" },
    { letter: "ب", name: "be",    sound: "b",                                           englishLike: "b — boy" },
    { letter: "پ", name: "pe",    sound: "p",                                           englishLike: "p — pen" },
    { letter: "ت", name: "te",    sound: "t",                                           englishLike: "t — top" },
    { letter: "ث", name: "se",    sound: "s (spelling-only distinction in Farsi)",      englishLike: "s — sun" },
    { letter: "ج", name: "jim",   sound: "j",                                           englishLike: "j — jam" },
    { letter: "چ", name: "che",   sound: "ch",                                          englishLike: "ch — chair" },
    { letter: "ح", name: "he-ye jimi", sound: "h (spelling-only distinction in Farsi)", englishLike: "h — hat" },
    { letter: "خ", name: "khe",   sound: "raspy throat fricative",                      englishLike: "ch — Scottish \"loch\"" },
    { letter: "د", name: "dal",   sound: "d",                                           englishLike: "d — dog" },
    { letter: "ذ", name: "zal",   sound: "z (spelling-only distinction in Farsi)",      englishLike: "z — zoo" },
    { letter: "ر", name: "re",    sound: "rolled r",                                    englishLike: "rolled r, like Spanish 'r'" },
    { letter: "ز", name: "ze",    sound: "z",                                           englishLike: "z — zoo" },
    { letter: "ژ", name: "zhe",   sound: "voiced 'sh', like French 'j'",                englishLike: "s — pleasure, treasure" },
    { letter: "س", name: "sin",   sound: "s",                                           englishLike: "s — sun" },
    { letter: "ش", name: "shin",  sound: "sh",                                          englishLike: "sh — shoe" },
    { letter: "ص", name: "sad",   sound: "s (spelling-only distinction in Farsi)",      englishLike: "s — sun" },
    { letter: "ض", name: "zad",   sound: "z (spelling-only distinction in Farsi)",      englishLike: "z — zoo" },
    { letter: "ط", name: "ta",    sound: "t (spelling-only distinction in Farsi)",      englishLike: "t — top" },
    { letter: "ظ", name: "za",    sound: "z (spelling-only distinction in Farsi)",      englishLike: "z — zoo" },
    { letter: "ع", name: "eyn",   sound: "glottal catch, softer than Arabic",           englishLike: "close to the catch in \"uh-oh\"" },
    { letter: "غ", name: "gheyn", sound: "voiced uvular fricative, close to Farsi 'gh/q'", englishLike: "like French 'r' in \"Paris\"" },
    { letter: "ف", name: "fe",    sound: "f",                                           englishLike: "f — fish" },
    { letter: "ق", name: "qaf",   sound: "same as Farsi gheyn in most speech",          englishLike: "like French 'r' in \"Paris\"" },
    { letter: "ک", name: "kaf",   sound: "k",                                           englishLike: "k — kite" },
    { letter: "گ", name: "gaf",   sound: "hard g",                                      englishLike: "g — go" },
    { letter: "ل", name: "lam",   sound: "l",                                           englishLike: "l — lamp" },
    { letter: "م", name: "mim",   sound: "m",                                           englishLike: "m — mom" },
    { letter: "ن", name: "nun",   sound: "n",                                           englishLike: "n — no" },
    { letter: "و", name: "vav",   sound: "v, or a long 'oo' vowel",                     englishLike: "v — van" },
    { letter: "ه", name: "he",    sound: "h",                                           englishLike: "h — hat" },
    { letter: "ی", name: "ye",    sound: "y, or a long 'ee' vowel",                     englishLike: "y — yes" },
  ],

  bukharian: [
    { letter: "А а", name: "a",   sound: "open vowel",                                  englishLike: "a — father" , spoken: "а" },
    { letter: "Б б", name: "be",  sound: "b",                                           englishLike: "b — boy" , spoken: "бэ" },
    { letter: "В в", name: "ve",  sound: "v",                                           englishLike: "v — van" , spoken: "вэ" },
    { letter: "Г г", name: "ge",  sound: "hard g",                                      englishLike: "g — go" , spoken: "гэ" },
    { letter: "Ғ ғ", name: "ghe", sound: "voiced uvular fricative",                     englishLike: "like French 'r' in \"Paris\"" , spoken: "гхэ" },
    { letter: "Д д", name: "de",  sound: "d",                                           englishLike: "d — dog" , spoken: "дэ" },
    { letter: "Е е", name: "ye",  sound: "ye",                                          englishLike: "ye — yes" , spoken: "е" },
    { letter: "Ё ё", name: "yo",  sound: "yo",                                          englishLike: "yo — yonder" , spoken: "ё" },
    { letter: "Ж ж", name: "zhe", sound: "voiced 'sh'",                                 englishLike: "s — pleasure, treasure" , spoken: "жэ" },
    { letter: "З з", name: "ze",  sound: "z",                                           englishLike: "z — zoo" , spoken: "зэ" },
    { letter: "И и", name: "i",   sound: "close front vowel",                           englishLike: "ee — see" , spoken: "и" },
    { letter: "Ӣ ӣ", name: "i (long)", sound: "long version of 'и'",                    englishLike: "ee — see, held longer" , spoken: "и-и" },
    { letter: "Й й", name: "ye (short)", sound: "y glide",                              englishLike: "y — yes" , spoken: "и краткое" },
    { letter: "К к", name: "ka",  sound: "k",                                           englishLike: "k — kite" , spoken: "ка" },
    { letter: "Қ қ", name: "qa",  sound: "voiceless uvular stop, deeper than 'k'",      englishLike: "k, said further back in the throat" , spoken: "кха" },
    { letter: "Л л", name: "el",  sound: "l",                                           englishLike: "l — lamp" , spoken: "эль" },
    { letter: "М м", name: "em",  sound: "m",                                           englishLike: "m — mom" , spoken: "эм" },
    { letter: "Н н", name: "en",  sound: "n",                                           englishLike: "n — no" , spoken: "эн" },
    { letter: "О о", name: "o",   sound: "back rounded vowel",                          englishLike: "o — hot (British)" , spoken: "о" },
    { letter: "П п", name: "pe",  sound: "p",                                           englishLike: "p — pen" , spoken: "пэ" },
    { letter: "Р р", name: "er",  sound: "rolled r",                                    englishLike: "rolled r, like Spanish 'r'" , spoken: "эр" },
    { letter: "С с", name: "es",  sound: "s",                                           englishLike: "s — sun" , spoken: "эс" },
    { letter: "Т т", name: "te",  sound: "t",                                           englishLike: "t — top" , spoken: "тэ" },
    { letter: "У у", name: "u",   sound: "close back rounded vowel",                    englishLike: "u — flute" , spoken: "у" },
    { letter: "Ӯ ӯ", name: "u (long)", sound: "long version of 'у'",                    englishLike: "u — flute, held longer" , spoken: "у-у" },
    { letter: "Ф ф", name: "ef",  sound: "f",                                           englishLike: "f — fish" , spoken: "эф" },
    { letter: "Х х", name: "kha", sound: "raspy throat fricative",                      englishLike: "ch — Scottish \"loch\"" , spoken: "ха" },
    { letter: "Ҳ ҳ", name: "ha",  sound: "breathy h from deep in the throat",           englishLike: "stronger than English 'h'" , spoken: "хха" },
    { letter: "Ч ч", name: "che", sound: "ch",                                          englishLike: "ch — chair" , spoken: "чэ" },
    { letter: "Ҷ ҷ", name: "je",  sound: "j",                                           englishLike: "j — jam" , spoken: "джэ" },
    { letter: "Ш ш", name: "sha", sound: "sh",                                          englishLike: "sh — shoe" , spoken: "ша" },
    { letter: "Ъ ъ", name: "hamza", sound: "glottal stop marker, no sound of its own",  englishLike: "the catch in \"uh-oh\"" , spoken: "твёрдый знак" },
    { letter: "Э э", name: "e",   sound: "open-mid front vowel",                        englishLike: "e — bed" , spoken: "э" },
    { letter: "Ю ю", name: "yu",  sound: "yu",                                          englishLike: "yu — you" , spoken: "ю" },
    { letter: "Я я", name: "ya",  sound: "ya",                                          englishLike: "ya — yard" , spoken: "я" },
  ],

  // strokePath: a simplified single-stroke practice path (normalized 0..1
  // coordinates, x right / y down) approximating each letter's dominant
  // visual form — NOT an authoritative Estrangela calligraphic stroke
  // order (no citable letter-by-letter source for that was used; treat
  // as a "roughly this shape, drawn roughly this way" practice aid, same
  // caveat as the rest of this file — worth a native/heritage-speaker or
  // calligrapher spot check before relying on it as pedagogically precise).
  // strokePath coordinates below were re-derived a second time after the
  // first pass turned out disconnected from the real glyphs in the live app
  // (verified against small isolated crops, which didn't match the actual
  // 240x240 TracingCanvas rendering closely enough). This pass reads
  // landmark points directly off on-device screenshots of the real
  // TracingCanvas glyph at its actual render size. Still a simplified
  // single-stroke approximation, not authoritative calligraphy (see the
  // file-level note above).
  aramaic: [
    { letter: "ܐ", name: "alap",  sound: "silent glottal stop — carries whatever vowel is marked", englishLike: "the catch in \"uh-oh\"",
      strokePath: [{x:0.82,y:0.28},{x:0.49,y:0.49},{x:0.3,y:0.65}] },
    { letter: "ܒ", name: "bet",   sound: "b, or v when softened",                       englishLike: "b — boy",
      strokePath: [{x:0.3,y:0.38},{x:0.62,y:0.38},{x:0.7,y:0.5},{x:0.55,y:0.62},{x:0.35,y:0.58}] },
    { letter: "ܓ", name: "gamal", sound: "hard g, or a softer throat sound between vowels", englishLike: "g — go",
      strokePath: [{x:0.47,y:0.71},{x:0.82,y:0.34}] },
    { letter: "ܕ", name: "dalat", sound: "d, or 'th' (as in \"this\") when softened after a vowel", englishLike: "d — dog (or th — this)",
      strokePath: [{x:0.39,y:0.39},{x:0.54,y:0.39},{x:0.64,y:0.5},{x:0.64,y:0.71}] },
    { letter: "ܗ", name: "he",    sound: "h",                                           englishLike: "h — hat",
      strokePath: [{x:0.27,y:0.61},{x:0.4,y:0.39},{x:0.49,y:0.62},{x:0.58,y:0.42},{x:0.72,y:0.61},{x:0.69,y:0.68}] },
    { letter: "ܘ", name: "waw",   sound: "w, or a long 'oo' vowel",                     englishLike: "w — win",
      strokePath: [{x:0.54,y:0.36},{x:0.38,y:0.48},{x:0.42,y:0.67},{x:0.58,y:0.67},{x:0.64,y:0.35}] },
    { letter: "ܙ", name: "zayn",  sound: "z",                                           englishLike: "z — zoo",
      strokePath: [{x:0.51,y:0.38},{x:0.57,y:0.72}] },
    { letter: "ܚ", name: "het",   sound: "deep breathy pharyngeal h (Classical); raspy 'kh' in modern Eastern Aramaic", englishLike: "strong h (Classical) / ch — Scottish \"loch\" (modern)",
      strokePath: [{x:0.32,y:0.62},{x:0.44,y:0.44},{x:0.5,y:0.62},{x:0.6,y:0.44},{x:0.68,y:0.62},{x:0.73,y:0.46}] },
    { letter: "ܛ", name: "tet",   sound: "emphatic t",                                  englishLike: "t — top",
      strokePath: [{x:0.41,y:0.2},{x:0.69,y:0.85},{x:0.82,y:0.65},{x:0.22,y:0.58}] },
    { letter: "ܝ", name: "yod",   sound: "y, or a long 'ee' vowel",                     englishLike: "y — yes",
      strokePath: [{x:0.48,y:0.54},{x:0.56,y:0.65},{x:0.49,y:0.77}] },
    { letter: "ܟ", name: "kap",   sound: "k, or a softer throat sound between vowels",  englishLike: "k — kite",
      strokePath: [{x:0.63,y:0.41},{x:0.38,y:0.48},{x:0.35,y:0.61},{x:0.56,y:0.64},{x:0.77,y:0.88}] },
    { letter: "ܠ", name: "lamad", sound: "l",                                           englishLike: "l — lamp",
      strokePath: [{x:0.54,y:0.15},{x:0.71,y:0.64},{x:0.36,y:0.7}] },
    { letter: "ܡ", name: "mim",   sound: "m",                                           englishLike: "m — mom",
      strokePath: [{x:0.26,y:0.39},{x:0.69,y:0.42},{x:0.77,y:0.58},{x:0.58,y:0.67},{x:0.37,y:0.83}] },
    { letter: "ܢ", name: "nun",   sound: "n",                                           englishLike: "n — no",
      strokePath: [{x:0.36,y:0.62},{x:0.74,y:0.8}] },
    { letter: "ܣ", name: "semkat",sound: "s",                                           englishLike: "s — sun",
      strokePath: [{x:0.3,y:0.43},{x:0.3,y:0.6},{x:0.46,y:0.66},{x:0.46,y:0.43},{x:0.62,y:0.43},{x:0.62,y:0.6},{x:0.46,y:0.66}] },
    { letter: "ܥ", name: "ʿe",    sound: "deep throat catch",                           englishLike: "no true English equivalent",
      strokePath: [{x:0.46,y:0.37},{x:0.6,y:0.62},{x:0.8,y:0.66}] },
    { letter: "ܦ", name: "pe",    sound: "p, or f when softened",                       englishLike: "p — pen",
      strokePath: [{x:0.6,y:0.31},{x:0.46,y:0.38},{x:0.49,y:0.48},{x:0.6,y:0.43},{x:0.72,y:0.64},{x:0.28,y:0.67}] },
    { letter: "ܨ", name: "sade",  sound: "emphatic s (said deeper in the throat)",      englishLike: "s — sun, heavier and darker",
      strokePath: [{x:0.64,y:0.59},{x:0.38,y:0.67},{x:0.58,y:0.78},{x:0.35,y:0.87},{x:0.31,y:0.93}] },
    { letter: "ܩ", name: "qop",   sound: "k, deep in the throat",                       englishLike: "k — kite, said further back",
      strokePath: [{x:0.56,y:0.39},{x:0.75,y:0.54},{x:0.6,y:0.67},{x:0.27,y:0.68}] },
    { letter: "ܪ", name: "resh",  sound: "rolled r",                                    englishLike: "rolled r, like Spanish 'r'",
      strokePath: [{x:0.36,y:0.39},{x:0.49,y:0.39},{x:0.65,y:0.71}] },
    { letter: "ܫ", name: "shin",  sound: "sh",                                          englishLike: "sh — shoe",
      strokePath: [{x:0.41,y:0.4},{x:0.51,y:0.53},{x:0.65,y:0.65}] },
    { letter: "ܬ", name: "taw",   sound: "t, or 'th' (as in \"thin\") when softened after a vowel", englishLike: "t — top (or th — thin)",
      strokePath: [{x:0.42,y:0.2},{x:0.48,y:0.48},{x:0.67,y:0.53},{x:0.72,y:0.69}] },
  ],

  // Elder Futhark (c. 150–800 CE): 24 runes in the traditional fuþark order.
  // Rune names are the scholarly reconstructed Proto-Germanic forms (the
  // runes themselves are attested; their names are not recorded until later
  // Old English/Norse rune poems), and sound values are approximate.
  // Rendered with the bundled NotoSansRunic font. No strokePath yet —
  // tracing falls back to free tracing over the faint reference glyph.
  futhark: [
    { letter: "ᚠ", name: "fehu", sound: "f — rune of wealth, cattle", englishLike: "f — fox" },
    { letter: "ᚢ", name: "uruz", sound: "u — rune of aurochs", englishLike: "oo — moon" },
    { letter: "ᚦ", name: "thurisaz", sound: "th (as in thorn) — rune of giant", englishLike: "th — thing" },
    { letter: "ᚨ", name: "ansuz", sound: "a — rune of a god", englishLike: "a — father" },
    { letter: "ᚱ", name: "raidō", sound: "r — rune of ride, journey", englishLike: "r — road" },
    { letter: "ᚲ", name: "kaunan", sound: "k — rune of torch, ulcer", englishLike: "k — kite" },
    { letter: "ᚷ", name: "gebō", sound: "g — rune of gift", englishLike: "g — gift" },
    { letter: "ᚹ", name: "wunjō", sound: "w — rune of joy", englishLike: "w — win" },
    { letter: "ᚺ", name: "hagalaz", sound: "h — rune of hail", englishLike: "h — hat" },
    { letter: "ᚾ", name: "naudiz", sound: "n — rune of need, constraint", englishLike: "n — need" },
    { letter: "ᛁ", name: "isaz", sound: "i — rune of ice", englishLike: "ee — machine" },
    { letter: "ᛃ", name: "jēran", sound: "y — rune of year, harvest", englishLike: "y — year" },
    { letter: "ᛇ", name: "eihwaz", sound: "a long 'ee/ai' vowel — rune of yew tree", englishLike: "no exact English equivalent" },
    { letter: "ᛈ", name: "perþō", sound: "p — rune of uncertain; perhaps a fruit tree or dice cup", englishLike: "p — pen" },
    { letter: "ᛉ", name: "algiz", sound: "z / R (a rhotic 's') — rune of elk (or protection)", englishLike: "z — zoo" },
    { letter: "ᛊ", name: "sōwilō", sound: "s — rune of sun", englishLike: "s — sun" },
    { letter: "ᛏ", name: "tiwaz", sound: "t — rune of the god Tyr", englishLike: "t — top" },
    { letter: "ᛒ", name: "berkanan", sound: "b — rune of birch", englishLike: "b — boy" },
    { letter: "ᛖ", name: "ehwaz", sound: "e — rune of horse", englishLike: "e — bed" },
    { letter: "ᛗ", name: "mannaz", sound: "m — rune of man, human", englishLike: "m — man" },
    { letter: "ᛚ", name: "laguz", sound: "l — rune of water, lake", englishLike: "l — lamp" },
    { letter: "ᛜ", name: "ingwaz", sound: "ng — rune of the god Ing", englishLike: "ng — sing" },
    { letter: "ᛞ", name: "dagaz", sound: "d — rune of day", englishLike: "d — dog" },
    { letter: "ᛟ", name: "ōþalan", sound: "o — rune of heritage, estate", englishLike: "o — Norse 'oh'" },
  ],

  // Sogdian used the Sogdian script (a Unicode block descended from Aramaic,
  // via Syriac) — but Android's text shaper (HarfBuzz) can't reliably shape
  // it even with the bundled NotoSansSogdian font (see the note in App.js's
  // fetchLesson — this is a known, pre-existing platform limitation, not
  // something fixable from JS). An earlier version of this data used the
  // real Sogdian Unicode codepoints directly and rendered as tofu boxes on
  // device; it also had the codepoint-to-letter mapping wrong (verified
  // against the font's own cmap — U+10F33 is "He", not "Daleth"). Using the
  // standard scholarly transliteration (the convention used in Sogdian
  // philology, e.g. Sims-Williams' grammars) instead sidesteps the rendering
  // bug entirely and is the accurate, citable representation either way.
  sogdian: [
    { letter: "ʾ", name: "aleph",  sound: "vowel carrier, similar role to Aramaic alap", englishLike: "the catch in \"uh-oh\"" },
    { letter: "β", name: "beth",   sound: "b, or a soft 'v' between vowels",             englishLike: "b — boy" },
    { letter: "γ", name: "gimel",  sound: "hard g, or a soft throat sound between vowels", englishLike: "g — go" },
    { letter: "δ", name: "daleth", sound: "d, or a soft 'th' between vowels",            englishLike: "d — dog" },
    { letter: "h", name: "he",     sound: "h",                                           englishLike: "h — hat" },
    { letter: "w", name: "waw",    sound: "w, or a long 'oo' vowel",                     englishLike: "w — win" },
    { letter: "z", name: "zayin",  sound: "z",                                           englishLike: "z — zoo" },
    { letter: "ḥ", name: "heth",   sound: "raspy throat fricative",                      englishLike: "ch — Scottish \"loch\"" },
    { letter: "y", name: "yodh",   sound: "y, or a long 'ee' vowel",                     englishLike: "y — yes" },
    { letter: "k", name: "kaph",   sound: "k",                                           englishLike: "k — kite" },
    { letter: "l", name: "lamedh", sound: "l",                                           englishLike: "l — lamp" },
    { letter: "m", name: "mem",    sound: "m",                                           englishLike: "m — mom" },
    { letter: "n", name: "nun",    sound: "n",                                           englishLike: "n — no" },
    { letter: "s", name: "samekh", sound: "s",                                           englishLike: "s — sun" },
    { letter: "ʿ", name: "ayin",   sound: "deep throat catch",                           englishLike: "no true English equivalent" },
    { letter: "p", name: "pe",     sound: "p",                                           englishLike: "p — pen" },
    { letter: "c", name: "sadhe",  sound: "emphatic s",                                  englishLike: "ts — cats" },
    { letter: "r", name: "resh",   sound: "rolled r",                                    englishLike: "rolled r, like Spanish 'r'" },
    { letter: "š", name: "shin",   sound: "sh",                                          englishLike: "sh — shoe" },
    { letter: "t", name: "taw",    sound: "t",                                           englishLike: "t — top" },
  ],

  // Modern Eastern Armenian alphabet (reformed orthography: 38 base letters + և = 39).
  // `spoken` carries the standard Armenian letter name so an hy-AM TTS voice reads each
  // letter's name cleanly instead of reading the uppercase/lowercase pair twice.
  armenian: [
    { letter: "Ա ա",  name: "ayb",   sound: "open vowel",                                         englishLike: "a — father",                    spoken: "այբ" },
    { letter: "Բ բ",  name: "ben",   sound: "b",                                                  englishLike: "b — boy",                       spoken: "բեն" },
    { letter: "Գ գ",  name: "gim",   sound: "hard g",                                             englishLike: "g — go",                        spoken: "գիմ" },
    { letter: "Դ դ",  name: "da",    sound: "d",                                                  englishLike: "d — dog",                       spoken: "դա" },
    { letter: "Ե ե",  name: "yech",  sound: "'ye' at word start, 'e' inside words",               englishLike: "ye — yes / e — bed",            spoken: "եչ" },
    { letter: "Զ զ",  name: "za",    sound: "z",                                                  englishLike: "z — zoo",                       spoken: "զա" },
    { letter: "Է է",  name: "e",     sound: "mid front vowel (always 'e', never 'ye')",           englishLike: "e — bed",                       spoken: "է" },
    { letter: "Ը ը",  name: "et",    sound: "short neutral schwa vowel",                          englishLike: "a — sofa",                      spoken: "ըթ" },
    { letter: "Թ թ",  name: "to",    sound: "aspirated t (with a puff of air)",                   englishLike: "t — top",                       spoken: "թո" },
    { letter: "Ժ ժ",  name: "zhe",   sound: "voiced 'sh', like French 'j'",                       englishLike: "s — pleasure, treasure",        spoken: "ժե" },
    { letter: "Ի ի",  name: "ini",   sound: "close front vowel",                                  englishLike: "ee — machine",                  spoken: "ինի" },
    { letter: "Լ լ",  name: "lyun",  sound: "l",                                                  englishLike: "l — lamp",                      spoken: "լյուն" },
    { letter: "Խ խ",  name: "khe",   sound: "raspy throat fricative",                             englishLike: "ch — Scottish \"loch\"",         spoken: "խե" },
    { letter: "Ծ ծ",  name: "tsa",   sound: "unaspirated (tense) ts",                             englishLike: "ts — cats (without puff)",      spoken: "ծա" },
    { letter: "Կ կ",  name: "ken",   sound: "unaspirated k",                                      englishLike: "k — sky",                       spoken: "կեն" },
    { letter: "Հ հ",  name: "ho",    sound: "h",                                                  englishLike: "h — hat",                       spoken: "հո" },
    { letter: "Ձ ձ",  name: "dza",   sound: "dz",                                                 englishLike: "ds — kids",                     spoken: "ձա" },
    { letter: "Ղ ղ",  name: "ghat",  sound: "voiced uvular fricative",                            englishLike: "like French 'r' in \"Paris\"",  spoken: "ղատ" },
    { letter: "Ճ ճ",  name: "che",   sound: "unaspirated (tense) ch",                             englishLike: "ch — chair (without puff)",     spoken: "ճե" },
    { letter: "Մ մ",  name: "men",   sound: "m",                                                  englishLike: "m — mom",                       spoken: "մեն" },
    { letter: "Յ յ",  name: "yi",    sound: "y glide",                                            englishLike: "y — yes",                       spoken: "յի" },
    { letter: "Ն ն",  name: "nu",    sound: "n",                                                  englishLike: "n — no",                        spoken: "նու" },
    { letter: "Շ շ",  name: "sha",   sound: "sh",                                                 englishLike: "sh — shoe",                     spoken: "շա" },
    { letter: "Ո ո",  name: "vo",    sound: "'vo' at word start, 'o' inside words",               englishLike: "vo — vote / o — more",          spoken: "ո" },
    { letter: "Չ չ",  name: "cha",   sound: "aspirated ch (with a puff of air)",                  englishLike: "ch — chair",                    spoken: "չա" },
    { letter: "Պ պ",  name: "pe",    sound: "unaspirated p",                                      englishLike: "p — spy",                       spoken: "պե" },
    { letter: "Ջ ջ",  name: "je",    sound: "j",                                                  englishLike: "j — jam",                       spoken: "ջե" },
    { letter: "Ռ ռ",  name: "ra",    sound: "strongly rolled r",                                  englishLike: "rolled r, like Spanish 'rr'",   spoken: "ռա" },
    { letter: "Ս ս",  name: "se",    sound: "s",                                                  englishLike: "s — sun",                       spoken: "սե" },
    { letter: "Վ վ",  name: "vev",   sound: "v",                                                  englishLike: "v — van",                       spoken: "վեվ" },
    { letter: "Տ տ",  name: "tyun",  sound: "unaspirated t",                                      englishLike: "t — stop",                      spoken: "տյուն" },
    { letter: "Ր ր",  name: "re",    sound: "soft tapped r",                                      englishLike: "like 'tt' in American \"butter\"", spoken: "րե" },
    { letter: "Ց ց",  name: "tso",   sound: "aspirated ts (with a puff of air)",                  englishLike: "ts — cats",                     spoken: "ցո" },
    { letter: "Ւ ւ",  name: "vyun",  sound: "paired with ո as ու ('oo'); historically 'w'/'v'",   englishLike: "oo — moon (in ու)",             spoken: "վյուն" },
    { letter: "Փ փ",  name: "pyur",  sound: "aspirated p (with a puff of air)",                   englishLike: "p — pen",                       spoken: "փյուր" },
    { letter: "Ք ք",  name: "ke",    sound: "aspirated k (with a puff of air)",                   englishLike: "k — kite",                      spoken: "քե" },
    { letter: "Եվ և", name: "yev",   sound: "ligature: 'yev' at word start, 'ev' inside words",   englishLike: "ev — ever",                     spoken: "և" },
    { letter: "Օ օ",  name: "o",     sound: "rounded 'o' (always 'o', never 'vo')",                englishLike: "o — more",                      spoken: "օ" },
    { letter: "Ֆ ֆ",  name: "fe",    sound: "f",                                                  englishLike: "f — fish",                      spoken: "ֆե" },
  ],
};

// Which languages already have a trustworthy TTS locale (see SPEECH_LOCALE in
// App.js) — only those get an audio button on the alphabet screen, so we
// never mispronounce a letter through a wrong-language fallback voice.
export const ALPHABET_TTS_LANGS = new Set(["farsi", "arabic", "uzbek", "hebrew", "armenian"]);
