// ─── Priority REST → the rows the app works with (shared core) ─────────
// No browser or Deno APIs here. The caller supplies:
//   forms  — field lists per form ({ fields:[], subforms:{ NAME:[fields] } }), see describeFromMetadata
//   query  — async (form, { select, filter, expand, orderby }) → all rows (the caller pages)
// The server-side sync ("priority-sync" Edge Function) runs this step by step,
// a few steps per invocation, so even a full 24-month sync never hits a time limit.
// Every query is a read — nothing here can change data in Priority.
import { parseSalesLines, parsePurchaseLines, parsePriorityOrders, parseInventoryFile,
  applyInventory, applyOpenOrders, mergeLinesSince } from './data.js';

export const SYNC_FORMS = ['LOGPART', 'PORDERS', 'AINVOICES', 'CINVOICES', 'EINVOICES', 'YINVOICES', 'CUSTOMERS'];
export const SALES_FORMS = ['AINVOICES', 'CINVOICES', 'EINVOICES'];
const OPTIONAL_SALES = { CINVOICES: 'חשבוניות מרכזות', EINVOICES: 'חשבוניות מס קבלה' };
export const FULL_MONTHS = 24;
// How far back a full sync reaches — the person picks one of these in the app (app_state prioritySyncMonths).
export const SYNC_MONTH_OPTIONS = [24, 36, 48, 60];
export const syncMonthsOf = (v) => SYNC_MONTH_OPTIONS.includes(Number(v)) ? Number(v) : FULL_MONTHS;
export const OVERLAP_DAYS = 45; // incremental syncs re-read this far back (late edits, credits, cancellations)

// ── $metadata (XML) → field lists ──
const entityFields = (xml, type) => {
  const m = xml.match(new RegExp(`<EntityType Name="${type}"[^>]*>([\\s\\S]*?)</EntityType>`));
  if (!m) return null;
  const body = m[1];
  const fields = [...body.matchAll(/<Property Name="([^"]+)" Type="([^"]+)"/g)].map(x => x[1]);
  const nav = [...body.matchAll(/<NavigationProperty Name="([^"]+)" Type="([^"]+)"/g)]
    .map(x => ({ name: x[1], type: x[2].replace(/^Collection\(/, '').replace(/\)$/, '').split('.').pop() || '' }));
  return { fields, nav };
};
export const describeFromMetadata = (xml, form) => {
  const top = entityFields(xml, form);
  if (!top) return null;
  const subforms = {};
  for (const n of top.nav) subforms[n.name] = entityFields(xml, n.type)?.fields || [];
  return { fields: top.fields, subforms };
};

// ── helpers ──
const pick = (fields, candidates) => candidates.find(c => fields.includes(c)) || null;
export class MissingFieldError extends Error {}
const need = (fields, candidates, what, form) => {
  const f = pick(fields, candidates);
  if (!f) throw new MissingFieldError(`בטופס ${form} לא נמצא שדה ל"${what}". שדות קיימים: ${fields.join(', ')}`);
  return f;
};
const subformOf = (desc, test, form) => {
  const name = Object.keys(desc.subforms || {}).find(test);
  if (!name) throw new MissingFieldError(`בטופס ${form} לא נמצא תת-טופס מתאים. תתי-טפסים: ${Object.keys(desc.subforms || {}).join(', ') || '(אין)'}`);
  return { name, fields: desc.subforms[name] };
};
const sel = (...names) => [...new Set(names.filter(Boolean))].join(',');
const dmy = (v) => { const s = String(v || ''); const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const iso = (v) => { const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : ''; };
const numv = (v) => { const n = typeof v === 'number' ? v : parseFloat(v); return isNaN(n) ? 0 : n; };
const describe = (forms, form) => {
  const d = forms?.[form];
  if (!d) throw new MissingFieldError(`form ${form} not in field list`);
  if (d.error) throw new Error(d.error);
  return d;
};
export const isoDaysAgo = (days, now = Date.now()) => new Date(now - days * 86400000).toISOString().slice(0, 10);
// [since, now] in calendar-month windows: [['2026-09-10T00:00:00Z','2026-10-01T00:00:00Z'], …]
export const monthWindows = (sinceIso, now = Date.now()) => {
  const out = [];
  let a = new Date(sinceIso.slice(0, 10) + 'T00:00:00Z');
  const end = new Date(now + 86400000);
  while (a < end) {
    const b = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1));
    out.push([a.toISOString().slice(0, 10) + 'T00:00:00Z', (b < end ? b : end).toISOString().slice(0, 10) + 'T00:00:00Z']);
    a = b;
  }
  return out;
};

