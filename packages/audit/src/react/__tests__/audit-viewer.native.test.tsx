import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DataViewsCopyProvider } from '@12-apps/ui/data-display/DataViews';
import { EN_US_DATA_VIEWS_COPY } from '@12-apps/ui/en-US';

import type { AuditLogPageWire, AuditLogWire } from '../../core/types';
import { defineAuditVocabulary } from '../../core/vocabulary';
import { createWebAudit } from '../create-web-audit';
import { EN_US_AUDIT_LABELS } from '../en-US';
import type { AuditTransport } from '../transport';

/**
 * The trail as an app's bundler takes it: `@12-apps/ui`'s native components and
 * the `.native.ts` twins, over `react-native-web`.
 */
const ENTRY: AuditLogWire = {
  id: 'a1',
  createdAt: '2026-08-01T15:04:00.000Z',
  actorUserId: 'u-relief',
  actorName: 'Ivy Relief',
  actorRole: 'SUPERADMIN',
  scope: 'client-1',
  onBehalfOfUserId: 'u-owner',
  onBehalfOfName: 'Ada Keeper',
  action: 'lamp.extinguish',
  resourceType: 'lamp',
  resourceId: 'lamp-1',
  before: { state: 'LIT' },
  after: { state: 'DARK', requestId: 'req-1' },
  requestId: null,
};

const VOCABULARY = defineAuditVocabulary({
  actions: { 'lamp.extinguish': { label: 'Lamp extinguished' } },
  resources: { lamp: { label: 'Lamp', fields: ['state', 'requestId'] } },
});

const NO_BREAK_SPACE = '\u00A0';
const WORD_JOINER = '\u2060';

/** The words as a reader has them, whatever holds them together. */
const plain = (text: string | null): string =>
  (text ?? '').replaceAll(NO_BREAK_SPACE, ' ').replaceAll(WORD_JOINER, '');

function page(data: AuditLogWire[]): AuditLogPageWire {
  return { data, pagination: { total: data.length, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false } };
}

/** Answers the trail with `trail()`, and the actor options with none. */
const transportOf = (trail: () => Promise<AuditLogPageWire>): AuditTransport => ({
  get: <T,>(url: string) => (url.endsWith('/actors') ? Promise.resolve({ data: [] }) : trail()) as Promise<T>,
});

function mount(transport: AuditTransport, actorWithAction = true) {
  const { Viewer } = createWebAudit({ apiBase: '/api/audit', vocabulary: VOCABULARY, transport, actorWithAction });
  return render(
    <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}>
      <Viewer views={[]} />
    </DataViewsCopyProvider>,
  );
}

