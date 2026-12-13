import { expect, test } from '@playwright/test';

const ADMIN_INITIAL_PASS = 'ChangeMeOnFirstLogin!2026';
const ADMIN_ROTATED_PASS = 'AdminE2eRotated!2026';

test.describe('Clínica SaaS Commercial UI — 21 Pantallas y Flujos Reales (Playwright E2E)', () => {
  test('Login con validación Zod, rotación obligatoria, búsqueda rápida y navegación por las 21 pantallas', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Login + validación Zod en formulario vacío
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Iniciar Sesión/i })).toBeVisible();
    await page.getByRole('button', { name: /Ingresar/i }).click();
    await expect(page.getByText('Ingrese su nombre de usuario')).toBeVisible();

    // Autenticación inicial como admin (requiere cambio obligatorio)
    await page.getByLabel('Usuario').fill('admin');
    await page.getByLabel('Contraseña').fill(ADMIN_INITIAL_PASS);
    await page.getByRole('button', { name: /Ingresar/i }).click();

    await expect(
      page.getByRole('heading', { name: /Cambio Obligatorio de Contraseña/i }),
    ).toBeVisible();
    await page.getByLabel('Nueva contraseña segura').fill(ADMIN_ROTATED_PASS);
    await page.getByLabel('Confirmar nueva contraseña').fill(ADMIN_ROTATED_PASS);
    await page.getByRole('button', { name: /Guardar nueva contraseña/i }).click();

    // 2. Dashboard
    await expect(page).toHaveURL(/\/panel\/dashboard/);
    await expect(page.getByRole('heading', { name: /Bienvenido/i })).toBeVisible();

    // Búsqueda rápida (Ctrl+K / botón de header)
    await page.getByRole('button', { name: /Búsqueda rápida/i }).click();
    await expect(page.getByText('Búsqueda rápida clínica')).toBeVisible();
    await page.keyboard.press('Escape');

    // Navegación verificada por las 20 pantallas autenticadas del panel (+ Login = 21)
    const routes: Array<{ path: string; heading: RegExp }> = [
      { path: '/panel/dashboard', heading: /Bienvenido/i },
      { path: '/panel/recepcion', heading: /Recepción/i },
      { path: '/panel/pacientes', heading: /Pacientes/i },
      { path: '/panel/medicos', heading: /Médicos/i },
      { path: '/panel/especialidades', heading: /Especialidades/i },
      { path: '/panel/horarios', heading: /Horarios/i },
      { path: '/panel/agenda', heading: /Agenda/i },
      { path: '/panel/cola-espera', heading: /Cola de espera/i },
      { path: '/panel/medico', heading: /Pantalla del Médico|Consultorio/i },
      { path: '/panel/historia-clinica', heading: /Historia clínica/i },
      { path: '/panel/diagnosticos', heading: /Diagnósticos \(CIE-10\)/i },
      { path: '/panel/recetas', heading: /Recetas/i },
      { path: '/panel/laboratorio', heading: /Laboratorio/i },
      { path: '/panel/imagenes', heading: /Imágenes/i },
      { path: '/panel/documentos', heading: /Documentos/i },
      { path: '/panel/caja', heading: /Caja/i },
      { path: '/panel/reportes', heading: /Reportes/i },
      { path: '/panel/usuarios', heading: /Usuarios/i },
      { path: '/panel/roles', heading: /Roles y permisos/i },
      { path: '/panel/configuracion', heading: /Configuración/i },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await expect(page.getByRole('heading', { name: r.heading }).first()).toBeVisible({
        timeout: 10000,
      });
    }

    expect(pageErrors).toEqual([]);
  });

  test('Operaciones principales conectadas a PostgreSQL (Especialidad, Paciente, Caja Combinada S/60+S/40, Reportes y RBAC por rol)', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Login como admin (con contraseña ya rotada por el test anterior)
    await page.goto('/login');
    await page.getByLabel('Usuario').fill('admin');
    await page.getByLabel('Contraseña').fill(ADMIN_ROTATED_PASS);
    await page.getByRole('button', { name: /Ingresar/i }).click();
    await expect(page).toHaveURL(/\/panel\/dashboard/);

    // 1. Crear paciente real desde Recepción (RHF + Zod)
    await page.goto('/panel/recepcion');
    await page.getByRole('button', { name: /Nuevo Paciente/i }).click();
    await page.locator('input[name="identifierNumber"]').fill('45891234');
    await page.locator('input[name="firstName"]').fill('Valeria');
    await page.locator('input[name="lastName"]').fill('Salazar');
    await page.locator('input[name="birthDate"]').fill('1992-07-15');
    await page.getByRole('button', { name: /Guardar Paciente/i }).click();
    await expect(page.getByText(/Paciente Valeria Salazar registrado/i)).toBeVisible();

    // 2. Verificar paciente en /panel/pacientes
    await page.goto('/panel/pacientes');
    await expect(page.getByText('Valeria Salazar')).toBeVisible();

    // 3. Caja: Abrir CAJA-01, crear servicio de S/ 100.00 en Tarifario, venta directa y pago combinado S/ 60 Efectivo + S/ 40 Yape
    await page.goto('/panel/caja');
    await page.getByRole('button', { name: /Abrir Caja/i }).click();
    await expect(page.getByText(/CAJA ABIERTA/i)).toBeVisible();

    await page.getByRole('button', { name: /Tarifario y Liquidaciones/i }).click();
    await page.getByPlaceholder('Código (ej. CONS-MED-01)').fill('CONS-E2E-100');
    await page.getByPlaceholder('Nombre del servicio').fill('Consulta E2E General');
    await page.getByRole('button', { name: /Agregar al Tarifario/i }).click();
    await expect(page.getByText(/CONS-E2E-100/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Cobros, Ventas y Devoluciones/i }).click();
    await expect(page.locator('#sale-patient option')).toHaveCount(2);
    await expect(page.locator('#sale-service option')).toHaveCount(2);
    await page.getByLabel('Paciente').selectOption({ index: 1 });
    await page.getByLabel('Servicio del tarifario').selectOption({ index: 1 });
    await page.getByRole('button', { name: /Generar Deuda/i }).click();
    await expect(page.getByText(/generada por S\/ 100\.00/i)).toBeVisible();

    // Pago combinado: 60.00 Efectivo + 40.00 Yape
    await page.getByRole('button', { name: /Agregar otro método/i }).click();
    const legAmountInputs = page.getByPlaceholder('60.00');
    await legAmountInputs.nth(0).fill('60.00');
    await legAmountInputs.nth(1).fill('40.00');
    await page.getByRole('button', { name: /Registrar Pago Combinado \(2\)/i }).click();
    await expect(page.getByText(/Se registraron 2 pago\(s\) independiente\(s\)/i)).toBeVisible();

    // 4. Reportes: verificar S/ 100.00 reales en PostgreSQL
    await page.goto('/panel/reportes');
    await expect(page.getByText('S/ 100.00').first()).toBeVisible();

    // 5. Usuarios + verificación de navegación por rol (RECEPCION no ve Usuarios ni Roles)
    await page.goto('/panel/usuarios');
    await page.getByRole('button', { name: /Nuevo Usuario/i }).click();
    await page.locator('input[name="username"]').fill('recep.e2e');
    await page.locator('input[name="email"]').fill('recep.e2e@clinica.local');
    await page.locator('input[name="firstName"]').fill('Sofía');
    await page.locator('input[name="lastName"]').fill('Campos');
    await page.locator('input[name="temporaryPassword"]').fill('RecepTemp!2026');
    await page.getByRole('button', { name: /Crear Usuario/i }).click();
    await expect(page.getByText(/Usuario @recep\.e2e creado/i)).toBeVisible();

    // Cerrar sesión de admin (con diálogo de confirmación)
    await page
      .getByRole('button', { name: /Cerrar sesión/i })
      .first()
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Cerrar sesión/i })
      .click();
    await expect(page).toHaveURL(/\/login/);

    // Login como RECEPCION y rotar contraseña
    await page.getByLabel('Usuario').fill('recep.e2e');
    await page.getByLabel('Contraseña').fill('RecepTemp!2026');
    await page.getByRole('button', { name: /Ingresar/i }).click();
    await page.getByLabel('Nueva contraseña segura').fill('RecepFinal!2026');
    await page.getByLabel('Confirmar nueva contraseña').fill('RecepFinal!2026');
    await page.getByRole('button', { name: /Guardar nueva contraseña/i }).click();
    await expect(page).toHaveURL(/\/panel\/dashboard/);

    // Verificar navegación filtrada por rol RECEPCION
    const nav = page.getByRole('navigation', { name: /Navegación clínica por roles/i });
    await expect(nav.getByRole('link', { name: 'Recepción' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Agenda' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Caja' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Roles y permisos' })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });
});
