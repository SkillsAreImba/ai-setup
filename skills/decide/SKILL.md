---
name: decide
description: Every decision the owner must make goes through ONE HTML decision page (cards with pros / cons / trade-offs / API change / impact, Validate-Redesign-Drop or option radios, notes, "Copy decisions" button), never a chat menu or AskUserQuestion. Use whenever you need the owner to choose, validate, approve, pick between options, or drop proposals; and when the owner pastes back a "Decisions <id>" block.
---

# decide — one decision page format, everywhere

The owner answers decisions on a page, not in chat. Every decision request uses the same template so pages look and work the same: read, tick, note, copy, paste back.

## When

- Any time the owner must decide: validate proposals, choose between alternatives, approve a risky step, pick a design. One decision or twenty: same page.
- Not for facts you can find yourself (search, read, run). Decide yourself what you can decide (sensible default, the owner's stated rules, the SSOT); only real owner calls go on the page. Fewer, sharper cards beat many.

## How

1. **Copy** `~/.claude/skills/decide/template.html` to the project's decision folder:
   - code repo: `docs/decisions/YYYY-MM-DD-<slug>.html` (create the folder; check the repo's doc rules first)
   - ObsiVault: `Inbox/`; client work: `APC/Clients/{CLIENT}/`
   - never `/tmp`.
2. **Fill only the JSON block** (the script element with id `decisions`). Never edit the CSS/JS (one look, one mechanism; template changes go into the template itself). Replace the text between that opening tag and the next `</script>`; escape `</script` inside the JSON as `<\/script`; `JSON.parse` the result before writing.
3. **Verify it renders**: open it with the browse skill (`$B goto file://…`), check the card count and no console error.
4. **Hand over**: one short chat summary (table: id · proposal · effort · your rec) + the clickable `file://` link. Then stop and wait.

## JSON schema

```
id        "YYYY-MM-DD-slug" (echoed in the copied answer)
title     page title
context   the problem in plain words: what, why it matters, source material (paths)
done      [{ item, state }]   already done, no decision needed (optional)
items     [ card ]            one per decision
after     [ "step" ]          execution order if validated (optional)

card (proposal):  { id, title, tags[], rec, what, pros[], cons[], facts{label: text}, decision:null, note:"" }
                  choices default: Validate / Redesign / Drop
card (choice):    { id, title, tags[], rec, what, options:[{ label, title, what, pros[], cons[], facts{} }], decision:null, note:"" }
                  choices default: the option labels + Redesign + Drop
custom choices:   "choices": ["Yes","No"] (only when the defaults do not fit)
```

Field rules:
- `what` / `context`: plain English, the owner's terms, no internal jargon. State the problem before the solution.
- `pros` / `cons`: concrete consequences, not adjectives. Cons include trade-offs and risks.
- `facts` for code decisions: always `"API change"` (what app code must change; "None" if automatic) and `"Impact on existing apps"` (which apps/pages users will see change). Other domains: the equivalent (cost, reversibility, who is affected, deadline).
- `rec`: your recommendation (a choice label), one per card, with the reason in a pro/con or the note-free `what`. Never leave the owner without a recommendation.
- Numbers, prices, legal thresholds: sourced this session (global hard rule), else marked Unverified.
- Inline HTML allowed in fields (`<code>`, `<b>`); no scripts.

## When the owner pastes back

The answer starts with `Decisions <id>`, then one line per card: `<id> <title>: VALIDATE|REDESIGN|DROP|<option> — note`.
1. Write each `decision` and `note` back into the page's JSON (the file becomes the decision record; decided cards render pre-selected).
2. Record decisions that change the project's SSOT docs (docs/INDEX.md) in those docs.
3. Execute VALIDATE / chosen options as specific orders. REDESIGN: redesign per the note and put the new version on a new card (same page, new id). DROP: nothing. UNDECIDED: leave open, do not act.
