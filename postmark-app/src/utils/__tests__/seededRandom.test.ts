import { hashString, seededRandom } from '../seededRandom';

describe('seededRandom', () => {
  it('produce hashes deterministas de 32 bits sin signo', () => {
    const a = hashString('bogota-2026');
    const b = hashString('bogota-2026');
    const c = hashString('madrid-2026');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(2 ** 32);
  });

  it('genera secuencias deterministas en [0, 1)', () => {
    const r1 = seededRandom(hashString('seed-1'));
    const r2 = seededRandom(hashString('seed-1'));
    const seq1 = Array.from({ length: 10 }, () => r1());
    const seq2 = Array.from({ length: 10 }, () => r2());
    expect(seq1).toEqual(seq2);
    for (const v of seq1) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
