import { UNKNOWN_LOCATION } from '../../constants/location';
import { fakeIataCode } from '../iataCode';

describe('fakeIataCode', () => {
  it('resuelve ciudades conocidas ignorando tildes y mayúsculas', () => {
    expect(fakeIataCode('Bogotá')).toBe('BOG');
    expect(fakeIataCode('New York')).toBe('NYC');
    expect(fakeIataCode('Los Ángeles')).toBe('LAX');
    expect(fakeIataCode('Ciudad de México')).toBe('MEX');
    expect(fakeIataCode('Tokio')).toBe('TYO');
  });

  it('devuelve INT para ubicación desconocida o cadena vacía', () => {
    expect(fakeIataCode(UNKNOWN_LOCATION)).toBe('INT');
    expect(fakeIataCode('')).toBe('INT');
    expect(fakeIataCode('   ')).toBe('INT');
  });

  it('deriva 3 letras para ciudades fuera de la tabla', () => {
    expect(fakeIataCode('Villa de Leyva')).toBe('VDL');
    expect(fakeIataCode('Salento')).toBe('SAL');
    expect(fakeIataCode('Io')).toBe('IOX');
  });
});
