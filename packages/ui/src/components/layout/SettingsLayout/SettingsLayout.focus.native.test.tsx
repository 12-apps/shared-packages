/**
 * Where the native settings shell leaves the focus of a browser when the part
 * that had it goes away: a section opened, the way back, a width crossed.
 */
/* eslint-disable test-flakiness/no-focus-check -- the focus is what this file is about: it is moved in a layout effect, inside act */
/* eslint-disable test-flakiness/await-async-events -- `focus()` and `blur()` here are the DOM's own synchronous calls */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SettingsNavGroup } from './SettingsLayout.base';
import { SettingsLayout } from './SettingsLayout.native';
import type { SettingsLayoutProps } from './SettingsLayout.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

vi.mock('react-native', async (importOriginal) => ({ ...(await importOriginal<typeof import('react-native')>()) }));

const binding = {
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to: string) => to,
};
const groups = (inert?: string): SettingsNavGroup[] => [
  {
    id: 'store',
    label: 'Loja',
    items: ['profile', 'contact', 'hours'].map((id) => ({ id, label: id, inert: id === inert })),
  },
  { id: 'money', label: 'Dinheiro', items: [{ id: 'payments', label: 'payments', href: '/config/payments' }] },
];

const WIDE = 1280;
const NARROW = 390;
const viewport = vi.spyOn(ReactNative, 'useWindowDimensions');
const drilldown = { navVariant: 'drilldown', indexHref: '/config', backLabel: 'Voltar' } as const;

const tree = (props: Partial<SettingsLayoutProps>) => (
  <UiProvider theme={createUiTheme({ mode: 'light' })}>
    <NavigationProvider binding={binding}>
      <SettingsLayout groups={groups()} children={<ReactNative.TextInput testID="own" />} testIdPrefix="s" {...props} />
      <ReactNative.TextInput testID="outside" />
    </NavigationProvider>
  </UiProvider>
);
/** Draws the shell, and gives what changes its width or its props. */
const draw = (width: number, first: Partial<SettingsLayoutProps>) => {
  const size = (to: number) => viewport.mockReturnValue({ width: to, height: 800, scale: 1, fontScale: 1 });
  size(width);
  const { rerender } = render(tree(first));
  return (props: Partial<SettingsLayoutProps>, to = width): void => {
    size(to);
    rerender(tree({ ...first, ...props }));
  };
};
const at = (id: string): HTMLElement => screen.getByTestId(`s-${id}`);
const field = (): HTMLElement => within(at('search')).getByRole('textbox');
const give = (element: HTMLElement): void => act(() => element.focus());
const press = (id: string): void => {
  give(at(id));
  fireEvent.click(at(id));
};

beforeEach(() => {
  (document.activeElement as HTMLElement | null)?.blur();
});
afterEach(() => {
  ReactNative.Platform.OS = 'web';
});

describe('the drilldown, below the breakpoint', () => {
  it.each([false, true])('takes the focus to the panel, then back to the row (fillHeight %s)', (fillHeight) => {
    const show = draw(NARROW, { ...drilldown, fillHeight, atIndex: true });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    expect(at('panel')).toHaveFocus();
    expect(at('panel')).toHaveAttribute('tabindex', '-1');
    give(at('back'));
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-contact')).toHaveFocus();
  });

  it('goes back to the row of a link, and to the one that opened it after a move between sections', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-payments');
    show({ atIndex: false, activeItemId: 'payments' });
    show({ atIndex: false, activeItemId: 'hours' });
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-payments')).toHaveFocus();
  });

  it('remembers the row while the host takes its time to open the section', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-payments');
    show({ atIndex: true });
    show({ atIndex: false, activeItemId: 'hours' });
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-payments')).toHaveFocus();
  });

  it('forgets the row of an earlier visit', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    show({ atIndex: true });
    show({ atIndex: false, activeItemId: 'hours' });
    show({ atIndex: true, activeItemId: 'hours' });
    expect(at('item-hours')).toHaveFocus();
  });

  it('goes back to the row of the section when no row opened it, or the one that did is out of reach', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: false, activeItemId: 'hours' });
    give(at('back'));
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-hours')).toHaveFocus();
    press('item-contact');
    show({ atIndex: false, activeItemId: 'hours' });
    show({ atIndex: true, activeItemId: undefined, groups: groups('contact') });
    expect(at('item-hours')).toHaveFocus();
  });

  it('leaves the focus to a section that takes it as it opens', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact', children: <ReactNative.TextInput key="new" autoFocus testID="own" /> });
    expect(screen.getByTestId('own')).toHaveFocus();
  });

  it.each([
    ['the index', { atIndex: true }],
    ['a deep link', { atIndex: false, activeItemId: 'contact' }],
  ])('moves no focus on a first mount at %s', (_name, props) => {
    draw(NARROW, { ...drilldown, ...props });
    expect(document.body).toHaveFocus();
  });
});

