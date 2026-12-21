// ─── Customer insight, from the sales lines the site already holds ───
// lines: { d: 'YYYY-MM-DD', inv, cid, c, k, n, q, v } (credit notes are lines with a negative quantity / value).
// Nothing here reads Priority.

const DAY = 86400000;
const back = (today, days) => new Date(Date.parse(today) - days * DAY).toISOString().slice(0, 10);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export const CREDIT_POLICIES = [
  { id: 'normal', label: 'רגיל', tone: 'muted' },
  { id: 'cash', label: 'מזומן מראש', tone: 'watch' },
  { id: 'stop', label: 'עצירת אשראי', tone: 'now' },
  { id: 'legal', label: 'בתביעה', tone: 'now' },
  { id: 'lost', label: 'חוב אבוד', tone: 'muted' },
];
export const DEFAULT_TAGS = [
  { id: 'vip', label: 'VIP', color: '#f59e0b' },
  { id: 'strategic', label: 'אסטרטגי', color: '#6366f1' },
  { id: 'ontime', label: 'משלם בזמן', color: '#10b981' },
];
export const policyOf = (pol = {}, cid) => pol[cid]?.policy || 'normal';
// customers whose debt is not "collectable" (in court / written off): out of the collection tasks and aging
export const skipDebtSet = (pol = {}) => new Set(Object.entries(pol).filter(([, p]) => p?.policy === 'legal' || p?.policy === 'lost').map(([id]) => id));
// customers not to sell more to on credit
export const noCreditSet = (pol = {}) => new Set(Object.entries(pol).filter(([, p]) => ['stop', 'legal', 'lost'].includes(p?.policy)).map(([id]) => id));
export const isVip = (p) => !!(p?.tags || []).some(t => t === 'vip' || t === 'strategic');

export const linesByCustomer = (lines = []) => {
  const by = {};
  lines.forEach(l => { if (!l.x && l.cid) (by[String(l.cid)] ||= []).push(l); });
  return by;
};

// ─── Health score (0–100) with the reasons, so the person sees why ───
// Compares the last 6 months with the 6 before: sales, how often he orders, how long since his last order against
// his usual gap; and payments (learned: are his late days getting worse?) and the share of his debt that is late.
export const healthScore = (lines = [], { today = new Date().toISOString().slice(0, 10), payLog = [], debt = null } = {}) => {
  const sales = lines.filter(l => (l.v || 0) > 0);
  const invDates = [...new Set(sales.map(l => l.d))].sort();
  if (invDates.filter(d => d >= back(today, 730)).length < 4) return null; // too little to judge
  const sum = (from, to) => sales.reduce((a, l) => a + (l.d > from && l.d <= to ? l.v : 0), 0);
  const cnt = (from, to) => new Set(sales.filter(l => l.d > from && l.d <= to).map(l => l.inv)).size;
  const r6 = sum(back(today, 182), today), p6 = sum(back(today, 365), back(today, 182));
  const f6 = cnt(back(today, 182), today), pf6 = cnt(back(today, 365), back(today, 182));
  const gaps = []; for (let i = 1; i < invDates.length; i++) gaps.push(daysBetween(invDates[i - 1], invDates[i]));
  const gap = median(gaps.slice(-12)) || 30;
  const since = daysBetween(invDates[invDates.length - 1], today);
  let score = 100; const reasons = [];
  if (p6 > 0) {
    const ch = r6 / p6 - 1;
    if (ch < -0.15) { const pts = Math.min(30, Math.round(-ch * 40)); score -= pts; reasons.push({ t: `קונה ${Math.round(-ch * 100)}% פחות מבחצי השנה הקודמת`, pts }); }
    else if (ch > 0.15) reasons.push({ t: `קונה ${Math.round(ch * 100)}% יותר מבחצי השנה הקודמת`, pts: 0, good: true });
  } else if (r6 > 0) reasons.push({ t: 'התחיל לקנות בחצי השנה האחרונה', pts: 0, good: true });
  if (pf6 >= 3 && f6 < pf6 * 0.7) { const pts = Math.min(15, Math.round((1 - f6 / pf6) * 25)); score -= pts; reasons.push({ t: `מזמין פחות פעמים (${f6} חשבוניות מול ${pf6})`, pts }); }
  if (since > gap * 2 && since > 45) { const pts = Math.min(30, Math.round((since / gap - 2) * 10) + 10); score -= pts; reasons.push({ t: `לא קנה ${since} ימים — בדרך כלל כל ${gap}`, pts }); }
  // payments: recent late days vs before
  const lates = payLog.filter(x => x.due && x.paid).map(x => ({ d: x.paid, late: daysBetween(x.due, x.paid) })).sort((a, b) => a.d.localeCompare(b.d));
  if (lates.length >= 4) {
    const half = Math.floor(lates.length / 2);
    const before = median(lates.slice(0, half).map(x => x.late)), recent = median(lates.slice(half).map(x => x.late));
    if (recent > before + 10) { const pts = Math.min(20, Math.round((recent - before) / 3)); score -= pts; reasons.push({ t: `מאחר יותר בתשלומים (${recent} ימים מול ${before})`, pts }); }
  }
  if (debt && debt.bal > 0 && debt.overdue > 0) {
    const share = debt.overdue / debt.bal;
    if (debt.maxLate > 60) { const pts = Math.min(25, Math.round(share * 15 + Math.min(10, debt.maxLate / 30))); score -= pts; reasons.push({ t: `${Math.round(share * 100)}% מהחוב באיחור, עד ${debt.maxLate} ימים`, pts }); }
  }
  score = Math.max(0, Math.round(score));
  return { score, level: score >= 75 ? 'good' : score >= 50 ? 'watch' : 'bad', reasons: reasons.sort((a, b) => b.pts - a.pts), since, gap, r6, p6 };
};

