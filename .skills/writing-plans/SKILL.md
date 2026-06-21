---
name: writing-plans
description: Use when the user has a spec or requirements for a multi-step implementation task and wants an implementation plan before touching code. Produces detailed task-by-task plans with files, tests, commands, and validation steps.
license: MIT
metadata:
  source: CommandCodeAI agent-skills registry
---

# Writing Plans

Use this skill when the user wants a plan for a multi-step implementation task before code changes begin.

## Required Opening

Start with:

```text
I'm using the writing-plans skill to create the implementation plan.
```

## Plan Style

- Assume the implementer is skilled but has little project context.
- Break the work into bite-sized tasks.
- Include exact files to create or modify when known.
- Include tests and commands with expected outcomes.
- Prefer TDD, small changes, and frequent verification.
- Avoid vague steps like "add validation" without specifics.

## Plan Header

Every plan should start with:

```markdown
# [Feature Name] Implementation Plan

**Goal:** [One sentence describing what this builds]

**Architecture:** [2-3 sentences about the approach]

**Tech Stack:** [Relevant technologies and libraries]

---
```

## Task Structure

```markdown
### Task N: [Component Name]

**Files:**
- Create: `exact/path/to/file`
- Modify: `exact/path/to/file`
- Test: `exact/path/to/test`

**Step 1: Write the failing test**
[Specific test description or code.]

**Step 2: Run the test to verify it fails**
Run: `[exact command]`
Expected: `[expected failure]`

**Step 3: Implement the minimal code**
[Specific implementation guidance.]

**Step 4: Run verification**
Run: `[exact command]`
Expected: `[expected pass]`

**Step 5: Commit**
Suggested message: `[type]: [summary]`
```

## Completion

End by asking whether the user wants the plan saved to `plans/` or executed next.
