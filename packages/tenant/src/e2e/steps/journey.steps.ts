import { expect, type Locator, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

import { tenantNetworkWorld } from '../world.js';

/**
 * The packaged network journeys' steps.
 *
 * Every locator is a test id this package's own screen renders, or a name the
 * run typed: no step asserts a sentence, since every word is the host's.
 * Registering a step runs at import, hence `sideEffects` in `package.json`.
 */
const { Given, When, Then } = createBdd();

const TREE = 'tenant-network-tree';

/** The names the current scenario typed. */
let groupName = '';
let unitName = '';

const row = (page: Page, id: string): Locator => page.getByTestId(`tenant-network-row-${id}`);
const named = (page: Page, name: string): Locator => page.getByTestId(TREE).getByText(name, { exact: true });

/** Open the panel of a place from its row. */
async function editPlace(page: Page, id: string, panel: 'group' | 'unit'): Promise<Locator> {
  await page.getByTestId(`tenant-network-edit-${id}`).click();
  const open = page.getByTestId(`tenant-network-edit-${panel}`);
  await expect(open).toBeVisible();
  return open;
}

/** Open "add unit" and type the name; the host's address follows it. */
async function fillNewUnit(page: Page, name: string): Promise<Locator> {
  await page.getByTestId('tenant-network-new-unit-open').click();
  const panel = page.getByTestId('tenant-network-new-unit');
  await panel.getByTestId('tenant-network-panel-name').fill(name);
  return panel;
}

Given('I am signed in as somebody who manages the whole network', async ({ page }) => {
  await tenantNetworkWorld().signInAsManager(page);
});

Given('I open the network screen', async ({ page }) => {
  await tenantNetworkWorld().openNetworkScreen(page);
  await expect(page.getByTestId(TREE)).toBeVisible();
});

When('I reload the network screen', async ({ page }) => {
  await page.reload();
  await tenantNetworkWorld().openNetworkScreen(page);
  await expect(page.getByTestId(TREE)).toBeVisible();
});

When('I create a new group', async ({ page }) => {
  groupName = tenantNetworkWorld().fixtures.newName('Group');
  await page.getByTestId('tenant-network-new-group-open').click();
  const panel = page.getByTestId('tenant-network-new-group');
  await panel.getByTestId('tenant-network-panel-name').fill(groupName);
  await panel.getByTestId('tenant-network-create').click();
  await expect(panel).toBeHidden();
});

Then('the new group is in the tree once', async ({ page }) => {
  await expect(named(page, groupName)).toHaveCount(1);
});

Given('I add a new unit', async ({ page }) => {
  unitName = tenantNetworkWorld().fixtures.newName('Unit');
  const panel = await fillNewUnit(page, unitName);
  await expect(panel.getByTestId('tenant-network-address-free')).toBeVisible();
  await panel.getByTestId('tenant-network-create-unit').click();
  await expect(panel).toBeHidden();
});

Then('the new unit is in the tree once', async ({ page }) => {
  await expect(named(page, unitName)).toHaveCount(1);
});

When('I try to add another unit with the same name', async ({ page }) => {
  const panel = await fillNewUnit(page, unitName);
  await expect(panel.getByTestId('tenant-network-panel-address')).toHaveAttribute('aria-invalid', 'true');
  await panel.getByTestId('tenant-network-create-unit').click();
});

Then('its address is refused and nothing is saved', async ({ page }) => {
  const panel = page.getByTestId('tenant-network-new-unit');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('tenant-network-panel-address')).toHaveAttribute('aria-invalid', 'true');
  await expect(named(page, unitName)).toHaveCount(1);
});

When('I move a unit to another group', async ({ page }) => {
  const { unitId, groupId } = tenantNetworkWorld().fixtures.move;
  const panel = await editPlace(page, unitId, 'unit');
  await panel.getByRole('combobox').click();
  await page.getByTestId(`tenant-network-panel-parent-option-${groupId}`).click();
  await panel.getByTestId('tenant-network-save').click();
  await expect(panel).toBeHidden();
});

/** Inside a group is what closing the group hides and opening it brings back. */
Then('the unit sits inside that group', async ({ page }) => {
  const { unitId, groupId } = tenantNetworkWorld().fixtures.move;
  const toggle = page.getByTestId(`tenant-network-toggle-${groupId}`);
  await expect(row(page, unitId)).toBeVisible();
  await toggle.click();
  await expect(row(page, unitId)).toHaveCount(0);
  await toggle.click();
  await expect(row(page, unitId)).toBeVisible();
});

When('I ask to delete the group that holds only empty groups', async ({ page }) => {
  const panel = await editPlace(page, tenantNetworkWorld().fixtures.emptyGroup.id, 'group');
  await panel.getByTestId('tenant-network-delete').click();
});

Then('I am asked to confirm it as an action that cannot be undone', async ({ page }) => {
  await expect(page.getByTestId('tenant-network-delete-confirm')).toBeVisible();
  await expect(page.getByTestId('tenant-network-delete-confirm-irreversible')).toBeVisible();
});

When('I cancel the deletion', async ({ page }) => {
  await page.getByTestId('tenant-network-delete-confirm-cancel').click();
  await expect(page.getByTestId('tenant-network-delete')).toBeVisible();
});

When('I confirm the deletion', async ({ page }) => {
  await page.getByTestId('tenant-network-delete-confirm-confirm').click();
  await expect(page.getByTestId('tenant-network-edit-group')).toBeHidden();
});

Then('that group and the groups inside it are still there', async ({ page }) => {
  const { id, innerIds } = tenantNetworkWorld().fixtures.emptyGroup;
  for (const each of [id, ...innerIds]) await expect(row(page, each)).toBeVisible();
});

Then('that group and the groups inside it are gone', async ({ page }) => {
  const { id, innerIds } = tenantNetworkWorld().fixtures.emptyGroup;
  for (const each of [id, ...innerIds]) await expect(row(page, each)).toHaveCount(0);
});

When('I open the group that holds a unit', async ({ page }) => {
  await editPlace(page, tenantNetworkWorld().fixtures.groupWithUnitId, 'group');
});

Then('no deletion is offered', async ({ page }) => {
  await expect(page.getByTestId('tenant-network-delete-blocked')).toBeVisible();
  await expect(page.getByTestId('tenant-network-delete')).toHaveCount(0);
});
