import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { discoverSkills } from "../src/skills/discoverSkills.js";

describe("discoverSkills", () => {
  it("discovers skills from .skills directories", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "mini-agent-"));
    const skillDir = path.join(root, ".skills", "welcome-me");
    await mkdir(skillDir, { recursive: true });
    await writeFile(
      path.join(skillDir, "SKILL.md"),
      `---
name: welcome-me
description: Welcome new users.
---

Body.`
    );

    const skills = await discoverSkills({ cwd: root });

    expect(skills).toHaveLength(1);
    expect(skills[0]?.name).toBe("welcome-me");
  });
});
