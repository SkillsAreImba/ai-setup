---
name: market-benchmark
description: Sourced market work for the owner, any project. (1) Product / price benchmark: where each of our products sits between the cheapest real equivalent and the high-end equivalent, how many times dearer, whether our formula or spec is really better, which references are beaten by a same-formula dupe. (2) Market sizing and business plans: TAM/SAM/SOM, unit economics, P&L, scenarios, every number sourced. Use when the owner says "benchmark", "competitive pricing", "price positioning", "are we too expensive", "compare with competitors", "dupe", "market size", "business plan", "BP", "unit economics", "P&L", "go / no-go on a reference".
---

# market-benchmark: sourced benchmarks and business plans

One method so every benchmark is comparable, sourced and re-runnable. The owner decides; the page shows the evidence.

## Hard gates (apply to every number)

- **No number without a source fetched this session**: URL + date + HTTP status (or file:line for internal data).
- **Blocked page is not a dead end.** A retailer that blocks bots (Sephora, Notino, Cloudflare sites) is often the main competition: never drop it, find the data point another way, in this order, and record `source`:
  1. the same product and size on another France-shipping retailer page that loads (`source: "alt-retailer"`);
  2. a price-comparison or shopping page that loads and lists that retailer's price (idealo.fr, ledenicheur.fr, Google Shopping, brand store locator) (`source: "comparator"`);
  3. search-result snippets showing the retailer's price: counts when two independent snippets agree within 5 % (`source: "snippets"`);
  4. a paid dataset or scraper (Apify, Bright Data) only on the owner's order (it costs money).
  Only when all of these fail is the point `unverified`, shown greyed and not counted; report how many and which.
- **Currencies are converted, never a reason to exclude.** ECB reference rate of the day (cite the date). A price from outside the EU is usually ex-VAT: add the target-market VAT and note shipping / duties found on the seller's page; show the original amount next to the converted one.
- **Derived figures** state numerator, denominator and both sources. A ratio with an assumed denominator is a fabrication.
- **No round-number guesses.** Unknown stays unknown, written `Unverified`.
- **Operating seat**: answer as the practitioner who owns that P&L (buyer / category manager for pricing, CFO for a BP), not a generalist.
- **Internal data first**: our prices, costs, specs, claims come from the project's database or SSOT, read live (read-only), never from memory or an old report.

## Mode 1: product / price benchmark

### Comparator set, per product (like-for-like or it does not count)

| Slot | What | Why |
|---|---|---|
| `same` | The exact same product sold elsewhere in the target market | Undercut check |
| `floor` | Cheapest real functional equivalent in the target market: same category and format, same main function. Any brand tier. | "How many times above the cheapest" |
| `peer` | Same positioning: same hero active family **and** same claims class (certified organic, vegan, sensitive / fragrance-free, etc.), comparable brand tier | Fair price reference |
| `ceiling` | High-end equivalent with the same hero active / claims (luxury, derma-premium, prestige K-beauty) | "How do we sit against the top" |
| `dupe` | Any product whose formula is near-identical to ours (definition below), whatever its tier | Only valid reason to drop a reference |

Never judge an active / certified / sensitive-skin product against a basic one on price alone: the floor is reported with the formula gap next to it, not as a verdict. Hero actives are read from our INCI, not from marketing copy (a claim absent from the INCI is written "claim only").

### Formula / spec comparison (factual, per comparator)

For each comparator, from its full INCI (brand site, INCIDecoder, retailer page; URL kept):
- `heroCoverage`: each of our hero actives present? INCI rank (position). Ranks after the 1% line are not comparable concentrations: say so.
- `theirHeroes`: their actives we lack.
- `claims`: certification (COSMOS / Ecocert, vegan label), fragrance / essential-oil allergens, alcohol, format.
- `overlapTop10`: shared ingredients among each list's first 10.
- `formulaVerdict`: `ours better` / `equivalent` / `theirs better`, with the one-line reason (e.g. "same PDRN, they add 5 % niacinamide, no certification").

**Dupe** = same format + every one of our hero actives present at a comparable rank + same claims class + `overlapTop10 >= 6`. A heuristic, stated as such on the page; the owner may tune it.

### Metrics (computed by `compute.ts`, never by hand)

Unit price = regular price incl. VAT / (content × pack units), target-market currency. When the page shows a promo, metrics use the regular (struck-through) price and the page shows the promo next to it: positioning is structural, a sales week is not. No regular price shown = the fetched price.
- `xFloor` = ours / floor (how many times dearer than the cheapest equivalent)
- `xPeer`, `xCeiling` = ours / peer median, ours / ceiling
- `ladder` = ln(ours / floor) / ln(ceiling / floor): 0 % = floor price, 100 % = ceiling price (log scale because tiers span ×10)
- `dropFlag` = a counted dupe at <= 0.5 × our unit price. Nothing else triggers a drop suggestion; a high `xFloor` with a better formula is positioning, not a defect.
- Margin check when cost is known: pro / wholesale price ÷ landed or FOB cost, at the current and at any suggested price.

### Run