const F = {
  part: ['PARTNAME'], partDes: ['PARTDES', 'PDES'], status: ['STATDES'],
  invFlag: ['INVFLAG'],
  supName: ['SUPDES', 'CDES', 'SUPNAME'],
  buyPrice: ['LASTPRICE', 'PURPRICE', 'BUYPRICE', 'LPRICE', 'COST', 'PRICE'],
  buyCur: ['PURCODE', 'LASTCODE', 'CODE', 'CURRENCY'],
  minStock: ['MINQUANT', 'INVMIN', 'MINBAL', 'MINSTOCK'],
  moq: ['MINPURQUANT', 'MINORDQUANT', 'PURMINQUANT'],
  balance: ['BALANCE', 'TBALANCE', 'QUANT', 'TQUANT'],
  ordName: ['ORDNAME'], ordDate: ['CURDATE', 'ORDDATE'],
  lineBalance: ['TBALANCE', 'BALANCE', 'QBALANCE', 'RTQUANT'],
  lineDue: ['REQDATE', 'DUEDATE', 'SUPDATE'],
  linePrice: ['PRICE', 'IPRICE'], lineTotal: ['QPRICE', 'IVPRICE', 'TOTPRICE'],
  quant: ['TQUANT', 'QUANT'],
  // Units: QUANT = quantity in stock units, TQUANT = in the document's unit (TUNITNAME) — e.g. 5 packs = 50 units.
  // Everything here is kept in stock units (what the stock balance and the sales use); the pack size is remembered.
  invQuant: ['QUANT'], txQuant: ['TQUANT'], txUnit: ['TUNITNAME'], invUnit: ['UNITNAME'], buyUnit: ['PUNITNAME'], conv: ['CONV'],
  ivNum: ['IVNUM'], ivDate: ['IVDATE', 'CURDATE'],
  custNum: ['CUSTNAME'], custName: ['CDES', 'CUSTDES'],
  supInvName: ['CDES', 'SUPDES', 'SUPNAME'],
  cur: ['CODE', 'ICODE'], lineCur: ['ICODE', 'CODE'], rate: ['EXCH', 'IEXCH', 'EXCHANGE'],
  debit: ['DEBIT'],
  family: ['FAMILYDES'], familyCode: ['FAMILYNAME'], partType: ['TYPE'], avgCost: ['COST'], listPrice: ['BASEPLPRICE'],
  lastSale: ['SALETRANSDATE'], lastBuy: ['PURTRANSDATE'], created: ['CREATEDDATE'],
  final: ['FINAL'], docStatus: ['STATDES'], hdrGross: ['QPRICE'], hdrNet: ['DISPRICE'], lineExch: ['EXCH'],
};
// Only finalized, non-cancelled documents count (drafts and cancelled invoices live in the same forms).
const finalFilter = (f) => pick(f, F.final) ? ` and ${pick(f, F.final)} eq 'Y'` : '';
const isCancelled = (r, f) => { const st = pick(f, F.docStatus); return !!(st && /מבוטל/.test(String(r[st] || ''))); };

// ── 1. items + stock balances + item-card extras ──
async function pullItems(forms, query) {
  const d = describe(forms, 'LOGPART');
  const f = d.fields;
  const sku = need(f, F.part, 'מק"ט', 'LOGPART'), des = need(f, F.partDes, 'תאור', 'LOGPART');
  const st = pick(f, F.status), inv = pick(f, F.invFlag), sup = pick(f, F.supName), price = pick(f, F.buyPrice),
    cur = pick(f, F.buyCur), min = pick(f, F.minStock), moq = pick(f, F.moq);
  const fam = pick(f, F.family), famCode = pick(f, F.familyCode), typ = pick(f, F.partType), avg = pick(f, F.avgCost),
    list = pick(f, F.listPrice), lastSale = pick(f, F.lastSale), lastBuy = pick(f, F.lastBuy), created = pick(f, F.created);
  const unitF = pick(f, F.invUnit), buyUnitF = pick(f, F.buyUnit), convF = pick(f, F.conv);
  const bcF = pick(f, ['BARCODE']); // for scanning in the stock count
  const balSub = Object.keys(d.subforms || {}).find(n => /BAL/.test(n));
  const balField = balSub ? pick(d.subforms[balSub], F.balance) : null;
  const rows = await query('LOGPART', {
    select: sel(sku, des, st, inv, sup, price, cur, min, moq, fam, famCode, typ, avg, list, lastSale, lastBuy, created, unitF, buyUnitF, convF, bcF),
    expand: balSub && balField ? `${balSub}($select=${balField})` : '',
  });
  const out = [], extra = {};
  for (const r of rows) {
    // Inactive items stay out of the stock/item lists but are remembered (marked), so the analyses can
    // tell an inactive product from an unknown one and the person can still find it by searching.
    if (st && r[st] && r[st] !== 'פעיל') {
      if (!r[sku]) continue;
      const bal = balSub && balField && (!inv || !r[inv] || r[inv] === 'Y') ? (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) : 0;
      extra[r[sku]] = { inactive: true, status: String(r[st]), name: r[des] || '',
        fam: fam ? r[fam] || '' : '', famCode: famCode ? r[famCode] || '' : '',
        lastSale: lastSale ? iso(r[lastSale]) : '', lastBuy: lastBuy ? iso(r[lastBuy]) : '',
        ...(bal ? { bal, cost: price ? numv(r[price]) || null : null, cur: cur ? r[cur] || '' : '' } : {}) };
      continue;
    }
    extra[r[sku]] = {
      fam: fam ? r[fam] || '' : '', famCode: famCode ? r[famCode] || '' : '', type: typ ? r[typ] || '' : '',
      avgCost: avg ? numv(r[avg]) || null : null, listPrice: list ? numv(r[list]) || null : null,
      lastSale: lastSale ? iso(r[lastSale]) : '', lastBuy: lastBuy ? iso(r[lastBuy]) : '', created: created ? iso(r[created]) : '',
      ...(unitF && r[unitF] ? { unit: r[unitF] } : {}), ...(buyUnitF && r[buyUnitF] ? { buyUnit: r[buyUnitF] } : {}),
      ...(convF && numv(r[convF]) > 0 && numv(r[convF]) !== 1 ? { conv: numv(r[convF]) } : {}),
      ...(bcF && r[bcF] ? { barcode: String(r[bcF]).trim() } : {}),
    };
    if (inv && r[inv] && r[inv] !== 'Y') continue;
    const bal = balSub && balField ? (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) : null;
    out.push({
      'מק"ט': r[sku], 'תאור מוצר': r[des], 'יתרה': bal ?? 0,
      'מחיר קניה אחרון': price ? r[price] ?? '' : '', 'מטבע': cur ? r[cur] ?? '' : '',
      'כמות מינימום למלאי': min ? r[min] ?? '' : '', 'כמות מינימום להזמנה': moq ? r[moq] ?? '' : '',
      'שם ספק': sup ? r[sup] ?? '' : '',
    });
  }
  return { rows: out, extra, hasBalances: !!(balSub && balField), hasCost: !!price,
    notes: balSub && balField ? [] : [`יתרות מלאי: לא נמצא תת-טופס יתרות ב-LOGPART — הכמויות לא עודכנו`] };
}

