/**
 * The three drawn entries on a device: the one source file of each, over
 * `@12-apps/ui`'s native build and this package's `.native.ts` services.
 *
 * react-native-web's `RefreshControl` drops `onRefresh`, so it is replaced by
 * one that shows its props. The pull itself is the platform's, not tried here.
 * A scroller keeps a control that is off (`enabled` false) rather than be
 * mounted again, so "no gesture" is a control nobody can pull.
 */
import { ScrollArea } from "@12-apps/ui/layout/ScrollArea";
import { UiProvider } from "@12-apps/ui/provider";
import { Text } from "@12-apps/ui/typography/Text";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PT_BR_PULL_TO_REFRESH_MESSAGES, PT_BR_PWA_MESSAGES } from "../pt-BR";
import * as barrel from "../react";
import { InstallInvite } from "../react/install-invite";
import { PullIndicator } from "../react/pull-indicator";
import { PullToRefresh, type PullToRefreshProps } from "../react/pull-to-refresh";
import { ShareIcon } from "../react/share-icon";

interface ControlProps {
  children?: ReactNode;
  enabled?: boolean;
  refreshing: boolean;
  onRefresh?: () => void;
  progressViewOffset?: number;
}

vi.mock("react-native", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  RefreshControl: ({ children, enabled = true, refreshing, onRefresh, progressViewOffset }: ControlProps) => (
    <div data-testid="control" data-refreshing={String(refreshing)} data-offset={progressViewOffset}>
      <button type="button" disabled={!enabled} onClick={onRefresh}>
        pull
      </button>
      {children}
    </div>
  ),
}));

const NOT_MOUNTED = "pwa: pull-to-refresh not mounted: a device needs onRefresh";
const MOUNTED = "pwa: pull-to-refresh mounted";

const inApp = (element: ReactElement): ReactElement => <UiProvider>{element}</UiProvider>;

function Page(props: Partial<PullToRefreshProps>): ReactElement {
  return inApp(
    <PullToRefresh messages={PT_BR_PULL_TO_REFRESH_MESSAGES} {...props}>
      <ScrollArea regionLabel="Pedidos">
        <Text>Pedido 4</Text>
      </ScrollArea>
    </PullToRefresh>,
  );
}

