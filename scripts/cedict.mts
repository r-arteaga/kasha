// Turns CC-CEDICT (https://www.mdbg.net/chinese/dictionary?page=cc-cedict, CC BY-SA 4.0) into the small
// dictionary the app ships in public/dict/cedict.json: for every word, the short literal meaning shown under
// each spoken word of a Chinese sentence. Run it with `npm run dict -- <path to cedict_ts.u8>`.

/** One word's meanings: a single text, or one per reading when the word is read in more than one way. */
export type Entry = string | [pinyin: string, gloss: string][];
export type Dictionary = Record<string, Entry>;

/** Longest word kept; longer lines are idioms and names that a spoken word never is. */
const MAX_WORD = 3;
const MAX_GLOSS = 44;
const LINE = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/$/;

/** Senses that only point somewhere else or name who carries the word say nothing about its meaning. */
const NOT_A_MEANING =
  /^(CL:|see |see also |(?:\w+ )?variant (?:of|form)|erhua variant of |abbr\. for |also written |Taiwan pr\.|used in |surname |\(surname)/i;

/** "(bound form) to walk" → "to walk"; "(literary) trip" → "trip"; a sense that is only a note stays whole. */
function cleanSense(sense: string): string {
  const text = sense
    .replace(/^(\((?:bound form|literary|colloquial|dialect|slang|Tw|archaic|old|honorific|polite|formal|coll\.|TCM|Buddhism|dialect)\)\s*)+/i, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    // A note after the meaning ("to be (followed by substantives only)") is for dictionary readers, not for this.
    .replace(/(?<=\S)\s*\([^)]*\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text || sense.trim();
}

/** The first meaning, plus the second when both stay short: enough to read a sentence word by word. */
export function literalGloss(senses: readonly string[]): string | null {
  const meanings = senses.filter((sense) => !NOT_A_MEANING.test(sense)).map(cleanSense);
  if (meanings.length === 0) return null;
  let gloss = meanings[0];
  if (meanings[1] && gloss.length + meanings[1].length + 2 <= 24) gloss += `; ${meanings[1]}`;
  if (gloss.length <= MAX_GLOSS) return gloss;
  const cut = gloss.slice(0, MAX_GLOSS - 1);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 0 ? space : cut.length).trimEnd()}…`;
}

/** A CEDICT reading ("ni3 hao3", "lu:4") written the way the app compares them: "ni3hao3", "lv4". */
export function normalizePinyin(pinyin: string): string {
  return pinyin.toLowerCase().replace(/u:|ü/g, 'v').replace(/[\s']/g, '');
}

export function buildDictionary(source: string): Dictionary {
  const readings = new Map<string, Map<string, string>>();
  for (const line of source.split('\n')) {
    if (line.startsWith('#')) continue;
    const match = LINE.exec(line.trim());
    if (!match) continue;
    const [, traditional, simplified, pinyin, senses] = match;
    if ([...simplified].length > MAX_WORD) continue;
    const gloss = literalGloss(senses.split('/'));
    if (!gloss) continue;
    for (const word of new Set([simplified, traditional])) {
      const byReading = readings.get(word) ?? new Map<string, string>();
      const key = normalizePinyin(pinyin);
      if (!byReading.has(key)) byReading.set(key, gloss);
      readings.set(word, byReading);
    }
  }
  const dictionary: Dictionary = {};
  for (const [word, byReading] of readings) {
    const all = [...byReading];
    dictionary[word] = all.length === 1 ? all[0][1] : all;
  }
  return dictionary;
}
