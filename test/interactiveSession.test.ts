import { describe, expect, it } from "vitest";
import { InteractiveSession, shellCommandForPrompt } from "../src/agent/interactiveSession.js";
import type { AssistantMessage, ChatMessage, ToolDefinition } from "../src/types.js";

describe("shellCommandForPrompt", () => {
  it("routes file count questions to a shell command", () => {
    expect(shellCommandForPrompt("how many files in this folder?"))
      .toBe("find . -maxdepth 1 -type f | wc -l");
  });

  it("routes file listing questions to ls", () => {
    expect(shellCommandForPrompt("show files in this directory"))
      .toBe("ls -la");
  });

  it("does not route unrelated chat", () => {
    expect(shellCommandForPrompt("hi there")).toBeUndefined();
  });

});

describe("InteractiveSession tool budget", () => {
  it("forces a final answer after repeated tool calls", async () => {
    let callsWithTools = 0;
    const client = {
      getModel: () => "test-model",
      setModel: () => undefined,
      listModels: async () => [],
      createMessage: async (_messages: ChatMessage[], options: { tools?: ToolDefinition[] }): Promise<AssistantMessage> => {
        if (options.tools && callsWithTools < 6) {
          callsWithTools += 1;
          return {
            role: "assistant",
            content: " ",
            tool_calls: [{
              id: `call_${callsWithTools}`,
              type: "function",
              function: {
                name: "run_shell_command",
                arguments: JSON.stringify({ command: "pwd" })
              }
            }]
          };
        }

        return { role: "assistant", content: "Final answer from gathered tool results." };
      }
    };
    const session = new InteractiveSession({
      client: client as never,
      skills: [],
      cwd: process.cwd()
    });

    await expect(session.send("inspect repeatedly")).resolves.toBe("Final answer from gathered tool results.");
    expect(callsWithTools).toBe(4);
  });
});
