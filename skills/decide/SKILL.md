---
name: decide
description: Every decision the owner must make goes through ONE HTML decision page (short cards: today's code and behaviour, the problem, the change, an example of the result; Validate-Redesign-Drop or option radios, notes, "Copy decisions" button), never a chat menu or AskUserQuestion. Use whenever you need the owner to choose, validate, approve, pick between options, or drop proposals; and when the owner pastes back a "Decisions <id>" block.
---

# decide — one decision page format, everywhere

The owner answers decisions on a page, not in chat. Every decision request uses the same template so pages look and work the same: read, tick, note, copy, paste back.

## When

- Any time the owner must decide: validate proposals, choose between alternatives, approve a risky step, pick a design. One decision or twenty: same page.
- Not for facts you can find yourself (search, read, run). Decide yourself what you can decide (sensible default, the owner's stated rules, the SSOT); only real owner calls go on the page. Fewer, sharper cards beat many.

## The card: concise and precise

A card reads like a short, sharp chat answer. Four parts, in this order:

| Part | Holds | Example |
|---|---|---|
| **Today** | the actual code (`todayCode`, with `file:line`) or the current state in one sentence | `q = q.limit(limit + 1); // server caps at 1000` |
| **Problem** | what goes wrong, as a concrete scenario: who does what, what they see. Steps as a list when it is a sequence | "A view with 1,500 rows comes back as 1,000 rows, with no error." |
| **Change** | the future code (`changeCode`) and/or one sentence on what changes | the `for … range()` loop |
| **Example** | what happens after the change, with real numbers or a real user action | "1,500 rows = 2 requests. 86 rows = 1 request, same as today." |

Then, small and muted: **Affects** (one line: which apps and pages, what app code must change) and at most 3 **Risks** (only the ones that could change the decision).

Writing rules:
- Real code, real names, real numbers, real users. No abstractions ("an extension lists the fields…"): show the line.
- The owner's words. No internal jargon, no adjectives, no restating the title.
- One idea per field. If a field needs a second paragraph, the card is two cards or the idea is not clear yet.
- Answer the owner's obvious questions inside the four parts (is it framework or app code? does it touch the cache? who uses it?), never in a separate section.
- Non-code decisions (vault, client work, career): same four parts in prose; leave out the code fields.
- Caps, enforced by the check: title 90 chars, today 250, problem 450, change 300, example 350, affects 200, each risk 160, code 12 lines, page context 400.

## How

1. **Research first, write second.** Before any card: read the code (exact lines for Today), grep the callers (who is affected, with counts), check each data provider and platform (Firebase/Supabase, Next/Vite, server/client), find how established tools solve it. The research is not printed: it decides what goes in Problem, Change, Affects and Risks. A claim you could not settle goes in Risks, marked "Unverified: <what you tried>". Numbers, prices, legal thresholds: sourced this session (global hard rule).
2. **Copy** `~/.claude/skills/decide/template.html` to the project's decision folder:
   - code repo: `docs/decisions/YYYY-MM-DD-<slug>.html` (create the folder; check the repo's doc rules first)
   - ObsiVault: `Inbox/`; client work: `APC/Clients/{CLIENT}/`
   - never `/tmp`.
3. **Fill only the JSON block** (the script element with id `decisions`) with the Write or Edit tool. The template's own JSON is a worked example of the style: follow it. Never edit the CSS/JS (one look, one mechanism; template changes go into the template itself). Escape `</script` inside the JSON as `<\/script`.
4. **The check runs by itself.** A global PostToolUse hook (`~/.claude/settings.json` → `check.mjs --hook`) checks every decision page touched by Write, Edit, MultiEdit or a Bash command naming the file: required parts, length caps, valid choices. A failure comes back as a hook error listing each problem: fix them all before going on. Manual run: `bun ~/.claude/skills/decide/check.mjs <page.html>`.
5. **Second reader on risk cards.** Set `risk: true` on a card that changes a framework export, a database schema or migration, a data provider, or more than one app. For those cards, before handover, spawn one fresh read-only Sonnet agent with: the page path, the repo path, the unattended-work rule, and one question: *"What does this card miss? Callers, platforms (Firebase/Supabase, Next/Vite, server/client), data, rollback, and the questions the owner will ask. Evidence for each finding."* Do not pass your own conclusion. Fold its verified findings into the card, then write in `review` one line: what it found and what changed ("no misses" if none). One agent per page, covering all its risk cards.
6. **Verify it renders**: open it with the browse skill (`$B goto file://…`), check the card count and no console error.
7. **Hand over**: one short chat summary (table: id · proposal · your rec) + the clickable `file://` link. Then stop and wait.

## JSON schema

```
schema    3 (required; the check enforces the card rules only on schema 3 pages)
id        "YYYY-MM-DD-slug" (echoed in the copied answer)
title     page title
context   one or two sentences: what the page is about, source material (paths)
done      [{ item, state }]   already done, no decision needed (optional)
items     [ card ]            one per decision
after     [ "step" ]          execution order if validated (optional)

code:             { ref: "file:line", code: "…" }   (code is shown escaped, as written; ref required on todayCode)
card (proposal):  { id, title, tags[], rec, risk, review?,
                    today? | todayCode?, problem, change? | changeCode?, example, affects, risks[]?,
                    decision:null, note:"" }
                  choices default: Validate / Redesign / Drop
card (choice):    { id, title, tags[], rec, risk, review?, today? | todayCode?, problem, affects?,
                    options:[{ label, title, change? | changeCode?, example, affects?, risks[]? }],
                    decision:null, note:"" }
                  affects on the card or on every option; choices default: the option labels + Redesign + Drop
custom choices:   "choices": ["Yes","No"] (only when the defaults do not fit)
```

- `problem` may be a list of steps (renders numbered).
- `rec`: your recommendation, a choice label exactly as shown. Never leave the owner without one; the reason sits in Problem, Example or Risks.
- Inline HTML allowed in text fields (`<code>`, `<b>`); no scripts. Code fields are plain text.

## When the owner pastes back

The answer starts with `Decisions <id>`, then one line per card: `<id> <title>: VALIDATE|REDESIGN|DROP|<option> — note`.
1. Write each `decision` (the choice label exactly as shown on the page, e.g. `Validate`, not `VALIDATE`, so the radio renders pre-selected) and `note` back into the page's JSON (the file becomes the decision record).
2. Record decisions that change the project's SSOT docs (docs/INDEX.md) in those docs.
3. Execute VALIDATE / chosen options as specific orders. REDESIGN: redesign per the note and put the new version on a new card (same page, new id, same four parts). DROP: nothing. UNDECIDED: leave open, do not act.
