import { myMemoryTranslate, pickTranslation } from './mymemory-client';

function answer(body: unknown, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

const human = (translation: string) => ({ translation, 'created-by': 'MateCat', match: 0.97, quality: 74 });
const machine = (translation: string) => ({ translation, 'created-by': 'MT!', match: 0.85, quality: 70 });

describe('pickTranslation', () => {
  it('prefers the machine translation over a human one from the shared memory (你呢？ → "Тебя.")', () => {
    const body = {
      responseStatus: 200,
      responseData: { translatedText: 'Тебя.' },
      matches: [human('Тебя.'), machine('А ты?')],
    };

    expect(pickTranslation(body)).toBe('А ты?');
  });

  it('takes the main answer, tidied, when there is no machine translation', () => {
    const tidy = (text: string) =>
      pickTranslation({ responseStatus: 200, responseData: { translatedText: text }, matches: [human(text)] });

    expect(tidy(' Здравствуйте. ')).toBe('Здравствуйте.');
    expect(tidy('— Да.')).toBe('Да.');
    expect(tidy('「Мне очень жаль.')).toBe('Мне очень жаль.');
  });

  it('decodes the HTML entities the service sometimes sends', () => {
    const body = { responseStatus: 200, responseData: { translatedText: 'I&#39;m &quot;fine&quot; &amp; you?' } };

    expect(pickTranslation(body)).toBe('I\'m "fine" & you?');
  });

  it('refuses an answer that is not a translation: quota used up, error status, empty text', () => {
    expect(() =>
      pickTranslation({
        responseStatus: 429,
        responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.' },
      }),
    ).toThrow();
    expect(() =>
      pickTranslation({ responseStatus: 200, responseData: { translatedText: 'MYMEMORY WARNING: SOMETHING' } }),
    ).toThrow();
    expect(() => pickTranslation({ responseStatus: '403', responseData: { translatedText: 'INVALID LANGUAGE PAIR' } })).toThrow();
    expect(() => pickTranslation({ responseStatus: 200, quotaFinished: true, responseData: { translatedText: 'x' } })).toThrow();
    expect(() => pickTranslation({ responseStatus: 200, responseData: { translatedText: '  ' } })).toThrow();
  });
});

describe('myMemoryTranslate', () => {
  it('asks for one sentence from the kasha’s language into the app’s', async () => {
    let asked = '';
    const fetcher = (async (url: string) => {
      asked = url;
      return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: 'По выходным я часто бегаю в парке.' } }));
    }) as unknown as typeof fetch;

    const text = await myMemoryTranslate('周末我常常去公园跑步。', 'zh-CN', 'ru', { fetch: fetcher });

    expect(text).toBe('По выходным я часто бегаю в парке.');
    const url = new URL(asked);
    expect(url.origin + url.pathname).toBe('https://api.mymemory.translated.net/get');
    expect(url.searchParams.get('q')).toBe('周末我常常去公园跑步。');
    expect(url.searchParams.get('langpair')).toBe('zh-CN|ru');
  });

  it('fails when the service answers with an HTTP error', async () => {
    await expect(myMemoryTranslate('你好。', 'zh-CN', 'es', { fetch: answer({}, 503) })).rejects.toThrow();
  });
});
