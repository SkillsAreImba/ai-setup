---
name: decide
description: Every decision the owner must make goes through ONE HTML decision page (cards with pros / cons / trade-offs, an evidence-backed impact table, Validate-Redesign-Drop or option radios, notes, "Copy decisions" button), never a chat menu or AskUserQuestion. Use whenever you need the owner to choose, validate, approve, pick between options, or drop proposals; and when the owner pastes back a "Decisions <id>" block.
---

# decide — one decision page format, everywhere

The owner answers decisions on a page, not in chat. Every decision request uses the same template so pages look and work the same: read, tick, note, copy, paste back.

## When

- Any time the owner must decide: validate proposals, choose between alternatives, approve a risky step, pick a design. One decision or twenty: same page.
- Not for facts you can find yourself (search, read, run). Decide yourself what you can decide (sensible default, the owner's stated rules, the SSOT); only real owner calls go on the page. Fewer, sharper cards beat many.

## How

1. **Impact pass, before any card is written.** For each card, research every impact dimension below and record what you found with its evidence. Impact is researched, never written from memory: a grep with its hit count, a `file:line`, a command's output, a source URL. "None" is a claim too: it needs evidence (`grep stock apps/: 0 hits`). A dimension that does not apply is `"n/a: <reason>"`, still with evidence. `verified: false` only after you tried and could not settle it, with what you tried in `evidence`; it renders as a red **Unverified** badge.
2. **Copy** `~/.claude/skills/decide/template.html` to the project's decision folder:
   - code repo: `docs/decisions/YYYY-MM-DD-<slug>.html` (create the folder; check the repo's doc rules first)
   - ObsiVault: `Inbox/`; client work: `APC/Clients/{CLIENT}/`
   - never `/tmp`.
3. **Fill only the JSON block** (the script element with id `decisions`) with the Write or Edit tool. Never edit the CSS/JS (one look, one mechanism; template changes go into the template itself). Escape `</script` inside the JSON as `<\/script`.
4. **The check runs by itself.** A global PostToolUse hook (`~/.claude/settings.json` → `check.mjs --hook`) checks every decision page touched by Write, Edit, MultiEdit or a Bash command naming the file. A failure comes back as a hook error listing each problem: fix them all before going on. Manual run: `bun ~/.claude/skills/decide/check.mjs <page.html>`.
5. **Second reader on risk cards.** Set `risk: true` on a card that changes a framework export, a database schema or migration, a data provider, or more than one app. For those cards, before handover, spawn one fresh `coder`-model (Sonnet) agent, read-only, with this brief: the page path, the repo path, the unattended-work rule, and one question: *"What does this card's impact miss? Callers, platforms (Firebase/Supabase, Next/Vite, server/client), data, rollback, and the questions the owner will ask (why does this exist, who uses it, how do others solve it). Evidence for each finding."* Do not pass your own conclusion. Fold its verified findings into the card, then write in `review` what it found and what changed ("no misses" if none). One agent per page, covering all its risk cards.
6. **Verify it renders**: open it with the browse skill (`$B goto file://…`), check the card count and no console error.
7. **Hand over**: one short chat summary (table: id · proposal · effort · your rec) + the clickable `file://` link. Then stop and wait.

## JSON schema

```
schema    2 (required; the check enforces the impact rules only on schema 2 pages)
id        "YYYY-MM-DD-slug" (echoed in the copied answer)
title     page title
context   the problem in plain words: what, why it matters, source material (paths)
done      [{ item, state }]   already done, no decision needed (optional)
items     [ card ]            one per decision
after     [ "step" ]          execution order if validated (optional)

row:              { dim, change, evidence, verified }
card (proposal):  { id, title, tags[], rec, risk, review?, what, pros[], cons[], facts{}, impact:[row × 10], decision:null, note:"" }
                  impact dims: Today, Prior art, If dropped, Users, Code, Data, Platforms, Perf / cost, Rollback, Links
                  choices default: Validate / Redesign / Drop
card (choice):    { id, title, tags[], rec, risk, review?, what, impact:[row × 3], options:[option], decision:null, note:"" }
                  card impact dims: Today, Prior art, If dropped
option:           { label, title, what, pros[], cons[], facts{}, impact:[row × 7] }
                  option impact dims: Users, Code, Data, Platforms, Perf / cost, Rollback, Links
                  choices default: the option labels + Redesign + Drop
custom choices:   "choices": ["Yes","No"] (only when the defaults do not fit; the card then takes the 10 proposal dims)
```

Impact dimensions:
- **Today**: why the thing exists and how it works now (the current state the owner needs to judge the change).
- **Prior art**: how established tools or teams solve this, with a source. Never reinvent a solved problem without saying why.
- **If dropped**: what happens if nothing changes (cost of the status quo).
- **Users**: what each app or page shows or does differently.
- **Code**: who calls it, per app and package, with counts; what app code must change.
- **Data**: schema, migration, stored data; can it be reversed, is any data lost.
- **Platforms**: Firebase and Supabase, Next and Vite, server and client, mobile and desktop. A change that holds on one and breaks another is found here.
- **Perf / cost**: requests, bundle, latency, quota, money.
- **Rollback**: how to undo it after it ships and what that costs.
- **Links**: other cards it depends on, blocks or conflicts with.

Field rules:
- `what` / `context`: plain English, the owner's terms, no internal jargon. State the problem before the solution.
- `pros` / `cons`: concrete consequences, not adjectives. Cons include trade-offs and risks.
- `facts`: short headline fields the impact table does not hold: `"API change"` for code decisions ("None" if automatic); cost, deadline, reversibility headline for other domains.
- `rec`: your recommendation (a choice label exactly as shown), one per card, with the reason in a pro/con or the `what`. Never leave the owner without a recommendation.
- Numbers, prices, legal thresholds: sourced this session (global hard rule), else `verified: false`.
- Inline HTML allowed in fields (`<code>`, `<b>`); no scripts.

## When the owner pastes back

The answer starts with `Decisions <id>`, then one line per card: `<id> <title>: VALIDATE|REDESIGN|DROP|<option> — note`.
1. Write each `decision` (the choice label exactly as shown on the page, e.g. `Validate`, not `VALIDATE`, so the radio renders pre-selected) and `note` back into the page's JSON (the file becomes the decision record).
2. Record decisions that change the project's SSOT docs (docs/INDEX.md) in those docs.
3. Execute VALIDATE / chosen options as specific orders. REDESIGN: redesign per the note and put the new version on a new card (same page, new id; on a schema 2 page it gets its own impact pass). DROP: nothing. UNDECIDED: leave open, do not act.