const pull = (): void => {
  fireEvent.click(screen.getByText("pull"));
};
const pullable = (): boolean => !screen.getByText<HTMLButtonElement>("pull").disabled;
const refreshing = (): string | undefined => screen.getByTestId("control").dataset.refreshing;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PullToRefresh on a device", () => {
  it("gives the page's scroller the pull, and spins until the host's refresh settles", async () => {
    const finish = vi.fn();
    const onRefresh = vi.fn(() => new Promise<void>((resolve) => finish.mockImplementation(resolve)));
    const onDiagnostic = vi.fn();
    render(<Page onRefresh={onRefresh} onDiagnostic={onDiagnostic} />);

    expect(onDiagnostic.mock.calls).toEqual([[MOUNTED, { enabled: true, supported: true }]]);
    expect(pullable()).toBe(true);
    expect(refreshing()).toBe("false");

    pull();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(refreshing()).toBe("true");

    await act(async () => finish());
    expect(refreshing()).toBe("false");
  });

  it("does not mount without onRefresh: the children render as they are, and it says why", () => {
    const onDiagnostic = vi.fn();
    render(<Page onDiagnostic={onDiagnostic} />);

    expect(pullable()).toBe(false);
    expect(screen.getByText("Pedido 4")).toBeTruthy();
    expect(onDiagnostic.mock.calls).toEqual([[NOT_MOUNTED, { enabled: true, supported: true }]]);
  });

  it("mounts when onRefresh arrives later, and says so once", () => {
    const onDiagnostic = vi.fn();
    const { rerender } = render(<Page onDiagnostic={onDiagnostic} />);
    rerender(<Page onDiagnostic={onDiagnostic} onRefresh={() => undefined} />);
    rerender(<Page onDiagnostic={onDiagnostic} onRefresh={() => undefined} />);

    expect(pullable()).toBe(true);
    expect(onDiagnostic.mock.calls.map(([message]) => message)).toEqual([NOT_MOUNTED, MOUNTED]);
  });

  it("stays out under the host's own gate", () => {
    render(<Page enabled={false} onRefresh={() => undefined} />);
    expect(pullable()).toBe(false);
  });

  it("reports a refresh that throws, and takes the spinner away", async () => {
    const onDiagnostic = vi.fn();
    render(
      <Page
        onDiagnostic={onDiagnostic}
        onRefresh={() => {
          throw new Error("offline");
        }}
      />,
    );
    pull();
    await act(async () => undefined);

    expect(onDiagnostic).toHaveBeenLastCalledWith("pwa: pull-to-refresh failed", { reason: "offline" });
    expect(refreshing()).toBe("false");
  });

  it("gives the gesture back when a refresh never settles", () => {
    render(<Page onRefresh={() => new Promise(() => undefined)} />);
    pull();
    act(() => vi.advanceTimersByTime(14_999));
    expect(refreshing()).toBe("true");
    act(() => vi.advanceTimersByTime(1));
    expect(refreshing()).toBe("false");
  });

  it("does not let an old refresh's limit end the next one", async () => {
    const onRefresh = vi.fn<() => Promise<void>>().mockResolvedValueOnce(undefined);
    onRefresh.mockReturnValue(new Promise(() => undefined));
    render(<Page onRefresh={onRefresh} />);
    pull();
    await act(async () => undefined);
    expect(refreshing()).toBe("false");

    act(() => vi.advanceTimersByTime(10_000));
    pull();
    act(() => vi.advanceTimersByTime(5_000));
    expect(refreshing()).toBe("true");
    act(() => vi.advanceTimersByTime(10_000));
    expect(refreshing()).toBe("false");
  });

  it("draws the platform's spinner under the host's header", () => {
    render(<Page onRefresh={() => undefined} offsetTop={56} />);
    expect(screen.getByTestId("control").dataset.offset).toBe("56");
  });
});

describe("InstallInvite on a device", () => {
  it("draws nothing: the app is already installed", () => {
    const onDiagnostic = vi.fn();
    const { container } = render(
      inApp(<InstallInvite what="FutureDrink" messages={PT_BR_PWA_MESSAGES} enabled onDiagnostic={onDiagnostic} />),
    );
    expect(container.textContent).toBe("");
    expect(screen.queryAllByTestId(/^install-invite/)).toHaveLength(0);
    expect(onDiagnostic).toHaveBeenCalledWith(
      "install-invite: nothing to offer",
      expect.objectContaining({ installed: true }),
    );
  });
});

describe("the pieces a host can draw by itself", () => {
  it("draws the share glyph in a sentence at 1.1 times its text", () => {
    render(
      inApp(
        <Text size="xl">
          Toque em <ShareIcon />
        </Text>,
      ),
    );
    const glyph = screen.getByTestId("icon-IosShare");
    const sentence = parseFloat(screen.getByText(/Toque em/).style.fontSize);
    expect(Number(glyph.getAttribute("width")) / sentence).toBeCloseTo(1.1);
    expect(sentence).toBeGreaterThan(16);
    expect(glyph.getAttribute("aria-hidden")).toBe("true");
  });

  it("announces the phase from the chip", () => {
    render(
      inApp(<PullIndicator phase="armed" messages={PT_BR_PULL_TO_REFRESH_MESSAGES} offsetTop={0} zIndex={1} />),
    );
    expect(screen.getByTestId("pull-to-refresh-indicator").textContent).toBe("Solte para atualizar");
  });

  it("exports the same pieces from ./react", () => {
    expect(barrel).toMatchObject({ InstallInvite, PullIndicator, PullToRefresh, ShareIcon });
  });
});
