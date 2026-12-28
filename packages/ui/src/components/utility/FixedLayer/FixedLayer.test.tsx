import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent } from '../../feedback/Dialog';
import { fixedLayerStyle } from './FixedLayer';
import { FIXED_LAYER_ROOM_VAR, FixedLayer, fixedLayerRoom } from './index';

/** THE WEB `FixedLayer`: held to the viewport, in `document.body`, under every dialog, taking no room. */
const theme = createTheme();

/** jsdom lays nothing out: each element answers the box its `data-box` names, the layer its `data-height`. */
function stubBoxes(boxes: Record<string, { left: number; width: number }>, heights: Record<string, number>): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = boxes[this.getAttribute('data-box') ?? ''];
    const height = heights[this.getAttribute('data-testid') ?? ''] ?? 0;
    return DOMRect.fromRect({ x: box?.left ?? 0, y: 0, width: box?.width ?? 0, height });
  });
}

const rootVar = (name: string): string => document.documentElement.style.getPropertyValue(name);

function Page({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <ThemeProvider theme={theme}>
      <div data-testid="scroller" style={{ overflow: 'auto', transform: 'translateX(0)' }}>
        <div data-testid="column" data-box="column" style={{ paddingLeft: 16, paddingRight: 24 }}>
          <p>Último pedido</p>
          {children}
        </div>
      </div>
    </ThemeProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FixedLayer (web)', () => {
  it('portals to document.body, fixed to the bottom edge', () => {
    render(<Page><FixedLayer dataTestId="bar"><button type="button">Desfazer</button></FixedLayer></Page>);
    const bar = screen.getByTestId('bar');
    expect(document.body.contains(bar)).toBe(true);
    expect(screen.getByTestId('scroller').contains(bar)).toBe(false);
    expect(bar.style.position).toBe('fixed');
    expect(bar.style.bottom).toBe('0px');
    expect(bar.getAttribute('data-ui-overlay')).toBe('');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeTruthy();
  });

  it('takes no room in the page: the only thing left in the column is a display:none anchor', () => {
    render(<Page><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Page>);
    const column = screen.getByTestId('column');
    const left = [...column.children].filter((child) => child.tagName !== 'P');
    expect(left).toHaveLength(1);
    expect((left[0] as HTMLElement).style.display).toBe('none');
  });

  it('holds the top edge when edge="top"', () => {
    render(<Page><FixedLayer edge="top" dataTestId="bar">Aviso</FixedLayer></Page>);
    const bar = screen.getByTestId('bar');
    expect(bar.style.top).toBe('0px');
    expect(bar.style.bottom).toBe('');
  });

  it('sits at zIndex.appBar: above the page, under a Drawer, every Dialog and every toast', () => {
    render(<Page><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Page>);
    const z = Number(screen.getByTestId('bar').style.zIndex);
    expect(z).toBe(theme.zIndex.appBar);
    expect(z).toBeLessThan(theme.zIndex.drawer);
    expect(z).toBeLessThan(theme.zIndex.modal);
    expect(z).toBeLessThan(theme.zIndex.snackbar);
  });

  it('sits level with a Dialog when layer="modal", and is still under a toast', () => {
    render(<Page><FixedLayer layer="modal" dataTestId="bar">Instalar</FixedLayer></Page>);
    const z = Number(screen.getByTestId('bar').style.zIndex);
    expect(z).toBe(theme.zIndex.modal);
    expect(z).toBeLessThan(theme.zIndex.snackbar);
  });

  describe('disablePortal', () => {
    it('draws in place from the first render, still fixed, and publishes the same room', () => {
      stubBoxes({ column: { left: 240, width: 800 } }, { bar: 56 });
      const { unmount } = render(<Page><FixedLayer disablePortal dataTestId="bar">Instalar</FixedLayer></Page>);
      const bar = screen.getByTestId('bar');
      expect(screen.getByTestId('column').contains(bar)).toBe(true);
      expect(bar.style.position).toBe('fixed');
      expect(bar.style.bottom).toBe('0px');
      expect(bar.style.left).toBe('256px');
      expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('56px');
      unmount();
      expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('');
    });

    it('is in the server render, where a portalled layer is not', () => {
      const html = (disablePortal: boolean): string =>
        renderToString(<ThemeProvider theme={theme}><FixedLayer disablePortal={disablePortal}>Instalar</FixedLayer></ThemeProvider>);
      expect(html(true)).toContain('Instalar');
      expect(html(false)).not.toContain('Instalar');
    });
  });

  it('draws a Dialog opened while it shows above it, later in the body and on a higher layer', () => {
    render(
      <Page>
        <FixedLayer dataTestId="bar">Desfazer</FixedLayer>
        <Dialog open title="Desfazer o pronto?" closeLabel="Fechar" dataTestId="dialog">
          <DialogContent>Volta para a fila.</DialogContent>
        </Dialog>
      </Page>,
    );
    const bar = screen.getByTestId('bar');
    const dialogRoot = screen.getByRole('dialog').closest('.MuiDialog-root');
    expect(dialogRoot).not.toBeNull();
    const dialogZ = Number(window.getComputedStyle(dialogRoot as Element).zIndex);
    expect(dialogZ).toBeGreaterThan(Number(bar.style.zIndex));
  });

  it('spans the whole screen when width="screen"', () => {
    stubBoxes({ column: { left: 240, width: 800 } }, {});
    render(<Page><FixedLayer width="screen" dataTestId="bar">Desfazer</FixedLayer></Page>);
    const bar = screen.getByTestId('bar');
    expect(bar.style.left).toBe('0px');
    expect(bar.style.right).toBe('0px');
    expect(bar.style.width).toBe('');
  });

  it("follows the column's content box, inside its padding, and again when the window resizes", () => {
    const boxes = { column: { left: 240, width: 800 } };
    stubBoxes(boxes, {});
    render(<Page><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Page>);
    const bar = screen.getByTestId('bar');
    expect(bar.style.left).toBe('256px');
    expect(bar.style.width).toBe('760px');
    boxes.column = { left: 72, width: 968 };
    act(() => {
      fireEvent(window, new Event('resize'));
    });
    expect(bar.style.left).toBe('88px');
    expect(bar.style.width).toBe('928px');
  });

  it('measures the box a display:contents host fills, never the 0×0 host', () => {
    stubBoxes({ column: { left: 240, width: 800 } }, {});
    render(
      <Page>
        <div style={{ display: 'contents' }} data-box="host">
          <FixedLayer dataTestId="bar">Desfazer</FixedLayer>
        </div>
      </Page>,
    );
    expect(screen.getByTestId('bar').style.left).toBe('256px');
  });

  it('publishes its height to onHeightChange and to its edge room, and clears both when it goes', () => {
    stubBoxes({}, { bar: 56 });
    const onHeightChange = vi.fn();
    const { unmount } = render(<Page><FixedLayer dataTestId="bar" onHeightChange={onHeightChange}>Desfazer</FixedLayer></Page>);
    expect(onHeightChange).toHaveBeenLastCalledWith(56);
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('56px');
    unmount();
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('');
  });

  it('keeps the taller of two layers on one edge as the room, and the other one when the taller goes', () => {
    stubBoxes({}, { undo: 56, sync: 88 });
    function Two({ sync }: { sync: boolean }): React.JSX.Element {
      return (
        <Page>
          <FixedLayer dataTestId="undo">Desfazer</FixedLayer>
          {sync ? <FixedLayer dataTestId="sync">Sincronizando</FixedLayer> : null}
        </Page>
      );
    }
    const { rerender, unmount } = render(<Two sync />);
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('88px');
    rerender(<Two sync={false} />);
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('56px');
    unmount();
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('');
  });

  it('reports a new height when its children grow, and nothing when the height is unchanged', () => {
    const heights = { bar: 56 };
    stubBoxes({}, heights);
    const onHeightChange = vi.fn();
    function Bar({ text }: { text: string }): React.JSX.Element {
      return <Page><FixedLayer dataTestId="bar" onHeightChange={onHeightChange}>{text}</FixedLayer></Page>;
    }
    const { rerender } = render(<Bar text="Desfazer" />);
    rerender(<Bar text="Desfazer" />);
    expect(onHeightChange).toHaveBeenCalledTimes(1);
    heights.bar = 96;
    rerender(<Bar text="Desfazer · 2 pratos marcados prontos" />);
    expect(onHeightChange).toHaveBeenLastCalledWith(96);
    expect(rootVar(FIXED_LAYER_ROOM_VAR.bottom)).toBe('96px');
  });

  it('is a named region only when it has a label', () => {
    const { rerender } = render(<Page><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Page>);
    expect(screen.getByTestId('bar').getAttribute('role')).toBeNull();
    rerender(<Page><FixedLayer dataTestId="bar" label="Desfazer o último pronto">Desfazer</FixedLayer></Page>);
    expect(screen.getByRole('region', { name: 'Desfazer o último pronto' })).toBe(screen.getByTestId('bar'));
  });
});