// ── 1b. stock balances only (every night) — active items, item code + name + balance ──
// Same balances as pullItems, a fraction of the rows: no inactive items, no item-card fields.
async function pullStock(forms, query) {
  const d = describe(forms, 'LOGPART');
  const f = d.fields;
  const sku = need(f, F.part, 'מק"ט', 'LOGPART'), des = need(f, F.partDes, 'תאור', 'LOGPART');
  const st = pick(f, F.status), inv = pick(f, F.invFlag);
  const balSub = Object.keys(d.subforms || {}).find(n => /BAL/.test(n));
  const balField = balSub ? pick(d.subforms[balSub], F.balance) : null;
  if (!balSub || !balField) return { rows: [], hasBalances: false, notes: ['יתרות מלאי: לא נמצא תת-טופס יתרות ב-LOGPART — הכמויות לא עודכנו'] };
  const opts = { select: sel(sku, des, st, inv), expand: `${balSub}($select=${balField})` };
  let rows;
  try { rows = await query('LOGPART', { ...opts, filter: st ? `${st} eq 'פעיל'` : '' }); }
  catch (e) { if (!st || /limit exceeded/i.test(e?.message || '')) throw e; rows = await query('LOGPART', opts); } // filter not accepted → all items
  const out = [];
  for (const r of rows) {
    if (!r[sku] || (st && r[st] && r[st] !== 'פעיל') || (inv && r[inv] && r[inv] !== 'Y')) continue;
    out.push({ 'מק"ט': r[sku], 'תאור מוצר': r[des], 'יתרה': (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) });
  }
  return { rows: out, hasBalances: true, notes: [] };
}

// ── 2. customer cards ──
// opts.since → only customers opened since that day (every night; the full list is read once a week).
// opts.priceLists → also which price lists each customer is on (CUSTPLIST_SUBFORM) — for the item card's prices.
async function pullCustomers(forms, query, { since = null, priceLists = false } = {}) {
  const d = describe(forms, 'CUSTOMERS');
  const f = d.fields;
  const num = need(f, ['CUSTNAME'], 'מס. לקוח', 'CUSTOMERS'), name = need(f, ['CUSTDES'], 'שם לקוח', 'CUSTOMERS');
  const cols = { status: pick(f, ['STATDES']), created: pick(f, ['CREATEDDATE']), city: pick(f, ['STATEA', 'STATE']),
    agent: pick(f, ['AGENTNAME']), pay: pick(f, ['PAYDES']), type: pick(f, ['CTYPENAME']), zone: pick(f, ['ZONEDES']), credit: pick(f, ['MAX_CREDIT']),
    phone: pick(f, ['PHONE']), email: pick(f, ['EMAIL']) }; // contact details: extra fields in the same rows
  if (since && !cols.created) return { customers: {}, partial: true, skipped: 'לקוחות חדשים: אין שדה תאריך פתיחה בכרטיס לקוח — מתעדכנים רק בסנכרון השבועי' };
  const plSub = priceLists ? Object.keys(d.subforms || {}).find(n => /^CUSTPLIST/.test(n)) : null;
  const plField = plSub && (d.subforms[plSub] || []).includes('PLNAME') ? 'PLNAME' : null;
  const rows = await query('CUSTOMERS', {
    select: sel(num, name, ...Object.values(cols)),
    filter: since ? `${cols.created} ge ${since}T00:00:00Z` : '',
    expand: plSub && plField ? `${plSub}($select=${plField})` : '',
  });
  const out = {}, map = {};
  for (const r of rows) {
    const c = { num: r[num], name: r[name] };
    for (const [k, fld] of Object.entries(cols)) if (fld) c[k] = k === 'created' ? iso(r[fld]) : k === 'credit' ? numv(r[fld]) || null : (r[fld] || '');
    out[r[num]] = c;
    if (plSub && plField) (r[plSub] || []).forEach(p => { if (p[plField]) (map[p[plField]] ||= []).push(r[name] || r[num]); });
  }
  return { customers: out, partial: !!since, ...(plSub && plField ? { priceLists: map } : {}) };
}

