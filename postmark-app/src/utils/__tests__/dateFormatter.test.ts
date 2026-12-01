import { formatPostalDate } from '../dateFormatter';

describe('dateFormatter', () => {
  it('formatea objetos Date en formato postal español', () => {
    expect(formatPostalDate(new Date(2026, 9, 5))).toBe('05 OCT 2026');
    expect(formatPostalDate(new Date(2026, 0, 19))).toBe('19 ENE 2026');
    expect(formatPostalDate(new Date(2026, 11, 31))).toBe('31 DIC 2026');
  });

  it('devuelve cadena vacía ante fechas inválidas', () => {
    expect(formatPostalDate('no-es-una-fecha')).toBe('');
    expect(formatPostalDate(new Date('invalid'))).toBe('');
  });
});
