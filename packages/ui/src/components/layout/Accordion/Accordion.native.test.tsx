import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { accordionLook, iconInk, summaryLook } from './Accordion.look.native';
import { ACCORDION_ELEVATION } from './Accordion.metrics';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from './index.native';
import type { AccordionProps, AccordionSummaryProps } from './index.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** Rendered through react-native-web, so `testID` is `data-testid` and a style is what the browser paints. */
const theme = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });

const rest = { expanded: false, pressed: false, disabled: false };

const panel = (props: Partial<AccordionProps> = {}, summary: Partial<AccordionSummaryProps> = {}) => (
  <Accordion {...props}>
    <AccordionSummary {...summary}>Entrega</AccordionSummary>
    <AccordionDetails>De segunda a sábado</AccordionDetails>
    <AccordionActions>Ajuda</AccordionActions>
  </Accordion>
);

const header = () => screen.getByRole('button', { name: 'Entrega' });
const body = () => screen.getByText('De segunda a sábado');
const icon = () => screen.getByTestId('accordion-icon').querySelector('svg');

describe('Accordion (native) state', () => {
  it('starts collapsed with its content mounted and hidden, and opens and closes on a press', async () => {
    const onChange = vi.fn();
    render(panel({ onChange }));
    expect(header()).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(body()).not.toBeVisible());
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());

    fireEvent.click(header());
    expect(header()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region')).toContainElement(body());
    expect(screen.getByRole('region')).toContainElement(screen.getByTestId('accordion-actions'));
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), true);

    fireEvent.click(header());
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
    expect(onChange).toHaveBeenLastCalledWith(expect.anything(), false);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('starts open under defaultExpanded', () => {
    render(panel({ defaultExpanded: true }));
    expect(header()).toHaveAttribute('aria-expanded', 'true');
  });

  it('only asks, when controlled, and follows the caller', () => {
    const onChange = vi.fn();
    const { rerender } = render(panel({ expanded: false, onChange }));
    fireEvent.click(header());
    expect(onChange).toHaveBeenCalledWith(expect.anything(), true);
    expect(header()).toHaveAttribute('aria-expanded', 'false');
    rerender(panel({ expanded: true, onChange }));
    expect(header()).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    ['the accordion', { disabled: true }, {}],
    ['the summary', {}, { disabled: true }],
  ])('does not open when %s is disabled', (_name, props, summary) => {
    const onChange = vi.fn();
    render(panel({ ...props, onChange }, summary));
    expect(header()).toHaveAttribute('aria-disabled', 'true');
    expect(header()).toHaveStyle({ opacity: '0.38' });
    fireEvent.click(header());
    expect(onChange).not.toHaveBeenCalled();
    expect(header()).toHaveAttribute('aria-expanded', 'false');
  });

  it("names the region by the summary's id and aria-controls", () => {
    render(panel({ defaultExpanded: true }, { id: 'entrega', 'aria-controls': 'entrega-corpo' }));
    expect(screen.getByRole('region', { name: 'Entrega' })).toHaveAttribute('id', 'entrega-corpo');
    expect(header()).toHaveAttribute('aria-controls', 'entrega-corpo');
  });

  it("keeps the parts under their default ids and under the caller's", () => {
    render(panel({ defaultExpanded: true }));
    for (const id of ['accordion', 'accordion-summary', 'accordion-details', 'accordion-actions']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    render(panel({ testID: 'mine' }, { 'data-testid': 'my-summary' }));
    expect(screen.getByTestId('mine')).toContainElement(screen.getByTestId('my-summary'));
  });
});

