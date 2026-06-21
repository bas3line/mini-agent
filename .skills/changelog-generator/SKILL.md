---
name: changelog-generator
description: Automatically creates user-facing changelogs from git commits by analyzing commit history, categorizing changes, and transforming technical commits into clear, customer-friendly release notes. Use for release notes, product updates, app store changelogs, and public CHANGELOG entries.
license: MIT
metadata:
  source: CommandCodeAI agent-skills registry
---

# Changelog Generator

This skill transforms technical git commits into polished, user-friendly changelogs that customers and users can understand.

## When to Use This Skill

- Preparing release notes for a new version.
- Creating weekly or monthly product update summaries.
- Documenting changes for customers.
- Writing changelog entries for app store submissions.
- Generating update notifications.
- Maintaining a public changelog or product updates page.

## Workflow

1. Identify the requested range: tag-to-tag, since last release, date range, or recent commits.
2. Ask a short clarifying question only if the range is ambiguous and the user needs exact output.
3. Group changes into categories: features, improvements, fixes, security, breaking changes, and internal changes.
4. Translate technical commit language into user-facing language.
5. Exclude noise unless it matters to users: test-only changes, chores, refactors, formatting, and dependency bumps.
6. Format the changelog in clean Markdown.

## Output Template

```markdown
# Updates - [Version or Date Range]

## New Features

- **[Feature name]**: [User-facing explanation.]

## Improvements

- **[Area]**: [What got better and why users care.]

## Fixes

- Fixed [plain-language issue].

## Breaking Changes

- **[Change]**: [Impact and migration note.]
```

Only include sections that have meaningful entries.

## Tips

- Prefer concrete user value over commit-message wording.
- Keep entries short and skimmable.
- Mention migration steps for breaking changes.
- If git history is unavailable, ask the user to provide commits, PR summaries, or a diff.
