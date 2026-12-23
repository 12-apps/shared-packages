import { expect, test } from '@playwright/test';

/**
 * The native `UploadButton` and `UploadProgress` from the PUBLISHED tarball: the
 * host's `pickFiles` answers, the picked file (a uri, not a DOM `File`) reaches
 * `onSelect`, and the bar shows while the host's upload runs.
 */
for (const mode of ['light', 'dark'] as const) {
  test(`picks a file, shows the upload and puts the bar away (${mode})`, async ({ page }) => {
    await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
    const section = page.getByTestId('section-upload');
    const button = page.getByTestId('upload-basic');
    const label = await button.innerText();
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(40);
    await button.click();
    await expect(page.getByTestId('upload-basic-value')).toHaveText('Arquivo: file:///cardapio.jpg');
    await expect(button).toHaveAttribute('aria-busy', 'true');
    // The other bar of the section is UploadProgress's own, named by its stage.
    await expect(section.getByRole('progressbar')).toHaveCount(2);

    await page.getByTestId('upload-refused').click();
    await expect(section.getByRole('alert')).toHaveText('Permita o acesso às fotos.');
    await section.screenshot({ path: `test-results/upload-${mode}.png` });

    await page.getByTestId('upload-finish').click();
    await expect(button).toHaveText(label);
    await expect(section.getByRole('progressbar')).toHaveCount(1);
  });
}

test('the stage, its time and its bar are drawn', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('upload-stage-stage')).toHaveText('Enviando a foto');
  await expect(page.getByTestId('upload-stage-time')).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Enviando a foto' })).toHaveAttribute('aria-valuenow', '62');
});
