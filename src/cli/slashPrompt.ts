import readline from "node:readline";
import type { ReadStream, WriteStream } from "node:tty";
import { color, promptLabel } from "./ui.js";

export interface SlashCommandItem {
  name: string;
  args?: string;
  description: string;
}

interface PromptOptions {
  input: NodeJS.ReadStream;
  output: NodeJS.WriteStream;
  commands: SlashCommandItem[];
}

export async function askWithSlashMenu(options: PromptOptions): Promise<string | null> {
  if (!options.input.isTTY || !options.output.isTTY) {
    const rl = readline.createInterface({ input: options.input, output: options.output });
    try {
      return await new Promise((resolve) => {
        rl.question(promptLabel(), (answer) => resolve(answer));
      });
    } finally {
      rl.close();
    }
  }

  return askRaw(options.input as ReadStream, options.output as WriteStream, options.commands);
}

function askRaw(input: ReadStream, output: WriteStream, commands: SlashCommandItem[]): Promise<string | null> {
  return new Promise((resolve) => {
    let buffer = "";
    let selected = 0;
    let renderedLines = 1;
    const wasRaw = input.isRaw;

    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();

    const cleanup = () => {
      input.off("keypress", onKeypress);
      input.setRawMode(wasRaw);
    };

    const cancel = () => {
      cleanup();
      clearRendered();
      output.write("^C\n");
      resolve(null);
    };

    const render = () => {
      if (renderedLines > 1) output.write(`\x1b[${renderedLines - 1}A`);
      output.write("\r\x1b[J");
      const lines = [`${promptLabel()}${buffer}`];

      if (buffer.startsWith("/")) {
        const matches = matchingCommands(commands, buffer);
        if (selected >= matches.length) selected = Math.max(0, matches.length - 1);
        lines.push(renderMenu(matches, selected, buffer.trim() === "/"));
        lines.push(`${promptLabel()}${buffer}`);
      }

      output.write(lines.join("\n"));
      renderedLines = countRenderedLines(lines);
    };

    const clearRendered = () => {
      if (renderedLines > 1) output.write(`\x1b[${renderedLines - 1}A`);
      output.write("\r\x1b[J");
    };

    const accept = () => {
      cleanup();
      clearRendered();
      output.write(`${promptLabel()}${buffer}\n`);
      resolve(buffer);
    };

    const onKeypress = (chunk: string, key: readline.Key) => {
      if ((key.ctrl && key.name === "c") || chunk === "\u0003") {
        cancel();
        return;
      }

      if (key.name === "return") {
        accept();
        return;
      }

      if (key.name === "backspace") {
        buffer = buffer.slice(0, -1);
        selected = 0;
        render();
        return;
      }

      if (buffer.startsWith("/") && key.name === "down") {
        const matches = matchingCommands(commands, buffer);
        selected = matches.length === 0 ? 0 : (selected + 1) % matches.length;
        render();
        return;
      }

      if (buffer.startsWith("/") && key.name === "up") {
        const matches = matchingCommands(commands, buffer);
        selected = matches.length === 0 ? 0 : (selected - 1 + matches.length) % matches.length;
        render();
        return;
      }

      if (buffer.startsWith("/") && (key.name === "tab" || key.name === "right")) {
        const match = matchingCommands(commands, buffer)[selected];
        if (match) buffer = `${match.name} `;
        render();
        return;
      }

      if (key.name === "escape") {
        buffer = "";
        selected = 0;
        render();
        return;
      }

      if (chunk && !key.ctrl && !key.meta && chunk >= " ") {
        buffer += chunk;
        selected = 0;
        render();
      }
    };

    input.on("keypress", onKeypress);
    render();
  });
}

function matchingCommands(commands: SlashCommandItem[], buffer: string): SlashCommandItem[] {
  const query = buffer.slice(1).trim().toLowerCase();
  if (!query) return commands;
  return commands
    .map((command) => ({ command, score: commandScore(command, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.command.name.localeCompare(b.command.name))
    .map((item) => item.command);
}

function commandScore(command: SlashCommandItem, query: string): number {
  const name = command.name.slice(1).toLowerCase();
  const description = command.description.toLowerCase();
  if (name === query) return 100;
  if (name.startsWith(query)) return 80;
  if (name.includes(query)) return 45;
  if (description.split(/\s+/).some((word) => word.startsWith(query))) return 20;
  return 0;
}

function renderMenu(commands: SlashCommandItem[], selected: number, showAll = false): string {
  if (commands.length === 0) return color.dim("  no matching commands");

  const visibleCommands = showAll ? commands : commands.slice(0, 8);

  return visibleCommands.map((command, index) => {
    const active = index === selected;
    const marker = active ? color.cyan(">") : color.gray(" ");
    const commandText = `${command.name}${command.args ? ` ${command.args}` : ""}`.padEnd(24);
    const line = `${marker} ${color.cyan(commandText)} ${color.gray(command.description)}`;
    return active ? color.bold(line) : line;
  }).join("\n");
}

function countRenderedLines(lines: string[]): number {
  return lines.reduce((count, line) => count + line.split("\n").length, 0);
}
