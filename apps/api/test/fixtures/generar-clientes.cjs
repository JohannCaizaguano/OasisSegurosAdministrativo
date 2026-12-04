/* eslint-disable @typescript-eslint/no-require-imports -- script CJS de un solo uso */
// Fixture binario reproducible: `node apps/api/test/fixtures/generar-clientes.cjs`.
const XLSX = require('xlsx');

const filas = [
  [
    'tipoIdentificacion',
    'identificacion',
    'nombres',
    'apellidos',
    'razonSocial',
    'email',
    'telefono',
  ],
  [
    'CEDULA',
    '1704242427',
    'Importada',
    'Fixture',
    '',
    'importada.fixture.t21@example.com',
    '0991234567',
  ],
  ['CEDULA', '1710034066', 'Inválida', 'Cédula', '', 'invalida.fixture.t21@example.com', ''],
  ['CEDULA', '1734343435', 'Correo', 'Malo', '', 'no-es-correo', ''],
];

const libro = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Clientes');
XLSX.writeFile(libro, `${__dirname}/clientes-importacion.xlsx`);
