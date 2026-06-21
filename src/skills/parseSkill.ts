import path from "node:path";
import yaml from "js-yaml";
import type { SkillFrontmatter, SkillRecord, SkillScope } from "../types.js";

const skillNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface ParseSkillInput {
  content: string;
  location: string;
  scope?: SkillScope;
}

export function parseSkill({ content, location, scope = "project" }: ParseSkillInput): SkillRecord {
  const { rawFrontmatter, body } = splitFrontmatter(content, location);
  const frontmatter = parseFrontmatter(rawFrontmatter, location);
  const directory = path.dirname(location);
  const directoryName = path.basename(directory);
  const warnings = validateFrontmatter(frontmatter, directoryName);

  if (!frontmatter.name || !frontmatter.description) {
    throw new Error(`Skill at ${location} must include non-empty name and description frontmatter fields.`);
  }

  return {
    name: frontmatter.name,
    description: frontmatter.description,
    location,
    directory,
    scope,
    frontmatter,
    body: body.trim(),
    warnings
  };
}

function splitFrontmatter(content: string, location: string): { rawFrontmatter: string; body: string } {
  if (!content.startsWith("---\n") && !content.startsWith("---\r\n")) {
    throw new Error(`Skill at ${location} must start with YAML frontmatter delimited by ---.`);
  }

  const normalized = content.replace(/\r\n/g, "\n");
  const closingIndex = normalized.indexOf("\n---\n", 4);
  if (closingIndex === -1) {
    throw new Error(`Skill at ${location} is missing closing YAML frontmatter delimiter.`);
  }

  return {
    rawFrontmatter: normalized.slice(4, closingIndex),
    body: normalized.slice(closingIndex + "\n---\n".length)
  };
}

function parseFrontmatter(raw: string, location: string): SkillFrontmatter {
  const parsed = yaml.load(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Skill at ${location} has invalid YAML frontmatter.`);
  }

  const candidate = parsed as Record<string, unknown>;
  const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
  const description = typeof candidate.description === "string" ? candidate.description.trim() : "";

  return {
    ...candidate,
    name,
    description
  } as SkillFrontmatter;
}

export function validateFrontmatter(frontmatter: SkillFrontmatter, directoryName: string): string[] {
  const warnings: string[] = [];

  if (!frontmatter.name) warnings.push("Missing required name field.");
  if (!frontmatter.description) warnings.push("Missing required description field.");
  if (frontmatter.name.length > 64) warnings.push("Name exceeds 64 characters.");
  if (frontmatter.description.length > 1024) warnings.push("Description exceeds 1024 characters.");
  if (frontmatter.compatibility && frontmatter.compatibility.length > 500) {
    warnings.push("Compatibility exceeds 500 characters.");
  }
  if (frontmatter.name && !skillNamePattern.test(frontmatter.name)) {
    warnings.push("Name must use lowercase letters, numbers, and single hyphens only.");
  }
  if (frontmatter.name && frontmatter.name !== directoryName) {
    warnings.push(`Name '${frontmatter.name}' does not match parent directory '${directoryName}'.`);
  }

  return warnings;
}
