// @vitest-environment jsdom
/**
 * The switcher (FUT-8360): its trigger, when it renders nothing, the search at
 * any depth with its path, the recent places first, the tree with its groups
 * closed, the places outside, choosing, the keyboard, the add and figure
 * slots, the read's states, the narrow screen's sheet, and its config.
 */
import { HEADER_CONTROL } from '@12-apps/ui/form/HeaderButton';
import { Icon, type IconGlyph, type IconName } from '@12-apps/ui/icons';
import StorefrontOutlined from '@12-apps/ui/icons/glyphs/StorefrontOutlined';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TenantConfigError } from '../validate';
import {
  createWebTenantNetwork,
  type TenantNetworkSwitcherCopy,
  type TenantNetworkSwitcherProps,
  type TenantSwitcherPlace,
  type TenantNetworkTreePlace,
  type TenantNetworkWebConfig,
} from '../network/react';
import { PACK, PLACES, config, fakeClient, refuse, type FakeClient } from './network-screen-fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const WORDS: TenantNetworkSwitcherCopy = {
  title: '«title»',
  open: (name) => `«${name}, switch»`,
  search: '«search»',
  nothingFound: '«nothingFound»',
  recent: '«recent»',
  network: '«network»',
  outside: '«outside»',
  add: '«add»',
  choose: (name) => `«go ${name}»`,
};

const place = (id: string, parentId: string | null, kind: TenantNetworkTreePlace['kind'], name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

/** Five units: South (Deep (Centro), Yard), East (Centro, Jardim São José), Extra. */
const WIDE: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('south', 'net', 'group', 'South'),
  place('east', 'net', 'group', 'East'),
  place('deep', 'south', 'group', 'Deep'),
  place('c1', 'deep', 'unit', 'Centro'),
  place('c2', 'east', 'unit', 'Centro'),
  place('j', 'east', 'unit', 'Jardim São José'),
  place('x', 'net', 'unit', 'Extra'),
  place('y', 'south', 'unit', 'Yard'),
];

const wide = (): FakeClient => fakeClient({ places: [...WIDE], truncated: false });

interface Mount {
  readonly onChoose: ReturnType<typeof vi.fn<TenantNetworkSwitcherProps['onChoose']>>;
  readonly cfg: TenantNetworkWebConfig;
}

function mount(
  client: FakeClient = wide(),
  props: Partial<TenantNetworkSwitcherProps> = {},
  overrides: Partial<TenantNetworkWebConfig> = {},
): Mount {
  const cfg = config(client, { switcher: { copy: WORDS }, ...overrides });
  const { Switcher } = createWebTenantNetwork(cfg);
  if (!Switcher) throw new Error('no Switcher');
  const onChoose = vi.fn<TenantNetworkSwitcherProps['onChoose']>();
  render(<Switcher current={{ id: 'x', name: 'Extra' }} onChoose={onChoose} {...props} />);
  return { onChoose, cfg };
}

const trigger = (): Promise<HTMLElement> => screen.findByTestId('switcher-trigger');

async function openSwitcher(): Promise<HTMLElement> {
  fireEvent.click(await trigger());
  return screen.findByRole('dialog');
}

/** Lets the read settle: a switcher that renders nothing has nothing to wait for. */
const settle = (): Promise<void> => act(() => Promise.resolve());

describe('the trigger', () => {
  it('shows the current place and opens the switcher with its title and the search focused', async () => {
    mount();
    const button = await trigger();
    expect(button.textContent).toContain('Extra');
    expect(button.getAttribute('aria-label')).toBe('«Extra, switch»');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    const dialog = await openSwitcher();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(within(dialog).getByText('«title»')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: '«close»' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByLabelText('«search»')));
  });
});

/** The markup `@12-apps/ui` draws for an icon, to tell which icon a trigger shows. */
function drawn(name: IconName): string {
  const { getByTestId, unmount } = render(<Icon name={name} dataTestId="drawn" />);
  const html = getByTestId('drawn').innerHTML;
  unmount();
  return html;
}

