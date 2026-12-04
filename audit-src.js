// TEMPORARY audit (stages 2–4) — runs inside the proc-audit edge function on the stored datasets.
// Reads only; nothing is written anywhere.
import { excessOf } from '../src/core/digest.js';
import { applyCustomerNames, WALKIN_NAME, regularPairs, stoppedBuying, dueToReorder, supplierOnTime, supplierLeadTimes, purchasePriceHistory, priceIncreases, inactiveWithStock, applyCardNames,
  mergeLinesIntoMonthly, detectOutliers, saleLineId, matchShipSupplier, daysBetween, stockTimelines, stockoutSummary, productStartDates, inactiveSkusOf, withShipMarks, DAY_MS } from '../src/core/data.js';
import { computeProducts, enrichOrders, overdueByProductOf, incomingMapOf, supplierConcentrationOf, makeLeadFor, importSuppliersOf, usageFromSnapshots } from '../src/core/procModel.js';

// the same product model the digest / procurement page use (copied from digest.js buildDigest)
const productsOf = ({ app, sets }, now) => {
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso(now);
  const salesLinesAll = applyCardNames(sets.procSalesLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const salesLines = salesLinesAll.filter(l => !l.x);
  const purchaseLines = applyCardNames(sets.procPurchaseLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const shipments = withShipMarks(sets.procShipments || [], app.procShipReceived || {}, app.procShipDelivery || {});
  const stockMap = app.procurementStock || {};
  const supplierMap = app.procurementSupplier || {};
  const costMap = app.procurementCost || {}, currencyMap = app.procurementCurrency || {};
  const exchangeRates = app.exchangeRates || {};
  const openOrders = app.openOrders || [];
  const shipSupOverride = app.procShipSupplierMap || {};
  const outliers = detectOutliers(salesLines, { sinceIso: iso(now - 365 * DAY_MS) });
  const decisions = app.procOutlierDecisions || {};
  const caps = {}; Object.values(outliers).forEach(o => o.lines.forEach(l => { if (decisions[l.id] === 'cap') caps[l.id] = l.cap; }));
  const linesForPlan = Object.keys(caps).length ? salesLines.map(l => { const c = caps[saleLineId(l)]; return c != null ? { ...l, q: c } : l; }) : salesLines;
  const salesData = mergeLinesIntoMonthly(sets.dashboardSalesData || [], linesForPlan);
  const from = iso(now - 364 * DAY_MS);
  const skus = [...new Set(salesLines.filter(l => l.d >= from).map(l => l.k))].filter(k => k && stockMap[k] != null);
  const stockouts = stockoutSummary(stockTimelines({ stockHistory: sets.stockHistory, currentStock: stockMap, salesLines, purchaseLines, skus, fromIso: from, toIso: today, startBy: productStartDates({ itemsExtra: sets.procItemsExtra || {}, purchaseLines }) }));
  const knownSuppliers = [...new Set([...purchaseLines.map(l => l.s), ...Object.values(supplierMap).filter(Boolean), ...openOrders.map(o => o.supplier).filter(Boolean)])];
  const supOf = (s) => shipSupOverride[s.sup] === '' ? null : (shipSupOverride[s.sup] ?? matchShipSupplier(s.sup, knownSuppliers));
  const transitBySupplier = {};
  shipments.forEach(s => { const sup = supOf(s); if (sup && s.dep && s.arr) { const d = daysBetween(s.dep, s.arr); if (d > 0 && d < 120) (transitBySupplier[sup] ||= []).push(d); } });
  const leadStats = supplierLeadTimes({ purchaseLines, poMeta: sets.procPoMeta || {}, transitBySupplier, sinceIso: iso(now - 540 * DAY_MS) });
  const leadFor = makeLeadFor({ leadStats, importSuppliers: importSuppliersOf(purchaseLines), leadTimeMap: app.procurementLeadTime || {}, leadAddTransit: app.procLeadAddTransit || {}, leadTime: app.procDefaultLeadTime != null && Number.isFinite(Number(app.procDefaultLeadTime)) ? Number(app.procDefaultLeadTime) : 1 });
  const ordersEnriched = enrichOrders({ openOrders, currencyMap, exchangeRates, costMap, leadFor });
  const purchBySku = {}, lastSupBySku = {};
  purchaseLines.forEach(l => { if (l.junk) return; (purchBySku[l.k] ||= []).push(l); if (!lastSupBySku[l.k]) lastSupBySku[l.k] = l; });
  const productsAll = computeProducts({ usageBySku: usageFromSnapshots({ stockHistory: sets.stockHistory, purchaseLines, salesLines }), salesData, excludeCurrentMonth: app.excludeCurrentMonth !== false, avgWindowMonths: Number.isFinite(Number(app.procAvgWindow)) && app.procAvgWindow != null ? Number(app.procAvgWindow) : 12, stockouts, skipStockoutMonths: app.procSkipStockoutMonths !== '0' && app.procSkipStockoutMonths !== 0,
    stockMap, minStockMap: app.procurementMinStock || {}, lastSupBySku, supplierMap, costMap, itemsExtra: sets.procItemsExtra || {}, currencyMap, exchangeRates,
    costHistory: app.procurementCostHistory || {}, purchBySku, leadFor, incomingMap: incomingMapOf(openOrders), overdueByProduct: overdueByProductOf(ordersEnriched),
    moqMap: app.procurementMOQ || {}, monthsToStock: Number(app.procMonthsToStock) || 2, supplierConcentration: supplierConcentrationOf(supplierMap), outliers, outlierDecisions: decisions, orderBlock: app.procOrderBlock || {}, packOverride: app.procPackSize || {} });
  return { productsAll, ordersEnriched, leadFor, stockMap, costMap, currencyMap, exchangeRates, salesLines };
};

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const r0 = (n) => Math.round(n || 0);
const top = (a, n = 12) => a.slice(0, n);

export const runAudit = ({ app = {}, sets = {} }, { now = Date.now(), parts = ['cust', 'sup', 'stock'] } = {}) => {
  const out = {};
  const lines = applyCustomerNames(sets.procSalesLines || [], sets.priorityCustomers || {});
  const today = iso(now);

  if (parts.includes('cust')) {
    const C = {};
    // ids vs names
    const namesById = {}, idsByName = {};
    let noCid = 0, noCidV = 0;
    lines.forEach(l => {
      if (!l.cid) { noCid++; noCidV += l.v || 0; }
      if (l.cid) (namesById[l.cid] ||= new Set()).add(l.c);
      if (l.c) (idsByName[l.c] ||= new Set()).add(l.cid || '');
    });
    const cards = sets.priorityCustomers || {};
    C.customersCount = new Set(lines.filter(l => !l.walkin).map(l => l.c)).size; C.walkinLines = lines.filter(l => l.walkin).length; C.walkinV12 = Math.round(lines.filter(l => l.walkin && l.d >= iso(now - 365 * DAY)).reduce((a, l) => a + (l.v || 0), 0));
    C.lines = lines.length; C.noCid = noCid; C.noCidV = r0(noCidV);
    C.idsWithSeveralNames = Object.entries(namesById).filter(([, s]) => s.size > 1).map(([id, s]) => ({ id, n: s.size, names: [...s].slice(0, 4) }));
    C.namesWithSeveralIds = Object.entries(idsByName).filter(([, s]) => s.size > 1).length;
    C.idsNotInCards = [...new Set(lines.map(l => l.cid).filter(Boolean))].filter(id => !cards[id]).length;
    // card name ≠ invoice name (site joins card by id, then name)
    let cardNameDiff = 0; const cardNameDiffEx = [];
    Object.entries(namesById).forEach(([id, s]) => { const cn = cards[id]?.name; if (cn && ![...s].includes(cn)) { cardNameDiff++; if (cardNameDiffEx.length < 8) cardNameDiffEx.push({ id, card: cn, inv: [...s] }); } });
    C.cardNameDiff = cardNameDiff; C.cardNameDiffEx = cardNameDiffEx;

    // churn the way the customers page does it: name-keyed months, last 2 full months = 0
    const curMonth = today.slice(0, 7);
    const months = [...new Set(lines.map(l => l.d.slice(0, 7)))].sort();
    const eff = months.filter(m => m < curMonth);
    const last2 = eff.slice(-2), last12 = eff.slice(-12);
    const byCust = {};
    lines.forEach(l => { const c = (byCust[l.c] ||= { c: l.c, cid: l.cid, m: {}, tot: 0, neg: 0, days: new Set() }); const m = l.d.slice(0, 7); c.m[m] = (c.m[m] || 0) + (l.v || 0); c.tot += l.v || 0; if ((l.v || 0) < 0) c.neg += l.v; if (l.v > 0) c.days.add(l.d); });
    const custs = Object.values(byCust);
    const effSet = new Set(eff); const firstEff = (c) => Object.keys(c.m).filter(m => effSet.has(m)).sort()[0];
    const churned = custs.filter(c => c.c !== WALKIN_NAME).filter(c => { const f = firstEff(c); if (!f) return false; const isNew = eff.indexOf(f) >= eff.length - 2; return !isNew && last2.every(m => !(c.m[m] > 0)) && !(c.m[last2[0]] < 0 || c.m[last2[1]] < 0) ; });
    // of the churned, how many are irregular buyers (their usual gap between buying months is > 2 months),
    // and how many already bought again this month
    const gapMonths = (c) => { const ms = Object.keys(c.m).filter(m => c.m[m] > 0).sort(); const g = []; for (let i = 1; i < ms.length; i++) { const [y1, m1] = ms[i - 1].split('-').map(Number), [y2, m2] = ms[i].split('-').map(Number); g.push((y2 - y1) * 12 + m2 - m1); } g.sort((a, b) => a - b); return g.length ? g[Math.floor(g.length / 2)] : null; };
    const churnRecentlyActive = churned.filter(c => last12.some(m => c.m[m] > 0));
    C.churnedAll = churned.length;
    C.churnedActiveInLast12 = churnRecentlyActive.length;
    C.churnedIrregular = churnRecentlyActive.filter(c => (gapMonths(c) || 0) > 2).length;
    C.churnedOneTimers = churnRecentlyActive.filter(c => Object.keys(c.m).filter(m => c.m[m] > 0).length <= 2).length;
    C.churnedBoughtThisMonth = churnRecentlyActive.filter(c => c.m[curMonth] > 0).length;
    C.churnedBigLost = top(churnRecentlyActive.map(c => ({ c: c.c, y12: r0(last12.reduce((a, m) => a + (c.m[m] || 0), 0)), gap: gapMonths(c), activeMonths: Object.keys(c.m).filter(m => c.m[m] > 0).length, thisMonth: r0(c.m[curMonth] || 0) })).sort((a, b) => b.y12 - a.y12), 15);
    // credit notes
    C.custNegativeTotal = custs.filter(c => c.tot < 0).map(c => ({ c: c.c, tot: r0(c.tot) })).slice(0, 10);
    C.creditsSum12 = r0(lines.filter(l => l.d.slice(0, 7) >= (last12[0] || '') && l.v < 0).reduce((a, l) => a + l.v, 0));
    C.sales12 = r0(lines.filter(l => l.d.slice(0, 7) >= (last12[0] || '') && l.d.slice(0, 7) < curMonth).reduce((a, l) => a + (l.v || 0), 0));
    // month where all of a customer's net revenue is negative (credit in a month without a sale)
    C.negMonths12 = custs.reduce((a, c) => a + last12.filter(m => c.m[m] < 0).length, 0);
    // stopped / due
    const reg = regularPairs(lines, { now });
    const st = stoppedBuying(lines, { now }), due = dueToReorder(lines, { now });
    C.regularPairs = reg.length; C.stopped = st.length; C.due = due.length;
    // seasonal check: of the stopped pairs, how many had the same silence window last year (bought in the same months last year, then paused)
    const pairDays = {}; lines.forEach(l => { if (l.q > 0 && l.k) (pairDays[(l.cid || l.c) + '|' + l.k] ||= []).push(l.d); });
    const lyPause = (p) => { const from = iso(Date.parse(p.last) - 365 * DAY + p.medGap * DAY), to = iso(now - 365 * DAY); return !(pairDays[(p.cid || p.c) + '|' + p.k] || []).some(d => d > from && d <= to); };
    C.stoppedSeasonalLike = st.filter(lyPause).length;
    C.stoppedCustomerGone = st.filter(p => !p.customerActive).length;
    C.stoppedTop = top(st.map(p => ({ c: p.c, k: p.k, n: p.n, silence: p.silence, every: p.everyDays, y: p.yearlyValue, custActive: p.customerActive, seasonal: lyPause(p) })), 10);
    // due: medGap small (≤10 days) means "due" fires after ~15 days — noisy?
    C.dueShortGap = due.filter(p => p.medGap <= 10).length;
    // price lists: names in the price-list map that are not a customer card name
    const pl = sets.custPriceLists?.map || {};
    const cardNames = new Set(Object.values(cards).map(x => x.name));
    const plNames = new Set(); Object.values(pl).forEach(a => a.forEach(n => plNames.add(n)));
    C.priceListCustomers = plNames.size; C.priceListNameNotCard = [...plNames].filter(n => !cardNames.has(n)).length;
    C.priceListDupNames = Object.values(cards).reduce((m, x) => { m[x.name] = (m[x.name] || 0) + 1; return m; }, {});
    C.priceListDupNames = Object.entries(C.priceListDupNames).filter(([n, k]) => k > 1 && plNames.has(n)).map(([n, k]) => ({ n, k })).slice(0, 10);
    C.cardDupNames = Object.values(Object.values(cards).reduce((m, x) => { (m[x.name] ||= []).push(x.num); return m; }, {})).filter(a => a.length > 1).length;
    out.cust = C;
  }

  if (parts.includes('sup')) {
    const S = {};
    const pls = (sets.procPurchaseLines || []);
    const poMeta = sets.procPoMeta || {};
    S.lines = pls.length;
    const y1 = iso(now - 365 * DAY);
    const recent = pls.filter(l => l.d >= y1 && !l.junk);
    S.lines12 = recent.length; S.withPo12 = recent.filter(l => l.po).length;
    S.withPoMeta12 = recent.filter(l => l.po && poMeta[l.po]).length;
    S.withDue12 = recent.filter(l => l.po && poMeta[l.po]?.dues?.[l.k]).length;
    S.zeroPrice12 = recent.filter(l => !(l.p > 0)).length;
    S.curDist = recent.reduce((m, l) => { m[l.cur] = (m[l.cur] || 0) + 1; return m; }, {});
    // rate sanity per currency (₪ per unit of currency on the invoice)
    const rates = {}; recent.forEach(l => { if (l.cur !== 'ILS') (rates[l.cur] ||= []).push(l.rate); });
    S.rates = Object.fromEntries(Object.entries(rates).map(([c, a]) => { a.sort((x, y) => x - y); return [c, { n: a.length, min: a[0], med: a[Math.floor(a.length / 2)], max: a[a.length - 1], ones: a.filter(x => x === 1).length }]; }));
    S.appRates = app.exchangeRates || {};
    const ot = supplierOnTime({ purchaseLines: pls, poMeta, sinceIso: y1 });
    S.onTimeSample = recent.filter(l => l.po && poMeta[l.po]?.dues?.[l.k]).slice(0, 12).map(l => ({ po: l.po, k: l.k, s: l.s, inv: l.d, due: poMeta[l.po].dues[l.k], created: poMeta[l.po].created, sent: poMeta[l.po].sent }));
    S.duesPerPo = Object.values(poMeta).filter(m => m.dues && Object.keys(m.dues).length).length;
    S.onTime = Object.entries(ot).map(([s, x]) => ({ s, ...x })).sort((a, b) => b.n - a.n).slice(0, 15);
    const lt = supplierLeadTimes({ purchaseLines: pls, poMeta, sinceIso: iso(now - 540 * DAY) });
    S.lead = Object.entries(lt).map(([s, x]) => ({ s, n: x.n, median: x.median, p80: x.p80, sentShare: Math.round(x.sentShare * 100) })).sort((a, b) => b.n - a.n).slice(0, 15);
    // price increases — big jumps that smell like a unit/pack mix-up (≥ 80% or ≤ −45%)
    const hist = purchasePriceHistory(pls);
    const inc = priceIncreases(hist, { sinceIso: y1, minPct: 5 });
    S.increases12 = inc.length;
    S.increasesHuge = top(inc.filter(x => x.pct >= 80).map(x => ({ k: x.k, s: x.s, d: x.d, prevP: x.prevP, p: x.p, cur: x.cur, pct: r0(x.pct), q: x.q })), 15);
    S.increasesHugeN = inc.filter(x => x.pct >= 80).length;
    // same product + supplier with both currencies (switching currency hides increases)
    S.ilsSpend12BySup = Object.entries(recent.reduce((m, l) => { m[l.s] = (m[l.s] || 0) + (l.tot || 0) * (l.rate || 1); return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, v]) => ({ s, v: r0(v) }));
    const mixCur = Object.entries(hist).filter(([, pts]) => { const by = {}; pts.filter(x => x.d >= y1).forEach(x => { (by[x.s] ||= new Set()).add(x.cur); }); return Object.values(by).some(s => s.size > 1); });
    S.mixedCurrencyItems = mixCur.length;
    // card names applied?
    // open POs
    const oo = app.openOrders || [];
    S.openLines = oo.length;
    const staleDays = (o) => { const d = o.orderDate || ''; const m = d.match(/^(\d{2})[./](\d{2})[./](\d{4})$/); const t = m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}`) : Date.parse(d); return Number.isFinite(t) ? Math.round((now - t) / DAY) : null; };
    const st = oo.map(o => ({ po: o.poNumber, k: o.productKey, s: o.supplier, q: o.remainingQty ?? o.orderedQty, age: staleDays(o), due: o.expectedDate || '' })).filter(o => o.age != null);
    S.openOver180 = st.filter(o => o.age > 180).length; S.openOver365 = st.filter(o => o.age > 365).length;
    S.openOldest = top(st.sort((a, b) => b.age - a.age), 12);
    S.openNoDue = oo.filter(o => !o.expectedDate).length;
    // POs in poMeta with status not closed that have no line in openOrders
    const openPos = new Set(oo.map(o => o.poNumber));
    S.poMetaStatus = Object.values(poMeta).reduce((m, x) => { m[x.status || '?'] = (m[x.status || '?'] || 0) + 1; return m; }, {});
    // shipments ↔ POs
    S.ships = (sets.procShipments || []).length;
    S.shipLinks = Object.keys(app.procShipPoLinks || {}).length;
    S.shipLinkedClosed = Object.entries(app.procShipPoLinks || {}).filter(([id, pos]) => pos.some(p => !openPos.has(p))).map(([id, pos]) => ({ id, pos: pos.filter(p => !openPos.has(p)) }));
    out.sup = S;
  }

  if (parts.includes('stock')) {
    const T = {};
    // the same product model the digest and the page use
    const M = productsOf({ app, sets }, now);
    const products = M.productsAll.filter(p => !p.inactive);
    T.products = products.length; T.inactive = M.productsAll.length - products.length;
    const ex = excessOf(products, 3);
    T.excessN = ex.length; T.excessValue = r0(ex.reduce((a, p) => a + (p.excessValue || 0), 0));
    T.excessNoCost = ex.filter(p => p.excessValue == null).length;
    // the same, with the demand the order plan uses (demandMonthly: blends a recent drop/rise, production usage)
    const ex2 = excessOf(products.map(p => ({ ...p, avgMonthly: p.demandMonthly })), 3);
    T.excessByDemandN = ex2.length; T.excessByDemandValue = r0(ex2.reduce((a, p) => a + (p.excessValue || 0), 0));
    const k1 = new Set(ex.map(p => p.sku)), k2 = new Set(ex2.map(p => p.sku));
    T.excessOnlyByAvg = top(ex.filter(p => !k2.has(p.sku)).map(p => ({ k: p.sku, n: p.name, avg: +p.avgMonthly.toFixed(1), dem: +(p.demandMonthly || 0).toFixed(1), note: p.demandNote?.dir || '', v: r0(p.excessValue) })).sort((a, b) => b.v - a.v), 10);
    T.excessOnlyByAvgN = ex.filter(p => !k2.has(p.sku)).length;
    T.excessOnlyByDemandN = ex2.filter(p => !k1.has(p.sku)).length;
    T.excessMto = ex.filter(p => p.orderBlocked === 'mto').length; T.excessMtoValue = r0(ex.filter(p => p.orderBlocked === 'mto').reduce((a, p) => a + (p.excessValue || 0), 0));
    T.excessTop = top(ex.map(p => ({ k: p.sku, n: p.name, s: p.supplier, stock: p.currentStock, inc: p.incomingQty || 0, avg: +p.avgMonthly.toFixed(1), dem: +(p.demandMonthly || 0).toFixed(1), cover: +p.coverMonths.toFixed(1), v: r0(p.excessValue), unit: p.unitCost != null ? +p.unitCost.toFixed(1) : null, cur: p.currency, mto: p.orderBlocked || '' })), 15);
    T.excessPO = ex.filter(p => p.poExcess > 0).length; T.excessPOValue = r0(ex.reduce((a, p) => a + (p.poExcessValue || 0), 0));
    // stock with no sales at all in the window (outside "excess", which needs avgMonthly > 0)
    const dead = products.filter(p => !(p.avgMonthly > 0) && p.currentStock > 0);
    T.deadN = dead.length; T.deadValue = r0(dead.reduce((a, p) => a + (p.unitCost || 0) * p.currentStock, 0)); T.deadNoCost = dead.filter(p => p.unitCost == null).length;
    // unit cost sanity: cost blocked by currency / missing
    T.noCost = products.filter(p => p.currentStock > 0 && p.unitCost == null).length;
    T.costBlocked = products.filter(p => p.costCurrencyBlocked).length;
    T.negStock = products.filter(p => p.negativeStock != null).length;
    // inactive with stock
    const iws = inactiveWithStock(sets.procItemsExtra || {}, { exchangeRates: M.exchangeRates });
    T.inactiveWithStockN = iws.length; T.inactiveWithStockValue = r0(iws.reduce((a, x) => a + (x.value || 0), 0)); T.inactiveWithStockNoValue = iws.filter(x => x.value == null).length;
    T.inactiveTop = top(iws.map(x => ({ k: x.k, n: x.n, bal: x.bal, v: r0(x.value), lastSale: x.lastSale })), 8);
    // inactive items still in the site's stock map (from the stock pull, active only) or in open POs
    const inactiveSet = inactiveSkusOf(sets.procItemsExtra || {});
    T.inactiveOnOpenPO = (app.openOrders || []).filter(o => inactiveSet.has(o.productKey)).map(o => ({ po: o.poNumber, k: o.productKey }));
    // cash flow: page uses order date + lead (global/override), the model now has expectedEst
    const act = M.ordersEnriched.filter(o => o.status !== 'received');
    T.openOrders = act.length; T.openValue = r0(act.reduce((a, o) => a + (o.valueILS || 0), 0));
    T.openNoValue = act.filter(o => !(o.valueILS > 0)).length;
    T.openWithRealDate = act.filter(o => o.expectedDate).length;
    T.openWithEst = act.filter(o => !o.expectedDate && o.expectedEst).length;
    const pageLead = (o) => { const lt = app.procurementLeadTime || {}; return (o.supplier && lt[o.supplier] != null) ? lt[o.supplier] : (app.leadTime ?? app.procDefaultLeadTime ?? 1); };
    const parse = (d) => { if (!d) return null; const m = String(d).match(/^(\d{2})[./](\d{2})[./](\d{4})$/); const t = m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}`) : Date.parse(d); return Number.isFinite(t) ? t : null; };
    let diffMonth = 0, pastPage = 0, pastValue = 0; const ex3 = [];
    act.forEach(o => {
      if (o.expectedDate) return;
      const od = parse(o.orderDate); if (od == null) return;
      const pageT = od + Math.round(Number(pageLead(o)) * 30) * DAY;
      if (pageT < now) { pastPage++; pastValue += o.valueILS || 0; }
      const modelT = parse(o.expectedEst);
      if (modelT != null && iso(pageT).slice(0, 7) !== iso(modelT).slice(0, 7)) { diffMonth++; if (ex3.length < 8) ex3.push({ po: o.poNumber, s: o.supplier, order: o.orderDate, page: iso(pageT), model: o.expectedEst }); }
    });
    T.cashPageVsModelDiffMonth = diffMonth; T.cashPageVsModelEx = ex3; T.cashPagePastDue = pastPage; T.cashPagePastValue = r0(pastValue);
    T.appLeadKeys = { leadTime: app.leadTime, procDefaultLeadTime: app.procDefaultLeadTime };
    out.stock = T;
  }
  return out;
};
