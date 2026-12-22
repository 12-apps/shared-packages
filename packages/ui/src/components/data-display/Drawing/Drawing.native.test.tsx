import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Drawing } from './Drawing.native';

afterEach(() => vi.restoreAllMocks());

const SQUARE = '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#0af"/></svg>';

type ViewProps = React.ComponentProps<typeof ReactNative.View>;

/** The props the drawing's `View` got, read before react-native-web turns them into DOM. */
function viewProps(element: React.ReactElement): ViewProps | undefined {
  const RealView = ReactNative.View;
  const seen: ViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.View, ViewProps>((props, ref) => {
    seen.push(props);
    return <RealView ref={ref} {...props} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.View);
  render(element);
  return seen.find((props) => props.testID === 'drawing');
}

/** Rendered through react-native-web and react-native-svg's web build. */
describe('Drawing (native)', () => {
  it('draws the text at the asked size, its viewBox scaled to it', () => {
    render(<Drawing svg={SQUARE} width={32} height={16} dataTestId="art" />);
    const box = screen.getByTestId('art');
    expect(box).toHaveStyle({ width: '32px', height: '16px' });
    const svg = box.querySelector('svg');
    expect(svg).toHaveAttribute('width', '32');
    expect(svg).toHaveAttribute('height', '16');
    expect(svg).toHaveAttribute('viewBox', '0 0 10 10');
    expect(svg?.querySelector('rect')).toHaveAttribute('fill', '#0af');
  });

  it('is hidden from VoiceOver and TalkBack by default', () => {
    const props = viewProps(<Drawing svg={SQUARE} width={32} height={32} />);
    expect(props?.accessibilityElementsHidden).toBe(true);
    expect(props?.importantForAccessibility).toBe('no-hide-descendants');
    expect(props?.accessible).toBe(false);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.getByTestId('drawing')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is an image named by its label', () => {
    const props = viewProps(<Drawing svg={SQUARE} width={32} height={32} label="Scooter" />);
    expect(props?.accessible).toBe(true);
    expect(props?.accessibilityElementsHidden).toBe(false);
    expect(props?.importantForAccessibility).toBe('auto');
    expect(screen.getByRole('img', { name: 'Scooter' })).not.toHaveAttribute('aria-hidden');
  });

  it('draws non-ASCII letters, line breaks and # as written', () => {
    render(<Drawing svg={'<svg>\n<text fill="#111">Ação não é só 🛵 100%</text>\n</svg>'} width={32} height={32} />);
    const text = screen.getByTestId('drawing').querySelector('text');
    expect(text?.textContent).toBe('Ação não é só 🛵 100%');
    expect(text).toHaveAttribute('fill', '#111');
  });

  it('reads currentColor as black, as the web image does', () => {
    render(<Drawing svg={SQUARE} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelector('svg')).toHaveAttribute('color', 'black');
  });

  it.each([
    ['empty text', ''],
    ['plain words', 'not a drawing'],
    ['another document', '<div><rect/></div>'],
    ['a document cut short', '<svg><rect/>'],
  ])('leaves an empty box of the asked size for %s', (_case, text) => {
    render(<Drawing svg={text} width={32} height={16} />);
    const box = screen.getByTestId('drawing');
    expect(box).toHaveStyle({ width: '32px', height: '16px' });
    expect(box.querySelectorAll('svg')).toHaveLength(0);
  });

  it('survives tags that do not match, and draws the next text', () => {
    // `SvgXml` logs the parse failure through a `console.error` it bound on import.
    const { rerender } = render(<Drawing svg="<svg><g></rect></svg>" width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelectorAll('svg')).toHaveLength(0);
    rerender(<Drawing svg={SQUARE} width={32} height={32} />);
    expect(screen.getByTestId('drawing').querySelectorAll('rect')).toHaveLength(1);
  });
});
