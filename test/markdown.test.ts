import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/cli/markdown.js";

describe("renderMarkdown", () => {
  it("removes common markdown emphasis markers in non-TTY output", () => {
    const output = renderMarkdown("**Bold** and *italic* and `code` with [link](https://example.com)");

    expect(output).toContain("Bold");
    expect(output).toContain("italic");
    expect(output).toContain("code");
    expect(output).toContain("link (https://example.com)");
    expect(output).not.toContain("**");
    expect(output).not.toContain("*italic*");
    expect(output).not.toContain("`code`");
  });

  it("renders fenced code blocks without raw Markdown fences", () => {
    const output = renderMarkdown("```bash\ncurl wttr.in\n```");

    expect(output).toContain("bash");
    expect(output).toContain("curl wttr.in");
    expect(output).not.toContain("```");
  });

  it("renders indented fenced code blocks", () => {
    const output = renderMarkdown("  ```bash\n  curl wttr.in\n  ```");

    expect(output).toContain("bash");
    expect(output).toContain("curl wttr.in");
    expect(output).not.toContain("```");
  });

  it("keeps welcome blockquote readable", () => {
    const output = renderMarkdown("> Welcome to our coding agent!");

    expect(output).toBe("| Welcome to our coding agent!");
  });

  it("renders markdown tables without separator rows", () => {
    const output = renderMarkdown("| Script | Command |\n|--------|---------|\n| dev | tsx src/cli.ts |\n---\nFile\n------");

    expect(output).toContain("Script");
    expect(output).toContain("Command");
    expect(output).toContain("dev");
    expect(output).toContain("Script                   Command");
    expect(output).not.toContain("--------");
    expect(output).not.toContain("------");
  });
});
