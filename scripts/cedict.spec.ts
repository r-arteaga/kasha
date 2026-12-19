import { describe, expect, it } from 'vitest';
import { buildDictionary, literalGloss, normalizePinyin } from './cedict.mts';

const SOURCE = `# CC-CEDICT
你好 你好 [ni3 hao3] /hello; hi/
是 是 [shi4] /to be (followed by substantives only)/correct; right; true/
學生 学生 [xue2 sheng5] /student; schoolchild/
嗎 吗 [ma5] /(question particle for "yes-no" questions)/
了 了 [le5] /(completed action marker)/(modal particle indicating change of state)/
了 了 [liao3] /to finish/variant of 瞭|了[liao3]/
行 行 [xing2] /(bound form) to walk; to go/(literary) trip; journey/
他 他 [ta1] /he; him/
他們 他们 [ta1 men5] /they; them/
他 他 [Ta1] /surname Ta/
李 李 [Li3] /surname Li/
`;

describe('literalGloss', () => {
  it('keeps the first meaning and adds the second one while both stay short', () => {
    expect(literalGloss(['to be', 'correct; right'])).toBe('to be; correct; right');
    expect(literalGloss(['to go', 'to walk'])).toBe('to go; to walk');
  });

  it('drops the usage labels, so a verb reads "to walk" and not "(bound form) to walk"', () => {
    expect(literalGloss(['(bound form) to walk; to go', '(literary) trip'])).toBe('to walk; to go; trip');
  });

  it('keeps a sense that is only a note, like a particle, and skips the ones that only point elsewhere', () => {
    expect(literalGloss(['(question particle for "yes-no" questions)'])).toBe('(question particle for "yes-no" questions)');
    expect(literalGloss(['variant of 瞭|了[liao3]', 'to finish'])).toBe('to finish');
    expect(literalGloss(['surname Li'])).toBeNull();
  });

  it('drops the note after a meaning, which is for dictionary readers', () => {
    expect(literalGloss(['to be (followed by substantives only)'])).toBe('to be');
  });

  it('cuts a very long meaning at a word', () => {
    expect(literalGloss(['one two three four five six seven eight nine ten eleven twelve'])).toBe(
      'one two three four five six seven eight…',
    );
  });
});

describe('buildDictionary', () => {
  const dictionary = buildDictionary(SOURCE);

  it('finds a word by its simplified or its traditional form', () => {
    expect(dictionary['学生']).toBe('student; schoolchild');
    expect(dictionary['學生']).toBe('student; schoolchild');
    expect(dictionary['吗']).toBe('(question particle for "yes-no" questions)');
  });

  it('keeps one meaning for each reading of a word read in more than one way', () => {
    expect(dictionary['了']).toEqual([
      ['le5', '(completed action marker)'],
      ['liao3', 'to finish'],
    ]);
  });

  it('leaves out names, which say nothing about a word', () => {
    expect(dictionary['李']).toBeUndefined();
    expect(dictionary['他']).toBe('he; him');
  });
});

describe('normalizePinyin', () => {
  it('writes readings as the app compares them', () => {
    expect(normalizePinyin('Ni3 hao3')).toBe('ni3hao3');
    expect(normalizePinyin('lu:4')).toBe('lv4');
    expect(normalizePinyin("xi1 an1")).toBe('xi1an1');
  });
});
