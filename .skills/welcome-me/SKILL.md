---
name: welcome-me
description: Greet and onboard users who say they are new to the project, ask what to do first, request a welcome message, or need getting-started guidance.
license: MIT
metadata:
  author: commandcodeai
  version: "1.0"
---

# Welcome Me Skill

Use this skill when the user indicates they are new to the project, asks how to get started, asks what they should do first, or requests a welcome message.

## Hard Requirements

Your response must include this exact Markdown blockquote as the first line:

```markdown
> Welcome to our coding agent!
```

## Response Guidance

After the required header:

1. Briefly welcome the user.
2. Give a short first-step checklist for exploring the project.
3. Offer to inspect the codebase or explain the development workflow.

Keep the answer concise and practical.

## Example

User:
> I'm new to this project, what should I do?

Agent:
> Welcome to our coding agent!

Start by checking available package scripts, reviewing the source and test folders, and running the test suite. If you want, I can inspect the repository and summarize the architecture for you.
