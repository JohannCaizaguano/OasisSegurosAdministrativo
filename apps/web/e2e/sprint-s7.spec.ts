import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import {
  cabecerasDeSesion,
  crearPolizaPropia,
  esperarCarga,
  hoyEnGuayaquil,
  iniciarSesion,
} from './ayudas';
import { cedulaValida } from './identificacion';

const ADMIN = { email: 'admin@oasis.com', password: 'Admin.Oasis1' };
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };

function sumarDias(fechaIso: string, dias: number): string {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return fecha.toISOString().slice(0, 10);
}

/**
 * E2E del navegador para el Sprint 7:
 * - HU-65: alta de póliza sin campo número (`POL-AAAA-NNNNN`) y edición con número solo lectura.
 * - HU-67: enlace desde Inicio a `/polizas?venceEnDias=30`, filtros 30/60 y rango de vencimiento.
 * - HU-71: selección múltiple en `/pagos` y validación en lote con `ValidarLoteDialog`.
 * - HU-60: pestaña «Cuentas de clientes» en `/admin?pestana=usuarios`.
 */
test('crea póliza sin número asignando POL-AAAA-NNNNN y la edita con número en solo lectura (HU-65)', async ({
  page,
  request,
}) => {
  const ip = '10.70.0.1';
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
  const headers = await cabecerasDeSesion(request, ip, OPERADOR);
  const sufijo = Date.now();
  const cedula = cedulaValida(Number.parseInt(randomUUID().slice(-6), 16) % 1_000_000);
  const nombres = 'Cliente';
  const apellidos = `HU65 ${sufijo}`;
  const nombreCompleto = `${nombres} ${apellidos}`;

  const cliente = await request.post('/api/v1/clientes', {
    headers,
    data: {
      tipoIdentificacion: 'CEDULA',
      identificacion: cedula,
      nombres,
      apellidos,
      email: `hu65.${sufijo}@example.com`,
    },
  });
  expect(cliente.ok(), await cliente.text()).toBeTruthy();

  await iniciarSesion(page, OPERADOR.email, OPERADOR.password);
  await page.goto('/polizas');
  await esperarCarga(page);

  await page.getByTestId('boton-nueva-poliza').click();
  const dialogo = page.getByRole('dialog', { name: 'Nueva póliza' });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByLabel('Número')).toHaveCount(0);
  await expect(dialogo.getByText(/POL-AAAA-NNNNN/)).toBeVisible();

  await dialogo.getByRole('combobox', { name: 'Cliente' }).fill(nombreCompleto);
  await page.getByRole('option', { name: new RegExp(nombreCompleto) }).click();
  await dialogo.getByLabel('Aseguradora').click();
  await page.getByRole('option').first().click();
  await dialogo.getByLabel('Ramo').click();
  await page.getByRole('option', { name: 'Vehículos' }).click();
  await dialogo.getByLabel('Prima total').fill('320.00');
  const hoy = hoyEnGuayaquil();
  await dialogo.getByLabel('Fecha de inicio').fill(hoy);
  await dialogo.getByLabel('Fecha de fin').fill(sumarDias(hoy, 365));
  await dialogo.getByTestId('boton-guardar-poliza').click();
  await expect(page.getByText('Póliza registrada')).toBeVisible();

  await page.locator('#filtro-cliente-polizas').fill(nombreCompleto);
  await page.getByRole('option', { name: new RegExp(nombreCompleto) }).click();
  const fila = page.locator('tbody tr', { hasText: nombreCompleto });
  await expect(fila).toHaveCount(1);
  const coincidencia = ((await fila.textContent()) ?? '').match(/POL-\d{4}-\d{5}/);
  expect(coincidencia).not.toBeNull();
  const numeroGenerado = coincidencia![0];

  await page.getByRole('button', { name: `Acciones de ${numeroGenerado}` }).click();
  await page.getByRole('menuitem', { name: 'Editar' }).click();
  const dialogoEditar = page.getByRole('dialog', { name: 'Editar póliza' });
  await expect(dialogoEditar).toBeVisible();
  const campoNumero = dialogoEditar.getByLabel('Número');
  await expect(campoNumero).toHaveValue(numeroGenerado);
  await expect(campoNumero).toHaveAttribute('readonly', '');
});

