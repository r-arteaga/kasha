import { TestBed } from '@angular/core/testing';
import { ShowTranslation } from './show-translation';

describe('ShowTranslation', () => {
  beforeEach(() => localStorage.clear());

  it('shows the translation until she hides it, and remembers her choice for the next kasha', () => {
    expect(TestBed.inject(ShowTranslation).on()).toBe(true);

    TestBed.inject(ShowTranslation).toggle();
    expect(TestBed.inject(ShowTranslation).on()).toBe(false);
    TestBed.resetTestingModule();

    expect(TestBed.inject(ShowTranslation).on()).toBe(false);

    TestBed.inject(ShowTranslation).toggle();
    TestBed.resetTestingModule();

    expect(TestBed.inject(ShowTranslation).on()).toBe(true);
  });
});
