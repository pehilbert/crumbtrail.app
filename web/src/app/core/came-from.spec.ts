import { Location } from '@angular/common';
import { cameFrom } from './came-from';

describe('cameFrom', () => {
  const from = (state: unknown) => cameFrom({ getState: () => state } as Location);

  it('accepts only what our own links pass', () => {
    for (const value of ['Discover', 'Recipe', '@minaeats', '@noor.h']) {
      expect(from({ from: value })).toBe(value);
    }
    for (const value of ['discover', 'minaeats', '@', '@mi', '@mina park', '@mina\n', '', 7, {}]) {
      expect(from({ from: value })).toBeNull();
    }
    expect(from(null)).toBeNull();
    expect(from({ navigationId: 1 })).toBeNull();
  });
});
