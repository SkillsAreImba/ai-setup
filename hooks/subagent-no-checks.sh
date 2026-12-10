#!/bin/bash
# PreToolUse (Bash, mcp__donotdev__run_typecheck), every project: a subagent never runs
# typecheck, tests or builds-as-checks. The main session runs them once per work batch
# (~/.claude/AGENTS.md, Priority 0). Main-session calls carry no agent_id and pass.
input=$(cat)
[ -n "$(jq -r '.agent_id // empty' <<<"$input")" ] || exit 0
tool=$(jq -r '.tool_name' <<<"$input")
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
if [ "$tool" = "mcp__donotdev__run_typecheck" ] ||
  grep -Eq '(^|[^[:alnum:]_-])((dn|dndev)[[:space:]]+(tc|typecheck|test(:uat)?)|tsc|vitest|jest|playwright[[:space:]]+test|bun[[:space:]]+test|(npm|pnpm|yarn|bun)[[:space:]]+(run[[:space:]]+)?(test|typecheck|tc))([^[:alnum:]_-]|$)' <<<"$cmd"; then
  echo "Owner rule (Priority 0): subagents never run typecheck or tests. Write the code and its tests, then report. The main session runs them once, at the end of the work batch." >&2
  exit 2
fi
exit 0