// ── 3. purchase orders ──
// Status history (DOCTODOLISTLOG) gives the day the PO was really sent to the supplier —
// POs are often opened days or weeks before they go out.
const poShape = (forms) => {
  const d = describe(forms, 'PORDERS');
  const f = d.fields;
  const ord = need(f, F.ordName, 'מספר הזמנה', 'PORDERS'), date = need(f, F.ordDate, 'תאריך הזמנה', 'PORDERS');
  const sup = pick(f, F.supName), st = pick(f, F.status);
  const it = subformOf(d, n => /ITEMS/.test(n), 'PORDERS');
  const sku = need(it.fields, F.part, 'מק"ט', it.name), des = pick(it.fields, F.partDes);
  const bal = need(it.fields, F.lineBalance, 'יתרה לאספקה', it.name);
  const due = pick(it.fields, F.lineDue), price = pick(it.fields, F.linePrice);
  const qInv = pick(it.fields, F.invQuant), qTx = pick(it.fields, F.txQuant), txUnit = pick(it.fields, F.txUnit);
  const logSub = Object.keys(d.subforms || {}).find(n => /^DOCTODOLISTLOG/.test(n));
  const logFields = logSub ? d.subforms[logSub] : [];
  const log = logSub && logFields.includes('UDATE') && logFields.includes('STATDES') ? logSub : null;
  return { ord, date, sup, st, it, sku, des, bal, due, price, log, qInv, qTx, txUnit };
};
const poMetaOf = (r, s) => {
  const hist = s.log ? (r[s.log] || []).filter(x => x.UDATE).sort((a, b) => a.UDATE < b.UDATE ? -1 : 1) : [];
  const sentEntry = hist.find(x => x.STATDES === 'נשלחה') || hist.find(x => x.STATDES && !/טיוטא|מבוטל|מחכה/.test(x.STATDES));
  // Promised delivery date per item line (REQDATE) — used to check whether the supplier delivered on time.
  const dues = {};
  if (s.due) for (const l of r[s.it.name] || []) { const d = iso(l[s.due]); if (l[s.sku] && d && (!dues[l[s.sku]] || d > dues[l[s.sku]])) dues[l[s.sku]] = d; }
  const m = { created: iso(r[s.date]), sent: sentEntry ? iso(sentEntry.UDATE) : '', status: s.st ? r[s.st] || '' : '', sup: s.sup ? r[s.sup] || '' : '' };
  if (s.due) m.dues = dues;
  return m;
};
async function pullOpenPOs(forms, query) {
  const s = poShape(forms);
  // Only orders that really went out count as "on the way": sent (נשלחה) or approved (אושרה).
  // Drafts and orders waiting for approval are not commitments yet.
  const filter = s.st ? `(${s.st} eq 'נשלחה' or ${s.st} eq 'אושרה')` : '';
  const rows = await query('PORDERS', {
    select: sel(s.ord, s.date, s.sup, s.st), filter, orderby: s.ord,
    expand: [`${s.it.name}($select=${sel(s.sku, s.des, s.bal, s.due, s.price, s.qInv, s.qTx, s.txUnit)})`, s.log ? `${s.log}($select=UDATE,STATDES)` : ''].filter(Boolean).join(','),
  });
  const lines = [], meta = {};
  for (const r of rows) {
    const m = poMetaOf(r, s); meta[r[s.ord]] = m;
    for (const l of r[s.it.name] || []) {
      const qb = numv(l[s.bal]); if (qb <= 0) continue;
      // the balance is in the line's unit (packs) — convert to stock units with the line's own ratio
      const inv = s.qInv ? numv(l[s.qInv]) : 0, tx = s.qTx ? numv(l[s.qTx]) : 0;
      const pack = inv > 0 && tx > 0 && Math.abs(inv / tx - 1) > 1e-6 ? inv / tx : 1;
      const q = Math.round(qb * pack * 1000) / 1000;
      lines.push({ 'הזמנה': r[s.ord], 'מק"ט': l[s.sku], 'תאור מוצר': s.des ? l[s.des] : '', 'יתרה לאספקה': q,
        'שווי יתרה': s.price ? qb * numv(l[s.price]) : '', 'ת. הזמנה': dmy(r[s.date]), 'ת. אספקה': s.due ? dmy(l[s.due]) : '',
        'שם ספק': s.sup ? r[s.sup] : '', 'סטטוס הזמנה': m.status, 'ת. שליחה': m.sent ? dmy(m.sent) : '',
        // same columns on every line (the parser reads the column order from the first line)
        'יחידות באריזה': pack !== 1 ? Math.round(pack * 1000) / 1000 : '', 'יחידת רכש': pack !== 1 && s.txUnit ? l[s.txUnit] || '' : '' });
    }
  }
  return { lines, meta };
}
async function pullPoWindow(forms, query, [a, b]) {
  const s = poShape(forms);
  const rows = await query('PORDERS', {
    select: sel(s.ord, s.date, s.sup, s.st), filter: `${s.date} ge ${a} and ${s.date} lt ${b}`, orderby: s.ord,
    expand: [s.due ? `${s.it.name}($select=${sel(s.sku, s.due)})` : '', s.log ? `${s.log}($select=UDATE,STATDES)` : ''].filter(Boolean).join(','),
  });
  const meta = {};
  for (const r of rows) meta[r[s.ord]] = poMetaOf(r, s);
  return { meta };
}

// ── 4. sales invoice lines (one form, one window) ──
export const SALES_HEADERS = ['תאריך', 'חשבונית', 'מס. לקוח', 'שם לקוח', 'מק"ט', 'תאור מוצר', 'כמות', 'סה"כ אחרי הנחה', 'הזמנה'];
async function pullSalesWindow(forms, query, form, [a, b]) {
  const d = describe(forms, form);
  const f = d.fields;
  const iv = need(f, F.ivNum, 'חשבונית', form), date = need(f, F.ivDate, 'תאריך', form);
  const cn = pick(f, F.custNum), cd = pick(f, F.custName);
  const st = pick(f, F.docStatus), gross = pick(f, F.hdrGross), net = pick(f, F.hdrNet);
  const it = subformOf(d, n => /ITEMS/.test(n), form);
  const sku = need(it.fields, F.part, 'מק"ט', it.name), des = pick(it.fields, F.partDes);
  const q = pick(it.fields, F.invQuant) || need(it.fields, F.quant, 'כמות', it.name), tot = pick(it.fields, F.lineTotal), ord = pick(it.fields, F.ordName);
  const exch = pick(it.fields, F.lineExch);
  const rows = await query(form, {
    select: sel(iv, date, cn, cd, st, gross, net), filter: `${date} ge ${a} and ${date} lt ${b}${finalFilter(f)}`, orderby: iv,
    expand: `${it.name}($select=${sel(sku, des, q, tot, ord, exch)})`,
  });
  const out = [];
  for (const r of rows) {
    if (isCancelled(r, f)) continue;
    // Line totals are before the invoice-level discount and in the invoice currency:
    // spread the header discount over the lines and convert to ILS with the line rate.
    const g = gross ? numv(r[gross]) : 0, n = net ? numv(r[net]) : 0;
    const factor = g && n && Math.abs(n / g - 1) < 0.5 ? n / g : 1;
    for (const l of r[it.name] || []) {
      const rate = exch ? numv(l[exch]) || 1 : 1;
      const v = tot ? Math.round(numv(l[tot]) * rate * factor * 100) / 100 : 0;
      out.push([dmy(r[date]), r[iv], cn ? r[cn] : '', cd ? r[cd] : '', l[sku], des ? l[des] : '', numv(l[q]), v, ord ? l[ord] || '' : '']);
    }
  }
  return { rows: out };
}

