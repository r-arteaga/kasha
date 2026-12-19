import type { ReadableSentence } from '../transliteration/word-readings';

// The literal meaning of each word of a Chinese sentence, taken from CC-CEDICT (CC BY-SA 4.0,
// https://www.mdbg.net/chinese/dictionary?page=cc-cedict) trimmed by scripts/cedict.mts into public/dict/cedict.json.
// Offline: the service worker keeps the file after the first time, and nothing here touches the network but that.

/** One word's meanings: a single text, or one per reading when the word is read in more than one way. */
export type DictionaryEntry = string | [pinyin: string, gloss: string][];
export type CedictDictionary = Record<string, DictionaryEntry>;

/** A spoken word with its literal meaning (in English, as the dictionary has it); null when it has none. */
export interface LiteralWord {
  text: string;
  pinyin: string;
  gloss: string | null;
}

const DICTIONARY_URL = 'dict/cedict.json';

let loading: Promise<CedictDictionary> | null = null;

/** Fetched once for the whole session; a failure is forgotten so the next try asks again. */
export function loadDictionary(fetcher: typeof fetch = fetch): Promise<CedictDictionary> {
  loading ??= fetcher(DICTIONARY_URL)
    .then((response) => {
      if (!response.ok) throw new Error(`Dictionary answered ${response.status}`);
      return response.json() as Promise<CedictDictionary>;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** For tests: forgets the dictionary kept from an earlier load. */
export function forgetDictionary(): void {
  loading = null;
}

const HAN = /\p{Script=Han}/u;

const TONE_MARKS: Record<string, [letter: string, tone: string]> = {};
for (const [letter, marks] of Object.entries({
  a: 'āáǎà',
  e: 'ēéěè',
  i: 'īíǐì',
  o: 'ōóǒò',
  u: 'ūúǔù',
  v: 'ǖǘǚǜ',
})) {
  [...marks].forEach((mark, i) => (TONE_MARKS[mark] = [letter, String(i + 1)]));
}

/**
 * A reading reduced to what tells readings apart: its letters (ü as v) and the tones it marks. The neutral tone
 * has no mark and no number, so it drops out on both sides: "ma5" and "ma" are the same reading.
 */
function readingKey(letters: string, tones: string): string {
  return `${letters}|${tones}`;
}

/** The key of a reading as pinyin-pro writes it ("niúnǎi"). */
export function markedPinyinKey(pinyin: string): string {
  let letters = '';
  let tones = '';
  for (const character of pinyin.toLowerCase().normalize('NFC')) {
    const mark = TONE_MARKS[character];
    if (mark) {
      letters += mark[0];
      tones += mark[1];
    } else if (character === 'ü') letters += 'v';
    else if (/[a-z]/.test(character)) letters += character;
  }
  return readingKey(letters, tones);
}

/** The key of a reading as the dictionary writes it ("ni3hao3", "lv4"). */
function numberedPinyinKey(pinyin: string): string {
  return readingKey(pinyin.replace(/\d/g, ''), pinyin.replace(/[^1-4]/g, ''));
}

/** The meaning of `word` as read `pinyin`: the dictionary's entry for that reading, else its first one. */
function lookUp(dictionary: CedictDictionary, word: string, pinyin: string): string | null {
  const entry = dictionary[word];
  if (entry === undefined) return null;
  if (typeof entry === 'string') return entry;
  const key = markedPinyinKey(pinyin);
  return (entry.find(([reading]) => numberedPinyinKey(reading) === key) ?? entry[0])?.[1] ?? null;
}

/**
 * The meaning of a word the dictionary has no entry for: its longest known pieces from the left, joined with
 * " + " (a word of the voice's that is really two: 想法 + 吧). Null when none of it is known.
 */
function piecesGloss(dictionary: CedictDictionary, word: string): string | null {
  const characters = [...word];
  const meanings: string[] = [];
  for (let start = 0; start < characters.length; ) {
    let length = characters.length - start;
    while (length > 0 && dictionary[characters.slice(start, start + length).join('')] === undefined) length--;
    if (length === 0) {
      start++;
      continue;
    }
    const piece = characters.slice(start, start + length).join('');
    const meaning = lookUp(dictionary, piece, '');
    if (meaning) meanings.push(meaning);
    start += length;
  }
  return meanings.length > 0 ? meanings.join(' + ') : null;
}

/**
 * Each spoken word of the sentence with its literal meaning, in the order of the text; the words that are only
 * punctuation or Latin letters are left out. `readings` are the words' pinyin (to pick the right meaning of 了,
 * 行, 的), in the order of the sentence's words; without them the dictionary's first reading is used.
 */
export function literalWords(
  sentence: ReadableSentence,
  readings: readonly string[] | null,
  dictionary: CedictDictionary,
): LiteralWord[] {
  const result: LiteralWord[] = [];
  sentence.words.forEach((word, index) => {
    const text = sentence.text.slice(word.charStart, word.charEnd).trim();
    if (!HAN.test(text)) return;
    const pinyin = readings?.[index] ?? '';
    result.push({ text, pinyin, gloss: lookUp(dictionary, text, pinyin) ?? piecesGloss(dictionary, text) });
  });
  return result;
}
