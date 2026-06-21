# Mini Agent

A small Node.js CLI coding agent that uses Claude Sonnet and Agent Skills.

Run the CLI:

```bash
npm run dev
```

Try these prompts:

```text
new to this project what should i do
```

```text
what's the weather?
```

```text
generate release notes from recent commits
```

The agent discovers skills from `.skills/`, loads only skill metadata first, and activates the full skill instructions only when a prompt matches.
