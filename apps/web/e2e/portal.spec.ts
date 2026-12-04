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

/**
 * HU-05, HU-33, HU-29 y HU-25 por la interfaz: el ADMIN crea la cuenta desde la ficha, el cliente
 * cambia la contraseña temporal, acepta la política y llega a su portal, donde ve el saldo de su
 * póliza y abre el recibo imprimible de un pago validado.
 */
const ADMIN = { email: 'admin@oasis.com', password: 'Admin.Oasis1' };
const PASSWORD_NUEVA = 'Nueva.Clave21';

test('el primer ingreso del cliente va de la contraseña a la política y al portal, con saldo y recibo (HU-05, HU-33, HU-29)', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.29.0.1' });
  const cabeceras = await cabecerasDeSesion(request, '10.29.1.1', ADMIN);
  const sufijo = Date.now();
  const cedula = cedulaValida(sufijo);
  const email = `portal.e2e.${sufijo}@example.com`;

  // Datos de la prueba por API (D22): un cliente nuevo con una póliza propia y un pago validado.
  const cliente = await request.post('/api/v1/clientes', {
    headers: cabeceras,
    data: {
      tipoIdentificacion: 'CEDULA',
      identificacion: cedula,
      nombres: 'María Fernanda',
      apellidos: `Ñacato ${sufijo}`,
      email,
    },
  });
  expect(cliente.ok(), await cliente.text()).toBeTruthy();
  const clienteId = ((await cliente.json()) as { id: string }).id;

  const poliza = await crearPolizaPropia(request, cabeceras, { clienteId, prima: '300.00' });
  const pago = await request.post('/api/v1/pagos', {
    headers: cabeceras,
    data: {
      polizaId: poliza.id,
      monto: '100.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-PORTAL-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  const validado = await request.patch(
    `/api/v1/pagos/${((await pago.json()) as { id: string }).id}/validar`,
    { headers: cabeceras, data: { confirmado: true } },
  );
  expect(validado.ok(), await validado.text()).toBeTruthy();
  const recibo = ((await validado.json()) as { recibo: { id: string; codigo: string } }).recibo;

  // El portal solo muestra el recibo cuando el anclaje terminó.
  await expect
    .poll(
      async () => {
        const respuesta = await request.get(`/api/v1/recibos/${recibo.id}`, {
          headers: cabeceras,
        });
        return ((await respuesta.json()) as { estado: string }).estado;
      },
      { timeout: 120_000, intervals: [500, 1_000] },
    )
    .toBe('ANCLADO');

  // 1. El ADMIN crea la cuenta desde la ficha del cliente (D1).
  await iniciarSesion(page, ADMIN.email, ADMIN.password);
  await page.goto(`/clientes/${clienteId}`);
  await esperarCarga(page);
  await expect(page.getByText('Sin cuenta')).toBeVisible();
  await page.getByTestId('boton-crear-cuenta').click();

  const dialogo = page.getByRole('dialog', { name: 'Crear cuenta del cliente' });
  await expect(dialogo).toBeVisible();
  await dialogo.getByTestId('boton-crear-cuenta').click();
  await expect(dialogo.getByTestId('cuenta-creada')).toBeVisible();
  const contrasenaTemporal = (
    (await dialogo.getByTestId('contrasena-temporal').textContent()) ?? ''
  ).trim();
  expect(contrasenaTemporal).toHaveLength(16);
  await expect(dialogo.getByTestId('resultado-correo')).toContainText('Enviada a');
  await dialogo.getByTestId('boton-listo-cuenta').click();
  await expect(dialogo).toBeHidden();
  await expect(page.getByText('Pendiente de primer ingreso').first()).toBeVisible();

  // 2. El cliente entra con la temporal: la guarda lo lleva a cambiar la contraseña (D2).
  await page.getByTestId('menu-usuario').click();
  await page.getByTestId('boton-logout').click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(contrasenaTemporal);
  await page.getByTestId('boton-login').click();

  await expect(page).toHaveURL(/\/cambiar-contrasena$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cambie su contraseña' })).toBeVisible();
  // La pantalla obligatoria va sin navegación: no hay otra salida que completar el paso.
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await page.getByLabel('Contraseña actual', { exact: true }).fill(contrasenaTemporal);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(PASSWORD_NUEVA);
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill(PASSWORD_NUEVA);
  await page.getByTestId('boton-cambiar-contrasena').click();

  // 3. Sin la política aceptada no hay portal: el segundo paso obligatorio (D4).
  await expect(page).toHaveURL(/\/politica$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Política de tratamiento de datos personales' }),
  ).toBeVisible();
  await expect(page.getByText(/Antes de usar el portal necesita conocer y aceptar/)).toBeVisible();
  await expect(page.getByTestId('boton-aceptar-politica')).toBeDisabled();
  await page.getByLabel('He leído y acepto la política de tratamiento de datos').check();
  await page.getByTestId('boton-aceptar-politica').click();

  // 4. Inicio del portal (HU-29).
  await expect(page).toHaveURL(/\/portal$/);
  await expect(
    page.getByRole('heading', { level: 1, name: /^Hola, María Fernanda/ }),
  ).toBeVisible();

  // 5. Pólizas con saldo y «Pagado $X de $Y» (HU-15, D25).
  await page
    .getByRole('navigation', { name: 'Secciones del portal' })
    .getByRole('link', { name: 'Pólizas' })
    .click();
  await expect(page).toHaveURL(/\/portal\/polizas$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Mis pólizas' })).toBeVisible();
  await esperarCarga(page);
  await expect(page.getByText(`Pagado $100,00 de $300,00`)).toBeVisible();
  await expect(page.getByRole('link', { name: `Ver póliza ${poliza.numero}` })).toBeVisible();
  const avance = page.getByRole('progressbar', {
    name: `Avance del pago de la póliza ${poliza.numero}`,
  });
  await expect(avance).toHaveAttribute('aria-valuenow', '33');
  await expect(avance).toHaveAttribute('aria-valuetext', `Pagado $100,00 de $300,00 (33 %)`);

  // 6. Recibo imprimible desde el portal (D7, D8).
  await page
    .getByRole('navigation', { name: 'Secciones del portal' })
    .getByRole('link', { name: 'Recibos' })
    .click();
  await expect(page).toHaveURL(/\/portal\/recibos$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Mis recibos' })).toBeVisible();
  const fila = page.getByRole('listitem').filter({ hasText: recibo.codigo });
  await expect(fila).toBeVisible();
  await fila.getByRole('link', { name: `Ver e imprimir el recibo ${recibo.codigo}` }).click();

  await expect(page).toHaveURL(new RegExp(`/portal/recibos/${recibo.id}$`));
  const hoja = page.getByRole('article', { name: 'Recibo de pago' });
  await expect(hoja).toBeVisible();
  await expect(hoja).toContainText(recibo.codigo);
  await expect(hoja).toContainText(`******${cedula.slice(-4)}`);
  await expect(hoja).not.toContainText(cedula);
  await expect(hoja.locator('svg title')).toHaveText(
    `Código QR para verificar el recibo ${recibo.codigo}`,
  );
  await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeVisible();
});
