import { describe, expect, it } from "vitest";
import { runAgent } from "../src/agent/runAgent.js";

describe("runAgent dry run", () => {
  it("selects and activates welcome-me for new project prompts", async () => {
    const output = await runAgent({
      cwd: process.cwd(),
      prompt: "new to this project what should i do",
      debug: false,
      dryRun: true
    });

    expect(output).toContain("Selected skills: welcome-me");
    expect(output).toContain("Activated skills: welcome-me");
    expect(output).toContain("Dry run: no model request was made and no final answer was generated.");
  });

  it("does not activate welcome-me for unrelated prompts", async () => {
    const output = await runAgent({
      cwd: process.cwd(),
      prompt: "what's the weather?",
      debug: false,
      dryRun: true
    });

    expect(output).toContain("Selected skills: none");
    expect(output).toContain("Activated skills: none");
  });
});
