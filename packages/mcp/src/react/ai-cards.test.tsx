// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { GuidedNav } from "@12-apps/onboarding";

import { AiCapabilities } from "./ai-capabilities";
import { ConfigureStageStep, ConfigureStep, ConfirmStep, ConnectStep, CopyUrlStep, InstallStep } from "./ai-flow-steps";
import { AiLanding } from "./ai-landing";
import { AiStatusBoard } from "./ai-status-board";
import { CLAUDE, connectionTo, COPY, ENDPOINT, PROMPT } from "./connect.fixtures";
import { HostOpenButton } from "./host-connect-guide";
import { HostSelectStep } from "./host-select-step";

/** Each screen of the connect flow drawn alone: its words, its marks and its way back. */

const CAPABILITIES = [
  { id: "orders", title: "Orders", detail: "What came in today?" },
  { id: "inventory", title: "Inventory", detail: "What is running out?" },
  { id: "catalog", title: "Catalog", detail: "Which photo is missing?" },
  { id: "sales", title: "Sales", detail: "How was the week?" },
  { id: "other", title: "Other", detail: "Anything else?" },
];
const OPENAI = { ...CLAUDE, id: "chatgpt", label: "ChatGPT", brand: "openai", docs: undefined } as const;

const navOf = (): GuidedNav => ({
  activeStepId: "copy",
  data: { selectedHost: "claude" },
  pending: false,
  goTo: vi.fn(),
  next: vi.fn(),
  back: vi.fn(),
  complete: vi.fn(),
  restart: vi.fn(),
});

const texts = (id: string, role: string): (string | null)[] =>
  within(screen.getByTestId(id)).getAllByRole(role).map((node) => node.textContent);

/** The named computed looks of an element, as the browser would resolve them. */
const looks = (node: Element | null, ...keys: string[]): string[] => {
  if (!node) throw new Error("nothing is drawn there");
  const style = getComputedStyle(node);
  return keys.map((key) => style.getPropertyValue(key));
};

/** The rules that only a narrow container switches on, which no computed style shows. */
const whenNarrow = (node: Element | null): string =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
    .filter((rule) => rule.startsWith("@container") && [...(node?.classList ?? [])].some((name) => rule.includes(`.${name}`)))
    .join("\n");

const PRIMARY = "rgb(25, 118, 210)";
const DANGER = "rgb(211, 47, 47)";
const SUCCESS = "rgb(46, 125, 50)";
const DIVIDER = "rgba(0, 0, 0, 0.12)";
const FAINT = "rgba(0, 0, 0, 0.04)";
const CLEAR = "rgba(0, 0, 0, 0)";

const back = (nav: GuidedNav): void => {
  fireEvent.click(screen.getByRole("button", { name: COPY.flow.back }));
  expect(nav.back).toHaveBeenCalledTimes(1);
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the landing", () => {
  const landing = (): React.JSX.Element => (
    <AiLanding
      onStart={vi.fn()}
      permissionModel="It sees what you see."
      capabilities={CAPABILITIES}
      copy={COPY.landing}
      capabilitiesCopy={COPY.capabilities}
    />
  );

  it("says every sentence the host wrote, each with its mark", () => {
    render(landing());
    const page = screen.getByTestId("ai-landing");
    const { eyebrow, titleLead, titleEmphasis, titleTail, lede, start, trust } = COPY.landing;
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`${titleLead} ${titleEmphasis} ${titleTail}`);
    for (const words of [eyebrow, lede, start]) expect(page.textContent).toContain(words);
    for (const point of trust) expect(page.textContent).toContain(point.label + point.caption);
    const callout = screen.getByTestId("ai-permission-callout");
    expect(callout.textContent).toBe("It sees what you see.");
    expect(callout.querySelectorAll("svg")).toHaveLength(1);
    expect(page.querySelectorAll("svg")).toHaveLength(1 + trust.length + CAPABILITIES.length);
  });

  it("draws a card per capability, with its example in a bubble", () => {
    render(<AiCapabilities capabilities={CAPABILITIES} copy={COPY.capabilities} />);
    const block = screen.getByTestId("ai-capability-examples");
    expect(block.textContent).toContain(COPY.capabilities.heading + COPY.capabilities.subheading);
    expect(texts("ai-capability-examples", "heading").slice(1)).toEqual(["Orders", "Inventory", "Catalog", "Sales", "Other"]);
    for (const { id, detail } of CAPABILITIES) {
      expect(screen.getByTestId(`ai-capability-prompt-${id}`).textContent).toBe(detail);
    }
    const marks = [...block.querySelectorAll("svg")].map((mark) => mark.innerHTML);
    expect([marks.length, new Set(marks).size]).toEqual([5, 5]);
  });
});