test('navega desde Inicio a pólizas por vencer en 30 días y alterna filtros de vencimiento (HU-67)', async ({
  page,
  request,
}) => {
  const ip = '10.70.0.2';
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
  const headers = await cabecerasDeSesion(request, ip, OPERADOR);
  const hoy = hoyEnGuayaquil();

  const { clienteId, clienteNombre } = await crearPolizaPropia(request, headers);
  const aseguradoras = (await (
    await request.get('/api/v1/aseguradoras?page=1&pageSize=1', { headers })
  ).json()) as { data: Array<{ id: string }> };
  const ramos = (await (await request.get('/api/v1/ramos', { headers })).json()) as Array<{
    id: string;
  }>;

  const poliza10 = await request.post('/api/v1/polizas', {
    headers,
    data: {
      clienteId,
      aseguradoraId: aseguradoras.data[0].id,
      ramoId: ramos[0].id,
      primaTotal: '150.00',
      fechaInicio: sumarDias(hoy, -30),
      fechaFin: sumarDias(hoy, 10),
    },
  });
  expect(poliza10.ok(), await poliza10.text()).toBeTruthy();
  const numero10 = ((await poliza10.json()) as { numero: string }).numero;

  const poliza45 = await request.post('/api/v1/polizas', {
    headers,
    data: {
      clienteId,
      aseguradoraId: aseguradoras.data[0].id,
      ramoId: ramos[0].id,
      primaTotal: '150.00',
      fechaInicio: sumarDias(hoy, -30),
      fechaFin: sumarDias(hoy, 45),
    },
  });
  expect(poliza45.ok(), await poliza45.text()).toBeTruthy();
  const numero45 = ((await poliza45.json()) as { numero: string }).numero;

  await iniciarSesion(page, OPERADOR.email, OPERADOR.password);
  await esperarCarga(page);

  await page.getByRole('link', { name: /Pólizas por vencer \(30 días\)/ }).click();
  await expect(page).toHaveURL(/\/polizas\?venceEnDias=30/);
  await esperarCarga(page);

  // El buscador global ya no filtra la tabla: se acota al cliente propio con el filtro vigente.
  const filtroCliente = page.getByRole('combobox', { name: 'Cliente', exact: true });
  await filtroCliente.fill(clienteNombre!);
  await page.getByRole('option', { name: new RegExp(clienteNombre!) }).click();
  await expect(page.locator('tbody tr', { hasText: numero10 })).toContainText('En 10 días');

  await page.getByRole('combobox', { name: 'Vencimiento', exact: true }).click();
  await page.getByRole('option', { name: 'Por vencer en 60 días' }).click();
  await expect(page).toHaveURL(/venceEnDias=60/);

  await expect(page.locator('tbody tr', { hasText: numero45 })).toContainText('En 45 días');

  await page.getByLabel('Vence desde').fill(sumarDias(hoy, 40));
  await page.getByLabel('Vence hasta').fill(sumarDias(hoy, 50));
  await expect(page.locator('tbody tr', { hasText: numero45 })).toBeVisible();
});

