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
export const debtAging = (data, { today = new Date().toISOString().slice(0, 10), limits = {} } = {}) => {
  const customers = [];
  const totals = { bal: 0, overdue: 0, items: 0, buckets: Object.fromEntries(DEBT_BUCKETS.map(b => [b.id, 0])), overLimit: 0 };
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
      if (s > 0) { const m = it.late > 0 ? today.slice(0, 7) : (it.due || today).slice(0, 7); byDueMonth[m] = (byDueMonth[m] || 0) + s; }
    });
    const bal = Number(c.bal) || 0;
    if (overdue > Math.max(0, bal)) overdue = Math.max(0, bal); // never more than the ledger balance
    const limit = Number(limits[id]) || 0;
    const row = { id, name: c.n || id, bal, overdue: Math.round(overdue), buckets, maxLate, oldestDue, avgLate: overdue > 0 ? Math.round(weightedLate / overdue) : 0,
      items, limit, overLimit: limit > 0 && bal > limit ? Math.round(bal - limit) : 0 };
    customers.push(row);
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