// ── 5. supplier invoice lines (one window); PO dates are filled in at the end ──
export const PURCH_HEADERS = ['תאריך', 'חשבונית', 'שם ספק', 'מק"ט', 'תאור מוצר', 'כמות', 'מחיר ליחידה', 'מטבע שורה', 'סה"כ אחרי הנחה', 'שער חליפין', 'הזמנת רכש', 'תאריך ההזמנה', 'חיוב/זכוי', 'תאריך שליחה', 'יחידות באריזה', 'יחידת רכש'];
async function pullPurchaseWindow(forms, query, [a, b]) {
  const form = 'YINVOICES';
  const d = describe(forms, form);
  const f = d.fields;
  const iv = need(f, F.ivNum, 'חשבונית', form), date = need(f, F.ivDate, 'תאריך', form), sup = need(f, F.supInvName, 'שם ספק', form);
  const cur = pick(f, F.cur), rate = pick(f, F.rate), deb = pick(f, F.debit), st = pick(f, F.docStatus);
  const it = subformOf(d, n => /ITEMS/.test(n), form);
  const sku = need(it.fields, F.part, 'מק"ט', it.name), des = pick(it.fields, F.partDes);
  const q = need(it.fields, F.quant, 'כמות', it.name), price = pick(it.fields, F.linePrice), tot = pick(it.fields, F.lineTotal);
  const lcur = pick(it.fields, F.lineCur), ord = pick(it.fields, F.ordName);
  const qInv = pick(it.fields, F.invQuant), qTx = pick(it.fields, F.txQuant), txUnit = pick(it.fields, F.txUnit);
  // the exchange rate lives on the line (YINVOICEITEMS.EXCH) — the header has none
  const lexch = pick(it.fields, F.lineExch);
  const rows = await query(form, {
    select: sel(iv, date, sup, cur, rate, deb, st), filter: `${date} ge ${a} and ${date} lt ${b}${finalFilter(f)}`, orderby: iv,
    expand: `${it.name}($select=${sel(sku, des, q, price, tot, lcur, ord, qInv, qTx, txUnit, lexch)})`,
  });
  const out = [];
  for (const r of rows) {
    if (isCancelled(r, f)) continue;
    for (const l of r[it.name] || []) {
      // quantity in stock units and the price per stock unit (a line of 5 packs × ₪100 = 50 units × ₪10)
      const txq = numv(l[q]), invq = qInv ? numv(l[qInv]) : 0;
      const pack = invq && txq && Math.abs(invq / txq - 1) > 1e-6 ? invq / txq : 1;
      const qty = pack !== 1 ? invq : txq;
      const unitPrice = price ? numv(l[price]) / pack : 0;
      out.push([dmy(r[date]), r[iv], r[sup], l[sku], des ? l[des] : '', qty, Math.round(unitPrice * 10000) / 10000,
        (lcur && l[lcur]) || (cur ? r[cur] : '') || '', tot ? numv(l[tot]) : 0, (lexch && numv(l[lexch])) || (rate ? numv(r[rate]) || '' : ''),
        ord ? l[ord] || '' : '', '', deb ? r[deb] || '' : '', '', pack !== 1 ? Math.round(pack * 1000) / 1000 : '', pack !== 1 && txUnit ? l[txUnit] || '' : '']);
    }
  }
  return { rows: out };
}

// ── 6. sales invoices cancelled in the last year (numbers only) ──
// A sync re-reads only recent days, so an invoice cancelled months after it was issued would stay on the site.
// This light pull (invoice numbers only) lets the final step drop those lines.
export const CANCEL_DAYS = 365;
async function pullCancelled(forms, query, since) {
  const ivs = [], notes = [];
  for (const form of SALES_FORMS) {
    let d;
    try { d = describe(forms, form); } catch (e) { if (OPTIONAL_SALES[form]) continue; throw e; }
    const f = d.fields;
    const iv = need(f, F.ivNum, 'חשבונית', form), date = need(f, F.ivDate, 'תאריך', form), st = pick(f, F.docStatus);
    if (!st) { notes.push(`${form}: אין שדה סטטוס — ביטולים לא נבדקו`); continue; }
    try {
      const rows = await query(form, { select: sel(iv), filter: `${date} ge ${since}T00:00:00Z and ${st} eq 'מבוטלת'`, orderby: iv });
      rows.forEach(r => { if (r[iv]) ivs.push(String(r[iv])); });
    } catch (e) {
      if (OPTIONAL_SALES[form] && NOT_OPEN.test(e.message || '')) continue;
      throw e;
    }
  }
  return { ivs, since, notes };
}

// ── plan: which steps a sync needs ──
// since: { salesLines: 'YYYY-MM-DD' | null, purchaseLines: … }  (null = full window)
// poFull: no PO dates stored yet → read PO history for the whole window once.
export const planSteps = ({ since = {}, poFull = false, now = Date.now(), months = FULL_MONTHS }) => {
  const full = isoDaysAgo(Math.round(syncMonthsOf(months) * 30.5), now);
  const sSince = since.salesLines || full, pSince = since.purchaseLines || full;
  const steps = [{ id: 'items' }, { id: 'customers' }, { id: 'po-open' }];
  for (const w of monthWindows(poFull ? full : pSince, now)) steps.push({ id: `po:${w[0].slice(0, 10)}`, w });
  for (const form of SALES_FORMS) for (const w of monthWindows(sSince, now)) steps.push({ id: `sales:${form}:${w[0].slice(0, 10)}`, form, w });
  for (const w of monthWindows(pSince, now)) steps.push({ id: `purch:${w[0].slice(0, 10)}`, w });
  return { steps, sSince, pSince };
};

