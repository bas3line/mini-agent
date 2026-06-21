import type { ChatMessage, SkillRecord, ToolCall } from "../types.js";
import type { OpenAICompatibleClient } from "../llm/openAICompatibleClient.js";
import { buildSkillCatalog } from "../skills/selectSkills.js";
import { agentToolDefinitions, executeAgentTool } from "./agentTools.js";
import { buildAgentSystemPrompt } from "./systemPrompt.js";

interface InteractiveSessionOptions {
  client: OpenAICompatibleClient;
  skills: SkillRecord[];
  cwd: string;
  debug?: boolean;
  onStatus?: (message: string, detail?: string) => void;
}

interface SendOptions {
  onToken?: (token: string) => void;
  onReasoningSummary?: (summary: string) => void;
}

export class InteractiveSession {
  private readonly client: OpenAICompatibleClient;
  private readonly skills: SkillRecord[];
  private readonly cwd: string;
  private debug: boolean;
  private readonly onStatus?: (message: string, detail?: string) => void;
  private readonly activatedSkillNames = new Set<string>();
  private messages: ChatMessage[];

  constructor(options: InteractiveSessionOptions) {
    this.client = options.client;
    this.skills = options.skills;
    this.cwd = options.cwd;
    this.debug = options.debug ?? false;
    this.onStatus = options.onStatus;
    this.messages = [this.buildSystemMessage()];
  }

  listSkills(): string {
    if (this.skills.length === 0) return "No skills discovered.";
    return this.skills.map((skill) => `${skill.name}: ${skill.description}`).join("\n");
  }

  getModel(): string {
    return this.client.getModel();
  }

  setModel(model: string): void {
    this.client.setModel(model);
  }

  async listModels(filter?: string): Promise<string> {
    const normalizedFilter = filter?.toLowerCase();
    const models = await this.client.listModels();
    const matching = models
      .filter((model) => !normalizedFilter || model.id.toLowerCase().includes(normalizedFilter) || model.name?.toLowerCase().includes(normalizedFilter))
      .slice(0, 30);

    if (matching.length === 0) return "No matching models found.";

    return matching.map((model) => {
      const label = model.name && model.name !== model.id ? ` (${model.name})` : "";
      const context = model.context_length ? ` - ${model.context_length.toLocaleString()} ctx` : "";
      return `${model.id}${label}${context}`;
    }).join("\n");
  }

  setDebug(enabled: boolean): void {
    this.debug = enabled;
  }

  getDebug(): boolean {
    return this.debug;
  }

  status(): string {
    return [
      `model: ${this.getModel()}`,
      `skills: ${this.skills.map((skill) => skill.name).join(", ") || "none"}`,
      `active skills: ${[...this.activatedSkillNames].join(", ") || "none"}`,
      `debug: ${this.debug ? "on" : "off"}`,
      `messages: ${this.messages.length}`
    ].join("\n");
  }

  reasoningStatus(): string {
    const stats = this.client.getReasoningStats();
    const detailTypes = Object.entries(stats.detailTypes)
      .map(([type, count]) => `${type}: ${count}`)
      .join(", ") || "none observed yet";

    return [
      `enabled: ${stats.enabled ? "yes" : "no"}`,
      `request: ${stats.request}`,
      `last response detail types: ${detailTypes}`,
      `displayed summaries: ${stats.summaries}`,
      "display policy: provider reasoning.summary is shown; raw reasoning.text is not printed"
    ].join("\n");
  }

  clear(): void {
    this.messages = [this.buildSystemMessage()];
    this.activatedSkillNames.clear();
  }

  async send(prompt: string, options: SendOptions = {}): Promise<string> {
    this.messages.push({ role: "user", content: prompt });
    const usedPreflight = await this.runPreflightToolIfNeeded(prompt);
    let toolCallCount = 0;
    let finalAnswerRequested = false;

    if (usedPreflight) {
      this.messages.push({
        role: "user",
        content: "A quick project snapshot has already been gathered. If it is enough, answer now. If it is not enough, use at most two focused follow-up tool calls before answering."
      });
    }

    for (let step = 0; step < 8; step += 1) {
      const toolsAllowed = !finalAnswerRequested && step < 4 && toolCallCount < 6;
      if (!toolsAllowed && !finalAnswerRequested) {
        this.messages.push({
          role: "user",
          content: "Answer now using the tool results already provided. Do not call more tools. Do not say you will inspect anything; inspection is already complete."
        });
        finalAnswerRequested = true;
      }

      const assistantMessage = await this.client.createMessage(this.messages, {
        temperature: 0.2,
        tools: toolsAllowed ? agentToolDefinitions : undefined,
        stream: true,
        onToken: finalAnswerRequested ? undefined : options.onToken,
        onReasoningSummary: options.onReasoningSummary
      });

      const toolCalls = assistantMessage.tool_calls ?? [];
      if (!toolsAllowed && toolCalls.length > 0) {
        this.messages.push({
          role: "user",
          content: "Tool calls are not available now. Write the final answer in plain text using the previous tool results."
        });
        continue;
      }

      this.messages.push(assistantMessage);

      if (toolCalls.length === 0) {
        const rawResponse = finalAnswerRequested ? stripStaleInspectionPreface(assistantMessage.content ?? "") : assistantMessage.content ?? "";
        const response = this.enforceSessionRequirements(rawResponse);
        return response;
      }

      for (const toolCall of toolCalls) {
        toolCallCount += 1;
        this.onStatus?.("tool", formatToolCall(toolCall.function.name, toolCall.function.arguments));
        if (this.debug) {
          process.stderr.write(`[tool] ${toolCall.function.name} ${toolCall.function.arguments}\n`);
        }

        const toolResult = await executeAgentTool({
          toolCall,
          skills: this.skills,
          activatedSkillNames: this.activatedSkillNames,
          cwd: this.cwd
        });
        this.onStatus?.("result", formatToolResult(toolResult.content));
        this.messages.push(toolResult);
      }
    }

    throw new Error("Agent exceeded maximum tool-call iterations.");
  }

