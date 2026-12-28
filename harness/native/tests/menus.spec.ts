import { expect, test } from '@playwright/test';

/** FUT-7853: `ContextMenu` and `Menubar` through the PUBLISHED native build. */
test('a finger that rests on a button opens the menu there and presses nothing', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 420, height: 900 } });
  const page = await context.newPage();
  const finger = await context.newCDPSession(page);
  await page.goto('/');
  const trigger = page.getByTestId('context-menu-trigger');
  await trigger.scrollIntoViewIfNeeded();
  const box = await trigger.boundingBox();
  if (box === null) throw new Error('the trigger is not on screen');
  const at = { x: Math.round(box.x + 20), y: Math.round(box.y + box.height / 2) };

  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  const menu = page.getByTestId('context-menu');
  await expect(menu).toBeVisible();
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('context-menu-done')).toHaveText('Feito: nada');

  await page.getByRole('menuitem', { name: 'Excluir pedido' }).tap();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('context-menu-done')).toHaveText('Feito: excluir');
  await trigger.tap();
  await expect(page.getByTestId('context-menu-done')).toHaveText('Feito: abrir');
  await context.close();
});

test('a right click opens the menu at the mouse, and Escape gives the focus back', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByTestId('context-menu-trigger');
  await trigger.click({ button: 'right' });
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(page.getByRole('menuitem', { name: 'Editar pedido' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('context-menu')).toHaveCount(0);
  // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
  await expect(trigger).toBeFocused();
});

test('a bar wider than its room scrolls inside itself, to its last item', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByTestId('menubar');
  await bar.getByRole('button', { name: 'Arquivo' }).click();
  await page.getByRole('menuitem', { name: /Novo pedido/ }).click();
  await expect(page.getByTestId('menubar-done')).toHaveText('Feito: Novo pedido');

  const last = bar.getByRole('button', { name: 'Ajuda' });
  await expect(last).not.toBeInViewport();
  await last.click();
  await expect(page.getByTestId('menubar-done')).toHaveText('Feito: Ajuda');
  await expect(bar).toBeInViewport({ ratio: 1 });
});
