import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseSkill } from "../src/skills/parseSkill.js";

describe("parseSkill", () => {
  it("parses Agent Skills frontmatter and body", () => {
    const skill = parseSkill({
      location: path.resolve(".skills/welcome-me/SKILL.md"),
      content: `---
name: welcome-me
description: Welcome new users.
license: MIT
metadata:
  author: test
---

# Instructions

Say hello.`
    });

    expect(skill.name).toBe("welcome-me");
    expect(skill.description).toBe("Welcome new users.");
    expect(skill.frontmatter.license).toBe("MIT");
    expect(skill.body).toContain("Say hello.");
    expect(skill.warnings).toEqual([]);
  });

  it("warns when name does not match the parent directory", () => {
    const skill = parseSkill({
      location: path.resolve(".skills/actual-name/SKILL.md"),
      content: `---
name: different-name
description: Valid description.
---

Body.`
    });

    expect(skill.warnings).toContain("Name 'different-name' does not match parent directory 'actual-name'.");
  });

  it("rejects missing frontmatter", () => {
    expect(() =>
      parseSkill({
        location: path.resolve(".skills/bad/SKILL.md"),
        content: "# Missing frontmatter"
      })
    ).toThrow(/must start with YAML frontmatter/);
  });
});
