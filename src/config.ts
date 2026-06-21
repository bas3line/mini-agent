import path from "node:path";
import { config as loadEnv } from "dotenv";
import { z } from "zod";

loadEnv({ path: path.resolve(process.cwd(), ".env") });

const envSchema = z.object({
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  OPENROUTER_BASE_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_MODEL: z.string().min(1).default("anthropic/claude-sonnet-4.5"),
  OPENROUTER_REASONING_ENABLED: z.coerce.boolean().default(true),
  COMMANDCODE_API_KEY: z.string().min(1).optional(),
  COMMANDCODE_BASE_URL: z.string().url().optional(),
  COMMANDCODE_MODEL: z.string().min(1).optional()
});

export type AppConfig = z.infer<typeof envSchema>;

export interface ProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoningEnabled: boolean;
}

export function getConfig(): AppConfig {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issueList = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
    throw new Error(`Invalid configuration. ${issueList}`);
  }
  return parsed.data;
}

export function getProviderConfig(): ProviderConfig {
  const config = getConfig();
  const apiKey = config.OPENROUTER_API_KEY ?? config.COMMANDCODE_API_KEY;
  if (!apiKey) {
    throw new Error("Invalid configuration. OPENROUTER_API_KEY is required.");
  }

  return {
    apiKey,
    baseUrl: config.OPENROUTER_BASE_URL ?? config.COMMANDCODE_BASE_URL ?? "https://openrouter.ai/api/v1",
    model: config.OPENROUTER_MODEL ?? config.COMMANDCODE_MODEL ?? "anthropic/claude-sonnet-4.5",
    reasoningEnabled: config.OPENROUTER_REASONING_ENABLED
  };
}
