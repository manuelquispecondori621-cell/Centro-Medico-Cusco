import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  process.env['CMC_SCREENSHOT_DIR'] ??
  'C:/Users/Usuario/.gemini/antigravity-cli/brain/6f444477-cb6e-4c34-b294-05c2ccf9fb83/screenshots';

const ADMIN_INITIAL_PASS = 'ChangeMeOnFirstLogin!2026';
const ADMIN_ROTATED_PASS = 'AdminE2eRotated!2026';

test.describe('Centro Médico Cusco — Identidad Vectorial, Responsive y Capturas Visuales', () => {
  test('verifica logotipo vectorial SVG, variantes, fondos claro/oscuro, escritorio/tablet y captura pantallas clave', async ({
    page,
  }) => {
    mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Login en Escritorio (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await expect(page.getByRole('img', { name: /Centro Médico Cusco/i }).first()).toBeVisible();
    await expect(page.getByText('CUSCO', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOT_DIR, '01-login-desktop.png'), fullPage: false });

    // 2. Login en Tablet (768x1024)
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.getByRole('img', { name: /Centro Médico Cusco/i }).last()).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOT_DIR, '02-login-tablet.png'), fullPage: false });

    // Volver a escritorio e iniciar sesión (soporta primera ejecución o contraseña ya rotada)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Usuario').fill('admin');
    await page.getByLabel('Contraseña').fill(ADMIN_ROTATED_PASS);
    await page.getByRole('button', { name: /Ingresar/i }).click();

    const landedOnDashboard = await page
      .waitForURL(/\/panel\/dashboard/, { timeout: 4000 })
      .then(() => true)
      .catch(() => false);

    if (!landedOnDashboard) {
      await page.getByLabel('Usuario').fill('admin');
      await page.getByLabel('Contraseña').fill(ADMIN_INITIAL_PASS);
      await page.getByRole('button', { name: /Ingresar/i }).click();
      await page.getByLabel('Nueva contraseña segura').fill(ADMIN_ROTATED_PASS);
      await page.getByLabel('Confirmar nueva contraseña').fill(ADMIN_ROTATED_PASS);
      await page.getByRole('button', { name: /Guardar nueva contraseña/i }).click();
      await expect(page).toHaveURL(/\/panel\/dashboard/);
    }

    // 3. Dashboard corporativo
    await expect(page.getByRole('heading', { name: /Bienvenido/i })).toBeVisible();
    await expect(page.getByRole('img', { name: /Centro Médico Cusco/i }).first()).toBeVisible();
    await page.screenshot({
      path: join(SCREENSHOT_DIR, '03-dashboard-desktop.png'),
      fullPage: false,
    });

    // 4. Sidebar colapsable
    await page.getByRole('button', { name: /Contraer barra lateral/i }).click();
    await page.screenshot({
      path: join(SCREENSHOT_DIR, '04-sidebar-collapsed.png'),
      fullPage: false,
    });
    await page.getByRole('button', { name: /Expandir barra lateral/i }).click();

    // 5. Configuración Institucional (vista previa fondo claro y oscuro + variante HEALTH/Lema)
    await page.goto('/panel/configuracion');
    await expect(page.getByText(/Vista Previa de Identidad Vectorial/i)).toBeVisible();
    await expect(page.getByText(/Versión Fondo Claro/i)).toBeVisible();
    await expect(page.getByText(/Versión Fondo Oscuro/i)).toBeVisible();
    await page.screenshot({
      path: join(SCREENSHOT_DIR, '05-configuracion-marca.png'),
      fullPage: false,
    });

    // 6. Caja corporativa
    await page.goto('/panel/caja');
    await expect(page.getByRole('heading', { name: /^Caja$/i })).toBeVisible();
    await page.screenshot({
      path: join(SCREENSHOT_DIR, '06-caja-corporativa.png'),
      fullPage: false,
    });

    // 7. Verificar que los archivos SVG estáticos en /brand/ responden 200 OK
    for (const asset of [
      '/brand/logo-centro-medico-cusco.svg',
      '/brand/logo-centro-medico-cusco-vertical.svg',
      '/brand/logo-centro-medico-cusco-symbol.svg',
      '/brand/logo-centro-medico-cusco-mono.svg',
      '/brand/logo-centro-medico-cusco-dark.svg',
      '/brand/logo-centro-medico-cusco-sidebar.svg',
      '/brand/favicon.svg',
    ]) {
      const resp = await page.request.get(asset);
      expect(resp.status(), `Asset ${asset} must return 200`).toBe(200);
      expect(await resp.text()).toContain('<svg');
    }

    expect(pageErrors).toEqual([]);
  });
});
