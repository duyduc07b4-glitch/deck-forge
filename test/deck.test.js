import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMarkdown,
  parseCsv,
  convert,
  toTsv,
  highlightsToCloze,
  headingToTag,
  NOTETYPE_BASIC,
  NOTETYPE_REVERSED,
  NOTETYPE_CLOZE,
} from '../src/deck.js';

test('markdown: basic Q/A pair becomes one Basic card', () => {
  const { cards, errors } = parseMarkdown('Q: What is 2 + 2?\nA: 4\n');
  assert.equal(errors.length, 0);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].front, 'What is 2 + 2?');
  assert.equal(cards[0].back, '4');
  assert.equal(cards[0].type, NOTETYPE_BASIC);
});

test('markdown: multi-line question and answer are joined', () => {
  const md = 'Q: Name the planets\nin order.\nA: Mercury, Venus,\nEarth, Mars.\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(errors.length, 0);
  assert.equal(cards[0].front, 'Name the planets\nin order.');
  assert.equal(cards[0].back, 'Mercury, Venus,\nEarth, Mars.');
});

test('markdown: headings become tags, nested headings stack', () => {
  const md = '# Science\n## Biology\nQ: Powerhouse of the cell?\nA: Mitochondria\n';
  const { cards } = parseMarkdown(md);
  assert.deepEqual(cards[0].tags, ['Science', 'Biology']);
});

test('markdown: heading tag has spaces replaced and punctuation stripped', () => {
  assert.equal(headingToTag('Chapter 1: Cells & DNA!'), 'Chapter_1_Cells_DNA');
});

test('markdown: cloze line with ==..== becomes an Anki Cloze card', () => {
  const md = 'C: The capital of France is ==Paris== and of Japan is ==Tokyo==.\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(errors.length, 0);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].type, NOTETYPE_CLOZE);
  assert.equal(cards[0].front, 'The capital of France is {{c1::Paris}} and of Japan is {{c2::Tokyo}}.');
});

test('markdown: Q with {{c1::..}} markup becomes a Cloze card with A as extra', () => {
  const md = 'Q: The chemical symbol for water is {{c1::H2O}}.\nA: Two hydrogen, one oxygen.\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(errors.length, 0);
  assert.equal(cards[0].type, NOTETYPE_CLOZE);
  assert.equal(cards[0].back, 'Two hydrogen, one oxygen.');
});

test('markdown: reverse option makes Basic (and reversed card)', () => {
  const { cards } = parseMarkdown('Q: dog\nA: 犬\n', { reverse: true });
  assert.equal(cards[0].type, NOTETYPE_REVERSED);
});

test('markdown: duplicate questions are removed and counted', () => {
  const md = 'Q: Same?\nA: One\n\nQ: Same?\nA: One again\nQ: Other?\nA: Two\n';
  const { cards, duplicates } = parseMarkdown(md);
  assert.equal(cards.length, 2);
  assert.equal(duplicates, 1);
  assert.equal(cards[0].back, 'One'); // first copy wins
});

test('markdown: A: without Q: is an error with its line number', () => {
  const md = 'Some intro prose.\nA: orphan answer\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(cards.length, 0);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 2);
  assert.match(errors[0].message, /without a preceding Q/);
});

test('markdown: Q: without A: is an error pointing at the Q line', () => {
  const md = '# Tag\nQ: Unanswered?\nQ: Answered?\nA: Yes\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(cards.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 2);
  assert.match(errors[0].message, /without an answer/);
});

test('markdown: cloze line without any highlight is an error with line number', () => {
  const md = 'Q: ok?\nA: ok\nC: Nothing hidden here.\n';
  const { cards, errors } = parseMarkdown(md);
  assert.equal(cards.length, 1);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 3);
});

test('highlightsToCloze numbers deletions in order', () => {
  assert.equal(highlightsToCloze('a ==x== b ==y=='), 'a {{c1::x}} b {{c2::y}}');
});

test('csv: two-column rows become Basic cards', () => {
  const { cards, errors } = parseCsv('Hello,こんにちは\nBye,さようなら\n');
  assert.equal(errors.length, 0);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].front, 'Hello');
  assert.equal(cards[0].back, 'こんにちは');
});

test('csv: quoted field containing a comma parses as one field', () => {
  const { cards, errors } = parseCsv('"Say, what?","He said ""hi"""\n');
  assert.equal(errors.length, 0);
  assert.equal(cards[0].front, 'Say, what?');
  assert.equal(cards[0].back, 'He said "hi"');
});

test('csv: header row is skipped and third column becomes tags', () => {
  const csv = 'front,back,tags\nDog,犬,animals vocab\n';
  const { cards, errors } = parseCsv(csv);
  assert.equal(errors.length, 0);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].tags, ['animals', 'vocab']);
});

test('csv: front with {{c1::..}} becomes a Cloze card', () => {
  const { cards } = parseCsv('Water is {{c1::H2O}},chemistry\n');
  assert.equal(cards[0].type, NOTETYPE_CLOZE);
});

test('csv: row with one column is an error with its line number', () => {
  const csv = 'Good,Row\nLonely\nAlso,Good\n';
  const { cards, errors } = parseCsv(csv);
  assert.equal(cards.length, 2);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 2);
  assert.match(errors[0].message, /2 or 3 columns/);
});

test('csv: duplicates are removed', () => {
  const { cards, duplicates } = parseCsv('A,1\nA,2\n');
  assert.equal(cards.length, 1);
  assert.equal(duplicates, 1);
});

test('tsv: Anki header lines and tab-separated card row', () => {
  const { tsv } = convert('## Geo\nQ: Capital of France?\nA: Paris\n', { format: 'markdown' });
  const lines = tsv.trimEnd().split('\n');
  assert.equal(lines[0], '#separator:tab');
  assert.ok(lines.includes('#notetype column:3'));
  assert.ok(lines.includes('#tags column:4'));
  const row = lines[lines.length - 1].split('\t');
  assert.deepEqual(row, ['Capital of France?', 'Paris', 'Basic', 'Geo']);
});

test('tsv: newlines inside a field become <br> and HTML is escaped', () => {
  const tsv = toTsv([{ front: 'a <b>\nline2', back: 'x & y', type: NOTETYPE_BASIC, tags: [] }]);
  const row = tsv.trimEnd().split('\n').pop();
  assert.equal(row.split('\t')[0], 'a &lt;b&gt;<br>line2');
  assert.equal(row.split('\t')[1], 'x &amp; y');
});

test('convert: global tags are merged into every row', () => {
  const { tsv } = convert('Q: a\nA: b\n', { format: 'markdown', tags: ['imported'] });
  assert.ok(tsv.trimEnd().split('\n').pop().endsWith('\timported'));
});
