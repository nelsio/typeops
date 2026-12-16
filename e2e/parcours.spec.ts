import { expect, test, type Page } from '@playwright/test';

const term = (page: Page) => page.locator('.term');
const zone = (page: Page) => page.getByLabel('Zone de frappe');

async function typeLine(page: Page, text: string) {
  await zone(page).pressSequentially(text, { delay: 15 });
  await zone(page).press('Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Point de départ propre : on efface IndexedDB et localStorage.
  await page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const req = indexedDB.deleteDatabase('typeops');
      req.onsuccess = req.onerror = req.onblocked = r;
    });
  });
  await page.reload();
});

test('au premier lancement : apprentissage, prêt à taper', async ({ page }) => {
  await expect(term(page).locator('.tab')).toHaveText('learn');
  await expect(term(page).locator('.title')).toContainText('Apprentissage');
  await expect(zone(page)).toBeFocused();
  const line = await term(page).locator('.cur').innerText();
  // seules les touches de départ (f j) et l'espace, en pseudo-mots de 2 à 4 lettres
  expect(line.replace(/^learn ❯\s*/, '')).toMatch(/^[fj]{2,4}( [fj]{2,4})*$/);
});

test("fermer l'onglet au milieu d'une leçon puis rouvrir : même leçon, même ligne, session dans l'historique", async ({ page }) => {
  await page.getByRole('button', { name: 'Packs', exact: true }).click();
  await page.getByRole('button', { name: /Paquets & services/ }).click();
  await expect(term(page).locator('.title')).toHaveText('Paquets & services');
  await typeLine(page, 'sudo dnf update -y');
  await typeLine(page, 'dnf search htop');
  await zone(page).pressSequentially('sudo dnf');
  await expect(term(page)).toContainText('3 / 10');

  await page.reload();
  await expect(term(page).locator('.title')).toHaveText('Paquets & services');
  await expect(term(page)).toContainText('3 / 10');
  await expect(zone(page)).toBeFocused();

  await page.getByRole('tab', { name: 'Historique' }).click();
  const row = page.locator('tbody tr').first();
  await expect(row).toContainText('Rocky Linux · Paquets & services');
  await expect(row).toContainText('1→2');
  await expect(row.getByRole('button', { name: 'Reprendre' })).toBeVisible();
});

test('Entrée sur une ligne fausse : rien ne se passe ; bloquer sur erreur', async ({ page }) => {
  await page.getByRole('button', { name: 'Packs', exact: true }).click();
  await page.getByRole('button', { name: /Paquets & services/ }).click();
  await typeLine(page, 'sudo dnf updat');
  await expect(term(page)).toContainText('1 / 10');
  await page.getByLabel('Bloquer sur erreur').check();
  await zone(page).fill('');
  await zone(page).pressSequentially('sx');
  await expect(zone(page)).toHaveValue('s');
});

test('clavier virtuel : AltGr + 4 pour { sur AZERTY PC', async ({ page }) => {
  await page.getByLabel('Disposition du clavier').selectOption('azerty-pc');
  await page.getByRole('button', { name: 'Packs', exact: true }).click();
  await page.getByRole('button', { name: 'Kubernetes' }).click();
  await page.getByRole('button', { name: /Déploiements & maintenance/ }).click();
  // aller à la ligne jsonpath (10e) en tapant les précédentes
  const lines = [
    'kubectl scale deploy/web --replicas=5',
    'kubectl set image deploy/web nginx=nginx:1.27.3',
    'kubectl rollout status deploy/web',
    'kubectl rollout undo deploy/web',
    'kubectl port-forward svc/web 8080:80',
    'kubectl top pods --sort-by=memory',
    'kubectl cordon render-node-07',
    'kubectl drain render-node-07 --ignore-daemonsets --delete-emptydir-data',
    'kubectl uncordon render-node-07',
  ];
  for (const l of lines) await zone(page).fill(''), await typeLine(page, l);
  await zone(page).pressSequentially("kubectl get pod -o jsonpath='");
  await expect(term(page).locator('.nk')).toHaveText('AltGr + touche 4 · index gauche');
  await expect(page.locator('.kb .k.hi')).toHaveCount(2);
});

test('lisible à 360 px sans défilement horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const tab of ["S'entraîner", 'Historique', 'Badges']) {
    await page.getByRole('tab', { name: tab }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, tab).toBeLessThanOrEqual(0);
  }
});

const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }));

for (const [w, h] of [[1920, 1080], [1366, 768], [2560, 1440]]) {
  test(`${w}×${h} : S'entraîner tient sans défilement, en 3 colonnes`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    expect(await pageOverflow(page)).toEqual({ x: 0, y: 0 });
    const side = (await page.locator('.side').boundingBox())!;
    const t = (await term(page).boundingBox())!;
    const rail = (await page.locator('.rail').boundingBox())!;
    expect(side.x + side.width).toBeLessThanOrEqual(t.x);
    expect(t.x + t.width).toBeLessThanOrEqual(rail.x);
    const kb = (await page.locator('.kb').boundingBox())!;
    expect(kb.y + kb.height).toBeLessThanOrEqual(h);
    // la frappe marche
    const first = (await term(page).locator('.cur').innerText()).replace(/^learn ❯\s*/, '')[0];
    await zone(page).pressSequentially(first);
    await expect(term(page).locator('.c-ok').first()).toHaveText(first);
  });
}

test('le clavier virtuel grandit avec la hauteur de l’écran', async ({ page }) => {
  const keyHeight = async (w: number, h: number) => {
    await page.setViewportSize({ width: w, height: h });
    return (await page.locator('.kb .k').first().boundingBox())!.height;
  };
  const small = await keyHeight(1366, 768);
  const big = await keyHeight(1920, 1080);
  expect(big).toBeGreaterThan(small + 10);
});

test('900–1100 px : 2 colonnes, stats sous le terminal', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  const side = (await page.locator('.side').boundingBox())!;
  const t = (await term(page).boundingBox())!;
  const rail = (await page.locator('.rail').boundingBox())!;
  expect(side.x + side.width).toBeLessThanOrEqual(t.x);
  expect(rail.y).toBeGreaterThan(t.y + t.height);
  expect((await pageOverflow(page)).x).toBe(0);
});

for (const nav of ['ArrowUp', 'ArrowLeft', 'Home', 'Meta+ArrowLeft']) {
  test(`erreur puis ${nav} : ⌫ efface toujours l'erreur`, async ({ page }) => {
    await expect(zone(page)).toBeFocused();
    await zone(page).press('x');
    await zone(page).press('x');
    await expect(term(page).locator('.c-bad')).toHaveCount(2);
    await zone(page).press(nav);
    await zone(page).press('Backspace');
    await zone(page).press('Backspace');
    await expect(term(page).locator('.c-bad')).toHaveCount(0);
  });
}

test('ligne validée : un espace sépare la commande de son commentaire', async ({ page }) => {
  await page.getByRole('button', { name: 'Packs', exact: true }).click();
  await page.getByRole('button', { name: /Paquets & services/ }).click();
  await typeLine(page, 'sudo dnf update -y');
  await expect(term(page).locator('.out div').first()).toContainText('sudo dnf update -y # ');
});
