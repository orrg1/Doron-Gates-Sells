// ─── Procurement model (shared by the website and the server) ─────────
// The product plan, open-order enrichment and lead-time choice — pure functions,
// so the weekly email shows exactly the numbers the procurement page shows.
import { getDateVal, calcOrderPlan, isoToMonthKey, parseFlexDate, startOfToday, DAY_MS } from './data.js';

// ─── PROCUREMENT STATUS — one status and at most one note per row ─────
// Items whose Priority product family is "ייצור עצמי" are made in-house: they are planned
// under one pseudo-supplier of that name ("what to produce"), not ordered from a supplier.
export const OWN_MADE = 'ייצור עצמי';
export const isOwnMadeFamily = (fam) => /ייצור\s*עצמי/.test(String(fam || ''));
// What is no longer ordered. orderBlock = { suppliers: { name: 'phasing' }, products: { sku: 'stop' | 'keep' | 'mto' } }
// A product is out of purchasing when marked 'stop', or when its supplier is being phased out and
// the product was not marked 'keep' (still ordered from that supplier).
export const orderBlockOf = (orderBlock, sku, supplier) => {
  const pm = orderBlock?.products?.[sku];
  if (pm === 'stop') return 'product';
  if (pm === 'mto') return 'mto'; // made / bought only against a customer order — no stock target, no alerts
  if (supplier && orderBlock?.suppliers?.[supplier] === 'phasing' && pm !== 'keep') return 'supplier';
  return null;
};
export const procStatus = (p) => {
  if (p.orderBlocked) return 'stopped';
  if (p.currentStock === null) return 'unknown';
  if (p.suggestedOrder > 0) return p.risk === 'critical' ? 'now' : 'soon';
  if (p.overdue || p.shortNowCoveredByPO) return 'watch';
  return 'ok';
};
export const PROC_STATUS_LABEL = { now:'להזמין עכשיו', soon:'להזמין בקרוב', watch:'לעקוב', ok:'תקין', unknown:'אין נתוני מלאי', stopped:'לא מזמינים' };
// The single note shown under a product name — the most important one wins.
// substitutes as stored: drop self-links, chains (a secondary that is itself a primary) and broken rows
export const cleanSubstitutes = (raw = {}) => {
  const out = {};
  Object.entries(raw || {}).forEach(([k, r]) => { if (r && r.to && r.to !== k && (r.type === 'replace' || r.type === 'equal')) out[k] = { to: String(r.to), type: r.type }; });
  Object.keys(out).forEach(k => { if (out[out[k].to]) delete out[k]; });
  return out;
};
export const procChip = (p) => {
  if (p.inactive) return { t:'מוצר לא פעיל בפריוריטי', k:'muted' };
  if (p.orderBlocked === 'sub') return { t: p.subTo.type === 'replace' ? `הוחלף ב-${p.subTo.name} — מזמינים את החדש; המלאי שנשאר נמכר קודם` : `חלופה של ${p.subTo.name} — מזמינים דרכו`, k:'muted' };
  if (p.orderBlocked === 'nosales') return { t: p.isNew ? 'חדש — עוד לא נמכר; בלי המלצת הזמנה עד שיהיו מכירות' : 'לא נמכר בתקופה שנמשכה — בלי המלצת הזמנה', k:'muted' };
  if (p.orderBlocked === 'kit') return { t:'ערכה — הביקוש עובר לרכיבים שלה (עץ מוצר בפריוריטי)', k:'muted' };
  if (p.orderBlocked === 'mto') return { t: p.mtoAuto === 'own' ? 'ייצור עצמי — המלאי לא מתעדכן בפריוריטי, בלי המלצת הזמנה' : p.mtoAuto === 'size' ? 'לפי מידה — לא מחזיקים במלאי' : 'לפי הזמנה — בלי מלאי ובלי התראות', k:'muted' };
  if (p.subFrom && p.subStock > 0) return { t:`כולל ${p.subStock} יח׳ במלאי של ${p.subFrom.map(x => x.name).join(', ')} (${p.subFrom[0].type === 'replace' ? 'הדגם הקודם' : 'חלופה'})`, k:'muted' };
  if (p.negativeStock != null) return { t:`מלאי שלילי בפריוריטי (${p.negativeStock}) — לבדוק; בחישוב נספר כ-0`, k:'watch' };
  if (p.overdue) return { t:`הזמנה באיחור ${p.overdue.maxDays} ימים`, k:'now' };
  if (p.moqWarn) return { t:`העיגול ל${p.moqWarn.by === 'moq' ? 'כמות מינימום' : 'אריזות'} מוסיף ${p.moqWarn.extra} יח׳ — ${p.moqWarn.months != null ? `מלאי ל-${p.moqWarn.months} חודשים` : 'בלי מכירות'}`, k:'watch' };
  if (p.shortNowCoveredByPO) return { t:'חסר עכשיו · מכוסה בהזמנה', k:'watch' };
  if (p.priceChangePct!=null && Math.abs(p.priceChangePct) >= 3) return { t:`מחיר קניה ${p.priceChangePct>0?'עלה':'ירד'} ${Math.abs(p.priceChangePct).toFixed(0)}%`, k: p.priceChangePct>0 ? 'watch' : 'muted' };
  if (p.demandNote?.dir === 'usage') return { t:`מסומן כחומר לייצור — ההמלצה לפי ~${Math.round(p.demandNote.perMonth)} בחודש שיוצאים מהמלאי`, k:'watch' };
  if (p.demandNote?.dir === 'down') return { t:`מכירות בירידה — ההמלצה לפי ${Math.round(p.demandMonthly * 10) / 10} בחודש`, k:'watch' };
  if (p.demandNote?.dir === 'up') return { t:`מכירות בעלייה — ההמלצה לפי ${Math.round(p.demandMonthly * 10) / 10} בחודש`, k:'watch' };
  if (p.lifecycle === 'dying') return { t:'מכירות צונחות', k:'watch' };
  if (p.isLimitedData && p.avgDataMonths > 0) return { t:`נתונים מ-${p.avgDataMonths} ח׳ בלבד`, k:'muted' };
  if (p.effectiveCoverMonths != null && p.effectiveCoverMonths > 12) return { t:`מלאי ל-${Math.round(p.effectiveCoverMonths)} חודשים`, k:'muted' };
  return null;
};

