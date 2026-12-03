import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import {
  cabecerasDeSesion,
  crearPolizaPropia,
  esperarCarga,
  hoyEnGuayaquil,
  iniciarSesion,
} from './ayudas';

/**
 * HU-27 (D17 y D18) por la interfaz: el ADMIN anula un recibo ANCLADO con su motivo, el detalle
 * muestra la anulación y la verificación del mismo código responde «Anulado». El recibo se emite
 * por API sobre una póliza propia, esperando el anclaje como en `pagos-cuotas.spec.ts`.
 */
const ADMIN = { email: 'admin@oasis.com', password: 'Admin.Oasis1' };
const OPERADOR = { email: 'operador@oasis.com', password: 'Operador.Oasis1' };
const MOTIVO = 'Pago aplicado a la póliza equivocada';

test('el ADMIN anula un recibo ANCLADO y la verificación muestra «Anulado» (HU-27, D17/D18)', async ({
  page,
  request,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.27.0.1' });
  const cabeceras = await cabecerasDeSesion(request, '10.27.1.1', OPERADOR);

  const poliza = await crearPolizaPropia(request, cabeceras, { prima: '1000.00' });
  const pago = await request.post('/api/v1/pagos', {
    headers: cabeceras,
    data: {
      polizaId: poliza.id,
      monto: '100.00',
      fechaPago: hoyEnGuayaquil(),
      metodo: 'TRANSFERENCIA',
      referencia: `E2E-ANULA-${randomUUID()}`,
    },
  });
  expect(pago.ok(), await pago.text()).toBeTruthy();
  const validado = await request.patch(
    `/api/v1/pagos/${((await pago.json()) as { id: string }).id}/validar`,
    { headers: cabeceras, data: { confirmado: true } },
  );
  expect(validado.ok(), await validado.text()).toBeTruthy();
  const recibo = ((await validado.json()) as { recibo: { id: string; codigo: string } }).recibo;

  // Solo un recibo ANCLADO se puede anular (D17): se espera el anclaje antes de abrir la pantalla.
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

  await iniciarSesion(page, ADMIN.email, ADMIN.password);
  await page.goto(`/recibos/${recibo.id}`);
  await esperarCarga(page);
  await expect(page.getByTestId('estado-recibo')).toHaveAttribute('data-estado', 'ANCLADO');
  await expect(page.getByTestId('estado-recibo')).toHaveText('Verificable');

  // El motivo es obligatorio y la acción no se deshace: el botón nace deshabilitado.
  await page.getByRole('button', { name: 'Anular recibo' }).click();
  const dialogo = page.getByRole('dialog', { name: `Anular el recibo ${recibo.codigo}` });
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText('La acción no se puede deshacer');
  await expect(dialogo).toContainText('No incluya datos personales');
  await expect(dialogo.getByTestId('confirmar-anular')).toBeDisabled();

  await dialogo.getByLabel('Motivo de la anulación').fill(MOTIVO);
  await dialogo.getByTestId('confirmar-anular').click();
  await expect(dialogo).toBeHidden();

  // El detalle pasa a «Anulado» con su motivo, su fecha y su autor (D17).
  await expect(page.getByTestId('estado-recibo')).toHaveAttribute('data-estado', 'ANULADO');
  await expect(page.getByTestId('estado-recibo')).toHaveText('Anulado');
  await expect(page.getByRole('heading', { level: 2, name: 'Recibo anulado' })).toBeVisible();
  await expect(page.getByText(MOTIVO)).toBeVisible();
  await expect(page.getByTestId('fecha-anulacion')).not.toHaveText('—');
  await expect(page.getByTestId('anulado-por')).toContainText(ADMIN.email);
  await expect(page.getByRole('button', { name: 'Anular recibo' })).toHaveCount(0);

  // La verificación del mismo código responde ANULADO sin consultar la cadena (D18).
  await page.goto(`/recibos/verificar/${recibo.codigo}`);
  const resultado = page.getByTestId('resultado-verificacion');
  await expect(resultado).toHaveAttribute('data-estado', 'ANULADO');
  await expect(resultado).toContainText('Anulado');
  await expect(resultado).toContainText(recibo.codigo);
});
