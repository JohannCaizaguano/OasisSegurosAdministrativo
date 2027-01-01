import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { cabecerasDeSesion, ENLACE_PAGOS, hoyEnGuayaquil, iniciarSesion } from './ayudas';
import { cedulaValida } from './identificacion';

/**
 * HU-50 por la interfaz: carga de notificación de pagos de aseguradora en
 * `/pagos/cargar-aseguradora`, vista previa con error por fila (RN-23), confirmación y validación
 * en bloque de todos los pagos válidos.
 */
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };

test('el operador carga pagos notificados por la aseguradora, revisa errores, confirma y valida todos (HU-50)', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.50.0.1' });
  const cabeceras = await cabecerasDeSesion(request, '10.50.0.2', OPERADOR);

  const semilla = Number.parseInt(randomUUID().slice(-6), 16) % 1_000_000;
  const identificacionValida = cedulaValida(semilla);
  const identificacionInexistente = cedulaValida(semilla + 17);
  const sufijo = randomUUID().slice(0, 8);

  // Preparar cliente y póliza vigente para la primera aseguradora activa.
  const clienteRes = await request.post('/api/v1/clientes', {
    headers: cabeceras,
    data: {
      tipoIdentificacion: 'CEDULA',
      identificacion: identificacionValida,
      nombres: 'Sofía',
      apellidos: `Aseguradora ${sufijo}`,
      email: `sofia.aseg.${sufijo}@example.com`,
    },
  });
  expect(clienteRes.ok(), await clienteRes.text()).toBeTruthy();
  const cliente = (await clienteRes.json()) as { id: string };

  const aseguradorasRes = await request.get('/api/v1/aseguradoras?page=1&pageSize=10', {
    headers: cabeceras,
  });
  expect(aseguradorasRes.ok()).toBeTruthy();
  const aseguradoras = (
    (await aseguradorasRes.json()) as {
      data: Array<{ id: string; nombre: string; activo?: boolean }>;
    }
  ).data.filter((a) => a.activo !== false);
  const aseguradora = aseguradoras[0];

  const ramos = (await (
    await request.get('/api/v1/ramos', { headers: cabeceras })
  ).json()) as Array<{
    id: string;
    codigo: string;
  }>;
  const ramoVehiculos = ramos.find((r) => r.codigo === 'VEHICULOS') ?? ramos[0];

  const hoy = new Date();
  const dia = (fecha: Date) => fecha.toISOString().slice(0, 10);
  const polizaRes = await request.post('/api/v1/polizas', {
    headers: cabeceras,
    data: {
      clienteId: cliente.id,
      aseguradoraId: aseguradora.id,
      ramoId: ramoVehiculos.id,
      primaTotal: '120.00',
      fechaInicio: dia(new Date(hoy.getTime() - 15 * 86_400_000)),
      fechaFin: dia(new Date(hoy.getTime() + 350 * 86_400_000)),
    },
  });
  expect(polizaRes.ok(), await polizaRes.text()).toBeTruthy();

  const fechaCobro = hoyEnGuayaquil();
  const csv = [
    'identificacionCliente,ramo,fechaCobro,monto,referencia',
    `${identificacionValida},${ramoVehiculos.codigo},${fechaCobro},45.00,DEB-E2E-${sufijo}`,
    `${identificacionInexistente},${ramoVehiculos.codigo},${fechaCobro},30.00,DEB-ERR-${sufijo}`,
  ].join('\n');
  const rutaArchivo = test.info().outputPath('notificacion-aseguradora-e2e.csv');
  writeFileSync(rutaArchivo, csv, 'utf8');

  // 1. Login y acceso a `/pagos/cargar-aseguradora` desde el botón en Pagos.
  await iniciarSesion(page, OPERADOR.email, OPERADOR.password);
  await page.getByRole('link', { name: ENLACE_PAGOS }).click();
  await page.getByRole('link', { name: 'Cargar notificación' }).click();
  await expect(page).toHaveURL(/\/pagos\/cargar-aseguradora$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Cargar notificación de pagos' }),
  ).toBeVisible();

  // 2. Paso 1: seleccionar aseguradora, adjuntar CSV y revisar.
  await page.getByTestId('select-aseguradora-carga').click();
  await page.getByRole('option', { name: aseguradora.nombre }).click();
  await page.getByLabel('Archivo de notificación de pagos').setInputFiles(rutaArchivo);
  await page.getByRole('button', { name: 'Revisar archivo' }).click();

  // 3. Paso 2: vista previa con 1 válida y 1 error por fila (RN-23).
  await expect(
    page.getByRole('heading', { level: 2, name: 'Vista previa de pagos' }),
  ).toBeVisible();
  await expect(page.getByText('1 fila válida de 2')).toBeVisible();
  await expect(page.getByText('1 error')).toBeVisible();
  const tablaErrores = page.getByRole('region', { name: 'Errores por fila' });
  await expect(tablaErrores).toBeVisible();
  await expect(tablaErrores).toContainText('RN-23');

  await page.getByRole('button', { name: 'Confirmar 1 pago' }).click();

  // 4. Paso 3: confirmación y validación en bloque.
  await expect(page.getByRole('heading', { level: 2, name: 'Carga confirmada' })).toBeVisible();
  await expect(page.getByTestId('carga-resumen-importadas')).toHaveText('1');
  await expect(page.getByTestId('carga-resumen-con-error')).toHaveText('1');

  await page.getByTestId('boton-validar-carga').click();
  const dialogoConfirmacion = page.getByRole('alertdialog', { name: 'Validar pagos de la carga' });
  await expect(dialogoConfirmacion).toBeVisible();
  await dialogoConfirmacion.getByTestId('confirmar-validar-carga').click();

  // 5. Paso 4: resultado con 1 pago validado y código de recibo emitido.
  await expect(
    page.getByRole('heading', { level: 2, name: 'Resultado de la validación' }),
  ).toBeVisible();
  await expect(page.getByTestId('carga-validados-total')).toHaveText('1');
  await expect(page.getByTestId('carga-fallidos-total')).toHaveText('0');
  await expect(page.getByRole('region', { name: 'Pagos validados' })).toContainText(
    /RC-[0-9A-F]{12}/,
  );
});
