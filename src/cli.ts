#!/usr/bin/env node
import { runAgent, runAgentWithToolLoop } from "./agent/runAgent.js";
import { startInteractive } from "./cli/interactive.js";
import { formatError, UserFacingError } from "./utils/errors.js";

interface CliArgs {
  prompt: string;
  debug: boolean;
  dryRun: boolean;
  help: boolean;
  explicitSkill?: string;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  if (!args.prompt) {
    await startInteractive({ cwd: process.cwd(), debug: args.debug });
    return;
  }

  const options = {
    cwd: process.cwd(),
    prompt: args.prompt,
    debug: args.debug,
    dryRun: args.dryRun,
    explicitSkill: args.explicitSkill
  };

  const response = args.dryRun || args.explicitSkill ? await runAgent(options) : await runAgentWithToolLoop(options);

  process.stdout.write(`${response}\n`);
}

function parseArgs(argv: string[]): CliArgs {
  const promptParts: string[] = [];
  let debug = false;
  let dryRun = false;
  let help = false;
  let explicitSkill: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--debug") {
      debug = true;
      continue;
    }
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--skill") {
      explicitSkill = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    promptParts.push(arg);
  }

  return { prompt: promptParts.join(" ").trim(), debug, dryRun, help, explicitSkill };
}

function printHelp(): void {
  process.stdout.write(`mini-agent\n\nUsage:\n  mini-agent                         Start interactive chat UI\n  mini-agent [--debug] [--dry-run] [--skill skill-name] "your prompt"\n\nExamples:\n  mini-agent\n  mini-agent "I'm new to this project, what should I do?"\n  mini-agent --dry-run "what's the weather?"\n  mini-agent --skill welcome-me "please welcome me"\n`);
}

main().catch((error: unknown) => {
  const prefix = error instanceof UserFacingError ? "" : "Error: ";
  process.stderr.write(`${prefix}${formatError(error)}\n`);
  process.exitCode = 1;
});
