#!/usr/bin/env node
// deck-forge CLI: notes (.md / .csv) -> Anki-importable .tsv / .txt
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { convert } from './deck.js';

const HELP = `deck-forge — turn Markdown/CSV notes into Anki cards

Usage:
  deck-forge <notes.md|notes.csv> [options]

Options:
  -o, --output <file>   Output file (default: <input-name>.tsv)
      --format <fmt>    Input format: markdown | csv (default: from extension)
      --reverse         Make basic cards "Basic (and reversed card)"
      --tags <a,b>      Extra tags added to every card
  -h, --help            Show this help

Markdown format:
  ## Section heading        -> becomes a tag on the cards below it
  Q: What is 2 + 2?         -> Basic card (front)
  A: 4                      -> Basic card (back)
  C: The capital of France is ==Paris==.   -> Cloze card {{c1::Paris}}

CSV format: front,back[,tags] per row (a front,back header row is skipped).
A front containing {{c1::...}} becomes a Cloze card.

Output is a tab-separated file Anki imports directly
(File > Import; note type and tags are read from header columns).
Malformed lines are reported with their line number; valid cards are
still written, but the exit code is 1 when any error was found.
`;

export function parseArgs(argv) {
  const opts = { input: null, output: null, format: null, reverse: false, tags: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '-o' || arg === '--output') opts.output = argv[++i];
    else if (arg === '--format') opts.format = argv[++i];
    else if (arg === '--reverse') opts.reverse = true;
    else if (arg === '--tags') opts.tags = (argv[++i] || '').split(',').map((t) => t.trim()).filter(Boolean);
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else if (!opts.input) opts.input = arg;
    else throw new Error(`Unexpected extra argument: ${arg}`);
  }
  return opts;
}

export function detectFormat(input, explicit) {
  if (explicit) {
    if (explicit !== 'markdown' && explicit !== 'csv') throw new Error(`--format must be markdown or csv, got: ${explicit}`);
    return explicit;
  }
  return /\.csv$/i.test(input) ? 'csv' : 'markdown';
}

export function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(`deck-forge: ${err.message}`);
    return 2;
  }
  if (opts.help || !opts.input) {
    console.log(HELP);
    return opts.help ? 0 : 2;
  }
  let text;
  try {
    text = readFileSync(opts.input, 'utf8');
  } catch (err) {
    console.error(`deck-forge: cannot read ${opts.input}: ${err.message}`);
    return 2;
  }
  let format;
  try {
    format = detectFormat(opts.input, opts.format);
  } catch (err) {
    console.error(`deck-forge: ${err.message}`);
    return 2;
  }
  const result = convert(text, { format, reverse: opts.reverse, tags: opts.tags });
  const output = opts.output || `${basename(opts.input).replace(/\.[^.]*$/, '')}.tsv`;
  writeFileSync(output, result.tsv, 'utf8');
  for (const err of result.errors) {
    console.error(`${opts.input}:${err.line}: ${err.message}`);
  }
  console.log(
    `deck-forge: wrote ${result.cards.length} card(s) to ${output}`
    + (result.duplicates ? ` (${result.duplicates} duplicate(s) removed)` : '')
    + (result.errors.length ? ` — ${result.errors.length} error(s) found` : ''),
  );
  return result.errors.length ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main(process.argv.slice(2)));
}
