import { Injectable, signal } from '@angular/core';
import { readStored, store } from '../../shared/local-storage';

const KEY = 'kalare.showTranslation';

/**
 * Whether the translation box shows under each sentence. Svet wants it like the pinyin: "quiero botón de
 * ocultarlo pero que esté ahí cuando lo necesito". Shown until she hides it; her last choice is kept on the phone.
 */
@Injectable({ providedIn: 'root' })
export class ShowTranslation {
  readonly on = signal(readStored<boolean>(KEY) !== false);

  toggle(): void {
    this.on.update((on) => !on);
    store(KEY, this.on());
  }
}
