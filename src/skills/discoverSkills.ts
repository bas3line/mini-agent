import { promises as fs } from "node:fs";
import path from "node:path";
import type { SkillRecord, SkillScope } from "../types.js";
import { parseSkill } from "./parseSkill.js";

interface DiscoverSkillsOptions {
  cwd: string;
  includeUserSkills?: boolean;
}

const scanDirectories = [".skills", ".agents/skills"];

export async function discoverSkills(options: DiscoverSkillsOptions): Promise<SkillRecord[]> {
  const roots: Array<{ directory: string; scope: SkillScope }> = scanDirectories.map((directory) => ({
    directory: path.resolve(options.cwd, directory),
    scope: "project" as const
  }));

  if (options.includeUserSkills) {
    const home = process.env.HOME;
    if (home) {
      roots.push({ directory: path.resolve(home, ".agents/skills"), scope: "user" });
    }
  }

  const discovered: SkillRecord[] = [];
  for (const root of roots) {
    discovered.push(...(await discoverInRoot(root.directory, root.scope)));
  }

  return applyPrecedence(discovered);
}

async function discoverInRoot(root: string, scope: SkillScope): Promise<SkillRecord[]> {
  const entries = await safeReadDirectory(root);
  const skills: SkillRecord[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === "node_modules" || entry.name === ".git") continue;

    const skillPath = path.join(root, entry.name, "SKILL.md");
    try {
      const content = await fs.readFile(skillPath, "utf8");
      skills.push(parseSkill({ content, location: skillPath, scope }));
    } catch (error) {
      if (isMissingFileError(error)) continue;
      throw error;
    }
  }

  return skills;
}

async function safeReadDirectory(directory: string) {
  try {
    return await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (isMissingFileError(error)) return [];
    throw error;
  }
}

function isMissingFileError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function applyPrecedence(skills: SkillRecord[]): SkillRecord[] {
  const byName = new Map<string, SkillRecord>();
  const priority: Record<SkillScope, number> = { user: 0, builtin: 1, project: 2 };

  for (const skill of skills) {
    const existing = byName.get(skill.name);
    if (!existing || priority[skill.scope] >= priority[existing.scope]) {
      byName.set(skill.name, skill);
    }
  }

  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}