describe('where no focus is moved', () => {
  it('is the wide layout, whatever is opened', () => {
    const show = draw(WIDE, { ...drilldown, atIndex: true });
    expect(document.body).toHaveFocus();
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    expect(at('item-contact')).toHaveFocus();
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-contact')).toHaveFocus();
  });

  it.each(['switcher', 'drilldown'] as const)('is a width crossed with the focus in the panel (%s)', (navVariant) => {
    const show = draw(WIDE, { ...drilldown, navVariant, activeItemId: 'contact' });
    give(screen.getByTestId('own'));
    for (const width of [NARROW, WIDE]) {
      show({}, width);
      expect(screen.getByTestId('own')).toHaveFocus();
    }
  });

  it('is a device, which has no such focus to lose', () => {
    ReactNative.Platform.OS = 'ios';
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    expect(at('panel')).not.toHaveFocus();
    show({ atIndex: true });
    expect(at('item-contact')).not.toHaveFocus();
  });
});

describe('the switcher, below the breakpoint', () => {
  const open = (props: Partial<SettingsLayoutProps> = {}): ReturnType<typeof draw> => {
    const show = draw(NARROW, { activeItemId: 'contact', ...props });
    press('toggle');
    return show;
  };

  it.each(['item-hours', 'item-contact', 'item-payments'])('takes the focus to the panel once %s is chosen', (row) => {
    open();
    press(row);
    expect(at('panel')).toHaveFocus();
  });

  it('leaves the focus where the host put it as the section was chosen', () => {
    open({ onSelectItem: () => give(screen.getByTestId('outside')) });
    press('item-hours');
    expect(screen.getByTestId('outside')).toHaveFocus();
  });

  it('forgets the row once its choice was followed', () => {
    const show = open();
    press('item-hours');
    act(() => at('panel').blur());
    show({ activeItemId: 'hours' });
    expect(document.body).toHaveFocus();
  });

  it('moves none for a section the host opens', () => {
    const show = open();
    show({ activeItemId: 'hours' });
    expect(at('toggle')).toHaveFocus();
  });
});

describe('a section the host opens or leaves', () => {
  it('leaves the focus on a control outside the shell', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    give(screen.getByTestId('outside'));
    show({ atIndex: false, activeItemId: 'contact' });
    expect(screen.getByTestId('outside')).toHaveFocus();
    show({ atIndex: true, activeItemId: undefined });
    expect(screen.getByTestId('outside')).toHaveFocus();
  });

  it('moves the focus that was inside the shell', () => {
    const show = draw(NARROW, { ...drilldown, atIndex: false, activeItemId: 'contact' });
    give(screen.getByTestId('own'));
    show({ atIndex: true, activeItemId: undefined });
    expect(at('item-contact')).toHaveFocus();
  });
});

describe('a width that takes away the part with the focus', () => {
  const wayBack = [
    ['the toggle', {}, 'toggle'],
    ['the way back', drilldown, 'back'],
    ['the way back of the header', { ...drilldown, sectionTitle: 'Contato' }, 'back'],
    ['the panel, with no way back', { ...drilldown, indexHref: undefined }, 'panel'],
  ] as const;

  it.each(wayBack)('hands the search field\'s to %s', (_name, props, id) => {
    const show = draw(WIDE, { ...props, activeItemId: 'contact' });
    give(field());
    show({}, NARROW);
    expect(at(id)).toHaveFocus();
  });

  it.each(wayBack)('hands a row\'s to %s', (_name, props, id) => {
    const show = draw(WIDE, { ...props, fillHeight: true, activeItemId: 'contact' });
    give(at('item-hours'));
    show({}, NARROW);
    expect(at(id)).toHaveFocus();
  });

  it.each([
    ['toggle', {}],
    ['back', drilldown],
    ['chip-hours', { ...drilldown, sectionChips: groups()[0]?.items }],
  ])('hands the %s\'s to the row of the open section', (id, props) => {
    const show = draw(NARROW, { ...props, activeItemId: 'contact' });
    give(at(id));
    show({}, WIDE);
    expect(at('item-contact')).toHaveFocus();
  });

  it.each([
    ['no section is open', { activeItemId: undefined }],
    ['its row cannot be pressed', { activeItemId: 'contact', groups: groups('contact') }],
  ])('hands the toggle\'s to the panel when %s', (_name, props) => {
    const show = draw(NARROW, props);
    give(at('toggle'));
    show({}, WIDE);
    expect(at('panel')).toHaveFocus();
  });

  it('leaves the focus to a section that takes it as the width changes', () => {
    const show = draw(NARROW, { activeItemId: 'contact' });
    give(at('toggle'));
    show({ children: <ReactNative.TextInput key="new" autoFocus testID="own" /> }, WIDE);
    expect(screen.getByTestId('own')).toHaveFocus();
  });

  it('hands nothing over when the field had lost the focus already', () => {
    const show = draw(WIDE, { activeItemId: 'contact' });
    give(field());
    act(() => field().blur());
    show({}, NARROW);
    expect(document.body).toHaveFocus();
  });

  it('hands nothing over for a part that went away earlier', () => {
    const show = draw(WIDE, { activeItemId: 'contact' });
    press('item-payments');
    show({ groups: groups().slice(0, 1) });
    expect(document.body).toHaveFocus();
    show({ groups: groups().slice(0, 1) }, NARROW);
    expect(document.body).toHaveFocus();
  });

  it('hands nothing over for a way back that had lost the focus already', () => {
    const show = draw(NARROW, { ...drilldown, activeItemId: 'contact' });
    give(at('back'));
    act(() => at('back').blur());
    show({}, WIDE);
    expect(document.body).toHaveFocus();
  });

  it('leaves the focus a control outside the shell has', () => {
    const show = draw(WIDE, { activeItemId: 'contact' });
    give(screen.getByTestId('outside'));
    for (const width of [NARROW, WIDE]) {
      show({}, width);
      expect(screen.getByTestId('outside')).toHaveFocus();
    }
  });

  it('is not the narrow index, which keeps the field and its focus', () => {
    const show = draw(WIDE, { ...drilldown, atIndex: true });
    give(field());
    show({}, NARROW);
    expect(field()).toHaveFocus();
  });
});

