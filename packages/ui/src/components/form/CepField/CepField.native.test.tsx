import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CepField } from './CepField.native';
import type { CepAddress, CepFieldProps } from './CepField.types.native';
import { PT_BR_CEP_FIELD_COPY as copy } from '../../../pt-BR';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { FormField } from '../Form/Form.native';
import { Input } from '../Input/Input.native';

/**
 * What a device is handed, by test id. react-native-web drops the hint and the
 * value before the DOM, so the props are what can be checked.
 */
const handed = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (name: string, Real: unknown) => {
    const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      handed.set(String(props.testID), props);
      return createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
    Kept.displayName = name;
    return Kept;
  };
  return {
    ...native,
    TextInput: kept('TextInput', native.TextInput),
    Pressable: kept('Pressable', native.Pressable),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const ID = 'cep-field-postalCode';
const CEP_A = '01310-100';
const CEP_B = '20040-020';
const address = (cep: string): CepAddress => ({ cep, street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' });

/** A provider the test answers by hand, CEP by CEP and in any order. */
function provider() {
  const open: Record<string, { answer: (found: CepAddress | null) => void; fail: (why: Error) => void }> = {};
  const onLookup = vi.fn(
    (cep: string) =>
      new Promise<CepAddress | null>((answer, fail) => {
        open[cep] = { answer, fail };
      }),
  );
  return {
    onLookup,
    answer: async (cep: string, found: CepAddress | null) => {
      await act(async () => open[cep]?.answer(found));
    },
    fail: async (cep: string) => {
      await act(async () => open[cep]?.fail(new Error('offline')));
    },
  };
}

function Controlled({ value: initial = '', onChange, ...rest }: Partial<CepFieldProps>) {
  const [value, setValue] = React.useState(initial);
  return (
    <CepField
      copy={copy}
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

/** Filled in with what the test does to the boundary. */
interface BoundaryHost {
  hide?: () => void;
  show?: () => void;
}

/** A field beside a part that loads late: React hides the field, still mounted, behind the fallback. */
function InBoundary({ host, ...props }: Partial<CepFieldProps> & { host: BoundaryHost }) {
  const [waits, setWaits] = React.useState(false);
  const [late] = React.useState(() => {
    const boundary: BoundaryHost = {};
    const loaded = new Promise<{ default: () => React.JSX.Element }>((resolve) => {
      Object.assign(boundary, { show: () => resolve({ default: () => <i>late</i> }) });
    });
    return { Part: React.lazy(() => loaded), boundary };
  });
  Object.assign(host, late.boundary, { hide: () => setWaits(true) });
  return (
    <React.Suspense fallback={<i>loading</i>}>
      <Controlled {...props} />
      {waits ? <late.Part /> : null}
    </React.Suspense>
  );
}

const field = () => screen.getByTestId(ID) as HTMLInputElement;
/** Through the prototype: the flakiness lint flags `.focus()` (as `Autocomplete`'s tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);
const enter = (value: string) => fireEvent.change(field(), { target: { value } });
const debounce = async (ms = 500) => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
};
/** Every focus the field gains and loses from here on. */
function focusMoves(): string[] {
  const moves: string[] = [];
  for (const move of ['focus', 'blur']) field().addEventListener(move, () => moves.push(move));
  return moves;
}
const statusLine = () => document.getElementById(`${ID}-status`) as HTMLElement;

/** Runs `body` as iOS, and returns what VoiceOver was told. */
async function spokenOnIos(body: () => Promise<void>): Promise<string[]> {
  const say = vi.fn();
  const info = ReactNative.AccessibilityInfo as { announceForAccessibilityWithOptions?: unknown };
  const before = info.announceForAccessibilityWithOptions;
  const os = vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('ios');
  info.announceForAccessibilityWithOptions = say;
  try {
    await body();
    return say.mock.calls.map(([text]) => text as string);
  } finally {
    os.mockRestore();
    info.announceForAccessibilityWithOptions = before;
  }
}

describe('CepField (native)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  describe('the field', () => {
    it('masks what is typed or pasted, and stops at eight digits', () => {
      const onChange = vi.fn();
      render(<Controlled onChange={onChange} />);
      enter('01310');
      expect(onChange).toHaveBeenLastCalledWith('01310');
      enter('CEP 01.310-1009');
      expect(onChange).toHaveBeenLastCalledWith(CEP_A);
      expect(field().value).toBe(CEP_A);
    });

    it('opens the number pad and offers the postal code, unless told off', () => {
      const { rerender } = render(<Controlled />);
      expect(field()).toHaveAttribute('inputmode', 'numeric');
      expect(field()).toHaveAttribute('autocomplete', 'postal-code');
      expect(field()).toHaveAttribute('placeholder', '00000-000');
      rerender(<Controlled autoComplete="off" />);
      expect(field()).toHaveAttribute('autocomplete', 'off');
    });

    it('is named by its label, above the box or inside', () => {
      const { rerender } = render(<Controlled />);
      expect(screen.getByRole('textbox', { name: 'CEP' })).toBe(field());
      rerender(<Controlled labelPlacement="inside" label="CEP de entrega" />);
      expect(screen.getByRole('textbox', { name: 'CEP de entrega' })).toBe(field());
      expect(screen.getAllByText('CEP de entrega')).toHaveLength(1);
    });

    // `null` and `false` are what a caller with no types hands over.
    describe.each(['above', 'inside'] as const)('with a label of no words, placed %s', (labelPlacement) => {
      it.each([['empty', ''], ['spaces', '  '], ['null', null], ['false', false]])('draws no line for it: %s', (_name, label) => {
        const { container } = render(<Controlled label={label as string} labelPlacement={labelPlacement} />);
        // Every text react-native-web draws has a `dir`; the input is the one left.
        expect([...container.querySelectorAll('[dir]')]).toEqual([field()]);
      });

      it.each([['empty', ''], ['spaces', '  '], ['null', null], ['false', false]])('keeps the name a FormField around it gives: %s', (_name, label) => {
        render(
          <FormField name="postalCode" label="CEP da loja">
            <Controlled label={label as string} labelPlacement={labelPlacement} />
          </FormField>,
        );
        expect(screen.getByRole('textbox', { name: 'CEP da loja' })).toBe(field());
      });
    });

    it('draws a label that is an element, which a caller with no types may hand over', () => {
      render(<Controlled label={(<i>CEP da loja</i>) as unknown as string} />);
      expect(screen.getByText('CEP da loja')).toBeVisible();
    });

    it('focuses the field when its label is pressed', () => {
      render(<Controlled />);
      const moves = focusMoves();
      fireEvent.click(screen.getByText('CEP'));
      expect(moves).toEqual(['focus']);
    });

    it.each(['xs', 'lg'] as const)('is as tall as an Input beside it at size %s', (size) => {
      render(
        <>
          <Controlled size={size} />
          <Input dataTestId="beside" size={size} />
          <Input dataTestId="default" />
        </>,
      );
      const padding = (id: string): string => screen.getByTestId(id).style.paddingTop;
      expect(padding(ID)).toBe(padding('beside'));
      expect(padding(ID)).not.toBe(padding('default'));
    });
  });

  describe('the lookup', () => {
    it('asks once, after the wait, and hands over the address', async () => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      render(<Controlled onLookup={onLookup} onResolved={onResolved} debounceMs={300} />);
      enter(CEP_A);
      await debounce(299);
      expect(onLookup).not.toHaveBeenCalled();
      await debounce(1);
      expect(onLookup.mock.calls).toEqual([['01310100']]);
      expect(screen.getByTestId(`${ID}-loading`)).toHaveTextContent(copy.loading);
      await answer('01310100', address(CEP_A));
      expect(onResolved.mock.calls).toEqual([[address(CEP_A)]]);
      expect(screen.getByTestId(`${ID}-found`)).toHaveTextContent(copy.found);
      expect(screen.queryAllByTestId(`${ID}-loading`)).toHaveLength(0);
    });

    it('keeps the focus and takes keys while it looks up, with a spinner in the field', async () => {
      const { onLookup, answer } = provider();
      render(<Controlled onLookup={onLookup} />);
      const moves = focusMoves();
      // A field drawn anew loses the focus with no blur in jsdom, so the node is held too.
      const node = field();
      act(() => focusOn(field()));
      enter(CEP_A);
      await debounce();
      expect(field()).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByTestId(`${ID}-spinner`)).toBeTruthy();
      expect(field()).toBe(node);
      expect(moves).toEqual(['focus']);
      expect(field()).toBeEnabled();
      expect(field()).not.toHaveAttribute('readonly');
      enter('01310-10');
      expect(field().value).toBe('01310-10');
      enter(CEP_A);
      await debounce();
      await answer('01310100', address(CEP_A));
      expect(field()).toBe(node);
      expect(moves).toEqual(['focus']);
      expect(field()).not.toHaveAttribute('aria-busy', 'true');
      expect(screen.queryAllByTestId(`${ID}-spinner`)).toHaveLength(0);
    });

    it('drops the older answer when it comes after the newer one', async () => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      render(<Controlled onLookup={onLookup} onResolved={onResolved} />);
      enter(CEP_A);
      await debounce();
      enter(CEP_B);
      await debounce();
      await answer('20040020', address(CEP_B));
      await answer('01310100', address(CEP_A));
      expect(onResolved.mock.calls).toEqual([[address(CEP_B)]]);
      expect(screen.getByTestId(`${ID}-found`)).toBeTruthy();
    });

    it('asks again when a CEP is left mid-lookup and typed back before the wait ends', async () => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      render(<Controlled onLookup={onLookup} onResolved={onResolved} />);
      enter(CEP_A);
      await debounce();
      enter(CEP_B);
      enter(CEP_A);
      await debounce();
      expect(onLookup.mock.calls).toEqual([['01310100'], ['01310100']]);
      await answer('01310100', address(CEP_A));
      expect(onResolved).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId(`${ID}-found`)).toBeTruthy();
    });

    it('says a miss and a failed request the same way, and reports both', async () => {
      const { onLookup, answer, fail } = provider();
      const onNotFound = vi.fn();
      const onResolved = vi.fn();
      render(<Controlled onLookup={onLookup} onNotFound={onNotFound} onResolved={onResolved} />);
      enter(CEP_A);
      await debounce();
      await answer('01310100', null);
      expect(screen.getByTestId(`${ID}-notfound`)).toHaveTextContent(copy.notfound);
      expect(onNotFound).toHaveBeenCalledTimes(1);
      enter(CEP_B);
      await debounce();
      await fail('20040020');
      expect(screen.getByTestId(`${ID}-notfound`)).toHaveTextContent(copy.notfound);
      expect(onNotFound).toHaveBeenCalledTimes(2);
      expect(onResolved).not.toHaveBeenCalled();
    });

    it('asks nothing while disabled, nor with no lookup', async () => {
      const { onLookup } = provider();
      const { unmount } = render(<Controlled value={CEP_A} onLookup={onLookup} disabled />);
      await debounce();
      expect(field()).toBeDisabled();
      expect(onLookup).not.toHaveBeenCalled();
      unmount();
      render(<Controlled value={CEP_A} />);
      await debounce();
      expect(statusLine()).toBeEmptyDOMElement();
    });

    it.each([
      ['an address', address(CEP_A)],
      ['a miss', null],
    ])('drops %s that comes after the field is gone', async (_name, found) => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      const onNotFound = vi.fn();
      const { unmount } = render(<Controlled value={CEP_A} onLookup={onLookup} onResolved={onResolved} onNotFound={onNotFound} />);
      await debounce();
      expect(onLookup).toHaveBeenCalledTimes(1);
      unmount();
      await answer('01310100', found);
      expect(onResolved).not.toHaveBeenCalled();
      expect(onNotFound).not.toHaveBeenCalled();
    });

    it.each([
      ['an address', address(CEP_A), 'found', [[address(CEP_A)]], []],
      ['a miss', null, 'notfound', [], [[]]],
    ])('reports %s once when a Suspense boundary hides the field as it lands', async (_name, found, status, resolved, missed) => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      const onNotFound = vi.fn();
      const host: BoundaryHost = {};
      render(<InBoundary host={host} value={CEP_A} onLookup={onLookup} onResolved={onResolved} onNotFound={onNotFound} />);
      await debounce();
      expect(field()).toBeVisible();
      act(() => host.hide?.());
      expect(screen.getByText('loading')).toBeVisible();
      expect(field().closest('[style*="display: none"]')).not.toBeNull();
      await answer('01310100', found);
      await act(async () => host.show?.());
      expect(field()).toBeVisible();
      expect(onLookup).toHaveBeenCalledTimes(1);
      expect(onResolved.mock.calls).toEqual(resolved);
      expect(onNotFound.mock.calls).toEqual(missed);
      expect(screen.getByTestId(`${ID}-${status}`)).toBeTruthy();
    });

    it('hands the address over under StrictMode, which mounts twice', async () => {
      const { onLookup, answer } = provider();
      const onResolved = vi.fn();
      render(
        <React.StrictMode>
          <Controlled value={CEP_A} onLookup={onLookup} onResolved={onResolved} />
        </React.StrictMode>,
      );
      await debounce();
      await answer('01310100', address(CEP_A));
      expect(onResolved).toHaveBeenCalledTimes(1);
    });
  });

  describe('what is read', () => {
    it('keeps one live region from the start and points the field at it', async () => {
      const { onLookup, answer } = provider();
      render(<Controlled onLookup={onLookup} />);
      const region = statusLine();
      expect(region).toHaveAttribute('role', 'status');
      expect(region).toHaveAttribute('aria-live', 'polite');
      expect(region).toBeEmptyDOMElement();
      expect(field()).toHaveAttribute('aria-describedby', `${ID}-status`);
      enter(CEP_A);
      await debounce();
      await answer('01310100', address(CEP_A));
      expect(statusLine()).toBe(region);
      expect(region).toHaveTextContent(copy.found);
    });

    it('points the field at its error while it has one, and at the status again after', () => {
      const { onLookup } = provider();
      const described = (): string | null | undefined => document.getElementById(field().getAttribute('aria-describedby')!)?.textContent;
      const { rerender } = render(<Controlled onLookup={onLookup} error="Informe o CEP" />);
      expect(described()).toBe('Informe o CEP');
      rerender(<Controlled onLookup={onLookup} />);
      expect(field()).toHaveAttribute('aria-describedby', `${ID}-status`);
      expect(described()).toBe('');
    });

    it('speaks each outcome once on iOS, and nothing for a key', async () => {
      const { onLookup, answer } = provider();
      const spoken = await spokenOnIos(async () => {
        render(<Controlled onLookup={onLookup} />);
        for (const partial of ['0', '01', '01310-1', '01310-10', CEP_A]) enter(partial);
        await debounce();
        await answer('01310100', address(CEP_A));
        enter('01310-10');
        enter('01310-1');
      });
      expect(spoken).toEqual([copy.loading, copy.found]);
    });

    it('shows the caller\'s error in place of the status line, and speaks no status', async () => {
      const { onLookup, answer } = provider();
      const spoken = await spokenOnIos(async () => {
        render(<Controlled value={CEP_A} onLookup={onLookup} error="CEP fora da área de entrega" />);
        await debounce();
        await answer('01310100', null);
      });
      expect(spoken).toEqual([]);
      expect(screen.getByTestId(`${ID}-message`)).toHaveTextContent('CEP fora da área de entrega');
      expect(field()).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryAllByTestId(`${ID}-notfound`)).toHaveLength(0);
    });

    it('draws a miss in the error ink and the others in the secondary one', async () => {
      const { onLookup, answer } = provider();
      render(<Controlled value={CEP_A} onLookup={onLookup} />);
      await debounce();
      const quiet = getComputedStyle(screen.getByTestId(`${ID}-loading`)).color;
      await answer('01310100', null);
      expect(getComputedStyle(screen.getByTestId(`${ID}-notfound`)).color).not.toBe(quiet);
    });

    it('uses its own test id and name for every part', async () => {
      const { onLookup } = provider();
      render(<Controlled value={CEP_A} name="cepEntrega" dataTestId="entrega" error="Falta" onLookup={onLookup} />);
      expect(screen.getByTestId('entrega')).toHaveAttribute('id', 'cepEntrega');
      expect(screen.getByTestId('entrega-message')).toBeTruthy();
      expect(document.getElementById('entrega-status')).toBeTruthy();
    });
  });
});