// ─── The product plan (one row per product) — used by the procurement page AND the server (weekly email) ───
// Pure: everything it needs comes in `ctx`; the same numbers wherever it runs.
// Kits (Priority items with a bill of materials, TYPE P): a kit is sold, its parts are what is stocked and bought.
// Each kit sale becomes demand for its parts (qty × quantity per kit × (1 + scrap%)), with the kit's revenue
// split between the parts by quantity — so the parts get the right ABC class too.
export const explodeKits = (salesData = [], bom = {}) => {
  if (!bom || !Object.keys(bom).length) return salesData;
  const out = salesData.slice();
  salesData.forEach(row => {
    const parts = row.sku ? bom[row.sku] : null;
    if (!parts || !parts.length || !(row.quantity || row.total)) return;
    const totQ = parts.reduce((a, c) => a + (c.q || 0), 0) || 1;
    parts.forEach(c => {
      if (!c.k || !(c.q > 0)) return;
      out.push({ sku: c.k, description: c.n || c.k, date: row.date, quantity: (row.quantity || 0) * c.q * (1 + (c.scrap || 0) / 100), total: (row.total || 0) * c.q / totQ, viaKit: row.sku });
    });
  });
  return out;
};
export const computeProducts = (ctx) => {
  const { bom = {}, moqPriority = {} } = ctx;
  const salesData = explodeKits(ctx.salesData || [], bom);
  const moqMap = { ...moqPriority, ...(ctx.moqMap || {}) };
  const { excludeCurrentMonth, avgWindowMonths, stockouts, skipStockoutMonths, stockMap, minStockMap, lastSupBySku, supplierMap, costMap, itemsExtra, currencyMap, exchangeRates, costHistory, purchBySku, leadFor, incomingMap, overdueByProduct, monthsToStock, supplierConcentration, outliers, outlierDecisions, orderBlock, packOverride = {}, usageBySku = {}, usageMarks = {}, substitutes = {}, extraItems = {} } = ctx;
  if (!salesData.length) return [];
  const map = {};
  salesData.forEach(row => {
    const key = row.sku||row.description; if (!key) return;
    if (!map[key]) map[key] = { sku:row.sku||'', name:row.description||key, monthlyData:{}, monthlyRev:{}, totalQty:0, totalRev:0, kitQty:0 };
    if (row.viaKit) map[key].kitQty += row.quantity||0;
    else if (row.description && map[key].name === key) map[key].name = row.description;
    map[key].totalQty += row.quantity||0;
    map[key].totalRev += row.total||0;
    if (row.date) {
      map[key].monthlyData[row.date] = (map[key].monthlyData[row.date]||0)+(row.quantity||0);
      map[key].monthlyRev[row.date]  = (map[key].monthlyRev[row.date]||0)+(row.total||0);
    }
  });
  // Items the site knows (stock, purchases, open orders) but that never sold in the period pulled — so their card
  // opens too. isNew = bought lately / on order (shown in the list as "new"); no demand, so no order suggestion.
  Object.entries(extraItems || {}).forEach(([k, x]) => {
    if (!k || map[k]) return;
    map[k] = { sku: k, name: x?.name || k, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0, kitQty: 0, noSales: true, isNew: !!x?.isNew };
  });
  // ── Substitutes: { secondarySku: { to: primarySku, type: 'replace' | 'equal' } } ──
  // The primary is the one that is ordered: it takes the other's sales history as demand (a replacement
  // carries the old model's customers; two equal products share one demand), and the other's stock and
  // open orders count toward its plan. The secondary gets no order of its own.
  const subs = cleanSubstitutes(substitutes);
  const subFromOf = {};
  Object.entries(subs).forEach(([sec, r]) => {
    const a = map[sec]; if (!a) return;
    const t = (map[r.to] ||= { sku: r.to, name: itemsExtra?.[r.to]?.name || r.to, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0, kitQty: 0 });
    Object.entries(a.monthlyData).forEach(([d, q]) => { t.monthlyData[d] = (t.monthlyData[d] || 0) + q; });
    Object.entries(a.monthlyRev).forEach(([d, v]) => { t.monthlyRev[d] = (t.monthlyRev[d] || 0) + v; });
    t.totalQty += a.totalQty; t.totalRev += a.totalRev;
  });
  Object.entries(subs).forEach(([sec, r]) => { (subFromOf[r.to] ||= []).push({ sku: sec, type: r.type, name: map[sec]?.name || itemsExtra?.[sec]?.name || sec }); });
  // All months in dataset (used for sparkline / seasonality base)
  // Most customers are invoiced only at month-end/start of next month, so the
  // single most recent calendar month is almost always incomplete. When the
  // global toggle is on, drop it everywhere here — sparklines, seasonality,
  // averages, trend, forecast — rather than let a partial month masquerade as
  // a real data point (which would otherwise look like a false decline).
  let allMonthsFull = [...new Set(salesData.map(d=>d.date).filter(Boolean))].sort((a,b)=>getDateVal(a)-getDateVal(b));
  if (excludeCurrentMonth && allMonthsFull.length > 1) allMonthsFull = allMonthsFull.slice(0, -1);
  // Window months — for average calculation (default: last 12 months)
  const allMonths = avgWindowMonths === 0
    ? allMonthsFull
    : allMonthsFull.slice(-avgWindowMonths);
  const windowMonthSet = new Set(allMonths);
  // Seasonality uses complete months only (never the running month) and every calendar month from the product's
  // first sale on — a month without sales counts as 0, not as "no data".
  const fullMonthSet = new Set(allMonthsFull);
  // ── ABC on the SAME window as the averages ──
  // Previously ABC used all-time revenue while averages used the window, so a
  // product that was big two years ago and has since faded stayed an "A".
  Object.values(map).forEach(p => {
    p.windowRev = Object.entries(p.monthlyRev).reduce((s,[d,v]) => windowMonthSet.has(d) ? s+v : s, 0);
    p.monthlyDataWindow = Object.fromEntries(Object.entries(p.monthlyData).filter(([d]) => windowMonthSet.has(d)));
  });
  // Inactive products (Priority item status) are marked; the ABC ranking is among active ones only.
  Object.values(map).forEach(p => { const ex = itemsExtra?.[p.sku]; p.inactive = !!(ex && ex.inactive); });
  const totalWindowRev = Object.values(map).reduce((a,c)=>a+(c.inactive?0:Math.max(0,c.windowRev)),0);
  let cumulative = 0;
  const sorted = Object.values(map).sort((a,b)=>b.windowRev-a.windowRev || b.totalRev-a.totalRev);
  sorted.forEach(p => {
    if (p.inactive) { p.revPct = 0; p.abc = 'C'; return; }
    const pct = totalWindowRev>0 ? (Math.max(0,p.windowRev)/totalWindowRev)*100 : 0;
    // Classify by the running share BEFORE this product — so the product
    // that crosses the 80% line is still an A (otherwise a dominant best
    // seller holding e.g. 85% alone would be labelled B).
    const before = cumulative;
    cumulative += pct; p.revPct = pct;
    p.abc = p.windowRev<=0 ? 'C' : before<80 ? 'A' : before<95 ? 'B' : 'C';
  });
  const MONTH_ABBR = ['ינו','פבר','מרץ','אפר','מאי','יונ','יול','אוג','ספט','אוק','נוב','דצמ'];
  const lastMonthStr = allMonths[allMonths.length-1] || '';
  const lastMonIdx = MONTH_ABBR.indexOf(lastMonthStr.split('-')[0]);
  // the first month the plan covers: the running month when the window ends before it, else the one after
  const nowD = new Date(), runKey = `${MONTH_ABBR[nowD.getMonth()]}-${String(nowD.getFullYear()).slice(2)}`;
  const nextMonIdx = lastMonIdx === -1 ? -1 : lastMonthStr === runKey ? lastMonIdx : (lastMonIdx+1)%12;
  return sorted.map(p => {
    const key = p.sku||p.name;
    // ── Average monthly demand — calendar-based, zero-filled ──
    // Averaged over every calendar month from the product's FIRST sale
    // within the window through the end of the window — including months
    // with zero sales, so intermittent products aren't overstated. It still
    // avoids diluting a genuinely new product by NOT counting calendar
    // months before its first sale.
    const firstActiveIdx = allMonths.findIndex(m => (p.monthlyDataWindow[m]||0) > 0);
    let avgMonthly, avgDataMonths, isLimitedData, cappedVals = [];
    // Months the product was out of stock (≥ half the month) — low sales there were no demand signal.
    const so = stockouts[p.sku] || null;
    const outMonthKeys = so ? new Set(so.monthsOut.map(m => isoToMonthKey(m + '-01'))) : new Set();
    let skippedMonths = [];
    if (firstActiveIdx === -1) {
      avgMonthly = 0; avgDataMonths = 0; isLimitedData = true;
    } else {
      let relevantMonths = allMonths.slice(firstActiveIdx);
      if (skipStockoutMonths && outMonthKeys.size) {
        const kept = relevantMonths.filter(m => !outMonthKeys.has(m));
        if (kept.length >= 3) { skippedMonths = relevantMonths.filter(m => outMonthKeys.has(m)); relevantMonths = kept; }
      }
      const rawVals = relevantMonths.map(m => p.monthlyDataWindow[m]||0);
      const activeVals = rawVals.filter(v => v>0);
      // Cap (never drop) a rare abnormally-large single month — e.g. one
      // bulk order — at 3× the median of active months.
      cappedVals = rawVals;
      if (activeVals.length >= 3) {
        const sortedActive = [...activeVals].sort((a,b)=>a-b);
        const cap = sortedActive[Math.floor(sortedActive.length/2)] * 3;
        cappedVals = rawVals.map(v => v > cap ? cap : v);
      }
      avgMonthly = cappedVals.reduce((a,b)=>a+b,0) / relevantMonths.length;
      avgDataMonths = relevantMonths.length;
      isLimitedData = avgDataMonths < 3;
    }
    const sparkline = allMonths.slice(-6).map(m=>({m, v:p.monthlyData[m]||0}));
    const trendSeries = allMonths.slice(-12).map(m=>({month:m, qty:p.monthlyData[m]||0}));
    const last3 = allMonths.slice(-3).reduce((a,m)=>a+(p.monthlyData[m]||0),0)/3;
    const prev3 = allMonths.slice(-6,-3).reduce((a,m)=>a+(p.monthlyData[m]||0),0)/3;
    const trend = prev3>0?((last3-prev3)/prev3)*100:0;
    const currentStock = stockMap[key]??stockMap[p.sku]??stockMap[p.name]??null;
    const minStock     = minStockMap[key]??minStockMap[p.sku]??minStockMap[p.name]??null;
    // Last supplier invoice for this SKU — fills supplier / price when the item card has none.
    const lastP = lastSupBySku[p.sku] ?? lastSupBySku[key] ?? null;
    const ex = itemsExtra[p.sku] ?? itemsExtra[key] ?? null;
    const ownMade = isOwnMadeFamily(ex?.fam);
    const supplier     = ownMade ? OWN_MADE : (supplierMap[key]??supplierMap[p.sku]??supplierMap[p.name]??lastP?.s??null);
    // Bought in packs, sold by the unit: the pack size — set by hand on the site, else from the last supplier
    // invoice (stock units per document unit), else from the item card (purchase unit ≠ stock unit).
    const packSet = Number(packOverride[p.sku] ?? packOverride[key]) || null;
    const packSize = packSet > 1 ? packSet : packSet === 1 ? null
      : lastP?.pk > 1 ? lastP.pk : (ex?.conv > 1 && ex.buyUnit && ex.unit && ex.buyUnit !== ex.unit ? ex.conv : null);
    const packSource = !packSize ? null : packSet > 1 ? 'manual' : lastP?.pk > 1 ? 'invoice' : 'card';
    const packUnit = packSize ? (lastP?.pu || ex?.buyUnit || '') : '';
    let catalogCost  = costMap[key]??costMap[p.sku]??costMap[p.name]??null;
    // the item card's purchase price may be per pack — when it is ~pack × the per-unit invoice price, use it per unit
    if (packSize && catalogCost > 0 && lastP?.p > 0 && Math.abs(catalogCost / packSize - lastP.p) < Math.abs(catalogCost - lastP.p)) catalogCost = catalogCost / packSize;
    const costFromPurchase = catalogCost==null && lastP && lastP.p>0;
    // Last resort: Priority's average cost (always in ₪) when there is no item-card price and no supplier invoice.
    const costFromAvg = catalogCost==null && !costFromPurchase && ex?.avgCost>0;
    const currency     = costFromPurchase ? lastP.cur : costFromAvg ? 'ILS' : (currencyMap[key]??currencyMap[p.sku]??currencyMap[p.name]??null);
    // ── Unit cost — original currency AND ₪-converted ──
    // unitCost (₪) feeds every aggregate; unitCostOriginal stays in the
    // supplier's currency for per-row / supplier-facing displays. A foreign
    // cost with no rate in Settings is null (flagged), never silently 1:1.
    const unitCostOriginal = costFromPurchase ? lastP.p : costFromAvg ? ex.avgCost : catalogCost;
    const isForeignCost = currency && currency!=='ILS';
    // Rate: Settings first, else the rate Priority recorded on the last supplier invoice in that currency.
    const fxRate = !isForeignCost ? 1 : (exchangeRates?.[currency]>0 ? exchangeRates[currency] : (lastP && lastP.cur===currency && lastP.rate>0 ? lastP.rate : null));
    const costUsable = unitCostOriginal!=null && fxRate!=null;
    const unitCost = costUsable ? unitCostOriginal*fxRate : null;
    const costConverted = costUsable && isForeignCost ? currency : null;
    const costCurrencyBlocked = unitCostOriginal!=null && !costUsable ? currency : null;
    // ── Purchase price movement (from import history) ──
    const hist = costHistory[key]??costHistory[p.sku]??costHistory[p.name]??null;
    let priceChangePct = null, prevPrice = null, priceChangedAt = null;
    if (hist && hist.length >= 2) {
      const last = hist[hist.length-1], prev = hist[hist.length-2];
      if (prev.c > 0 && last.cur === prev.cur) { priceChangePct = (last.c-prev.c)/prev.c*100; prevPrice = prev.c; priceChangedAt = last.d; }
    }
    // No change recorded from item-card imports? Use the real invoice prices:
    // latest supplier-invoice price vs the previous different price in the same currency.
    if (priceChangePct == null) {
      const buys = (purchBySku[p.sku] || purchBySku[key] || []).filter(b => b.p > 0);
      if (buys.length >= 2) {
        const last = buys[0];
        const prev = buys.find(b => b.cur === last.cur && Math.abs(b.p - last.p) > 1e-6 && b.d < last.d);
        if (prev && (unitCostOriginal == null || Math.abs(last.p - unitCostOriginal) <= unitCostOriginal*0.02)) { priceChangePct = (last.p-prev.p)/prev.p*100; prevPrice = prev.p; priceChangedAt = last.d; }
      }
    }
    const avgDaily      = avgMonthly / 30;
    const coverageMonths = (currentStock!==null&&avgMonthly>0)?currentStock/avgMonthly:null;
    const coverageDays   = (currentStock!==null&&avgDaily>0)?Math.round(currentStock/avgDaily):null;
    // ── Seasonality index — average per calendar month vs overall annual average ──
    const firstFullIdx = allMonthsFull.findIndex(m => (p.monthlyData[m]||0) > 0);
    const seasonMonths = firstFullIdx === -1 ? [] : allMonthsFull.slice(firstFullIdx);
    const monthlyAvgs = MONTH_ABBR.map(mName => {
      const vals = seasonMonths.filter(d => d.startsWith(mName+'-')).map(d => p.monthlyData[d] || 0);
      return vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : 0;
    });
    const monthlyByYear = MONTH_ABBR.map(mName => {
      const yearMap = {};
      seasonMonths.forEach(date => {
        const hyphenIdx = date.indexOf('-');
        if (hyphenIdx === -1 || date.slice(0, hyphenIdx) !== mName) return;
        const yrRaw = date.slice(hyphenIdx + 1);
        const year = yrRaw.length <= 2 ? '20' + yrRaw.padStart(2,'0') : yrRaw;
        yearMap[year] = (yearMap[year]||0) + (p.monthlyData[date] || 0);
      });
      return Object.entries(yearMap).map(([year, qty]) => ({ year, qty })).sort((a,b) => a.year.localeCompare(b.year));
    });
    const annualAvg = monthlyAvgs.reduce((a,b)=>a+b,0)/12 || 1;
    // Only trust the seasonal index with 2+ years and 6+ distinct months.
    const monthsWithData = monthlyAvgs.filter(v=>v>0).length;
    const yearsOfData = seasonMonths.length / 12;
    const seasonalityReliable = yearsOfData >= 2 && monthsWithData >= 6;
    const seasonalityIdx = monthlyAvgs.map(v => +(v/annualAvg).toFixed(2));
    // ── Forecast next month ──
    const recent3 = allMonths.slice(-3);
    const recent3Avg = recent3.reduce((s,m)=>s+(p.monthlyData[m]||0),0) / Math.max(recent3.length,1);
    const trendFactor = Math.max(0.75, Math.min(1.4, 1 + (trend||0)/250));
    let seasonalFactor = 1;
    if (seasonalityReliable && nextMonIdx !== -1 && seasonalityIdx[nextMonIdx] > 0) {
      seasonalFactor = Math.max(0.5, Math.min(2.0, seasonalityIdx[nextMonIdx]));
    }
    const forecastNext = Math.round(recent3Avg * trendFactor * seasonalFactor);
    // ── Demand variability — zero-filled, same months & same values as the average ──
    // Previously computed only over months WITH sales, across all history,
    // against a zero-filled windowed mean — three different bases mixed
    // together, which distorted both safety stock and X/Y/Z.
    const stdDev = cappedVals.length > 1
      ? Math.sqrt(cappedVals.reduce((s,v)=>s+Math.pow(v-avgMonthly,2),0) / cappedVals.length)
      : 0;
    const cv = avgMonthly > 0 ? stdDev / avgMonthly : 0;
    const xyz = cv <= 0.5 ? 'X' : cv <= 1.0 ? 'Y' : 'Z';
    const abcXyz = (p.abc||'C') + xyz;

    // ── Demand used for the plan ──
    // The 12-month average reacts slowly. When the last 3 months moved far from it (below 60% or above 160%),
    // the plan uses the middle between the two — unless the drop comes from months the product was out of stock.
    const last3Keys = allMonths.slice(-3);
    const last3Avg = last3Keys.reduce((a,m)=>a+(p.monthlyData[m]||0),0) / Math.max(1, last3Keys.length);
    const last3Out = last3Keys.some(m => outMonthKeys.has(m));
    let demandMonthly = avgMonthly, demandNote = null;
    // (only for products selling 2+ a month that aren't irregular (Z) — for slow or erratic ones 3 quiet months are just noise)
    if (avgMonthly >= 2 && xyz !== 'Z' && avgDataMonths >= 6 && last3Keys.length === 3) {
      if (last3Avg < avgMonthly * 0.6 && !last3Out) { demandMonthly = (avgMonthly + last3Avg) / 2; demandNote = { dir: 'down', last3: last3Avg }; }
      else if (last3Avg > avgMonthly * 1.6) { demandMonthly = (avgMonthly + last3Avg) / 2; demandNote = { dir: 'up', last3: last3Avg }; }
    }
    // Used in production too (raw materials): what really left the stock, from the nightly stock snapshots.
    // Applied once the snapshots cover 60+ days and the outflow is well above what was sold.
    const usage = usageBySku[p.sku] || null;
    // only for products the person marked "נכנס לייצור" — a gap between stock and sales has other causes too
    // (delivery notes not invoiced yet, kit components, adjustments), so it is never assumed
    const usageApplied = !!(usageMarks[p.sku] && usage && usage.days >= 30 && usage.perMonth > demandMonthly);
    if (usageApplied) { demandMonthly = usage.perMonth; demandNote = { dir: 'usage', perMonth: usage.perMonth }; }

    // ── Effective lead time: per-supplier override if set, else the global slider ──
    const lf = leadFor(supplier);
    const effectiveLeadTime = lf.months;
    const leadTimeOverridden = lf.source === 'manual';
    const leadTimeSource = lf.source;

    // ── Lifecycle: compare last 3 vs previous 3 months ──
    const lcTrend  = prev3>0 ? (last3-prev3)/prev3*100 : 0;
    const lifecycle = lcTrend > 20 ? 'growing' : lcTrend > -20 ? 'stable' : lcTrend > -50 ? 'declining' : 'dying';

    // ── Incoming orders (already on the way) ──
    const incomingQty = incomingMap[key] ?? incomingMap[p.sku] ?? incomingMap[p.name] ?? 0;
    const overdue = overdueByProduct[key] ?? overdueByProduct[p.sku] ?? overdueByProduct[p.name] ?? null;
    // A negative balance in Priority is a bookkeeping gap (a sale before its receipt was entered, a count not
    // reported) — not a real shortage to buy back. The plan counts it as 0 and the product is flagged.
    const negativeStock = currentStock != null && currentStock < 0 ? currentStock : null;
    // stock and open orders of its substitutes (sold instead of it) count toward the plan
    const subFrom = subFromOf[p.sku] || null;
    const subStock = subFrom ? subFrom.reduce((t, x) => t + Math.max(0, Number(stockMap[x.sku]) || 0), 0) : 0;
    const subIncoming = subFrom ? subFrom.reduce((t, x) => t + (Number(incomingMap[x.sku]) || 0), 0) : 0;
    const stockForPlan = (currentStock != null ? Math.max(0, currentStock) : 0) + subStock;
    const effectiveStock = stockForPlan + incomingQty + subIncoming;
    const demandDaily = demandMonthly / 30;
    const effectiveCoverDays = (currentStock!==null && demandDaily > 0) ? Math.round(effectiveStock / demandDaily) : null;
    const effectiveCoverMonths = (currentStock!==null && demandMonthly > 0) ? effectiveStock / demandMonthly : null;

    // ── Suggested order (shared with the what-if scenario) ──
    const moq = moqMap[key] ?? moqMap[p.sku] ?? moqMap[p.name] ?? null;
    let orderBlocked = orderBlockOf(orderBlock, p.sku || key, supplier);
    // Made to order, recognised on its own (the person can still mark it "ממשיכים להזמין"):
    // own production — Priority's stock is not updated for it (production isn't reported), so there is
    // nothing to plan from — and custom-size items ("במידות", "באורך 0000") that never sit in stock.
    const mark = orderBlock?.products?.[p.sku || key] || null;
    const customSize = /במידות|באורך\s*0{3,}|\b0{4}\s*מ"?מ/.test(String(p.name || ''));
    const mtoAuto = !orderBlocked && mark !== 'keep' && (currentStock == null || currentStock <= 0) && (ownMade || customSize) ? (ownMade ? 'own' : 'size') : null;
    if (mtoAuto) orderBlocked = 'mto';
    const isKit = !!(bom[p.sku] && bom[p.sku].length);
    if (isKit && !orderBlocked) orderBlocked = 'kit'; // assembled from its parts — the parts get the demand
    const subTo = subs[p.sku] ? { ...subs[p.sku], name: map[subs[p.sku].to]?.name || subs[p.sku].to } : null;
    if (subTo && !orderBlocked) orderBlocked = 'sub'; // ordered through its substitute
    if (p.noSales && !p.subFrom && !subFromOf[p.sku] && !orderBlocked) orderBlocked = 'nosales'; // nothing to plan from yet
    const plan = calcOrderPlan({ avgMonthly: demandMonthly, stdDev, abc:p.abc, leadTime:effectiveLeadTime, leadTimeStd: lf.std, monthsToStock, seasonalityIdx, seasonalityReliable, nextMonIdx, effectiveStock, minStock, moq, pack: packSize || 1 });
    const { suggestedOrderRaw, suggestedOrderFlat, safetyStock, projectedDemand, serviceLevel, seasonalApplied } = plan;
    const suggestedOrder = orderBlocked ? 0 : plan.suggestedOrder; // not ordered any more → no recommendation
    // rounding up to the MOQ / whole packs buys more than a year of demand → warn before ordering
    const roundUp = suggestedOrder > 0 ? suggestedOrder - (plan.suggestedOrderRaw || 0) : 0;
    const moqExcessMonths = roundUp > 0 ? (demandMonthly > 0 ? roundUp / demandMonthly : Infinity) : 0;
    const moqWarn = moqExcessMonths > 12 ? { extra: roundUp, months: Number.isFinite(moqExcessMonths) ? Math.round(moqExcessMonths) : null, by: moq && moq > 0 ? 'moq' : 'pack' } : null;
    // already more than the plan needs (lead time + months of stock + buffer) with orders still open → part of them can wait
    const target = projectedDemand + plan.buffer;
    const overTarget = currentStock != null ? Math.floor(effectiveStock - target) : 0;
    const postponeQty = incomingQty > 0 && overTarget > 0 ? Math.min(incomingQty, overTarget) : 0;
    const orderCost = (suggestedOrder>0&&unitCost)?suggestedOrder*unitCost:null;
    const orderCostOriginal = (suggestedOrder>0&&unitCostOriginal)?suggestedOrder*unitCostOriginal:null;

    // ── Risk — judged on stock + what's already on the way ──
    // A product at 0 with 500 units arriving used to show "critical — order
    // now" while the order column said "enough". Risk now reflects whether
    // ACTION is needed; the physical shortage is kept as a separate flag.
    const riskOf = (stock, covM) => stock<=0 ? 'critical'
      : covM < effectiveLeadTime ? 'critical'
      : (minStock ? stock < minStock : covM < monthsToStock) ? 'low' : 'ok';
    const physicalRisk = currentStock!==null ? riskOf(stockForPlan, demandMonthly > 0 ? stockForPlan / demandMonthly : (stockForPlan>0?Infinity:0)) : 'unknown';
    const risk = currentStock!==null ? riskOf(effectiveStock, effectiveCoverMonths ?? (effectiveStock>0?Infinity:0)) : 'unknown';
    const shortNowCoveredByPO = incomingQty>0 && (physicalRisk==='critical'||physicalRisk==='low') && physicalRisk!==risk;

    // ── Combined risk score (0-100) — a prioritization aid, not a forecast ──
    // Weights: coverage 40% · demand volatility 20% · XYZ 15% · lead time 15% · supplier concentration 10%.
    const coverageRiskScore = { critical:100, low:60, ok:12, unknown:45 }[risk];
    const volatilityRiskScore = Math.min(100, Math.abs(trend||0));
    const xyzRiskScore = { X:10, Y:50, Z:100 }[xyz] ?? 50;
    // Lead time is in MONTHS. The old formula divided by 60 as if it were
    // days, so a 3-month supplier scored 5/100. 3+ months = max risk.
    const leadTimeRiskScore = Math.min(100, (effectiveLeadTime/3)*100);
    const supplierRiskScore = (supplier && supplierConcentration.totalAssigned>0)
      ? Math.min(100, (supplierConcentration.counts[supplier]||0) / supplierConcentration.totalAssigned * 100 * 3)
      : 0;
    const riskScore = Math.round(
      coverageRiskScore*0.40 + volatilityRiskScore*0.20 + xyzRiskScore*0.15 + leadTimeRiskScore*0.15 + supplierRiskScore*0.10
    );

    const out = { ...p, key, avgMonthly, avgDataMonths, isLimitedData, windowMonths: allMonths.length, avgDaily, sparkline, trendSeries, trend, forecastNext, seasonalFactor, seasonalityReliable, seasonalityIdx, monthlyAvgs, cv, stdDev, xyz, abcXyz, safetyStock, serviceLevel, projectedDemand, seasonalApplied, suggestedOrderFlat, lifecycle, currentStock, unitCost, unitCostOriginal, costConverted, costCurrencyBlocked, priceChangePct, prevPrice, priceChangedAt, minStock, supplier, currency, moq, effectiveLeadTime, leadTimeOverridden, leadTimeSource, leadTimeStd: lf.std, nextMonIdx, coverageMonths, coverageDays, incomingQty, overdue, effectiveStock, effectiveCoverDays, effectiveCoverMonths, suggestedOrder, suggestedOrderRaw, orderCost, orderCostOriginal, packSize, packSource, packUnit, risk, physicalRisk, shortNowCoveredByPO, riskScore };
    out.orderBlocked = orderBlocked; out.orderMark = mark; out.mtoAuto = mtoAuto;
    out.noSales = !!p.noSales && !subFromOf[p.sku]; out.isNew = !!p.isNew;
    out.subTo = subTo; out.subFrom = subFrom; out.subStock = subStock; out.subIncoming = subIncoming;
    out.moqWarn = orderBlocked ? null : moqWarn; out.isKit = isKit; out.kitQty = p.kitQty || 0; out.moqFromPriority = moqPriority[p.sku] != null && (ctx.moqMap || {})[p.sku] == null; out.planTarget = target; out.postponeQty = postponeQty;
    out.demandMonthly = demandMonthly; out.demandNote = demandNote; out.last3Avg = last3Avg; out.usage = usage; out.usageApplied = usageApplied; out.negativeStock = negativeStock;
    if (p.inactive) { out.suggestedOrder = 0; out.orderCost = 0; out.orderBlocked = out.orderBlocked || 'inactive'; }
    out.status = procStatus(out);
    out.statusRank = { now:0, soon:1, watch:2, unknown:3, ok:4, stopped:5 }[out.status];
    out.chip = procChip(out);
    out.costFromPurchase = costFromPurchase; out.costFromAvg = costFromAvg; out.lastPurchase = lastP;
    out.family = ex?.fam || ''; out.ownMade = ownMade; out.avgCostPriority = ex?.avgCost ?? null; out.listPrice = ex?.listPrice ?? null;
    out.lastSalePriority = ex?.lastSale || ''; out.lastBuyPriority = ex?.lastBuy || '';
    out.stockout = so; out.skippedMonths = skippedMonths;
    out.lostQty = so && so.outDays && avgMonthly > 0 ? Math.round(so.outDays * avgMonthly / 30) : 0;
    out.avgPrice = p.totalQty > 0 ? p.totalRev / p.totalQty : null;
    const ol = outliers[p.sku] || outliers[key];
    out.outliers = ol || null;
    out.outlierPending = ol ? ol.lines.filter(l => !outlierDecisions[l.id]).length : 0;
    out.outlierCapped = ol ? ol.lines.filter(l => outlierDecisions[l.id] === 'cap').length : 0;
    return out;
  });
};

