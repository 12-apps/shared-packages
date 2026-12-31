import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_TUTORIAL_COPY } from '../../../pt-BR';
import { Input } from '../../form/Input';
import { Box } from '../../layout/Box';

import { TutorialOverlay } from './TutorialOverlay';

async function mount(initialStep: number, requiresAction: boolean) {
  const onNavigate = vi.fn();
  const onComplete = vi.fn();
  const onSkip = vi.fn();
  const steps = ['First', 'Last'].map(id => ({
    id, title: id, content: id + ' body', target: '[data-testid="anchor"]', requiresAction,
  }));
  render(
    <Box dataTestId="anchor">
      <Input label="Name" />
      <TutorialOverlay copy={PT_BR_TUTORIAL_COPY} steps={steps} initialStep={initialStep}
        onNavigate={onNavigate} onComplete={onComplete} onSkip={onSkip} animated={false} />
    </Box>,
  );
  const dialog = await screen.findByRole('dialog');
  return { dialog, field: screen.getByRole('textbox'), onNavigate, onComplete, onSkip };
}

describe('tutorial shortcuts', () => {
  it('keeps caret movement in the field without finishing or going back', async () => {
    const { field, onNavigate, onComplete, onSkip } = await mount(1, true);
    fireEvent.keyDown(field, { key: 'ArrowLeft' });
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onSkip).toHaveBeenCalledOnce();
  });

  it('does not bypass the disabled next action from the dialog', async () => {
    const { dialog, onNavigate } = await mount(0, true);
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('respects input composition and keeps ordinary reading navigation', async () => {
    const { dialog, onNavigate } = await mount(0, false);
    fireEvent.keyDown(dialog, { key: 'ArrowRight', isComposing: true });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(onNavigate).toHaveBeenCalledWith(1);
  });
});
