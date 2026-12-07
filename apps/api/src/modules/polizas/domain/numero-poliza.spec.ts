import { formatearNumeroPoliza } from './numero-poliza';

describe('formatearNumeroPoliza (HU-65)', () => {
  it('formatea el primer correlativo con 5 dígitos', () => {
    expect(formatearNumeroPoliza(2026, 1)).toBe('POL-2026-00001');
  });

  it('conserva todos los dígitos cuando supera 5 cifras', () => {
    expect(formatearNumeroPoliza(2026, 123456)).toBe('POL-2026-123456');
  });

  it('refleja el año calendario recibido', () => {
    expect(formatearNumeroPoliza(2027, 42)).toBe('POL-2027-00042');
  });
});
