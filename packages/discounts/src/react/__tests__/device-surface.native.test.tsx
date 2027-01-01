/**
 * The published discounts admin in a React Native app (FUT-9322): the native
 * half of `@12-apps/ui`, no router and no browser address. The list keeps its
 * search by itself, and every control of it reaches the server.
 */
import { cleanup, configure, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { discountsWebManifest } from "../../manifest/web";
import { STORY_DISCOUNTS } from "../__stories__/fixtures";
import { TextAction } from "../form-pieces.native";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";

import { device, mount, type DeviceHost } from "./device-fixture.native";

configure({ asyncUtilTimeout: 5_000 });
afterEach(cleanup);

const COPY = PT_BR_DISCOUNTS_WEB_COPY;
const searchBox = (): Promise<HTMLInputElement> => screen.findByTestId<HTMLInputElement>("discounts-search-all");

async function searchFor(words: string, host: DeviceHost): Promise<void> {
  fireEvent.change(await searchBox(), { target: { value: words } });
  await waitFor(() => expect(host.asked.at(-1)).toContain(`q=${words}`));
}

describe("the list on a device", () => {
  it("draws every rule the server sent, from the manifest's own factory", async () => {
    const { Screen } = device({}, STORY_DISCOUNTS, discountsWebManifest.surface.create);
    mount(<Screen />);
    for (const { name } of STORY_DISCOUNTS) expect((await screen.findAllByText(name)).length).toBeGreaterThan(0);
  });

  it("asks the server for what was searched, and keeps the words while it answers", async () => {
    const host = device();
    mount(<host.Screen />);
    await searchFor("pipoca", host);

    await waitFor(() => expect(screen.queryByText("Hambúrguer da casa")).toBeNull());
    expect(screen.getAllByText("Combo pipoca").length).toBeGreaterThan(0);
    expect((await searchBox()).value).toBe("pipoca");
  });

  it("says there is nothing when the store has no rule", async () => {
    const { Screen } = device({}, []);
    mount(<Screen />);
    expect(await screen.findByText(COPY.screen.empty)).toBeTruthy();
  });

  it("says why a read failed, tells the host, and reads again when asked to", async () => {
    const host = device();
    host.failWith("sem conexão");
    mount(<host.Screen />);
    expect(await screen.findByText(COPY.screen.loadFailed)).toBeTruthy();
    expect(screen.getByText("sem conexão")).toBeTruthy();
    expect(host.reported).toEqual(["discounts.list"]);

    host.failWith(null);
    fireEvent.click(screen.getByText(COPY.screen.retry));
    expect((await screen.findAllByText("Combo pipoca")).length).toBeGreaterThan(0);
  });

  it("starts with no search on a screen opened afresh", async () => {
    const host = device();
    const first = mount(<host.Screen />);
    await searchFor("pipoca", host);
    first.unmount();
    mount(<host.Screen />);
    expect((await searchBox()).value).toBe("");
    expect(host.asked.at(-1)).not.toContain("q=");
  });
});

describe("the forms of the list on a device", () => {
  it("opens the create form from the header", async () => {
    const { Screen } = device();
    mount(<Screen />);
    fireEvent.click(await screen.findByTestId("new-discount-button"));
    expect(await screen.findByText(COPY.form.createTitle)).toBeTruthy();
  });

  it("opens the create form for the host's request, once", async () => {
    const { Screen } = device();
    const handled: string[] = [];
    mount(<Screen createRequested onCreateRequestHandled={() => void handled.push("handled")} />);
    expect(await screen.findByText(COPY.form.createTitle)).toBeTruthy();
    expect(handled).toEqual(["handled"]);
  });

  it("opens one rule's edit form, filled with the rule", async () => {
    const { Screen } = device();
    mount(<Screen />);
    fireEvent.click(await screen.findByTestId("discount-actions-d-percent"));
    fireEvent.click(await screen.findByTestId("discount-action-edit"));
    expect(await screen.findByText(COPY.form.editTitle)).toBeTruthy();
    const form = within(await screen.findByRole("dialog"));
    expect(form.getAllByText(/10% de boas-vindas/).length).toBeGreaterThan(0);
    expect(form.getAllByText(/BEMVINDO10/).length).toBeGreaterThan(0);
  });
});

describe("leaving a changed form on a device", () => {
  /** From the list with no form open: what a phone holds before the form's window is built. */
  async function askToLeave(openForm: () => Promise<void>, host = device(), before = (): void => {}): Promise<HTMLElement> {
    mount(<host.Screen />);
    await openForm();
    const name = await screen.findByTestId("total-form-field-name");
    fireEvent.change(name, { target: { value: "Happy hour" } });
    before();
    fireEvent.click(closeOf(screen.getByTestId("discount-dialog")));
    return screen.findByTestId("discount-leave-confirm");
  }
  const closeOf = (sheet: HTMLElement): HTMLElement => within(sheet).getByLabelText(COPY.form.dialog.close);
  const create = async (): Promise<void> => void fireEvent.click(await screen.findByTestId("new-discount-button"));
  const openSaved = async (): Promise<void> => {
    fireEvent.click(await screen.findByTestId("discount-actions-d-percent"));
    fireEvent.click(await screen.findByTestId("discount-action-edit"));
  };
  const edit = async (): Promise<void> => {
    await openSaved();
    fireEvent.click(await screen.findByTestId("discount-steps-identity-change"));
  };

  it.each([
    ["new", create],
    ["saved", edit],
  ])("asks over the form of a %s rule, never under it", async (_which, openForm) => {
    const question = await askToLeave(openForm);
    // Windows stack in the order they are built: the last one is what a finger reaches.
    const place = screen.getByTestId("discount-dialog").compareDocumentPosition(question);
    expect(place & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("goes back to the form, with what was typed, on the button that stays", async () => {
    await askToLeave(create);
    fireEvent.click(screen.getByText(COPY.steps.chrome.leaveStay));
    await waitFor(() => expect(screen.queryByTestId("discount-leave-confirm")).toBeNull());
    expect(screen.getByTestId<HTMLInputElement>("total-form-field-name").value).toBe("Happy hour");
  });

  // The question's X discards too: `AlertDialog` cancels on it, on a page as on a device.
  it.each([
    ["the button that discards", () => screen.getByText(COPY.steps.chrome.leaveDiscard)],
    ["the question's own X", () => screen.getByTestId("discount-leave-confirm-close-button")],
  ])("closes the form and the question on %s, and asks nothing of a fresh form", async (_which, button) => {
    await askToLeave(create);
    expect(screen.getByTestId("discount-dialog-grip")).toBeTruthy();
    fireEvent.click(button());
    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("discount-leave-confirm")).toBeNull());

    await create();
    expect((await screen.findByTestId<HTMLInputElement>("total-form-field-name")).value).toBe("");
    fireEvent.click(closeOf(screen.getByTestId("discount-dialog")));
    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("discount-leave-confirm")).toBeNull());
  });

  it("asks nothing of the next form after a save that lands while it asks", async () => {
    const host = device();
    const landing = new EventTarget();
    host.answer(
      new Promise((resolve) =>
        landing.addEventListener("landed", () => resolve({ ok: true, data: null }), { once: true }),
      ),
    );
    await askToLeave(edit, host, () => void fireEvent.click(screen.getByTestId("discount-form-submit")));
    expect(host.sent).toHaveLength(1);

    landing.dispatchEvent(new Event("landed"));
    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());

    await openSaved();
    expect(await screen.findByTestId("discount-steps-identity-change")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("discount-leave-confirm")).toBeNull());
  });
});