describe('the trail under React Native', () => {
  // The room grows with the reader's text size in the grid itself, whose own tests hold it at twice the size.
  it('gives every column room for its longest ordinary word', async () => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))));
    await screen.findByTestId('audit-log-actor-action-a1');
    const widths = screen.getAllByRole('columnheader').map(({ style }) => Number.parseFloat(style.width));
    // Half an em a character of 14 px type (the grid's is 13 px), and 16 px of padding on each side: ten for a date, twelve for "extinguished".
    const room = (characters: number): number => characters * 0.5 * 14 + 32;
    expect(widths).toHaveLength(5);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(room(10));
    expect(widths[1]).toBeGreaterThanOrEqual(room(12));
  });

  it.each([true, false])('gives the actor room for a role of 14 letters at its own size (merged: %s)', async (merged) => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))), merged);
    const line = await screen.findByTestId('audit-log-actor-a1');
    const size = Number.parseFloat(line.style.fontSize);
    expect(size).toBe(16);
    const widths = screen.getAllByRole('columnheader').map(({ style }) => Number.parseFloat(style.width));
    // "· " is half an em; a capital of a wide word such as "ADMINISTRATOR" is up to 0.72 em; 16 px of padding on each side.
    expect(widths[1]).toBeGreaterThanOrEqual((0.5 + 14 * 0.72) * size + 32);
  });

  it('keeps a 25-character id on one line, and lets a longer one break in its cell', async () => {
    const id = 'c0123456789abcdefghijklmn';
    mount(transportOf(() => Promise.resolve(page([{ ...ENTRY, resourceId: id }]))));
    const text = await screen.findByText(id);
    const widths = screen.getAllByRole('columnheader').map(({ style }) => Number.parseFloat(style.width));
    // Such an id, letters and digits mixed, measures 0.59 em a character.
    expect(widths[3]).toBeGreaterThanOrEqual(id.length * 0.59 * Number.parseFloat(text.style.fontSize) + 32);
    // The box round it gives way to the cell; a text in a box wraps at its width.
    expect(getComputedStyle(text.parentElement as HTMLElement).flexShrink).toBe('1');
  });

  it('holds the role apart from the name, so the line breaks before it', async () => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))));
    const line = await screen.findByTestId('audit-log-actor-a1');
    expect(line.textContent).toContain(`Ivy Relief ·${NO_BREAK_SPACE}SUPERADMIN`);
  });

  it('draws the actor over the action, every word readable', async () => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))));
    const cell = await screen.findByTestId('audit-log-actor-action-a1');
    expect(plain(within(cell).getByTestId('audit-log-actor-a1').textContent)).toBe('Ivy Relief · SUPERADMIN');
    expect(within(cell).getByTestId('audit-log-on-behalf-of-a1').textContent).toContain('Ada Keeper');
    expect(within(cell).getByTestId('audit-log-action-a1').textContent).toBe('Lamp extinguished');
  });

  it.each([
    ['the merged column', true],
    ['the actor alone', false],
  ])("lets a name longer than the column wrap in it, in %s", async (_name, merged) => {
    // jsdom lays nothing out: the harness measures the words, this holds the style that lets them wrap.
    mount(transportOf(() => Promise.resolve(page([ENTRY]))), merged);
    const lines = merged
      ? await screen.findByTestId('audit-log-actor-action-a1')
      : (await screen.findByTestId('audit-log-actor-a1')).parentElement;
    expect(getComputedStyle(lines as HTMLElement).flexShrink).toBe('1');
  });

  it("sets the action and the alteration line in the type of the grid's own cells", async () => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))));
    // The line height is left out: the native grid sets a cell of plain text closer than a cell a caller draws.
    const type = ({ style }: HTMLElement): string[] => [style.fontSize, style.fontWeight, style.color];
    const action = type(await screen.findByTestId('audit-log-action-a1'));
    const cell = type(screen.getByText('lamp-1'));
    expect(cell).not.toContain('');
    expect(action).toEqual(cell);
    expect(type(screen.getByText(/LIT → DARK/))).toEqual(cell);
  });

  it('keeps the short pair of the alteration line in one piece', async () => {
    const { container } = mount(transportOf(() => Promise.resolve(page([ENTRY]))));
    await screen.findByTestId('audit-log-actor-action-a1');
    expect(plain(container.textContent)).toContain('requestId: req-1');
    // No break may fall between "requestId:" and "req-1", nor after the hyphen.
    expect(container.textContent).toContain(`requestId:${NO_BREAK_SPACE}`);
    expect(container.textContent).not.toContain('req-1');
  });

  it('draws the two-column trail too', async () => {
    mount(transportOf(() => Promise.resolve(page([ENTRY]))), false);
    expect((await screen.findByTestId('audit-log-actor-a1')).textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(screen.queryAllByTestId('audit-log-actor-action-a1')).toHaveLength(0);
    expect(screen.queryAllByTestId('audit-log-table-frame')).toHaveLength(0);
  });

  it('says the read failed, and reads again on retry', async () => {
    let up = false;
    mount(transportOf(() => (up ? Promise.resolve(page([ENTRY])) : Promise.reject(new Error('down')))));
    const error = await screen.findByTestId('audit-log-error');
    up = true;
    fireEvent.click(within(error).getByRole('button'));
    await screen.findByTestId('audit-log-actor-action-a1');
    await waitFor(() => expect(screen.queryByTestId('audit-log-error')).toBeNull());
  });

  it('says there is nothing to show', async () => {
    mount(transportOf(() => Promise.resolve(page([]))));
    expect(await screen.findByText(EN_US_AUDIT_LABELS.empty)).not.toBeNull();
  });
});
