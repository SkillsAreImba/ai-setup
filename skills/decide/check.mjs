#!/usr/bin/env bun
// Decision page checker (skill: ~/.claude/skills/decide/SKILL.md).
// CLI:  bun check.mjs <page.html>...     exit 1 + problems on stderr when a page fails
// Hook: bun check.mjs --hook             PostToolUse (Write|Edit|MultiEdit|Bash); reads the hook JSON on stdin,
//                                        checks the decision pages the tool touched, exit 2 sends problems back to the agent.
// A file is a decision page when it holds <script id="decisions" type="application/json">.
// Pages without "schema": 3 (older formats) are only checked for valid JSON.
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { homedir } from 'node:os';

// Length caps (plain text, tags stripped): the card must read like a short chat answer.
const MAX = { context: 400, title: 90, today: 250, problem: 450, change: 300, example: 350, affects: 200, risk: 160, review: 300 };
const MAX_RISKS = 3;
const MAX_CODE_LINES = 12;
const BLOCK_RE = /<script id="decisions" type="application\/json">([\s\S]*?)<\/script>/;

const plain = (v) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')).replace(/<[^>]+>/g, '').trim();
const has = (v) => plain(v) !== '';

function text(obj, key, where, errs, required = true) {
  const v = obj[key];
  if (!has(v)) { if (required) errs.push(`${where}: "${key}" empty`); return; }
  const n = plain(v).length;
  if (n > MAX[key]) errs.push(`${where}: "${key}" is ${n} chars, max ${MAX[key]}: cut it to what the owner needs to decide`);
}

function code(obj, key, where, errs) {
  const c = obj[key];
  if (c == null) return;
  if (typeof c !== 'object' || !has(c.code)) { errs.push(`${where}: "${key}" must be { ref, code }`); return; }
  if (key === 'todayCode' && !has(c.ref)) errs.push(`${where}: "todayCode.ref" empty (file:line of the code shown)`);
  const lines = c.code.split('\n').length;
  if (lines > MAX_CODE_LINES) errs.push(`${where}: "${key}" is ${lines} lines, max ${MAX_CODE_LINES}: show only the lines that matter`);
}

function risks(obj, where, errs) {
  if (obj.risks == null) return;
  if (!Array.isArray(obj.risks)) { errs.push(`${where}: "risks" must be a list`); return; }
  if (obj.risks.length > MAX_RISKS) errs.push(`${where}: ${obj.risks.length} risks, max ${MAX_RISKS}: keep the ones that change the decision`);
  for (const r of obj.risks) if (plain(r).length > MAX.risk) errs.push(`${where}: a risk is ${plain(r).length} chars, max ${MAX.risk}`);
}

function changeSide(o, where, errs) {
  if (!has(o.change) && !o.changeCode) errs.push(`${where}: needs "change" or "changeCode"`);
  text(o, 'change', where, errs, false);
  code(o, 'changeCode', where, errs);
  text(o, 'example', where, errs);
  risks(o, where, errs);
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
  if (D.schema !== 3) return errs; // older format: JSON validity only
  for (const k of ['id', 'title']) if (!has(D[k])) errs.push(`page: "${k}" empty`);
  text(D, 'context', 'page', errs);
  if (!Array.isArray(D.items) || !D.items.length) { errs.push('page: "items" empty'); return errs; }
  const ids = new Set();
  for (const it of D.items) {
    const where = `card ${it.id ?? '?'}`;
    if (!has(it.id)) errs.push(`${where}: "id" empty`);
    else if (ids.has(it.id)) errs.push(`${where}: duplicate id`);
    ids.add(it.id);
    text(it, 'title', where, errs);
    const choices = choicesOf(it);
    if (!choices.includes(it.rec)) errs.push(`${where}: "rec" must be one of ${choices.join(' / ')}`);
    if (it.decision != null && !choices.includes(it.decision)) errs.push(`${where}: "decision" must be the choice label as shown (${choices.join(' / ')}), got "${it.decision}"`);
    if (typeof it.risk !== 'boolean') errs.push(`${where}: "risk" must be true or false (true = framework export, DB schema/migration, data provider, or more than one app)`);
    else if (it.risk) text(it, 'review', where, errs);
    if (!has(it.today) && !it.todayCode) errs.push(`${where}: needs "today" or "todayCode"`);
    text(it, 'today', where, errs, false);
    code(it, 'todayCode', where, errs);
    text(it, 'problem', where, errs);
    if (it.options) {
      if (!it.options.length) errs.push(`${where}: "options" empty`);
      for (const o of it.options) {
        const ow = `${where} option ${o.label ?? '?'}`;
        if (!has(o.label) || !has(o.title)) errs.push(`${ow}: "label" and "title" are required`);
        changeSide(o, ow, errs);
        text(o, 'affects', ow, errs, !has(it.affects));
      }
      text(it, 'affects', where, errs, false);
    } else {
      changeSide(it, where, errs);
      text(it, 'affects', where, errs);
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
