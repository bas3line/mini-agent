import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { executeSkillTool } from "../src/agent/skillTools.js";
import { parseSkill } from "../src/skills/parseSkill.js";
import type { ToolCall } from "../src/types.js";

describe("executeSkillTool", () => {
  it("activates a skill from a tool call", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "mini-agent-tool-"));
    const skillDir = path.join(root, "welcome-me");
    await mkdir(skillDir, { recursive: true });
    const skillPath = path.join(skillDir, "SKILL.md");
    const content = `---
name: welcome-me
description: Welcome new users.
---

# Welcome

> Welcome to our coding agent!`;
    await writeFile(skillPath, content);

    const skill = parseSkill({ content, location: skillPath });
    const activatedSkillNames = new Set<string>();
    const result = await executeSkillTool({
      toolCall: toolCall("activate_skill", { name: "welcome-me" }),
      skills: [skill],
      activatedSkillNames
    });

    expect(result.role).toBe("tool");
    expect(result.content).toContain("<skill_content name=\"welcome-me\">");
    expect(result.content).toContain("> Welcome to our coding agent!");
    expect(activatedSkillNames.has("welcome-me")).toBe(true);
  });
});

function toolCall(name: string, args: Record<string, unknown>): ToolCall {
  return {
    id: "call_1",
    type: "function",
    function: {
      name,
      arguments: JSON.stringify(args)
    }
  };
}
