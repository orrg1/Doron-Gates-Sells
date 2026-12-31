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

// ─── The count as Priority's own export of the count document (same rows, same 33 columns, same order) ───
// Only the counted quantity columns change; everything else stays as Priority wrote it. With `orig` (the file
// exported from Priority, as rows) it is filled in place; without it the same layout is built from the pulled document.
export const PRIORITY_COUNT_HEAD = ['תאריך', 'תעודה', 'מחסן', 'איתור', 'איזור במחסן', 'מעבר', 'טיפוס D/F/W', 'אחרונה', 'תיקון לתעודה', 'ספירה מחזורית', 'סטטוס', 'לטיפול', 'מספר שורות', 'חתימה', 'ת. חתימה', 'פרטים'];
export const PRIORITY_COUNT_COLS = ['שורה', 'מק"ט', 'כמות שנספרה (מפעל)', 'תאור מוצר', "יח' (מפעל)", 'כמות מחושבת (מפעל)', 'הפרש ספירה (מפעל)', 'פק"ע/מנה', 'סטטוס', 'כמות שנספרה (קנ/מכ)', "יח' קניה/מכירה", 'אישור ספירה', 'מספר דף', 'הערות', 'פעולה/משטח', 'קוד תאריך (DC)', 'איתור', 'מס. אריזות', 'קוד סוג אריזה', 'עלות ש"ח', 'עלות $', 'מטבע תנועה', 'מהדורת מוצר', 'מהדורת עץ מוצר', 'הוכן אוטומטית?', 'ברקוד', 'ברקוד משטח', 'מחסן', 'קבוצה בפילוג ABC', 'שם יצרן מהמנה', 'שם מלא יצרן מהמנה', 'מק"ט ספק/יצרן מהמנה', 'פרטים מהמנה'];
const excelDay = (iso) => { const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / 86400000) + 25569 : ''; };

export const priorityCountFile = ({ lines = [], doc = {}, items = [], orig = null }) => {
  const itemOf = Object.fromEntries(items.map(i => [i.k, i]));
  const byLine = new Map(lines.map(l => [Number(l.i), l]));
  const issues = [];
  let aoa, head;
  if (orig && orig.length) {
    aoa = orig.map(r => r.slice());
    const h = aoa.findIndex(r => r.some(c => String(c).trim() === 'שורה') && r.some(c => String(c).trim() === 'מק"ט'));
    if (h < 0) return { error: 'בקובץ לא נמצאה שורת הכותרות של שורות הספירה (עמודות "שורה" ו"מק"ט")' };
    head = { row: h, cols: aoa[h].map(c => String(c).trim()) };
  } else {
    const docRow = [excelDay(doc.date), doc.docno || '', doc.wh || '', 0, '', '', 'D', 'Y', '', '', '', '', lines.length, '', '', ''];
    aoa = [PRIORITY_COUNT_HEAD.slice(), docRow, PRIORITY_COUNT_COLS.slice()];
    lines.forEach(l => {
      const it = itemOf[l.k] || {};
      const unit = l.unit || it.unit || "יח'";
      const r = new Array(PRIORITY_COUNT_COLS.length).fill('');
      r[0] = l.i; r[1] = l.k; r[2] = 0; r[3] = l.n || it.n || ''; r[4] = unit; r[5] = l.book ?? 0; r[6] = 0; r[7] = '0'; r[8] = 'Goods';
      r[9] = 0; r[10] = unit; r[16] = '0'; r[17] = 0; r[19] = '0.000'; r[20] = '0.000'; r[24] = 'Y'; r[25] = l.bc || it.barcode || l.k; r[27] = doc.wh || '';
      aoa.push(r);
    });
    head = { row: 2, cols: PRIORITY_COUNT_COLS.slice() };
  }
  const col = (name) => head.cols.indexOf(name);
  const cLine = col('שורה'), cK = col('מק"ט'), cQty = col('כמות שנספרה (מפעל)'), cBook = col('כמות מחושבת (מפעל)'), cDiff = col('הפרש ספירה (מפעל)');
  const cQty2 = col('כמות שנספרה (קנ/מכ)'), cU1 = col("יח' (מפעל)"), cU2 = col("יח' קניה/מכירה");
  if (cQty < 0) return { error: 'בקובץ אין עמודה "כמות שנספרה (מפעל)"' };
  const seen = new Set();
  let filled = 0, kept = 0, unitKept = [];
  for (let r = head.row + 1; r < aoa.length; r++) {
    const row = aoa[r];
    const lineNo = Number(row[cLine]), k = String(row[cK] ?? '').trim();
    if (!k && !Number.isFinite(lineNo)) continue;
    const l = byLine.get(lineNo);
    if (!l) { issues.push({ line: lineNo, k, kind: 'extra', msg: 'שורה שלא הייתה במסמך שנמשך לאתר — משכו את המסמך מחדש' }); continue; }
    seen.add(lineNo);
    if (String(l.k) !== k) { issues.push({ line: lineNo, k, kind: 'order', msg: `באתר בשורה הזו ${l.k} — הסדר לא תואם, לא ממלאים` }); continue; }
    if (l.qty == null) { kept++; continue; } // not counted: left exactly as Priority exported it
    row[cQty] = l.qty; filled++;
    const book = Number(row[cBook]);
    if (cDiff >= 0 && Number.isFinite(book)) row[cDiff] = Math.round((l.qty - book) * 1000) / 1000;
    if (cQty2 >= 0) {
      const same = cU1 < 0 || cU2 < 0 || String(row[cU1]).trim() === String(row[cU2]).trim();
      const pack = Number(itemOf[k]?.pack);
      if (same) row[cQty2] = l.qty;
      else if (pack > 0) row[cQty2] = Math.round(l.qty / pack * 1000) / 1000;
      else unitKept.push({ line: lineNo, k, u1: row[cU1], u2: row[cU2] });
    }
  }
  lines.forEach(l => { if (!seen.has(Number(l.i)) && orig) issues.push({ line: l.i, k: l.k, kind: 'missing', msg: 'שורה שבאתר ולא בקובץ' }); });
  return { aoa, headRow: head.row, issues, filled, kept, unitKept };
};

