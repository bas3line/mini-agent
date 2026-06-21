import { writeFile } from "node:fs/promises";
import { stdin as input, stdout as output } from "node:process";
import readline from "node:readline/promises";
import { getProviderConfig } from "../config.js";
import { InteractiveSession } from "../agent/interactiveSession.js";
import { discoverSkills } from "../skills/discoverSkills.js";
import { OpenAICompatibleClient } from "../llm/openAICompatibleClient.js";
import { assistantBlock, color, errorBlock, renderHeader, section, status } from "./ui.js";
import { askWithSlashMenu, type SlashCommandItem } from "./slashPrompt.js";
import { renderMarkdown } from "./markdown.js";
import { StatusAnimator } from "./statusAnimator.js";

interface StartInteractiveOptions {
  cwd: string;
  debug: boolean;
}

interface InteractiveState {
  history: string[];
  transcript: Array<{ role: "user" | "agent"; content: string }>;
  lastPrompt?: string;
}

interface SendResult {
  display: string;
  transcript: string;
  alreadyRendered: boolean;
}

const commandItems: SlashCommandItem[] = [
  { name: "/help", description: "Show commands and shortcuts" },
  { name: "/model", args: "[id]", description: "Show or switch the active model" },
  { name: "/models", args: "[filter]", description: "Search OpenRouter models" },
  { name: "/skills", description: "List discovered Agent Skills" },
  { name: "/skill", args: "<name> [prompt]", description: "Force a skill-oriented request" },
  { name: "/welcome", description: "Run the welcome-me skill" },
  { name: "/status", description: "Show model, active skills, debug, and message count" },
  { name: "/reasoning", description: "Show reasoning-token config and last response metadata" },
  { name: "/history", description: "Show prompts from this session" },
  { name: "/retry", description: "Run the previous user prompt again" },
  { name: "/save", args: "[file]", description: "Save the chat transcript as Markdown" },
  { name: "/export", args: "[file]", description: "Alias for /save" },
  { name: "/debug", description: "Toggle tool-call debug output" },
  { name: "/clear", description: "Clear chat context" },
  { name: "/new", description: "Alias for /clear" },
  { name: "/exit", description: "Quit" }
];

export async function startInteractive(options: StartInteractiveOptions): Promise<void> {
  const skills = await discoverSkills({ cwd: options.cwd });
  const config = getProviderConfig();
  const client = new OpenAICompatibleClient({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    reasoningEnabled: config.reasoningEnabled
  });
  const animator = new StatusAnimator(output);
  const session = new InteractiveSession({
    client,
    skills,
    cwd: options.cwd,
    debug: options.debug,
    onStatus: (message, detail) => animator.start(message, detail)
  });
  const state: InteractiveState = { history: [], transcript: [] };
  let interrupted = false;
  const onSigint = () => {
    interrupted = true;
    output.write("\n^C\n");
    process.exit(130);
  };
  process.on("SIGINT", onSigint);

  try {
    output.write(renderHeader(config.model, skills.map((skill) => skill.name)));

    if (!input.isTTY) {
      const rl = readline.createInterface({ input, output, terminal: false });
      try {
        for await (const rawLine of rl) {
          if (interrupted) break;
          const line = rawLine.trim();
          if (!line) continue;
          const shouldContinue = await handleLine(line, session, state, animator);
          if (!shouldContinue) break;
        }
      } finally {
        rl.close();
      }
      return;
    }

    while (!interrupted) {
      const line = (await askWithSlashMenu({ input, output, commands: commandItems }))?.trim();
      if (line === null || line === "/exit" || line === "/quit") break;
      if (!line) continue;

      const shouldContinue = await handleLine(line, session, state, animator);
      if (!shouldContinue) break;
    }
  } finally {
    animator.stop();
    process.off("SIGINT", onSigint);
  }
}

async function handleLine(line: string, session: InteractiveSession, state: InteractiveState, animator: StatusAnimator): Promise<boolean> {
  const bareCommand = normalizeBareCommand(line);
  if (bareCommand) {
    return handleCommand(bareCommand, session, state, animator);
  }

  if (line.startsWith("/")) {
    return handleCommand(line, session, state, animator);
  }

  await sendAndRender(session, state, line, animator);
  return true;
}

