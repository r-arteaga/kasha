import { Injectable, signal } from '@angular/core';
import { readStored, store } from '../../shared/local-storage';

const KEY = 'kalare.showLiteral';

/**
 * Whether the panel with the literal meaning of each word of the current sentence shows (Svet's "Pantalla III").
 * Hidden until she asks for it, since it takes room from the text; her last choice is kept on the phone.
 */
@Injectable({ providedIn: 'root' })
export class ShowLiteral {
  readonly on = signal(readStored<boolean>(KEY) === true);

  toggle(): void {
    this.on.update((on) => !on);
    store(KEY, this.on());
  }
}
