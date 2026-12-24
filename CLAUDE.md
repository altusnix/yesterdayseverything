@AGENTS.md

## Claude Code

Agents in `.claude/agents/`:

- `plan-check`: compares work with the business plan. Run it at the end of each setup step.
- `episode-research`, `episode-script`, `episode-factcheck`, `episode-assets`: run one episode step by hand, in that order. Pass the episode slug.

These are separate from the TypeScript pipeline in `agents/`, which the plan's prompts build. Both follow the same rules and write the same episode files.