// jsdom drops `env()` from a rendered style, so the insets are read off the style the layer is given.
describe('fixedLayerStyle', () => {
  it("pads the bottom edge with the bottom safe-area inset, never the top's", () => {
    const style = fixedLayerStyle({ edge: 'bottom', box: { left: 256, width: 760 }, zIndex: 1100 });
    expect(style).toMatchObject({ position: 'fixed', bottom: 0, left: 256, width: 760, zIndex: 1100 });
    expect(style.paddingBottom).toBe('env(safe-area-inset-bottom, 0px)');
    expect(style.paddingTop).toBeUndefined();
    expect(style.paddingLeft).toBeUndefined();
  });

  it('pads the top edge with the top safe-area inset', () => {
    const style = fixedLayerStyle({ edge: 'top', box: { left: 0, width: 390 }, zIndex: 1100 });
    expect(style.top).toBe(0);
    expect(style.bottom).toBeUndefined();
    expect(style.paddingTop).toBe('env(safe-area-inset-top, 0px)');
  });

  it('spans the screen with both side insets when there is no column', () => {
    expect(fixedLayerStyle({ edge: 'bottom', box: null, zIndex: 1100 })).toMatchObject({
      left: 0,
      right: 0,
      paddingLeft: 'env(safe-area-inset-left, 0px)',
      paddingRight: 'env(safe-area-inset-right, 0px)',
    });
  });
});

describe('fixedLayerRoom', () => {
  it("reads an edge's room as a CSS length that falls back to 0px", () => {
    expect(fixedLayerRoom()).toBe('var(--ui-fixed-layer-bottom, 0px)');
    expect(fixedLayerRoom('top')).toBe('var(--ui-fixed-layer-top, 0px)');
  });
});
