import { getStampDenomination } from '../stampDenomination';

describe('stampDenomination', () => {
  it('devuelve moneda coherente según código ISO de país', () => {
    expect(getStampDenomination('ES', 'seed-1')).toMatch(/^€ /);
    expect(getStampDenomination('jp', 'seed-1')).toMatch(/^¥ /);
    expect(getStampDenomination(' GB ', 'seed-1')).toMatch(/^£ /);
    expect(getStampDenomination('BR', 'seed-1')).toMatch(/^R\$ /);
  });

  it('es determinista para la misma semilla', () => {
    expect(getStampDenomination('CO', 'stamp-42')).toBe(getStampDenomination('CO', 'stamp-42'));
  });

  it('usa tarifa neutra cuando falta código ISO o no está mapeado', () => {
    const neutral = ['POST 1ª', 'AIR 100', '★ 50'];
    expect(neutral).toContain(getStampDenomination(null, 'seed-1'));
    expect(neutral).toContain(getStampDenomination(undefined, 'seed-2'));
    expect(neutral).toContain(getStampDenomination('ZZ', 'seed-3'));
  });
});
