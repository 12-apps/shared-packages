import { NavigationProvider } from '@12-apps/ui/navigation/Link';
import { UiProvider } from '@12-apps/ui/provider';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { forwardRef } from 'react';
import type { ComponentType, Ref } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SurfaceLink } from '../surface-link';
import type { ResolvedWebConfig } from '../web-config';

/**
 * The default link's press room on a device (FUT-9595). A device draws no
 * view for a box that only lays out, and lands a touch on no other, so the
 * empty layer over and under the words has to be kept. No device runs here:
 * what is read is what `View` is told on Android and iOS, and the press is
 * made on the layer itself, beside the words.
 */

const CONFIG = { LinkComponent: undefined } as ResolvedWebConfig;

type Placed = Record<string, unknown>;
type ViewProps = { collapsable?: boolean; style?: unknown };
/**
 * The parts of `react-native` this file reads, written here: its own types declare a second `fetch`, and
 * this package's web type check reads every test, so importing them breaks the tests that stub `fetch`.
 */
interface Native {
  Platform: { OS: string };
  View: ComponentType<ViewProps & { ref?: Ref<unknown> }>;
  StyleSheet: { flatten: (style: unknown) => Placed | undefined };
}
const ReactNative = await vi.importActual<Native>('react-native');
const realOs = ReactNative.Platform.OS;

afterEach(() => {
  vi.restoreAllMocks();
  ReactNative.Platform.OS = realOs;
  cleanup();
});

type Told = ViewProps & { placed: Placed };

/** The link drawn on the platform named: every `View` it draws with what it was told, and the router. */
function drawOn(os: 'android' | 'ios', size: 'sm' | 'md') {
  ReactNative.Platform.OS = os;
  const RealView = ReactNative.View;
  const views: Told[] = [];
  // react-native-web's `View` takes no `collapsable`: it is read here and kept from the page.
  const Recording = forwardRef<unknown, ViewProps>(({ collapsable, ...props }, ref) => {
    views.push({ ...props, collapsable, placed: ReactNative.StyleSheet.flatten(props.style) ?? {} });
    return <RealView ref={ref} {...props} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as Native['View']);
  const navigate = vi.fn();
  const binding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/', search: '', hash: '', state: null, key: 'test' }),
    useParams: () => ({}),
  };
  render(
    <UiProvider>
      <NavigationProvider binding={binding}>
        <SurfaceLink config={CONFIG} size={size} to="/acme/plans">
          See every plan
        </SurfaceLink>
      </NavigationProvider>
    </UiProvider>,
  );
  const layers = views.filter((view) => view.placed.position === 'absolute');
  return { layers, navigate, link: screen.getByRole('link') };
}

describe.each(['android', 'ios'] as const)('the default link press room on %s', (os) => {
  it.each([
    ['sm', -16, -8],
    ['md', -8, -8],
  ] as const)('keeps the %s press layer a view of its own, %i over the words and %i under', (size, top, bottom) => {
    const { layers } = drawOn(os, size);
    expect(layers).toHaveLength(1);
    expect(layers[0]?.placed).toEqual({ position: 'absolute', top, bottom, left: 0, right: 0 });
    // Flattened, the device would take the press on the words alone.
    expect(layers[0]?.collapsable).toBe(false);
  });

  it('opens the link on a press in the room beside the words', () => {
    const { navigate, link } = drawOn(os, 'sm');
    const layer = link.lastElementChild as HTMLElement;
    expect(getComputedStyle(layer).position).toBe('absolute');
    expect(layer.textContent).toBe('');
    fireEvent.click(layer);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/acme/plans', expect.anything());
  });

  it('opens it on a press on the words too', () => {
    const { navigate } = drawOn(os, 'md');
    fireEvent.click(screen.getByText('See every plan'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
