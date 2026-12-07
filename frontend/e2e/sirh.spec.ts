import { test, expect, type Locator, type Page } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@erp-sirh.ma';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Admin@1234';

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login$/);
}

/** Submit button of the open form: inside the <form>, or in a slide-over footer (form="…"). */
function submitButton(page: Page) {
  return page.locator('form button[type="submit"], button[type="submit"][form]').first();
}

async function selectEmployeeOption(select: Locator, matricule: string) {
  const option = select.locator('option', { hasText: matricule }).first();
  await expect(option).toHaveCount(1);
  const value = await option.getAttribute('value');
  if (!value) throw new Error(`Option introuvable pour ${matricule}`);
  await select.selectOption(value);
}

test.describe('ERP · SIRH — Tests End-to-End Navigateur', () => {
  test('1. Redirection non authentifiée & refus mauvais mot de passe', async ({ page }) => {
    await page.goto('/employees');
    await expect(page).toHaveURL(/\/login$/);

    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill('MauvaisMotDePasse!99');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('2. Connexion Admin & parcours complet de tous les modules sans erreur HTTP 404/500', async ({ page }) => {
    const serverErrors: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400) {
        serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });

    await loginAsAdmin(page);

    const routes: Array<{ path: string; heading: RegExp }> = [
      { path: '/departments', heading: /Départements/i },
      { path: '/employees', heading: /Employés/i },
      { path: '/contracts', heading: /Contrats/i },
      { path: '/leaves', heading: /Congés/i },
      { path: '/attendances', heading: /Présences/i },
      { path: '/payroll', heading: /Paie/i },
      { path: '/recruitment', heading: /Recrutement/i },
      { path: '/trainings', heading: /Formations/i },
      { path: '/evaluations', heading: /Évaluations/i },
      { path: '/users', heading: /Utilisateurs/i },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await expect(page.locator('h2').first()).toContainText(r.heading);
    }

    expect(serverErrors).toEqual([]);
  });

  test('3. Flux UI complet : création employé -> contrat -> congé -> présence -> bulletin PDF', async ({ page }) => {
    const uid = Date.now().toString().slice(-5);
    const matricule = `UI-${uid}`;
    const firstName = 'Salma';
    const lastName = `Idrissi${uid}`;

    await loginAsAdmin(page);

    // 3a. Ouvrir le formulaire et créer un employé
    await page.goto('/employees');
    await page.getByRole('button', { name: /Ajouter un employé/i }).first().click();
    const empInputs = page.locator('form input');
    await empInputs.nth(0).fill(matricule);
    await empInputs.nth(1).fill(firstName);
    await empInputs.nth(2).fill(lastName);
    await submitButton(page).click();
    await expect(page.getByText(`${firstName} ${lastName}`)).toBeVisible();

    // 3b. Créer un contrat CDI actif pour cet employé
    await page.goto('/contracts');
    await page.getByRole('button', { name: /Créer un contrat/i }).first().click();
    await selectEmployeeOption(page.locator('form select').first(), matricule);
    await page.locator('form input[type="number"]').first().fill('14000');
    await submitButton(page).click();
    await expect(page.locator('tbody tr', { hasText: `${firstName} ${lastName}` }).first()).toBeVisible();

    // 3c. Déposer une demande de congé et la valider RH
    await page.goto('/leaves');
    await page.getByRole('button', { name: /Demander un congé/i }).first().click();
    await selectEmployeeOption(page.locator('form select').first(), matricule);
    await submitButton(page).click();
    const leaveRow = page.locator('tr', { hasText: `${firstName} ${lastName}` }).first();
    await expect(leaveRow).toBeVisible();
    await leaveRow.getByRole('button', { name: /Valider RH/i }).click();
    await page.getByRole('tab', { name: /Toutes les demandes/i }).click();
    await expect(page.locator('tr', { hasText: `${firstName} ${lastName}` }).first()).toContainText('Approuvé');

    // 3d. Pointer l'entrée et la sortie sur /attendances
    await page.goto('/attendances');
    await selectEmployeeOption(page.locator('select').first(), matricule);
    await page.getByRole('button', { name: /Pointer l'entrée/i }).click();
    await expect(page.locator('tr', { hasText: `${firstName} ${lastName}` })).toBeVisible();
    await page.getByRole('button', { name: /Pointer la sortie/i }).click();
    await expect(page.getByText(/Pointage de sortie enregistré/i)).toBeVisible();

    // 3e. Générer un bulletin de paie, valider, marquer payé et télécharger le PDF
    await page.goto('/payroll');
    await page.getByRole('button', { name: /Générer un bulletin/i }).first().click();
    await selectEmployeeOption(page.locator('form select').first(), matricule);
    await submitButton(page).click();
    const payRow = page.locator('tr', { hasText: `${firstName} ${lastName}` }).first();
    await expect(payRow).toBeVisible();

    await payRow.getByRole('button', { name: /Valider/i }).click();
    await expect(payRow).toContainText('Validé');
    await payRow.getByRole('button', { name: /Marquer payé/i }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /Marquer payé/i }).click();
    await expect(payRow).toContainText('Payé');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      payRow.getByRole('button', { name: /PDF/i }).click(),
    ]);
    expect(download.suggestedFilename()).toContain(matricule);
  });
});