describe('the trigger shape', () => {
  const LONG = 'Supercalifragilisticexpialidociousplacewithnospaces';

  it('cuts a long name with an ellipsis and keeps it whole as its name and tooltip', async () => {
    mount(wide(), { current: { id: 'x', name: LONG } });
    const button = await trigger();
    const name = within(button).getByTestId('switcher-trigger-name');
    expect(name.textContent).toBe(LONG);
    expect(getComputedStyle(name).textOverflow).toBe('ellipsis');
    expect(getComputedStyle(name).whiteSpace).toBe('nowrap');
    expect(button.getAttribute('aria-label')).toBe(`«${LONG}, switch»`);
    fireEvent.mouseOver(button);
    expect((await screen.findAllByRole('tooltip')).map((tip) => tip.textContent)).toContain(LONG);
  });

  it('closes its tooltip as the switcher opens, so it never covers the panel', async () => {
    mount(wide());
    const button = await trigger();
    fireEvent.mouseOver(button);
    expect((await screen.findAllByRole('tooltip')).map((tip) => tip.textContent)).toContain('Extra');
    fireEvent.click(button);
    await screen.findByRole('dialog');
    await waitFor(() => expect(screen.queryAllByRole('tooltip', { hidden: true })).toHaveLength(0));
  });

  it('on a phone shows only the icon and the chevron, the name its name and tooltip; named keeps the name', async () => {
    narrowScreen();
    mount(wide(), { icon: 'Settings' });
    const button = await trigger();
    expect(within(button).getByTestId('switcher-trigger-mark')).toBeTruthy();
    await waitFor(() => expect(within(button).queryByTestId('switcher-trigger-name')).toBeNull());
    expect(button.getAttribute('aria-label')).toBe('«Extra, switch»');
    fireEvent.mouseOver(button);
    expect((await screen.findAllByRole('tooltip')).map((tip) => tip.textContent)).toContain('Extra');
    cleanup();
    mount(wide(), { trigger: 'named' });
    const named = await trigger();
    expect(within(named).getByTestId('switcher-trigger-name').textContent).toBe('Extra');
    await waitFor(() => expect(within(named).queryByTestId('switcher-trigger-mark')).toBeNull());
  });

  it('caps the name at 220 px, so a long name is cut rather than widening the bar', async () => {
    mount(wide(), { current: { id: 'x', name: LONG } });
    const name = within(await trigger()).getByTestId('switcher-trigger-name');
    expect(name.parentElement).not.toBeNull();
    // The ui Box writes widths in rem: 220 px is 13.75rem at the 16 px root.
    expect(getComputedStyle(name.parentElement as HTMLElement).maxWidth).toBe('13.75rem');
  });

  it("draws the host's icon: before the name, and as the phone's mark", async () => {
    mount(wide(), { icon: 'Settings', trigger: 'named' });
    const named = await trigger();
    const glyph = within(named).getByTestId('switcher-trigger-glyph');
    const name = within(named).getByTestId('switcher-trigger-name');
    expect(glyph.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(glyph.innerHTML).toBe(drawn('Settings'));
    cleanup();
    narrowScreen();
    mount(wide(), { icon: 'Settings' });
    expect(within(await trigger()).getByTestId('switcher-trigger-mark').innerHTML).toBe(drawn('Settings'));
  });

  it('shows only the icon at any width when asked to', async () => {
    mount(wide(), { trigger: 'icon' });
    const button = await trigger();
    expect(within(button).getByTestId('switcher-trigger-mark')).toBeTruthy();
    await waitFor(() => expect(within(button).queryByTestId('switcher-trigger-name')).toBeNull());
  });
});

/** The markup `@12-apps/ui` draws for an imported glyph. */
function drawnGlyph(glyph: IconGlyph): string {
  const { getByTestId, unmount } = render(<Icon glyph={glyph} dataTestId="drawn" />);
  const html = getByTestId('drawn').innerHTML;
  unmount();
  return html;
}

/** The ui writes lengths in rem at the 16 px root. */
const rem = (px: number): string => `${px / 16}rem`;

/** A size no ui token holds, so the trigger can only have taken it from the prop. */
const OWN_SIZE = { size: 52, glyph: 26, xxs: { size: 48, glyph: 24 } } as const;

/** The trigger's floor (`minTapHeight`, a `max()` with the size's own field height) and each glyph's drawn size. */
function triggerSize(button: HTMLElement): { readonly floor: string; readonly glyphs: readonly string[] } {
  const glyphs = ['switcher-trigger-chevron', 'switcher-trigger-mark', 'switcher-trigger-glyph']
    .map((id) => within(button).queryByTestId(id))
    .filter((glyph): glyph is HTMLElement => glyph !== null)
    .map((glyph) => getComputedStyle(glyph).fontSize);
  return { floor: getComputedStyle(button).minHeight, glyphs };
}

describe('the trigger size', () => {
  it("uses the ui header-control token when the host passes none, never a number of its own", async () => {
    mount(wide(), { icon: 'Settings', trigger: 'named' });
    const { floor, glyphs } = triggerSize(await trigger());
    expect(floor).toContain(rem(HEADER_CONTROL.size));
    expect(glyphs).toEqual([rem(HEADER_CONTROL.glyph), rem(HEADER_CONTROL.glyph)]);
  });

  it("follows the host's size prop: the trigger's height and every glyph in it", async () => {
    mount(wide(), { icon: 'Settings', trigger: 'named', size: OWN_SIZE });
    const { floor, glyphs } = triggerSize(await trigger());
    expect(floor).toContain(rem(OWN_SIZE.size));
    expect(glyphs).toEqual([rem(OWN_SIZE.glyph), rem(OWN_SIZE.glyph)]);
  });

  it('takes the xxs rung on the narrowest phones, of the token and of the prop', async () => {
    narrowScreen();
    mount(wide());
    const token = triggerSize(await trigger());
    expect(token.floor).toContain(rem(HEADER_CONTROL.xxs.size));
    expect(token.glyphs).toEqual([rem(HEADER_CONTROL.xxs.glyph), rem(HEADER_CONTROL.xxs.glyph)]);
    cleanup();
    mount(wide(), { size: OWN_SIZE });
    const own = triggerSize(await trigger());
    expect(own.floor).toContain(rem(OWN_SIZE.xxs.size));
    expect(own.glyphs).toEqual([rem(OWN_SIZE.xxs.glyph), rem(OWN_SIZE.xxs.glyph)]);
  });

  it('keeps the wide rung above xxs, even where the phone shows only the icon', async () => {
    stubWidth(390);
    mount(wide());
    const button = await trigger();
    expect(within(button).getByTestId('switcher-trigger-mark')).toBeTruthy();
    expect(triggerSize(button).floor).toContain(rem(HEADER_CONTROL.size));
  });
});

describe('the trigger glyph', () => {
  it("draws the host's imported glyph before the name and as the phone's mark, over a named icon", async () => {
    mount(wide(), { iconGlyph: StorefrontOutlined, icon: 'Settings', trigger: 'named' });
    expect(within(await trigger()).getByTestId('switcher-trigger-glyph').innerHTML).toBe(drawnGlyph(StorefrontOutlined));
    cleanup();
    narrowScreen();
    mount(wide(), { iconGlyph: StorefrontOutlined });
    expect(within(await trigger()).getByTestId('switcher-trigger-mark').innerHTML).toBe(drawnGlyph(StorefrontOutlined));
  });

  it('draws no glyph before the name when the host gives neither', async () => {
    mount(wide(), { trigger: 'named' });
    await waitFor(() => expect(within(screen.getByTestId('switcher-trigger')).queryByTestId('switcher-trigger-glyph')).toBeNull());
  });
});

describe('the trigger label and name suffix', () => {
  const tooltips = async (): Promise<(string | null)[]> => (await screen.findAllByRole('tooltip')).map((tip) => tip.textContent);

  it('reads the label as its tooltip and accessible name, and shows the name', async () => {
    mount(wide(), { current: { id: 'x', name: 'Extra' }, label: 'The Extra Place' });
    const button = await trigger();
    expect(within(button).getByTestId('switcher-trigger-name').textContent).toBe('Extra');
    expect(button.getAttribute('aria-label')).toBe('«The Extra Place, switch»');
    fireEvent.mouseOver(button);
    expect(await tooltips()).toContain('The Extra Place');
  });

  it('draws the suffix after the name with its spaces, the suffix giving way before the name (FUT-9274)', async () => {
    mount(wide(), { current: { id: 'x', name: 'Extra' }, nameSuffix: ' · copy' });
    const button = await trigger();
    const name = within(button).getByTestId('switcher-trigger-name');
    const suffix = within(button).getByTestId('switcher-trigger-suffix');
    expect(name.compareDocumentPosition(suffix) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(suffix.textContent).toBe('\u00A0· copy');
    expect(getComputedStyle(suffix).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(suffix).textOverflow).toBe('ellipsis');
    expect(getComputedStyle(suffix.parentElement as HTMLElement).flexShrink).toBe('1000');
    expect(getComputedStyle(name).textOverflow).toBe('ellipsis');
    expect(getComputedStyle(name.parentElement as HTMLElement).minWidth).toBe('0rem');
  });

  it('with a suffix and no label, reads the name and the suffix as its tooltip and accessible name', async () => {
    mount(wide(), { current: { id: 'x', name: 'Extra' }, nameSuffix: ' · copy' });
    const button = await trigger();
    expect(button.getAttribute('aria-label')).toBe('«Extra · copy, switch»');
    fireEvent.mouseOver(button);
    expect(await tooltips()).toContain('Extra · copy');
  });

  it('draws no suffix when none is given', async () => {
    mount(wide());
    const button = await trigger();
    expect(within(button).getByTestId('switcher-trigger-name')).toBeTruthy();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and the trigger is already drawn.
    expect(within(button).queryByTestId('switcher-trigger-suffix')).toBeNull();
  });
});

describe('the open signal', () => {
  it('tells the host when the switcher opens and closes, and nothing at mount', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    mount(wide(), { onOpenChange });
    const button = await trigger();
    expect(onOpenChange).not.toHaveBeenCalled();
    const dialog = await openSwitcher();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(within(dialog).getByLabelText('«search»'), { key: 'Escape' });
    await waitFor(() => expect(onOpenChange).toHaveBeenLastCalledWith(false));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    fireEvent.click(button);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(3));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it('says closed when the host drops it while open, and nothing more when it was closed', async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    mount(wide(), { onOpenChange });
    await openSwitcher();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    cleanup();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    const closed = vi.fn<(open: boolean) => void>();
    mount(wide(), { onOpenChange: closed });
    await trigger();
    cleanup();
    expect(closed).not.toHaveBeenCalled();
  });

  it('says closed when a choice makes the host remount its bar', async () => {
    const { Switcher } = createWebTenantNetwork(config(wide(), { switcher: { copy: WORDS } }));
    if (!Switcher) throw new Error('no Switcher');
    const Bar = Switcher;
    function Host(): JSX.Element {
      const [shown, setShown] = useState(true);
      const [held, setHeld] = useState(false);
      return (
        <>
          <span data-testid="held">{String(held)}</span>
          {shown ? <Bar current={{ id: 'x', name: 'Extra' }} onChoose={() => setShown(false)} onOpenChange={setHeld} /> : null}
        </>
      );
    }
    render(<Host />);
    const dialog = await openSwitcher();
    await waitFor(() => expect(screen.getByTestId('held').textContent).toBe('true'));
    const search = within(dialog).getByLabelText('«search»');
    fireEvent.change(search, { target: { value: 'yard' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
    expect(screen.getByTestId('held').textContent).toBe('false');
  });
});

describe('renders nothing', () => {
  it('with no network (refused) and one place outside or none', async () => {
    const client = fakeClient();
    client.readTree.mockImplementation(() => refuse(403));
    mount(client, { outside: [{ id: 'x', name: 'Extra' }] });
    await settle();
    expect(client.readTree).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
  });

  it('with an empty network answer and no place outside, and while that read is on its way', async () => {
    const held: { answer?: (value: { ok: true; data: { places: TenantNetworkTreePlace[]; truncated: boolean } }) => void } = {};
    const client = fakeClient();
    client.readTree.mockImplementation(
      () =>
        new Promise((resolve) => {
          held.answer = resolve;
        }),
    );
    mount(client);
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
    await act(async () => held.answer?.({ ok: true, data: { places: [], truncated: false } }));
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
  });

  it('when the read failed or threw, with one place outside or none', async () => {
    const failed = fakeClient();
    failed.readTree.mockImplementation(() => refuse(500));
    mount(failed, { outside: [{ id: 'x', name: 'Extra' }] });
    await settle();
    expect(failed.readTree).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
    cleanup();
    const lost = fakeClient();
    lost.readTree.mockImplementation(() => Promise.reject(new Error('offline')));
    const { cfg } = mount(lost);
    await waitFor(() => expect(cfg.onError).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
  });

  it('when the flag is off', async () => {
    const client = wide();
    mount(client, {}, { isEnabled: () => false });
    await settle();
    await waitFor(() => expect(screen.queryByTestId('switcher-trigger')).toBeNull());
  });

  it('is not given at all without the switcher config', () => {
    expect(createWebTenantNetwork(config(fakeClient())).Switcher).toBeUndefined();
  });
});

describe('the search', () => {
  it('finds a unit at any depth with its path, a name in two groups twice, and says when nothing is found', async () => {
    mount();
    const dialog = await openSwitcher();
    const search = within(dialog).getByLabelText('«search»');
    fireEvent.change(search, { target: { value: 'centro' } });
    const c1 = within(dialog).getByTestId('switcher-hit-c1');
    expect(c1.textContent).toContain('Centro');
    expect(c1.textContent).toContain('South · Deep');
    expect(within(dialog).getByTestId('switcher-hit-c2').textContent).toContain('East');
    await waitFor(() => expect(within(dialog).queryByText('«network»')).toBeNull());
    fireEvent.change(search, { target: { value: 'SAO JOSE' } });
    expect(within(dialog).getByTestId('switcher-hit-j')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'nowhere' } });
    expect(within(dialog).getByText('«nothingFound»')).toBeTruthy();
    fireEvent.change(search, { target: { value: '' } });
    expect(within(dialog).getByText('«network»')).toBeTruthy();
  });

  it('chooses the first hit on Enter and closes', async () => {
    const { onChoose } = mount();
    const dialog = await openSwitcher();
    const search = within(dialog).getByLabelText('«search»');
    fireEvent.change(search, { target: { value: 'centro' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChoose).toHaveBeenCalledWith({ id: 'c1', name: 'Centro', kind: 'unit', outside: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the sections', () => {
  it('shows the recent places first, newest first, without the ones it cannot reach', async () => {
    mount(wide(), { recent: ['j', 'gone', 'south', 'x', 'c1'] });
    const dialog = await openSwitcher();
    const text = dialog.textContent ?? '';
    expect(text.indexOf('«recent»')).toBeLessThan(text.indexOf('«network»'));
    expect(within(dialog).getAllByTestId(/^switcher-recent-/).map((row) => row.dataset.testid)).toEqual([
      'switcher-recent-j',
      'switcher-recent-south',
      'switcher-recent-x',
    ]);
  });

  it('starts every group closed, with its unit count, and opens one in place', async () => {
    mount();
    const dialog = await openSwitcher();
    expect(within(dialog).getByTestId('switcher-row-net').textContent).toContain('«5 units»');
    expect(within(dialog).getByTestId('switcher-row-south').textContent).toContain('«2 units»');
    await waitFor(() => expect(within(dialog).queryByTestId('switcher-row-deep')).toBeNull());
    expect(within(dialog).getByTestId('switcher-row-x')).toBeTruthy();
    const toggle = within(dialog).getByRole('button', { name: '«toggle South»' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(dialog).getByTestId('switcher-row-deep')).toBeTruthy();
    expect(within(dialog).getByTestId('switcher-row-y')).toBeTruthy();
    await waitFor(() => expect(within(dialog).queryByTestId('switcher-row-c1')).toBeNull());
    // The current place is marked.
    expect(within(dialog).getByTestId('switcher-row-x').getAttribute('aria-current')).toBe('true');
  });

  it('opens a unit with units under it like a group, and gives a unit with none no toggle (FUT-9270)', async () => {
    const hotel = [
      ...WIDE,
      place('hotel', 'net', 'unit', 'Hotel'),
      place('r1', 'hotel', 'unit', 'Maré'),
      place('r2', 'hotel', 'unit', 'Coral'),
      place('g0', 'net', 'group', 'Empty'),
    ];
    mount(fakeClient({ places: hotel, truncated: false }));
    const dialog = await openSwitcher();
    expect(within(dialog).getByTestId('switcher-row-hotel').textContent).not.toContain('units»');
    expect(within(dialog).getByTestId('switcher-row-x').textContent).not.toContain('units»');
    const toggled = () => within(dialog).getAllByTestId(/^switcher-toggle-/).map((b) => b.dataset.testid);
    expect(toggled()).toContain('switcher-toggle-hotel');
    expect(toggled()).not.toContain('switcher-toggle-x');
    expect(toggled()).not.toContain('switcher-toggle-net');
    expect(toggled()).not.toContain('switcher-toggle-g0');
    await waitFor(() => expect(within(dialog).queryByTestId('switcher-row-r1')).toBeNull());
    const toggle = within(dialog).getByRole('button', { name: '«toggle Hotel»' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(dialog).getByTestId('switcher-row-r1')).toBeTruthy();
    expect(within(dialog).getByTestId('switcher-row-r2')).toBeTruthy();
    expect(toggled()).not.toContain('switcher-toggle-r1');
    fireEvent.click(toggle);
    await waitFor(() => expect(within(dialog).queryByTestId('switcher-row-r2')).toBeNull());
  });

  it('draws the current place in the body ink with a check', async () => {
    mount();
    const dialog = await openSwitcher();
    const current = within(dialog).getByTestId('switcher-row-x');
    const other = within(dialog).getByTestId('switcher-row-net');
    const currentName = within(current).getByText('Extra');
    const otherName = within(other).getByText('Net');
    // `primary` on `selected` is 3.8:1 by day and under 3:1 by night: the name keeps the body ink.
    expect(getComputedStyle(currentName).color).toBe(getComputedStyle(otherName).color);
    expect(getComputedStyle(currentName).fontWeight).not.toBe(getComputedStyle(otherName).fontWeight);
    expect(within(current).getByTestId('switcher-current-check').getAttribute('data-icon')).toBe('Check');
    expect(within(dialog).getAllByTestId('switcher-current-check')).toHaveLength(1);
  });

  it('with three units or fewer opens the whole tree and leaves the recent places out', async () => {
    mount(fakeClient(), { recent: ['u1'], current: { id: 'u3', name: 'Unit three' } });
    const dialog = await openSwitcher();
    await waitFor(() => expect(within(dialog).queryByText('«recent»')).toBeNull());
    expect(within(dialog).getByTestId('switcher-row-u2')).toBeTruthy();
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: '«toggle North»' })).toBeNull());
    expect(within(dialog).getByLabelText('«search»')).toBeTruthy();
  });

  it('with three units or fewer draws no toggle on any row, the network included (FUT-9270)', async () => {
    mount(fakeClient());
    const dialog = await openSwitcher();
    expect(within(dialog).getByTestId('switcher-row-u2')).toBeTruthy();
    await waitFor(() => expect(within(dialog).queryAllByTestId(/^switcher-toggle-/)).toHaveLength(0));
  });

  it('lists the places outside any network, and hands one chosen to the host as outside', async () => {
    const { onChoose } = mount(wide(), { outside: [{ id: 'o1', name: 'Other' }] });
    const dialog = await openSwitcher();
    expect(within(dialog).getByText('«outside»')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: '«go Other»' }));
    expect(onChoose).toHaveBeenCalledWith({ id: 'o1', name: 'Other', kind: 'unit', outside: true });
  });

  it('shows the switcher with only places outside, when there are two or more', async () => {
    const client = fakeClient();
    client.readTree.mockImplementation(() => refuse(403));
    mount(client, {
      current: { id: 'o1', name: 'One' },
      outside: [
        { id: 'o1', name: 'One' },
        { id: 'o2', name: 'Two' },
      ],
    });
    const dialog = await openSwitcher();
    await waitFor(() => expect(within(dialog).queryByText('«network»')).toBeNull());
    expect(within(dialog).getByTestId('switcher-outside-o2')).toBeTruthy();
  });
});

describe('choosing', () => {
  it('hands a group to the host and closes; the current place only closes', async () => {
    const { onChoose } = mount();
    let dialog = await openSwitcher();
    fireEvent.click(within(dialog).getByRole('button', { name: '«go South»' }));
    expect(onChoose).toHaveBeenCalledWith({ id: 'south', name: 'South', kind: 'group', outside: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    dialog = await openSwitcher();
    fireEvent.click(within(dialog).getByRole('button', { name: '«go Extra»' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape, changes nothing, and gives the focus back to the trigger', async () => {
    const { onChoose } = mount();
    const dialog = await openSwitcher();
    fireEvent.keyDown(within(dialog).getByLabelText('«search»'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('switcher-trigger')));
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('closes on its close button', async () => {
    mount();
    const dialog = await openSwitcher();
    fireEvent.click(within(dialog).getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the slots', () => {
  it('shows the add action only when the host gives it, and closes before calling it', async () => {
    const onAdd = vi.fn();
    mount(wide(), { onAdd });
    const dialog = await openSwitcher();
    fireEvent.click(within(dialog).getByRole('button', { name: '«add»' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    cleanup();
    mount();
    const bare = await openSwitcher();
    await waitFor(() => expect(within(bare).queryByRole('button', { name: '«add»' })).toBeNull());
  });

  it('shows a figure at the end of a row the host gives one for, and none elsewhere', async () => {
    mount(wide(), { figures: { south: '«12 today»' } });
    const dialog = await openSwitcher();
    expect(within(dialog).getByTestId('switcher-row-south').textContent).toContain('«12 today»');
    expect(within(dialog).getByTestId('switcher-row-east').textContent).not.toContain('today');
  });
});

/** Two places outside any network: the trigger shows whatever the read says. */
const TWO_OUTSIDE: readonly TenantSwitcherPlace[] = [
  { id: 'x', name: 'Extra' },
  { id: 'o', name: 'Other' },
];

describe('the read', () => {
  it('says the read failed inside the switcher and reads again on retry', async () => {
    const client = wide();
    client.readTree.mockImplementationOnce(() => refuse(500));
    mount(client, { outside: TWO_OUTSIDE });
    const dialog = await openSwitcher();
    expect(within(dialog).getByText('«readFailed»')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: '«retry»' }));
    expect(await within(dialog).findByTestId('switcher-row-net')).toBeTruthy();
    expect(client.readTree).toHaveBeenCalledTimes(2);
  });

  it('reports a read that threw to the host and says the connection was lost', async () => {
    const client = wide();
    const lost = new Error('offline');
    client.readTree.mockImplementation(() => Promise.reject(lost));
    const { cfg } = mount(client, { outside: TWO_OUTSIDE });
    const dialog = await openSwitcher();
    expect(within(dialog).getByText('«r.lost»')).toBeTruthy();
    expect(cfg.onError).toHaveBeenCalledWith(lost, 'tenant-network.switcher.read');
  });
});

/** Every media query matches: the screen is narrow. */
/** A window `width` px wide: each `max-width` query answered against it. */
function stubWidth(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = /max-width:\s*([\d.]+)px/u.exec(query);
    const matches = max ? width <= Number(max[1]) : false;
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList;
  });
}

function narrowScreen(): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
  );
}

describe('the narrow screen', () => {
  it('comes up as a sheet from the bottom, titled, with the same content', async () => {
    narrowScreen();
    mount();
    const dialog = await openSwitcher();
    expect(within(dialog).getByText('«title»')).toBeTruthy();
    expect(within(dialog).getByLabelText('«search»')).toBeTruthy();
    expect(within(dialog).getByTestId('switcher-row-net')).toBeTruthy();
  });

  it('focuses the search when the sheet opens, though the sheet still refuses the first focus as it slides in', async () => {
    narrowScreen();
    const refused = { left: 1 };
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
      if (this instanceof HTMLInputElement && refused.left > 0) {
        refused.left -= 1;
        return;
      }
      focus.call(this, options);
    });
    const { onChoose } = mount();
    const button = await trigger();
    await settle();
    // The sheet keeps its content mounted while closed: the search must not be there, or it takes focus at mount.
    await waitFor(() => expect(screen.queryByTestId('switcher-search')).toBeNull());
    fireEvent.click(button);
    const dialog = await screen.findByRole('dialog');
    const search = within(dialog).getByLabelText('«search»');
    await waitFor(() => expect(document.activeElement).toBe(search));
    fireEvent.change(search, { target: { value: 'yard' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChoose).toHaveBeenCalledWith({ id: 'y', name: 'Yard', kind: 'unit', outside: false });
  });
});

describe('the config', () => {
  it('refuses a switcher with no copy, or a word missing, naming the key', () => {
    const base = config(fakeClient());
    const bad = (switcher: unknown): (() => unknown) => () =>
      createWebTenantNetwork({ ...base, switcher } as unknown as TenantNetworkWebConfig);
    expect(bad(null)).toThrow(new TenantConfigError('network.switcher', 'must be an object'));
    expect(bad({})).toThrow(new TenantConfigError('network.switcher.copy', 'is required and missing'));
    expect(bad({ copy: { ...WORDS, recent: ' ' } })).toThrow(
      new TenantConfigError('network.switcher.copy.recent', 'must be a non-empty string'),
    );
    expect(bad({ copy: { ...WORDS, choose: 'x' } })).toThrow(
      new TenantConfigError('network.switcher.copy.choose', 'must be a function'),
    );
    expect(PACK.close).toBe('«close»');
    expect(PLACES.length).toBeGreaterThan(0);
  });
});
