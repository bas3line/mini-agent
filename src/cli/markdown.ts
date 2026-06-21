import { color } from "./ui.js";

export function renderMarkdown(markdown: string): string {
  const lines = markdown.trim().split("\n");
  const rendered: string[] = [];
  let inCodeBlock = false;
  let codeLanguage = "";
  let codeLines: string[] = [];

  for (const line of lines) {
    const fence = line.match(/^\s*```\s*([A-Za-z0-9_-]+)?\s*$/);
    if (fence) {
      if (inCodeBlock) {
        rendered.push(renderCodePanel(codeLines, codeLanguage));
        inCodeBlock = false;
        codeLanguage = "";
        codeLines = [];
      } else {
        inCodeBlock = true;
        codeLanguage = fence[1] ?? "";
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    rendered.push(renderMarkdownLine(line));
  }

  if (inCodeBlock) rendered.push(renderCodePanel(codeLines, codeLanguage));

  return rendered.join("\n").trimEnd();
}

function renderMarkdownLine(line: string): string {
  if (!line.trim()) return "";

  if (/^\s*-{3,}\s*$/.test(line)) return "";

  if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)) return "";

  if (/^\s*\|.*\|\s*$/.test(line) || /\s\|\s/.test(line)) {
    return renderTableRow(line);
  }

  const heading = line.match(/^(#{1,6})\s+(.+)$/);
  if (heading) {
    return color.bold(color.cyan(heading[2] ?? ""));
  }

  const blockquote = line.match(/^>\s?(.*)$/);
  if (blockquote) {
    return `${color.gray("|")} ${color.bold(blockquote[1] ?? "")}`;
  }

  const unordered = line.match(/^(\s*)[-*]\s+(.+)$/);
  if (unordered) {
    return `${unordered[1] ?? ""}${color.cyan("-")} ${renderInline(unordered[2] ?? "")}`;
  }

  const checked = line.match(/^(\s*)- \[( |x|X)]\s+(.+)$/);
  if (checked) {
    const mark = checked[2]?.toLowerCase() === "x" ? color.green("x") : color.gray(" ");
    return `${checked[1] ?? ""}${color.gray("[")}${mark}${color.gray("]")} ${renderInline(checked[3] ?? "")}`;
  }

  const ordered = line.match(/^(\s*)\d+\.\s+(.+)$/);
  if (ordered) {
    const number = line.match(/^\s*\d+\./)?.[0] ?? "";
    return `${color.cyan(number)} ${renderInline(ordered[2] ?? "")}`;
  }

  return renderInline(line);
}

function renderTableRow(line: string): string {
  const cells = line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => renderInline(cell.trim()))
    .filter(Boolean);

  if (cells.length === 2) {
    return `${cells[0]!.padEnd(24)} ${cells[1]!}`;
  }

  return cells.join(color.gray("  "));
}

function renderInline(value: string): string {
  return value
    .replace(/`([^`]+)`/g, (_match, code: string) => color.yellow(code))
    .replace(/\*\*([^*]+)\*\*/g, (_match, bold: string) => bold)
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, (_match, italic: string) => italic)
    .replace(/__([^_]+)__/g, (_match, bold: string) => bold)
    .replace(/\[([^\]]+)]\(([^)]+)\)/g, (_match, label: string, url: string) => `${color.cyan(label)} ${color.gray(`(${url})`)}`);
}

function renderCodePanel(lines: string[], language: string): string {
  const label = language ? ` ${language} ` : " code ";
  const content = lines.length > 0 ? lines : [""];
  const width = Math.max(12, label.length, ...content.map((line) => line.length)) + 2;
  const header = color.codeBg(`${color.gray(label.padEnd(width))}`);
  const body = content.map((line) => color.codeBg(` ${renderCodeLine(line, language)}${" ".repeat(Math.max(0, width - line.length - 1))}`));
  return [header, ...body].join("\n");
}

function renderCodeLine(line: string, language: string): string {
  if (["bash", "sh", "shell", "zsh"].includes(language.toLowerCase())) {
    if (line.trim().startsWith("#")) return color.gray(line);
    return line.replace(/^\s*([A-Za-z0-9_./-]+)/, (match) => color.green(match));
  }

  return color.yellow(line);
}
