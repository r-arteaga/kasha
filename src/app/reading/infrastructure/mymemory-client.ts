// MyMemory (Translated), free and without an account: about 5000 characters a day for each phone. The phone asks
// it directly (the service allows any website), one sentence per request, as its terms ask ("no more than one
// paragraph at once"). It keeps every sentence it is sent. https://mymemory.translated.net/doc/spec.php

const ENDPOINT = 'https://api.mymemory.translated.net/get';

/** The parts of MyMemory's answer the app reads. */
export interface MyMemoryAnswer {
  responseStatus?: number | string;
  quotaFinished?: boolean | null;
  responseData?: { translatedText?: string | null };
  matches?: readonly { translation?: string; 'created-by'?: string }[];
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? entity;
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
  });
}

/** Human memories sometimes come from subtitles or dialogue: "— Да.", "「Мне очень жаль.", spaces around. */
function tidy(text: string): string {
  let result = decodeEntities(text).trim().replace(/^[—–-]\s*/, '');
  if (result.startsWith('「') && !result.includes('」')) result = result.slice(1);
  if (result.endsWith('」') && !result.includes('「')) result = result.slice(0, -1);
  return result.trim();
}

/**
 * The translation to show. The machine translation when the answer has one: the shared human memory sometimes
 * wins with a wrong match for short phrases (你呢？ "Тебя." instead of "А ты?", 잘 지내요? "doing well").
 * Throws when the answer is not a translation (quota used up, language not supported, empty).
 */
export function pickTranslation(answer: MyMemoryAnswer): string {
  if (Number(answer.responseStatus) !== 200 || answer.quotaFinished === true) {
    throw new Error(`MyMemory answered ${answer.responseStatus}`);
  }
  const machine = answer.matches?.find((match) => match['created-by'] === 'MT!' && match.translation?.trim());
  const text = tidy(machine?.translation ?? answer.responseData?.translatedText ?? '');
  if (!text || text.startsWith('MYMEMORY WARNING')) throw new Error('MyMemory gave no translation');
  return text;
}

/** One sentence, from the kasha's language (as the voice names it, zh-CN) into the app's (es, en, ru). */
export async function myMemoryTranslate(
  text: string,
  from: string,
  to: string,
  options: { fetch?: typeof fetch; signal?: AbortSignal } = {},
): Promise<string> {
  const url = `${ENDPOINT}?${new URLSearchParams({ q: text, langpair: `${from}|${to}` })}`;
  const response = await (options.fetch ?? fetch)(url, { signal: options.signal });
  if (!response.ok) throw new Error(`MyMemory answered ${response.status}`);
  return pickTranslation((await response.json()) as MyMemoryAnswer);
}
