#!/usr/bin/env bun
// Decision page checker (skill: ~/.claude/skills/decide/SKILL.md).
// CLI:  bun check.mjs <page.html>...     exit 1 + problems on stderr when a page fails
// Hook: bun check.mjs --hook             PostToolUse (Write|Edit|MultiEdit|Bash); reads the hook JSON on stdin,
//                                        checks the decision pages the tool touched, exit 2 sends problems back to the agent.
// A file is a decision page when it holds <script id="decisions" type="application/json">.
// Schema 4 cards: today, issue, options { label?, behaviour, tradeoffs, checked[] }, rec, why, risk (+ secondRead).
// Pages without "schema": 4 (older formats, schema 3 included, embed their own renderer) are only checked for valid JSON.
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { homedir } from 'node:os';

// Length caps (plain text, tags stripped): the card must read like a short chat answer.
const MAX = { context: 400, title: 90, today: 300, issue: 300, why: 300, secondRead: 300, behaviour: 300, tradeoffs: 400 };
const CODE_CHECKED = ['callers', 'platforms', 'data', 'perf', 'rollback', 'prior art']; // impact dimensions required when domain is "code"
const BLOCK_RE = /<script id="decisions" type="application\/json">([\s\S]*?)<\/script>/;

const plain = (v) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')).replace(/<[^>]+>/g, '').trim();
const has = (v) => plain(v) !== '';

function text(obj, key, where, errs) {
  const v = obj[key];
  if (!has(v)) { errs.push(`${where}: "${key}" empty`); return; }
  const n = plain(v).length;
  if (n > MAX[key]) errs.push(`${where}: "${key}" is ${n} chars, max ${MAX[key]}: cut it to what the owner needs to decide`);
}

const labelOf = (o, i) => String(o.label ?? String.fromCharCode(65 + i));

function choicesOf(it) {
  return it.choices ?? (it.options.length > 1 ? [...it.options.map(labelOf), 'Redesign', 'Drop'] : ['Validate', 'Redesign', 'Drop']);
}

function option(o, i, it, domain, where, errs) {
  const ow = it.options.length > 1 ? `${where} option ${labelOf(o, i)}` : where;
  text(o, 'behaviour', ow, errs);
  text(o, 'tradeoffs', ow, errs);
  if (!Array.isArray(o.checked) || !o.checked.length || o.checked.some((c) => typeof c !== 'string')) { errs.push(`${ow}: "checked" must be a non-empty list of the impact dimensions analysed`); return; }
  if (domain !== 'code') return;
  const missing = CODE_CHECKED.filter((c) => !o.checked.includes(c));
  if (missing.length) errs.push(`${ow}: "checked" lacks ${missing.join(', ')}: do that analysis for this option and put what it found in "tradeoffs"`);
}

export function checkPage(html) {
  const m = html.match(BLOCK_RE);
  if (!m) return null; // not a decision page
  let D;
  try { D = JSON.parse(m[1]); } catch (e) { return [`JSON block does not parse: ${e.message} (escape "</script" as "<\\/script")`]; }
  const errs = [];
  if (D.schema !== 4) return errs; // older format: JSON validity only
  for (const k of ['id', 'title']) if (!has(D[k])) errs.push(`page: "${k}" empty`);
  text(D, 'context', 'page', errs);
  if (!['code', 'other'].includes(D.domain)) errs.push('page: "domain" must be "code" or "other"');
  if (!Array.isArray(D.items) || !D.items.length) { errs.push('page: "items" empty'); return errs; }
  const ids = new Set();
  for (const it of D.items) {
    const where = `card ${it.id ?? '?'}`;
    if (!has(it.id)) errs.push(`${where}: "id" empty`);
    else if (ids.has(it.id)) errs.push(`${where}: duplicate id`);
    ids.add(it.id);
    for (const k of ['title', 'today', 'issue', 'why']) text(it, k, where, errs);
    if (typeof it.risk !== 'boolean') errs.push(`${where}: "risk" must be true or false (true = framework export, DB schema/migration, data provider, or more than one app)`);
    else if (it.risk && !has(it.secondRead)) errs.push(`${where}: "secondRead" empty: run the second reader (SKILL.md), then write "no misses" or what it changed`);
    else if (it.risk) text(it, 'secondRead', where, errs);
    if (!Array.isArray(it.options) || !it.options.length) { errs.push(`${where}: "options" must be a non-empty list`); continue; }
    const labels = it.options.map(labelOf);
    if (new Set(labels).size !== labels.length) errs.push(`${where}: option labels must be unique`);
    it.options.forEach((o, i) => option(o, i, it, D.domain, where, errs));
    const choices = choicesOf(it);
    if (!choices.includes(it.rec)) errs.push(`${where}: "rec" must be one of ${choices.join(' / ')}`);
    if (it.decision != null && !choices.includes(it.decision)) errs.push(`${where}: "decision" must be the choice label as shown (${choices.join(' / ')}), got "${it.decision}"`);
  }
  return errs;
}

function filesFromHook(input) {
  const ti = input.tool_input ?? {};
  const cwd = input.cwd ?? process.cwd();
  const abs = (p) => {
    const q = p.startsWith('~/') ? homedir() + p.slice(1) : p;
    return isAbsolute(q) ? q : resolve(cwd, q);
  };
  if (ti.file_path) return [abs(ti.file_path)];
  if (typeof ti.command === 'string') return [...new Set(ti.command.match(/[\w~./-]+\.html\b/g) ?? [])].map(abs);
  return [];
}

function run(files) {
  const report = [];
  for (const f of files) {
    if (!existsSync(f)) continue;
    const errs = checkPage(readFileSync(f, 'utf8'));
    if (errs?.length) report.push(`Decision page ${f} fails the /decide check:\n${errs.map((e) => `  - ${e}`).join('\n')}`);
  }
  return report;
}

if (import.meta.main) {
  const hook = process.argv[2] === '--hook';
  let files;
  if (hook) {
    let input;
    try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
    files = filesFromHook(input);
  } else {
    files = process.argv.slice(2).map((p) => resolve(p));
  }
  const report = run(files);
  if (report.length) {
    console.error(report.join('\n\n') + '\n\nFix the page (rules: ~/.claude/skills/decide/SKILL.md) before handing it over.');
    process.exit(hook ? 2 : 1);
  }
  if (!hook) console.log(`OK: ${files.length} file(s)`);
}
