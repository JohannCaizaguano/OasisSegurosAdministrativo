import { textoDeBusqueda } from './busqueda-cliente';

describe('textoDeBusqueda (D8)', () => {
  it('normaliza nombres, apellidos, identificación y correo en el orden del backfill', () => {
    expect(
      textoDeBusqueda({
        nombres: 'José',
        apellidos: 'Pérez ÑUÑO',
        razonSocial: null,
        identificacion: '1710034065',
        email: 'Jose@Example.com',
      }),
    ).toBe('jose perez nuno 1710034065 jose@example.com');
  });

  it('omite los campos nulos y usa la razón social igual que concat_ws', () => {
    expect(
      textoDeBusqueda({
        nombres: null,
        apellidos: null,
        razonSocial: 'Andes S.A.',
        identificacion: '1792345678001',
        email: 'andes@example.com',
      }),
    ).toBe('andes s.a. 1792345678001 andes@example.com');
  });
});
