/**
 * ONE SUBMIT AT A TIME, from the submit button, any `Button type="submit"` and
 * the keyboard, and a submit button that says what it waits for.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pressTwice, settle } from './__tests__/drive-form';
import { layFieldsOut } from './__tests__/lay-fields-out';
import { FormContainer, FormErrorSnackbar, SubmitButton, TextField, useFormContext, useFormHold } from './index.native';
import type { FormSubmitHelpers, SubmitButtonProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../Button/index.native';
import { FormMessage } from '../Form/index.native';

type OnSubmit = (values: Record<string, string>, helpers: FormSubmitHelpers) => void | Promise<void>;
const filled = (value: unknown): string | undefined => (String(value ?? '') === '' ? 'Informe o nome' : undefined);
const form = (onSubmit: OnSubmit, inside: React.ReactNode, props: { required?: boolean; name?: string } = {}): React.JSX.Element => (
  <UiProvider>
    <FormContainer<Record<string, string>> initialValues={{ name: props.name ?? '' }} schema={props.required ? { name: [filled] } : undefined} onSubmit={onSubmit}>
      <TextField name="name" label="Nome" />
      {inside}
    </FormContainer>
  </UiProvider>
);
const button = (): HTMLElement => screen.getByTestId('total-form-submit');
const field = (): HTMLElement => screen.getByTestId('total-form-field-name');

/** An `onSubmit` that runs until it is told to end. */
function pending(): { onSubmit: ReturnType<typeof vi.fn<OnSubmit>>; end: () => Promise<void> } {
  const answers: (() => void)[] = [];
  const onSubmit = vi.fn<OnSubmit>(() => new Promise<void>((resolve) => answers.push(resolve)));
  const end = async (): Promise<void> => {
    answers.shift()?.();
    await settle();
  };
  return { onSubmit, end };
}

beforeEach(() => layFieldsOut());
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a form sends once (native)', () => {
  it('for a double press, before the button could be drawn off', async () => {
    const { onSubmit, end } = pending();
    render(form(onSubmit, <SubmitButton>Enviar</SubmitButton>));
    pressTwice(button());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await end();
    fireEvent.click(button());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    await end();
  });

  it('for a key pressed while it is being sent', async () => {
    const { onSubmit, end } = pending();
    render(form(onSubmit, null));
    fireEvent.keyDown(field(), { key: 'Enter' });
    await settle();
    fireEvent.keyDown(field(), { key: 'Enter' });
    await settle();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await end();
  });

  it('and from any Button type="submit" inside it', async () => {
    const onSubmit = vi.fn();
    render(form(onSubmit, <><Button type="submit" dataTestId="save">Salvar</Button><Button dataTestId="other">Limpar</Button></>, { name: 'Ana' }));
    fireEvent.click(screen.getByTestId('other'));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('save'));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Ana' }, expect.anything());
    await settle();
  });

  it('the values typed just before the press', async () => {
    const onSubmit = vi.fn();
    render(form(onSubmit, <SubmitButton>Enviar</SubmitButton>));
    fireEvent.change(field(), { target: { value: 'Ana' } });
    fireEvent.click(button());
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ana' }, expect.anything());
    await settle();
  });
});

describe('a rejected onSubmit (native)', () => {
  const rejections: unknown[] = [];
  let listeners: NodeJS.UnhandledRejectionListener[] = [];
  const keep = (reason: unknown): void => void rejections.push(reason);

  // The rejection is the app's to answer, as on the web: here it is only kept.
  beforeEach(() => {
    rejections.length = 0;
    listeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', keep);
  });
  afterEach(() => {
    process.off('unhandledRejection', keep);
    listeners.forEach((listener) => process.on('unhandledRejection', listener));
  });

  it('frees the button, and the next press sends again', async () => {
    const onSubmit = vi.fn<OnSubmit>().mockRejectedValueOnce(new Error('sem rede'));
    render(form(onSubmit, <SubmitButton>Enviar</SubmitButton>));
    fireEvent.click(button());
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(button()).not.toHaveAttribute('aria-disabled', 'true'));
    // react-native-web gives the button its new press handler in an effect AFTER the attribute is gone.
    await settle();
    fireEvent.click(button());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(rejections).toEqual([new Error('sem rede')]));
  });
});

