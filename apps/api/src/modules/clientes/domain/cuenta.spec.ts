import { estadoDeCuenta } from './cuenta';

describe('estadoDeCuenta (D7)', () => {
  it('sin cuenta responde SIN_CUENTA', () => {
    expect(estadoDeCuenta(null)).toBe('SIN_CUENTA');
  });

  it('una cuenta desactivada responde DESACTIVADA', () => {
    expect(estadoDeCuenta({ activo: false, debeCambiarContrasena: false })).toBe('DESACTIVADA');
  });

  it('con la contraseña temporal pendiente responde PENDIENTE_PRIMER_INGRESO', () => {
    expect(estadoDeCuenta({ activo: true, debeCambiarContrasena: true })).toBe(
      'PENDIENTE_PRIMER_INGRESO',
    );
  });

  it('activa y con la contraseña cambiada responde ACTIVA', () => {
    expect(estadoDeCuenta({ activo: true, debeCambiarContrasena: false })).toBe('ACTIVA');
  });
});