// Open purchase orders with ₪ value, PO-vs-catalog price and lateness.
// leadFor (optional): an order without a delivery date in Priority gets an estimate — the day it was sent
// (else ordered) + the supplier's lead time — marked as estimated; it counts as late 30 days after that.
// shipByPo (optional, from linkShipmentsToPOs): a PO tied to a forwarder / hand-entered shipment takes that
// shipment's arrival date — a container at sea with a date is not "late" by the lead-time guess.
// exclude: { lineKey: true } — open lines the person said are not really coming (not counted as "on the way").
export const STALE_PO_DAYS = 180;
export const poLineKey = (o) => `${o.poNumber || ''}|${o.productKey || o.productName || ''}`;
export const enrichOrders = ({ openOrders = [], currencyMap = {}, exchangeRates = {}, costMap = {}, leadFor = null, shipByPo = {}, exclude = {}, inactiveSkus = null }) => openOrders.map(o => {
  const currency = currencyMap[o.productKey]??currencyMap[o.productName]??null;
  const isForeign = currency && currency!=='ILS';
  const rate = !isForeign ? 1 : (exchangeRates?.[currency]>0 ? exchangeRates[currency] : null);
  const costUsable = o.value!=null && rate!=null;
  const valueILS = costUsable ? o.value*rate : null;
  const costCurrencyBlocked = o.value>0 && isForeign && rate==null ? currency : null;
  const unitPriceOriginal = (o.value>0 && o.orderedQty>0) ? o.value/o.orderedQty : null;
  const catalogCost = costMap[o.productKey]??costMap[o.productName]??null;
  const poPriceDiffPct = (unitPriceOriginal!=null && catalogCost>0) ? ((unitPriceOriginal-catalogCost)/catalogCost)*100 : null;
  const today = startOfToday();
  let expectedDt = parseFlexDate(o.expectedDate), expectedEst = '', grace = 0;
  if (!expectedDt && leadFor) {
    const start = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
    const lf = start ? leadFor(o.supplier) : null;
    if (lf && lf.months > 0) {
      expectedDt = new Date(start.getTime() + Math.round(lf.months * 30) * DAY_MS);
      expectedEst = `${String(expectedDt.getDate()).padStart(2,'0')}/${String(expectedDt.getMonth()+1).padStart(2,'0')}/${expectedDt.getFullYear()}`;
      grace = 30;
    }
  }
  let expectedSrc = parseFlexDate(o.expectedDate) ? 'priority' : expectedEst ? 'lead' : '';
  // a shipment carries this PO: its arrival date replaces the lead-time guess; once it arrived, the PO is not late
  const ship = o.poNumber ? shipByPo[o.poNumber] : null;
  const shipArrived = !!(ship && (ship.received || ship.stage?.idx === 3));
  let shipRef = null;
  if (ship && !parseFlexDate(o.expectedDate)) {
    shipRef = { id: ship.id, cont: ship.cont || ship.track || '', arr: ship.arr || '', dep: ship.dep || '', arrived: shipArrived, manual: ship.src === 'manual' };
    if (!shipArrived && ship.arr) {
      expectedDt = parseFlexDate(ship.arr); grace = 7; expectedSrc = 'ship';
      expectedEst = `${String(expectedDt.getDate()).padStart(2,'0')}/${String(expectedDt.getMonth()+1).padStart(2,'0')}/${expectedDt.getFullYear()}`;
    }
  }
  const isOverdue = !shipArrived && !!expectedDt && (today - expectedDt) / DAY_MS > grace && o.status !== 'received';
  const daysLate = isOverdue ? Math.round((today - expectedDt)/DAY_MS) : 0;
  // open for half a year with no shipment on the way: maybe never coming (the person decides whether it still counts)
  const started = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
  const ageDays = started ? Math.round((today - started) / DAY_MS) : null;
  const lineKey = poLineKey(o);
  const stale = o.status !== 'received' && ageDays != null && ageDays > STALE_PO_DAYS && !(ship && !shipArrived);
  const excluded = !!exclude[lineKey];
  const inactiveItem = !!(inactiveSkus && inactiveSkus.has(o.productKey));
  return { ...o, currency, valueILS, costCurrencyBlocked, costConverted: costUsable && isForeign ? currency : null, unitPriceOriginal, catalogCost, poPriceDiffPct, isOverdue, daysLate, expectedEst, expectedSrc, shipRef,
    overdueEstimated: isOverdue && expectedSrc === 'lead', ageDays, stale, excluded, lineKey, inactiveItem };
});
export const overdueByProductOf = (ordersEnriched) => {
  const m = {};
  ordersEnriched.filter(o => o.isOverdue).forEach(o => { const k=o.productKey||o.productName; if(!m[k]) m[k]={qty:0,maxDays:0}; m[k].qty+=o.orderedQty||0; m[k].maxDays=Math.max(m[k].maxDays,o.daysLate); });
  return m;
};
export const incomingMapOf = (openOrders, exclude = {}) => {
  const map = {};
  openOrders.filter(o=>o.status!=='received' && !exclude[poLineKey(o)]).forEach(o => { const k = o.productKey||o.productName; map[k] = (map[k]||0) + (o.orderedQty||0); });
  return map;
};
export const supplierConcentrationOf = (supplierMap) => {
  const counts = {}; let totalAssigned = 0;
  Object.values(supplierMap).forEach(s => { if (!s) return; counts[s] = (counts[s]||0) + 1; totalAssigned++; });
  return { counts, totalAssigned };
};
// Which lead time a supplier gets: the manual setting first, then the one measured from real orders
// (PO status changed to "נשלחה" → supplier invoice; 1+ deliveries — fewer than 3 is marked as a rough figure),
// then: an importer (buys in a foreign currency) with no measurement gets IMPORT_DEFAULT_LEAD, everyone else the global value.
export const IMPORT_DEFAULT_LEAD = 3;
export const makeLeadFor = ({ leadStats = {}, leadTimeMap = {}, leadAddTransit = {}, leadTime, importSuppliers = null }) => (sup) => {
  const st = sup ? leadStats[sup] : null;
  const computedDays = st && st.n >= 1 ? st.median + (leadAddTransit[sup] ? st.transit : 0) : null;
  const std = st && st.n >= 3 ? st.std / 30 : 0; // variability needs a few deliveries to mean anything
  if (sup && leadTimeMap[sup] != null) return { months: leadTimeMap[sup], source: 'manual', std, computedDays, st };
  if (computedDays != null) return { months: Math.max(0.25, Math.round(computedDays / 30 * 10) / 10), source: st.n >= 3 ? 'computed' : 'computed-few', std, computedDays, st };
  if (sup && importSuppliers && importSuppliers.has(sup)) return { months: Math.max(leadTime, IMPORT_DEFAULT_LEAD), source: 'import-default', std: 0, computedDays: null, st };
  return { months: leadTime, source: 'global', std: 0, computedDays: null, st };
};
// Suppliers bought from in a foreign currency (supplier invoices) — importers.
export const importSuppliersOf = (purchaseLines = []) => {
  const set = new Set();
  purchaseLines.forEach(l => { if (l.s && l.cur && l.cur !== 'ILS' && l.cur !== 'ש"ח') set.add(l.s); });
  return set;
};
// What really left the stock per item, from the nightly snapshots (only changes are stored):
// per night, balance before + supplier invoices that day − balance after. For a raw material this
// includes what went into production (Priority has no production reporting here).
// Nights where hundreds of items jump with no sale or purchase behind them (a stock count / mass
// adjustment posted in Priority) are left out, so a count correction never looks like usage.
// Only items with a sensible balance at both ends are measured.
// bom: kit → parts; a kit sold takes its parts out of stock, so that counts as sold for the parts (not a gap)
export const usageFromSnapshots = ({ stockHistory, purchaseLines = [], salesLines = [], bom = {} } = {}) => {
  const days = (stockHistory?.days || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
  if (days.length < 2) return {};
  const d0 = days[0].d, d1 = days[days.length - 1].d;
  const fullSpan = Math.round((Date.parse(d1) - Date.parse(d0)) / 86400000);
  if (fullSpan < 14) return {};
  // purchases / sales per night: bucket i = (days[i-1].d, days[i].d]
  const dates = days.map(x => x.d);
  const bucketOf = (d) => { if (!(d > d0 && d <= d1)) return -1; let lo = 1, hi = dates.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] < d) lo = m + 1; else hi = m; } return lo; };
  const inB = [], soldB = [];
  purchaseLines.forEach(l => { if (l.junk || !l.k) return; const i = bucketOf(l.d); if (i < 0) return; (inB[i] ||= {})[l.k] = (inB[i][l.k] || 0) + (l.q || 0); });
  salesLines.forEach(l => {
    if (l.x || !l.k) return; const i = bucketOf(l.d); if (i < 0) return;
    (soldB[i] ||= {})[l.k] = (soldB[i][l.k] || 0) + (l.q || 0);
    (bom?.[l.k] || []).forEach(c => { if (c.k && c.q > 0) soldB[i][c.k] = (soldB[i][c.k] || 0) + (l.q || 0) * c.q * (1 + (c.scrap || 0) / 100); });
  });
  // pass 1: how many items moved with nothing behind them, per night
  const unexplained = [];
  { const cur = { ...days[0].s };
    for (let i = 1; i < days.length; i++) {
      let n = 0; const ch = days[i].s || {}, inn = inB[i] || {}, sold = soldB[i] || {};
      for (const k of Object.keys(ch)) { if (Math.abs((cur[k] || 0) + (inn[k] || 0) - (sold[k] || 0) - ch[k]) > 0.5) n++; }
      Object.assign(cur, ch); unexplained[i] = n;
    } }
  const sorted = unexplained.slice(1).sort((a, b) => a - b);
  const median = sorted.length ? sorted[sorted.length >> 1] : 0;
  const skip = new Set(); for (let i = 1; i < days.length; i++) if (unexplained[i] >= 50 && unexplained[i] > median * 4) skip.add(i);
  // pass 2: outflow per item over the nights that count
  const start = { ...days[0].s }, cur = { ...days[0].s }, outQ = {}, soldQ = {};
  let span = fullSpan; const skipped = [];
  for (let i = 1; i < days.length; i++) {
    const ch = days[i].s || {};
    if (skip.has(i)) { span -= Math.round((Date.parse(days[i].d) - Date.parse(days[i - 1].d)) / 86400000); skipped.push(days[i].d); Object.assign(cur, ch); continue; }
    const inn = inB[i] || {}, sold = soldB[i] || {};
    const ks = new Set([...Object.keys(ch), ...Object.keys(inn)]);
    for (const k of ks) { const before = cur[k] || 0, after = k in ch ? ch[k] : before; outQ[k] = (outQ[k] || 0) + before + (inn[k] || 0) - after; }
    for (const [k, q] of Object.entries(sold)) soldQ[k] = (soldQ[k] || 0) + q;
    Object.assign(cur, ch);
  }
  if (span < 14) return {};
  const out = {};
  Object.keys(start).forEach(k => {
    if (!(start[k] >= 0) || !(cur[k] >= 0)) return;
    const outflow = outQ[k] || 0;
    if (!(outflow > 0)) return;
    out[k] = { days: span, from: d0, to: d1, outflow: Math.round(outflow * 100) / 100, sold: Math.round((soldQ[k] || 0) * 100) / 100,
      perMonth: Math.round(outflow / span * 30 * 10) / 10, skipped };
  });
  return out;
};