describe('SubmitButton (native)', () => {
  const alone = (props: Partial<SubmitButtonProps> = {}, onSubmit: OnSubmit = vi.fn()): React.JSX.Element => form(onSubmit, <SubmitButton {...props}>Enviar</SubmitButton>);

  it('is busy and off while the form is sent', async () => {
    const { onSubmit, end } = pending();
    render(alone({}, onSubmit));
    expect(button()).not.toHaveAttribute('aria-busy', 'true');
    fireEvent.click(button());
    expect(button()).toHaveAttribute('aria-busy', 'true');
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    await end();
    expect(button()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it.each([{ disabled: true }, { progress: { label: 'Enviando 2 de 5', fraction: 0.4 } }])('sends nothing with %o', (props) => {
    const onSubmit = vi.fn();
    render(alone(props, onSubmit));
    fireEvent.click(button());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button()).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows the progress it is given', () => {
    render(alone({ progress: { label: 'Enviando 2 de 5', fraction: 0.4 } }));
    expect(button()).toHaveTextContent('Enviando 2 de 5');
  });

  it('is held by an upload, and the form says it is busy', () => {
    function Upload(): React.JSX.Element {
      useFormHold('photo', true);
      return <Text>foto</Text>;
    }
    const onSubmit = vi.fn();
    render(form(onSubmit, <><Upload /><SubmitButton>Enviar</SubmitButton></>));
    fireEvent.click(button());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('total-form')).toHaveAttribute('aria-busy', 'true');
  });

  it('is described by what describedBy names', () => {
    render(form(vi.fn(), <><SubmitButton describedBy="why" disabled>Enviar</SubmitButton><FormMessage id="why">Falta o nome</FormMessage></>));
    expect(button()).toHaveAttribute('aria-describedby', 'why');
  });

  it('wraps a label too long for its line', () => {
    render(form(vi.fn(), <SubmitButton>Salvar o cadastro completo do fornecedor e voltar para a lista</SubmitButton>));
    const label = screen.getByText(/Salvar o cadastro/);
    expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
  });
});

describe('FormErrorSnackbar (native)', () => {
  const said = vi.fn();
  beforeEach(() => {
    said.mockReset();
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: said });
  });
  afterEach(() => {
    Reflect.deleteProperty(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  });
  const snackbar = (): HTMLElement | null => screen.queryByTestId('total-form-error-snackbar');

  it('appears with a refused submit, says its message once, and leaves with the error', async () => {
    render(form(vi.fn(), <><FormErrorSnackbar message="Corrija os campos" /><SubmitButton>Enviar</SubmitButton></>, { required: true }));
    expect(snackbar()).toBeNull();
    fireEvent.click(button());
    expect(snackbar()).toHaveTextContent('Corrija os campos');
    expect(screen.getAllByRole('button')).toEqual([button()]);
    await settle();
    expect(said).toHaveBeenCalledExactlyOnceWith('Corrija os campos', { queue: false });
    fireEvent.change(field(), { target: { value: 'Ana' } });
    expect(snackbar()).toBeNull();
  });

  it('stays away with show={false}, and has a message of its own', async () => {
    const both = (show?: boolean): React.JSX.Element => form(vi.fn(), <><FormErrorSnackbar show={show} /><SubmitButton>Enviar</SubmitButton></>, { required: true });
    const { rerender } = render(both(false));
    fireEvent.click(button());
    await settle();
    expect(snackbar()).toBeNull();
    rerender(both());
    expect(snackbar()).toHaveTextContent(/\w/);
  });
});

describe('a form in steps (native)', () => {
  function Steps(): React.JSX.Element {
    const [step, setStep] = React.useState(1);
    const { values } = useFormContext();
    return (
      <>
        <Text testID="kept">{Object.values(values).join(' ')}</Text>
        {step === 1 ? <TextField name="city" /> : <TextField name="street" />}
        <Button dataTestId="step" onClick={() => setStep(3 - step)}>Seguinte</Button>
      </>
    );
  }

  it('keeps what a step held, and Enter goes on inside the step on screen', async () => {
    const onSubmit = vi.fn();
    render(form(onSubmit, <Steps />, { name: 'Ana' }));
    fireEvent.change(screen.getByTestId('total-form-field-city'), { target: { value: 'Santos' } });
    fireEvent.click(screen.getByTestId('step'));
    expect(screen.getByTestId('kept')).toHaveTextContent('Ana Santos');
    fireEvent.keyDown(field(), { key: 'Enter' });
    await waitFor(() => expect(screen.getByTestId('total-form-field-street')).toHaveFocus());
    fireEvent.keyDown(screen.getByTestId('total-form-field-street'), { key: 'Enter' });
    await settle();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Ana', city: 'Santos' }, expect.anything());
  });
});
