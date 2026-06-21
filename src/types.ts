export type SkillScope = "project" | "user" | "builtin";

export interface SkillFrontmatter {
  name: string;
  description: string;
  license?: string;
  compatibility?: string;
  metadata?: Record<string, unknown>;
  "allowed-tools"?: string;
}

export interface SkillRecord {
  name: string;
  description: string;
  location: string;
  directory: string;
  scope: SkillScope;
  frontmatter: SkillFrontmatter;
  body: string;
  warnings: string[];
}

export interface ActivatedSkill {
  skill: SkillRecord;
  content: string;
  resources: string[];
}

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
  reasoning?: string;
  reasoning_details?: unknown;
}

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface AssistantMessage {
  role: "assistant";
  content: string | null;
  tool_calls?: ToolCall[];
  reasoning?: string;
  reasoning_details?: unknown;
}

export interface AgentOptions {
  cwd: string;
  prompt: string;
  debug: boolean;
  dryRun: boolean;
  explicitSkill?: string;
}
