import { render } from '@testing-library/react';
import { describe, it, vi } from 'vitest';

import { ActConfirm } from '../act-confirm';
import { ElsewhereForm } from '../elsewhere-form';
import { ELSEWHERE_REFERENCE_MAX } from '../flow-moves';
import { expectFullFieldRefuses } from './full-field';
import { CONFIRM, ELSEWHERE, tenderName } from './screen-copy';

describe('a field that holds all it may, on native', () => {
  it('the reason keeps its text and refuses one more letter', async () => {
    render(<ActConfirm title="Refund the card" copy={CONFIRM} onSend={vi.fn()} onDone={vi.fn()} onBack={vi.fn()} />);
    await expectFullFieldRefuses('terminal-act-reason', 200);
  });

  it('the reference keeps its text and refuses one more letter', async () => {
    render(<ElsewhereForm via="OTHER_MACHINE" preselected="DEBIT" money="$46.00" methodName={tenderName} copy={ELSEWHERE} onConfirm={vi.fn()} onBack={vi.fn()} />);
    await expectFullFieldRefuses('terminal-elsewhere-reference', ELSEWHERE_REFERENCE_MAX);
  });
});
