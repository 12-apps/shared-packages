import { describe, expect, it, vi } from "vitest";

import { startedInBackground } from "../background";
import { buildTrayMenu, pickByStatus, type TrayActions, type TrayCopy } from "../tray-menu";

const copy: TrayCopy = {
  status: {
    starting: "s",
    "signed-out": "out",
    faulted: "fault",
    connecting: "conn",
    online: "on",
    degraded: "deg",
    stopped: "stop",
  },
  signIn: "sign-in",
  signOut: "sign-out",
  settings: "settings",
  startAtLogin: "at-login",
  quit: "quit",
};

const actions: TrayActions = {
  signIn: vi.fn(),
  signOut: vi.fn(),
  settings: vi.fn(),
  toggleAutostart: vi.fn(),
  quit: vi.fn(),
};

const labels = (items: { label?: string }[]): string[] =>
  items.map((item) => item.label).filter((label): label is string => label !== undefined);

describe("buildTrayMenu", () => {
  it("leads with the status as a DISABLED label, never a clickable lie", () => {
    const [first] = buildTrayMenu({ status: "online", copy, autostartEnabled: false, actions });
    expect(first).toEqual({ label: "on", enabled: false });
  });

  it("offers only a sign-in while signed out", () => {
    const menu = buildTrayMenu({ status: "signed-out", copy, autostartEnabled: false, actions });
    expect(labels(menu)).toEqual(["out", "sign-in", "at-login", "quit"]);
  });

  it("offers settings and sign-out once there is a session", () => {
    const menu = buildTrayMenu({ status: "degraded", copy, autostartEnabled: true, actions });
    expect(labels(menu)).toEqual(["deg", "settings", "sign-out", "at-login", "quit"]);
  });

  it("offers settings and no sign-out to a paired computer, whatever the status says", () => {
    for (const status of ["paired", "faulted", "degraded", "connecting"] as const) {
      const menu = buildTrayMenu({ status, paired: true, copy, autostartEnabled: false, actions });
      expect(labels(menu)).toEqual([pickByStatus(copy.status, status), "settings", "at-login", "quit"]);
    }
  });

  it("keeps the signed-in menu when the computer is not paired", () => {
    const menu = buildTrayMenu({ status: "online", paired: false, copy, autostartEnabled: false, actions });
    expect(labels(menu)).toEqual(["on", "settings", "sign-out", "at-login", "quit"]);
  });

  it("falls back to the online line for a host that gave no paired copy", () => {
    const menu = buildTrayMenu({ status: "paired", paired: true, copy, autostartEnabled: false, actions });
    expect(labels(menu)[0]).toBe("on");
  });

  it("uses the paired line when the host gave one", () => {
    const withPaired: TrayCopy = { ...copy, status: { ...copy.status, paired: "linked" } };
    const menu = buildTrayMenu({ status: "paired", paired: true, copy: withPaired, autostartEnabled: false, actions });
    expect(labels(menu)[0]).toBe("linked");
    expect(pickByStatus(withPaired.status, "online")).toBe("on");
  });

  it("reflects the autostart state in the checkbox", () => {
    const menu = buildTrayMenu({ status: "online", copy, autostartEnabled: true, actions });
    expect(menu.find((item) => item.label === "at-login")).toMatchObject({
      type: "checkbox",
      checked: true,
    });
  });

  it("hides the entry where the platform has no autostart port", () => {
    const menu = buildTrayMenu({
      status: "online",
      copy,
      autostartEnabled: false,
      autostartSupported: false,
      actions,
    });
    expect(labels(menu)).not.toContain("at-login");
    expect(labels(menu)).toContain("quit");
  });
});

describe("buildTrayMenu where the system owns autostart", () => {
  it("offers a plain item, no checkbox and no checked state, that keeps its click", () => {
    const menu = buildTrayMenu({
      status: "online",
      copy,
      autostartEnabled: false,
      autostartManagedBySystem: true,
      actions,
    });
    const item = menu.find((entry) => entry.label === "at-login");
    expect(item).toEqual({ label: "at-login", click: actions.toggleAutostart });
    expect(item).not.toHaveProperty("type");
    expect(item).not.toHaveProperty("checked");
  });

  it("keeps the checkbox when the flag is false", () => {
    const menu = buildTrayMenu({
      status: "online",
      copy,
      autostartEnabled: true,
      autostartManagedBySystem: false,
      actions,
    });
    expect(menu.find((entry) => entry.label === "at-login")).toMatchObject({ type: "checkbox", checked: true });
  });
});

describe("startedInBackground", () => {
  it("reads the flag the autostart entry was registered with", () => {
    expect(startedInBackground(["/opt/agent", "--background"])).toBe(true);
    expect(startedInBackground(["/opt/agent"])).toBe(false);
  });

  it("trusts macOS's own answer, which survives a login item made by hand", () => {
    expect(startedInBackground(["/opt/agent"], { wasOpenedAtLogin: true })).toBe(true);
  });
});
