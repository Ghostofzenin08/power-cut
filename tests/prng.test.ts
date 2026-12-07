import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../src/core/prng';

describe('SeededRandom', () => {
  it('produces identical sequences for the same numeric seed', () => {
    const a = new SeededRandom(12345);
    const b = new SeededRandom(12345);

    for (let i = 0; i < 25; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('produces identical sequences for the same string seed', () => {
    const a = new SeededRandom('night-1-facility');
    const b = new SeededRandom('night-1-facility');

    expect(a.int(1, 100)).toBe(b.int(1, 100));
    expect(a.range(-5, 5)).toBe(b.range(-5, 5));
    expect(a.pick(['a', 'b', 'c', 'd'])).toBe(b.pick(['a', 'b', 'c', 'd']));
  });

  it('forks independent deterministic streams by label', () => {
    const root1 = new SeededRandom('master-seed');
    const root2 = new SeededRandom('master-seed');

    const items1 = root1.fork('items');
    const items2 = root2.fork('items');
    const spawns = root1.fork('spawns');

    expect(items1.next()).toBe(items2.next());
    expect(items1.next()).not.toBe(spawns.next());
  });
});