test('selecciona múltiples pagos y los valida en lote emitiendo recibos (HU-71)', async ({
  page,
  request,
}) => {
  const ip = '10.70.0.3';
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
  const headers = await cabecerasDeSesion(request, ip, OPERADOR);
  const poliza = await crearPolizaPropia(request, headers, { prima: '400.00' });

  const ref1 = `PW-LOTE-1-${randomUUID().slice(0, 8)}`;
  const ref2 = `PW-LOTE-2-${randomUUID().slice(0, 8)}`;
  for (const [referencia, monto] of [
    [ref1, '100.00'],
    [ref2, '125.00'],
  ] as const) {
    const pago = await request.post('/api/v1/pagos', {
      headers,
      data: {
        polizaId: poliza.id,
        monto,
        fechaPago: hoyEnGuayaquil(),
        metodo: 'TRANSFERENCIA',
        referencia,
      },
    });
    expect(pago.ok(), await pago.text()).toBeTruthy();
  }

  await iniciarSesion(page, OPERADOR.email, OPERADOR.password);
  await page.goto(`/pagos?estado=REGISTRADO&polizaId=${poliza.id}`);
  await esperarCarga(page);

  await page.getByRole('checkbox', { name: new RegExp(`Seleccionar pago ${ref1}`) }).check();
  await page.getByRole('checkbox', { name: new RegExp(`Seleccionar pago ${ref2}`) }).check();

  const barra = page.getByRole('region', { name: 'Acciones en lote' });
  await expect(barra).toBeVisible();
  await expect(barra).toContainText('2 pagos seleccionados');
  await expect(barra).toContainText('$225,00');

  await barra.getByRole('button', { name: 'Validar seleccionados' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Validar pagos en lote' });
  await expect(dialogo).toBeVisible();

  const botonConfirmar = dialogo.getByRole('button', { name: 'Validar 2 pagos' });
  await expect(botonConfirmar).toBeDisabled();
  await dialogo.getByRole('checkbox').check();
  await expect(botonConfirmar).toBeEnabled();
  await botonConfirmar.click();

  await expect(dialogo.getByRole('region', { name: 'Pagos validados' })).toBeVisible();
  await expect(dialogo.getByRole('link', { name: /^RC-/ })).toHaveCount(2);

  await dialogo.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(barra).toHaveCount(0);
});

test('el administrador gestiona cuentas de clientes desde /admin?pestana=usuarios (HU-60)', async ({
  page,
  request,
}) => {
  const ip = '10.70.0.4';
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });
  const headers = await cabecerasDeSesion(request, ip, ADMIN);
  const sufijo = Date.now();
  const email = `hu60.pw.${sufijo}@example.com`;
  const cedula = cedulaValida(Number.parseInt(randomUUID().slice(-6), 16) % 1_000_000);
  const nombre = `Cliente HU60 ${sufijo}`;

  const cliente = await request.post('/api/v1/clientes', {
    headers,
    data: {
      tipoIdentificacion: 'CEDULA',
      identificacion: cedula,
      nombres: 'Cliente',
      apellidos: `HU60 ${sufijo}`,
      email,
    },
  });
  expect(cliente.ok(), await cliente.text()).toBeTruthy();
  const clienteId = ((await cliente.json()) as { id: string }).id;

  const cuenta = await request.post(`/api/v1/clientes/${clienteId}/cuenta`, {
    headers,
    data: {},
  });
  expect(cuenta.ok(), await cuenta.text()).toBeTruthy();

  await iniciarSesion(page, ADMIN.email, ADMIN.password);
  await page.goto('/admin?pestana=usuarios');
  await esperarCarga(page);

  await page.getByRole('button', { name: 'Cuentas de clientes' }).click();
  await esperarCarga(page);

  await page.getByRole('searchbox', { name: 'Buscar', exact: true }).fill(email);
  const fila = page.locator('tbody tr', { hasText: email });
  await expect(fila).toHaveCount(1);

  // 1. Restablece contraseña temporal y comprueba el diálogo de una sola vez.
  await page
    .getByRole('button', { name: new RegExp(`Acciones de la cuenta de ${nombre}`) })
    .click();
  await page.getByRole('menuitem', { name: 'Restablecer contraseña' }).click();
  const alertaRestablecer = page.getByRole('alertdialog');
  await expect(alertaRestablecer).toBeVisible();
  await alertaRestablecer.getByRole('button', { name: 'Restablecer' }).click();

  const dialogoTemporal = page.getByRole('dialog', { name: 'Contraseña temporal' });
  await expect(dialogoTemporal).toBeVisible();
  await expect(dialogoTemporal.getByTestId('contrasena-temporal')).toHaveText(/^[A-Za-z0-9]{16}$/);
  await expect(dialogoTemporal.getByTestId('boton-copiar-contrasena')).toBeVisible();
  await dialogoTemporal.getByRole('button', { name: 'Cerrar' }).click();

  // 2. Desactiva la cuenta aclarando que no desactiva al cliente.
  await page
    .getByRole('button', { name: new RegExp(`Acciones de la cuenta de ${nombre}`) })
    .click();
  await page.getByRole('menuitem', { name: 'Desactivar cuenta' }).click();
  const alertaDesactivar = page.getByRole('alertdialog');
  await expect(alertaDesactivar).toContainText('Esto no desactiva al cliente');
  await alertaDesactivar.getByRole('button', { name: 'Desactivar cuenta' }).click();
  await expect(fila.locator('[data-estado="DESACTIVADA"]')).toBeVisible();

  // 3. Verifica que el cliente sigue activo y reactiva la cuenta.
  const clienteConsulta = await request.get(`/api/v1/clientes/${clienteId}`, { headers });
  expect(((await clienteConsulta.json()) as { activo: boolean }).activo).toBe(true);

  await page
    .getByRole('button', { name: new RegExp(`Acciones de la cuenta de ${nombre}`) })
    .click();
  await page.getByRole('menuitem', { name: 'Reactivar cuenta' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reactivar cuenta' }).click();
  await expect(fila.locator('[data-estado="DESACTIVADA"]')).toHaveCount(0);
});
