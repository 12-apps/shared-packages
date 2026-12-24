/**
 * A control that takes a press and shows none in its props. Under a `Tooltip` it is the one stop and
 * the wrapper is none. A `HoverCard` or an `InteractiveTooltip` keeps its button round such a control,
 * which is the only way there to open the layer.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './index.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { SocialLoginButton } from '../../../social-login-button/social-login-button.native';
import { UserAvatar } from '../../../user-avatar/user-avatar.native';
import { Switch } from '../../form/Switch/index.native';
import { HeaderButton } from '../../form/HeaderButton/HeaderButton.native';
import { Toggle } from '../../form/Toggle/index.native';
import { UploadButton } from '../../form/UploadButton/index.native';
import { BoxLink } from '../../layout/BoxLink/BoxLink.native';
import { FilterTrigger } from '../../layout/ContentToolbar/FilterTrigger.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { Link } from '../../navigation/Link/Link.native';
import type { NavigationBinding } from '../../navigation/Link/Link.types.native';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { AnimatedIcon } from '../../utility/AnimatedIcon/AnimatedIcon.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { HoverCard } from '../HoverCard/index.native';
import { InteractiveTooltip } from '../InteractiveTooltip/index.native';

/** Everything a Pressable or a Text is given: react-native-web drops what a device reads. */
const given = vi.hoisted((): Array<Record<string, unknown>> => []);
vi.mock('react-native', async (importOriginal) => {
  const { createElement, forwardRef } = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  const kept = (Component: unknown) =>
    forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      given.push(props);
      return createElement(Component as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
  return {
    ...actual,
    Pressable: kept(actual.Pressable),
    Text: kept(actual.Text),
    // An upload under way is spoken on iOS; react-native-web has no such call.
    AccessibilityInfo: Object.assign(Object.create(actual.AccessibilityInfo) as object, { announceForAccessibilityWithOptions: () => undefined }),
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const HINT = 'Mesa sem pedidos em aberto';
const BINDING: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to) => String(to),
};
const noop = (): void => undefined;
const upload = (props: Partial<React.ComponentProps<typeof UploadButton>> = {}): React.ReactElement => (
  <UploadButton key="u" copy={COPY} pickFiles={async () => []} onSelect={noop} {...props} />
);

let layout: LaidOut;
beforeEach(() => {
  given.splice(0);
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

const draw = (node: React.ReactElement): void => {
  render(
    <UiProvider>
      <NavigationProvider binding={BINDING}>
        <PortalHost>{node}</PortalHost>
      </NavigationProvider>
    </UiProvider>,
  );
};
const hinted = (child: React.ReactElement): React.ReactElement => <Tooltip title={HINT} dataTestId="tip">{child}</Tooltip>;
/** Where the Tab key stops. */
const stops = (): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>('*')].filter((node) => node.tabIndex >= 0 && !(node instanceof HTMLButtonElement && node.disabled));
const box = (id: string): Record<string, unknown> | undefined => given.filter((props) => props.testID === id).at(-1);
const inside = (id: string): Array<Record<string, unknown>> => given.filter((props) => props.testID !== id);

const HIDDEN: Array<[string, React.ReactElement]> = [
  ['an UploadButton', upload()],
  ['an UploadButton drawn as a drop area', upload({ variant: 'dropzone' })],
  ['an UploadButton whose file goes up', upload({ uploading: true })],
  ['a Switch that keeps its own state', <Switch key="s" aria-label="Som" />],
  ['a Link with `to` alone', <Link key="l" to="/mesas">Mesas</Link>],
  ['a Link drawn as a button, with `to` alone', <Link key="b" to="/mesas" appearance="button">Mesas</Link>],
  ['a BoxLink with `to` alone', <BoxLink key="x" to="/mesas">Mesas</BoxLink>],
  ['a BoxLink with `href` alone', <BoxLink key="h" href="https://example.com">Mesas</BoxLink>],
  ['a FilterTrigger', <FilterTrigger key="f" open={false} onOpenChange={noop} />],
  ['a Toggle that keeps its own state', <Toggle key="t" value="b">Negrito</Toggle>],
  ['a HeaderButton with no press', <HeaderButton key="hb" text="Exportar" icon="▾" />],
  ['a SocialLoginButton with no press', <SocialLoginButton key="g" provider="google" />],
];
const PICTURES: Array<[string, React.ReactElement]> = [
  ['an AnimatedIcon with no press', <AnimatedIcon key="i" aria-label="Sino">!</AnimatedIcon>],
  ['a UserAvatar with no press', <UserAvatar key="a" name="Ana Braga" />],
  ['a BoxLink with no address', <BoxLink key="n" href={undefined}>Mesas</BoxLink>],
];

describe('Tooltip round a control that shows no press', () => {
  it.each(HIDDEN)('stops the Tab key once, on the control: %s', (_name, control) => {
    draw(hinted(control));
    expect(stops()).toHaveLength(1);
    expect(stops()).not.toContain(screen.getByTestId('tip-trigger'));
  });

  it.each(HIDDEN.flatMap(([name, control]) => (['ios', 'android'] as const).map((os) => [name, os, control] as const)))(
    'is not read in the place of %s on %s, which says the hint itself',
    (_name, os, control) => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
      draw(hinted(control));
      expect(box('tip-trigger')).toMatchObject({ accessible: false, focusable: false });
      expect(inside('tip-trigger').some((props) => props.accessibilityHint === HINT)).toBe(true);
    },
  );

  it.each(PICTURES)('stays the stop round %s', (_name, picture) => {
    draw(hinted(picture));
    expect(stops()).toEqual([screen.getByTestId('tip-trigger')]);
  });

  it('is no stop on react-native-web round an UploadButton that is off, and is read in its place on a device', () => {
    draw(hinted(upload({ disabled: true })));
    expect(stops()).toHaveLength(0);
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    draw(hinted(upload({ disabled: true })));
    expect(box('tip-trigger')).toMatchObject({ role: 'button', 'aria-disabled': true, accessibilityHint: HINT });
  });

  it('leaves an UploadButton the line under it, ahead of the hint', () => {
    draw(hinted(upload({ helperText: 'Até 5 MB' })));
    expect(inside('tip-trigger').some((props) => props.accessibilityHint === `Até 5 MB ${HINT}`)).toBe(true);
  });
});

const PIECES: Array<[string, (child: React.ReactElement) => React.ReactElement]> = [
  ['HoverCard', (child) => <HoverCard loadingText="Carregando" testID="tip" trigger={child}>Dois pedidos</HoverCard>],
  ['InteractiveTooltip', (child) => <InteractiveTooltip testID="tip" hoverContent="95%" pinnedContent="Dois pedidos">{child}</InteractiveTooltip>],
];

/** A setting given no state: nothing in its props says it can be switched. */
const bare = { title: 'Mesa', copy: { saving: 'Salvando', saveFailed: 'Falhou' } } as unknown as React.ComponentProps<typeof SettingToggle>;
const group = { ...bare, inactiveHint: 'Desligado', children: 'x' } as unknown as React.ComponentProps<typeof SettingGroup>;

const BOXED: Array<[string, React.ReactElement]> = [
  ['an UploadButton', upload()],
  ['an UploadButton drawn as a drop area', upload({ variant: 'dropzone' })],
  ['an UploadButton whose file goes up', upload({ uploading: true })],
  ['a FilterTrigger', <FilterTrigger key="f" open={false} onOpenChange={noop} />],
  ['a SettingToggle with no state', <SettingToggle key="st" {...bare} />],
  ['a SettingGroup with no state', <SettingGroup key="sg" {...group} />],
  ...PICTURES,
];

describe.each(PIECES)('%s round a control that shows no press', (_piece, over) => {
  it.each(BOXED)('stays the button that opens it round %s', (_name, control) => {
    draw(over(control));
    const opener = document.querySelector<HTMLElement>('[aria-expanded]')!;
    expect(stops()).toContain(opener);
    fireEvent.click(opener);
    expect(screen.queryAllByText('Dois pedidos')).toHaveLength(1);
  });

  it('is no button round an UploadButton that is off', () => {
    draw(over(upload({ disabled: true })));
    expect(stops()).toHaveLength(0);
  });
});