describe('AccordionSummary (native)', () => {
  it('draws no icon for null, and inks a house icon but not one with its own colour', async () => {
    const { rerender } = render(panel({}, { expandIcon: null }));
    await waitFor(() => expect(screen.queryByTestId('accordion-icon')).toBeNull());
    rerender(panel({}, { expandIcon: <Icon name="Add" /> }));
    expect(icon()).toHaveAttribute('fill', theme.palette.text.secondary);
    rerender(panel({ expanded: true }));
    expect(icon()).toHaveAttribute('fill', theme.palette.primary.main);
    rerender(panel({}, { expandIcon: <Icon name="Add" color="#123456" /> }));
    expect(icon()).toHaveAttribute('fill', '#123456');
  });

  it("turns the icon over as it opens, and calls the caller's own onPress too", async () => {
    const onPress = vi.fn();
    render(panel({}, { onPress }));
    expect(screen.getByTestId('accordion-icon')).toHaveStyle({ transform: 'rotate(0deg)' });
    fireEvent.click(header());
    expect(onPress).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('accordion-icon')).toHaveStyle({ transform: 'rotate(180deg)' }));
  });

  /** jsdom does not work out `:focus-visible` from the pointer: the browser's verdict is supplied. */
  const focusAs = (visible: boolean) => {
    vi.spyOn(header(), 'matches').mockImplementation((selector) => visible && selector === ':focus-visible');
    fireEvent.focusIn(header());
  };

  it('shows the focus ring for a keyboard focus and drops it on blur', () => {
    render(panel());
    focusAs(true);
    expect(header()).toHaveStyle({ outlineWidth: '2px', outlineStyle: 'solid' });
    fireEvent.focusOut(header());
    expect(header()).not.toHaveStyle({ outlineWidth: '2px' });
  });

  it('shows no ring for the focus a press brings', () => {
    const onFocus = vi.fn();
    render(panel({}, { onFocus }));
    focusAs(false);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(header()).not.toHaveStyle({ outlineWidth: '2px' });
  });

  it('paints the panel while the summary is held', async () => {
    render(panel({ variant: 'bordered' }));
    const held = { borderTopColor: theme.palette.primary.main };
    fireEvent.mouseDown(header());
    await waitFor(() => expect(screen.getByTestId('accordion')).toHaveStyle(held));
    fireEvent.mouseUp(header());
    await waitFor(() => expect(screen.getByTestId('accordion')).not.toHaveStyle(held));
  });

  it('lets a lone string wrap: it may shrink, in a column', () => {
    render(panel());
    expect(screen.getByText('Entrega')).toHaveStyle({ flexShrink: '1' });
    expect(screen.getByText('Entrega').parentElement).toHaveStyle({ flexDirection: 'column', minWidth: '0px' });
  });
});

describe('AccordionActions (native)', () => {
  it('spaces its children by 8 unless told not to', () => {
    const { rerender } = render(<AccordionActions>a</AccordionActions>);
    expect(screen.getByTestId('accordion-actions')).toHaveStyle({ gap: '8px' });
    rerender(<AccordionActions disableSpacing>a</AccordionActions>);
    expect(screen.getByTestId('accordion-actions')).not.toHaveStyle({ gap: '8px' });
  });
});

describe('accordionLook', () => {
  const { primary, background, divider, action } = theme.palette;

  it('gives each variant its ground, line, corner and shadow', () => {
    expect(accordionLook(theme, 'default', rest)).toMatchObject({ backgroundColor: background.paper, borderRadius: 4, boxShadow: ACCORDION_ELEVATION[1] });
    expect(accordionLook(theme, 'glass', rest)).toMatchObject({ backgroundColor: alpha(background.paper, 0.08), borderColor: alpha(primary.main, 0.15), borderRadius: 12 });
    expect(accordionLook(theme, 'bordered', rest)).toMatchObject({ borderColor: divider, borderWidth: 1, borderRadius: 8, marginBottom: 8 });
    expect(accordionLook(theme, 'separated', rest)).toMatchObject({ borderRadius: 12, marginBottom: 16, boxShadow: ACCORDION_ELEVATION[2] });
  });

  it('lays the open state over the pressed one, and the disabled ground over both', () => {
    const open = { ...rest, expanded: true, pressed: true };
    expect(accordionLook(theme, 'separated', { ...rest, pressed: true }).boxShadow).toBe(ACCORDION_ELEVATION[4]);
    expect(accordionLook(theme, 'separated', open).boxShadow).toBe(ACCORDION_ELEVATION[6]);
    expect(accordionLook(theme, 'glass', open).backgroundColor).toBe(alpha(background.paper, 0.15));
    expect(accordionLook(theme, 'glass', { ...open, disabled: true }).backgroundColor).toBe(action.disabledBackground);
  });

  it("grows the open header to MUI's 64 and reads the dark palette", () => {
    expect(summaryLook(theme, { ...rest, focusVisible: false }).minHeight).toBe(56);
    expect(summaryLook(theme, { ...rest, expanded: true, focusVisible: false }).minHeight).toBe(64);
    expect(iconInk(dark, rest)).toBe(dark.palette.text.secondary);
    render(<UiProvider theme={dark}>{panel()}</UiProvider>);
    expect(screen.getByText('Entrega')).toHaveStyle({ color: dark.palette.text.primary });
  });
});
