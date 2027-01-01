// Core checks that run before every deploy (npm test). Pure logic only — no network, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countedOf, countRows, needsRecount, itemMatcher, num } from '../src/core/yearCount.js';
import { renderStatusRow } from '../src/core/digest.js';

// every core module must at least load (a broken import would break the site and the server)
test('core modules load', async () => {
  for (const m of ['aiTools', 'customers', 'data', 'debts', 'digest', 'priorityPull', 'procModel', 'server', 'tasks', 'warehouse', 'yearCount', 'costHints']) {
    await import(`../src/core/${m}.js`);
  }
});

test('year count: entries add up, recount replaces, deleted ignored', () => {
  const c = countedOf([
    { k: 'A', qty: 3, by: 'x', at: '1' }, { k: 'A', qty: 2, by: 'y', at: '2' },
    { k: 'B', qty: 5, by: 'x', at: '1' }, { k: 'B', qty: 4, round: 2, by: 'x', at: '3' },
    { k: 'C', qty: 9, by: 'x', at: '1', deleted: true },
  ]);
  assert.equal(c.A.qty, 5); assert.equal(c.A.n, 2);
  assert.equal(c.B.qty, 4); assert.equal(c.B.round, 2); assert.equal(c.B.first, 5);
  assert.equal(c.C, undefined);
});

test('year count: difference, value, manual override', () => {
  const rows = countRows({
    items: [{ k: 'A' }, { k: 'B', final_qty: 7 }, { k: 'N' }],
    book: { A: { book: 10, cost: 50 }, B: { book: 5, cost: 10 }, N: { book: -5, cost: 100 } },
    entries: [{ k: 'A', qty: 8 }, { k: 'B', qty: 1 }, { k: 'N', qty: 3 }],
  });
  const [a, b, n] = rows;
  assert.equal(a.diff, -2); assert.equal(a.value, -100);
  assert.equal(b.counted, 7); assert.equal(b.override, true);
  assert.equal(n.diff, 8); assert.equal(n.value, 800); // negative stock in the system: the gap includes the fix
});

test('year count: recount suggestion thresholds', () => {
  assert.equal(needsRecount({ counted: 8, book: 10, diff: -2, value: -1000, round: 1 }), true);
  assert.equal(needsRecount({ counted: 8, book: 10, diff: -2, value: -100, round: 1 }), false); // small money
  assert.equal(needsRecount({ counted: 8, book: 10, diff: -2, value: -1000, round: 2 }), false); // already recounted
});

test('year count: search by code, words, wildcard, barcode', () => {
  const it = { k: 'BEN-624', n: 'קיט וולף', barcode: '800123' };
  assert.ok(itemMatcher('ben-624')(it));
  assert.ok(itemMatcher('קיט וולף')(it));
  assert.ok(itemMatcher('ben*24')(it));
  assert.ok(itemMatcher('800123')(it));
  assert.ok(!itemMatcher('xyz')(it));
  assert.equal(num('1,250'), 1250); assert.equal(num(''), null);
});

test('morning email status line', () => {
  assert.equal(renderStatusRow(null), '');
  const h = renderStatusRow({ lastOk: '2026-12-26T10:00:00Z', quotaPct: 22.4, expiryDays: 9, warn: ['בדיקה'] });
  assert.match(h, /22%/); assert.match(h, /9/); assert.match(h, /בדיקה/);
});

test('stock outflow: purchases count in, a mass count adjustment night is left out', async () => {
  const { usageFromSnapshots } = await import('../src/core/procModel.js');
  const s0 = {}; for (let i = 0; i < 120; i++) s0['K' + i] = 10; s0.A = 20;
  const adj = {}; for (let i = 0; i < 120; i++) adj['K' + i] = 7; // the count: 120 items drop with no sale
  const days = [
    { d: '2026-10-01', s: s0 },
    { d: '2026-10-15', s: { A: 15 } },
    { d: '2026-11-01', s: { A: 25 } },  // +20 bought, 10 left
    { d: '2026-11-02', s: { ...adj, A: 5 } }, // count night: A also corrected −20 → not usage
    { d: '2026-11-30', s: { A: 2 } },
  ];
  const purchaseLines = [{ k: 'A', d: '2026-10-20', q: 20 }];
  const salesLines = [{ k: 'A', d: '2026-10-10', q: 3 }];
  const u = usageFromSnapshots({ stockHistory: { days }, purchaseLines, salesLines });
  assert.equal(u.A.outflow, 5 + 10 + 3); // 20→15, 15+20→25, 5→2 ; the −20 of the count night skipped
  assert.deepEqual(u.A.skipped, ['2026-11-02']);
  assert.equal(u.K0, undefined); // only moved on the count night
});