// ─── Prices: what he pays per product vs the other customers (last 12 months) and vs the cost ───
// priceIdx: per product, total value and quantity over everyone (12 months) — built once with priceIndex().
export const priceIndex = (lines = [], { today = new Date().toISOString().slice(0, 10) } = {}) => {
  const from = back(today, 365), idx = {};
  lines.forEach(l => { if (l.x || !l.k || !(l.q > 0) || !(l.v > 0) || l.d <= from) return; const p = (idx[l.k] ||= { v: 0, q: 0, byCust: {} }); p.v += l.v; p.q += l.q; const c = (p.byCust[l.cid] ||= { v: 0, q: 0 }); c.v += l.v; c.q += l.q; });
  return idx;
};
export const customerPrices = (lines = [], priceIdx = {}, { costOf = () => null, today = new Date().toISOString().slice(0, 10) } = {}) => {
  const by = {};
  lines.forEach(l => { if (!l.k || !(l.q > 0) || !(l.v > 0)) return; (by[l.k] ||= { k: l.k, n: l.n, hist: [] }).hist.push({ d: l.d, inv: l.inv, q: l.q, p: l.v / l.q }); if (l.n) by[l.k].n = l.n; });
  const from = back(today, 365);
  let vSum = 0, wDisc = 0, below = 0;
  const rows = Object.values(by).map(r => {
    r.hist.sort((a, b) => a.d.localeCompare(b.d));
    const last = r.hist[r.hist.length - 1];
    const idx = priceIdx[r.k], mine = idx?.byCust?.[lines[0]?.cid] || { v: 0, q: 0 };
    const oq = (idx?.q || 0) - mine.q, ov = (idx?.v || 0) - mine.v;
    const others = oq > 0 ? ov / oq : null;
    const cost = costOf(r.k);
    const recent = r.hist.filter(h => h.d > from);
    const myAvg = recent.length ? recent.reduce((a, h) => a + h.p * h.q, 0) / recent.reduce((a, h) => a + h.q, 0) : null;
    const disc = others && myAvg ? (others - myAvg) / others * 100 : null;
    const v12 = recent.reduce((a, h) => a + h.p * h.q, 0);
    if (disc != null && v12 > 0) { vSum += v12; wDisc += disc * v12; }
    const belowCost = cost != null && last && last.p < cost;
    if (belowCost && last.d > from) below++;
    return { ...r, last, myAvg, others, disc, cost, margin: cost != null && myAvg ? (myAvg - cost) / myAvg * 100 : null, belowCost, v12 };
  }).sort((a, b) => b.v12 - a.v12 || (b.last?.d || '').localeCompare(a.last?.d || ''));
  return { rows, avgDisc: vSum > 0 ? Math.round(wDisc / vSum) : null, below };
};

// ─── Credit notes / returns ───
export const customerCredits = (lines = [], { today = new Date().toISOString().slice(0, 10) } = {}) => {
  const from = back(today, 365);
  const recent = lines.filter(l => l.d > from);
  const sales = recent.reduce((a, l) => a + Math.max(0, l.v || 0), 0);
  const credits = recent.filter(l => (l.v || 0) < 0 || (l.q || 0) < 0);
  const value = -credits.reduce((a, l) => a + Math.min(0, l.v || 0), 0);
  const byProd = {};
  credits.forEach(l => { const p = (byProd[l.k || l.n] ||= { k: l.k, n: l.n, q: 0, v: 0, n2: 0 }); p.q += -(l.q || 0); p.v += -(l.v || 0); p.n2++; });
  return { value: Math.round(value), sales: Math.round(sales), pct: sales > 0 ? value / sales * 100 : 0, docs: new Set(credits.map(l => l.inv)).size,
    products: Object.values(byProd).sort((a, b) => b.v - a.v), lines: credits.sort((a, b) => b.d.localeCompare(a.d)) };
};
// everyone's credit share (12 months), for "compared with the average"
export const creditShareAll = (lines = [], { today = new Date().toISOString().slice(0, 10) } = {}) => {
  const from = back(today, 365); let s = 0, c = 0;
  lines.forEach(l => { if (l.x || l.d <= from) return; if ((l.v || 0) > 0) s += l.v; else c += -(l.v || 0); });
  return s > 0 ? c / s * 100 : 0;
};

