import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FeatureFlagsError, type FlagSummary, type GrantView } from "../../index";
import { EN_US_FEATURE_FLAGS_COPY as COPY } from "../en-US";
import { formatCopy } from "../copy";
import { createWebFeatureFlags, type FeatureFlagsApiClient } from "../index";

/**
 * Every state and action of the one shared page. `page.web.test.tsx` runs it
 * over the web pieces of `@12-apps/ui`, `page.native.test.tsx` over the native
 * ones, so neither platform can lose a behaviour the other keeps.
 */

const FLAGS: FlagSummary[] = [
  { key: "beta", label: "Beta area", description: "Under test", grantCount: 3, enabledCount: 2 },
  { key: "charts", label: "Charts", description: null, grantCount: 0, enabledCount: 0 },
];

const GRANT: GrantView = {
  userId: "u1",
  email: "ana@example.com",
  name: "Ana",
  flagKey: "beta",
  enabled: true,
  note: "First tester",
  grantedBy: "root@example.com",
  updatedAt: "2026-08-20T12:00:00.000Z",
};

function stubApi(overrides: Partial<FeatureFlagsApiClient> = {}): FeatureFlagsApiClient {
  return {
    listFlags: vi.fn(() => Promise.resolve({ flags: FLAGS, orphans: [] })),
    listGrants: vi.fn(() => Promise.resolve({ items: [GRANT], page: 1, perPage: 20, total: 1 })),
    grantByEmail: vi.fn(() => Promise.resolve({ grant: GRANT })),
    setGrant: vi.fn(() => Promise.resolve({ grant: GRANT })),
    revoke: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function open(overrides: Partial<FeatureFlagsApiClient> = {}): FeatureFlagsApiClient {
  const api = stubApi(overrides);
  const { page: Page } = createWebFeatureFlags({ api, copy: COPY });
  render(<Page />);
  return api;
}

async function openFlag(overrides: Partial<FeatureFlagsApiClient> = {}): Promise<FeatureFlagsApiClient> {
  const api = open(overrides);
  fireEvent.click(await screen.findByTestId("ff-flag-beta"));
  await screen.findByTestId("ff-page-of");
  return api;
}

function type(testID: string, value: string): void {
  fireEvent.change(screen.getByTestId(testID), { target: { value } });
}

function fieldValue(testID: string): string {
  return screen.getByTestId<HTMLInputElement>(testID).value;
}

function isDisabled(testID: string): boolean {
  const node = screen.getByTestId(testID);
  return node.hasAttribute("disabled") || node.getAttribute("aria-disabled") === "true";
}

export function describeSharedPage(platform: "web" | "native"): void {
  afterEach(cleanup);

  describe(`the management screen, ${platform}`, () => {
    it("refuses a config without the host api client", () => {
      const api = undefined as unknown as FeatureFlagsApiClient;
      expect(() => createWebFeatureFlags({ api, copy: COPY })).toThrow(FeatureFlagsError);
    });

    it("draws this platform's pieces, and no table", async () => {
      await openFlag();
      // Only the web panel is a form.
      expect(document.querySelectorAll("form")).toHaveLength(platform === "web" ? 1 : 0);
      expect(document.querySelectorAll("table, [class*='ff-']")).toHaveLength(0);
    });

    it("lists the flags with their tally and prompts for a selection", async () => {
      const api = open();
      const row = await screen.findByTestId("ff-flag-beta");
      const tally = formatCopy(COPY.tally, { enabled: 2, total: 3 });
      expect(row.textContent).toBe(["Beta area", "beta", tally, "Under test"].join(""));
      expect(row.getAttribute("aria-label")).toMatch(/^Beta area, beta, .*2.*3.*, Under test$/);
      expect(screen.getByTestId("ff-select-prompt").textContent).toBe(COPY.selectPrompt);
      expect(screen.queryAllByTestId("ff-orphans")).toHaveLength(0);
      expect(api.listGrants).not.toHaveBeenCalled();
    });

    it("says so when the catalog is empty", async () => {
      open({ listFlags: () => Promise.resolve({ flags: [], orphans: [] }) });
      expect((await screen.findByTestId("ff-flags-empty")).textContent).toBe(COPY.flagsEmpty);
    });

    it("shows grants whose flag left the catalog", async () => {
      const orphans = [{ flagKey: "gone", grantCount: 4 }];
      open({ listFlags: () => Promise.resolve({ flags: FLAGS, orphans }) });
      const section = await screen.findByTestId("ff-orphans");
      expect(section.textContent).toContain(COPY.orphansTitle);
      expect(section.textContent).toContain(COPY.orphansHint);
      expect(section.textContent).toContain("gone — 4");
      // A key is set in monospace, as in the catalog above it: inline on native, by a class on the web.
      const line = screen.getByText("gone — 4");
      expect(line.style.fontFamily || getComputedStyle(line).fontFamily).toMatch(/mono/i);
    });

    it("heads the page, then the add form and the orphans under it", async () => {
      const orphans = [{ flagKey: "gone", grantCount: 4 }];
      await openFlag({ listFlags: () => Promise.resolve({ flags: FLAGS, orphans }) });
      expect(screen.getByRole("heading", { level: 2, name: COPY.title })).toBeTruthy();
      expect(screen.getByText(COPY.subtitle)).toBeTruthy();
      for (const name of [COPY.addSubmit, COPY.orphansTitle]) {
        expect(screen.getByRole("heading", { level: 3, name }), name).toBeTruthy();
      }
    });

    it("draws the selected flag with a border of its own", async () => {
      await openFlag();
      const selected = getComputedStyle(screen.getByTestId("ff-flag-beta"));
      const other = getComputedStyle(screen.getByTestId("ff-flag-charts"));
      expect([selected.borderTopWidth, other.borderTopWidth]).toEqual(["2px", "1px"]);
      expect(selected.borderTopColor).not.toBe(other.borderTopColor);
    });

    it("selecting a flag marks it and loads its grants", async () => {
      const api = await openFlag();
      expect(api.listGrants).toHaveBeenCalledWith("beta", 1);
      expect(screen.getByTestId("ff-flag-beta").getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByTestId("ff-flag-charts").getAttribute("aria-pressed")).toBe("false");
      await waitFor(() => expect(screen.queryByTestId("ff-select-prompt")).toBeNull());
      const text = screen.getByTestId("ff-grant-u1").textContent;
      for (const part of ["ana@example.com", "Ana", "root@example.com", "First tester", COPY.statusOn]) {
        expect(text).toContain(part);
      }
    });

    it("falls back to the user id and leaves out an absent name and note", async () => {
      const bare = { ...GRANT, email: null, name: null, note: null, enabled: false };
      await openFlag({
        listGrants: () => Promise.resolve({ items: [bare], page: 1, perPage: 20, total: 1 }),
      });
      const text = screen.getByTestId("ff-grant-u1").textContent;
      expect(text).toContain("u1");
      expect(text).toContain(COPY.statusOff);
      expect(text).not.toContain(COPY.thNote);
      expect(screen.getByTestId("ff-toggle-u1").textContent).toBe(COPY.enable);
    });

    it("enables a paused person", async () => {
      const paused = { ...GRANT, enabled: false };
      const api = await openFlag({
        listGrants: vi.fn(() => Promise.resolve({ items: [paused], page: 1, perPage: 20, total: 1 })),
      });
      fireEvent.click(screen.getByTestId("ff-toggle-u1"));
      expect(api.setGrant).toHaveBeenCalledWith("beta", "u1", { enabled: true });
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
    });

    it("names each person's actions and the pager by the page shown", async () => {
      await openFlag();
      const actions = screen.getByRole("group", { name: `${COPY.thActions}: ana@example.com` });
      expect(actions.contains(screen.getByTestId("ff-revoke-u1"))).toBe(true);
      const where = screen.getByTestId("ff-page-of").textContent ?? "";
      expect(where).not.toContain("{");
      expect(screen.getByRole("navigation", { name: where }).contains(screen.getByTestId("ff-next"))).toBe(true);
    });

    it("says so when a flag has no grants", async () => {
      await openFlag({
        listGrants: () => Promise.resolve({ items: [], page: 1, perPage: 20, total: 0 }),
      });
      expect(screen.getByTestId("ff-grants-empty").textContent).toBe(COPY.grantsEmpty);
    });

    it("toggle and revoke name the person, call the api and refetch", async () => {
      const api = await openFlag();
      expect(screen.getByTestId("ff-toggle-u1").getAttribute("aria-label")).toContain("ana@example.com");
      expect(screen.getByTestId("ff-revoke-u1").getAttribute("aria-label")).toContain("ana@example.com");
      fireEvent.click(screen.getByTestId("ff-toggle-u1"));
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
      expect(api.setGrant).toHaveBeenCalledWith("beta", "u1", { enabled: false });
      fireEvent.click(await screen.findByTestId("ff-revoke-u1"));
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(3));
      expect(api.revoke).toHaveBeenCalledWith("beta", "u1");
      expect(api.listFlags).toHaveBeenCalledTimes(3);
    });
  });

  describe(`the add form, ${platform}`, () => {
    it("stays closed for an empty or malformed address", async () => {
      const api = await openFlag();
      for (const value of ["", "   ", "ana", "ana@", "ana maria@example.com"]) {
        type("ff-add-email", value);
        await waitFor(() => expect(isDisabled("ff-add-submit"), JSON.stringify(value)).toBe(true));
        fireEvent.click(screen.getByTestId("ff-add-submit"));
        // Enter reaches the submit past the disabled button.
        fireEvent.keyDown(screen.getByTestId("ff-add-email"), { key: "Enter" });
        document.querySelectorAll("form").forEach((form) => fireEvent.submit(form));
      }
      expect(api.grantByEmail).not.toHaveBeenCalled();
    });

    it("Enter or the return key in either field sends the form once", async () => {
      const api = await openFlag();
      fireEvent.keyDown(screen.getByTestId("ff-add-email"), { key: "Enter" });
      expect(api.grantByEmail).not.toHaveBeenCalled();
      for (const [sent, id] of ["ff-add-email", "ff-add-note"].entries()) {
        type("ff-add-email", "bia@example.com");
        fireEvent.keyDown(screen.getByTestId(id), { key: "Enter" });
        expect(api.grantByEmail, id).toHaveBeenCalledTimes(sent + 1);
        await waitFor(() => expect(fieldValue("ff-add-email")).toBe(""));
        await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(sent + 2));
        await waitFor(() => expect(screen.getByTestId("ff-add-submit").textContent).toBe(COPY.addSubmit));
      }
    });

    it("trims the address, leaves out a blank note and clears both fields once it landed", async () => {
      const landing: Array<() => void> = [];
      const api = await openFlag({
        grantByEmail: vi.fn(
          () => new Promise<{ grant: GrantView }>((done) => void landing.push(() => done({ grant: GRANT }))),
        ),
      });
      type("ff-add-email", " bia@example.com ");
      type("ff-add-note", "  ");
      fireEvent.click(screen.getByTestId("ff-add-submit"));
      expect(api.grantByEmail).toHaveBeenCalledWith("beta", { email: "bia@example.com" });
      await waitFor(() => expect(isDisabled("ff-add-submit")).toBe(true));
      expect(fieldValue("ff-add-email")).toContain("bia@example.com");
      landing.forEach((land) => land());
      await waitFor(() => expect(fieldValue("ff-add-email")).toBe(""));
      expect(fieldValue("ff-add-note")).toBe("");
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
    });

    it("keeps what was typed when the write is refused", async () => {
      await openFlag({ grantByEmail: () => Promise.reject(new Error("Nobody by that address")) });
      type("ff-add-email", "bia@example.com");
      type("ff-add-note", "Second tester");
      fireEvent.click(screen.getByTestId("ff-add-submit"));
      expect((await screen.findByTestId("ff-error")).textContent).toContain("Nobody by that address");
      await waitFor(() => expect(isDisabled("ff-add-submit")).toBe(false));
      expect(fieldValue("ff-add-email")).toBe("bia@example.com");
      expect(fieldValue("ff-add-note")).toBe("Second tester");
    });

    it("leaves alone what was typed while the write ran", async () => {
      const landing: Array<() => void> = [];
      const api = await openFlag({
        grantByEmail: vi.fn(
          () => new Promise<{ grant: GrantView }>((done) => void landing.push(() => done({ grant: GRANT }))),
        ),
      });
      type("ff-add-email", "bia@example.com");
      type("ff-add-note", "Second tester");
      fireEvent.click(screen.getByTestId("ff-add-submit"));
      type("ff-add-email", "caio@example.com");
      landing.forEach((land) => land());
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(fieldValue("ff-add-note")).toBe(""));
      expect(fieldValue("ff-add-email")).toBe("caio@example.com");
    });

    it("names both fields and the list of people", async () => {
      await openFlag();
      expect(screen.getByLabelText(COPY.addEmailLabel, { exact: false })).toBe(
        screen.getByTestId("ff-add-email"),
      );
      expect(screen.getByLabelText(COPY.addNoteLabel, { exact: false })).toBe(
        screen.getByTestId("ff-add-note"),
      );
      expect(screen.getByRole("list", { name: COPY.thUser }).textContent).toContain("ana@example.com");
    });

    it("draws each label above its field, free to wrap, and keeps the field's name", async () => {
      await openFlag();
      for (const [name, testID] of [
        [COPY.addEmailLabel, "ff-add-email"],
        [COPY.addNoteLabel, "ff-add-note"],
      ] as const) {
        const label = screen.getByText(name);
        const field = screen.getByTestId<HTMLInputElement>(testID);
        expect(getComputedStyle(label).whiteSpace, name).not.toBe("nowrap");
        expect(screen.getByRole("textbox", { name }), name).toBe(field);
        if (platform === "web") {
          expect(label.getAttribute("for"), name).toBe(field.id);
        } else {
          const focused = vi.fn();
          field.addEventListener("focus", focused);
          fireEvent.click(label);
          expect(focused, name).toHaveBeenCalledTimes(1);
        }
      }
    });

    it("sends the note with the address", async () => {
      const api = await openFlag();
      type("ff-add-email", "bia@example.com");
      type("ff-add-note", "Second tester");
      fireEvent.click(screen.getByTestId("ff-add-submit"));
      expect(api.grantByEmail).toHaveBeenCalledWith("beta", {
        email: "bia@example.com",
        note: "Second tester",
      });
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
    });

    it("locks every action while a write is running", async () => {
      const landing: Array<() => void> = [];
      const api = await openFlag({
        revoke: vi.fn(() => new Promise<void>((done) => void landing.push(done))),
      });
      fireEvent.click(screen.getByTestId("ff-revoke-u1"));
      await waitFor(() => expect(isDisabled("ff-revoke-u1")).toBe(true));
      expect(screen.getByTestId("ff-add-submit").textContent).toBe(COPY.adding);
      type("ff-add-email", "bia@example.com");
      for (const id of ["ff-toggle-u1", "ff-add-submit"]) {
        expect(isDisabled(id), id).toBe(true);
      }
      // Enter in a field does not pass through the disabled button.
      for (const id of ["ff-add-email", "ff-add-note"]) {
        fireEvent.keyDown(screen.getByTestId(id), { key: "Enter" });
        expect(api.grantByEmail, id).not.toHaveBeenCalled();
      }
      landing.forEach((land) => land());
      await waitFor(() => expect(isDisabled("ff-add-submit")).toBe(false));
      expect(api.revoke).toHaveBeenCalledTimes(1);
    });

    it("Enter pressed again while the add is running sends it once", async () => {
      const landing: Array<() => void> = [];
      const api = await openFlag({
        grantByEmail: vi.fn(
          () => new Promise<{ grant: GrantView }>((done) => void landing.push(() => done({ grant: GRANT }))),
        ),
      });
      type("ff-add-email", "bia@example.com");
      for (const id of ["ff-add-email", "ff-add-email", "ff-add-note"]) {
        fireEvent.keyDown(screen.getByTestId(id), { key: "Enter" });
        await waitFor(() => expect(screen.getByTestId("ff-add-submit").textContent).toBe(COPY.adding));
      }
      expect(api.grantByEmail).toHaveBeenCalledTimes(1);
      landing.forEach((land) => land());
      await waitFor(() => expect(fieldValue("ff-add-email")).toBe(""));
      await waitFor(() => expect(api.listGrants).toHaveBeenCalledTimes(2));
      expect(api.grantByEmail).toHaveBeenCalledTimes(1);
    });
  });

  describe(`errors and paging, ${platform}`, () => {
    it("shows the api's own message, else the pack's", async () => {
      open({ listFlags: () => Promise.reject(new Error("Out of reach")) });
      expect((await screen.findByTestId("ff-error")).textContent).toContain("Out of reach");
      cleanup();
      open({ listFlags: () => Promise.reject(new Error(" ")) });
      expect((await screen.findByTestId("ff-error")).textContent).toContain(COPY.loadError);
    });

    it("a refused write shows its message, which the next one that lands clears", async () => {
      await openFlag({ revoke: () => Promise.reject(new Error("Refused")) });
      fireEvent.click(screen.getByTestId("ff-revoke-u1"));
      expect((await screen.findByTestId("ff-error")).textContent).toContain("Refused");
      await waitFor(() => expect(isDisabled("ff-toggle-u1")).toBe(false));
      fireEvent.click(screen.getByTestId("ff-toggle-u1"));
      await waitFor(() => expect(screen.queryByTestId("ff-error")).toBeNull());
      await screen.findByTestId("ff-page-of");
    });

    it("drops the old error and goes back to page 1 on another flag", async () => {
      const api = await openFlag({
        listGrants: vi.fn((_key: string, page: number) =>
          Promise.resolve({ items: [GRANT], page, perPage: 20, total: 21 }),
        ),
        revoke: () => Promise.reject(new Error("Refused")),
      });
      fireEvent.click(screen.getByTestId("ff-next"));
      await waitFor(() => expect(isDisabled("ff-prev")).toBe(false));
      fireEvent.click(screen.getByTestId("ff-revoke-u1"));
      await screen.findByTestId("ff-error");
      fireEvent.click(screen.getByTestId("ff-flag-charts"));
      await waitFor(() => expect(api.listGrants).toHaveBeenLastCalledWith("charts", 1));
      expect(screen.queryAllByTestId("ff-error")).toHaveLength(0);
      await screen.findByTestId("ff-page-of");
    });

    it("shows why a flag's people could not be read", async () => {
      open({ listGrants: () => Promise.reject(new Error("People out of reach")) });
      fireEvent.click(await screen.findByTestId("ff-flag-beta"));
      expect((await screen.findByTestId("ff-error")).textContent).toContain("People out of reach");
      expect(screen.queryAllByTestId("ff-page-of")).toHaveLength(0);
    });

    it("takes the last flag's people away while the next one's are read", async () => {
      const late: Array<() => void> = [];
      const page = { items: [GRANT], page: 1, perPage: 20, total: 1 };
      await openFlag({
        listGrants: (key) =>
          key === "beta" ? Promise.resolve(page) : new Promise((done) => void late.push(() => done(page))),
      });
      fireEvent.click(screen.getByTestId("ff-flag-charts"));
      await waitFor(() => expect(late).toHaveLength(1));
      expect(screen.queryAllByTestId("ff-grant-u1")).toHaveLength(0);
      late.forEach((land) => land());
      await screen.findByTestId("ff-grant-u1");
    });

    it("keeps the newest catalog when an older read lands after it", async () => {
      const late: Array<() => void> = [];
      const read = (enabledCount: number) => ({ flags: [{ ...FLAGS[0]!, enabledCount }], orphans: [] });
      const listFlags = vi
        .fn<FeatureFlagsApiClient["listFlags"]>()
        .mockResolvedValueOnce(read(2))
        .mockImplementationOnce(() => new Promise((done) => void late.push(() => done(read(0)))))
        .mockResolvedValue(read(1));
      await openFlag({ listFlags });
      const shown = (enabled: number): void =>
        expect(screen.getByTestId("ff-flag-beta").textContent).toContain(
          formatCopy(COPY.tally, { enabled, total: 3 }),
        );
      for (const reads of [2, 3]) {
        fireEvent.click(await screen.findByTestId("ff-toggle-u1"));
        await waitFor(() => expect(listFlags).toHaveBeenCalledTimes(reads));
        await screen.findByTestId("ff-grant-u1");
        await waitFor(() => expect(isDisabled("ff-toggle-u1")).toBe(false));
      }
      await waitFor(() => shown(1));
      await act(async () => late.forEach((land) => land()));
      shown(1);
    });

    it("never shows the people of a flag that was left before they arrived", async () => {
      const late: Array<() => void> = [];
      open({
        listGrants: (key) =>
          key === "charts"
            ? Promise.resolve({ items: [], page: 1, perPage: 20, total: 0 })
            : new Promise((done) => void late.push(() => done({ items: [GRANT], page: 1, perPage: 20, total: 1 }))),
      });
      fireEvent.click(await screen.findByTestId("ff-flag-beta"));
      await waitFor(() => expect(late).toHaveLength(1));
      fireEvent.click(screen.getByTestId("ff-flag-charts"));
      await screen.findByTestId("ff-grants-empty");
      await act(async () => late.forEach((land) => land()));
      expect(screen.queryAllByTestId("ff-grant-u1")).toHaveLength(0);
      expect(screen.getByTestId("ff-grants-empty").textContent).toBe(COPY.grantsEmpty);
    });

    it("locks the pager while a write is running, with a page on each side", async () => {
      const landing: Array<() => void> = [];
      await openFlag({
        listGrants: (_key, page) => Promise.resolve({ items: [GRANT], page, perPage: 20, total: 41 }),
        revoke: () => new Promise<void>((done) => void landing.push(done)),
      });
      fireEvent.click(screen.getByTestId("ff-next"));
      await waitFor(() => expect(isDisabled("ff-prev")).toBe(false));
      expect(isDisabled("ff-next")).toBe(false);
      fireEvent.click(screen.getByTestId("ff-revoke-u1"));
      await waitFor(() => expect(isDisabled("ff-prev")).toBe(true));
      expect(isDisabled("ff-next")).toBe(true);
      landing.forEach((land) => land());
      await waitFor(() => expect(isDisabled("ff-next")).toBe(false));
    });

    it("pages between the first and the last", async () => {
      const api = await openFlag({
        listGrants: vi.fn((_key: string, page: number) =>
          Promise.resolve({ items: [GRANT], page, perPage: 20, total: 21 }),
        ),
      });
      expect(isDisabled("ff-prev")).toBe(true);
      fireEvent.click(screen.getByTestId("ff-next"));
      await waitFor(() => expect(isDisabled("ff-prev")).toBe(false));
      expect(api.listGrants).toHaveBeenLastCalledWith("beta", 2);
      expect(isDisabled("ff-next")).toBe(true);
      fireEvent.click(screen.getByTestId("ff-prev"));
      await waitFor(() => expect(isDisabled("ff-next")).toBe(false));
      expect(api.listGrants).toHaveBeenLastCalledWith("beta", 1);
    });
  });
}
