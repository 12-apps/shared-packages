/** "Ver tudo numa página" on a device (FUT-9322): a large font's label breaks inside the screen, never past it. */
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TextAction } from "../form-pieces.native";

import { mount } from "./device-fixture.native";

const LABEL = "Ver tudo numa página";

afterEach(cleanup);

describe("a line of words that acts as a button, on a device", () => {
  it("lets its label take the lines it needs, in a holder that shrinks with its row", () => {
    mount(<TextAction label={LABEL} onPress={() => {}} dataTestId="see-all" />);
    expect(getComputedStyle(screen.getByText(LABEL)).textOverflow).not.toBe("ellipsis");
    const holder = getComputedStyle(screen.getByTestId("see-all").parentElement as HTMLElement);
    expect(holder.flexShrink).toBe("1");
    expect(holder.minWidth).toBe("0px");
  });

  it("does what it says when pressed", () => {
    const onPress = vi.fn();
    mount(<TextAction label={LABEL} onPress={onPress} dataTestId="see-all" />);
    fireEvent.click(screen.getByTestId("see-all"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
