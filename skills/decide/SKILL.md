---
name: decide
description: Every decision the owner must make goes through ONE HTML decision page (cards: today's behaviour, the issue, proposed behaviour(s) each with its trade-offs, a recommendation; option radios, notes, "Copy decisions" button), never a chat menu or AskUserQuestion. Use whenever you need the owner to choose, validate, approve, pick between options, or drop proposals; for every design gate (root AGENTS.md, Rule zero); and when the owner pastes back a "Decisions <id>" block.
---

# decide — one decision page format, everywhere

The owner answers decisions on a page, not in chat. Every decision request uses the same template so pages look and work the same: read, tick, note, copy, paste back.

## When

- Any time the owner must decide: validate proposals, choose between alternatives, approve a risky step, pick a design. One decision or twenty: same page.
- **Design gate** (root AGENTS.md, Rule zero): an order whose result depends on design choices gets this page before any code. The page is part of executing the order.
- Not for facts you can find yourself (search, read, run). Implementation details below the design level are yours to decide; design choices are not.

## The card: four parts, nothing else

| Part | Holds | Example |
|---|---|---|
| **Today** | today's behaviour, one sentence | "Doesn't exist." |
| **Issue** | the problem it causes, for whom | "Users don't know what changed or where to go." |
| **Proposed** (1 to 3) | each behaviour the owner could get | "A view that pre-counts what the header needs, read on the homepage." |
| **Trade-offs** (per proposal) | what each costs or risks, from the impact analysis | "Fast. Needs a new view (migration) and the framework's way to read it." |

Then **Recommendation**: the option you recommend and why, one sentence ("B, because UX (performance) matters most").

Writing rules:
- The owner's words, real names, real numbers. No jargon, no restating the title.
- Simplest option flagged in its trade-offs when it is not the recommendation.
- One idea per field. A field that needs a second paragraph means two cards, or an idea not clear yet.
- Non-code decisions (vault, client work, career): same card, `domain: "other"`.

## The impact analysis: always done, shown only when it finds something

The owner trusts the page because every option was analysed, not because he reads the analysis.

1. **For every option, before writing it**, check each dimension (`domain: "code"`):
   - `callers`: who uses the code touched (grep, with counts), which apps and pages.
   - `platforms`: Firebase/Supabase, Next/Vite, server/client.
   - `data`: schema, migration, existing rows, cache.
   - `perf`: load, bandwidth, Lighthouse, cost.
   - `rollback`: how to undo it.
   - `prior art`: how established tools solve it.
2. **Findings go into `tradeoffs`**, in plain words: "breaks 3 apps (shopkb, kbeauty, isousou)", "needs a migration on `products`", "Unverified: <what you tried>". A clean dimension is not mentioned.
3. **`checked`** lists the dimensions analysed. The page shows it as one muted line; the check refuses a code option missing any of the six. `domain: "other"`: list the dimensions that fit (cost, timeline, legal…).
4. Numbers, prices, legal thresholds: sourced this session (global hard rule).

## How

1. **Research first, write second**: the impact analysis above, for each option.
2. **Copy** `~/.claude/skills/decide/template.html` to the project's decision folder:
   - code repo: `docs/decisions/YYYY-MM-DD-<slug>.html` (create the folder; check the repo's doc rules first)
   - ObsiVault: `Inbox/`; client work: `APC/Clients/{CLIENT}/`
   - never `/tmp`.
3. **Fill only the JSON block** (the script element with id `decisions`) with the Write or Edit tool. The template's own JSON is the worked example. Never edit the CSS/JS (template changes go into the template itself). Escape `</script` inside the JSON as `<\/script`.
4. **The check runs by itself.** A global PostToolUse hook (`~/.claude/settings.json` → `check.mjs --hook`) checks every decision page touched by Write, Edit, MultiEdit or a Bash command naming the file: required parts, length caps, valid choices, the `checked` dimensions. Fix every problem it lists before going on. Manual run: `bun ~/.claude/skills/decide/check.mjs <page.html>`.
5. **Second reader on risk cards.** Set `risk: true` on a card that changes a framework export, a database schema or migration, a data provider, or more than one app. Before handover, spawn one fresh read-only Sonnet agent with: the page path, the repo path, the unattended-work rule, and one question: *"What does this card miss? Callers, platforms (Firebase/Supabase, Next/Vite, server/client), data, rollback, and the questions the owner will ask. Evidence for each finding."* Do not pass your own conclusion. Fold its verified findings into the trade-offs, then set `secondRead`: `"no misses"` (the page only adds "second read" to the Checked line) or one line on what it changed (shown on the card). One agent per page, covering all its risk cards.
6. **Verify it renders**: open it with the browse skill (`$B goto file://…`), check the card count and no console error.
7. **Hand over**: one short chat summary (table: id · proposal · your rec) + the clickable `file://` link. Then stop and wait.

## JSON schema

```
schema    4 (required; the check enforces the card rules only on schema 4 pages)
id        "YYYY-MM-DD-slug" (echoed in the copied answer)
title     page title
context   one or two sentences: what the page is about, source material (paths)   ≤ 400
domain    "code" | "other"   (code: every option's checked holds the six dimensions)
done      [{ item, state }]   already done, no decision needed (optional)
items     [ card ]            one per decision
after     [ "step" ]          execution order if validated (optional)

card:    { id, title ≤90, tags[]?, risk, secondRead?, today ≤300, issue ≤300,
           options: [ option ], rec, why ≤300, decision: null, note: "" }
option:  { label?, behaviour ≤300, tradeoffs (string or list, ≤400 in all), checked: [dimension] }

choices: 1 option → Validate / Redesign / Drop
         2+ options → the labels (default "A", "B", "C") + Redesign + Drop
         custom: "choices": ["Yes","No"] (only when the defaults do not fit)
```

- `rec`: a choice label exactly as shown. Never leave the owner without one.
- `tags`: optional meta line (scope, effort: `app`, `framework`, `effort M`).
- Inline HTML allowed in text fields (`<code>`, `<b>`); no scripts.

## When the owner pastes back

The answer starts with `Decisions <id>`, then one line per card: `<id> <title>: VALIDATE|REDESIGN|DROP|<option> — note`.
1. Write each `decision` (the choice label exactly as shown on the page, e.g. `Validate`, not `VALIDATE`, so the radio renders pre-selected) and `note` back into the page's JSON (the file becomes the decision record).
2. Record decisions that change the project's SSOT docs (docs/INDEX.md) in those docs.
3. Execute VALIDATE / chosen options as specific orders. REDESIGN: redesign per the note and put the new version on a new card (same page, new id, same four parts). DROP: nothing. UNDECIDED: leave open, do not act.
4. A design-level choice that comes up during implementation and is not on the page: stop, add a card, hand over again. Never decide it silently.
