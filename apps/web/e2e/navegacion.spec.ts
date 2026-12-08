import { expect, test } from '@playwright/test';

import { cabecerasDeSesion, crearPolizaPropia, esperarCarga, iniciarSesion } from './ayudas';

/**
 * Rediseño Claroscuro v2: navegación del teléfono (barra inferior y hoja «Más»), filtros plegados
 * en «Filtros», buscador global con atajos y el historial condensado del portal.
 */
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };

test.describe('teléfono de 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la barra inferior navega y aria-current sigue a la ruta', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.1' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    const barra = page.getByRole('navigation', { name: 'Navegación del personal' });
    await expect(barra).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();
    await expect(barra.getByRole('link', { name: 'Inicio' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await barra.getByRole('link', { name: 'Pólizas' }).click();
    await expect(page).toHaveURL(/\/polizas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Pólizas' })).toBeVisible();
    await expect(barra.getByRole('link', { name: 'Pólizas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(barra.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );

    await barra.getByRole('link', { name: 'Cartera' }).click();
    await expect(page).toHaveURL(/\/cartera/);
    await expect(barra.getByRole('link', { name: 'Cartera' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('«Más» abre la hoja y un mosaico navega', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.2' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    const barra = page.getByRole('navigation', { name: 'Navegación del personal' });
    await barra.getByRole('button', { name: 'Más' }).click();
    const hoja = page.getByRole('dialog', { name: 'Más opciones' });
    await expect(hoja).toBeVisible();
    for (const destino of ['Clientes', 'Recibos']) {
      await expect(hoja.getByRole('link', { name: destino, exact: true })).toBeVisible();
    }

    await hoja.getByRole('link', { name: 'Clientes', exact: true }).click();
    await expect(page).toHaveURL(/\/clientes$/);
    await expect(hoja).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Clientes' })).toBeVisible();
    await expect(barra.getByRole('button', { name: 'Más' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('«Filtros» aplica un estado en Pagos y «Ver N resultados» deja ?estado= en la URL', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.3' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);
    await page.goto('/pagos');
    await esperarCarga(page);

    await page.getByRole('button', { name: /^Filtros/ }).click();
    const hoja = page.getByRole('dialog', { name: 'Filtros' });
    await expect(hoja).toBeVisible();
    await hoja.getByRole('combobox', { name: 'Filtrar por estado' }).click();
    await page.getByRole('option', { name: 'Registrados' }).click();

    await hoja.getByRole('button', { name: /^Ver \d+ resultados?$/ }).click();
    await expect(hoja).toBeHidden();
    await expect(page).toHaveURL(/\/pagos\?estado=REGISTRADO$/);
    await expect(page.getByRole('button', { name: 'Filtros, 1 activos' })).toBeVisible();
  });

  test('el botón «Buscar» de la cabecera abre el buscador de clientes', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.4' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByRole('combobox', { name: 'Buscar cliente' })).toBeVisible();
  });
});

test.describe('escritorio', () => {
  test('Ctrl+K enfoca el buscador y «Registrar pago» abre el formulario de pago', async ({
    page,
  }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.5' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    const buscador = page.getByRole('combobox', { name: 'Buscar cliente' });
    await expect(buscador).toHaveAttribute('placeholder', 'Buscar cliente, póliza o recibo…');
    await page.keyboard.press('Control+k');
    await expect(buscador).toBeFocused();
    await expect(page.getByRole('listbox', { name: 'Accesos rápidos' })).toBeVisible();
    for (const acceso of ['Pagos por validar', 'Nueva póliza', 'Cartera vencida']) {
      await expect(page.getByRole('option', { name: new RegExp(acceso) })).toBeVisible();
    }

    await page.getByRole('option', { name: /Registrar pago/ }).click();
    await expect(page).toHaveURL(/\/pagos$/);
    await expect(page.getByRole('dialog', { name: 'Registrar pago' })).toBeVisible();
  });

  test('Enter sobre «Registrar pago» abre el formulario y quita ?nuevo=1', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.6' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    await page.keyboard.press('/');
    const buscador = page.getByRole('combobox', { name: 'Buscar cliente' });
    await expect(buscador).toBeFocused();
    const opcion = page.getByRole('option', { name: /Registrar pago/ });
    await expect(opcion).toBeVisible();
    while ((await opcion.getAttribute('aria-selected')) !== 'true') {
      await page.keyboard.press('ArrowDown');
    }
    await page.keyboard.press('Enter');

    await expect(page.getByRole('dialog', { name: 'Registrar pago' })).toBeVisible();
    await expect(page).not.toHaveURL(/nuevo=1/);
  });

  test('/polizas?nuevo=1 abre el formulario de póliza y quita el parámetro', async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.7' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    await page.goto('/polizas?nuevo=1');
    await expect(page.getByRole('dialog', { name: 'Nueva póliza' })).toBeVisible();
    await expect(page).toHaveURL(/\/polizas$/);
  });
});

test.describe('riel de escritorio', () => {
  test('el riel se contrae, se recuerda al recargar y se vuelve a expandir', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.8' });
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    const riel = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(riel).toHaveAttribute('data-contraido', 'false');
    await expect(riel.getByRole('link', { name: 'Recibos' })).toBeVisible();

    await page.getByRole('button', { name: 'Contraer menú' }).click();
    await expect(riel).toHaveAttribute('data-contraido', 'true');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('oasis:riel-contraido')))
      .toBe('1');

    await page.reload();
    await expect(riel).toHaveAttribute('data-contraido', 'true');

    await page.getByRole('button', { name: 'Expandir menú' }).click();
    await expect(riel).toHaveAttribute('data-contraido', 'false');
    await expect(page.getByRole('button', { name: 'Contraer menú' })).toBeVisible();
  });

  test('la ficha del cliente muestra su contacto y lleva a su póliza', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.9' });
    const cabeceras = await cabecerasDeSesion(request, '10.19.1.9', OPERADOR);
    const poliza = await crearPolizaPropia(request, cabeceras);
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    const clienteApi = await request.get(`/api/v1/clientes/${poliza.clienteId}`, {
      headers: cabeceras,
    });
    const { identificacion } = (await clienteApi.json()) as { identificacion: string };
    await page.goto(`/clientes?q=${identificacion}`);
    await esperarCarga(page);

    // ADR-034: el nombre de la fila abre la ficha en página, ya no una fila desplegable.
    const fila = page.locator('tbody tr', { hasText: identificacion }).first();
    await fila.getByRole('link').first().click();
    await expect(page).toHaveURL(new RegExp(`/clientes/${poliza.clienteId}$`));
    await expect(page.getByRole('region', { name: 'Cartera del cliente' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Contacto' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Pólizas del cliente' })).toBeVisible();

    // La póliza se abre en su vista rápida y desde allí, en su página.
    await page.getByRole('button', { name: `Ver la póliza ${poliza.numero}` }).click();
    const vista = page.getByRole('dialog', { name: `Póliza ${poliza.numero}` });
    await expect(vista).toBeVisible();
    await vista.getByRole('link', { name: 'Abrir póliza' }).click();
    await expect(page).toHaveURL(new RegExp(`/polizas/${poliza.id}$`));
  });

  test('«Registrar pago» del detalle de póliza abre el formulario con la póliza elegida', async ({
    page,
    request,
  }) => {
    await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.19.0.10' });
    const cabeceras = await cabecerasDeSesion(request, '10.19.1.10', OPERADOR);
    const poliza = await crearPolizaPropia(request, cabeceras);
    await iniciarSesion(page, OPERADOR.email, OPERADOR.password);

    await page.goto(`/polizas/${poliza.id}`);
    await page.getByRole('link', { name: 'Registrar pago' }).click();

    const dialogo = page.getByRole('dialog', { name: 'Registrar pago' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('combobox', { name: 'Póliza', exact: true })).toHaveValue(
      poliza.numero,
    );
    await expect(page).not.toHaveURL(/nuevo=1/);
  });
});
