// Suggested standard cost for items that have stock but no cost in Priority ("מלאי בלי מחיר").
// Read only: a suggestion to review and type into Priority by hand — nothing is sent anywhere.
// Sources, best first:
//   buy    — the last supplier invoice with a price (in its currency, at that invoice's rate)
//   kit    — a kit: the sum of its parts' costs (only when every part has a cost)
//   similar— items with the same name apart from numbers, in the same family, that do have a cost (median)
//   sale   — rough: the usual selling price × the cost/price ratio of the item's family
// Each hint: { cost (₪), src, level: 'high'|'mid'|'low', detail }

const median = (a) => { const s = a.filter(x => x > 0).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (n) => n == null ? null : Math.round(n * 100) / 100;
// name without numbers, sizes and punctuation — "מפתח מס' 048" and "מפתח מס' 111" become the same
export const nameShape = (n) => String(n || '').replace(/[0-9]+([.,/x×X*-][0-9]+)*/g, ' ').replace(/["'״׳()[\]{}.,:;/\\|+_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

export const costHints = ({ skus = [], costOf = () => null, purchaseLines = [], salesLines = [], bom = {}, names = {}, famOf = () => '', now = Date.now() } = {}) => {
  // last priced invoice line per item
  const lastBuy = {};
  purchaseLines.forEach(l => {
    if (!l || l.junk || !l.k || !(l.p > 0) || !(l.q > 0)) return;
    const prev = lastBuy[l.k];
    if (!prev || String(l.d) > String(prev.d)) lastBuy[l.k] = l;
  });
  const buyILS = (k) => { const l = lastBuy[k]; return l ? l.p * (l.rate > 0 ? l.rate : 1) : null; };
  const anyCost = (k) => { const c = costOf(k); return c > 0 ? c : buyILS(k); };

  // usual selling price (last 12 months) per item
  const since = new Date(now - 365 * 864e5).toISOString().slice(0, 10);
  const priceBy = {};
  salesLines.forEach(l => { if (l && l.k && !l.x && l.q > 0 && l.v > 0 && String(l.d) >= since) (priceBy[l.k] ||= []).push(l.v / l.q); });
  const salePrice = (k) => median(priceBy[k] || []);

  // cost/price ratio per family, from items that have both
  const ratios = {}, all = [];
  Object.keys(priceBy).forEach(k => { const c = costOf(k), p = salePrice(k); if (c > 0 && p > 0 && c < p * 1.5) { const r = c / p; (ratios[famOf(k) || ''] ||= []).push(r); all.push(r); } });
  const famRatio = (f) => { const a = ratios[f || ''] || []; return a.length >= 5 ? { r: median(a), fam: true } : all.length >= 5 ? { r: median(all), fam: false } : null; };

  // items with a cost, grouped by name shape + family
  const shapes = {};
  Object.keys(names).forEach(k => { const c = costOf(k); if (c > 0) (shapes[famOf(k) + '|' + nameShape(names[k])] ||= []).push({ k, c }); });

  const out = {};
  skus.forEach(k => {
    const b = lastBuy[k];
    if (b) {
      out[k] = { cost: round(buyILS(k)), src: 'buy', level: 'high',
        detail: `חשבונית ספק אחרונה ${String(b.d).slice(0, 10).split('-').reverse().join('/')}${b.s ? ` · ${b.s}` : ''}: ${b.p} ${b.cur || 'ILS'}${b.cur && b.cur !== 'ILS' ? ` × ${b.rate}` : ''} (בלי הובלה ומכס)` };
      return;
    }
    const parts = bom[k];
    if (Array.isArray(parts) && parts.length) {
      let sum = 0, ok = true;
      parts.forEach(p => { const c = anyCost(p.k); if (!(c > 0)) ok = false; else sum += c * (p.q || 1) * (1 + (p.scrap || 0) / 100); });
      if (ok && sum > 0) { out[k] = { cost: round(sum), src: 'kit', level: 'high', detail: `ערכה: סכום ${parts.length} רכיבים` }; return; }
    }
    const shape = nameShape(names[k]);
    const sib = shape.length >= 3 ? (shapes[famOf(k) + '|' + shape] || []).filter(x => x.k !== k) : [];
    if (sib.length) {
      const c = median(sib.map(x => x.c));
      const same = sib.every(x => Math.abs(x.c - c) / c < 0.15);
      out[k] = { cost: round(c), src: 'similar', level: same ? 'mid' : 'low',
        detail: `כמו ${sib.length === 1 ? 'פריט דומה' : `${sib.length} פריטים דומים`}: ${sib.slice(0, 3).map(x => `${names[x.k] || x.k} (${x.k})`).join(', ')}${sib.length > 3 ? '…' : ''}` };
      return;
    }
    const p = salePrice(k), fr = famRatio(famOf(k));
    if (p > 0 && fr) {
      out[k] = { cost: round(p * fr.r), src: 'sale', level: 'low',
        detail: `הערכה: מחיר מכירה רגיל ₪${Math.round(p).toLocaleString('he-IL')} × ${Math.round(fr.r * 100)}% (יחס עלות למחיר ${fr.fam ? 'במשפחה' : 'בכל המוצרים'})` };
    }
  });
  return out;
};

export const COST_HINT_SRC = { buy: 'קנייה אחרונה', kit: 'ערכה', similar: 'פריט דומה', sale: 'לפי מחיר מכירה' };
export const COST_HINT_LEVEL = { high: 'בטוח', mid: 'סביר', low: 'לבדוק' };