// ─── Products he buys regularly and is due for (a quiet hint, not an alert) ───
export const dueProducts = (lines = [], { today = new Date().toISOString().slice(0, 10) } = {}) => {
  const by = {};
  lines.forEach(l => { if (!l.k || !(l.q > 0)) return; (by[l.k] ||= { k: l.k, n: l.n, dates: new Set(), q: [] }); by[l.k].dates.add(l.d); by[l.k].q.push(l.q); });
  return Object.values(by).map(p => {
    const ds = [...p.dates].sort(); if (ds.length < 3) return null;
    const gaps = []; for (let i = 1; i < ds.length; i++) gaps.push(daysBetween(ds[i - 1], ds[i]));
    const gap = median(gaps.slice(-8)); const since = daysBetween(ds[ds.length - 1], today);
    return gap && since >= gap * 0.9 && since <= gap * 3 ? { k: p.k, n: p.n, gap, since, usualQ: median(p.q.slice(-8)), last: ds[ds.length - 1] } : null;
  }).filter(Boolean).sort((a, b) => b.since / b.gap - a.since / a.gap);
};

// ─── "Customers like him also buy" ───
// Neighbours = customers whose product set (2 years) overlaps most with his (Jaccard). Suggests products that many
// of them buy and he does not.
export const similarBuys = (cid, byCust = {}, { today = new Date().toISOString().slice(0, 10), names = {} } = {}) => {
  const from = back(today, 730);
  const setOf = (ls) => new Set((ls || []).filter(l => l.d > from && l.k && (l.q || 0) > 0).map(l => l.k));
  const mine = setOf(byCust[cid]); if (mine.size < 3) return { neighbours: 0, items: [] };
  const sims = [];
  Object.entries(byCust).forEach(([id, ls]) => {
    if (id === String(cid)) return; const s = setOf(ls); if (s.size < 3) return;
    let inter = 0; s.forEach(k => { if (mine.has(k)) inter++; });
    if (inter < 2) return; const j = inter / (mine.size + s.size - inter);
    if (j >= 0.08) sims.push({ id, j, s });
  });
  sims.sort((a, b) => b.j - a.j); const top = sims.slice(0, 25);
  if (top.length < 3) return { neighbours: top.length, items: [] };
  const votes = {};
  top.forEach(x => x.s.forEach(k => { if (!mine.has(k)) votes[k] = (votes[k] || 0) + x.j; }));
  const total = top.reduce((a, x) => a + x.j, 0);
  const items = Object.entries(votes).map(([k, w]) => ({ k, n: names[k] || k, share: Math.round(w / total * 100), buyers: top.filter(x => x.s.has(k)).length }))
    .filter(x => x.buyers >= 3 && x.share >= 25).sort((a, b) => b.share - a.share).slice(0, 15);
  return { neighbours: top.length, items };
};

// ─── How he pays over time (learned from the invoices that close each night) ───
export const payTrend = (payLog = []) => {
  const by = {};
  payLog.filter(x => x.due && x.paid).forEach(x => { const m = x.paid.slice(0, 7); (by[m] ||= []).push(daysBetween(x.due, x.paid)); });
  return Object.keys(by).sort().map(m => ({ m, late: median(by[m]), n: by[m].length }));
};

// ─── Suggested marks (the person approves): from the debt and the learned payment delays ───
// debt: { maxLate, overdue } (debtAging row) · pay: { median, n } (payDelaysOf) · pol: the current custPolicy entry
export const markSuggestions = ({ debt = null, pay = null, pol = {} } = {}) => {
  const cur = pol.policy || 'normal', tags = pol.tags || [], out = [];
  if (pay && pay.n >= 3 && pay.median > 30 && cur === 'normal') out.push({ kind: 'policy', p: 'cash', why: `משלם בממוצע ${pay.median} ימים אחרי הפירעון` });
  if (debt && debt.maxLate > 365 && debt.overdue > 0 && !['legal', 'lost'].includes(cur)) out.push({ kind: 'policy', p: 'lost', why: `חוב בן ${debt.maxLate} ימים` });
  if (pay && pay.n >= 4 && pay.median <= 3 && !tags.includes('ontime')) out.push({ kind: 'tag', t: 'ontime', why: `משלם בזמן (${pay.n} חשבוניות)` });
  return out;
};