// ─── Payment terms → cash flow by the day money leaves ───
// Priority's supplier card has terms like "ש60" / "ש120" (שוטף + N: end of the month + N days). The person can
// override per supplier: a deposit % paid when the order is sent, and the balance N days after arrival
// (end-of-month or not) or before the goods leave (departure).
export const parsePayTerms = (txt) => {
  const t = String(txt || '').replace(/\s+/g, '');
  const m = t.match(/^(?:ש|שוטף)\+?(\d{1,3})$/) || t.match(/שוטף\+?(\d{1,3})/);
  if (m) return { eom: true, days: Number(m[1]) };
  const n = t.match(/^(?:נטו|net)?\+?(\d{1,3})$/i);
  if (n) return { eom: false, days: Number(n[1]) };
  if (/מזומן|מראש|cash/i.test(t)) return { eom: false, days: 0 };
  return null;
};
export const termsFor = (sup, { manual = {}, supInfo = {} } = {}) => {
  const m = manual[sup];
  if (m) return { dep: Number(m.dep) || 0, base: m.base || 'arrival', eom: !!m.eom, days: Number(m.days) || 0, source: 'manual' };
  const p = parsePayTerms(supInfo.bySup?.[sup]?.pay);
  if (p) return { dep: 0, base: 'arrival', eom: p.eom, days: p.days, source: 'priority', text: supInfo.bySup[sup].pay };
  return { dep: 0, base: 'arrival', eom: false, days: 0, source: 'none' };
};
const addDays = (d, n) => new Date(d.getTime() + n * DAY_MS);
const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
export const payDateOf = (baseDate, t) => !baseDate ? null : addDays(t.eom ? endOfMonth(baseDate) : baseDate, t.days || 0);
// orders: enrichOrders output. Returns the open orders split into payments { date, value, kind:'deposit'|'balance', estimated }.
export const orderPayments = (orders = [], { manual = {}, supInfo = {}, today = startOfToday() } = {}) => {
  const out = [];
  orders.filter(o => o.status !== 'received' && !o.excluded).forEach(o => {
    const v = o.valueILS || 0; if (!(v > 0)) return;
    const t = termsFor(o.supplier, { manual, supInfo });
    const arrival = parseFlexDate(o.expectedDate) || (o.expectedEst ? parseFlexDate(o.expectedEst) : null);
    const estimated = !parseFlexDate(o.expectedDate) && o.expectedSrc !== 'ship';
    const sent = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
    const dep = t.dep > 0 ? Math.min(100, t.dep) / 100 : 0;
    if (dep > 0) {
      // a deposit for an order already sent was (most likely) paid — it is not ahead any more
      if (!sent || sent >= today) out.push({ o, date: sent || today, value: v * dep, kind: 'deposit', estimated: !sent, terms: t });
    }
    let base = arrival;
    if (t.base === 'departure') base = o.shipRef?.dep ? parseFlexDate(o.shipRef.dep) : (arrival ? addDays(arrival, -30) : null);
    const date = payDateOf(base, t);
    out.push({ o, date, value: v * (1 - dep), kind: 'balance', estimated, terms: t });
  });
  return out;
};

