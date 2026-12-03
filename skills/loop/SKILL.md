---
name: loop
description: Run a prompt or slash command on a recurring interval (e.g. /loop 5m /foo). Omit the interval to let the model self-pace. Every tick re-reads a state file (goal, owner orders, state), so mid-loop orders are never lost, posts a visible status, and refreshes the project's SSOT/progress doc. Use when the user wants a recurring task, polling, or "keep going until done". Not for one-off tasks.
argument-hint: "[interval] <prompt> | --state <path>"
---

# /loop — recurring or self-paced prompt, state-file driven

Personal override of the bundled `/loop` (`~/.claude/skills/loop/SKILL.md`). Same scheduling as the bundled skill, plus a **state file** that every tick re-reads and rewrites.

## Why the state file
The bundled loop replays the original input verbatim, so orders the owner gives mid-loop (scope changes, "don't touch X") are lost on the next tick or after a context summary. Here the wakeup/cron prompt only points at the state file; the file holds the goal and every order, newest last.

## Unattended safety (unbreakable)
A loop runs while the owner is away: one permission prompt stalls it for the night. Every command of every tick, and every subagent brief (copy these lines into it), follows:
- Stay inside the project dir and the session scratchpad. No worktrees, no branches unless the owner orders one (global AGENTS.md, Git). No writes in other repos unless an owner order says so.
- Never: `rm -rf`, `--force`/`-f` overrides, `kill -9`/`pkill`/`killall`, `sudo`, `chmod`/`chown`, local `nohup`/`setsid`/`disown`, `eval`, `curl | sh`, long `cd … && …` chains into other dirs.
- Instead: long commands via `run_in_background`; stop only own PIDs with plain `kill <pid>`; file changes with Edit/Write.
- A step that would need a prompt: skip it, write it under "blocked on owner" in State with the exact command, continue the rest.

## Input forms
- `/loop --state <path>`: a tick of an existing loop. Skip parsing and scheduling setup; go to **Every tick**.
- Anything else: a new loop. Parse, create the state file, schedule, run the first tick.

## Parsing a new loop (priority order)
1. **Leading token** matching `^\d+[smhd]$` (e.g. `5m`, `2h`): the interval; the rest is the prompt.
2. **Trailing "every" clause**: input ends with `every <N><unit>` or `every <N> <unit-word>` (`every 20m`, `every 5 minutes`): extract as interval, strip from the prompt. Only when a time expression follows "every" (`check every PR` has no interval).
3. **No interval**: the whole input is the prompt; self-paced (dynamic mode).

Empty prompt: show usage `/loop [interval] <prompt>` and stop.

## Offer cloud first
If the parsed interval is **≥60 minutes**, or the input uses daily phrasing ("every morning", "daily", "every day", "each night", "every weekday"), call AskUserQuestion first:
- question: "This loop stops when you close this session. Set it up as a cloud schedule instead so it keeps running?"
- header: "Schedule"
- options: `Cloud schedule (recommended)` (runs in Anthropic's cloud even after you close this session) / `This session only` (runs in this terminal until you exit).

Cloud schedule: invoke the `schedule` skill with the original input verbatim, follow it to completion, then stop (no state file, no CronCreate, no ScheduleWakeup).
This session only: with a parsed ≥60-minute interval, continue below. With daily phrasing only (no interval): explain a daily loop will not fire before the session closes; suggest Cloud schedule or `/loop 1h <prompt>`; stop.

## Create the state file (new loops only)
Path: `~/.claude/loops/<project-dir-basename>/<short-kebab-slug>.md` (create dirs). Never inside a repo. Content:

```markdown
# Loop: <title>
Project: <absolute cwd> · Started: <date time> · Mode: <interval | self-paced>
Re-read this whole file at the start of EVERY tick. Newest owner orders win.

## Goal
<the parsed prompt, verbatim>

## Done when
<stop condition from the prompt; "never (recurring)" for pure polling>

## SSOT / progress doc
<path of the doc that tracks this work (from the prompt, or the project's docs/INDEX.md), or "none">

## Owner orders (newest last; later override earlier)
1. <date> <the original input, verbatim>

## State
- <empty until the first tick>
```

## Scheduling
The prompt passed to CronCreate / ScheduleWakeup is always `/loop --state <absolute state-file path>`, never the original text.

**Fixed interval (rules 1 and 2).** Cron expression:

| Interval | Cron | Notes |
|---|---|---|
| `Nm`, N ≤ 59 | `*/N * * * *` | every N minutes |
| `Nm`, N ≥ 60 | `0 */H * * *` | H = N/60, must divide 24 |
| `Nh`, N ≤ 23 | `0 */N * * *` | every N hours |
| `Nd` | `0 0 */N * *` | every N days at midnight local |
| `Ns` | `ceil(N/60)m` | cron minimum is 1 minute |

If the interval does not divide its unit cleanly (`7m`, `90m`), pick the nearest clean interval and say so before scheduling. Call CronCreate (`cron`, `prompt` = `/loop --state <path>`, `recurring: true`). Confirm: what is scheduled, cron expression, cadence, auto-expiry after 7 days, CronDelete with the job ID, the state-file path. If the cloud question was not shown, end the confirmation with this exact italic line: `_Runs until you close this session · For durable cloud-based loops, use /schedule_`. Then run the first tick now.

**Self-paced (rule 3).** Run the first tick now; it ends by deciding the next wakeup (see tick step 7).

## Every tick
1. **Re-read** the state file in full. Newest owner orders win over the Goal and over older orders.
2. **Capture new orders.** Every owner message since the previous tick (including messages surfaced mid-turn) that changes goal, scope, constraints or decisions: append to "Owner orders" now, with date, the owner's words quoted, and its effect in one line. Do this before any other work, and also the moment such a message arrives mid-tick.
3. **Orient.** Read the SSOT/progress doc's progress section, recent git log, and running agents/monitors (TaskList).
4. **Work.** Before any spawn, apply AGENTS.md "Delegate only when it is cheaper"; write the plan in State: tasks, inline or agent, model, order, and why. Do the next unfinished step of the Goal under all orders. Delegation, briefs and review follow the project's and user's AGENTS.md; every subagent brief carries the current orders that constrain it and the **Unattended safety** rules.
5. **Refresh the SSOT doc** (if one is named): record progress and any decision made this tick, in that doc's own format and style. Skip only when the doc is "none".
6. **Rewrite "State"** in the state file: done, running (agent/monitor ids by role), next step, blocked on owner (with the exact question).
7. **Decide the next tick** (self-paced mode only; cron fires on its own):
   - Next step gated on an event (agent finishing, CI, a log line, a file change): background agents notify on their own; for other events with no Monitor running, arm one (`timeout_ms: 1800000`; on later ticks TaskList first, re-arm only if none is running). Then ScheduleWakeup as a fallback heartbeat, 1200–1800 s.
   - Otherwise ScheduleWakeup with a delay matched to what is awaited.
   - `prompt`: `/loop --state <path>`. `reason`: one specific sentence. `noop`: `true` only if this tick changed nothing.
   - Woken by a `<task-notification>`: handle it as this tick, then decide again the same way.
8. **Visible status** as the last text of every tick, short: done this tick · running · next · blocked on owner (if any) · next wakeup / cron. Never only in thinking.

## Stopping
When "Done when" is met, no further progress is possible, or the owner says stop: ScheduleWakeup `stop: true` (self-paced) or CronDelete (cron); TaskStop any Monitor armed. Write the final outcome into "State", refresh the SSOT doc, and write the outcome as visible text. Unless the owner just told you to stop, send a one-line PushNotification with the outcome.
