#!/usr/bin/env bun
// Decision page checker (skill: ~/.claude/skills/decide/SKILL.md).
// CLI:  bun check.mjs <page.html>...     exit 1 + problems on stderr when a page fails
// Hook: bun check.mjs --hook             PostToolUse (Write|Edit|MultiEdit|Bash); reads the hook JSON on stdin,
//                                        checks the decision pages the tool touched, exit 2 sends problems back to the agent.
// A file is a decision page when it holds <script id="decisions" type="application/json">.
// Pages without "schema": 2 (written before the impact table) are only checked for valid JSON.
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { homedir } from 'node:os';

const CARD_DIMS = ['Today', 'Prior art', 'If dropped'];
const CHANGE_DIMS = ['Users', 'Code', 'Data', 'Platforms', 'Perf / cost', 'Rollback', 'Links'];
const BLOCK_RE = /<script id="decisions" type="application\/json">([\s\S]*?)<\/script>/;

const nonEmpty = (v) => typeof v === 'string' && v.trim() !== '';

function checkRows(rows, dims, where, errs) {
  if (!Array.isArray(rows)) { errs.push(`${where}: "impact" missing (needs rows: ${dims.join(', ')})`); return; }
  const seen = new Set();
  for (const r of rows) {
    const at = `${where} impact "${r?.dim}"`;
    if (!dims.includes(r?.dim)) { errs.push(`${at}: not a dimension here (allowed: ${dims.join(', ')})`); continue; }
    if (seen.has(r.dim)) errs.push(`${at}: duplicate row`);
    seen.add(r.dim);
    if (!nonEmpty(r.change)) errs.push(`${at}: "change" empty (write "n/a: <reason>" when it does not apply)`);
    if (typeof r.verified !== 'boolean') errs.push(`${at}: "verified" must be true or false`);
    else if (r.verified && !nonEmpty(r.evidence)) errs.push(`${at}: verified without "evidence" (grep + count, file:line, command output or source URL)`);
  }
  for (const d of dims) if (!seen.has(d)) errs.push(`${where}: impact row "${d}" missing`);
}

function choicesOf(it) {
  return it.choices ?? (it.options ? [...it.options.map((o) => o.label), 'Redesign', 'Drop'] : ['Validate', 'Redesign', 'Drop']);
}

export function checkPage(html) {
  const m = html.match(BLOCK_RE);
  if (!m) return null; // not a decision page
  let D;
  try { D = JSON.parse(m[1]); } catch (e) { return [`JSON block does not parse: ${e.message} (escape "</script" as "<\\/script")`]; }
  const errs = [];
  if (D.schema !== 2) return errs; // pre-impact-table page: JSON validity only
  for (const k of ['id', 'title', 'context']) if (!nonEmpty(D[k])) errs.push(`page: "${k}" empty`);
  if (!Array.isArray(D.items) || !D.items.length) { errs.push('page: "items" empty'); return errs; }
  const ids = new Set();
  for (const it of D.items) {
    const where = `card ${it.id ?? '?'}`;
    if (!nonEmpty(it.id)) errs.push(`${where}: "id" empty`);
    else if (ids.has(it.id)) errs.push(`${where}: duplicate id`);
    ids.add(it.id);
    for (const k of ['title', 'what']) if (!nonEmpty(it[k])) errs.push(`${where}: "${k}" empty`);
    const choices = choicesOf(it);
    if (!choices.includes(it.rec)) errs.push(`${where}: "rec" must be one of ${choices.join(' / ')}`);
    if (it.decision != null && !choices.includes(it.decision)) errs.push(`${where}: "decision" must be the choice label as shown (${choices.join(' / ')}), got "${it.decision}"`);
    if (typeof it.risk !== 'boolean') errs.push(`${where}: "risk" must be true or false (true = framework export, DB schema/migration, data provider, or more than one app)`);
    else if (it.risk && !nonEmpty(it.review)) errs.push(`${where}: risk card without "review" (run the second reader, write what it found and what changed)`);
    if (it.options) {
      checkRows(it.impact, CARD_DIMS, where, errs);
      for (const o of it.options) {
        const ow = `${where} option ${o.label ?? '?'}`;
        if (!nonEmpty(o.label) || !nonEmpty(o.title) || !nonEmpty(o.what)) errs.push(`${ow}: "label", "title" and "what" are required`);
        checkRows(o.impact, CHANGE_DIMS, ow, errs);
      }
    } else {
      checkRows(it.impact, [...CARD_DIMS, ...CHANGE_DIMS], where, errs);
    }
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
