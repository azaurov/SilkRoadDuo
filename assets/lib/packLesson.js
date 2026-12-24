// A fresh shuffled lesson from a generated pack (see scripts/generate-lessons.mjs), or null if
// there is no pack for this language and topic.
import { LESSON_PACKS } from "./lessonPacks";
import { buildLesson } from "./staticLessons";

export function packLesson(langId, topicId) {
  const pack = LESSON_PACKS[langId]?.[topicId];
  if (!pack) return null;
  return buildLesson(pack.pool, pack.phrases, { hasNative: pack.pool[0].length === 3 });
}