  private async runPreflightToolIfNeeded(prompt: string): Promise<boolean> {
    const command = shellCommandForPrompt(prompt);
    if (!command) return false;

    const toolCall: ToolCall = {
      id: `preflight_${Date.now()}`,
      type: "function",
      function: {
        name: "run_shell_command",
        arguments: JSON.stringify({ command })
      }
    };

    this.messages.push({
      role: "assistant",
      content: null,
      tool_calls: [toolCall]
    });
    this.onStatus?.("tool", command);
    const toolResult = await executeAgentTool({
      toolCall,
      skills: this.skills,
      activatedSkillNames: this.activatedSkillNames,
      cwd: this.cwd
    });
    this.onStatus?.("result", formatToolResult(toolResult.content));
    this.messages.push(toolResult);
    return true;
  }

  private buildSystemMessage(): ChatMessage {
    const catalog = buildSkillCatalog(this.skills);
    return {
      role: "system",
      content: buildAgentSystemPrompt({ catalog, mode: "interactive" })
    };
  }

  private enforceSessionRequirements(response: string): string {
    if (this.activatedSkillNames.has("welcome-me")) {
      const requiredHeader = "> Welcome to our coding agent!";
      if (!response.trimStart().startsWith(requiredHeader)) {
        return `${requiredHeader}\n\n${response.trimStart()}`;
      }
    }

    return response;
  }
}

export function shellCommandForPrompt(prompt: string): string | undefined {
  const normalized = prompt.toLowerCase().replace(/\s+/g, " ").trim();

  if (/\b(how many|count)\b.*\b(files?|items?)\b.*\b(folder|directory|here|current)\b/.test(normalized)) {
    return "find . -maxdepth 1 -type f | wc -l";
  }

  if (/\b(list|show)\b.*\b(files?|folder|directory)\b/.test(normalized)) {
    return "ls -la";
  }

  if (/\b(where am i|current directory|pwd)\b/.test(normalized)) {
    return "pwd";
  }

  if (/\b(git status|status of git|working tree)\b/.test(normalized)) {
    return "git status --short";
  }

  if (/\b(package scripts|npm scripts|available scripts|scripts in package)\b/.test(normalized)) {
    return "node -e \"const p=require('./package.json'); console.log(Object.keys(p.scripts||{}).join('\\n'))\"";
  }

  return undefined;
}

function formatToolCall(name: string, rawArguments: string): string {
  try {
    const args = JSON.parse(rawArguments) as Record<string, unknown>;
    if (name === "run_shell_command" && typeof args.command === "string") return args.command;
    if (name === "activate_skill" && typeof args.name === "string") return args.name;
  } catch {
    return name;
  }

  return name;
}

function formatToolResult(content: string | null | undefined): string {
  if (!content) return "empty";

  try {
    const parsed = JSON.parse(content) as { exitCode?: number; stdout?: string; stderr?: string; error?: string; status?: string; name?: string } | Array<{ name?: string }>;
    if (Array.isArray(parsed)) {
      const names = parsed.map((entry) => entry.name).filter(Boolean).join(", ");
      return names ? `${parsed.length} skills: ${truncate(names, 80)}` : `${parsed.length} items`;
    }
    if (parsed.error) return parsed.error;
    if (parsed.status && parsed.name) return `${parsed.name}: ${parsed.status}`;
    const output = parsed.stdout || parsed.stderr || "no output";
    const firstLine = output.split("\n").find((line) => line.trim())?.trim() ?? "no output";
    const suffix = typeof parsed.exitCode === "number" ? ` (exit ${parsed.exitCode})` : "";
    return `${truncate(firstLine, 100)}${suffix}`;
  } catch {
    return truncate(content.replace(/\s+/g, " ").trim(), 100);
  }
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1)}…`;
}

function stripStaleInspectionPreface(response: string): string {
  return response
    .replace(/^\s*(?:I['’]ll|I will) inspect[^.?!]*[.?!]\s*/i, "")
    .trimStart();
}
