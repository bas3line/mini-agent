import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SkillRecord } from "../src/types.js";
import { buildSkillCatalog, heuristicSkillSelection } from "../src/skills/selectSkills.js";

const skills: SkillRecord[] = [
  skill("welcome-me", "Greet and onboard users who say they are new to the project, ask what to do first, request a welcome message, or need getting-started guidance."),
  skill("changelog-generator", "Automatically creates user-facing changelogs from git commits and release notes."),
  skill("writing-plans", "Use when the user has a spec or requirements for a multi-step implementation task and wants an implementation plan before touching code.")
];

describe("heuristicSkillSelection", () => {
  it("selects welcome-me for onboarding prompts", () => {
    const selected = heuristicSkillSelection("I'm new to this project, what should I do?", skills);
    expect(selected.map((item) => item.name)).toEqual(["welcome-me"]);
  });

  it("does not select welcome-me for unrelated prompts", () => {
    const selected = heuristicSkillSelection("what's the weather?", skills);
    expect(selected.map((item) => item.name)).toEqual([]);
  });

  it("selects changelog-generator for release note prompts", () => {
    const selected = heuristicSkillSelection("generate release notes from recent commits", skills);
    expect(selected.map((item) => item.name)).toEqual(["changelog-generator"]);
  });
});

describe("buildSkillCatalog", () => {
  it("includes metadata but not skill bodies", () => {
    const catalog = buildSkillCatalog(skills);
    expect(catalog).toContain("<available_skills>");
    expect(catalog).toContain("<name>welcome-me</name>");
    expect(catalog).not.toContain("Full body instructions");
  });
});

function skill(name: string, description: string): SkillRecord {
  const directory = path.resolve(".skills", name);
  return {
    name,
    description,
    location: path.join(directory, "SKILL.md"),
    directory,
    scope: "project",
    frontmatter: { name, description },
    body: "Full body instructions",
    warnings: []
  };
}