1. **Load what exists**: previous benchmark data (`<report>.data.json`), project SSOT, internal product data (live read). Re-use comparators whose price is < 30 days old and verified; re-check the rest.
2. **Input file**: one JSON per product with our facts (id, name, brand, size, units, RRP, pro price, cost, full INCI, hero actives, claims, skin types) in the session scratchpad.
3. **Fan out research** in parallel, fresh agents, ≤ 8 products per agent, one message with all agents. Model: `sonnet` (INCI reading needs care); `haiku` only for price-only re-checks. Each agent writes `<scratch>/bench/<batch>.json` in the schema below and returns a 5-line summary. Brief template below.
4. **Verify**: one fresh agent re-fetches every comparator that drives a verdict (`floor`, `ceiling`, every `dupe`, every `same` cheaper than us). Failed re-fetch = `unverified`.
5. **Compute**: `bun ~/.claude/skills/market-benchmark/compute.ts <scratch>/bench/*.json > <scratch>/bench/metrics.json`.
6. **Report**: self-contained HTML, dark theme, inline CSS/JS, data embedded as JSON. Per product: our facts, the slot table (price, size, unit price, ×ours, formula verdict, link, checked date), the ladder bar, the dupe line, the margin line. Global view: table sortable by `xFloor`, `ladder`, `dropFlag`; filters by brand and verdict. A "method" box states the gates and the dupe heuristic. Save to the project's natural docs folder (code repo: `docs/<slug>-YYYY-MM-DD.html`) plus `<same-name>.data.json`; never `/tmp`.
7. **Render check**: open with the browse skill, check product count and no console error.
8. **Decisions**: drops, price changes or renegotiations the owner must approve go on a `decide` page, never chat.
9. **Fiches**: durable competitor / market facts (brand presence in the market, retailer, price band) go into the entity's reusable fiche, sourced and dated, not only into the report.

### Per-batch JSON schema

```
{ "batch": "id", "checked": "YYYY-MM-DD", "market": "FR",
  "products": [ { "id": "<our product id>",
    "ourHeroes": ["..."],                       // read from our INCI
    "comparators": [ {
      "slot": "same|floor|peer|ceiling|dupe",
      "brand": "", "name": "", "tier": "mass|pharmacy|kbeauty|kbeauty-premium|premium|luxury|organic-premium",
      "retailer": "", "url": "", "http": "200", "checked": "YYYY-MM-DD",
      "price": 0, "regularPrice": null, "promo": false, "currency": "EUR",
      "contentValue": 0, "contentUnit": "ml|g", "packUnits": 1,
      "verified": true, "verifyNote": "",
      "inci": "full list", "inciUrl": "",
      "heroCoverage": [ { "active": "", "present": true, "rank": 0 } ],
      "theirHeroes": ["..."], "claims": ["cosmos_organic","vegan","fragrance_free"],
      "overlapTop10": 0, "formulaVerdict": "ours better|equivalent|theirs better",
      "formulaReason": "" } ],
    "notes": "" } ] }
```

### Research agent brief (copy, fill the brackets)

> Market benchmark research, [market], [date]. Owner's rule: [quote the owner's requirement]. For each product in `[input path]` find the comparators per slot (`same`, `floor`, `peer`, `ceiling`, `dupe`) as defined in `~/.claude/skills/market-benchmark/SKILL.md` (read the "Comparator set" and "Formula / spec comparison" sections). Retailers that ship in [market] only, prices incl. VAT as shown on the page you fetched. Fetch every price page and every INCI source yourself; snippet-only or blocked = `verified: false`. Full INCI for every comparator, from the brand site, INCIDecoder or the retailer. Write `[output path]` in the schema of that file, `JSON.parse`-valid. No file edits outside the scratchpad, no writes to any database or service. No approval prompts: stay inside the scratchpad, never `rm -rf`, `sudo`, `kill -9`, `--force`, `eval`, `curl | sh`. Return 5 lines: products done, comparators found per slot, unverified count, gaps.

## Mode 2: market sizing and business plan

- **Sizing bottom-up first**: units × price × buyers, each factor sourced; top-down (published market report) only as a cross-check, with publisher, year and scope.
- **Assumption register**: every input in one table with `value`, `source` (URL + date, or "owner input <date>", or `Unverified`), `sensitivity`. The P&L reads only from the register.
- **Structure**: problem and offer · market (TAM / SAM / SOM) · competition (Mode 1 data where relevant) · pricing and unit economics (price, COGS landed, contribution margin, CAC, payback) · channels · 3-year P&L monthly year 1, yearly after · cash need · scenarios (low / base / high, from the register's sensitivities) · risks and kill criteria.
- **Compute** P&L and scenarios with a script from the register; never hand-typed totals.
- **Legal / fiscal thresholds** (VAT, social charges, regulatory) are sourced like prices, with the re-check date.
- Output: same HTML rules as Mode 1; decisions on a `decide` page.

## Done when

Every counted number has a fetched source and date · metrics come from the script · the page renders · drop / price proposals are on a decide page · durable facts are in their fiche · chat reply = 5-line summary + `file://` link.