// ─── Supplier reliability from the shipments and measured lead times ───
// shipments: enriched rows with .sups (the Priority supplier names) and .change (arrival date moved).
export const supplierReliabilityOf = ({ shipments = [], leadStats = {}, sinceIso = null } = {}) => {
  const out = {};
  shipments.forEach(s => {
    if (s.src === 'manual' || (sinceIso && (s.firstSeen || s.dep || '') < sinceIso)) return;
    (s.sups || []).forEach(sup => {
      const r = (out[sup] ||= { ships: 0, delayed: 0, delayDays: 0, transit: [] });
      r.ships++;
      const d = s.change ? Math.round((Date.parse(s.change.to) - Date.parse(s.change.from)) / DAY_MS) : 0;
      if (d > 2) { r.delayed++; r.delayDays += d; }
      if (s.dep && s.arr) { const t = (Date.parse(s.arr) - Date.parse(s.dep)) / DAY_MS; if (t > 0 && t < 120) r.transit.push(t); }
    });
  });
  const sups = new Set([...Object.keys(out), ...Object.keys(leadStats)]);
  const res = {};
  sups.forEach(sup => {
    const r = out[sup] || { ships: 0, delayed: 0, delayDays: 0, transit: [] };
    const st = leadStats[sup] || null;
    const delayedPct = r.ships ? Math.round(r.delayed / r.ships * 100) : null;
    const avgDelay = r.delayed ? Math.round(r.delayDays / r.delayed) : 0;
    const tr = r.transit.slice().sort((a, b) => a - b);
    // 0–100: starts at 100; delayed shipments, long delays and a lead time that jumps around take points off
    let score = null;
    if (r.ships >= 2 || (st && st.n >= 3)) {
      score = 100;
      if (delayedPct != null) score -= delayedPct * 0.5;
      score -= Math.min(20, avgDelay);
      if (st && st.n >= 3 && st.median > 0) score -= Math.min(25, (st.std / st.median) * 50);
      score = Math.max(0, Math.round(score));
    }
    res[sup] = { ships: r.ships, delayed: r.delayed, delayedPct, avgDelay, transit: tr.length ? Math.round(tr[Math.floor(tr.length / 2)]) : null,
      leadMedian: st?.median ?? null, leadStd: st?.std ?? null, leadN: st?.n || 0, score };
  });
  return res;
};

