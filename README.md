# deck-forge

Turn your Markdown or CSV notes into **Anki flashcards** — no Python, no
plugins, no dependencies. deck-forge writes a tab-separated file (`.tsv` or
`.txt`) that Anki imports directly (*File → Import*), with the note type and
tags carried in the file's header columns.

## Features

- **Basic cards** from `Q:` / `A:` pairs in Markdown, or 2-column CSV rows
- **Cloze cards** in real Anki syntax (`{{c1::...}}`): write `==highlight==`
  in a `C:` line and deck-forge numbers the deletions for you
- **Reversed cards** on demand (`--reverse` → *Basic (and reversed card)*)
- **Tags from headings**: cards inherit tags from the Markdown sections above
  them (nested headings stack); CSV files can carry a third `tags` column
- **Duplicate removal**: the same question twice is exported once
- **Line-numbered errors**: malformed lines (an `A:` with no `Q:`, a question
  with no answer, a CSV row with the wrong number of columns, a cloze line
  with nothing hidden) are reported with their exact line number
- **Zero dependencies**, Node.js ≥ 18

## Install

```sh
npm install -g deck-forge
# or run it without installing:
npx deck-forge notes.md
```

## Usage

```sh
deck-forge notes.md                 # writes notes.tsv
deck-forge notes.csv -o deck.txt    # .txt works for Anki too
deck-forge notes.md --reverse       # basic cards become reversible
deck-forge notes.md --tags exam,week1
```

| Option | Meaning |
| --- | --- |
| `-o, --output <file>` | Output file (default: input name with `.tsv`) |
| `--format markdown\|csv` | Input format (default: from file extension) |
| `--reverse` | Use *Basic (and reversed card)* for basic cards |
| `--tags <a,b>` | Extra tags added to every card |
| `-h, --help` | Show help |

Valid cards are always written; if any line is malformed, the errors are
printed (`file:line: message`) and the exit code is 1, so the tool drops
cleanly into scripts and CI.

## Markdown format

```markdown
# Geography

Q: What is the capital of France?
A: Paris

Q: Which river flows through Egypt?
A: The Nile

C: The capital of Japan is ==Tokyo==.
```

- Headings (`#` … `######`) become tags: spaces turn into `_`, and nested
  headings stack (`# Science` + `## Biology` → tags `Science Biology`).
- `Q:` starts a question, `A:` its answer. Both may span several lines;
  following lines belong to the field until the next directive.
- `C:` starts a cloze sentence. Every `==...==` span becomes a deletion,
  numbered in order: `{{c1::...}}`, `{{c2::...}}`.
- A `Q:` whose text already contains `{{c1::...}}` becomes a Cloze card,
  with the `A:` text as the extra/back field.
- Prose outside cards is ignored, so you can keep notes and cards in the
  same file.

## CSV format

```csv
front,back,tags
dog,犬,animals vocab
"The symbol for water is {{c1::H2O}}",chemistry,
```

- Two columns (`front,back`) or three (`front,back,tags`); tags in the
  third column are space-separated.
- A first row of header words (`front,back,...`) is skipped.
- Standard CSV quoting is supported (commas and quotes inside fields).
- A front containing `{{c1::...}}` becomes a Cloze card.

## Output format

```text
#separator:tab
#html:true
#notetype column:3
#tags column:4
Capital of France?	Paris	Basic	Geography
```

Fields are HTML-escaped and line breaks inside a field become `<br>`, so
multi-line questions survive the trip into Anki. Just import the file with
Anki's *File → Import* — the note type and tags are read from the header
columns automatically.

## Development

```sh
npm test   # node:test suite, no dependencies to install
```

## Limitations

- Output is Anki-importable TSV/TXT only — no direct .apkg export.
- Input formats are the documented Markdown Q:/A:/C: forms and 2–3 column CSV;
  Quizlet exports and arbitrary multi-column layouts are not parsed.
- Image occlusion cards are not supported.

## License

MIT © 2026 Nguyen Duy Duc
