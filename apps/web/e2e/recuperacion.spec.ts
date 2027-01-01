import { expect, test } from '@playwright/test';

/**
 * HU-31 por la interfaz: acceso a `/recuperar` desde `/login`, mensaje neutro de envío y flujo de
 * `/restablecer#token=...` limpiando el fragmento de la URL inmediatamente.
 */
test('solicitud de recuperación desde login muestra mensaje neutro (HU-31)', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.31.0.1' });

  await page.goto('/login');
  await page.getByRole('link', { name: '¿Olvidó su contraseña?' }).click();
  await expect(page).toHaveURL(/\/recuperar$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Recuperar contraseña' })).toBeVisible();

  await page.getByLabel('Correo electrónico').fill('usuario.inexistente@example.com');
  await page.getByTestId('boton-recuperar').click();

  const confirmacion = page.getByTestId('recuperar-enviado');
  await expect(confirmacion).toBeVisible();
  await expect(confirmacion).toContainText(
    'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.',
  );
});

test('restablecer borra el token del fragmento de la URL inmediatamente y maneja token inválido o ausente (HU-31)', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.31.0.2' });

  // Con fragmento #token=...: la pantalla debe limpiar el hash de la URL al montar.
  await page.goto('/restablecer#token=token-ficticio-e2e-1234567890');
  await expect(page.getByRole('heading', { level: 1, name: 'Nueva contraseña' })).toBeVisible();
  await expect(page.getByTestId('formulario-restablecer')).toBeVisible();

  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
  expect(page.url()).not.toContain('#token=');
  expect(page.url()).not.toContain('token-ficticio-e2e');

  // Al enviar un token inválido, el API responde 400 y se muestra alerta con enlace a /recuperar.
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('K9#mP2$vL8!qR4@xW7');
  await page.getByLabel('Confirmar nueva contraseña').fill('K9#mP2$vL8!qR4@xW7');
  await page.getByTestId('boton-restablecer').click();

  const alerta = page.getByTestId('error-restablecer');
  await expect(alerta).toBeVisible();
  await expect(alerta.getByRole('link', { name: /Solicitar un nuevo enlace/ })).toHaveAttribute(
    'href',
    '/recuperar',
  );

  // Sin token en la URL: muestra el aviso de enlace incompleto.
  await page.goto('/restablecer');
  await expect(page.getByTestId('restablecer-sin-token')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Solicitar nuevo enlace' })).toHaveAttribute(
    'href',
    '/recuperar',
  );
});