// ── sync parts: each can run by itself (the sync center), the schedules combine them ──
// est = rows a run reads (Priority counts the rows it returns — the monthly quota); the app shows the
// last measured number once there is one. perDay = rows per day of invoices, for the windowed parts.
export const SYNC_PARTS = {
  stock:     { label: 'מלאי', desc: 'יתרות מלאי של הפריטים הפעילים', est: 2500 },
  items:     { label: 'כרטיסי פריטים', desc: 'ספק, מחיר קניה, משפחה, מינימום ויחידות — כולל פריטים לא פעילים (מעדכן גם את המלאי)', est: 4500 },
  customers: { label: 'לקוחות ומחירונים', desc: 'כרטיסי הלקוחות, ואיזה לקוח משויך לאיזה מחירון', est: 5000 },
  poOpen:    { label: 'הזמנות רכש פתוחות', desc: 'מה הוזמן מספקים ועוד לא הגיע', est: 500 },
  sales:     { label: 'חשבוניות מכירה', desc: 'מה נמכר, למי ומתי', windowed: true, perDay: 160 },
  purch:     { label: 'חשבוניות ספק והזמנות רכש', desc: 'קניות, מחירי קניה, ותאריכי שליחה ואספקה של הזמנות', windowed: true, perDay: 20 },
  cancelled: { label: 'חשבוניות שבוטלו', desc: 'חשבוניות מכירה שבוטלו בשנה האחרונה (גם אחרי שנמשכו) — יורדות מהאתר. רץ אוטומטית פעם בחודש', est: 700 },
};
export const PART_IDS = Object.keys(SYNC_PARTS);
// The schedules (server): every night a light sync; Saturday night (מוצאי שבת) the weekly one.
export const QUICK_PARTS = { stock: true, poOpen: true, sales: 3, purch: 3 };
export const NIGHTLY_PARTS = { ...QUICK_PARTS, newCustomers: 7 };
export const WEEKLY_PARTS = { items: true, customers: true, poOpen: true, sales: OVERLAP_DAYS, purch: OVERLAP_DAYS };
// the first weekly sync of the month also checks for invoices cancelled late
export const MONTHLY_PARTS = { ...WEEKLY_PARTS, cancelled: true };
export const MAX_GAP_DAYS = 120; // a failed stretch longer than this needs a full sync
// The step a part's id belongs to (for "last updated" per part)
export const partOfStep = (id) => id === 'items' ? 'items' : id === 'stock' ? 'stock' : id.startsWith('customers') ? 'customers'
  : id === 'po-open' ? 'poOpen' : id === 'cancelled' ? 'cancelled' : id.startsWith('sales:') ? 'sales' : (id.startsWith('purch:') || id.startsWith('po:')) ? 'purch' : 'other';

// parts: { stock?, items?, customers?, newCustomers?: days, poOpen?, sales?: days | 'full', purch?: days | 'full' }
// through: prioritySyncThrough — invoices are always read from the last good sync on (a failed night is caught up),
// never less than the days asked for. has: which stored datasets exist (none yet → that part reads its full history).
export const planParts = ({ parts = {}, through = {}, has = {}, months = FULL_MONTHS, poFull = false, now = Date.now() }) => {
  const fullStart = isoDaysAgo(Math.round(syncMonthsOf(months) * 30.5), now);
  const steps = [];
  if (parts.items) steps.push({ id: 'items' }); else if (parts.stock) steps.push({ id: 'stock' });
  if (parts.customers) steps.push({ id: 'customers' });
  else if (parts.newCustomers) steps.push({ id: 'customers-new', since: isoDaysAgo(Number(parts.newCustomers) || 7, now) });
  if (parts.poOpen) steps.push({ id: 'po-open' });
  if (parts.cancelled) steps.push({ id: 'cancelled', since: isoDaysAgo(CANCEL_DAYS, now) });
  const since = {}, gaps = {};
  const sinceOf = (want, slot, dataset) => {
    if (want === 'full' || !has[dataset] || !through[slot]) return null;
    let d = isoDaysAgo(Math.max(1, Number(want) || 3), now);
    const t = new Date(through[slot] + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1);
    const fromThrough = t.toISOString().slice(0, 10);
    if (fromThrough < d) { d = fromThrough; gaps[slot] = fromThrough; }
    if (d < isoDaysAgo(MAX_GAP_DAYS, now)) d = isoDaysAgo(MAX_GAP_DAYS, now);
    return d < fullStart ? null : d;
  };
  let sSince = null, pSince = null;
  if (parts.sales) {
    since.salesLines = sinceOf(parts.sales, 'salesLines', 'procSalesLines');
    sSince = since.salesLines || fullStart;
    for (const form of SALES_FORMS) for (const w of monthWindows(sSince, now)) steps.push({ id: `sales:${form}:${w[0].slice(0, 10)}`, form, w });
  }
  if (parts.purch) {
    since.purchaseLines = sinceOf(parts.purch, 'purchaseLines', 'procPurchaseLines');
    pSince = since.purchaseLines || fullStart;
    for (const w of monthWindows(poFull ? fullStart : pSince, now)) steps.push({ id: `po:${w[0].slice(0, 10)}`, w });
    for (const w of monthWindows(pSince, now)) steps.push({ id: `purch:${w[0].slice(0, 10)}`, w });
  }
  return { steps, since, sSince, pSince, gaps };
};

const NOT_OPEN = /not open|לא פתוח|לא ניתן להפעיל API|not in \$metadata|not in field list/i;
// Run one step → a JSON payload (stored by the caller until the final step).
export async function runStep(step, { forms, query }) {
  if (step.id === 'items') return pullItems(forms, query);
  if (step.id === 'stock') return pullStock(forms, query);
  if (step.id === 'customers') return pullCustomers(forms, query, { priceLists: true });
  if (step.id === 'customers-new') return pullCustomers(forms, query, { since: step.since });
  if (step.id === 'po-open') return pullOpenPOs(forms, query);
  if (step.id === 'cancelled') return pullCancelled(forms, query, step.since);
  if (step.id.startsWith('po:')) return pullPoWindow(forms, query, step.w);
  if (step.id.startsWith('purch:')) return pullPurchaseWindow(forms, query, step.w);
  if (step.id.startsWith('sales:')) {
    try { return await pullSalesWindow(forms, query, step.form, step.w); }
    catch (e) {
      if (OPTIONAL_SALES[step.form] && NOT_OPEN.test(e.message || '')) return { rows: [], skipped: `${OPTIONAL_SALES[step.form]} (${step.form}) לא פתוחות ל-API ב-Priority — הן לא נכללות במכירות.` };
      throw e;
    }
  }
  throw new Error(`unknown step ${step.id}`);
}

