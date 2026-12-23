import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { configuredCardStyle, SectionOnboarding, stepsTrackWidth, summaryLineStyle, summaryTitleStyle } from './SectionOnboarding.native';
import { summaryDirection } from './SectionOnboarding.metrics';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web, so `testID` is `data-testid` and a
 * `dataSet` entry is a `data-*` attribute: the same ids and the same
 * `data-status` the shared stories assert on the web.
 */
const theme = createUiTheme();
const STEPS = [
  { id: 'connect', label: 'Conectar conta' },
  { id: 'homolog', label: 'Homologar' },
  { id: 'activate', label: 'Ativar vendas' },
];
const LABELS = { startLabel: 'Começar', editLabel: 'Editar', collapseLabel: 'Fechar' };
const Form = (): React.JSX.Element => <RNText testID="mock-form-field">Token</RNText>;

describe('SectionOnboarding (native)', () => {
  it('draws the unconfigured hero with the step preview and the caller’s call to action', async () => {
    const onClick = vi.fn();
    render(<SectionOnboarding {...LABELS} status="unconfigured" title="Receba pagamentos" steps={STEPS} primaryAction={{ label: 'Começar configuração', onClick }} />);
    expect(screen.getByTestId('section-onboarding')).toHaveAttribute('data-status', 'unconfigured');
    expect(screen.getByRole('heading', { name: 'Receba pagamentos' })).toBeInTheDocument();
    expect(screen.getByTestId('section-onboarding-steps')).toBeInTheDocument();
    expect(screen.getByTestId('section-onboarding-hero')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Começar configuração' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('mock-form-field')).toBeNull());
  });

  it('reveals the form in place from the built-in start, as `started`', async () => {
    render(
      <SectionOnboarding {...LABELS} status="unconfigured" title="Receba pagamentos" steps={STEPS}>
        <Form />
      </SectionOnboarding>,
    );
    await waitFor(() => expect(screen.queryByTestId('mock-form-field')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(screen.getByTestId('section-onboarding')).toHaveAttribute('data-status', 'started');
    expect(screen.getByTestId('section-onboarding-content')).toContainElement(screen.getByTestId('mock-form-field'));
  });

  it('offers no start without children or a primary action, and no steps when none are given', async () => {
    render(<SectionOnboarding {...LABELS} status="unconfigured" title="Integração com IA" />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId('section-onboarding-steps')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Integração com IA' })).toBeInTheDocument();
  });

  it('shows the live steps and the form in progress, the active step current', () => {
    render(
      <SectionOnboarding {...LABELS} status="in-progress" title="t" steps={STEPS} activeStepId="homolog" completedStepIds={['connect']}>
        <Form />
      </SectionOnboarding>,
    );
    expect(screen.getByTestId('section-onboarding')).toHaveAttribute('data-status', 'in-progress');
    expect(screen.getByTestId('mock-form-field')).toBeInTheDocument();
    const steps = screen.getByTestId('section-onboarding-steps');
    expect(steps.querySelector('[aria-current="step"]')).toHaveAttribute('aria-label', expect.stringContaining('Homologar'));
  });

  it('stretches the steps across the section, as the web does, and still scrolls a long run sideways', () => {
    render(<SectionOnboarding {...LABELS} status="in-progress" title="t" steps={STEPS} activeStepId="homolog" />);
    const steps = screen.getByTestId('section-onboarding-steps');
    // The stepper fills its track, the track grows to the scroller's content, and that content to the scroller.
    const track = steps.parentElement as HTMLElement;
    const content = track.parentElement as HTMLElement;
    expect(getComputedStyle(track).alignItems).toBe('stretch');
    expect(getComputedStyle(steps).alignSelf).not.toBe('flex-start');
    expect(track.style.flexGrow).toBe('1');
    expect(content.style.flexGrow).toBe('1');
    expect(getComputedStyle(content).flexDirection).toBe('row');
  });

  it('fits three steps in the 288px scroller at 320, and scrolls eight', () => {
    // A horizontal scroller lays its row out at max-content, so the labels never wrap: the track takes the scroller's width.
    expect(stepsTrackWidth(3, 288)).toBe(288);
    expect(stepsTrackWidth(3, 1248)).toBe(1248);
    // Eight steps cannot fit their 56px minimum and connectors in 288: the track keeps that floor and the row scrolls.
    expect(stepsTrackWidth(8, 288)).toBe(8 * 56 + 7 * 24);
    expect(stepsTrackWidth(8, 288)).toBeGreaterThan(288);
  });

  it('keeps the configured form behind the toggle, unmounted while closed', async () => {
    render(
      <SectionOnboarding {...LABELS} status="configured" title="PagBank" configuredTitle="PagBank conectado" configuredSummary="Ativo">
        <Form />
      </SectionOnboarding>,
    );
    expect(screen.getByTestId('section-onboarding')).toHaveAttribute('data-status', 'configured');
    expect(screen.getByRole('heading', { level: 3, name: 'PagBank conectado' })).toBeInTheDocument();
    expect(screen.getByText('Ativo')).toBeInTheDocument();
    const toggle = screen.getByTestId('section-onboarding-edit-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Editar');
    await waitFor(() => expect(screen.queryByTestId('mock-form-field')).toBeNull());
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Fechar');
    expect(screen.getByTestId('section-onboarding-content')).toContainElement(screen.getByTestId('mock-form-field'));
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByTestId('mock-form-field')).toBeNull());
  });

  it('starts expanded with defaultExpanded, and has no toggle without children', async () => {
    const { rerender } = render(
      <SectionOnboarding {...LABELS} status="configured" title="PagBank" defaultExpanded>
        <Form />
      </SectionOnboarding>,
    );
    expect(screen.getByTestId('mock-form-field')).toBeInTheDocument();
    expect(screen.getByTestId('section-onboarding-edit-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'PagBank' })).toBeInTheDocument();
    rerender(<SectionOnboarding {...LABELS} status="configured" title="PagBank" configuredSummary={<RNText>Ativo</RNText>} />);
    await waitFor(() => expect(screen.queryByTestId('section-onboarding-edit-toggle')).toBeNull());
    expect(screen.getByTestId('section-onboarding-summary')).toBeInTheDocument();
  });

  it('names every part after either spelling of the test id', () => {
    render(
      <>
        <SectionOnboarding {...LABELS} status="configured" title="a" dataTestId="a" defaultExpanded>
          <Form />
        </SectionOnboarding>
        <SectionOnboarding {...LABELS} status="unconfigured" title="b" testID="b" steps={STEPS} />
      </>,
    );
    for (const id of ['a', 'a-summary', 'a-edit-toggle', 'a-content', 'b', 'b-steps', 'b-hero']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });

  it('reads the web’s numbers: a 1px divider card, subtitle1 medium, body2 muted, a row from sm up', () => {
    expect(configuredCardStyle(theme)).toMatchObject({ padding: 16, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.palette.divider });
    expect(summaryTitleStyle(theme)).toMatchObject({ fontSize: 16, fontWeight: '500', color: theme.palette.text.primary });
    expect(summaryLineStyle(theme)).toMatchObject({ fontSize: 14, color: theme.palette.text.secondary });
    expect(summaryDirection(599, theme.breakpoints.sm)).toBe('column');
    expect(summaryDirection(600, theme.breakpoints.sm)).toBe('row');
  });
});
