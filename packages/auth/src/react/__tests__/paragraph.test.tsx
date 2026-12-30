import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Paragraph } from "../paragraph";

describe("Paragraph", () => {
  it("is one `p` that carries the id, the role and the words", () => {
    render(<Paragraph id="why" role="alert" dataTestId="refusal" size="sm" color="danger">Senha incorreta</Paragraph>);
    const line = screen.getByRole("alert");
    expect(line.tagName).toBe("P");
    expect(line.id).toBe("why");
    expect(line).toBe(screen.getByTestId("refusal"));
    expect(line.textContent).toBe("Senha incorreta");
  });

  it("has no margin of the browser's, and lays its text out as a block", () => {
    render(<Paragraph dataTestId="note">Nada muda</Paragraph>);
    const { margin, display } = getComputedStyle(screen.getByTestId("note"));
    expect({ margin, display }).toEqual({ margin: "0px", display: "flex" });
  });
});