describe("the looks of the cards", () => {
  it("gives the landing's small heading the page's own line height", () => {
    render(<AiLanding onStart={vi.fn()} permissionModel="Only yours." capabilities={[]} copy={COPY.landing} capabilitiesCopy={COPY.capabilities} />);
    expect(looks(screen.getByText(COPY.landing.eyebrow), "line-height")).toEqual(["1.5"]);
  });

  it("puts each capability's mark in white on a filled tile", () => {
    render(<AiCapabilities capabilities={CAPABILITIES} copy={COPY.capabilities} />);
    const tile = screen.getByTestId("ai-capability-orders").firstElementChild;
    expect(looks(tile, "width", "height", "border-radius", "background-color", "margin-bottom")).toEqual(["44px", "44px", "8px", PRIMARY, "12px"]);
    expect(looks(tile?.querySelector("svg") ?? null, "font-size", "color")).toEqual(["26px", "rgb(255, 255, 255)"]);
  });

  it("draws the example as a bubble with its tail at the bottom left", () => {
    render(<AiCapabilities capabilities={CAPABILITIES} copy={COPY.capabilities} />);
    const bubble = screen.getByTestId("ai-capability-prompt-orders");
    expect(looks(bubble, "margin-top", "padding", "background-color", "border-width", "border-color")).toEqual(["8px", "8px 12px 8px 12px", FAINT, "1px", DIVIDER]);
    expect(looks(bubble, "border-radius", "border-bottom-left-radius")).toEqual(["8px", "4px"]);
  });

  it("frames the note on what the assistant may see", () => {
    render(<AiLanding onStart={vi.fn()} permissionModel="Only yours." capabilities={[]} copy={COPY.landing} capabilitiesCopy={COPY.capabilities} />);
    const callout = screen.getByTestId("ai-permission-callout");
    // The mark starts level with the words, with no margin of its own.
    expect(looks(callout.firstElementChild, "margin-top", "flex-shrink")).toEqual(["", "0"]);
    expect(looks(callout, "gap", "align-items", "padding")).toEqual(["12px", "flex-start", "16px 16px 16px 16px"]);
    expect(looks(callout, "border-radius", "background-color", "border-width", "border-color")).toEqual(["8px", FAINT, "1px", DIVIDER]);
  });

  it("frames the chosen assistant in the main colour, and the others when pointed at", () => {
    render(<HostSelectStep hosts={[CLAUDE, OPENAI]} selectedId="claude" onSelect={vi.fn()} copy={COPY.hostSelect} />);
    const press = screen.getByTestId("ai-host-card-claude");
    const frame = ["border-radius", "border-width", "border-style", "border-color", "background-color"];
    expect(looks(press.parentElement, ...frame)).toEqual(["12px", "2px", "solid", PRIMARY, "rgba(0, 0, 0, 0.08)"]);
    const other = screen.getByTestId("ai-host-card-chatgpt").parentElement;
    expect(looks(other, ...frame)).toEqual(["12px", "2px", "solid", DIVIDER, "rgb(255, 255, 255)"]);
    fireEvent.pointerEnter(other as Element, { pointerType: "mouse" });
    expect(looks(other, "border-color")).toEqual([PRIMARY]);
    // The button inside brings no frame or fill of its own.
    expect(looks(press, "border-width", "background-color", "border-radius", "width", "cursor", "position")).toEqual(["0px", CLEAR, "10px", "100%", "pointer", "relative"]);
    expect(looks(press, "display", "flex-direction", "align-items", "gap", "padding")).toEqual(["flex", "row", "center", "12px", "16px 16px 16px 16px"]);
  });

  it("opens the host's page from a filled button, its mark after the words", () => {
    render(<HostOpenButton host={CLAUDE} />);
    const open = screen.getByTestId("ai-host-link-claude");
    expect(open.textContent).toBe(CLAUDE.link?.label);
    expect(looks(open, "background-color", "color")).toEqual([PRIMARY, "rgb(255, 255, 255)"]);
    const mark = open.querySelector("svg");
    expect(looks(mark, "font-size")).toEqual(["16px"]);
    expect(open.innerHTML.indexOf("<svg")).toBeGreaterThan(open.innerHTML.indexOf(String(CLAUDE.link?.label)));
  });
});

