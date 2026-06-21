const esc = "\x1b[";
const colorsEnabled = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

export function isColorEnabled(): boolean {
  return colorsEnabled;
}

function paint(open: string, close: string, value: string): string {
  return colorsEnabled ? `${open}${value}${close}` : value;
}

export const color = {
  dim: (value: string) => paint(`${esc}2m`, `${esc}22m`, value),
  bold: (value: string) => paint(`${esc}1m`, `${esc}22m`, value),
  cyan: (value: string) => paint(`${esc}36m`, `${esc}39m`, value),
  green: (value: string) => paint(`${esc}32m`, `${esc}39m`, value),
  magenta: (value: string) => paint(`${esc}35m`, `${esc}39m`, value),
  yellow: (value: string) => paint(`${esc}33m`, `${esc}39m`, value),
  red: (value: string) => paint(`${esc}31m`, `${esc}39m`, value),
  gray: (value: string) => paint(`${esc}90m`, `${esc}39m`, value),
  codeBg: (value: string) => paint(`${esc}48;5;236m`, `${esc}49m`, value)
};

export function renderHeader(model: string, skills: string[]): string {
  const title = `${color.bold("Mini Agent")} ${color.dim("terminal coding agent")}`;
  const modelLine = `${color.gray("model")}  ${color.cyan(model)}`;
  const skillsLine = `${color.gray("skills")} ${skills.length > 0 ? skills.map((skill) => color.green(skill)).join(color.gray(", ")) : color.dim("none")}`;
  const hintLine = `${color.gray("hint")}   ${color.dim("/help for commands, /exit to quit")}`;
  const width = Math.max(stripAnsi(title).length, stripAnsi(modelLine).length, stripAnsi(skillsLine).length, stripAnsi(hintLine).length) + 4;

  return [
    color.magenta(`+${"-".repeat(width)}+`),
    framed(title, width),
    color.magenta(`+${"-".repeat(width)}+`),
    framed(modelLine, width),
    framed(skillsLine, width),
    framed(hintLine, width),
    color.magenta(`+${"-".repeat(width)}+`),
    ""
  ].join("\n");
}

export function promptLabel(): string {
  return `${color.magenta("mini")} ${color.gray(">")} `;
}

export function section(title: string, body: string): string {
  return `${color.bold(color.cyan(title))}\n${body}\n`;
}

export function status(label: string, detail?: string): string {
  if (label === "thinking") return "";
  if (label === "tool") return `  ${color.gray("tool:")} ${color.yellow(detail ?? "unknown")}\n`;
  if (label === "result") return `  ${color.gray("result:")} ${color.green(detail ?? "ok")}\n`;
  if (label === "fetching models") return `  ${color.gray("thinking:")} ${color.yellow(detail ? `scouting models ${detail}` : "scouting models")}\n`;
  return `  ${color.gray(`${label}:`)}${detail ? ` ${color.yellow(detail)}` : ""}\n`;
}

export function assistantBlock(content: string): string {
  return `${color.green("agent")}\n${content.trim()}\n`;
}

export function errorBlock(content: string): string {
  return `${color.red("error")}\n${content}\n`;
}

function framed(content: string, width: number): string {
  const visibleLength = stripAnsi(content).length;
  return `${color.magenta("|")}  ${content}${" ".repeat(Math.max(0, width - visibleLength - 2))}${color.magenta("|")}`;
}

function stripAnsi(value: string): string {
  return value.replace(/\x1b\[[0-9;]*m/g, "");
}
