import { expect, test } from '@playwright/test';

import { esperarCarga, iniciarSesion } from './ayudas';

/**
 * HU-56 (Ola I6): el panel del sistema solo ofrece «Ejecutar ahora» en las tareas ejecutables;
 * `recordatorio-cuotas` explica por qué no se puede lanzar a mano.
 */
test('solo las tareas ejecutables ofrecen «Ejecutar ahora» en el panel del sistema (HU-56)', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.71.0.1' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await iniciarSesion(page, 'admin@oasis.com', 'Admin.Oasis1');

  await page.goto('/admin?pestana=sistema');
  await esperarCarga(page);

  const tareas = page.getByRole('list', { name: 'Tareas programadas' });
  await expect(tareas).toBeVisible();

  const recordatorio = tareas.getByRole('listitem').filter({ hasText: 'recordatorio-cuotas' });
  await expect(recordatorio).toBeVisible();
  await expect(recordatorio.getByRole('button', { name: /^Ejecutar ahora/ })).toHaveCount(0);
  await expect(recordatorio).toContainText('solo corre en su horario programado');

  const vencimiento = tareas.getByRole('listitem').filter({ hasText: 'vencimiento-cuotas' });
  const ejecutar = vencimiento.getByRole('button', { name: 'Ejecutar ahora: vencimiento-cuotas' });
  await expect(ejecutar).toBeVisible();

  await ejecutar.click();
  await expect(page.getByText('Tarea vencimiento-cuotas solicitada')).toBeVisible();
});
