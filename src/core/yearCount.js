// ─── Year-end stock count: the pure logic (no React, no network) ───
// Several people count at once; every count is its own entry (who, what, where, when, how many), so
// two counters never overwrite each other — an item's count is the sum of its entries.
// A manager can send an item to a recount: then the recount entries (round 2) replace the first count.
// Priority's count form (ספירות מלאי) is not open for the API here, so it comes in as a file / pasted
// table, and the result goes back as one column to paste — in the form's own line order.

export const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[,\s₪]/g, ''));
  return Number.isFinite(n) ? n : null;
};

// counted quantity per item: { k: { qty, round, n (entries), byZone: {zone: qty}, by: Set, last } }
export const countedOf = (entries = []) => {
  const out = {};
  for (const e of entries) {
    if (e.deleted) continue;
    const x = out[e.k] ||= { r1: 0, r2: 0, n1: 0, n2: 0, z1: {}, z2: {}, by: new Set(), last: '' };
    const q = Number(e.qty) || 0;
    if (e.round === 2) { x.r2 += q; x.n2++; x.z2[e.zone || ''] = (x.z2[e.zone || ''] || 0) + q; }
    else { x.r1 += q; x.n1++; x.z1[e.zone || ''] = (x.z1[e.zone || ''] || 0) + q; }
    x.by.add(e.by);
    if (e.at > x.last) x.last = e.at;
  }
  const res = {};
  for (const [k, x] of Object.entries(out)) {
    const second = x.n2 > 0;
    res[k] = { qty: round3(second ? x.r2 : x.r1), round: second ? 2 : 1, first: x.n1 ? round3(x.r1) : null, n: second ? x.n2 : x.n1,
      byZone: second ? x.z2 : x.z1, by: [...x.by], last: x.last };
  }
  return res;
};
const round3 = (n) => Math.round(n * 1000) / 1000;

// one row per item: what Priority says, what was counted, the difference and its value
export const countRows = ({ items = [], book = {}, entries = [] }) => {
  const c = countedOf(entries);
  return items.map(it => {
    const b = book[it.k] || {};
    const cnt = c[it.k] || null;
    const counted = it.final_qty != null ? Number(it.final_qty) : cnt ? cnt.qty : null;
    const bookQty = b.book != null ? Number(b.book) : null;
    const diff = counted != null && bookQty != null ? round3(counted - bookQty) : null;
    const value = diff != null && b.cost != null ? Math.round(diff * Number(b.cost)) : null;
    return { ...it, book: bookQty, cost: b.cost != null ? Number(b.cost) : null, gadishSite: b.gadish != null ? Number(b.gadish) : null,
      counted, entries: cnt ? cnt.n : 0, round: cnt ? cnt.round : 0, first: cnt ? cnt.first : null, byZone: cnt ? cnt.byZone : {},
      by: cnt ? cnt.by : [], last: cnt ? cnt.last : '', override: it.final_qty != null, diff, value };
  });
};

// lines that deserve a second count: a real difference in units AND in money (or no cost known)
export const needsRecount = (r, { minUnits = 1, minValue = 300, minPct = 5 } = {}) => {
  if (r.counted == null || r.book == null || r.diff == null || r.diff === 0 || r.approved || r.round === 2) return false;
  const pct = r.book ? Math.abs(r.diff) / Math.abs(r.book) * 100 : 100;
  if (Math.abs(r.diff) < minUnits || pct < minPct) return false;
  return r.value == null || Math.abs(r.value) >= minValue;
};

// ── a table from a file or from the clipboard → rows (arrays of strings) ──
export const rowsFromText = (text = '') => {
  const lines = String(text).replace(/\r/g, '').split('\n').filter(l => l.trim() !== '');
  const sep = lines.some(l => l.includes('\t')) ? '\t' : lines.some(l => l.includes(';')) && !lines.some(l => l.includes(',')) ? ';' : ',';
  return lines.map(l => sep === '\t' ? l.split('\t') : splitCsv(l, sep)).map(r => r.map(c => String(c ?? '').trim()));
};
const splitCsv = (line, sep) => {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
};

const HEAD = {
  k: /מק["'״]?ט|^מקט$|פריט|PARTNAME|sku|item/i,
  n: /תאור|תיאור|PARTDES|description|שם/i,
  book: /כמות\s*(במלאי|מלאי|במערכת|בספר|רשומה)|במלאי|יתרה|PQUANT|book|on hand/i,
  counted: /נספר|ספירה|כמות\s*בפועל|CQUANT|counted/i,
  bc: /ברקוד|BARCODE/i,
};
// Which column is which. The item-number column is the one whose values match the most known
// item numbers (headers differ between Priority screens and exports); the rest by their header.
export const detectColumns = (rows = [], knownKeys = new Set()) => {
  const width = Math.max(0, ...rows.map(r => r.length));
  const sample = rows.slice(0, 400);
  let k = -1, best = 0;
  for (let c = 0; c < width; c++) {
    const hits = sample.filter(r => r[c] && knownKeys.has(String(r[c]).trim())).length;
    if (hits > best) { best = hits; k = c; }
  }
  // header row: the first row before the data whose cells look like titles
  let header = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const r = rows[i];
    if (r.some(c => HEAD.k.test(c) || HEAD.book.test(c) || HEAD.counted.test(c))) { header = i; break; }
    if (k >= 0 && knownKeys.has(String(r[k] || '').trim())) break;
  }
  const head = header >= 0 ? rows[header] : [];
  const find = (re, not = []) => head.findIndex((h, i) => re.test(h) && !not.includes(i));
  if (k < 0 && header >= 0) k = find(HEAD.k);
  const n = find(HEAD.n, [k]);
  const counted = find(HEAD.counted, [k, n]);
  const book = find(HEAD.book, [k, n, counted]);
  const bc = find(HEAD.bc, [k, n, counted, book]);
  return { header, k, n, book, counted, bc, matched: best };
};