describe('CepField (native): what a device is handed', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    handed.clear();
  });
  const hint = (): unknown => handed.get(ID)?.accessibilityHint;

  it('reads the status, or the error, as the field\'s hint, before the one handed in', async () => {
    const { onLookup, answer } = provider();
    const { rerender } = render(<Controlled onLookup={onLookup} />);
    expect(hint()).toBeUndefined();
    enter(CEP_A);
    await debounce();
    expect(hint()).toBe(copy.loading);
    await answer('01310100', null);
    expect(hint()).toBe(copy.notfound);
    rerender(<Controlled onLookup={onLookup} accessibilityHint="Dica" />);
    expect(hint()).toBe(`${copy.notfound} Dica`);
    rerender(<Controlled onLookup={onLookup} accessibilityHint="Dica" error="CEP inválido" />);
    expect(hint()).toBe('CEP inválido Dica');
  });

  it.each([
    ['its value', CEP_A, CEP_A],
    ['its placeholder while empty', '', '00000-000'],
  ])('reads %s on the Tooltip that stands in for it while it is off', (_name, value, text) => {
    vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('ios');
    render(
      <Tooltip title="Só o gerente altera" data-testid="tip">
        <CepField copy={copy} value={value} onChange={() => {}} disabled />
      </Tooltip>,
    );
    expect(handed.get('tip-trigger')?.accessibilityValue).toEqual({ text });
  });
});
