import { describe, expect, it } from "vitest";
import { executeShellTool } from "../src/agent/shellTool.js";
import type { ToolCall } from "../src/types.js";

describe("executeShellTool", () => {
  it("runs safe shell commands", async () => {
    const result = await executeShellTool({
      cwd: process.cwd(),
      toolCall: toolCall({ command: "printf hello" })
    });

    expect(result.role).toBe("tool");
    expect(result.content).toContain('"stdout":"hello"');
  });

  it("blocks destructive shell commands", async () => {
    const result = await executeShellTool({
      cwd: process.cwd(),
      toolCall: toolCall({ command: "rm -rf ." })
    });

    expect(result.content).toContain("Blocked potentially destructive command");
  });

  it("blocks overbroad multi-file inspection commands", async () => {
    const result = await executeShellTool({
      cwd: process.cwd(),
      toolCall: toolCall({ command: "cat src/cli.ts\ncat src/config.ts\ncat src/types.ts" })
    });

    expect(result.content).toContain("Command is too broad");
  });
});

function toolCall(args: Record<string, unknown>): ToolCall {
  return {
    id: "call_shell",
    type: "function",
    function: {
      name: "run_shell_command",
      arguments: JSON.stringify(args)
    }
  };
}
