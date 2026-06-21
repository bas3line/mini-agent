import type { ActivatedSkill, ChatMessage, SkillRecord, ToolCall, ToolDefinition } from "../types.js";
import { activateSkill } from "../skills/activateSkills.js";

export const skillToolDefinitions: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "list_skills",
      description: "List available Agent Skills metadata without loading full skill instructions.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "activate_skill",
      description: "Load the full instructions for a relevant Agent Skill by exact skill name.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Exact skill name from the available skills catalog."
          }
        },
        required: ["name"],
        additionalProperties: false
      }
    }
  }
];

interface ExecuteSkillToolOptions {
  toolCall: ToolCall;
  skills: SkillRecord[];
  activatedSkillNames: Set<string>;
  onActivate?: (activatedSkill: ActivatedSkill) => void;
}

export async function executeSkillTool(options: ExecuteSkillToolOptions): Promise<ChatMessage> {
  const { toolCall, skills, activatedSkillNames, onActivate } = options;
  const name = toolCall.function.name;

  if (name === "list_skills") {
    return toolMessage(toolCall.id, JSON.stringify(skills.map(toCatalogEntry), null, 2));
  }

  if (name === "activate_skill") {
    const args = parseToolArguments(toolCall.function.arguments);
    const skillName = typeof args.name === "string" ? args.name : "";
    const skill = skills.find((candidate) => candidate.name === skillName);

    if (!skill) {
      return toolMessage(toolCall.id, JSON.stringify({ error: `Skill '${skillName}' was not found.` }));
    }

    if (activatedSkillNames.has(skill.name)) {
      return toolMessage(toolCall.id, JSON.stringify({ status: "already_active", name: skill.name }));
    }

    const activated = await activateSkill(skill);
    activatedSkillNames.add(skill.name);
    onActivate?.(activated);
    return toolMessage(toolCall.id, activated.content);
  }

  return toolMessage(toolCall.id, JSON.stringify({ error: `Unknown tool '${name}'.` }));
}

function parseToolArguments(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function toolMessage(toolCallId: string, content: string): ChatMessage {
  return {
    role: "tool",
    tool_call_id: toolCallId,
    content
  };
}

function toCatalogEntry(skill: SkillRecord) {
  return {
    name: skill.name,
    description: skill.description,
    location: skill.location
  };
}