test('substitutes: demand and stock move to the product ordered; the other is not ordered', async () => {
  const { computeProducts, cleanSubstitutes } = await import('../src/core/procModel.js');
  assert.deepEqual(cleanSubstitutes({ A: { to: 'A', type: 'replace' }, B: { to: 'C', type: 'equal' }, C: { to: 'D', type: 'equal' } }), { C: { to: 'D', type: 'equal' } });
  const months = ['ינו-26', 'פבר-26', 'מרץ-26', 'אפר-26', 'מאי-26', 'יונ-26'];
  const salesData = [...months.map(date => ({ sku: 'OLD', description: 'ישן', date, quantity: 10, total: 1000 })),
    ...months.slice(4).map(date => ({ sku: 'NEW', description: 'חדש', date, quantity: 10, total: 1000 }))];
  const base = { salesData, stockMap: { OLD: 30, NEW: 0 }, incomingMap: {}, overdueByProduct: {}, moqMap: {}, minStockMap: {}, costMap: {}, currencyMap: {}, supplierMap: {}, leadFor: () => ({ months: 2, std: 0 }), monthsToStock: 2, avgWindowMonths: 12, stockouts: {}, outliers: {}, outlierDecisions: {}, orderBlock: {}, lastSupBySku: {}, itemsExtra: {}, exchangeRates: {}, costHistory: {}, purchBySku: {}, supplierConcentration: {}, bom: {}, moqPriority: {} };
  const plain = computeProducts(base);
  const withSub = computeProducts({ ...base, substitutes: { OLD: { to: 'NEW', type: 'replace' } } });
  const pNew = withSub.find(x => x.sku === 'NEW'), pOld = withSub.find(x => x.sku === 'OLD');
  assert.equal(pOld.suggestedOrder, 0); assert.equal(pOld.orderBlocked, 'sub');
  assert.equal(pNew.subStock, 30);
  assert.ok(pNew.avgMonthly > plain.find(x => x.sku === 'NEW').avgMonthly); // the old model's history counts
});

test('Priority count file: same layout, quantity by line number, wrong order refused', async () => {
  const { priorityCountFile, PRIORITY_COUNT_COLS } = await import('../src/core/yearCount.js');
  const lines = [{ i: 1, k: 'A', n: 'א', book: 5, qty: 7 }, { i: 2, k: 'B', n: 'ב', book: 3, qty: null }];
  const gen = priorityCountFile({ lines, doc: { docno: 'IC1', wh: 'Main', date: '2026-12-27' } });
  assert.equal(gen.aoa[2].length, 33); assert.deepEqual(gen.aoa[2], PRIORITY_COUNT_COLS);
  assert.equal(gen.aoa[3][2], 7); assert.equal(gen.aoa[3][6], 2); assert.equal(gen.aoa[4][2], 0); // uncounted left as exported
  const orig = gen.aoa.map(r => r.slice()); orig[3][2] = 0; orig[4][1] = 'X';
  const r2 = priorityCountFile({ lines, orig });
  assert.equal(r2.aoa[3][2], 7); assert.equal(r2.issues.length, 1); assert.equal(r2.issues[0].kind, 'order');
});

test('count units: asked by unit; pieces added up', async () => {
  const { unitInfo, parseQty } = await import('../src/core/yearCount.js');
  assert.equal(unitInfo("יח'").kind, 'unit'); assert.equal(unitInfo('יחח').kind, 'unit'); assert.equal(unitInfo('').kind, 'unit');
  assert.equal(unitInfo('מטר').ask, 'כמה מטר?'); assert.equal(unitInfo("ק'ג").kind, 'kg'); assert.equal(unitInfo('טון').kind, 'ton'); assert.equal(unitInfo('זוג').kind, 'pair');
  assert.equal(parseQty('6+6+3.5'), 15.5); assert.equal(parseQty('12,5'), 12.5); assert.equal(parseQty('7'), 7); assert.equal(parseQty('0'), 0);
  assert.equal(parseQty('abc'), null); assert.equal(parseQty('-3'), null); assert.equal(parseQty(''), null);
});