describe('a panel hidden with the focus in it', () => {
  const index = { ...drilldown, atIndex: true } as const;
  /** Narrows the index, with the focus on a field of the panel. */
  const narrow = (props: Partial<SettingsLayoutProps>): void => {
    const show = draw(WIDE, { ...index, ...props });
    give(screen.getByTestId('own'));
    show({}, NARROW);
  };

  it.each([
    ['the row of the open section', { activeItemId: 'contact' }, 'item-contact'],
    ['the first row when no section is open', {}, 'item-profile'],
    ['the first row that can be pressed', { groups: groups('profile') }, 'item-contact'],
    ['the first row when the search hides the open one', { activeItemId: 'contact', defaultQuery: 'hours' }, 'item-hours'],
  ])('hands it to %s', (_name, props, id) => {
    narrow(props);
    expect(at(id)).toHaveFocus();
  });

  it('hands it to the search field when no row is shown', () => {
    narrow({ activeItemId: 'contact', defaultQuery: 'zzz' });
    expect(field()).toHaveFocus();
  });

  it('moves none when there is no row and no field', () => {
    narrow({ groups: [], searchable: false });
    expect(screen.getByTestId('own')).toHaveFocus();
  });

  it('hands over the focus of the panel itself', () => {
    const show = draw(NARROW, { ...index });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    show({ atIndex: false, activeItemId: 'contact' }, WIDE);
    show({ activeItemId: 'contact' }, WIDE);
    expect(at('panel')).toHaveFocus();
    show({ activeItemId: 'contact' });
    expect(at('item-contact')).toHaveFocus();
  });

  it('takes the first row as it is drawn, not as it was last focused', () => {
    const show = draw(WIDE, { ...index });
    give(at('item-profile'));
    give(screen.getByTestId('own'));
    show({}, NARROW);
    expect(at('item-profile')).toHaveFocus();
  });

  it('moves none when nothing had the focus, or a control outside the shell has it', () => {
    const show = draw(WIDE, { ...index, activeItemId: 'contact' });
    show({}, NARROW);
    expect(document.body).toHaveFocus();
    show({}, WIDE);
    give(screen.getByTestId('outside'));
    show({}, NARROW);
    expect(screen.getByTestId('outside')).toHaveFocus();
  });

  it('moves none on a device', () => {
    ReactNative.Platform.OS = 'ios';
    narrow({ activeItemId: 'contact' });
    expect(at('item-contact')).not.toHaveFocus();
  });
});

describe('the way back, when the row that opened the section is gone', () => {
  const back = (props: Partial<SettingsLayoutProps>, then: Partial<SettingsLayoutProps> = {}): void => {
    const show = draw(NARROW, { ...drilldown, atIndex: false, activeItemId: 'contact', ...props });
    give(at('back'));
    show({ atIndex: true, activeItemId: undefined, ...then });
  };

  it.each([
    ['the row of the section the host opened meanwhile', { groups: groups('contact'), activeItemId: 'hours' }, 'item-hours'],
    ['the first row', { groups: groups('contact') }, 'item-profile'],
  ])('goes to %s', (_name, then, id) => {
    back({}, then);
    expect(at(id)).toHaveFocus();
  });

  it('goes to the first row the search leaves', () => {
    back({ defaultQuery: 'pay' });
    expect(at('item-payments')).toHaveFocus();
  });

  it('goes to the search field when the search leaves no row', () => {
    back({ defaultQuery: 'zzz' });
    expect(field()).toHaveFocus();
  });
});

