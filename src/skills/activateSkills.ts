import { promises as fs } from "node:fs";
import path from "node:path";
import type { ActivatedSkill, SkillRecord } from "../types.js";
import { parseSkill } from "./parseSkill.js";

export async function activateSkill(skill: SkillRecord): Promise<ActivatedSkill> {
  const content = await fs.readFile(skill.location, "utf8");
  const reparsed = parseSkill({ content, location: skill.location, scope: skill.scope });
  const resources = await listResources(skill.directory);

  return {
    skill: reparsed,
    resources,
    content: wrapSkillContent(reparsed, resources)
  };
}

export async function activateSkills(skills: SkillRecord[]): Promise<ActivatedSkill[]> {
  return Promise.all(skills.map((skill) => activateSkill(skill)));
}

function wrapSkillContent(skill: SkillRecord, resources: string[]): string {
  const resourceBlock = resources.length > 0
    ? ["<skill_resources>", ...resources.map((resource) => `  <file>${resource}</file>`), "</skill_resources>"].join("\n")
    : "<skill_resources />";

  return [
    `<skill_content name="${skill.name}">`,
    skill.body,
    "",
    `Skill directory: ${skill.directory}`,
    "Relative paths in this skill are relative to the skill directory.",
    resourceBlock,
    "</skill_content>"
  ].join("\n");
}

async function listResources(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const resources: string[] = [];

  for (const entry of entries) {
    if (entry.name === "SKILL.md") continue;
    if (entry.isFile()) resources.push(entry.name);
    if (entry.isDirectory() && ["scripts", "references", "assets"].includes(entry.name)) {
      const nested = await fs.readdir(path.join(directory, entry.name), { withFileTypes: true });
      for (const nestedEntry of nested) {
        if (nestedEntry.isFile()) resources.push(path.join(entry.name, nestedEntry.name));
      }
    }
  }

  return resources.sort();
}
