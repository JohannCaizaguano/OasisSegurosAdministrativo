import {
  APELLIDOS_ANONIMOS,
  NOMBRES_ANONIMOS,
  correoAnonimizado,
  datosAnonimizadosCliente,
  datosAnonimizadosUsuario,
  identificacionAnonima,
} from './anonimizacion';

const CLIENTE = 'a1b2c3d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const SEMILLA = '9f8e7d6c-5b4a-4938-8271-605f4e3d2c1b';

describe('anonimización del titular (D13)', () => {
  it('la identificación sintética es ANON- con ocho hex y sin guiones', () => {
    expect(identificacionAnonima(SEMILLA)).toBe('ANON-9f8e7d6c');
    expect(identificacionAnonima(SEMILLA)).toMatch(/^ANON-[0-9a-f]{8}$/);
  });

  it('reemplaza todos los datos personales del cliente y lo deja inactivo', () => {
    const datos = datosAnonimizadosCliente(CLIENTE, SEMILLA);

    expect(datos).toEqual({
      tipoPersona: 'NATURAL',
      nombres: NOMBRES_ANONIMOS,
      apellidos: APELLIDOS_ANONIMOS,
      razonSocial: null,
      identificacion: 'ANON-9f8e7d6c',
      email: correoAnonimizado(CLIENTE),
      telefono: null,
      direccion: null,
      contactoAlterno: null,
      representanteLegal: null,
      busqueda: null,
      activo: false,
    });
    expect(datos.email).toBe(`anonimizado+${CLIENTE}@invalid.local`);
  });

  it('la cuenta del cliente queda desactivada y sin su correo ni su nombre', () => {
    const datos = datosAnonimizadosUsuario(CLIENTE);

    expect(datos).toEqual({
      email: `anonimizado+${CLIENTE}@invalid.local`,
      nombre: 'Titular anonimizado',
      activo: false,
    });
  });
});
