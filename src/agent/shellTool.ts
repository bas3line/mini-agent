import { exec } from "node:child_process";
import { promisify } from "node:util";
import type { ChatMessage, ToolCall, ToolDefinition } from "../types.js";

const execAsync = promisify(exec);

export const shellToolDefinition: ToolDefinition = {
  type: "function",
  function: {
    name: "run_shell_command",
    description: "Run a non-interactive shell command in the current project directory. Use for inspecting files, counting files, running tests, and answering codebase questions.",
    parameters: {
      type: "object",
      properties: {
        command: {
          type: "string",
          description: "The shell command to run. Prefer safe, read-only commands unless the user explicitly asks for changes."
        },
        timeout_ms: {
          type: "number",
          description: "Optional timeout in milliseconds. Defaults to 30000."
        }
      },
      required: ["command"],
      additionalProperties: false
    }
  }
};

interface ExecuteShellToolOptions {
  toolCall: ToolCall;
  cwd: string;
}

export async function executeShellTool(options: ExecuteShellToolOptions): Promise<ChatMessage> {
  const args = parseToolArguments(options.toolCall.function.arguments);
  const command = typeof args.command === "string" ? args.command.trim() : "";
  const timeout = typeof args.timeout_ms === "number" ? Math.min(Math.max(args.timeout_ms, 1000), 120000) : 30000;

  if (!command) {
    return toolMessage(options.toolCall.id, JSON.stringify({ error: "Missing command." }));
  }

  if (isOverbroadCommand(command)) {
    return toolMessage(options.toolCall.id, JSON.stringify({
      error: "Command is too broad. Use one focused inspection command at a time instead of long multi-line or bulk cat commands.",
      command
    }));
  }

  if (isBlockedCommand(command)) {
    return toolMessage(options.toolCall.id, JSON.stringify({ error: "Blocked potentially destructive command.", command }));
  }

  try {
    const result = await execAsync(command, {
      cwd: options.cwd,
      timeout,
      maxBuffer: 1024 * 1024,
      shell: "/bin/zsh"
    });

    return toolMessage(options.toolCall.id, JSON.stringify({
      command,
      exitCode: 0,
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim()
    }));
  } catch (error) {
    const candidate = error as { stdout?: string; stderr?: string; code?: number; signal?: string; message?: string };
    return toolMessage(options.toolCall.id, JSON.stringify({
      command,
      exitCode: candidate.code ?? 1,
      signal: candidate.signal,
      stdout: candidate.stdout?.trim() ?? "",
      stderr: candidate.stderr?.trim() ?? candidate.message ?? "Command failed."
    }));
  }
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
  return { role: "tool", tool_call_id: toolCallId, content };
}

function isBlockedCommand(command: string): boolean {
  return /(^|\s)(rm\s+-rf|sudo\b|mkfs\b|diskutil\b|shutdown\b|reboot\b|:(){:|dd\s+if=)/.test(command);
}

function isOverbroadCommand(command: string): boolean {
  const lineCount = command.split("\n").filter((line) => line.trim()).length;
  const catCount = command.match(/(^|[;&|]\s*)cat\s+/g)?.length ?? 0;

  return lineCount > 2 || catCount > 2 || command.length > 500;
}
