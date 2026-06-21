import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activateSkill } from "../src/skills/activateSkills.js";
import { parseSkill } from "../src/skills/parseSkill.js";

describe("activateSkill", () => {
  it("loads full skill content only during activation and lists resources", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "mini-agent-"));
    const skillDir = path.join(root, "welcome-me");
    await mkdir(path.join(skillDir, "references"), { recursive: true });
    const skillPath = path.join(skillDir, "SKILL.md");
    const content = `---
name: welcome-me
description: Welcome new users.
---

# Welcome

> Welcome to our coding agent!`;
    await writeFile(skillPath, content);
    await writeFile(path.join(skillDir, "references", "README.md"), "reference");

    const skill = parseSkill({ content, location: skillPath });
    const activated = await activateSkill(skill);

    expect(activated.content).toContain("<skill_content name=\"welcome-me\">");
    expect(activated.content).toContain("> Welcome to our coding agent!");
    expect(activated.resources).toEqual(["references/README.md"]);
  });
});
