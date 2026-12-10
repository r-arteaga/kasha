import { TestBed } from '@angular/core/testing';
import {
  KEPT_TRANSLATIONS,
  SentenceTranslator,
  TRANSLATE,
  type SentenceTranslation,
  type TranslateFn,
  translationTarget,
} from './sentence-translator';

const SENTENCES = ['周末我常常去公园跑步。', '这是我的新家。'];

function translatorWith(translate: TranslateFn): SentenceTranslator {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [{ provide: TRANSLATE, useValue: translate }] });
  return TestBed.inject(SentenceTranslator);
}

async function translateAll(translator: SentenceTranslator, texts: string[], signal?: AbortSignal) {
  const results: SentenceTranslation[] = [];
  await translator.translateAll(texts, 'zh-CN', 'es', (index, result) => (results[index] = result), signal);
  return results;
}

describe('translationTarget', () => {
  it('translates into the app’s language, and not at all when the kasha is already in it', () => {
    expect(translationTarget('zh-CN', 'es')).toBe('es');
    expect(translationTarget('ko-KR', 'ru')).toBe('ru');
    expect(translationTarget('de-DE', 'en')).toBe('en');
    expect(translationTarget('es-ES', 'es')).toBeNull();
    expect(translationTarget('es-MX', 'es')).toBeNull();
    expect(translationTarget('en-US', 'en')).toBeNull();
  });
});

describe('SentenceTranslator', () => {
  beforeEach(() => localStorage.clear());

  it('translates each sentence once and keeps it on the phone for the next time', async () => {
    const asked: string[] = [];
    const translator = translatorWith(async (text, from, to) => {
      asked.push(`${text} ${from}>${to}`);
      return `[${text}]`;
    });

    expect(await translateAll(translator, SENTENCES)).toEqual([
      { state: 'done', text: '[周末我常常去公园跑步。]' },
      { state: 'done', text: '[这是我的新家。]' },
    ]);
    expect(asked).toEqual(['周末我常常去公园跑步。 zh-CN>es', '这是我的新家。 zh-CN>es']);

    const later = translatorWith(async () => {
      throw new Error('should not ask again');
    });
    expect(later.cached('这是我的新家。', 'zh-CN', 'es')).toBe('[这是我的新家。]');
    expect(await translateAll(later, SENTENCES)).toEqual([
      { state: 'done', text: '[周末我常常去公园跑步。]' },
      { state: 'done', text: '[这是我的新家。]' },
    ]);
  });

  it('reports a sentence it could not translate, and tries it again next time', async () => {
    const failing = translatorWith(async (text) => {
      if (text === '这是我的新家。') throw new Error('quota');
      return 'ok';
    });
    expect(await translateAll(failing, SENTENCES)).toEqual([{ state: 'done', text: 'ok' }, { state: 'failed' }]);

    let askedAgain = false;
    const later = translatorWith(async () => {
      askedAgain = true;
      return 'Esta es mi casa nueva.';
    });
    expect(later.cached('这是我的新家。', 'zh-CN', 'es')).toBeNull();
    await translateAll(later, ['这是我的新家。']);
    expect(askedAgain).toBe(true);
  });

  it('asks for a few sentences at a time, not the whole text at once', async () => {
    let inFlight = 0;
    let most = 0;
    const translator = translatorWith(async (text) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return text;
    });

    await translateAll(translator, Array.from({ length: 10 }, (_, i) => `句子${i}。`));

    expect(most).toBe(3);
  });

  it('stops asking when she leaves the kasha', async () => {
    const controller = new AbortController();
    let asked = 0;
    const translator = translatorWith(async (text) => {
      asked += 1;
      controller.abort();
      return text;
    });

    await translateAll(translator, Array.from({ length: 10 }, (_, i) => `句子${i}。`), controller.signal);

    expect(asked).toBeLessThanOrEqual(3);
  });

  it(`keeps only the last ${KEPT_TRANSLATIONS} translations on the phone`, async () => {
    const translator = translatorWith(async (text) => text);
    const texts = Array.from({ length: KEPT_TRANSLATIONS + 1 }, (_, i) => `句子${i}。`);

    await translateAll(translator, texts);

    const later = translatorWith(async (text) => text);
    expect(later.cached('句子0。', 'zh-CN', 'es')).toBeNull();
    expect(later.cached(`句子${KEPT_TRANSLATIONS}。`, 'zh-CN', 'es')).toBe(`句子${KEPT_TRANSLATIONS}。`);
  });
});
