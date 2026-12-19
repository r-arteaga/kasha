import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type CedictDictionary,
  forgetDictionary,
  literalWords,
  loadDictionary,
  markedPinyinKey,
} from './literal-gloss';

const DICTIONARY: CedictDictionary = {
  你: 'you',
  是: 'to be',
  学生: 'student; schoolchild',
  吗: [
    ['ma2', 'what?'],
    ['ma5', '(question particle for "yes-no" questions)'],
  ],
  了: [
    ['le5', '(completed action marker)'],
    ['liao3', 'to finish'],
  ],
  想: 'to think',
  法: 'law; method',
};

/** 你是学生吗？ as the voice reports it: four words and the mark. */
const QUESTION = {
  text: '你是学生吗？',
  words: [
    { charStart: 0, charEnd: 1 },
    { charStart: 1, charEnd: 2 },
    { charStart: 2, charEnd: 4 },
    { charStart: 4, charEnd: 5 },
  ],
};

describe('literalWords', () => {
  it('gives each spoken word its own meaning, in the order of the sentence', () => {
    const words = literalWords(QUESTION, ['nǐ', 'shì', 'xuésheng', 'ma'], DICTIONARY);

    expect(words.map((word) => [word.text, word.pinyin, word.gloss])).toEqual([
      ['你', 'nǐ', 'you'],
      ['是', 'shì', 'to be'],
      ['学生', 'xuésheng', 'student; schoolchild'],
      ['吗', 'ma', '(question particle for "yes-no" questions)'],
    ]);
  });

  it('picks the meaning of the reading the sentence has, not the dictionary first one', () => {
    const sentence = { text: '了', words: [{ charStart: 0, charEnd: 1 }] };

    expect(literalWords(sentence, ['liǎo'], DICTIONARY)[0].gloss).toBe('to finish');
    expect(literalWords(sentence, ['le'], DICTIONARY)[0].gloss).toBe('(completed action marker)');
    expect(literalWords(sentence, null, DICTIONARY)[0].gloss).toBe('(completed action marker)');
  });

  it('leaves out the punctuation and the Latin words, which have nothing to translate', () => {
    const sentence = {
      text: '你，iPhone',
      words: [
        { charStart: 0, charEnd: 1 },
        { charStart: 1, charEnd: 2 },
        { charStart: 2, charEnd: 8 },
      ],
    };

    expect(literalWords(sentence, null, DICTIONARY).map((word) => word.text)).toEqual(['你']);
  });

  it('splits a word the dictionary does not have into the pieces it knows', () => {
    const sentence = { text: '想法', words: [{ charStart: 0, charEnd: 2 }] };

    expect(literalWords(sentence, null, DICTIONARY)[0].gloss).toBe('to think + law; method');
  });

  it('has no meaning for a word it knows nothing of, and says so with null', () => {
    const sentence = { text: '龘', words: [{ charStart: 0, charEnd: 1 }] };

    expect(literalWords(sentence, null, DICTIONARY)[0].gloss).toBeNull();
  });
});

describe('markedPinyinKey', () => {
  it('reduces pinyin to its letters and marked tones, so it compares with the dictionary readings', () => {
    expect(markedPinyinKey('niúnǎi')).toBe('niunai|23');
    expect(markedPinyinKey('nǚ')).toBe('nv|3');
    expect(markedPinyinKey('ma')).toBe('ma|');
  });
});

describe('loadDictionary', () => {
  afterEach(() => forgetDictionary());

  it('fetches the dictionary once and keeps it for the whole session', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(DICTIONARY) });

    expect(await loadDictionary(fetcher)).toBe(DICTIONARY);
    expect(await loadDictionary(fetcher)).toBe(DICTIONARY);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('asks again after a failure, so being offline once does not break it for good', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(DICTIONARY) });

    await expect(loadDictionary(fetcher)).rejects.toThrow('503');
    expect(await loadDictionary(fetcher)).toBe(DICTIONARY);
  });
});
