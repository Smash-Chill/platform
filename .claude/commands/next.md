Pick up the next task from PLAN.md.

1. Read PLAN.md and find the first unchecked task, or task $ARGUMENTS if given.
2. Read the docs that the task depends on (see the table in CLAUDE.md) and the
   requirement IDs it mentions in docs/REQUIREMENTS.md.
3. Restate the task, the requirement IDs and the acceptance criteria in a few lines.
4. Propose a short plan: files to create or change, tests to write, open questions.
   If anything in the docs is unclear or conflicts, ask now.
5. Stop and wait for approval before writing code.
6. After approval, write the tests first where the docs list cases, then implement.
7. Run the checks described in .claude/commands/check.md and fix failures.
8. Update any doc that turned out to be wrong, in the same commit.
9. Tick the task in PLAN.md and commit with a message that starts with the task ID.