function normalizeBareCommand(line: string): string | undefined {
  const normalized = line.trim().toLowerCase();
  const aliases: Record<string, string> = {
    clear: "/clear",
    cls: "/clear",
    help: "/help",
    exit: "/exit",
    quit: "/exit",
    status: "/status",
    reasoning: "/reasoning",
    history: "/history",
    retry: "/retry",
    skills: "/skills",
    models: "/models",
    model: "/model",
    save: "/save",
    export: "/export"
  };

  return aliases[normalized];
}

async function handleCommand(line: string, session: InteractiveSession, state: InteractiveState, animator: StatusAnimator): Promise<boolean> {
  const [command, ...rest] = line.split(/\s+/);
  const args = rest.join(" ").trim();

  switch (command) {
    case "/help":
    case "/":
      output.write(section("commands", helpText()));
      return true;
    case "/skills":
      output.write(section("available skills", session.listSkills()));
      return true;
    case "/status":
      output.write(section("session", session.status()));
      return true;
    case "/reasoning":
      output.write(section("reasoning", session.reasoningStatus()));
      return true;
    case "/history":
      output.write(section("history", renderHistory(state.history)));
      return true;
    case "/debug":
      session.setDebug(!session.getDebug());
      output.write(`${color.green("debug")} ${session.getDebug() ? "on" : "off"}\n\n`);
      return true;
    case "/model":
      if (!args) {
        output.write(section("active model", session.getModel()));
        output.write(`${color.gray("Use /models [filter] to list models or /model <id> to switch.")}\n\n`);
        return true;
      }
      session.setModel(args);
      output.write(`${color.green("model set")} ${args}\n\n`);
      return true;
    case "/models":
      output.write(status("fetching models", args || undefined));
      output.write(section("models", await safeModels(session, args || undefined)));
      return true;
    case "/clear":
    case "/new":
      session.clear();
      state.transcript = [];
      if (output.isTTY) output.write("\x1b[2J\x1b[H");
      output.write(`${color.green("session cleared")}\n\n`);
      return true;
    case "/skill": {
      const [skillName, ...promptParts] = args.split(/\s+/);
      if (!skillName) {
        output.write(errorBlock("Missing skill name. Try /skills or /skill welcome-me."));
        return true;
      }
      const prompt = promptParts.join(" ") || `Use the ${skillName} skill.`;
      await sendAndRender(session, state, `Activate skill '${skillName}' and answer this request: ${prompt}`, animator);
      return true;
    }
    case "/welcome":
      await sendAndRender(session, state, "Activate skill 'welcome-me' and welcome me to the project.", animator);
      return true;
    case "/retry":
      if (!state.lastPrompt) {
        output.write(errorBlock("Nothing to retry yet."));
        return true;
      }
      await sendAndRender(session, state, state.lastPrompt, animator);
      return true;
    case "/save":
    case "/export":
      output.write(await saveTranscript(state, args || undefined));
      return true;
    case "/exit":
    case "/quit":
      return false;
    default:
      output.write(errorBlock(`Unknown command '${command}'. Type / to open the command menu.`));
      return true;
  }
}

async function sendAndRender(session: InteractiveSession, state: InteractiveState, prompt: string, animator: StatusAnimator): Promise<void> {
  state.history.push(prompt);
  state.lastPrompt = prompt;
  state.transcript.push({ role: "user", content: prompt });
  const response = await safeSend(session, prompt, animator);
  state.transcript.push({ role: "agent", content: response.transcript });
  if (!response.alreadyRendered) output.write(`\n${response.display}\n`);
}

