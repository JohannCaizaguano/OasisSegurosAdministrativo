import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { cabecerasDeSesion, crearPolizaPropia, ENLACE_PAGOS, esperarCarga } from './ayudas';

/**
 * HT-09 (D9): flujo principal de punta a punta en los 3 navegadores (Chromium, Firefox y WebKit):
 * login operador → registrar pago → validar → recibo anclado → vista imprimible → verificación del
 * cliente con QR.
 */
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };
const CLIENTE = { email: 'cliente@oasis.com', password: 'Cliente.Oasis1' };

const IP_POR_NAVEGADOR: Record<string, string> = {
  chromium: '10.9.1.1',
  firefox: '10.9.2.1',
  webkit: '10.9.3.1',
};

test('flujo principal: registrar pago, validar, anclar, imprimir y verificar como cliente (HT-09)', async ({
  page,
  request,
}, testInfo) => {
  test.slow();
  const ip = IP_POR_NAVEGADOR[testInfo.project.name] ?? '10.9.4.1';
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': ip });

  // 0. Preparar una póliza propia del cliente del seed para que el CLIENTE pueda verificar su QR.
  const cabecerasCliente = await cabecerasDeSesion(request, `${ip.slice(0, -1)}2`, CLIENTE);
  const misPolizas = await request.get('/api/v1/mis-polizas?page=1&pageSize=1', {
    headers: cabecerasCliente,
  });
  expect(misPolizas.ok()).toBeTruthy();
  const clienteId = ((await misPolizas.json()) as { data: Array<{ clienteId: string }> }).data[0]
    .clienteId;

  const cabecerasOperador = await cabecerasDeSesion(request, `${ip.slice(0, -1)}3`, OPERADOR);
  const poliza = await crearPolizaPropia(request, cabecerasOperador, {
    clienteId,
    prima: '150.00',
  });
  const referencia = `HT09-${testInfo.project.name.toUpperCase()}-${randomUUID().slice(0, 8)}`;

  // 1. Login del operador.
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(OPERADOR.email);
  await page.getByLabel('Contraseña').fill(OPERADOR.password);
  await page.getByTestId('boton-login').click();
  await expect(
    page.getByRole('heading', { name: /^(Hola|Buenos días|Buenas tardes|Buenas noches),/ }),
  ).toBeVisible();

  // 2. Registrar pago desde la interfaz.
  await page.getByRole('link', { name: ENLACE_PAGOS }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pagos', exact: true })).toBeVisible();
  await esperarCarga(page);

  await page.getByTestId('boton-nuevo-pago').click();
  const dialogoRegistrar = page.getByRole('dialog', { name: 'Registrar pago' });
  await expect(dialogoRegistrar).toBeVisible();
  await dialogoRegistrar.getByRole('combobox', { name: 'Póliza' }).fill(poliza.numero);
  await dialogoRegistrar.getByRole('option', { name: new RegExp(poliza.numero) }).click();
  await dialogoRegistrar.getByLabel('Monto').fill('35.50');
  await dialogoRegistrar.getByLabel('Referencia').fill(referencia);
  await dialogoRegistrar.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(dialogoRegistrar).toBeHidden();

  // 3. Validar el pago recién registrado.
  await page.goto(`/pagos?polizaId=${poliza.id}`);
  await esperarCarga(page);
  const filaPago = page.locator('tbody tr', { hasText: referencia });
  await expect(filaPago).toBeVisible({ timeout: 15_000 });
  await filaPago.getByRole('button', { name: 'Validar' }).click();

  const dialogoValidar = page.getByRole('dialog', { name: 'Validar pago' });
  await expect(dialogoValidar).toBeVisible();
  await dialogoValidar.getByLabel(/confirmo que revisé/i).check();
  await dialogoValidar.getByTestId('confirmar-validar').click();

  const toast = page.getByText(/Recibo RC-[A-Z0-9]+/).first();
  await expect(toast).toBeVisible();
  const codigo = /RC-[A-Z0-9]+/.exec((await toast.textContent()) ?? '')?.[0];
  expect(codigo, 'el toast debe incluir el código del recibo').toBeTruthy();

  // 4. Esperar el anclaje del recibo y comprobar QR y detalle.
  await page.getByRole('link', { name: 'Recibos', exact: true }).click();
  const filaRecibo = page.locator('tbody tr', { hasText: codigo as string });
  await expect(filaRecibo.locator('[data-estado="ANCLADO"]')).toHaveText('Verificable', {
    timeout: 90_000,
  });

  await filaRecibo.getByRole('link', { name: 'Ver detalle' }).click();
  await expect(page.getByTestId('estado-recibo')).toHaveAttribute('data-estado', 'ANCLADO');
  await expect(page.getByTestId('qr-recibo')).toBeVisible();

  // 5. Abrir vista imprimible del recibo.
  await page.getByRole('link', { name: 'Imprimir' }).click();
  await expect(page).toHaveURL(/\/recibos\/[^/]+\/imprimir$/);
  const hoja = page.getByRole('article', { name: 'Recibo de pago' });
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText(codigo as string);
  await expect(hoja.locator('[data-estado]')).toHaveAttribute('data-estado', 'ANCLADO');

  // 6. Cerrar sesión y verificar el recibo desde el enlace del QR como CLIENTE.
  await page.getByTestId('menu-usuario').click();
  await page.getByTestId('boton-logout').click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto(`/recibos/verificar/${codigo}`);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Correo electrónico').fill(CLIENTE.email);
  await page.getByLabel('Contraseña').fill(CLIENTE.password);
  await page.getByTestId('boton-login').click();

  await expect(page).toHaveURL(new RegExp(`/recibos/verificar/${codigo}$`));
  const resultado = page.getByTestId('resultado-verificacion');
  await expect(resultado).toHaveAttribute('data-estado', 'AUTENTICO', { timeout: 30_000 });
  await expect(resultado).toContainText('Auténtico');
  await expect(resultado).toContainText(codigo as string);
});
