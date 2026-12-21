// ─── Customer debts (from Priority's "אובליגו לקוחות", read only) ───
// Stored by the server as the dataset custDebts:
//   { at, fullAt, customers: { [custNo]: { n: name, bal: account balance, items: [{ iv, d: invoice date, due, s: amount, t: kind }] } } }
// Aging is by the due date (the day the customer should have paid); an item with no due date uses its own date.

export const DEBT_BUCKETS = [
  { id: 'notDue', label: 'עוד לא הגיע מועד', min: -Infinity, max: 0 },
  { id: 'd30', label: '1–30 ימים', min: 1, max: 30 },
  { id: 'd60', label: '31–60', min: 31, max: 60 },
  { id: 'd90', label: '61–90', min: 61, max: 90 },
  { id: 'over90', label: 'מעל 90', min: 91, max: Infinity },
];
const DAY = 86400000;
const isoDay = (s) => (s ? String(s).slice(0, 10) : '');
const daysBetweenIso = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const bucketOf = (late) => DEBT_BUCKETS.find(b => late >= b.min && late <= b.max)?.id || 'notDue';

// data: the custDebts dataset. opts.limits: { custNo: max credit (₪) } set on the site.
// opts.skip: customers whose debt is in court / written off (customer policy) — shown, but kept out of the totals and aging
export const debtAging = (data, { today = new Date().toISOString().slice(0, 10), limits = {}, skip = null } = {}) => {
  const customers = [];
  const totals = { bal: 0, overdue: 0, items: 0, buckets: Object.fromEntries(DEBT_BUCKETS.map(b => [b.id, 0])), overLimit: 0, skipped: { n: 0, bal: 0, overdue: 0 } };
  const byDueMonth = {};
  Object.entries(data?.customers || {}).forEach(([id, c]) => {
    const buckets = Object.fromEntries(DEBT_BUCKETS.map(b => [b.id, 0]));
    let overdue = 0, maxLate = 0, oldestDue = '', weightedLate = 0;
    const items = (c.items || []).map(it => {
      const due = isoDay(it.due) || isoDay(it.d);
      const late = due ? daysBetweenIso(due, today) : 0;
      return { ...it, due, d: isoDay(it.d), late };
    }).sort((a, b) => (a.due || '').localeCompare(b.due || ''));
    // credit notes and payments not matched to an invoice (negative lines) pay off the oldest invoices first —
    // like the ledger does — so what is "overdue" is what is really still owed
    let credit = -items.reduce((a2, it) => a2 + Math.min(0, Number(it.s) || 0), 0);
    items.forEach(it => {
      const s0 = Number(it.s) || 0;
      if (s0 <= 0) { it.open = 0; return; }
      const take = Math.min(credit, s0); credit -= take; it.open = Math.round((s0 - take) * 100) / 100;
    });
    if (credit > 0) buckets.notDue -= credit; // more credit than invoices: a credit balance
    items.forEach(it => {
      const s = it.open;
      buckets[bucketOf(it.late)] += s;
      if (it.late > 0 && s > 0) {
        overdue += s; weightedLate += s * it.late;
        if (it.late > maxLate) maxLate = it.late;
        if (!oldestDue || it.due < oldestDue) oldestDue = it.due;
      }
      // money still to come in, by the month it is due (overdue → this month)
      if (s > 0 && !(skip && skip.has(id))) { const m = it.late > 0 ? today.slice(0, 7) : (it.due || today).slice(0, 7); byDueMonth[m] = (byDueMonth[m] || 0) + s; }
    });
    const bal = Number(c.bal) || 0;
    if (overdue > Math.max(0, bal)) overdue = Math.max(0, bal); // never more than the ledger balance
    const limit = Number(limits[id]) || 0;
    const row = { id, name: c.n || id, bal, ord: Number(c.ord) || 0, doc: Number(c.doc) || 0, overdue: Math.round(overdue), buckets, maxLate, oldestDue, avgLate: overdue > 0 ? Math.round(weightedLate / overdue) : 0,
      items, limit, overLimit: limit > 0 && bal > limit ? Math.round(bal - limit) : 0 };
    customers.push(row);
    if (skip && skip.has(id)) { row.skipped = true; totals.skipped.n++; totals.skipped.bal += bal; totals.skipped.overdue += overdue; return; }
    totals.bal += bal; totals.overdue += overdue; totals.items += items.length;
    DEBT_BUCKETS.forEach(b => { totals.buckets[b.id] += buckets[b.id]; });
    if (row.overLimit) totals.overLimit++;
  });
  customers.sort((a, b) => b.overdue - a.overdue || b.bal - a.bal);
  const months = Object.keys(byDueMonth).sort().map(m => ({ m, value: Math.round(byDueMonth[m]) }));
  return { customers, totals: { ...totals, bal: Math.round(totals.bal), overdue: Math.round(totals.overdue) }, months, at: data?.at || null, fullAt: data?.fullAt || null };
};

// What changed since the last pull: customers whose balance moved (their open invoices are read again),
// new ones, and ones that are gone (paid up — their invoices are dropped without another read).
export const debtChanges = (prev = {}, summary = []) => {
  const now = new Set(summary.map(x => x.id));
  const changed = summary.filter(x => !prev[x.id] || Math.abs((Number(prev[x.id].bal) || 0) - (Number(x.bal) || 0)) >= 0.5).map(x => x.id);
  const gone = Object.keys(prev).filter(id => !now.has(id));
  return { changed, gone };
};

// ─── Learning how each customer really pays ───
// Every night the open invoices are compared with yesterday's: an invoice that is gone was paid (that day).
// payLog: { custNo: [{ iv, due, paid, s }] }. Returns the median days past the due date, per customer and overall.
const median = (arr) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
export const payDelaysOf = (payLog = {}) => {
  const byCust = {}; const all = [];
  Object.entries(payLog).forEach(([id, list]) => {
    const lates = (list || []).filter(x => x.due && x.paid).map(x => daysBetweenIso(x.due, x.paid));
    all.push(...lates);
    if (lates.length) byCust[id] = { median: median(lates), n: lates.length };
  });
  return { byCust, global: { median: all.length >= 10 ? median(all) : null, n: all.length } };
};
// When the money from the open invoices is expected: due date + how late this customer usually pays
// (his own median after 2+ paid invoices, else everyone's, else on the due date). Overdue → no earlier than today.
export const expectedCollections = (aging, delays = { byCust: {}, global: {} }, { today = new Date().toISOString().slice(0, 10) } = {}) => {
  const months = {};
  const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  (aging?.customers || []).forEach(c => {
    const own = delays.byCust?.[c.id];
    const lag = own && own.n >= 2 ? Math.max(0, own.median) : Math.max(0, delays.global?.median || 0);
    c.items.forEach(it => {
      if (!(it.open > 0)) return;
      let when = addDays(it.due || today, lag);
      if (when < today) when = today;
      const m = when.slice(0, 7); months[m] = (months[m] || 0) + it.open;
    });
  });
  return Object.keys(months).sort().map(m => ({ m, value: Math.round(months[m]) }));
};
// Invoices that were open yesterday and are gone today = paid today (only for customers whose invoices were read again).
export const paidSince = (prevItems = [], nowItems = [], today) => {
  const now = new Set(nowItems.map(x => x.iv));
  return prevItems.filter(x => x.iv && (Number(x.s) || 0) > 0 && !now.has(x.iv)).map(x => ({ iv: x.iv, due: x.due || x.d || '', paid: today, s: x.s }));
};