async function safeSend(session: InteractiveSession, prompt: string, animator: StatusAnimator): Promise<SendResult> {
  let streamed = false;
  let streamedContent = "";
  let reasoningShown = false;
  let streamBuffer = "";
  let sawContentToken = false;

  try {
    const response = await session.send(prompt, {
      onReasoningSummary: (summary) => {
        animator.stop();
        if (!reasoningShown) {
          reasoningShown = true;
          output.write(`\n${color.gray("reasoning")}\n`);
        }
        output.write(`${color.gray("summary:")} ${summary}\n`);
      },
      onToken: (token) => {
        const normalizedToken = sawContentToken ? token : token.trimStart();
        if (normalizedToken) sawContentToken = true;
        const displayToken = cleanStreamToken(normalizedToken, (chunk) => {
          streamBuffer += chunk;
          const lines = streamBuffer.split("\n");
          streamBuffer = lines.pop() ?? "";
          return lines.map(cleanStreamLine).filter((line) => line !== null).join("\n") + (lines.length > 0 ? "\n" : "");
        });
        if (!displayToken) return;
        if (!streamed) {
          streamed = true;
          animator.stop();
          output.write(`\n${color.green("agent")}\n`);
        }
        streamedContent += displayToken;
        output.write(displayToken);
      }
    });
    animator.stop();
    const remaining = cleanStreamLine(streamBuffer);
    if (remaining) {
      if (!streamed) {
        streamed = true;
        output.write(`\n${color.green("agent")}\n`);
      }
      streamedContent += remaining;
      output.write(remaining);
    }
    if (streamed) {
      output.write("\n");
      return { display: "", transcript: streamedContent, alreadyRendered: true };
    }
    const display = assistantBlock(renderMarkdown(response));
    return { display, transcript: stripBlockPrefix(display), alreadyRendered: false };
  } catch (error) {
    animator.stop();
    if (streamed) output.write("\n");
    const display = errorBlock(error instanceof Error ? error.message : String(error));
    return { display, transcript: stripBlockPrefix(display), alreadyRendered: false };
  }
}

async function safeModels(session: InteractiveSession, filter?: string): Promise<string> {
  try {
    return await session.listModels(filter);
  } catch (error) {
    return errorBlock(error instanceof Error ? error.message : String(error));
  }
}

async function saveTranscript(state: InteractiveState, file?: string): Promise<string> {
  const filename = file || `mini-agent-${new Date().toISOString().replace(/[:.]/g, "-")}.md`;
  const count = state.transcript.length;
  const body = state.transcript.length === 0
    ? "# Mini Agent Transcript\n\n_No messages yet._\n"
    : ["# Mini Agent Transcript", "", ...state.transcript.map((entry) => `## ${entry.role === "user" ? "User" : "Agent"}\n\n${entry.content.trim()}\n`)].join("\n");
  await writeFile(filename, body, "utf8");
  return `${color.green("exported transcript")} ${filename} ${color.gray(`(${count} messages)`)}\n\n`;
}

function renderHistory(history: string[]): string {
  if (history.length === 0) return "No prompts yet.";
  return history.map((prompt, index) => `${String(index + 1).padStart(2, " ")}. ${prompt}`).join("\n");
}

function stripBlockPrefix(response: string): string {
  return response.replace(/^(agent|error)\s*\n/, "").trim();
}

function cleanStreamToken(token: string, writeChunk: (chunk: string) => string): string {
  return writeChunk(token.replace(/\*/g, ""));
}

function cleanStreamLine(line: string): string | null {
  if (/^\s*-{3,}\s*$/.test(line)) return null;
  return line;
}

function helpText(): string {
  const commandLines = commandItems.map((command) => {
    const signature = `${command.name}${command.args ? ` ${command.args}` : ""}`.padEnd(24);
    return `${color.cyan(signature)} ${command.description}`;
  });

  return [
    color.gray("Type / to open the command menu. Use up/down to choose, tab/right to complete."),
    "",
    ...commandLines,
    "",
    color.gray("Examples:"),
    `  ${color.dim("new to this project what should i do")}`,
    `  ${color.dim("/models deepseek")}`,
    `  ${color.dim("/model deepseek/deepseek-v4-pro")}`,
    `  ${color.dim("/welcome")}`,
    ""
  ].join("\n");
}
