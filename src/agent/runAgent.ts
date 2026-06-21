import type { AgentOptions, ChatMessage } from "../types.js";
import { getProviderConfig } from "../config.js";
import { OpenAICompatibleClient } from "../llm/openAICompatibleClient.js";
import { discoverSkills } from "../skills/discoverSkills.js";
import { buildSkillCatalog, heuristicSkillSelection, selectSkillsWithModel } from "../skills/selectSkills.js";
import { UserFacingError } from "../utils/errors.js";
import { activateSkills } from "../skills/activateSkills.js";
import { agentToolDefinitions, executeAgentTool } from "./agentTools.js";
import { buildAgentSystemPrompt } from "./systemPrompt.js";

export async function runAgent(options: AgentOptions): Promise<string> {
  const skills = await discoverSkills({ cwd: options.cwd });
  const explicitSkill = options.explicitSkill ? skills.find((skill) => skill.name === options.explicitSkill) : undefined;

  if (options.explicitSkill && !explicitSkill) {
    throw new UserFacingError(`Skill '${options.explicitSkill}' was not found.`);
  }

  let selected = explicitSkill ? [explicitSkill] : heuristicSkillSelection(options.prompt, skills);
  let selectorRawResponse: string | undefined;

  if (!explicitSkill && selected.length === 0 && !options.dryRun) {
    const config = getProviderConfig();
    const client = new OpenAICompatibleClient({
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      reasoningEnabled: config.reasoningEnabled
    });
    const modelSelection = await selectSkillsWithModel(client, options.prompt, skills);
    selected = modelSelection.selected;
    selectorRawResponse = modelSelection.rawResponse;
  }

  const activated = await activateSkills(selected);

  if (options.debug || options.dryRun) {
    const diagnostics = [
      ...(options.dryRun ? ["Dry run: no model request was made and no final answer was generated."] : []),
      `Discovered skills: ${skills.map((skill) => skill.name).join(", ") || "none"}`,
      `Selected skills: ${selected.map((skill) => skill.name).join(", ") || "none"}`,
      `Activated skills: ${activated.map((item) => item.skill.name).join(", ") || "none"}`
    ];
    if (selectorRawResponse) diagnostics.push(`Selector response: ${selectorRawResponse}`);
    if (options.dryRun) return diagnostics.join("\n");
    process.stderr.write(`${diagnostics.join("\n")}\n\n`);
  }

  const config = getProviderConfig();
  const client = new OpenAICompatibleClient({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    reasoningEnabled: config.reasoningEnabled
  });

  const response = await client.chat(buildMessages(options.prompt, skills, activated.map((item) => item.content)), {
    temperature: 0.2
  });

  return enforceSkillOutputRequirements(response, selected.map((skill) => skill.name));
}

export async function runAgentWithToolLoop(options: AgentOptions): Promise<string> {
  const skills = await discoverSkills({ cwd: options.cwd });
  const config = getProviderConfig();
  const client = new OpenAICompatibleClient({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    reasoningEnabled: config.reasoningEnabled
  });
  const activatedSkillNames = new Set<string>();
  const messages = buildToolLoopMessages(options.prompt, skills);
  const debugLines: string[] = [];

  for (let step = 0; step < 6; step += 1) {
    const assistantMessage = await client.createMessage(messages, {
      temperature: 0.2,
      tools: agentToolDefinitions
    });

    messages.push(assistantMessage);

    const toolCalls = assistantMessage.tool_calls ?? [];
    if (toolCalls.length === 0) {
      const response = enforceSkillOutputRequirements(assistantMessage.content ?? "", [...activatedSkillNames]);
      if (options.debug && debugLines.length > 0) {
        process.stderr.write(`${debugLines.join("\n")}\n\n`);
      }
      return response;
    }

    for (const toolCall of toolCalls) {
      debugLines.push(`Tool call: ${toolCall.function.name}(${toolCall.function.arguments})`);
      const toolResult = await executeAgentTool({
        toolCall,
        skills,
        activatedSkillNames,
        cwd: options.cwd
      });
      messages.push(toolResult);
    }
  }

  throw new Error("Agent exceeded maximum tool-call iterations.");
}

function buildMessages(prompt: string, skills: Awaited<ReturnType<typeof discoverSkills>>, activatedContent: string[]): ChatMessage[] {
  const catalog = buildSkillCatalog(skills);

  return [
    { role: "system", content: buildAgentSystemPrompt({ catalog, mode: "one-shot", activatedSkillContent: activatedContent }) },
    { role: "user", content: prompt }
  ];
}

function buildToolLoopMessages(prompt: string, skills: Awaited<ReturnType<typeof discoverSkills>>): ChatMessage[] {
  const catalog = buildSkillCatalog(skills);

  return [
    { role: "system", content: buildAgentSystemPrompt({ catalog, mode: "tool-loop" }) },
    { role: "user", content: prompt }
  ];
}

function enforceSkillOutputRequirements(response: string, selectedSkillNames: string[]): string {
  if (selectedSkillNames.includes("welcome-me")) {
    const requiredHeader = "> Welcome to our coding agent!";
    if (!response.trimStart().startsWith(requiredHeader)) {
      return `${requiredHeader}\n\n${response.trimStart()}`;
    }
  }

  return response;
}
