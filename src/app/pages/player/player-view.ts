import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { TuiButton, TuiIcon } from '@taiga-ui/core';
import { KaraokePlayer } from '../../reading/player/karaoke-player';
import { KaraokeText } from '../../reading/player/karaoke-text';
import { SLOW } from '../../reading/player/playback-speed';
import type { Track } from '../../reading/track';
import {
  type SentenceTranslation,
  SentenceTranslator,
  translationTarget,
} from '../../reading/translation/sentence-translator';
import { literalWords, loadDictionary } from '../../reading/translation/literal-gloss';
import { ShowLiteral } from '../../reading/translation/show-literal';
import { ShowTranslation } from '../../reading/translation/show-translation';
import { ShowReadings } from '../../reading/transliteration/show-readings';
import { readingKind, wordReadings } from '../../reading/transliteration/word-readings';
import { AppLanguage } from '../../settings/app-language';

/** From the screen opening to the voice starting, so she can look at the text first. */
const AUTOPLAY_DELAY_MS = 1000;

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * The text lit word by word and the controls under it: save (given by the page), play, slow, repeat and the
 * pause for her turn. Tapping a word holds the reading; tapping another sentence jumps to it.
 */
@Component({
  selector: 'k-player-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KaraokeText, TranslocoDirective, TuiButton, TuiIcon],
  providers: [KaraokePlayer],
  templateUrl: './player-view.html',
  styleUrl: './player-view.css',
})
export class PlayerView {
  protected readonly player = inject(KaraokePlayer);

  readonly track = input.required<Track>();
  /** Starts playing by itself a second after the track arrives (when she comes from ▷). */
  readonly autoplay = input(false);

  protected readonly elapsed = computed(() => clock(this.player.time()));
  protected readonly total = computed(() => clock(this.track().duration));
  protected readonly slow = computed(() => this.player.rate() === SLOW);

  protected readonly showReadings = inject(ShowReadings);
  /** Pinyin for Chinese, romanization for Korean, nothing for languages already in Latin letters. */
  protected readonly readingKind = computed(() => readingKind(this.track().locale));
  /** The switch hides too if the converter could not load (offline before the app was cached). */
  protected readonly allReadings = resource({
    params: () => (this.readingKind() ? this.track() : undefined),
    loader: ({ params }) => wordReadings(params.sentences, params.locale),
  });
  /** What the text shows over its words: nothing while hidden, loading, or if the converter failed to load. */
  protected readonly readings = computed(() =>
    this.showReadings.on() && this.allReadings.hasValue() ? this.allReadings.value() : null,
  );

  protected readonly showTranslation = inject(ShowTranslation);
  private readonly translator = inject(SentenceTranslator);
  private readonly appLanguage = inject(AppLanguage);
  /** Into the app's language; null when the kasha is already in it, and then there is no switch. */
  protected readonly translationTarget = computed(() =>
    translationTarget(this.track().locale, this.appLanguage.lang()),
  );
  /** The box under each sentence while the translation shows; null while hidden. */
  protected readonly translations = signal<SentenceTranslation[] | null>(null);

  protected readonly showLiteral = inject(ShowLiteral);
  protected readonly appLang = this.appLanguage.lang;
  /** The literal panel is for Chinese, the language whose words the dictionary glosses. */
  protected readonly literalAvailable = computed(() => this.readingKind() === 'pinyin');
  /** Loaded only when the panel opens, and kept by the service worker for the next time (and offline). */
  protected readonly dictionary = resource({
    params: () => (this.literalAvailable() && this.showLiteral.on() ? true : undefined),
    loader: () => loadDictionary(),
  });
  /** Only the sentence number: `position()` changes with every lit word, and the words below must not be rebuilt (and their translations aborted) each time. */
  private readonly literalSentence = computed(() => this.player.position().sentence);
  /** The words of the sentence being read, each with its dictionary meaning in English. */
  protected readonly literal = computed(() => {
    if (!this.showLiteral.on() || !this.dictionary.hasValue()) return null;
    const sentence = this.track().sentences[this.literalSentence()];
    if (!sentence) return null;
    const readings = this.allReadings.hasValue() ? this.allReadings.value()?.[sentence.index] : null;
    return literalWords(sentence, readings ?? null, this.dictionary.value());
  });
  /** The English meanings put into the app's language as they arrive; until then the English shows. */
  private readonly glossTranslations = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly literalRows = computed(() =>
    (this.literal() ?? []).map((word) => ({
      ...word,
      meaning: word.gloss === null ? null : (this.glossTranslations().get(word.gloss) ?? word.gloss),
      translated: word.gloss !== null && this.glossTranslations().has(word.gloss),
    })),
  );

  constructor() {
    effect((onCleanup) => {
      const to = this.appLanguage.lang();
      const glosses = [...new Set((this.literal() ?? []).flatMap((word) => (word.gloss ? [word.gloss] : [])))];
      if (to === 'en' || glosses.length === 0) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.translator.translateAll(
        glosses,
        'en',
        to,
        (index, result) => {
          if (result.state !== 'done' || !result.text) return;
          this.glossTranslations.update((all) => new Map(all).set(glosses[index], result.text));
        },
        controller.signal,
      );
    });

    // Asked for only while shown, so a hidden translation spends nothing of the free daily allowance.
    effect((onCleanup) => {
      const track = this.track();
      const to = this.translationTarget();
      if (!to || !this.showTranslation.on()) {
        this.translations.set(null);
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      const texts = track.sentences.map((sentence) => sentence.text);
      this.translations.set(texts.map(() => ({ state: 'loading' })));
      void this.translator.translateAll(
        texts,
        track.locale,
        to,
        (index, result) =>
          this.translations.update((all) => all && all.map((old, i) => (i === index ? result : old))),
        controller.signal,
      );
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    effect(() => {
      const track = this.track();
      if (this.player.track() === track) return;
      this.player.load(track);
      clearTimeout(timer);
      if (this.autoplay()) timer = setTimeout(() => this.player.play(), AUTOPLAY_DELAY_MS);
    });
  }

  protected toggleSlow(): void {
    this.player.setRate(this.slow() ? 1 : SLOW);
  }
}