// daily stock snapshot → stock history (only items whose balance changed are stored)
const stockSnapshot = (prevHist, stock, today) => {
  const hist = prevHist && prevHist.days ? prevHist : { days: [] };
  const last = {};   // balances as of the latest EARLIER day (a re-sync today replaces today's entry)
  (hist.days || []).filter(dd => dd.d !== today).forEach(day => Object.assign(last, day.s));
  const changes = {};
  Object.entries(stock).forEach(([k, q]) => { if (last[k] !== q) changes[k] = q; });
  Object.keys(last).forEach(k => { if (!(k in stock) && last[k] !== 0) changes[k] = 0; });
  const days = (hist.days || []).filter(dd => dd.d !== today);
  days.push({ d: today, s: changes, full: !days.length });
  return { days };
};

// ── final step: everything pulled → the stored state the app reads ──
// prev: { appState: { key: parsed value }, datasets: { key: value } }
// payloads: { stepId: payload }, failed: { stepId: message }
// Returns { appState: {key: value}, datasets: {key: value}, log: [] } with only what changed.
export function finalizeSync({ prev, payloads, failed = {}, since = {}, sSince, pSince, now = Date.now(), months = FULL_MONTHS }) {
  const A = prev.appState || {}, D = prev.datasets || {};
  const today = new Date(now).toISOString().slice(0, 10);
  const stamp = today.split('-').reverse().join('-');
  const outState = {}, outSets = {}, log = [];
  const ids = Object.keys(payloads);
  const anyFailed = (prefix) => Object.keys(failed).some(k => k === prefix || k.startsWith(prefix));
  const filesMeta = { ...(A.procFilesMeta || {}) };
  const through = { ...(A.prioritySyncThrough || {}) };

  // PO dates (created / sent / status) — kept across syncs, refreshed by every pull
  const poMeta = { ...(D.procPoMeta || {}) };
  ids.filter(k => k.startsWith('po:')).forEach(k => Object.assign(poMeta, payloads[k].meta || {}));
  if (payloads['po-open']) Object.assign(poMeta, payloads['po-open'].meta || {});
  outSets.procPoMeta = poMeta;
  // PO history now carries promised dates; a store without them gets one full PO pull (see planSteps poFull).
  const poSteps = ids.filter(k => k.startsWith('po:'));
  if (poSteps.length && !anyFailed('po:') && poSteps.some(k => Object.values(payloads[k].meta || {}).some(m => m.dues))) outState.procPoDues = 1;

  // items
  const it = payloads.items;
  if (it) {
    const parsed = parseInventoryFile(it.rows);
    const nx = applyInventory({ stock: A.procurementStock, cost: A.procurementCost, minStock: A.procurementMinStock, supplier: A.procurementSupplier,
      moq: A.procurementMOQ, currency: A.procurementCurrency, names: A.procurementNames, costHistory: A.procurementCostHistory },
    parsed, { replaceStock: it.hasBalances, today });
    Object.assign(outState, { procurementStock: nx.stock, procurementCost: nx.cost, procurementMinStock: nx.minStock, procurementSupplier: nx.supplier,
      procurementMOQ: nx.moq, procurementCurrency: nx.currency, procurementNames: nx.names, procurementCostHistory: nx.costHistory });
    const name = `Priority פריטים ${stamp}.xlsx`;
    const slots = { ...(A.procurementInvSlots || {}) };
    slots.product = { name, ...nx.stats, importedAt: now };
    slots.masterCard = { name, total: parsed.length, withQty: 0, withCost: 0, withMinStock: 0, withSupplier: 0, importedAt: now };
    outState.procurementInvSlots = slots;
    outState.inventoryFileName = name;
    outSets.procItemsExtra = it.extra;
    if (it.hasBalances) outSets.stockHistory = stockSnapshot(D.stockHistory, nx.stock, today);
    log.push(`פריטים: ${parsed.length.toLocaleString()}`);
    (it.notes || []).forEach(n => log.push(n));
  } else if (failed.items) log.push(`פריטים לא עודכנו: ${failed.items}`);

  // stock only (the nightly sync): balances + names of new items; costs, suppliers etc. stay as they are
  const so = !it && payloads.stock;
  if (so) {
    if (so.hasBalances) {
      const parsed = parseInventoryFile(so.rows);
      const nx = applyInventory({ stock: A.procurementStock, names: A.procurementNames }, parsed, { replaceStock: true, today });
      outState.procurementStock = nx.stock;
      outState.procurementNames = nx.names;
      const slots = { ...(A.procurementInvSlots || {}) };
      slots.product = { ...(slots.product || {}), name: `Priority מלאי ${stamp}`, total: parsed.length, withQty: parsed.length, importedAt: now };
      outState.procurementInvSlots = slots;
      outSets.stockHistory = stockSnapshot(D.stockHistory, nx.stock, today);
      log.push(`מלאי: ${parsed.length.toLocaleString()} פריטים`);
    }
    (so.notes || []).forEach(n => log.push(n));
  } else if (failed.stock) log.push(`מלאי לא עודכן: ${failed.stock}`);

  // customers
  if (payloads.customers) {
    outSets.priorityCustomers = payloads.customers.customers;
    log.push(`כרטיסי לקוחות: ${Object.keys(payloads.customers.customers).length.toLocaleString()}`);
    if (payloads.customers.priceLists) { outSets.custPriceLists = { at: now, map: payloads.customers.priceLists }; log.push(`מחירונים: ${Object.keys(payloads.customers.priceLists).length.toLocaleString()}`); }
  } else if (failed.customers) log.push(`לקוחות לא עודכנו: ${failed.customers}`);
  const nc = payloads['customers-new'];
  if (nc) {
    const n = Object.keys(nc.customers || {}).length;
    if (n) { outSets.priorityCustomers = { ...(D.priorityCustomers || {}), ...nc.customers }; log.push(`לקוחות חדשים: ${n}`); }
    if (nc.skipped && !n) log.push(nc.skipped);
  }

  // open purchase orders
  if (payloads['po-open']) {
    const parsed = parsePriorityOrders(payloads['po-open'].lines);
    const res = applyOpenOrders({ prevOrders: A.openOrders || [], parsed, receiptLog: A.procurementReceiptLog || [], draftQty: A.procurementDraftQty || {}, today });
    outState.openOrders = res.orders;
    if (res.receiptLog !== (A.procurementReceiptLog || [])) outState.procurementReceiptLog = res.receiptLog;
    if (res.draftQty !== (A.procurementDraftQty || {})) outState.procurementDraftQty = res.draftQty;
    const name = `Priority הזמנות רכש ${stamp}.xlsx`;
    outState.ordersFileName = name;
    filesMeta.openOrders = { name, rows: parsed.length, at: now };
    log.push(`הזמנות רכש פתוחות: ${parsed.length.toLocaleString()} שורות`);
  }

  // sales lines — only when every month of every required form came in
  const salesIds = ids.filter(k => k.startsWith('sales:'));
  if (salesIds.length && !anyFailed('sales:')) {
    const rows = []; const notes = new Set();
    salesIds.forEach(k => { rows.push(...(payloads[k].rows || [])); if (payloads[k].skipped) notes.add(payloads[k].skipped); });
    notes.forEach(n => log.push(n));
    const parsed = parseSalesLines([SALES_HEADERS, ...rows]) || [];
    const merged = mergeLinesSince(D.procSalesLines || [], parsed, since.salesLines || null);
    outSets.procSalesLines = merged;
    if (merged.length) filesMeta.salesLines = { name: `Priority חשבוניות מכירה ${stamp}.xlsx`, rows: merged.length, from: merged[merged.length - 1].d, to: merged[0].d, at: now };
    through.salesLines = today;
    log.push(`חשבוניות מכירה: ${parsed.length.toLocaleString()} שורות ${since.salesLines ? 'חדשות/מעודכנות' : `(${syncMonthsOf(months)} חודשים)`}`);
    if (!since.salesLines) outState.prioritySyncMonthsDone = syncMonthsOf(months);
  } else if (anyFailed('sales:')) log.push('חשבוניות מכירה לא עודכנו — חלק מהחודשים נכשלו. הנתונים הקודמים נשמרו.');

  // supplier invoice lines (PO created / sent dates from the PO map)
  const purchIds = ids.filter(k => k.startsWith('purch:'));
  if (purchIds.length && !anyFailed('purch:')) {
    const rows = [];
    purchIds.forEach(k => rows.push(...(payloads[k].rows || [])));
    rows.forEach(r => { const m = poMeta[r[10]]; if (m) { r[11] = m.created ? dmy(m.created) : ''; r[13] = m.sent ? dmy(m.sent) : ''; } });
    const parsed = parsePurchaseLines([PURCH_HEADERS, ...rows]) || [];
    const merged = mergeLinesSince(D.procPurchaseLines || [], parsed, since.purchaseLines || null);
    // older stored lines get their sent date too, once we know it
    merged.forEach(l => { if (l.po && !l.pos && poMeta[l.po]?.sent) l.pos = poMeta[l.po].sent; if (l.po && !l.pod && poMeta[l.po]?.created) l.pod = poMeta[l.po].created; });
    outSets.procPurchaseLines = merged;
    if (merged.length) filesMeta.purchaseLines = { name: `Priority חשבוניות ספק ${stamp}.xlsx`, rows: merged.length, from: merged[merged.length - 1].d, to: merged[0].d, at: now };
    through.purchaseLines = today;
    log.push(`חשבוניות ספק: ${parsed.length.toLocaleString()} שורות`);
  } else if (anyFailed('purch:')) log.push('חשבוניות ספק לא עודכנו — חלק מהחודשים נכשלו.');

  // invoices cancelled in Priority after they were pulled → their lines leave the site
  const cx = payloads.cancelled;
  if (cx && !failed.cancelled) {
    const gone = new Set(cx.ivs || []);
    const base = outSets.procSalesLines || D.procSalesLines;
    if (Array.isArray(base) && gone.size) {
      const kept = base.filter(l => !gone.has(l.inv));
      const removed = base.length - kept.length;
      if (removed) {
        const invs = [...new Set(base.filter(l => gone.has(l.inv)).map(l => l.inv))];
        outSets.procSalesLines = kept;
        log.push(`חשבוניות שבוטלו בפריוריטי והורדו מהאתר: ${invs.length} (${removed} שורות) — ${invs.slice(0, 8).join(', ')}${invs.length > 8 ? '…' : ''}`);
      } else log.push(`חשבוניות שבוטלו: ${gone.size.toLocaleString()} בשנה האחרונה — אף אחת לא נשארה באתר`);
    }
    (cx.notes || []).forEach(n => log.push(n));
  } else if (failed.cancelled) log.push(`בדיקת חשבוניות שבוטלו נכשלה: ${failed.cancelled}`);

  outState.procFilesMeta = filesMeta;
  outState.prioritySyncThrough = through;
  outState.prioritySyncAt = now;
  return { appState: outState, datasets: outSets, log, sSince, pSince };
}