// the Priority form's lines, in its order
export const docLinesFrom = (rows, cols) => {
  const out = [];
  rows.forEach((r, i) => {
    if (i <= cols.header) return;
    const k = String(r[cols.k] ?? '').trim();
    if (!k) return;
    out.push({ i: out.length + 1, k, n: cols.n >= 0 ? String(r[cols.n] ?? '').trim() : '',
      book: cols.book >= 0 ? num(r[cols.book]) : null, counted: cols.counted >= 0 ? num(r[cols.counted]) : null,
      bc: cols.bc >= 0 ? String(r[cols.bc] ?? '').trim() : '' });
  });
  return out;
};

// What to paste into the form's "counted" column, line by line in the form's order.
// An item that appears on several lines gets its whole count on its first line and 0 on the rest (warned).
export const pasteColumn = (docLines = [], rows = []) => {
  const byK = Object.fromEntries(rows.map(r => [r.k, r]));
  const seen = new Set();
  const lines = docLines.map(l => {
    const r = byK[l.k];
    const dup = seen.has(l.k); seen.add(l.k);
    const qty = !r || r.counted == null ? null : dup ? 0 : r.counted;
    return { ...l, name: l.n || r?.n || '', qty, status: !r ? 'unknown' : r.counted == null ? 'uncounted' : dup ? 'dup' : 'ok', book: l.book ?? r?.book ?? null };
  });
  const inDoc = new Set(docLines.map(l => l.k));
  // counted but not in the form: Priority would keep its old balance for them (also a 0 count of an item Priority holds)
  const notInDoc = rows.filter(r => r.counted != null && (r.counted !== 0 || (r.book ?? 0) !== 0) && !inDoc.has(r.k));
  return { lines, notInDoc, uncounted: lines.filter(l => l.status === 'uncounted').length, dups: lines.filter(l => l.status === 'dup').length };
};

// After pasting: the form exported again → every line whose counted quantity differs from ours
export const verifyAgainst = (exported = [], expected = []) => {
  const want = expected.map(l => ({ k: l.k, qty: l.qty }));
  const issues = [];
  const n = Math.max(exported.length, want.length);
  for (let i = 0; i < n; i++) {
    const a = exported[i], b = want[i];
    if (!a) { issues.push({ i: i + 1, k: b.k, kind: 'missing', want: b.qty, got: null }); continue; }
    if (!b) { issues.push({ i: i + 1, k: a.k, kind: 'extra', want: null, got: a.counted }); continue; }
    if (a.k !== b.k) { issues.push({ i: i + 1, k: a.k, kind: 'order', wantK: b.k, want: b.qty, got: a.counted }); continue; }
    if (b.qty == null) continue; // nothing counted for this line — nothing to compare
    if (a.counted == null || Math.abs(a.counted - b.qty) > 1e-6) issues.push({ i: i + 1, k: a.k, kind: 'qty', want: b.qty, got: a.counted });
  }
  return { lines: n, ok: !issues.length, issues };
};

// search: item number, name or barcode; '*' = any run of characters; otherwise every word must appear
export const itemMatcher = (q) => {
  const t = String(q || '').trim().toLowerCase();
  if (!t) return () => false;
  if (t.includes('*')) {
    const re = new RegExp(t.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i');
    return (it) => re.test(it.k) || re.test(it.n || '') || (!!it.barcode && re.test(it.barcode));
  }
  const words = t.split(/\s+/).filter(Boolean);
  return (it) => { const hay = `${it.k} ${it.n || ''} ${it.barcode || ''}`.toLowerCase(); return words.every(w => hay.includes(w)); };
};

// movements in the site's data since the count started (they explain differences)
export const movementsSince = (sinceIso, salesLines = [], purchaseLines = []) => {
  const out = {};
  if (!sinceIso) return out;
  const d0 = String(sinceIso).slice(0, 10);
  for (const l of salesLines) if (!l.x && l.d >= d0 && l.k) { const m = out[l.k] ||= { out: 0, in: 0 }; m.out += Number(l.q) || 0; }
  for (const l of purchaseLines) if (!l.junk && l.d >= d0 && l.k) { const m = out[l.k] ||= { out: 0, in: 0 }; m.in += Number(l.q) || 0; }
  return out;
};
