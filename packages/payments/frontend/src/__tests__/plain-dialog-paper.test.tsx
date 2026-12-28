// @vitest-environment jsdom
import { cleanup, render, screen } from './settings-test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConfirmCredentialSave } from '../components/ConfirmCredentialSave';
import { ConfirmDialog } from '../components/platform/HomologacaoProductionEvidenceCard';

afterEach(cleanup);

const noop = vi.fn();
const COPY = { title: 'T', body: 'B', typeLabel: 'L', word: 'P', submit: 'C', cancel: 'X' };
const PENDING = { spec: { key: 'handle', label: 'Handle', secret: false, required: true }, value: '$a' };

/** MUI's dark wash is a background image on the raised paper (FUT-7379). */
describe('a payments dialog paints the plain paper', () => {
  it.each([
    ['the saved credential', <ConfirmCredentialSave pending={PENDING} busy={false} onCancel={noop} onConfirm={noop} />],
    ['the production run', <ConfirmDialog open copy={COPY} onCancel={noop} onConfirm={noop} />],
  ])('%s', (_name, dialog) => {
    render(dialog);
    expect(getComputedStyle(screen.getByRole('dialog')).backgroundImage).toBe('none');
  });
});
