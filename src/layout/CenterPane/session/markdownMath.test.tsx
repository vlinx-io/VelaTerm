// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown } from "./markdown";
import { createMessageSelectionClipboardContent } from "./selectionCopy";

afterEach(cleanup);

describe("chat math", () => {
  it("renders a Codex display formula immediately after prose", () => {
    const { container } = render(<Markdown text={"A gitár jele:\n\\[\nx(t)=x_1(t)+x_2(t)+\\ldots+x_6(t)\n\\]\nA következő bekezdés."} />);
    expect(container.querySelectorAll('math[display="block"] msub')).toHaveLength(3);
    expect(container.textContent).toContain("A következő bekezdés.");
  });

  it("accepts both inline delimiters and dollar display math", () => {
    const { container } = render(<Markdown text={"Inline \\(x_1\\), $y^2$.\n\n$$\\frac{1}{2}$$"} />);
    expect(container.querySelectorAll("math")).toHaveLength(3);
    expect(container.querySelector('math[display="block"] mfrac')).not.toBeNull();
  });

  it("copies selected math as its original LaTeX in Markdown and TeX text in plain copy", () => {
    const source = "The result is $\\frac{1}{2}$.";
    const { container } = render(<Markdown text={source} />);
    const selection = window.getSelection()!;
    selection.selectAllChildren(container);
    const copied = createMessageSelectionClipboardContent(selection, container);
    expect(copied?.markdown).toBe(source);
    expect(copied?.plainText).toBe("The result is \\frac{1}{2}.");
    selection.removeAllRanges();
  });

  it("renders inline double-dollar formulas inside GFM table cells and CJK prose", () => {
    const { container } = render(
      <Markdown text={"| Formula |\n|---|\n| $$\\frac{1}{2}$$ |\n\n结果是$x_1$和$x_2$。"} />,
    );
    expect(container.querySelector("td math mfrac")).not.toBeNull();
    expect(container.querySelectorAll("math")).toHaveLength(3);
  });

  it("preserves code, shell variables, currency ranges, and invalid TeX", () => {
    const { container } = render(
      <Markdown
        text={
          "$10 to $20. `$x$`\n\nexport PATH=$HOME/bin:$PATH and foo$bar$baz\n\n\\(\\unknowncommand\\)"
        }
      />,
    );
    expect(container.querySelector("math")).toBeNull();
    expect(container.querySelector("code")?.textContent).toBe("$x$");
    expect(container.textContent).toContain("$10 to $20.");
    expect(container.textContent).toContain("export PATH=$HOME/bin:$PATH and foo$bar$baz");
    expect(container.textContent).toContain("\\(\\unknowncommand\\)");
  });
});