// ─── Forecast accuracy ───
// log: { 'YYYY-MM': { items: { sku: [plan, fc] } } } (saved once a month by the server)
// actual: (sku, 'YYYY-MM') → quantity sold that month. Only finished months are judged.
export const forecastAccuracy = (log = {}, actualOf, { currentMonth = new Date().toISOString().slice(0, 7), names = {} } = {}) => {
  const months = Object.keys(log).filter(m => m < currentMonth).sort();
  const per = {}; const byMonth = [];
  months.forEach(m => {
    let absErr = 0, act = 0, bias = 0, n = 0;
    Object.entries(log[m]?.items || {}).forEach(([k, v]) => {
      const plan = Array.isArray(v) ? v[0] : v; if (!(plan >= 0)) return;
      const a = actualOf(k, m) || 0;
      absErr += Math.abs(plan - a); act += a; bias += plan - a; n++;
      const p = (per[k] ||= { k, name: names[k] || k, months: 0, plan: 0, act: 0, absErr: 0 });
      p.months++; p.plan += plan; p.act += a; p.absErr += Math.abs(plan - a);
    });
    if (n) byMonth.push({ m, n, wape: act > 0 ? Math.round(absErr / act * 100) : null, biasPct: act > 0 ? Math.round(bias / act * 100) : null, plan: Math.round(act + bias), act: Math.round(act) });
  });
  const items = Object.values(per).map(p => ({ ...p, plan: Math.round(p.plan * 10) / 10, biasPct: p.act > 0 ? Math.round((p.plan - p.act) / p.act * 100) : null, wape: p.act > 0 ? Math.round(p.absErr / p.act * 100) : null }));
  const tot = items.reduce((a, p) => ({ abs: a.abs + p.absErr, act: a.act + p.act, plan: a.plan + p.plan }), { abs: 0, act: 0, plan: 0 });
  return { months: byMonth, items, wape: tot.act > 0 ? Math.round(tot.abs / tot.act * 100) : null, biasPct: tot.act > 0 ? Math.round((tot.plan - tot.act) / tot.act * 100) : null, pending: Object.keys(log).filter(m => m >= currentMonth) };
};

