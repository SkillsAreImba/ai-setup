#!/bin/bash
# ~/.claude/hooks/dndev.sh <hook> [args]
# Global DoNotDev harness: inside a DoNotDev app (root package.json depends on @donotdev/*;
# not the framework repo, which has its own hooks), run the framework's template hook of that name, so the app carries
# no copy (DNDEV_HARNESS=global, ~/.zshenv). Anywhere else: no-op.
# Hooks: session-start [subagent], guard-bash, guard-write, record-lookup.

set -euo pipefail

TEMPLATE_HOOKS=/data/ws/dndev/packages/cli/templates/root-consumer/.claude/hooks
ROOT="${CLAUDE_PROJECT_DIR:?}"

grep -q '"@donotdev/' "$ROOT/package.json" 2>/dev/null && [ ! -d "$ROOT/packages/cli" ] || exit 0

HOOK="${1:?hook name}"
shift
exec bash "$TEMPLATE_HOOKS/$HOOK.sh.example" "$@"
