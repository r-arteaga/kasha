import { TestBed } from '@angular/core/testing';
import { ShowLiteral } from './show-literal';

describe('ShowLiteral', () => {
  beforeEach(() => localStorage.clear());

  it('stays hidden until she asks for it, and remembers her choice for the next kasha', () => {
    expect(TestBed.inject(ShowLiteral).on()).toBe(false);

    TestBed.inject(ShowLiteral).toggle();
    TestBed.resetTestingModule();

    expect(TestBed.inject(ShowLiteral).on()).toBe(true);
  });
});