// ─── Who to sell the excess stock to ───
// For each product in excess: the customers who bought it in the last 2 years and not in the last `quietDays`
// (they know the product and may need it again). byCustomer: the same, grouped into a calling list.
export const excessBuyers = (excessRows = [], salesLines = [], { today = new Date().toISOString().slice(0, 10), years = 2, quietDays = 60, cards = {} } = {}) => {
  const want = new Map(excessRows.map(p => [p.sku, p]));
  if (!want.size) return { byProduct: {}, byCustomer: [] };
  const since = new Date(Date.parse(today) - years * 365 * DAY_MS).toISOString().slice(0, 10);
  const quiet = new Date(Date.parse(today) - quietDays * DAY_MS).toISOString().slice(0, 10);
  const pairs = {};
  salesLines.forEach(l => {
    if (l.x || !l.cid || !want.has(l.k) || l.d < since || !(l.q > 0)) return;
    const key = l.cid + '|' + l.k;
    const p = (pairs[key] ||= { cid: String(l.cid), c: l.c, k: l.k, q: 0, v: 0, last: '', times: 0 });
    p.q += l.q; p.v += l.v || 0; p.times++; if (l.d > p.last) p.last = l.d; if (l.c) p.c = l.c;
  });
  const byProduct = {}, cust = {};
  Object.values(pairs).filter(p => p.last < quiet).forEach(p => {
    const card = cards[p.cid] || {};
    if (card.status && card.status !== 'פעיל' && card.status !== '') return; // closed customer cards
    const row = { ...p, name: card.name || p.c || p.cid, agent: card.agent || '', city: card.city || '' };
    (byProduct[p.k] ||= []).push(row);
    const pr = want.get(p.k);
    const c = (cust[p.cid] ||= { cid: p.cid, name: row.name, agent: row.agent, city: row.city, items: [], value: 0, last: '' });
    c.items.push({ k: p.k, n: pr.name, hisQ: Math.round(p.q), hisLast: p.last, excessQty: pr.onHandExcess ?? pr.excessQty, unit: pr.unitCost || null });
    // what is at stake: what he used to buy in a year (capped by the excess), at our cost
    c.value += Math.min(pr.onHandExcess ?? pr.excessQty ?? 0, p.q / years) * (pr.unitCost || 0);
    if (p.last > c.last) c.last = p.last;
  });
  Object.values(byProduct).forEach(list => list.sort((a, b) => b.q - a.q));
  const byCustomer = Object.values(cust).map(c => ({ ...c, value: Math.round(c.value), items: c.items.sort((a, b) => b.hisQ * (b.unit || 0) - a.hisQ * (a.unit || 0)) }))
    .sort((a, b) => b.value - a.value);
  return { byProduct, byCustomer };
};

