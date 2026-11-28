// deck-forge core: Markdown / CSV notes -> Anki cards. Zero dependencies.

export const NOTETYPE_BASIC = 'Basic';
export const NOTETYPE_REVERSED = 'Basic (and reversed card)';
export const NOTETYPE_CLOZE = 'Cloze';

const CLOZE_RE = /\{\{c\d+::/;

/** Turn a heading into an Anki tag (no spaces allowed in tags). */
export function headingToTag(heading) {
  return heading
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeKey(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Convert ==highlight== marks into Anki cloze deletions {{c1::..}}, {{c2::..}}. */
export function highlightsToCloze(text) {
  let n = 0;
  return text.replace(/==([^=]+)==/g, (_m, inner) => {
    n += 1;
    return `{{c${n}::${inner.trim()}}}`;
  });
}

function hasCloze(text) {
  return CLOZE_RE.test(text);
}

function joinField(lines) {
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Parse Markdown notes.
 * Directives: `Q:` question, `A:` answer, `C:` cloze sentence where the
 * parts to hide are wrapped in ==...==. Headings (#...) become tags.
 * Returns { cards, errors, duplicates }.
 */
export function parseMarkdown(text, options = {}) {
  const cards = [];
  const errors = [];
  const lines = text.split(/\r?\n/);
  const headingStack = []; // [{level, tag}]
  let pending = null; // {kind:'qa'|'cloze', q:[], a:null|[], line}

  const currentTags = () => headingStack.map((h) => h.tag).filter(Boolean);

  function flush(endLine) {
    if (!pending) return;
    if (pending.kind === 'qa') {
      const front = joinField(pending.q);
      const back = pending.a === null ? '' : joinField(pending.a);
      if (!front) {
        errors.push({ line: pending.line, message: 'Question with no text' });
      } else if (pending.a === null || !back) {
        errors.push({ line: pending.line, message: 'Question without an answer (missing A: line)' });
      } else if (hasCloze(front)) {
        cards.push({ front, back, type: NOTETYPE_CLOZE, tags: [...currentTagsAt(pending)], line: pending.line });
      } else {
        cards.push({
          front,
          back,
          type: options.reverse ? NOTETYPE_REVERSED : NOTETYPE_BASIC,
          tags: [...currentTagsAt(pending)],
          line: pending.line,
        });
      }
    } else {
      const raw = joinField(pending.q);
      const converted = highlightsToCloze(raw);
      if (!hasCloze(converted)) {
        errors.push({ line: pending.line, message: 'Cloze line has no ==...== highlight and no {{c1::...}} deletion' });
      } else {
        cards.push({ front: converted, back: '', type: NOTETYPE_CLOZE, tags: [...currentTagsAt(pending)], line: pending.line });
      }
    }
    pending = null;
  }

  // Tags in effect where the card STARTED (headings may change after).
  function currentTagsAt(p) {
    return p.tags;
  }

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = rawLine.replace(/\s+$/, '');
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush(lineNo);
      const level = heading[1].length;
      while (headingStack.length && headingStack[headingStack.length - 1].level >= level) headingStack.pop();
      const tag = headingToTag(heading[2]);
      if (tag) headingStack.push({ level, tag });
      return;
    }
    const qm = line.match(/^Q:\s?(.*)$/i);
    if (qm) {
      flush(lineNo);
      pending = { kind: 'qa', q: [qm[1]], a: null, line: lineNo, tags: currentTags() };
      return;
    }
    const am = line.match(/^A:\s?(.*)$/i);
    if (am) {
      if (!pending || pending.kind !== 'qa') {
        errors.push({ line: lineNo, message: 'A: line without a preceding Q: line' });
        return;
      }
      if (pending.a !== null) {
        errors.push({ line: lineNo, message: 'Second A: line for the same question' });
        return;
      }
      pending.a = [am[1]];
      return;
    }
    const cm = line.match(/^C:\s?(.*)$/i);
    if (cm) {
      flush(lineNo);
      pending = { kind: 'cloze', q: [cm[1]], a: null, line: lineNo, tags: currentTags() };
      return;
    }
    if (pending) {
      if (pending.kind === 'qa' && pending.a !== null) pending.a.push(line);
      else pending.q.push(line);
    }
    // Lines outside any card (prose, blank lines) are ignored.
  });
  flush(lines.length);

  return dedupe(cards, errors);
}

/** Minimal RFC-4180 CSV parser. Returns rows: [{cells, line}] (line = first line of the row). */
export function parseCsvRows(text) {
  const rows = [];
  let cells = [];
  let cell = '';
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  let i = 0;
  const pushCell = () => { cells.push(cell); cell = ''; };
  const pushRow = () => { pushCell(); rows.push({ cells, line: rowLine }); cells = []; };
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      if (ch === '\n') line += 1;
      cell += ch; i += 1; continue;
    }
    if (ch === '"') { inQuotes = true; i += 1; continue; }
    if (ch === ',') { pushCell(); i += 1; continue; }
    if (ch === '\r') { i += 1; continue; }
    if (ch === '\n') { pushRow(); line += 1; rowLine = line; i += 1; continue; }
    cell += ch; i += 1;
  }
  if (cell !== '' || cells.length > 0) pushRow();
  return rows;
}

const HEADER_WORDS = new Set(['front', 'back', 'question', 'answer', 'q', 'a', 'tags', 'tag', 'text', 'extra']);

/**
 * Parse CSV notes: 2 columns (front, back) or 3 (front, back, tags).
 * A first row of header words (front/back/...) is skipped.
 * A front containing {{c1::...}} becomes a Cloze card.
 */
export function parseCsv(text, options = {}) {
  const cards = [];
  const errors = [];
  const rows = parseCsvRows(text);
  rows.forEach((row, rowIdx) => {
    const cells = row.cells.map((c) => c.trim());
    if (cells.every((c) => c === '')) return; // blank row
    if (rowIdx === 0 && cells.length >= 2
      && HEADER_WORDS.has(cells[0].toLowerCase()) && HEADER_WORDS.has(cells[1].toLowerCase())) {
      return; // header row
    }
    if (cells.length < 2 || cells.length > 3) {
      errors.push({ line: row.line, message: `CSV row must have 2 or 3 columns, found ${cells.length}` });
      return;
    }
    const [front, back, tagCell] = cells;
    if (!front) {
      errors.push({ line: row.line, message: 'CSV row with an empty front' });
      return;
    }
    const tags = tagCell ? tagCell.split(/\s+/).filter(Boolean) : [];
    if (hasCloze(front)) {
      cards.push({ front, back: back || '', type: NOTETYPE_CLOZE, tags, line: row.line });
    } else {
      cards.push({
        front,
        back: back || '',
        type: options.reverse ? NOTETYPE_REVERSED : NOTETYPE_BASIC,
        tags,
        line: row.line,
      });
    }
  });
  return dedupe(cards, errors);
}

function dedupe(cards, errors) {
  const seen = new Map();
  const kept = [];
  let duplicates = 0;
  for (const card of cards) {
    const key = `${card.type}|${normalizeKey(card.front)}`;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.set(key, card);
    kept.push(card);
  }
  return { cards: kept, errors, duplicates };
}

function escapeField(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, '<br>');
}

/** Serialize cards to an Anki-importable TSV (also valid as .txt). */
export function toTsv(cards, options = {}) {
  const globalTags = options.tags || [];
  const out = [
    '#separator:tab',
    '#html:true',
    '#notetype column:3',
    '#tags column:4',
  ];
  for (const card of cards) {
    const tags = [...new Set([...(card.tags || []), ...globalTags])];
    out.push([
      escapeField(card.front),
      escapeField(card.back || ''),
      card.type,
      tags.join(' '),
    ].join('\t'));
  }
  return out.join('\n') + '\n';
}

/** Convert note text (markdown or csv) into { tsv, cards, errors, duplicates }. */
export function convert(text, options = {}) {
  const format = options.format || 'markdown';
  const parsed = format === 'csv' ? parseCsv(text, options) : parseMarkdown(text, options);
  return { ...parsed, tsv: toTsv(parsed.cards, options) };
}
