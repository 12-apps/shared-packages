import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UploadButton, type PickedFile, type PickFiles, type UploadButtonProps } from './index.native';
import { UPLOAD_DROPZONE } from './UploadButton.metrics';
import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { hexToRgb } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { wordRatio } from '../__tests__/word-ratio';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const MB = 1024 * 1024;
const PHOTO: PickedFile = { uri: 'file:///photo.jpg', name: 'photo.jpg', type: 'image/jpeg', size: 1024 };
const file = (name: string, over: Partial<PickedFile> = {}): PickedFile => ({ ...PHOTO, uri: `file:///${name}`, name, ...over });

/** A promise settled by hand, so nothing here waits on a clock. */
function deferred<T>() {
  const held: { resolve?: (value: T) => void; reject?: (reason: unknown) => void } = {};
  const promise = new Promise<T>((resolve, reject) => {
    held.resolve = resolve;
    held.reject = reject;
  });
  return { promise, resolve: (value: T) => held.resolve?.(value), reject: (reason: unknown) => held.reject?.(reason) };
}

const picks = (...files: PickedFile[]) => vi.fn<PickFiles>(async () => files);
const button = () => screen.getByRole('button');
/** Press, and let the picker's answer land. */
const press = async () => {
  await act(async () => void fireEvent.click(button()));
};
const settle = async (run: () => void) => {
  await act(async () => run());
};
/** Focus through the prototype inside `act`: the flakiness lint flags `.focus()` (as Tabs' and SectionNav's tests do). */
const focusButton = async () => {
  await act(async () => HTMLElement.prototype.focus.call(button()));
};
const tick = async (ms: number) => {
  await act(async () => void vi.advanceTimersByTime(ms));
};

function setup(over: Partial<UploadButtonProps> = {}) {
  const props = { copy: COPY, onSelect: vi.fn(), pickFiles: picks(PHOTO), ...over };
  return { ...render(<UploadButton {...props} />), props };
}

interface GoesProps {
  how: 'disabled' | 'removed';
  picker: ReturnType<typeof deferred<PickedFile[]>>;
  turn: { off?: () => void };
  onSelect: UploadButtonProps['onSelect'];
}

/** A button whose picker answers in the commit that disables or removes it. */
function GoesInOneCommit({ how, picker, turn, onSelect }: GoesProps) {
  const [off, setOff] = React.useState(false);
  React.useLayoutEffect(() => {
    turn.off = () => setOff(true);
    if (!off) return;
    picker.resolve([PHOTO]);
    // React's scheduler reads this clock: past its frame, it leaves the passive effects for a later turn.
    vi.advanceTimersByTime(50);
  }, [off, picker, turn]);
  if (off && how === 'removed') return null;
  return <UploadButton copy={COPY} onSelect={onSelect} pickFiles={() => picker.promise} disabled={off} />;
}

interface HiddenProps extends Partial<UploadButtonProps> {
  /** Filled in with what the test does to the host. */
  host: { hide?: () => void; show?: () => void; remove?: () => void; disable?: () => void };
}

/** A button whose own boundary can suspend again: React hides it, still mounted, behind the fallback. */
function InBoundary({ host, ...props }: HiddenProps) {
  const [stage, setStage] = React.useState({ hidden: false, gone: false, disabled: false });
  const [preview] = React.useState(() => {
    const loaded = deferred<{ default: () => React.JSX.Element }>();
    return { Preview: React.lazy(() => loaded.promise), show: () => loaded.resolve({ default: () => <i>preview</i> }) };
  });
  Object.assign(host, {
    hide: () => setStage((now) => ({ ...now, hidden: true })),
    show: preview.show,
    remove: () => setStage((now) => ({ ...now, gone: true })),
    disable: () => setStage((now) => ({ ...now, disabled: true })),
  });
  if (stage.gone) return null;
  return (
    <React.Suspense fallback={<i>loading</i>}>
      <UploadButton copy={COPY} onSelect={vi.fn()} pickFiles={picks(PHOTO)} disabled={stage.disabled} {...props} />
      {stage.hidden ? <preview.Preview /> : null}
    </React.Suspense>
  );
}