// ─── Price lists to update: the purchase cost went up, the selling price did not follow ───
// cost: from the supplier invoices (₪, at each invoice's own rate). Now = the last invoice; before = the last invoice
// at least 6 months earlier. Price: the average selling price per unit in the 90 days before each of those dates
// (now: the last 90 days). Lost per year = (cost rise − price rise per unit) × units sold in the last 12 months.
export const priceListCheck = (purchaseHist = {}, salesLines = [], { today = new Date().toISOString().slice(0, 10), names = {}, minCostPct = 5, exclude = new Set() } = {}) => {
  const sales = {};
  salesLines.forEach(l => { if (l.x || !l.k || !(l.q > 0) || !(l.v > 0)) return; (sales[l.k] ||= []).push(l); });
  const avgPrice = (list, from, to) => { let q = 0, v = 0; list.forEach(l => { if (l.d > from && l.d <= to) { q += l.q; v += l.v; } }); return q >= 2 ? { p: v / q, q } : null; };
  const back = (iso, days) => new Date(Date.parse(iso) - days * DAY_MS).toISOString().slice(0, 10);
  const out = [];
  Object.entries(purchaseHist).forEach(([k, pts]) => {
    if (exclude.has(k) || !pts.length || !sales[k]) return;
    const now = pts[pts.length - 1];
    if (now.d < back(today, 365)) return; // not bought in the last year
    const then = [...pts].reverse().find(x => x.d <= back(now.d, 180));
    if (!then || !(then.ils > 0)) return;
    const costPct = (now.ils / then.ils - 1) * 100;
    const pNow = avgPrice(sales[k], back(today, 90), today), pThen = avgPrice(sales[k], back(then.d, 90), then.d);
    const q12 = sales[k].reduce((a, l) => a + (l.d > back(today, 365) ? l.q : 0), 0);
    const marginNow = pNow ? (pNow.p - now.ils) / pNow.p * 100 : null;
    const row = { k, name: names[k] || now.n || k, sup: now.s, costThen: then.ils, costNow: now.ils, costThenD: then.d, costNowD: now.d, costPct,
      priceThen: pThen?.p ?? null, priceNow: pNow?.p ?? null, pricePct: pThen && pNow ? (pNow.p / pThen.p - 1) * 100 : null, q12: Math.round(q12),
      marginNow, marginThen: pThen ? (pThen.p - then.ils) / pThen.p * 100 : null };
    row.lostYear = pThen && pNow ? Math.round(Math.max(0, (now.ils - then.ils) - (pNow.p - pThen.p)) * q12) : 0;
    row.belowCost = pNow ? pNow.p < now.ils : false;
    row.flag = row.belowCost ? 'below' : (costPct >= minCostPct && row.pricePct != null && row.pricePct < costPct - 3) ? 'lag' : null;
    out.push(row);
  });
  return out.filter(r => r.flag).sort((a, b) => (b.belowCost - a.belowCost) || b.lostYear - a.lostYear);
};