describe("the choice of an assistant", () => {
  const choice = (selectedId: string | null, onSelect = vi.fn()): React.JSX.Element => (
    <HostSelectStep hosts={[CLAUDE, OPENAI]} selectedId={selectedId} onSelect={onSelect} copy={COPY.hostSelect} />
  );

  it("marks the chosen one, and hands over the one pressed", () => {
    const onSelect = vi.fn();
    render(choice("claude", onSelect));
    expect(screen.getByTestId("ai-host-select").textContent).toContain(COPY.hostSelect.heading + COPY.hostSelect.caption);
    const claude = screen.getByTestId("ai-host-card-claude");
    const openai = screen.getByTestId("ai-host-card-chatgpt");
    expect([claude, openai].map((card) => card.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(claude.textContent).toBe(CLAUDE.label + CLAUDE.kind);
    expect(claude.querySelectorAll("svg").length).toBe(openai.querySelectorAll("svg").length + 1);
    fireEvent.click(openai);
    expect(onSelect.mock.calls).toEqual([["chatgpt"]]);
  });

  it("names each brand's mark", () => {
    render(choice(null));
    expect(screen.getByRole("img", { name: "Claude (Anthropic)" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "OpenAI" })).toBeTruthy();
  });
});

describe("the steps", () => {
  it("shows the address with its hint, and a way back", () => {
    const nav = navOf();
    render(<CopyUrlStep nav={nav} endpointUrl={ENDPOINT} copy={COPY} />);
    expect(screen.getByTestId("mcp-endpoint-url").textContent).toBe(ENDPOINT);
    const step = screen.getByTestId("ai-copy-step").textContent;
    for (const words of [COPY.flow.copyUrlTitle, COPY.flow.urlCaption, COPY.connectGuide.urlLabel, COPY.connectGuide.urlHint]) {
      expect(step).toContain(words);
    }
    back(nav);
  });

  it("lists the settings of a host, and links to its guide", () => {
    const nav = navOf();
    render(<ConfigureStep nav={nav} host={CLAUDE} copy={COPY} />);
    expect(screen.getByRole("heading", { name: COPY.connectGuide.connectOn(CLAUDE.label) })).toBeTruthy();
    expect(texts("ai-configure-step", "listitem")).toEqual(CLAUDE.steps.slice(0, 3));
    const guide = screen.getByTestId("ai-host-docs-claude");
    expect(guide.textContent).toBe(CLAUDE.docs?.label);
    expect(guide.getAttribute("href")).toBe(CLAUDE.docs?.url);
    back(nav);
  });

  it("goes on at once where there is nothing to open", () => {
    const nav = navOf();
    render(<ConfigureStep nav={nav} host={{ ...OPENAI, link: undefined }} copy={COPY} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    fireEvent.click(screen.getByTestId("ai-configure-next"));
    expect(nav.next).toHaveBeenCalledTimes(1);
  });

  it("opens a stage's own page before going on", () => {
    const nav = navOf();
    const link = { label: "Developer mode", url: "https://claude.example/dev" };
    render(<ConfigureStageStep nav={nav} host={CLAUDE} stage={{ id: "dev", label: "Dev", steps: ["Turn it on"], link }} copy={COPY} />);
    const next = screen.getByTestId<HTMLButtonElement>("ai-stage-next-dev");
    expect(next.disabled).toBe(true);
    const open = screen.getByTestId("ai-stage-link-dev");
    expect(open.textContent).toBe(link.label);
    const opened = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(open);
    expect(opened).toHaveBeenCalledWith(link.url, "_blank", "noopener,noreferrer");
    opened.mockRestore();
    fireEvent.click(next);
    expect(nav.next).toHaveBeenCalledTimes(1);
    expect(texts("ai-stage-dev", "listitem")).toEqual(["Turn it on"]);
    expect(screen.getByTestId("ai-host-docs-claude")).toBeTruthy();
    back(nav);
  });

  it("hands over the message to paste, then goes on", () => {
    const nav = navOf();
    render(<ConnectStep nav={nav} host={CLAUDE} connectPrompt={PROMPT} copy={COPY} />);
    const step = screen.getByTestId("ai-connect-step").textContent;
    for (const words of [COPY.flow.pasteTitle, COPY.flow.promptCaption, PROMPT, CLAUDE.docs?.label]) expect(step).toContain(words);
    const next = screen.getByTestId("ai-connect-done");
    expect(next.textContent).toBe(COPY.flow.advance);
    fireEvent.click(next);
    expect(nav.next).toHaveBeenCalledTimes(1);
    back(nav);
  });

  it("installs the plugin before going on", () => {
    const nav = navOf();
    render(<InstallStep nav={nav} host={{ ...CLAUDE, pluginUrl: "https://plugins.example/shop" }} connectPrompt={PROMPT} copy={COPY} />);
    const step = screen.getByTestId("ai-install-step").textContent;
    for (const words of [COPY.flow.installBody, COPY.flow.askTitle, COPY.flow.pasteInstallCaption, CLAUDE.docs?.label]) expect(step).toContain(words);
    const next = screen.getByTestId<HTMLButtonElement>("ai-install-done");
    expect([next.disabled, next.textContent]).toEqual([true, COPY.flow.advance]);
    const open = screen.getByTestId("ai-install-open");
    expect(open.textContent).toBe(COPY.flow.installAction);
    const opened = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(open);
    expect(opened).toHaveBeenCalledWith("https://plugins.example/shop", "_blank", "noopener,noreferrer");
    opened.mockRestore();
    fireEvent.click(next);
    expect(nav.next).toHaveBeenCalledTimes(1);
    back(nav);
  });

  it("waits with a spinner, re-checks on demand, and goes back", () => {
    const nav = navOf();
    const onRetest = vi.fn();
    render(<ConfirmStep nav={nav} connections={[]} hosts={[CLAUDE]} onRetest={onRetest} copy={COPY} />);
    expect(screen.getByTestId("ai-confirm-spinner")).toBeTruthy();
    expect(screen.getByTestId("ai-confirm-waiting").textContent).toContain(COPY.flow.waitingTitle + COPY.flow.waitingBody(CLAUDE.label));
    fireEvent.click(screen.getByTestId("ai-confirm-retest"));
    expect(onRetest).toHaveBeenCalledTimes(1);
    back(nav);
  });

  it("names the connected assistant with a mark, and finishes", () => {
    const nav = navOf();
    render(<ConfirmStep nav={nav} connections={[connectionTo("claude")]} hosts={[CLAUDE]} onRetest={undefined} copy={COPY} />);
    const done = screen.getByTestId("ai-confirm-connected");
    expect(done.textContent).toContain(COPY.flow.connectedTo("Claude"));
    expect(done.querySelectorAll("svg")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: COPY.flow.finish }));
    expect(nav.complete).toHaveBeenCalledWith({ connectedHost: "claude" });
  });
});

describe("the board", () => {
  it("writes each state in words, with its mark and its action", () => {
    render(
      <AiStatusBoard
        statuses={[{ host: CLAUDE, connected: true, detail: "active now" }, { host: OPENAI, connected: false }]}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        copy={COPY.statusBoard}
      />,
    );
    const { boardTitle, boardCaption, connected, instructions, disconnect, notConnected, connect } = COPY.statusBoard;
    expect(screen.getByTestId("ai-status-board").textContent).toContain(boardTitle + boardCaption);
    const on = screen.getByTestId("ai-status-claude");
    const off = screen.getByTestId("ai-status-chatgpt");
    expect(on.textContent).toBe(`${CLAUDE.label}active now${connected}${instructions}${disconnect}`);
    expect(off.textContent).toBe(`${OPENAI.label}${notConnected}${connect}`);
    // The brand's disc and glyph, the tick, and a mark on each of the two buttons.
    expect(on.querySelectorAll("svg")).toHaveLength(5);
    expect(off.querySelectorAll("svg")).toHaveLength(3);
  });
});

describe("the board's cards", () => {
  const WORDS = { ...COPY.statusBoard, confirmAction: { ...COPY.statusBoard.confirmAction, cancel: "Keep it" } };
  const board = (onConnect = vi.fn(), onDisconnect: () => Promise<void> = vi.fn()): React.JSX.Element => (
    <AiStatusBoard
      statuses={[{ host: CLAUDE, connected: true }, { host: OPENAI, connected: false }]}
      onConnect={onConnect}
      onDisconnect={onDisconnect}
      copy={WORDS}
    />
  );

  it("takes the pressed assistant to its connection", () => {
    const onConnect = vi.fn();
    render(board(onConnect));
    fireEvent.click(screen.getByTestId("ai-status-connect-chatgpt"));
    expect(onConnect.mock.calls).toEqual([["chatgpt"]]);
  });

  it("frames a card in green when connected and in red when not", () => {
    render(board());
    const on = screen.getByTestId("ai-status-claude");
    const frame = ["padding", "border-radius", "border-width", "background-color", "border-color"];
    const shape = ["16px 16px 16px 16px", "12px", "1px", "rgb(255, 255, 255)"];
    expect(looks(on, ...frame)).toEqual([...shape, SUCCESS]);
    expect(looks(screen.getByTestId("ai-status-chatgpt"), ...frame)).toEqual([...shape, DANGER]);
    // The controls sit beside the name at the right edge, and wrap under it in a narrow card.
    const row = on.firstElementChild;
    expect(looks(row, "flex-direction", "align-items", "justify-content", "gap")).toEqual(["row", "center", "flex-end", "12px"]);
    expect(looks(on, "container-name")).toEqual(["box-ai-status"]);
    expect(whenNarrow(row)).toMatch(/@container box-ai-status[^{]*\{[^}]*flex-wrap:\s*wrap/);
  });

  it("outlines its two actions, the one that cuts access in red", () => {
    render(board());
    const button = ["background-color", "color", "font-size", "--variant-outlinedBorder"];
    expect(looks(screen.getByTestId("ai-status-disconnect-claude"), ...button)).toEqual([CLEAR, DANGER, "0.875rem", "rgba(211, 47, 47, 0.5)"]);
    expect(looks(screen.getByTestId("ai-status-connect-chatgpt"), ...button)).toEqual([CLEAR, PRIMARY, "0.875rem", "rgba(25, 118, 210, 0.5)"]);
  });

  it("asks before it cuts access, in the host's words, and says when it failed", async () => {
    render(board(vi.fn(), () => Promise.reject()));
    fireEvent.click(screen.getByTestId("ai-status-disconnect-claude"));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByRole("heading").textContent).toBe(WORDS.disconnectTitle);
    for (const words of [CLAUDE.label, WORDS.disconnectBody]) expect(dialog.textContent).toContain(words);
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toBeTruthy();
    const cut = within(dialog).getByRole("button", { name: WORDS.disconnectConfirm });
    expect(looks(cut, "--variant-containedBg")).toEqual(["#d32f2f"]);
    fireEvent.click(cut);
    expect(await within(dialog).findByText(WORDS.disconnectError)).toBeTruthy();
  });
});

describe("the columns of the cards", () => {
  it.each([[1280, 4, 2], [800, 2, 2], [390, 1, 1]])("at %i px draws %i capabilities and %i assistants a row", (width, short, wide) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: width <= Number(/max-width:\s*([\d.]+)/.exec(query)?.[1]),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(
      <>
        <AiCapabilities capabilities={CAPABILITIES} copy={COPY.capabilities} />
        <HostSelectStep hosts={[CLAUDE]} selectedId={null} onSelect={vi.fn()} copy={COPY.hostSelect} />
      </>,
    );
    const columnsOf = (cell: Element | null): number =>
      cell?.parentElement ? getComputedStyle(cell.parentElement).gridTemplateColumns.split("1fr").length - 1 : 0;
    expect(columnsOf(screen.getByTestId("ai-capability-orders"))).toBe(short);
    expect(columnsOf(screen.getByTestId("ai-host-card-claude").parentElement)).toBe(wide);
  });
});
