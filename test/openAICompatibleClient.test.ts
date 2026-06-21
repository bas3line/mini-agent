import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAICompatibleClient } from "../src/llm/openAICompatibleClient.js";

describe("OpenAICompatibleClient streaming", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("streams normal content chunks incrementally", async () => {
    mockFetchStream([
      { choices: [{ delta: { content: "Hi" } }] },
      { choices: [{ delta: { content: " there" } }] }
    ]);
    const tokens: string[] = [];
    const client = new OpenAICompatibleClient({ apiKey: "test", baseUrl: "https://example.com", model: "test" });

    const message = await client.createMessage([{ role: "user", content: "hi" }], {
      stream: true,
      onToken: (token) => tokens.push(token)
    });

    expect(message.content).toBe("Hi there");
    expect(tokens.join("")).toBe("Hi there");
  });

  it("does not stream whitespace-only content from tool-call messages", async () => {
    mockFetchStream([
      { choices: [{ delta: { content: "  " } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "run_shell_command", arguments: "{\"command\":" } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "\"pwd\"}" } }] } }] }
    ]);
    const tokens: string[] = [];
    const client = new OpenAICompatibleClient({ apiKey: "test", baseUrl: "https://example.com", model: "test" });

    const message = await client.createMessage([{ role: "user", content: "pwd" }], {
      stream: true,
      onToken: (token) => tokens.push(token)
    });

    expect(tokens).toEqual([]);
    expect(message.tool_calls?.[0]?.function.name).toBe("run_shell_command");
    expect(message.tool_calls?.[0]?.function.arguments).toBe("{\"command\":\"pwd\"}");
  });

  it("does not stream textual preambles from messages that later call tools", async () => {
    mockFetchStream([
      { choices: [{ delta: { content: "I'll inspect first." } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "run_shell_command", arguments: "{\"command\":" } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "\"ls\"}" } }] } }] }
    ]);
    const tokens: string[] = [];
    const client = new OpenAICompatibleClient({ apiKey: "test", baseUrl: "https://example.com", model: "test" });

    const message = await client.createMessage([{ role: "user", content: "inspect" }], {
      stream: true,
      tools: [{ type: "function", function: { name: "run_shell_command", description: "Run command", parameters: {} } }],
      onToken: (token) => tokens.push(token)
    });

    expect(tokens).toEqual([]);
    expect(message.content).toBe("I'll inspect first.");
    expect(message.tool_calls?.[0]?.function.name).toBe("run_shell_command");
  });
});

function mockFetchStream(chunks: unknown[]): void {
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: 200 })));
}
