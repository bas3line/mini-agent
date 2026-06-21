import type { AssistantMessage, ChatMessage, ToolDefinition } from "../types.js";

interface OpenAICompatibleClientOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoningEnabled?: boolean;
}

interface ChatOptions {
  temperature?: number; 
  tools?: ToolDefinition[];
  stream?: boolean;
  onToken?: (token: string) => void;
  onReasoningSummary?: (summary: string) => void;
}

interface ReasoningDetail {
  type?: string;
  summary?: string;
  text?: string;
  data?: string;
  id?: string | null;
  format?: string;
  index?: number;
}

export interface ReasoningStats {
  enabled: boolean;
  request: string;
  detailTypes: Record<string, number>;
  summaries: number;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: AssistantMessage }>;
  error?: { message?: string };
}

interface ChatCompletionChunk {
  choices?: Array<{
    delta?: Partial<AssistantMessage> & {
      tool_calls?: Array<{
        index?: number;
        id?: string;
        type?: "function";
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
      reasoning?: unknown;
      reasoning_details?: unknown;
    };
  }>;
  error?: { message?: string };
}

export interface ProviderModel {
  id: string;
  name?: string;
  context_length?: number;
  owned_by?: string;
}

interface ModelsResponse {
  data?: ProviderModel[];
  error?: { message?: string };
}

export class OpenAICompatibleClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private model: string;
  private readonly reasoningEnabled: boolean;
  private lastReasoningStats: ReasoningStats;

  constructor(options: OpenAICompatibleClientOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.model = options.model;
    this.reasoningEnabled = options.reasoningEnabled ?? false;
    this.lastReasoningStats = this.emptyReasoningStats();
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const message = await this.createMessage(messages, options);
    return message.content ?? "";
  }

  async createMessage(messages: ChatMessage[], options: ChatOptions = {}): Promise<AssistantMessage> {
    this.lastReasoningStats = this.emptyReasoningStats();
    if (options.stream) return this.createStreamingMessage(messages, options);

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: 8192,
        ...(options.tools && options.tools.length > 0 ? { tools: options.tools, tool_choice: "auto" } : {}),
        ...(this.reasoningEnabled ? { reasoning: { max_tokens: 1024, exclude: false } } : {})
      })
    });

    const payload = (await response.json().catch(() => ({}))) as ChatCompletionResponse;
    if (!response.ok) {
      throw new Error(payload.error?.message ?? `Chat completions request failed with ${response.status}.`);
    }

    const message = payload.choices?.[0]?.message;
    if (!message) throw new Error("Chat completions API returned no assistant message.");
    this.recordReasoningDetails(message.reasoning_details);
    return {
      role: "assistant",
      content: message.content ?? null,
      tool_calls: message.tool_calls,
      reasoning: message.reasoning,
      reasoning_details: message.reasoning_details
    };
  }

  private async createStreamingMessage(messages: ChatMessage[], options: ChatOptions): Promise<AssistantMessage> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: options.temperature ?? 0.2,
        stream: true,
        max_tokens: 8192,
        ...(options.tools && options.tools.length > 0 ? { tools: options.tools, tool_choice: "auto" } : {}),
        ...(this.reasoningEnabled ? { reasoning: { max_tokens: 1024, exclude: false } } : {})
      })
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as ChatCompletionResponse;
      throw new Error(payload.error?.message ?? `Chat completions request failed with ${response.status}.`);
    }

    if (!response.body) throw new Error("Chat completions API returned no stream body.");

    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";
    let pendingContent = "";
    let contentStreamingStarted = false;
    const canStreamContentImmediately = !options.tools || options.tools.length === 0;
    const toolCalls: ToolCallBuilder[] = [];
    const reasoningDetails: ReasoningDetail[] = [];

    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const data = trimmed.slice("data:".length).trim();
        if (!data || data === "[DONE]") continue;

        const payload = JSON.parse(data) as ChatCompletionChunk;
        if (payload.error?.message) throw new Error(payload.error.message);

        const delta = payload.choices?.[0]?.delta;
        if (!delta) continue;

        const deltaReasoningDetails = Array.isArray(delta.reasoning_details) ? delta.reasoning_details as ReasoningDetail[] : [];
        for (const detail of deltaReasoningDetails) {
          reasoningDetails.push(detail);
          this.recordReasoningDetail(detail);
          if (detail.type === "reasoning.summary" && detail.summary) {
            options.onReasoningSummary?.(detail.summary);
          }
        }

        if (typeof delta.content === "string" && delta.content.length > 0) {
          content += delta.content;
          pendingContent += delta.content;
          if (canStreamContentImmediately && toolCalls.length === 0 && content.trim().length > 0) {
            options.onToken?.(pendingContent);
            pendingContent = "";
            contentStreamingStarted = true;
          }
        }

        for (const partial of delta.tool_calls ?? []) {
          const index = partial.index ?? toolCalls.length;
          const current = toolCalls[index] ?? { id: "", type: "function", function: { name: "", arguments: "" } };
          if (partial.id) current.id = partial.id;
          if (partial.type) current.type = partial.type;
          if (partial.function?.name) current.function.name += partial.function.name;
          if (partial.function?.arguments) current.function.arguments += partial.function.arguments;
          toolCalls[index] = current;
        }
      }
    }

    const parsedToolCalls = toolCalls
      .filter((toolCall) => toolCall.id && toolCall.function.name)
      .map((toolCall) => ({
        id: toolCall.id,
        type: "function" as const,
        function: {
          name: toolCall.function.name,
          arguments: toolCall.function.arguments
        }
      }));

    const hasToolCalls = parsedToolCalls.length > 0;
    if (!hasToolCalls && !contentStreamingStarted && content.length > 0) {
      options.onToken?.(content);
    }

    return {
      role: "assistant",
      content: content || null,
      tool_calls: hasToolCalls ? parsedToolCalls : undefined
    };
  }

  getModel(): string {
    return this.model;
  }

  setModel(model: string): void {
    this.model = model;
  }

  getReasoningStats(): ReasoningStats {
    return {
      enabled: this.lastReasoningStats.enabled,
      request: this.lastReasoningStats.request,
      detailTypes: { ...this.lastReasoningStats.detailTypes },
      summaries: this.lastReasoningStats.summaries
    };
  }

  async listModels(): Promise<ProviderModel[]> {
    const response = await fetch(`${this.baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      }
    });

    const payload = (await response.json().catch(() => ({}))) as ModelsResponse;
    if (!response.ok) {
      throw new Error(payload.error?.message ?? `Models request failed with ${response.status}.`);
    }

    return payload.data ?? [];
  }

  private emptyReasoningStats(): ReasoningStats {
    return {
      enabled: this.reasoningEnabled,
      request: this.reasoningEnabled ? "reasoning.max_tokens=1024, exclude=false" : "disabled",
      detailTypes: {},
      summaries: 0
    };
  }

  private recordReasoningDetails(value: unknown): void {
    if (!Array.isArray(value)) return;
    for (const detail of value) this.recordReasoningDetail(detail as ReasoningDetail);
  }

  private recordReasoningDetail(detail: ReasoningDetail): void {
    const type = detail.type ?? "unknown";
    this.lastReasoningStats.detailTypes[type] = (this.lastReasoningStats.detailTypes[type] ?? 0) + 1;
    if (type === "reasoning.summary") this.lastReasoningStats.summaries += 1;
  }
}

interface ToolCallBuilder {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}
