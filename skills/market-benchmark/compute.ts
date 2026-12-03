#!/usr/bin/env bun
/**
 * market-benchmark metrics. Reads our products + research batches, writes metrics JSON to stdout.
 * Usage: bun compute.ts <ours.json> <batch.json>... > metrics.json
 * ours.json: [{ id, name, brand, rrp, pro, cost, units, unitLabel }]  (rrp incl. VAT, units = content × pack units)
 * Batch schema and slot / dupe definitions: SKILL.md in this folder.
 */
type Comp = {
  slot: 'same' | 'floor' | 'peer' | 'ceiling' | 'dupe';
  brand: string; name: string; retailer: string; url: string; checked: string;
  price: number; contentValue: number; packUnits: number; verified: boolean;
  formulaVerdict?: string; formulaReason?: string; overlapTop10?: number;
};
type Ours = { id: string; name: string; brand: string; rrp: number; pro: number; cost: number | null; units: number; unitLabel: string };

const [oursPath, ...batchPaths] = process.argv.slice(2);
if (!oursPath || !batchPaths.length) throw new Error('usage: bun compute.ts <ours.json> <batch.json>...');
const ours: Ours[] = await Bun.file(oursPath).json();
const comps = new Map<string, Comp[]>();
for (const p of batchPaths) {
  const b = await Bun.file(p).json();
  for (const prod of b.products) comps.set(prod.id, [...(comps.get(prod.id) ?? []), ...prod.comparators]);
}

// Regular price when the page shows one: positioning is structural, a promo week (Black Friday) is not.
const per = (c: Comp & { regularPrice?: number | null }) => (c.regularPrice || c.price) / (c.contentValue * (c.packUnits || 1));
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r2 = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 1000);

const out = ours.map((o) => {
  const ourPer = o.rrp / o.units;
  const all = (comps.get(o.id) ?? []).map((c) => ({ ...c, per: per(c) }));
  const ok = all.filter((c) => c.verified && Number.isFinite(c.per) && c.per > 0);
  const slot = (s: Comp['slot']) => ok.filter((c) => c.slot === s);
  const minOf = (cs: typeof ok) => (cs.length ? cs.reduce((a, b) => (b.per < a.per ? b : a)) : null);
  const floor = minOf([...slot('floor'), ...slot('peer'), ...slot('ceiling'), ...slot('dupe')]);
  const ceiling = slot('ceiling').length ? slot('ceiling').reduce((a, b) => (b.per > a.per ? b : a)) : null;
  const peerMed = median(slot('peer').map((c) => c.per));
  const same = minOf(slot('same'));
  const dupes = slot('dupe').map((c) => ({ ...c, ratio: c.per / ourPer }));
  const killer = dupes.filter((d) => d.ratio <= 0.5).sort((a, b) => a.ratio - b.ratio)[0] ?? null;
  const ladder = floor && ceiling && ceiling.per > floor.per ? Math.log(ourPer / floor.per) / Math.log(ceiling.per / floor.per) : null;
  return {
    id: o.id, name: o.name, brand: o.brand, rrp: o.rrp, pro: o.pro, cost: o.cost,
    ourPer: r2(ourPer), unitLabel: o.unitLabel,
    floor: floor && { name: `${floor.brand} ${floor.name}`, per: r2(floor.per), verdict: floor.formulaVerdict, reason: floor.formulaReason },
    ceiling: ceiling && { name: `${ceiling.brand} ${ceiling.name}`, per: r2(ceiling.per), verdict: ceiling.formulaVerdict, reason: ceiling.formulaReason },
    peerMedian: r2(peerMed), peerN: slot('peer').length,
    xFloor: floor ? r2(ourPer / floor.per) : null,
    xPeer: peerMed ? r2(ourPer / peerMed) : null,
    xCeiling: ceiling ? r2(ourPer / ceiling.per) : null,
    ladder: r2(ladder),
    sameCheaper: same && same.per < ourPer ? { retailer: same.retailer, per: r2(same.per) } : null,
    dupes: dupes.map((d) => ({ name: `${d.brand} ${d.name}`, per: r2(d.per), ratio: r2(d.ratio), overlapTop10: d.overlapTop10 })),
    dropFlag: killer ? { name: `${killer.brand} ${killer.name}`, ratio: r2(killer.ratio) } : null,
    proOverCost: o.cost ? r2(o.pro / o.cost) : null,
    unverified: all.length - ok.length,
  };
});
console.log(JSON.stringify(out, null, 1));
