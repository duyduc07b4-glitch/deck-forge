---
name: deck-forge
description: Turn Markdown or CSV notes into Anki flashcards. Generates a tab-separated file that Anki imports directly, with Basic cards from Q/A pairs, Cloze cards in real Anki syntax generated from highlight marks, optional reversed cards, tags inherited from Markdown headings, duplicate removal and line-numbered format errors. Use when study notes in Markdown or a two-column CSV should become an Anki deck without Python or plugins. Never use it when a ready-made .apkg file is required, since the output is an importable TSV or TXT file only, and never for image occlusion cards or arbitrary multi-column CSV layouts.
---

# deck-forge

`deck-forge` turns Markdown or CSV notes into **Anki
flashcards** — no Python, no plugins, no dependencies. It
writes a tab-separated file (`.tsv` or `.txt`) that Anki
imports directly (*File → Import*), with the note type and
tags carried in the file's header columns, so no import
options have to be set by hand.

Requires Node.js ≥ 18. Zero dependencies, fully offline.
Not on npm — run it in place from a clone of the repository
(the `npm install -g deck-forge` and `npx deck-forge`
forms in the README only work once the package is
published; from a clone use the `node src/cli.js` form
below).

## When to use

- Making an Anki deck from Markdown study notes that mix
  prose and cards in the same file — prose outside cards
  is ignored.
- Converting a simple 2–3 column CSV (front, back,
  optional tags) into an importable deck.
- Generating Cloze cards without memorising Anki's
  syntax: write `==highlight==` and the deletions are
  numbered for you.
- Scripted deck builds — malformed lines are reported
  with their line number and set exit code 1, so CI can
  catch broken notes.

## When NOT to use

- When a ready-made `.apkg` file is required — the output
  is an importable TSV/TXT file, not a packaged deck.
- Image occlusion cards — not supported.
- Quizlet exports or arbitrary multi-column layouts —
  only the documented Markdown forms and 2–3 column CSV
  are parsed.

## Commands

Run from the repository clone:

```bash
node src/cli.js notes.md                  # writes notes.tsv
node src/cli.js notes.csv -o deck.txt     # .txt works for Anki too
node src/cli.js notes.md --reverse        # basic cards become reversible
node src/cli.js notes.md --tags exam,week1
node src/cli.js --help                    # help
```

| Option | Meaning |
| --- | --- |
| `-o, --output <file>` | Output file (default: input name with `.tsv`) |
| `--format markdown\|csv` | Input format (default: from file extension) |
| `--reverse` | Use *Basic (and reversed card)* for basic cards |
| `--tags <a,b>` | Extra tags added to every card |
| `-h, --help` | Show help |

Markdown format:

```markdown
# Geography

Q: What is the capital of France?
A: Paris

C: The capital of Japan is ==Tokyo==.
```

- Headings (`#` … `######`) become tags: spaces turn into
  `_`, and nested headings stack (`# Geography` +
  `## Rivers` → tags `Geography Rivers`).
- `Q:` starts a question, `A:` its answer. Both may span
  several lines; following lines belong to the field until
  the next directive.
- `C:` starts a cloze sentence. Every `==...==` span
  becomes a deletion, numbered in order: `{{c1::...}}`,
  `{{c2::...}}`.
- A `Q:` whose text already contains `{{c1::...}}`
  becomes a Cloze card, with the `A:` text as the
  extra/back field.

CSV format: two columns (`front,back`) or three
(`front,back,tags`); a first row of header words is
skipped; standard CSV quoting is supported; tags in the
third column are space-separated; a front containing
`{{c1::...}}` becomes a Cloze card.

Output starts with the Anki header lines
(`#separator:tab`, `#html:true`, `#notetype column:3`,
`#tags column:4`); fields are HTML-escaped and line breaks
inside a field become `<br>`.

Exit codes, verified below: `0` every line was valid;
`1` some lines were malformed — the errors are printed as
`file:line: message` and the valid cards are still
written; `2` the input could not be read or a usage error
(running with no arguments prints the help and exits 2).

## Verified behavior (smoke-tested 30/11/2026, fictional data)

- A fictional Markdown notes file with a duplicated Q/A
  pair wrote 3 cards and reported `1 duplicate(s)
  removed`, exit 0. The two Basic cards carried the
  heading tag `Geography`, and the card under a nested
  `## Rivers` heading carried `Geography Rivers`.
- A `C:` line with two `==...==` spans became a Cloze
  card with `{{c1::Tokyo}}` and `{{c2::yen}}` in order,
  with an empty back field.
- A CSV with a `front,back,tags` header row had the
  header skipped, its third-column tags applied
  (`animals vocab`), and a front containing
  `{{c1::H2O}}` became a Cloze card; exit 0.
- `--reverse` turned both Basic cards into
  `Basic (and reversed card)`; `--tags exam,week1`
  appended `exam week1` to every card's tags.
- Malformed lines were each reported with their line
  number while the valid output was still written, exit
  1: an `A:` with no preceding `Q:` (line 1), a question
  with no answer (`Question without an answer (missing A:
  line)`), and a cloze line with nothing hidden.
- A nonexistent input file exited 2 with
  `cannot read missing.md: ENOENT: …`; running with no
  arguments printed the help and exited 2.
- Library calls verified: `parseMarkdown` and `parseCsv`
  returned `{ cards, errors, duplicates }` with cards
  shaped `{ front, back, type, tags, line }`, and `toTsv`
  emitted the Anki header lines.

## Library use

```js
import { parseMarkdown, parseCsv, toTsv, convert } from './src/deck.js';

const { cards, errors, duplicates } = parseMarkdown(notesText);
const tsv = toTsv(cards);              // ready for Anki's File -> Import
const result = convert(csvText, { format: 'csv' });   // { tsv, cards, errors, ... }
```

## Limitations

Honest list:

- Output is Anki-importable TSV/TXT only — no direct
  .apkg export.
- Input formats are the documented Markdown Q:/A:/C:
  forms and 2–3 column CSV; Quizlet exports and arbitrary
  multi-column layouts are not parsed.
- Image occlusion cards are not supported.