// ─── Units: how the counter is asked, so a meter / kg item isn't counted as pieces ───
export const unitInfo = (u) => {
  const s = String(u || '').trim().replace(/[׳״"]/g, "'");
  if (!s || /^יח+'?$/.test(s) || s === "יח'") return { kind: 'unit', label: "יח'", ask: 'כמה יחידות?', short: '' };
  if (/מטר/.test(s) || s === "מ'") return { kind: 'meter', label: 'מטר', ask: 'כמה מטר?', short: 'מטר', hint: 'הפריט נספר במטרים — רשמו את האורך הכולל, לא מספר מוטות. אפשר עם נקודה (12.5), ואפשר לחבר חתיכות: 6+6+3.5' };
  if (/ק'?ג|קילו/.test(s)) return { kind: 'kg', label: 'ק"ג', ask: 'כמה ק"ג?', short: 'ק"ג', hint: 'הפריט נספר במשקל — שקלו ורשמו בק"ג. אפשר עם נקודה (2.75), ואפשר לחבר: 10+4.5' };
  if (/טון/.test(s)) return { kind: 'ton', label: 'טון', ask: 'כמה טון?', short: 'טון', hint: 'הפריט נספר בטונות — רשמו משקל בטון (אפשר עם נקודה)' };
  if (/זוג/.test(s)) return { kind: 'pair', label: 'זוגות', ask: 'כמה זוגות?', short: 'זוג', hint: 'הפריט נספר בזוגות — זוג אחד = 1' };
  return { kind: 'other', label: s, ask: `כמה ${s}?`, short: s, hint: `הפריט נספר ב-${s} — שימו לב ליחידה` };
};
// "6+6+3.5" → 15.5 ; "12,5" → 12.5 ; anything else that isn't a number → null
export const parseQty = (v) => {
  const s = String(v ?? '').trim().replace(/,/g, '.').replace(/\s+/g, '');
  if (!s) return null;
  if (!/^\d*\.?\d+(\+\d*\.?\d+)*\+?$/.test(s)) return null;
  const sum = s.split('+').filter(Boolean).reduce((a, x) => a + Number(x), 0);
  return Number.isFinite(sum) ? Math.round(sum * 1000) / 1000 : null;
};
