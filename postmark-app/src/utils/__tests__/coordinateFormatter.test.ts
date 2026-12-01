import { formatCoordinates, hasRealCoordinates, postalCoordinates } from '../coordinateFormatter';

describe('coordinateFormatter', () => {
  it('formatea coordenadas N/E y S/W con minutos rellenos a dos dígitos', () => {
    expect(formatCoordinates(4.711, -74.0721)).toBe("4°43'N 74°04'W");
    expect(formatCoordinates(-33.8688, 151.2093)).toBe("33°52'S 151°13'E");
  });

  it('maneja el acarreo cuando los minutos redondean a 60', () => {
    expect(formatCoordinates(10.9999, -20.9999)).toBe("11°00'N 21°00'W");
  });

  it('detecta (0, 0) como ausencia de coordenadas reales', () => {
    expect(hasRealCoordinates(0, 0)).toBe(false);
    expect(hasRealCoordinates(0, 1)).toBe(true);
    expect(hasRealCoordinates(-0.01, 0)).toBe(true);
  });

  it('devuelve SIN UBICACIÓN cuando no hay coordenadas reales', () => {
    expect(postalCoordinates(0, 0)).toBe('SIN UBICACIÓN');
    expect(postalCoordinates(48.8566, 2.3522)).toBe("48°51'N 2°21'E");
  });
});
