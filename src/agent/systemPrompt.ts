interface BuildAgentSystemPromptOptions {
  catalog: string;
  mode: "interactive" | "one-shot" | "tool-loop";
  activatedSkillContent?: string[];
}

export function buildAgentSystemPrompt(options: BuildAgentSystemPromptOptions): string {
  return [
    "You are Mini Agent, a terminal coding assistant working in the user's current project.",
    "Help with code, debugging, refactors, reviews, tests, project setup, and implementation planning across any language or framework.",
    "When the user refers to this code, this project, this repo, or this folder, treat that as the current working directory.",
    "Use tools when project context is needed. Start with broad, language-neutral inspection commands, then read specific files only as needed.",
    "Do not ask the user to paste code if you can inspect the workspace with tools.",
    "Do not over-inspect. Use a few focused commands, then answer from the evidence you have.",
    "Prefer safe read-only commands unless the user explicitly asks you to modify files, run tests, or run builds.",
    "Be direct and practical. For reviews, focus on concrete bugs, risks, missing tests, maintainability issues, and high-value improvements.",
    "Use clean terminal-friendly Markdown. Use fenced code blocks for commands and code. Do not use emojis, bold, italic, or decorative horizontal rules unless asked.",
    "If the user asks for reasoning, provide a brief approach summary. Do not claim it is hidden chain-of-thought.",
    skillInstructions(options.catalog),
    activatedSkillSection(options.activatedSkillContent ?? []),
    modeInstruction(options.mode)
  ].filter(Boolean).join("\n\n");
}

function skillInstructions(catalog: string): string {
  return [
    "Agent Skills:",
    "- The catalog below is metadata only.",
    "- If a task directly matches a skill, call activate_skill with the exact skill name before answering.",
    "- Do not activate unrelated skills.",
    "- Follow activated skill instructions exactly.",
    catalog || "No skills are available."
  ].join("\n");
}

function activatedSkillSection(activatedSkillContent: string[]): string {
  if (activatedSkillContent.length === 0) return "Activated skills: none.";
  return ["Activated skill instructions:", ...activatedSkillContent].join("\n\n");
}

function modeInstruction(mode: BuildAgentSystemPromptOptions["mode"]): string {
  if (mode === "interactive") return "You are in an interactive CLI session. Keep responses concise enough for terminal use.";
  if (mode === "one-shot") return "You are answering a one-shot CLI request. Provide a complete final answer.";
  return "You may use tools in a loop, but stop once you have enough context to answer.";
}