describe('the button that clears the search', () => {
  const action = (onClear?: () => void) => ({ defaultQuery: 'zzz', emptySearchAction: { label: 'Limpar', onClear } });

  it.each([
    ['in the wide layout', WIDE, {}],
    ['in the narrow list', NARROW, { ...drilldown, atIndex: true }],
  ])('hands its focus to the field %s', (_name, width, props) => {
    draw(width, { ...props, ...action() });
    press('empty-action');
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('');
  });

  it('hands it over in a browser that gives a pressed button no focus', () => {
    draw(WIDE, action());
    fireEvent.click(at('empty-action'));
    expect(field()).toHaveFocus();
  });

  it('hands it over in the open switcher', () => {
    draw(NARROW, action());
    press('toggle');
    press('empty-action');
    expect(field()).toHaveFocus();
  });

  it('leaves the focus where the action of the host moved it', () => {
    draw(WIDE, action(() => give(screen.getByTestId('own'))));
    press('empty-action');
    expect(screen.getByTestId('own')).toHaveFocus();
  });

  it('works with no field to go to', () => {
    const onClear = vi.fn();
    draw(WIDE, { ...action(onClear), groups: [], searchable: false });
    press('empty-action');
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('moves none on a device', () => {
    ReactNative.Platform.OS = 'ios';
    const onClear = vi.fn();
    draw(WIDE, action(onClear));
    press('empty-action');
    expect(onClear).toHaveBeenCalledOnce();
    expect(field()).not.toHaveFocus();
  });
});

describe('the page, as the focus moves', () => {
  const focus = vi.spyOn(HTMLElement.prototype, 'focus');
  const into = vi.fn();
  /** By the keyboard, or by a press: the browser alone knows which, and tells it by the ring. */
  const by = (keyboard: boolean): void => {
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function ring(this: Element, selector) {
      return selector === ':focus-visible' ? keyboard : matches.call(this, selector);
    });
  };
  /** What took the focus last, and how. */
  const last = () => [focus.mock.contexts.at(-1), focus.mock.lastCall?.[0]];
  const still = { preventScroll: true };

  beforeEach(() => {
    into.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: into });
  });
  afterEach(() => {
    vi.mocked(Element.prototype.matches).mockRestore?.();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });

  it.each([true, false])('stays where it is as a section opens (keyboard %s)', (keyboard) => {
    by(keyboard);
    const show = draw(NARROW, { ...drilldown, atIndex: true });
    press('item-contact');
    show({ atIndex: false, activeItemId: 'contact' });
    expect(last()).toEqual([at('panel'), still]);
    expect(into).not.toHaveBeenCalled();
  });

  it.each([true, false])('stays where it is as a section is chosen in the switcher (keyboard %s)', (keyboard) => {
    by(keyboard);
    draw(NARROW, { activeItemId: 'contact' });
    press('toggle');
    press('item-hours');
    expect(last()).toEqual([at('panel'), still]);
    expect(into).not.toHaveBeenCalled();
  });

  it.each([true, false])('shows the row on the way back to the keyboard alone (keyboard %s)', (keyboard) => {
    by(keyboard);
    const show = draw(NARROW, { ...drilldown, atIndex: false, activeItemId: 'contact' });
    give(at('back'));
    show({ atIndex: true, activeItemId: undefined });
    expect(last()).toEqual([at('item-contact'), still]);
    expect(into.mock.contexts).toEqual(keyboard ? [at('item-contact')] : []);
    if (keyboard) expect(into).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it.each([
    [NARROW, WIDE, 'toggle', 'item-contact', true],
    [NARROW, WIDE, 'toggle', 'item-contact', false],
    [WIDE, NARROW, 'item-hours', 'toggle', true],
    [WIDE, NARROW, 'item-hours', 'toggle', false],
  ])('from %i to %i wide, shows what stands in for the %s, the %s, to the keyboard alone (keyboard %s)', (from, to, had, takes, keyboard) => {
    by(keyboard);
    const show = draw(from, { activeItemId: 'contact' });
    give(at(had));
    show({}, to);
    expect(last()).toEqual([at(takes), still]);
    expect(into.mock.contexts).toEqual(keyboard ? [at(takes)] : []);
  });
});