test('stock outflow: parts taken out by a kit sale count as sold for the part', async () => {
  const { usageFromSnapshots } = await import('../src/core/procModel.js');
  const days = [{ d: '2026-10-01', s: { P: 50 } }, { d: '2026-11-01', s: { P: 30 } }];
  const u = usageFromSnapshots({ stockHistory: { days }, salesLines: [{ k: 'KIT', d: '2026-10-15', q: 5 }], bom: { KIT: [{ k: 'P', q: 4 }] } });
  assert.equal(u.P.outflow, 20); assert.equal(u.P.sold, 20);
});

test('cost hints: last buy, kit, similar name, sale-based', async () => {
  const { costHints, nameShape } = await import('../src/core/costHints.js');
  assert.equal(nameShape("מפתח מס' 048"), nameShape("מפתח מס' 111"));
  const costs = { K1: 20, P1: 10, P2: 5 }; const fam = { K2: 'BFT', K1: 'BFT', K3: 'BFT' };
  const names = { K1: "מפתח מס' 001", K2: "מפתח מס' 048", B: 'שלט', KIT: 'ערכה', P1: 'a', P2: 'b', S: 'גלגל' };
  const now = Date.parse('2027-01-01');
  const salesLines = [];
  for (let i = 0; i < 6; i++) { costs['F' + i] = 60; salesLines.push({ k: 'F' + i, d: '2026-10-01', q: 1, v: 100 }); }
  salesLines.push({ k: 'S', d: '2026-11-01', q: 2, v: 300 });
  const h = costHints({ skus: ['B', 'KIT', 'K2', 'S', 'NONE'], costOf: k => costs[k] || null, names, famOf: k => fam[k] || '', now,
    purchaseLines: [{ k: 'B', d: '2026-09-01', p: 3.5, q: 10, cur: 'USD', rate: 3 }, { k: 'B', d: '2026-11-01', p: 0, q: 5, cur: 'USD', rate: 3 }],
    bom: { KIT: [{ k: 'P1', q: 2 }, { k: 'P2', q: 1 }] }, salesLines });
  assert.equal(h.B.src, 'buy'); assert.equal(h.B.cost, 10.5);
  assert.equal(h.KIT.src, 'kit'); assert.equal(h.KIT.cost, 25);
  assert.equal(h.K2.src, 'similar'); assert.equal(h.K2.cost, 20);
  assert.equal(h.S.src, 'sale'); assert.equal(h.S.cost, 90);
  assert.equal(h.NONE, undefined);
});

test('sales overview: early in the period → no comparison; same work days last year', async () => {
  const { salesOverview } = await import('../src/core/data.js');
  const lines = [{ d: '2026-01-01', v: 11000 }, { d: '2026-01-04', v: 500 }, { d: '2026-12-31', v: 100 }, { d: '2025-12-01', v: 1 }];
  const s = salesOverview(lines, { now: Date.parse('2027-01-01T12:00:00Z') });
  assert.equal(s.mtdEarly, true); assert.equal(s.ytdEarly, true); assert.equal(s.mtd, 0);
  // mid-January: 2027-01-03 (Sun)..01-14 (Thu) = 10 work days; 2026 from 01-01 (Thu): 10th work day is 01-14
  const l2 = [...lines, { d: '2027-01-14', v: 9000 }, { d: '2026-01-15', v: 777 }];
  const s2 = salesOverview(l2, { now: Date.parse('2027-01-14T12:00:00Z') });
  assert.equal(s2.mtdEarly, false); assert.equal(s2.mtdWork, 10); assert.equal(s2.mtdLYTo, '2026-01-14'); assert.equal(s2.mtdLY, 11500);
});

test('partial month: only the current calendar month is dropped', async () => {
  const { dropPartialMonth } = await import('../src/core/data.js');
  const now = new Date(); const heb = ['ינו','פבר','מרץ','אפר','מאי','יונ','יול','אוג','ספט','אוק','נוב','דצמ'];
  const key = (d) => `${heb[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`;
  const cur = key(now), prev = key(new Date(now.getFullYear(), now.getMonth() - 1, 1)), prev2 = key(new Date(now.getFullYear(), now.getMonth() - 2, 1));
  assert.deepEqual(dropPartialMonth([prev2, prev, cur], true), [prev2, prev]);
  assert.deepEqual(dropPartialMonth([prev2, prev], true), [prev2, prev]); // month turned, no data yet for it → keep the complete one
  assert.deepEqual(dropPartialMonth([prev2, prev, cur], false), [prev2, prev, cur]);
});