describe("a rule deleted on a device", () => {
  async function askToDelete(host: DeviceHost): Promise<HTMLElement> {
    mount(<host.Screen />);
    fireEvent.click(await screen.findByTestId("discount-actions-d-combo"));
    fireEvent.click(await screen.findByTestId("discount-action-delete"));
    return screen.findByTestId("discount-delete-confirm");
  }
  const confirm = (dialog: HTMLElement): void => void fireEvent.click(within(dialog).getByText(COPY.actions.delete));

  it("is deleted once it is confirmed, and the list is read again", async () => {
    const host = device();
    const dialog = await askToDelete(host);
    expect(host.sent).toEqual([]);
    const before = host.asked.length;
    confirm(dialog);
    await waitFor(() => expect(host.asked.length).toBe(before + 1));
    expect(host.sent).toEqual([{ method: "DELETE", path: "/d-combo", body: undefined }]);
  });

  it("stays, with the server's reason, when it is refused", async () => {
    const host = device();
    host.answer({ ok: false, error: "Cupom em uso.", status: 409 });
    const dialog = await askToDelete(host);
    const before = host.asked.length;
    confirm(dialog);
    expect((await screen.findAllByText("Cupom em uso.")).length).toBeGreaterThan(0);
    expect(host.reported).toEqual(["discounts.delete"]);
    expect(host.asked.length).toBe(before);
  });
});

describe("the line of words in the form's head", () => {
  it("breaks into lines, so a large font never pushes it off a phone", () => {
    mount(<TextAction label={COPY.steps.seeAll} onPress={() => undefined} dataTestId="see-all" />);
    expect(getComputedStyle(screen.getByText(COPY.steps.seeAll)).whiteSpace).not.toBe("nowrap");
  });

  it("shrinks with its row, which is what gives the label a width to break at", () => {
    mount(<TextAction label={COPY.steps.seeAll} onPress={() => undefined} dataTestId="see-all" />);
    const box = screen.getByTestId("see-all").parentElement;
    if (!box) throw new Error("the button has no box around it");
    expect(getComputedStyle(box).flexShrink).toBe("1");
    expect(getComputedStyle(box).minWidth).toBe("0px");
  });
});
