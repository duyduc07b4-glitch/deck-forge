import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'cli.js');

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

test('cli: converts a markdown file to .tsv with exit code 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-forge-'));
  writeFileSync(join(dir, 'notes.md'), '# Lang\nQ: dog\nA: 犬\n');
  const res = runCli(['notes.md'], dir);
  assert.equal(res.status, 0, res.stderr);
  const out = readFileSync(join(dir, 'notes.tsv'), 'utf8');
  assert.match(out, /dog\t犬\tBasic\tLang/);
});

test('cli: csv input is auto-detected by extension', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-forge-'));
  writeFileSync(join(dir, 'notes.csv'), 'cat,猫\n');
  const res = runCli(['notes.csv', '-o', 'deck.txt'], dir);
  assert.equal(res.status, 0, res.stderr);
  assert.ok(existsSync(join(dir, 'deck.txt')));
  assert.match(readFileSync(join(dir, 'deck.txt'), 'utf8'), /cat\t猫\tBasic/);
});

test('cli: malformed line exits 1 and reports the line number, valid cards still written', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-forge-'));
  writeFileSync(join(dir, 'bad.md'), 'Q: good?\nA: yes\nA: orphan\n');
  const res = runCli(['bad.md'], dir);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /bad\.md:3:/);
  assert.match(readFileSync(join(dir, 'bad.tsv'), 'utf8'), /good\?\tyes\tBasic/);
});

test('cli: --reverse and --tags are applied', () => {
  const dir = mkdtempSync(join(tmpdir(), 'deck-forge-'));
  writeFileSync(join(dir, 'n.md'), 'Q: a\nA: b\n');
  const res = runCli(['n.md', '--reverse', '--tags', 'x,y'], dir);
  assert.equal(res.status, 0, res.stderr);
  assert.match(readFileSync(join(dir, 'n.tsv'), 'utf8'), /Basic \(and reversed card\)\tx y/);
});

test('cli: --help prints usage', () => {
  const out = execFileSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
  assert.match(out, /deck-forge/);
});
