import type { ActivatedSkill, ChatMessage, SkillRecord, ToolCall, ToolDefinition } from "../types.js";
import { executeSkillTool, skillToolDefinitions } from "./skillTools.js";
import { executeShellTool, shellToolDefinition } from "./shellTool.js";

export const agentToolDefinitions: ToolDefinition[] = [
  ...skillToolDefinitions,
  shellToolDefinition
];

interface ExecuteAgentToolOptions {
  toolCall: ToolCall;
  skills: SkillRecord[];
  activatedSkillNames: Set<string>;
  cwd: string;
  onActivate?: (activatedSkill: ActivatedSkill) => void;
}

export async function executeAgentTool(options: ExecuteAgentToolOptions): Promise<ChatMessage> {
  if (options.toolCall.function.name === "run_shell_command") {
    return executeShellTool({ toolCall: options.toolCall, cwd: options.cwd });
  }

  return executeSkillTool({
    toolCall: options.toolCall,
    skills: options.skills,
    activatedSkillNames: options.activatedSkillNames,
    onActivate: options.onActivate
  });
}
