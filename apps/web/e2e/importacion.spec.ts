import { readFileSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { esperarCarga, iniciarSesion } from './ayudas';
import { cedulaValida } from './identificacion';

/**
 * HU-34 (D9–D11) por la interfaz: la plantilla se descarga del API, un archivo con dos filas
 * inválidas muestra la vista previa con sus errores, la confirmación resume la carga y la búsqueda
 * sin tildes (D8) encuentra al cliente importado con «José Peña».
 */
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };

test('el operador importa clientes desde la plantilla y la búsqueda sin tildes los encuentra (HU-34, D8)', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.34.0.1' });
  // Semilla aleatoria: una corrida anterior deja el cliente importado en la base y el API no
  // permite borrarlo, así que la identificación no puede depender del reloj.
  const semilla = Math.floor(Math.random() * 1_000_000);
  const sufijo = `${Date.now()}-${semilla}`;
  const nombres = 'José';
  const apellidos = `Peña ${sufijo}`;
  const nombreCompleto = `${nombres} ${apellidos}`;
  const cedula = cedulaValida(semilla);
  const otraCedula = cedulaValida(semilla + 1);
  const invalida = `${cedula.slice(0, -1)}${(Number(cedula.slice(-1)) + 1) % 10}`;

  const csv = [
    'tipoIdentificacion,identificacion,nombres,apellidos,razonSocial,email,telefono',
    `CEDULA,${cedula},${nombres},${apellidos},,jose.pena.${sufijo}@example.com,0991234567`,
    `CEDULA,${invalida},Fila,Con Error,,fila.error.${sufijo}@example.com,0991234568`,
    `CEDULA,${otraCedula},Correo,Inválido,,sin-arroba,0991234569`,
  ].join('\n');
  const rutaArchivo = test.info().outputPath('clientes-e2e.csv');
  writeFileSync(rutaArchivo, csv, 'utf8');

  await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

  // La importación entra desde el encabezado de Clientes (T18).
  await page.getByRole('link', { name: 'Clientes', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible();
  await page.getByRole('link', { name: 'Importar' }).click();
  await expect(page).toHaveURL(/\/importar$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Importar' })).toBeVisible();

  // Paso 1: tipo de importación; sin elegir no se puede continuar.
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await page.getByRole('radio', { name: /Clientes/ }).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Descargue la plantilla' }),
  ).toBeVisible();

  // Paso 2: la plantilla la genera el API y llega con su nombre y sus encabezados.
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar CSV (.csv)' }).click();
  const plantilla = await descarga;
  expect(plantilla.suggestedFilename()).toBe('plantilla-clientes.csv');
  const rutaDescarga = await plantilla.path();
  expect(rutaDescarga).toBeTruthy();
  const contenido = readFileSync(String(rutaDescarga), 'utf8');
  expect(contenido.split('\n')[0]).toContain('tipoIdentificacion,identificacion,nombres,apellidos');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Elija el archivo' })).toBeVisible();

  // Paso 3: el archivo con dos filas con error.
  await page.getByLabel('Archivo para importar').setInputFiles(rutaArchivo);
  const zonaArchivo = page
    .locator('label')
    .filter({ has: page.getByLabel('Archivo para importar') });
  await expect(zonaArchivo.getByText('clientes-e2e.csv')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar archivo' }).click();

  // Paso 4: vista previa con las válidas y los errores por fila y columna (D9).
  await expect(page.getByRole('heading', { level: 2, name: 'Vista previa' })).toBeVisible();
  await expect(page.getByText('1 filas válidas de 3')).toBeVisible();
  // El historial repite «2 errores»: el del asistente es el primero en el documento.
  await expect(page.getByText('2 errores').first()).toBeVisible();
  const tablaErrores = page.getByRole('region', { name: 'Errores por fila' });
  await expect(tablaErrores).toBeVisible();
  await expect(tablaErrores.getByRole('row')).toHaveCount(3);
  await expect(tablaErrores.getByRole('cell', { name: 'identificacion' })).toBeVisible();
  await expect(tablaErrores.getByRole('cell', { name: 'email' })).toBeVisible();

  // Confirmación y resumen (D10).
  await page.getByRole('button', { name: 'Importar 1 filas válidas' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Resumen de la importación' }),
  ).toBeVisible();
  await expect(page.getByTestId('resumen-importadas')).toHaveText('1');
  await expect(page.getByTestId('resumen-con-error')).toHaveText('2');
  const resumenArchivo = page.locator('dl').filter({ hasText: 'Archivo' });
  await expect(resumenArchivo.getByText('clientes-e2e.csv')).toBeVisible();

  // La búsqueda normalizada encuentra al importado sin tildes y sin distinguir mayúsculas (D8).
  await page.getByRole('link', { name: 'Ver clientes' }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  await esperarCarga(page);
  await page.getByLabel('Buscar clientes').fill('jose pena');
  // Corridas anteriores dejan otros «José Peña»: la fila propia se localiza por su identificación.
  const fila = page.locator('tbody tr', { hasText: cedula });
  await expect(fila).toHaveCount(1);
  await expect(fila.getByRole('link', { name: nombreCompleto })).toBeVisible();
  await page.getByLabel('Buscar clientes').fill('JOSÉ PEÑA');
  await expect(fila.getByRole('link', { name: nombreCompleto })).toBeVisible();
});
