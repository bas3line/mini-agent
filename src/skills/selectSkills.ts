import type { ChatMessage, SkillRecord } from "../types.js";
import type { OpenAICompatibleClient } from "../llm/openAICompatibleClient.js";

export interface SkillSelection {
  selected: SkillRecord[];
  rawResponse?: string;
}

export function buildSkillCatalog(skills: SkillRecord[]): string {
  if (skills.length === 0) return "";

  const entries = skills.map((skill) => {
    return [
      "<skill>",
      `<name>${escapeXml(skill.name)}</name>`,
      `<description>${escapeXml(skill.description)}</description>`,
      `<location>${escapeXml(skill.location)}</location>`,
      "</skill>"
    ].join("\n");
  });

  return ["<available_skills>", ...entries, "</available_skills>"].join("\n");
}

export function heuristicSkillSelection(prompt: string, skills: SkillRecord[]): SkillRecord[] {
  const normalizedPrompt = normalize(prompt);
  const selected = new Set<string>();

  for (const skill of skills) {
    const haystack = normalize(`${skill.name} ${skill.description}`);
    const keywords = tokenSet(haystack);
    let score = 0;

    for (const token of tokenSet(normalizedPrompt)) {
      if (keywords.has(token)) score += token.length >= 5 ? 2 : 1;
    }

    if (skill.name === "welcome-me" && /\b(new|newcomer|onboard|onboarding|welcome|getting started|get started|what should i do)\b/.test(normalizedPrompt)) {
      score += 6;
    }

    if (skill.name.includes("changelog") && /\b(changelog|release notes|release|commits?|version|updates?)\b/.test(normalizedPrompt)) {
      score += 6;
    }

    if (skill.name === "writing-plans" && /\b(plan|planning|implementation|requirements|spec|multi step|before coding)\b/.test(normalizedPrompt)) {
      score += 6;
    }

    if (score >= 6) selected.add(skill.name);
  }

  return skills.filter((skill) => selected.has(skill.name));
}

export async function selectSkillsWithModel(
  client: OpenAICompatibleClient,
  prompt: string,
  skills: SkillRecord[]
): Promise<SkillSelection> {
  if (skills.length === 0) return { selected: [] };

  const catalog = buildSkillCatalog(skills);
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: [
        "You are a strict Agent Skills router.",
        "Select only skills that directly match the user's request.",
        "Use progressive disclosure: decide from name and description only.",
        "Return compact JSON only: {\"skills\":[\"skill-name\"]}.",
        "If no skill applies, return {\"skills\":[]}. Do not include explanations.",
        catalog
      ].join("\n\n")
    },
    { role: "user", content: prompt }
  ];

  const rawResponse = await client.chat(messages, { temperature: 0 });
  const selectedNames = parseSelectedNames(rawResponse);
  const byName = new Map(skills.map((skill) => [skill.name, skill]));
  const selected = selectedNames.map((name) => byName.get(name)).filter((skill): skill is SkillRecord => Boolean(skill));

  return { selected, rawResponse };
}

function parseSelectedNames(raw: string): string[] {
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return [];
  try {
    const parsed = JSON.parse(jsonMatch[0]) as { skills?: unknown };
    if (!Array.isArray(parsed.skills)) return [];
    return parsed.skills.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function tokenSet(value: string): Set<string> {
  return new Set(value.split(/\s+/).filter((token) => token.length > 2));
}

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