// A test that ends in `waitFor` goes back to the real clock first: it polls that one.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('UploadButton (native): asking the host for files', () => {
  it('asks for what its props say and hands the picked file over', async () => {
    const pickFiles = picks(PHOTO);
    const { props } = setup({ pickFiles, accept: 'image/*', capture: 'environment' });
    await press();
    expect(pickFiles).toHaveBeenCalledExactlyOnceWith({ accept: 'image/*', multiple: false, capture: 'environment' });
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(PHOTO);
  });

  it('opens one picker for a double tap, and another once it closed', async () => {
    const answer = deferred<PickedFile[]>();
    const pickFiles = vi.fn<PickFiles>(() => answer.promise);
    setup({ pickFiles });
    await press();
    await press();
    expect(pickFiles).toHaveBeenCalledTimes(1);
    await settle(() => answer.resolve([]));
    await press();
    expect(pickFiles).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty list', []],
  ])('a cancel (%s) changes nothing, an error already there included', async (_name, nothing) => {
    const pickFiles = vi.fn<PickFiles>().mockRejectedValueOnce(new Error('Sem permissão')).mockResolvedValue(nothing);
    const { props } = setup({ pickFiles });
    await press();
    await press();
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem permissão');
  });

  it.each([
    ['an Error says its message', () => Promise.reject(new Error('Sem permissão para as fotos')), 'Sem permissão para as fotos'],
    ['anything else says the pack’s words', () => Promise.reject({ code: 'E_PICKER' }), COPY.uploadFailed],
    [
      'a synchronous throw is caught too',
      () => {
        throw new Error('Sem câmera');
      },
      'Sem câmera',
    ],
  ])('a picker that refuses: %s, and the button works again', async (_name, refuse, words) => {
    const pickFiles = vi.fn<PickFiles>().mockImplementationOnce(refuse as PickFiles).mockResolvedValue([PHOTO]);
    const { props } = setup({ pickFiles });
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent(words);
    await press();
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(PHOTO);
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('says so, instead of doing nothing, when an untyped caller passes no picker', async () => {
    setup({ pickFiles: undefined });
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.uploadFailed);
  });

  // The browser itself turns Enter on a <button> into a press; the native stories do it in a real one.
  it('the drop area is a button the keyboard reaches, and shows the focus', async () => {
    setup({ variant: 'dropzone' });
    expect(button().tagName).toBe('BUTTON');
    expect(button()).toHaveStyle({ outlineWidth: '0px' });
    await focusButton();
    vi.useRealTimers();
    await waitFor(() => expect(button()).toHaveFocus());
    expect(button()).toHaveStyle({ outlineWidth: '2px' });
  });

  it.each(['default', 'dropzone'] as const)('%s: disabled opens nothing', async (variant) => {
    const pickFiles = picks(PHOTO);
    setup({ pickFiles, variant, disabled: true });
    await press();
    expect(pickFiles).not.toHaveBeenCalled();
    expect(button()).toBeDisabled();
  });

  it('drops the answer when it was disabled while the picker was open, then picks again', async () => {
    const first = deferred<PickedFile[]>();
    const pickFiles = vi.fn<PickFiles>().mockReturnValueOnce(first.promise).mockResolvedValue([PHOTO]);
    const { props, rerender } = setup({ pickFiles });
    await press();
    rerender(<UploadButton {...props} disabled />);
    await settle(() => first.resolve([file('late.jpg')]));
    expect(props.onSelect).not.toHaveBeenCalled();
    rerender(<UploadButton {...props} />);
    await press();
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(PHOTO);
  });

  it('drops the answer when it went away while the picker was open', async () => {
    const answer = deferred<PickedFile[]>();
    const { props, unmount } = setup({ pickFiles: () => answer.promise });
    await press();
    unmount();
    await settle(() => answer.resolve([PHOTO]));
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it.each(['disabled', 'removed'] as const)('drops an answer that lands in the very commit that %s it', async (how) => {
    const picker = deferred<PickedFile[]>();
    const onSelect = vi.fn();
    const turn: { off?: () => void } = {};
    render(<GoesInOneCommit how={how} picker={picker} turn={turn} onSelect={onSelect} />);
    await press();
    // Outside `act`, which would run the passive effects before the answer.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    turn.off?.();
    await picker.promise;
    vi.unstubAllGlobals();
    await settle(() => undefined);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('calls the callbacks of the moment the answer arrives', async () => {
    const answer = deferred<PickedFile[]>();
    const { props, rerender } = setup({ pickFiles: () => answer.promise });
    const newer = vi.fn();
    await press();
    rerender(<UploadButton {...props} onSelect={newer} />);
    await settle(() => answer.resolve([PHOTO]));
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(newer).toHaveBeenCalledExactlyOnceWith(PHOTO);
  });
});

describe('UploadButton (native): what a file must pass', () => {
  it('refuses a file over the limit and takes one at it', async () => {
    const pickFiles = vi
      .fn<PickFiles>()
      .mockResolvedValueOnce([file('big.jpg', { size: 2 * MB + 1 })])
      .mockResolvedValue([file('fits.jpg', { size: 2 * MB })]);
    const { props } = setup({ pickFiles, maxSizeMB: 2 });
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.fileTooLarge(2));
    expect(props.onSelect).not.toHaveBeenCalled();
    await press();
    expect(props.onSelect).toHaveBeenCalledTimes(1);
  });

  it('cannot judge an unknown size: `validate` gets the file', async () => {
    const unknown = file('cloud.jpg', { size: undefined });
    const validate = vi.fn(() => null);
    const { props } = setup({ pickFiles: picks(unknown), maxSizeMB: 1, validate });
    await press();
    expect(validate).toHaveBeenCalledWith(unknown);
    expect(props.onSelect).toHaveBeenCalledWith(unknown);
  });

  it('refuses a wrong type the picker let through', async () => {
    const validate = (picked: PickedFile) => (picked.type?.startsWith('image/') ? null : 'Escolha uma imagem.');
    const { props } = setup({ pickFiles: picks(file('a.pdf', { type: 'application/pdf' })), accept: 'image/*', validate });
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha uma imagem.');
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('several files: hands the good ones over together and reports the refused one', async () => {
    const onSelectMany = vi.fn();
    const [a, big, c] = [file('a.jpg'), file('big.jpg', { size: 9 * MB }), file('c.jpg')];
    const pickFiles = picks(a, big, c);
    const { props } = setup({ pickFiles, multiple: true, onSelectMany, maxSizeMB: 5 });
    await press();
    expect(pickFiles).toHaveBeenCalledWith(expect.objectContaining({ multiple: true }));
    expect(onSelectMany).toHaveBeenCalledExactlyOnceWith([a, c]);
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.fileTooLarge(5));
  });
});

describe('UploadButton (native): uploading', () => {
  it('creeps while the upload runs, finishes, and puts the bar away', async () => {
    const upload = deferred<void>();
    const pickFiles = picks(PHOTO);
    setup({ pickFiles, onUpload: () => upload.promise });
    await press();
    expect(button()).toHaveTextContent(COPY.uploading);
    expect(button()).toHaveAttribute('aria-busy', 'true');
    await tick(300);
    expect(screen.getByRole('progressbar', { name: COPY.uploading })).toHaveAttribute('aria-valuenow', '30');
    expect(screen.getByText(COPY.percentUploaded(30))).toBeInTheDocument();
    await tick(5000);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '90');
    await settle(() => upload.resolve());
    expect(button()).toHaveTextContent(COPY.buttonLabel);
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
  });

  // StrictMode runs the mount effect's cleanup once before the first press.
  it('hands the file over and moves the bar under StrictMode', async () => {
    const onSelect = vi.fn();
    render(
      <React.StrictMode>
        <UploadButton
          copy={COPY}
          onSelect={onSelect}
          pickFiles={picks(PHOTO)}
          onUpload={() => deferred<void>().promise}
        />
      </React.StrictMode>,
    );
    await press();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(PHOTO);
    await tick(250);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');
  });

  it('leaves no timer running once an upload is over', async () => {
    const upload = deferred<void>();
    setup({ onUpload: () => upload.promise });
    await press();
    await tick(300);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await settle(() => upload.resolve());
    await tick(1000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['default', 'dropzone'] as const)('%s: keeps the focus and opens nothing meanwhile', async (variant) => {
    const pickFiles = picks(PHOTO);
    setup({ pickFiles, variant, onUpload: () => deferred<void>().promise });
    await focusButton();
    await press();
    vi.useRealTimers();
    await waitFor(() => expect(button()).toHaveFocus());
    expect(button()).toBeEnabled();
    await press();
    expect(pickFiles).toHaveBeenCalledTimes(1);
  });

  it('fades the button while it uploads', () => {
    setup({ uploading: true });
    expect(button()).toHaveStyle({ opacity: String(UPLOAD_DROPZONE.disabledOpacity) });
  });

  it.each(['web', 'android'] as const)('%s: dims the drop area when disabled, never for an upload', (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    const dim = { opacity: String(UPLOAD_DROPZONE.disabledOpacity) };
    const { props, rerender } = setup({ variant: 'dropzone', uploading: true, icon: <i data-testid="glyph" /> });
    const glyph = () => screen.getByTestId('glyph').parentElement;
    expect(button()).toHaveAttribute('aria-busy', 'true');
    expect(glyph()).not.toHaveStyle(dim);
    rerender(<UploadButton {...props} uploading disabled />);
    expect(glyph()).toHaveStyle(dim);
  });

  it.each(['light', 'dark'] as const)('%s: a disabled drop area keeps its words at 4.5:1', (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <UploadButton copy={COPY} label="Trocar imagem" variant="dropzone" disabled onSelect={vi.fn()} pickFiles={picks(PHOTO)} />
      </UiProvider>,
    );
    const { paper, default: ground } = theme.palette.background;
    for (const words of ['Trocar imagem', COPY.dropzoneHint]) {
      for (const page of [paper, ground]) {
        expect(wordRatio(screen.getByText(words), page), `${words} over ${page}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('a failed upload says why, stops its timer and leaves the button usable', async () => {
    const pickFiles = picks(PHOTO);
    setup({ pickFiles, onUpload: () => Promise.reject(new Error('A rede caiu.')) });
    await press();
    expect(screen.getByRole('alert')).toHaveTextContent('A rede caiu.');
    expect(vi.getTimerCount()).toBe(0);
    await press();
    expect(pickFiles).toHaveBeenCalledTimes(2);
  });

  it('sends several one at a time, past one that fails in the middle', async () => {
    const files = [file('a.jpg'), file('b.jpg'), file('c.jpg')];
    const sends = files.map(() => deferred<void>());
    const onUpload = vi.fn((sent: PickedFile) => (sends[files.indexOf(sent)] as (typeof sends)[number]).promise);
    setup({ pickFiles: picks(...files), multiple: true, onSelectMany: vi.fn(), onUpload });
    await press();
    expect(onUpload.mock.calls).toEqual([[files[0]]]);
    await settle(() => sends[0]?.resolve());
    expect(onUpload).toHaveBeenCalledTimes(2);
    await settle(() => sends[1]?.reject(new Error('b.jpg falhou')));
    expect(onUpload).toHaveBeenLastCalledWith(files[2]);
    expect(screen.getByRole('alert')).toHaveTextContent('b.jpg falhou');
    // Neither the first file's put-away nor the second's timer reaches this one's bar.
    await tick(1500);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '90');
    await settle(() => sends[2]?.resolve());
    expect(button()).toHaveTextContent(COPY.buttonLabel);
  });

  it('leaves no timer behind and starts no further file once it is gone', async () => {
    const first = deferred<void>();
    const onUpload = vi.fn(() => first.promise);
    const { unmount } = setup({
      pickFiles: picks(file('a.jpg'), file('b.jpg')),
      multiple: true,
      onSelectMany: vi.fn(),
      onUpload,
    });
    await press();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await settle(() => first.resolve());
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the caller’s own progress and takes no press during it', async () => {
    const pickFiles = picks(PHOTO);
    setup({ pickFiles, uploading: true, progress: 45.4 });
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '45');
    expect(screen.getByText(COPY.percentUploaded(45))).toBeInTheDocument();
    await press();
    expect(pickFiles).not.toHaveBeenCalled();
  });
});

describe('UploadButton (native): hidden by a Suspense boundary above', () => {
  it('sends every file of a selection whose callback hides it', async () => {
    const host: HiddenProps['host'] = {};
    const three = [file('a.jpg'), file('b.jpg'), file('c.jpg')];
    const sent = three.map(() => deferred<void>());
    const onUpload = vi.fn((picked: PickedFile) => sent[three.indexOf(picked)]?.promise ?? Promise.resolve());
    render(
      <InBoundary host={host} multiple pickFiles={picks(...three)} onSelectMany={() => host.hide?.()} onUpload={onUpload} />,
    );
    await press();
    expect(screen.getByText('loading')).toBeInTheDocument();
    await settle(() => sent[0]?.resolve());
    expect(onUpload).toHaveBeenCalledTimes(2);
    await settle(() => host.show?.());
    await tick(300);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
    await settle(() => sent[1]?.resolve());
    await settle(() => sent[2]?.resolve());
    expect(onUpload.mock.calls.map(([picked]) => picked)).toEqual(three);
    expect(button()).toHaveTextContent(COPY.buttonLabel);
  });

  it('hands over an answer that lands while it is hidden, and picks again once shown', async () => {
    const host: HiddenProps['host'] = {};
    const answer = deferred<PickedFile[]>();
    const onSelect = vi.fn();
    const pickFiles = vi.fn<PickFiles>().mockReturnValueOnce(answer.promise).mockResolvedValue([PHOTO]);
    render(<InBoundary host={host} pickFiles={pickFiles} onSelect={onSelect} />);
    await press();
    await settle(() => host.hide?.());
    expect(screen.getByText('loading')).toBeInTheDocument();
    await settle(() => answer.resolve([PHOTO]));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(PHOTO);
    await settle(() => host.show?.());
    await press();
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('removed while hidden: drops the answer', async () => {
    const host: HiddenProps['host'] = {};
    const answer = deferred<PickedFile[]>();
    const onSelect = vi.fn();
    render(<InBoundary host={host} pickFiles={() => answer.promise} onSelect={onSelect} />);
    await press();
    await settle(() => host.hide?.());
    await settle(() => host.remove?.());
    await settle(() => answer.resolve([PHOTO]));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('removed while hidden: starts no further file and leaves no timer', async () => {
    const host: HiddenProps['host'] = {};
    const first = deferred<void>();
    const onUpload = vi.fn(() => first.promise);
    const pickFiles = picks(file('a.jpg'), file('b.jpg'));
    render(
      <InBoundary host={host} multiple pickFiles={pickFiles} onSelectMany={() => host.hide?.()} onUpload={onUpload} />,
    );
    await press();
    await settle(() => host.remove?.());
    await settle(() => first.resolve());
    await tick(3000);
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  // React keeps the new prop from the button until it is shown again, so only from there on can it count.
  it('disabled while hidden: drops an answer that lands once it is shown again', async () => {
    const host: HiddenProps['host'] = {};
    const answer = deferred<PickedFile[]>();
    const onSelect = vi.fn();
    render(<InBoundary host={host} pickFiles={() => answer.promise} onSelect={onSelect} />);
    await press();
    await settle(() => host.hide?.());
    await settle(() => host.disable?.());
    await settle(() => host.show?.());
    expect(button()).toBeDisabled();
    await settle(() => answer.resolve([PHOTO]));
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('UploadButton (native): hidden by React.Activity', () => {
  it('starts no further file while it is hidden, and takes a new selection once shown', async () => {
    const batch = [file('a.jpg'), file('b.jpg'), file('c.jpg')];
    const first = deferred<void>();
    const onUpload = vi.fn<NonNullable<UploadButtonProps['onUpload']>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValue(undefined);
    const props = { copy: COPY, onSelect: vi.fn(), onSelectMany: vi.fn(), pickFiles: picks(...batch), onUpload };
    const at = (mode: 'visible' | 'hidden') => (
      <React.Activity mode={mode}>
        <UploadButton multiple {...props} />
      </React.Activity>
    );
    const { rerender } = render(at('visible'));
    await press();
    await settle(() => rerender(at('hidden')));
    await settle(() => first.resolve());
    expect(onUpload).toHaveBeenCalledExactlyOnceWith(batch[0]);
    await settle(() => rerender(at('visible')));
    expect(button()).toHaveTextContent(COPY.buttonLabel);
    await press();
    expect(onUpload.mock.calls.slice(1).map(([picked]) => picked)).toEqual(batch);
  });
});

describe('UploadButton (native): what it says and draws', () => {
  it.each(['default', 'dropzone'] as const)('%s: ties the helper to it, and the error in its place', async (variant) => {
    const { props, rerender } = setup({ variant, helperText: 'Até 5 MB' });
    expect(button()).toHaveAccessibleDescription('Até 5 MB');
    rerender(<UploadButton {...props} errorText="Grande demais" />);
    expect(button()).toHaveAccessibleDescription('Grande demais');
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByText('Até 5 MB')).not.toBeInTheDocument());
  });

  it('says the progress and the error in one polite live region', () => {
    const { container } = setup({ uploading: true, progress: 40, errorText: 'Falhou' });
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).toHaveAttribute('aria-atomic', 'true');
    expect(live).toHaveTextContent(`${COPY.uploadInProgress(40)}${COPY.errorAnnouncement('Falhou')}`);
  });

  it('keeps the drop area’s name, words and picture, a caller’s icon included', () => {
    const { props, rerender, container } = setup({ variant: 'dropzone', label: 'Escolher foto', testID: 'area' });
    expect(screen.getByTestId('area')).toHaveAccessibleName(COPY.dropzoneRole('Escolher foto'));
    expect(screen.getByText('Escolher foto')).toBeInTheDocument();
    expect(screen.getByText(COPY.dropzoneHint)).toBeInTheDocument();
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    rerender(<UploadButton {...props} icon={<img alt="Câmera" />} />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(screen.getByAltText('Câmera')).toBeInTheDocument();
  });

  it.each(['default', 'dropzone'] as const)('%s: takes a style, a test id and a ref', (variant) => {
    const ref = React.createRef<View>();
    render(
      <UploadButton
        ref={ref}
        copy={COPY}
        onSelect={vi.fn()}
        pickFiles={picks()}
        variant={variant}
        style={{ marginTop: 7 }}
        data-testid="photo"
      />,
    );
    expect(screen.getByTestId('photo')).toHaveStyle({ marginTop: '7px' });
    expect(ref.current).toBe(screen.getByTestId('photo'));
  });

  it('reads the theme: the dashed edge and the error in dark', () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={dark}>
        <UploadButton copy={COPY} onSelect={vi.fn()} pickFiles={picks()} variant="dropzone" errorText="Falhou" />
      </UiProvider>,
    );
    expect(button()).toHaveStyle({ borderTopStyle: 'dashed', borderTopWidth: '2px' });
    expect(screen.getByRole('alert')).toHaveStyle({ color: hexToRgb(dark.palette.danger.main) });
  });
});

describe('UploadButton (native): on a device', () => {
  const on = (os: typeof Platform.OS) => vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);

  it.each(['default', 'dropzone'] as const)('%s: is unavailable, not only busy, while it uploads', (variant) => {
    on('android');
    setup({ variant, uploading: true });
    expect(button()).toHaveAttribute('aria-disabled', 'true');
  });

  it('fades the button once while it uploads: its disabled paint, with no opacity over it', () => {
    on('android');
    setup({ uploading: true });
    expect(button()).not.toHaveStyle({ opacity: String(UPLOAD_DROPZONE.disabledOpacity) });
  });

  it('iOS: speaks the progress by quarters and the error at once', () => {
    on('ios');
    const spoken = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: spoken });
    const { props, rerender } = setup({ uploading: true, progress: 10 });
    for (const progress of [20, 26, 40, 50]) rerender(<UploadButton {...props} uploading progress={progress} />);
    rerender(<UploadButton {...props} progress={50} errorText="Falhou" />);
    expect(spoken.mock.calls).toEqual([
      [COPY.uploadInProgress(0), { queue: true }],
      [COPY.uploadInProgress(25), { queue: true }],
      [COPY.uploadInProgress(50), { queue: true }],
      [COPY.errorAnnouncement('Falhou'), { queue: false }],
    ]);
  });
});
