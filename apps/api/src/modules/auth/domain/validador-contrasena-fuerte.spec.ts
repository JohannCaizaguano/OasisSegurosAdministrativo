import { ValidadorContrasenaFuerte, esRolPersonal } from './validador-contrasena-fuerte';

describe('ValidadorContrasenaFuerte (HU-52)', () => {
  const validador = new ValidadorContrasenaFuerte();

  it('identifica correctamente los roles del personal', () => {
    expect(esRolPersonal('ADMIN')).toBe(true);
    expect(esRolPersonal('OPERADOR')).toBe(true);
    expect(esRolPersonal('CLIENTE')).toBe(false);
  });

  it('rechaza contraseñas comunes en español con ReglaNegocioError 422 CONTRASENA_DEBIL', () => {
    expect(() =>
      validador.validar('contrasena123456', ['admin@oasis.com', 'Juan Pérez'], 'nuevaContrasena'),
    ).toThrow(
      expect.objectContaining({
        codigo: 'REGLA_NEGOCIO',
        detalles: { campo: 'nuevaContrasena', motivo: 'CONTRASENA_DEBIL' },
      }),
    );
  });

  it('rechaza contraseñas basadas en el nombre o correo del usuario', () => {
    expect(() =>
      validador.validar('juanperez1234', ['juan.perez@oasis.com', 'Juan Perez'], 'contrasena'),
    ).toThrow(
      expect.objectContaining({
        codigo: 'REGLA_NEGOCIO',
        detalles: { campo: 'contrasena', motivo: 'CONTRASENA_DEBIL' },
      }),
    );
  });

  it('rechaza contraseñas de menos de 12 caracteres aunque sean aleatorias', () => {
    expect(() =>
      validador.validar('K9#mP2$vL8q', ['admin@oasis.com', 'Admin'], 'nuevaContrasena'),
    ).toThrow(
      expect.objectContaining({
        codigo: 'REGLA_NEGOCIO',
        detalles: { campo: 'nuevaContrasena', motivo: 'CONTRASENA_DEBIL' },
      }),
    );
  });

  it('acepta contraseñas fuertes de 12 o más caracteres', () => {
    expect(() =>
      validador.validar('K9#mP2$vL8qX!4', ['admin@oasis.com', 'Juan Pérez'], 'nuevaContrasena'),
    ).not.toThrow();
  });
});
