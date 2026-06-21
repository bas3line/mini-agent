import { describe, expect, it } from "vitest";
import { buildAgentSystemPrompt } from "../src/agent/systemPrompt.js";

describe("buildAgentSystemPrompt", () => {
  it("treats this code/project as the current workspace", () => {
    const prompt = buildAgentSystemPrompt({ catalog: "", mode: "interactive" });

    expect(prompt).toContain("this code");
    expect(prompt).toContain("current working directory");
    expect(prompt).toContain("Do not ask the user to paste code");
    expect(prompt).toContain("any language or framework");
  });

  it("includes activated skill content for one-shot requests", () => {
    const prompt = buildAgentSystemPrompt({
      catalog: "<available_skills />",
      mode: "one-shot",
      activatedSkillContent: ["Skill instruction body"]
    });

    expect(prompt).toContain("Activated skill instructions");
    expect(prompt).toContain("Skill instruction body");
  });
});
