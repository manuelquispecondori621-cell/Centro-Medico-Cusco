import { expect, test } from '@playwright/test';

test.describe('Plataforma Base - Shell de Infraestructura', () => {
  test('expone la página base en español de Perú con las capas arquitectónicas', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('lang', 'es-PE');
    await expect(
      page.getByRole('heading', {
        name: /Sistema Integral de Gestión — Clínica Ambulatoria/i,
      }),
    ).toBeVisible();
    await expect(page.getByText('Frontend Web')).toBeVisible();
    await expect(page.getByText('Backend Modular')).toBeVisible();
  });

  test('el endpoint local /api/health responde 200 OK', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('@clinica/web');
  });
});
