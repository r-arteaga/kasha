import { Injectable, InjectionToken, inject } from '@angular/core';
import { myMemoryTranslate } from '../infrastructure/mymemory-client';
import type { AppLang } from '../../settings/translations';
import { readStored, store } from '../../shared/local-storage';

/** Translates one sentence; throws when it cannot. */
export type TranslateFn = (text: string, from: string, to: string, signal?: AbortSignal) => Promise<string>;

export const TRANSLATE = new InjectionToken<TranslateFn>('TRANSLATE', {
  providedIn: 'root',
  factory: () => (text, from, to, signal) => myMemoryTranslate(text, from, to, { signal }),
});

/** What the box under a sentence shows. */
export type SentenceTranslation = { state: 'loading' } | { state: 'done'; text: string } | { state: 'failed' };

/** Enough for dozens of kashas; the oldest go first. */
export const KEPT_TRANSLATIONS = 500;

/** Sentences asked for at the same time. */
const AT_ONCE = 3;

const KEY = 'kalare.translations';

/** Into the app's language (Ajustes › Idioma); null when the kasha is already in it. */
export function translationTarget(locale: string, appLang: AppLang): AppLang | null {
  return locale.split('-')[0].toLowerCase() === appLang ? null : appLang;
}

/**
 * The translation under each sentence. Each sentence is asked for once and kept on the phone, so a kasha she
 * plays again costs nothing of the free daily allowance and shows its translation at once, even offline.
 * A sentence that could not be translated is not kept: it is asked for again next time.
 */
@Injectable({ providedIn: 'root' })
export class SentenceTranslator {
  private readonly translate = inject(TRANSLATE);
  private readonly kept = new Map(Object.entries(readStored<Record<string, string>>(KEY) ?? {}));

  cached(text: string, from: string, to: string): string | null {
    return this.kept.get(keyOf(text, from, to)) ?? null;
  }

  /** Reports each sentence as its translation arrives, a few at a time; stops asking once `signal` aborts. */
  async translateAll(
    texts: readonly string[],
    from: string,
    to: string,
    onResult: (index: number, result: SentenceTranslation) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const pending: number[] = [];
    texts.forEach((text, index) => {
      const kept = this.cached(text, from, to);
      if (kept !== null) onResult(index, { state: 'done', text: kept });
      else if (!text.trim()) onResult(index, { state: 'done', text: '' });
      else pending.push(index);
    });

    const worker = async () => {
      for (let index = pending.shift(); index !== undefined; index = pending.shift()) {
        if (signal?.aborted) return;
        try {
          const text = await this.translate(texts[index].trim(), from, to, signal);
          if (signal?.aborted) return;
          this.keep(texts[index], from, to, text);
          onResult(index, { state: 'done', text });
        } catch {
          if (signal?.aborted) return;
          onResult(index, { state: 'failed' });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, pending.length) }, worker));
  }

  private keep(source: string, from: string, to: string, text: string): void {
    const key = keyOf(source, from, to);
    this.kept.delete(key);
    this.kept.set(key, text);
    for (const oldest of this.kept.keys()) {
      if (this.kept.size <= KEPT_TRANSLATIONS) break;
      this.kept.delete(oldest);
    }
    store(KEY, Object.fromEntries(this.kept));
  }
}

function keyOf(text: string, from: string, to: string): string {
  return `${from}|${to}|${text.trim()}`;
}
