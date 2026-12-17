import { afterEach, describe, expect, it, vi } from "vitest";

import type { Autostart } from "../../autostart";
import type { TrayMenuItem } from "../tray-menu";

const built: TrayMenuItem[][] = [];
const images: string[] = [];
const tips: string[] = [];

vi.mock("electron", () => ({
  Tray: class {
    setImage(path: string): void {
      images.push(path);
    }
    setToolTip(text: string): void {
      tips.push(text);
    }
    setContextMenu(): void {}
    on(): void {}
  },
  Menu: { buildFromTemplate: (template: TrayMenuItem[]) => void built.push(template) },
  shell: { openExternal: () => Promise.resolve() },
}));

const { createTrayController } = await import("../tray-controller");

afterEach(() => {
  built.length = 0;
  images.length = 0;
  tips.length = 0;
});

const copy = {
  status: {
    starting: "s",
    "signed-out": "out",
    faulted: "f",
    connecting: "c",
    online: "on",
    degraded: "d",
    stopped: "x",
  },
  signIn: "in",
  signOut: "out",
  settings: "set",
  startAtLogin: "at-login",
  quit: "quit",
};

async function menuFor(autostart: Autostart): Promise<TrayMenuItem | undefined> {
  const icons = Object.fromEntries(Object.keys(copy.status).map((key) => [key, `${key}.png`]));
  await createTrayController({
    copy,
    icons: icons as never,
    autostart,
    status: () => "online",
    actions: { signIn: vi.fn(), signOut: vi.fn(), settings: vi.fn(), quit: vi.fn() },
  });
  return built.at(-1)?.find((item) => item.label === "at-login");
}

const lastImage = (): string | undefined => images.at(-1);
const lastTip = (): string | undefined => tips.at(-1);
const lastLabels = (): string[] =>
  (built.at(-1) ?? []).flatMap((item) => (item.label === undefined ? [] : [item.label]));

const base = {
  isEnabled: () => Promise.resolve(false),
  enable: () => Promise.resolve(),
  disable: () => Promise.resolve(),
  set: () => Promise.resolve(),
};

describe("the tray controller's autostart entry", () => {
  it("is a plain item, not a checkbox, when the system owns autostart", async () => {
    const item = await menuFor({ ...base, managedBySystem: true });
    expect(item).toBeDefined();
    expect(item).not.toHaveProperty("type");
    expect(item).not.toHaveProperty("checked");
  });

  it("is the checkbox otherwise", async () => {
    expect(await menuFor(base)).toMatchObject({ type: "checkbox", checked: false });
  });
});

describe("the tray controller for a paired computer", () => {
  const actions = { signIn: vi.fn(), signOut: vi.fn(), settings: vi.fn(), quit: vi.fn() };
  const pairedCopy = { ...copy, status: { ...copy.status, paired: "linked" } };
  const pairedIcons = { starting: "s.png", online: "on.png", paired: "paired.png" };

  it("draws its own icon and line, with settings and no sign-out", async () => {
    await createTrayController({
      copy: pairedCopy,
      icons: pairedIcons as never,
      autostart: base,
      status: () => "paired",
      paired: () => true,
      actions,
    });
    expect(lastImage()).toBe("paired.png");
    expect(lastTip()).toBe("linked");
    expect(lastLabels()).toEqual([
      "linked",
      "set",
      "at-login",
      "quit",
    ]);
  });

  it("falls back to the online icon and line when the host drew none", async () => {
    await createTrayController({
      copy,
      icons: { starting: "s.png", online: "on.png" } as never,
      autostart: base,
      status: () => "paired",
      paired: () => true,
      actions,
    });
    expect(lastImage()).toBe("on.png");
    expect(lastTip()).toBe("on");
  });

  it("repaints on refresh() with the current status and the live paired flag", async () => {
    let paired = false;
    const tray = await createTrayController({
      copy,
      icons: pairedIcons as never,
      autostart: base,
      status: () => "faulted",
      paired: () => paired,
      actions,
    });
    expect(lastLabels()).toContain("out");
    paired = true;
    tray.refresh();
    expect(lastLabels()).not.toContain("out");
  });
});
