// GENERATED from src/core — do not edit here; run scripts/copy-core.sh

// src/core/data.js
var HebrewMonthsMap = {
  0: "\u05D9\u05E0\u05D5",
  1: "\u05E4\u05D1\u05E8",
  2: "\u05DE\u05E8\u05E5",
  3: "\u05D0\u05E4\u05E8",
  4: "\u05DE\u05D0\u05D9",
  5: "\u05D9\u05D5\u05E0",
  6: "\u05D9\u05D5\u05DC",
  7: "\u05D0\u05D5\u05D2",
  8: "\u05E1\u05E4\u05D8",
  9: "\u05D0\u05D5\u05E7",
  10: "\u05E0\u05D5\u05D1",
  11: "\u05D3\u05E6\u05DE"
};
var HebrewMonthsReverse = {
  "\u05D9\u05E0\u05D5": 1,
  "\u05E4\u05D1\u05E8": 2,
  "\u05DE\u05E8\u05E5": 3,
  "\u05D0\u05E4\u05E8": 4,
  "\u05DE\u05D0\u05D9": 5,
  "\u05D9\u05D5\u05E0": 6,
  "\u05D9\u05D5\u05DC": 7,
  "\u05D0\u05D5\u05D2": 8,
  "\u05E1\u05E4\u05D8": 9,
  "\u05D0\u05D5\u05E7": 10,
  "\u05E0\u05D5\u05D1": 11,
  "\u05D3\u05E6\u05DE": 12
};
var getDateVal = (s) => {
  if (!s || typeof s !== "string") return 0;
  const [m, y] = s.split("-");
  return (parseInt(y) + 2e3) * 100 + (HebrewMonthsReverse[m] || 0);
};
var isCurrentMonthKey = (s, now = Date.now()) => {
  const d = new Date(now);
  return getDateVal(s) >= d.getFullYear() * 100 + d.getMonth() + 1;
};
var dropPartialMonth = (months, on, min = 1) => on && months.length > min && isCurrentMonthKey(months[months.length - 1]) ? months.slice(0, -1) : months;
var parsePriorityOrders = (rows) => {
  if (!rows.length) return [];
  const norm = (s) => (s || "").toString().trim();
  const rawKeys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const headers = rawKeys.map(norm);
  const findCol = (...variants) => {
    for (const v of variants) {
      const idx = headers.findIndex((h) => h === v);
      if (idx !== -1) return idx;
    }
    for (const v of variants) {
      const idx = headers.findIndex((h) => h.startsWith(v));
      if (idx !== -1) return idx;
    }
    for (const v of variants) {
      const idx = headers.findIndex((h) => h.includes(v));
      if (idx !== -1) return idx;
    }
    return -1;
  };
  const colPO = findCol("\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05DE\u05E1\u05E4\u05E8 \u05D4\u05D6\u05DE\u05E0\u05D4", "PO", "po number");
  const colSKU = findCol('\u05DE\u05E7"\u05D8', "\u05DE\u05E7'\u05D8", "\u05DE\u05E7\u05D8", "sku", "item number");
  const colName = findCol("\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D0\u05D5\u05E8 \u05E4\u05E8\u05D9\u05D8", "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05E4\u05E8\u05D9\u05D8", "\u05E9\u05DD \u05DE\u05D5\u05E6\u05E8");
  const colQty = findCol("\u05D9\u05EA\u05E8\u05D4 \u05DC\u05D0\u05E1\u05E4\u05E7\u05D4", "\u05D9\u05EA\u05E8\u05D4");
  const colVal = findCol("\u05E9\u05D5\u05D5\u05D9 \u05D9\u05EA\u05E8\u05D4", "\u05E9\u05D5\u05D5\u05D9");
  const colDate = findCol("\u05EA. \u05D4\u05D6\u05DE\u05E0\u05D4", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D4\u05D6\u05DE\u05E0\u05D4", "\u05EA.\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05EA\u05D0\u05E8\u05D9\u05DA");
  const colExpDate = findCol("\u05EA. \u05D0\u05E1\u05E4\u05E7\u05D4", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D0\u05E1\u05E4\u05E7\u05D4", "\u05EA.\u05D0\u05E1\u05E4\u05E7\u05D4", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D0\u05E1\u05E4\u05E7\u05D4 \u05E6\u05E4\u05D5\u05D9");
  const colSup = findCol("\u05E9\u05DD \u05E1\u05E4\u05E7", "\u05E1\u05E4\u05E7", "\u05E9\u05DD \u05D9\u05E6\u05E8\u05DF");
  const colStatus = headers.indexOf("\u05E1\u05D8\u05D8\u05D5\u05E1 \u05D4\u05D6\u05DE\u05E0\u05D4") !== -1 ? headers.indexOf("\u05E1\u05D8\u05D8\u05D5\u05E1 \u05D4\u05D6\u05DE\u05E0\u05D4") : headers.indexOf("\u05E1\u05D8\u05D8\u05D5\u05E1");
  const colSent = headers.indexOf("\u05EA. \u05E9\u05DC\u05D9\u05D7\u05D4");
  const excelToDate = (serial) => {
    const n = parseFloat(serial);
    if (isNaN(n) || n < 3e4 || n > 7e4) return serial?.toString() || "";
    const dt = new Date((n - 25569) * 86400 * 1e3);
    return dt.toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" });
  };
  const result = [];
  rows.forEach((row) => {
    const vals = rawKeys.map((k) => norm(String(row[k] ?? "")));
    const sku = colSKU !== -1 ? vals[colSKU] : "";
    const name = colName !== -1 ? vals[colName] : "";
    if (!sku && !name) return;
    const qtyRaw = colQty !== -1 ? parseFloat(vals[colQty]) : NaN;
    const qty = isNaN(qtyRaw) || qtyRaw <= 0 ? 0 : qtyRaw;
    if (qty <= 0) return;
    if (colStatus !== -1 && vals[colStatus] && !["\u05E0\u05E9\u05DC\u05D7\u05D4", "\u05D0\u05D5\u05E9\u05E8\u05D4"].includes(vals[colStatus])) return;
    const valRaw = colVal !== -1 ? parseFloat(vals[colVal]) : NaN;
    result.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      poNumber: colPO !== -1 ? vals[colPO] : "",
      productKey: sku || name,
      productName: name || sku,
      supplier: colSup !== -1 ? vals[colSup] : "",
      orderedQty: qty,
      orderDate: colDate !== -1 ? excelToDate(vals[colDate]) : "",
      expectedDate: colExpDate !== -1 ? excelToDate(vals[colExpDate]) : "",
      status: "ordered",
      notes: "",
      value: isNaN(valRaw) ? 0 : valRaw,
      fromPriority: true,
      poStatus: colStatus !== -1 ? vals[colStatus] : "",
      sentDate: colSent !== -1 ? excelToDate(vals[colSent]) : ""
    });
  });
  return result;
};
var parseInventoryFile = (rows) => {
  const COL = {
    sku: ["\u05DE\u05E7'\u05D8", '\u05DE\u05E7"\u05D8', "\u05DE\u05E7\u05D8", "sku", "item number", "item", "barcode", "\u05D1\u05E8\u05E7\u05D5\u05D3", "\u05E7\u05D5\u05D3 \u05E4\u05E8\u05D9\u05D8", "\u05E7\u05D5\u05D3 \u05DE\u05D5\u05E6\u05E8", "\u05DE\u05E1\u05E4\u05E8 \u05E4\u05E8\u05D9\u05D8"],
    name: ["\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D0\u05D5\u05E8", "\u05EA\u05D9\u05D0\u05D5\u05E8", "\u05E9\u05DD \u05DE\u05D5\u05E6\u05E8", "\u05E9\u05DD \u05E4\u05E8\u05D9\u05D8", "item name", "description", "\u05E4\u05E8\u05D9\u05D8", "\u05E9\u05DD"],
    status: ["\u05E1\u05D8\u05D8\u05D5\u05E1", "status"],
    managed: ["\u05DE\u05E0\u05D5\u05D4\u05DC \u05DE\u05DC\u05D0\u05D9"],
    quantity: ["\u05D9\u05EA\u05E8\u05D4", "\u05D9\u05EA\u05E8\u05D4 \u05D1\u05DE\u05DC\u05D0\u05D9", "\u05D9\u05EA\u05E8\u05EA \u05DE\u05DC\u05D0\u05D9", "\u05DB\u05DE\u05D5\u05EA \u05D1\u05DE\u05DC\u05D0\u05D9", "\u05DB\u05DE\u05D5\u05EA \u05DE\u05DC\u05D0\u05D9", "qty", "stock", "quantity", "\u05DB\u05DE\u05D5\u05EA \u05D1\u05E1\u05D8\u05D5\u05E7"],
    minStock: ["\u05DB\u05DE\u05D5\u05EA \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DC\u05DE\u05DC\u05D0\u05D9", "\u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DC\u05DE\u05DC\u05D0\u05D9", "\u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DE\u05DC\u05D0\u05D9", "min stock", "\u05DE\u05D9\u05E0 \u05DE\u05DC\u05D0\u05D9", "\u05E8\u05DE\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4"],
    cost: ["\u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4 \u05D0\u05D7\u05E8\u05D5\u05DF", "\u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4", '\u05E2\u05DC\u05D5\u05EA \u05E9"\u05D7', "\u05E2\u05DC\u05D5\u05EA \u05E9\u05D7", "\u05E2\u05DC\u05D5\u05EA", "unit cost", "cost", "\u05DE\u05D7\u05D9\u05E8 \u05E1\u05E4\u05E7"],
    costAlt: ['\u05E2\u05DC\u05D5\u05EA \u05E9"\u05D7', "\u05E2\u05DC\u05D5\u05EA \u05E9\u05D7", "\u05E2\u05DC\u05D5\u05EA \u05DB\u05D5\u05DC\u05DC\u05EA"],
    supplier: ["\u05E9\u05DD \u05E1\u05E4\u05E7", "\u05E1\u05E4\u05E7", "supplier"],
    moq: ["\u05DB\u05DE\u05D5\u05EA \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DC\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05D4\u05D6\u05DE\u05E0\u05D4", "\u05DB\u05DE\u05D5\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE\u05D9\u05E0\u05D9\u05DE\u05DC\u05D9\u05EA", "moq", "min order", "minimum order qty", "minimum order quantity"],
    currency: ["\u05DE\u05D8\u05D1\u05E2", "currency"]
  };
  const norm = (s) => (s || "").toString().trim().replace(/\s+/g, " ");
  const findCol = (headers2, variants) => {
    for (const v of variants) {
      const idx = headers2.findIndex((h) => norm(h) === v);
      if (idx !== -1) return idx;
    }
    for (const v of variants) {
      const idx = headers2.findIndex((h) => norm(h).includes(v));
      if (idx !== -1) return idx;
    }
    return -1;
  };
  if (!rows.length) return [];
  const headers = Object.keys(rows[0]).map(norm);
  const skuIdx = findCol(headers, COL.sku);
  const nameIdx = findCol(headers, COL.name);
  const statusIdx = findCol(headers, COL.status);
  const managedIdx = findCol(headers, COL.managed);
  const qtyIdx = findCol(headers, COL.quantity);
  const minStockIdx = findCol(headers, COL.minStock);
  const costIdx = findCol(headers, COL.cost);
  const costAltIdx = findCol(headers, COL.costAlt);
  const supplierIdx = findCol(headers, COL.supplier);
  const moqIdx = findCol(headers, COL.moq);
  const currencyIdx = costIdx !== -1 ? findCol(headers, COL.currency) : -1;
  const isPriorityMaster = skuIdx !== -1 && costIdx !== -1 && qtyIdx === -1;
  const result = [];
  rows.forEach((row) => {
    const vals = Object.values(row).map((v) => norm(String(v)));
    const sku = skuIdx !== -1 ? vals[skuIdx] : "";
    const name = nameIdx !== -1 ? vals[nameIdx] : "";
    if (!sku && !name) return;
    if (isPriorityMaster) {
      const status = statusIdx !== -1 ? vals[statusIdx] : "";
      const managed = managedIdx !== -1 ? vals[managedIdx] : "";
      if (status && status !== "\u05E4\u05E2\u05D9\u05DC") return;
      if (managed && managed !== "Y") return;
    }
    const qtyRaw = qtyIdx !== -1 ? parseFloat(vals[qtyIdx].replace(/[^\d.-]/g, "")) : NaN;
    const qty = isNaN(qtyRaw) ? null : qtyRaw;
    if (!isPriorityMaster && qty === null) return;
    const c1 = costIdx !== -1 ? parseFloat(vals[costIdx].replace(/[^\d.-]/g, "")) : NaN;
    const c2 = costAltIdx !== -1 ? parseFloat(vals[costAltIdx].replace(/[^\d.-]/g, "")) : NaN;
    const cost = !isNaN(c1) && c1 > 0 ? c1 : !isNaN(c2) && c2 > 0 ? c2 : null;
    const minRaw = minStockIdx !== -1 ? parseFloat(vals[minStockIdx].replace(/[^\d.-]/g, "")) : NaN;
    const minStock = !isNaN(minRaw) && minRaw > 0 ? minRaw : null;
    const supplier = supplierIdx !== -1 ? vals[supplierIdx] : null;
    const moqRaw = moqIdx !== -1 ? parseFloat(vals[moqIdx].replace(/[^\d.-]/g, "")) : NaN;
    const moq = !isNaN(moqRaw) && moqRaw > 0 ? moqRaw : null;
    const currRaw = currencyIdx !== -1 ? vals[currencyIdx] : "";
    const currNorm = currRaw.toLowerCase().replace(/\s+/g, "");
    const currency = !currNorm ? null : ['\u05E9"\u05D7', "\u05E9\u05D7", "\u20AA", "ils", "nis", "\u05E9\u05E7\u05DC", "\u05E9\u05E7\u05DC\u05D9\u05DD"].includes(currNorm) ? "ILS" : ["$", "usd", "us$", "\u05D3\u05D5\u05DC\u05E8", "\u05D3\u05D5\u05DC\u05E8\u05D9\u05DD"].includes(currNorm) ? "USD" : ["\u20AC", "eur", "\u05D0\u05D9\u05E8\u05D5", "\u05D9\u05D5\u05E8\u05D5"].includes(currNorm) ? "EUR" : currRaw;
    result.push({ sku: sku || name, name: name || sku, quantity: qty, cost, minStock, supplier, moq, currency });
  });
  return result;
};
var parseFlexDate = (s) => {
  if (!s) return null;
  if (s instanceof Date) return isNaN(s.getTime()) ? null : s;
  const str = String(s).trim();
  if (str.includes("/")) {
    const [d, m, y] = str.split("/").map(Number);
    if (d && m && y) return new Date(y < 100 ? 2e3 + y : y, m - 1, d);
    return null;
  }
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return null;
};
var DAY_MS = 24 * 60 * 60 * 1e3;
var startOfToday = () => {
  const t = /* @__PURE__ */ new Date();
  t.setHours(0, 0, 0, 0);
  return t;
};
var SERVICE_LEVEL = { A: { z: 2.05, pct: 98 }, B: { z: 1.65, pct: 95 }, C: { z: 1.28, pct: 90 } };
var calcOrderPlan = ({ avgMonthly, stdDev, abc, leadTime, leadTimeStd = 0, monthsToStock, seasonalityIdx, seasonalityReliable, nextMonIdx, effectiveStock, minStock, moq, pack = 1, multiplier = 1 }) => {
  const base = avgMonthly * multiplier;
  const horizon = Math.max(0, leadTime + monthsToStock);
  let projectedDemand = 0;
  const useSeason = seasonalityReliable && nextMonIdx >= 0 && Array.isArray(seasonalityIdx);
  for (let i = 0; i < Math.ceil(horizon); i++) {
    const portion = Math.min(1, horizon - i);
    const f = useSeason ? Math.max(0.5, Math.min(2, seasonalityIdx[(nextMonIdx + i) % 12] || 1)) : 1;
    projectedDemand += base * f * portion;
  }
  const flatDemand = base * horizon;
  const sl = SERVICE_LEVEL[abc] || SERVICE_LEVEL.B;
  const lt = Math.max(leadTime, 0.5);
  const sigma = Math.sqrt(lt * Math.pow(stdDev || 0, 2) * multiplier + Math.pow(base, 2) * Math.pow(leadTimeStd || 0, 2));
  const safetyStock = Math.ceil(sl.z * sigma);
  const buffer = Math.max(safetyStock, minStock || 0);
  const raw = Math.max(0, Math.ceil(projectedDemand + buffer - (effectiveStock || 0)));
  let rounded = moq && moq > 0 && raw > 0 ? Math.ceil(raw / moq) * moq : raw;
  if (pack > 1 && rounded > 0) rounded = Math.ceil(rounded / pack - 1e-9) * pack;
  const rawFlat = Math.max(0, Math.ceil(flatDemand + buffer - (effectiveStock || 0)));
  return { suggestedOrder: rounded, suggestedOrderRaw: raw, suggestedOrderFlat: rawFlat, projectedDemand, safetyStock, buffer, serviceLevel: sl.pct, seasonalApplied: useSeason && Math.abs(projectedDemand - flatDemand) > 0.5 };
};
var normHeader = (h) => String(h ?? "").replace(/[‎‏]/g, "").replace(/\s+/g, " ").trim();
var findHeaderRow = (rows, required) => {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const hs = rows[i].map(normHeader);
    if (required.every((req) => hs.some((h) => h === req))) return i;
  }
  return -1;
};
var colIndex = (headers, ...names) => {
  for (const n of names) {
    const i = headers.indexOf(n);
    if (i !== -1) return i;
  }
  return -1;
};
var toIsoDate = (v) => {
  if (v == null || v === "") return "";
  let d = null;
  if (v instanceof Date) d = v;
  else if (typeof v === "number") {
    if (v > 2e4 && v < 8e4) d = new Date(Math.round((v - 25569) * 86400 * 1e3));
  } else {
    const s = String(v).trim();
    let m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/);
    if (m) {
      const y = +m[3] < 100 ? 2e3 + +m[3] : +m[3];
      d = new Date(y, +m[2] - 1, +m[1]);
    } else if (m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)) d = new Date(+m[1], +m[2] - 1, +m[3]);
  }
  if (!d || isNaN(d.getTime())) return "";
  const dd = new Date(d.getTime() + 12 * 3600 * 1e3);
  return `${dd.getUTCFullYear()}-${String(dd.getUTCMonth() + 1).padStart(2, "0")}-${String(dd.getUTCDate()).padStart(2, "0")}`;
};
var isoToDisplay = (iso2) => iso2 ? `${iso2.slice(8, 10)}.${iso2.slice(5, 7)}.${iso2.slice(2, 4)}` : "";
var isoToMonthKey = (iso2) => iso2 ? `${HebrewMonthsMap[+iso2.slice(5, 7) - 1]}-${iso2.slice(2, 4)}` : "";
var daysBetween = (a, b) => (parseFlexDate(b) - parseFlexDate(a)) / DAY_MS;
var num = (v) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/[^\d.-]/g, ""));
  return isNaN(n) ? 0 : n;
};
var normCurrency = (c) => {
  const s = String(c || "").toLowerCase().replace(/\s+/g, "");
  if (!s || ['\u05E9"\u05D7', "\u05E9\u05D7", "\u20AA", "ils", "nis"].includes(s)) return "ILS";
  if (["$", "usd", "us$", "\u05D3\u05D5\u05DC\u05E8"].includes(s)) return "USD";
  if (["eur", "\u20AC", "\u05D0\u05D9\u05E8\u05D5", "\u05D9\u05D5\u05E8\u05D5"].includes(s)) return "EUR";
  return String(c).trim();
};
var isJunkSku = (sku, desc) => !sku || sku === "000" || sku === "1" || sku === "H000" || /^-{3,}/.test(String(desc || ""));
var linesCoverage = (lines, fileMonths) => {
  const covered = new Set(lines.map((l) => isoToMonthKey(l.d)));
  if (lines.length) {
    const first = lines.reduce((m, l) => l.d < m ? l.d : m, lines[0].d);
    const fk = isoToMonthKey(first);
    if (+first.slice(8, 10) > 3 && fileMonths.has(fk)) covered.delete(fk);
  }
  return covered;
};
var NON_PRODUCT_LABEL = "\u05E9\u05D5\u05E8\u05D5\u05EA \u05DC\u05DC\u05D0 \u05DE\u05D5\u05E6\u05E8 (\u05D4\u05E0\u05D7\u05D5\u05EA, \u05E9\u05D9\u05E8\u05D5\u05EA, \u05D4\u05D5\u05D1\u05DC\u05D4)";
var applyCardNames = (lines, names = {}, extra = {}) => {
  if (!Array.isArray(lines) || !lines.length) return lines || [];
  return lines.map((l) => {
    const card = l.k ? names[l.k] || extra?.[l.k]?.name : "";
    if (!card) return l;
    const orig = l.ln != null ? l.ln : l.n;
    if (l.n === card && (l.ln == null || l.ln === card)) return l;
    return orig && orig !== card ? { ...l, n: card, ln: orig } : { ...l, n: card };
  });
};
var mergeLinesIntoMonthly = (raw, lines, { includeExtra = false } = {}) => {
  const use = includeExtra ? lines : lines.filter((l) => !l.x);
  if (!use.length) return raw;
  const covered = linesCoverage(use, new Set(raw.map((r) => r.date)));
  const agg = {}, names = {};
  use.forEach((l) => {
    const m = isoToMonthKey(l.d);
    if (!covered.has(m)) return;
    const sku = l.k || "__extra";
    const key = sku + "|" + m;
    if (!agg[key]) agg[key] = { sku: l.k, date: m, quantity: 0, total: 0, extra: !l.k };
    agg[key].quantity += l.x ? 0 : l.q;
    agg[key].total += l.v;
    if (l.k && !names[l.k] && l.q > 0 && !l.x) names[l.k] = l.n;
    if (l.k && !names[l.k]) names[l.k] = l.n;
  });
  const fromLines = Object.values(agg).map((r, i) => ({
    id: "sl-" + i,
    sku: r.sku,
    date: r.date,
    quantity: r.quantity,
    total: Math.round(r.total * 100) / 100,
    description: r.extra ? NON_PRODUCT_LABEL : names[r.sku] || r.sku,
    unit: "\u05D9\u05D7'",
    supplier: "\u05DB\u05DC\u05DC\u05D9",
    fromLines: true
  }));
  return [...raw.filter((r) => !covered.has(r.date)), ...fromLines];
};
var parseSalesLines = (rows) => {
  const hi = findHeaderRow(rows, ["\u05EA\u05D0\u05E8\u05D9\u05DA", '\u05DE\u05E7"\u05D8', "\u05DB\u05DE\u05D5\u05EA", "\u05E9\u05DD \u05DC\u05E7\u05D5\u05D7"]);
  if (hi === -1) return null;
  const H = rows[hi].map(normHeader);
  const c = {
    d: colIndex(H, "\u05EA\u05D0\u05E8\u05D9\u05DA"),
    inv: colIndex(H, "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA"),
    cid: colIndex(H, "\u05DE\u05E1. \u05DC\u05E7\u05D5\u05D7"),
    cn: colIndex(H, "\u05E9\u05DD \u05DC\u05E7\u05D5\u05D7"),
    k: colIndex(H, '\u05DE\u05E7"\u05D8'),
    n: colIndex(H, "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8"),
    q: colIndex(H, "\u05DB\u05DE\u05D5\u05EA"),
    v: colIndex(H, '\u05E1\u05D4"\u05DB \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E0\u05D7\u05D4', '\u05E1\u05D4"\u05DB \u05DE\u05D7\u05D9\u05E8'),
    ord: colIndex(H, "\u05D4\u05D6\u05DE\u05E0\u05D4")
  };
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const k = String(r[c.k] ?? "").trim(), n = String(r[c.n] ?? "").trim();
    const q = num(r[c.q]), v = c.v !== -1 ? num(r[c.v]) : 0;
    const junk = isJunkSku(k, n);
    if ((junk || !q) && !v) continue;
    const d = toIsoDate(r[c.d]);
    if (!d) continue;
    const line = { d, inv: String(r[c.inv] ?? ""), cid: String(r[c.cid] ?? ""), c: String(r[c.cn] ?? "").trim(), k: junk ? "" : k, n, q: junk ? 0 : q, v, o: c.ord !== -1 ? String(r[c.ord] ?? "") : "" };
    if (junk || !q) line.x = 1;
    out.push(line);
  }
  out.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  return out;
};
var parsePurchaseLines = (rows) => {
  const hi = findHeaderRow(rows, ["\u05EA\u05D0\u05E8\u05D9\u05DA", "\u05E9\u05DD \u05E1\u05E4\u05E7", '\u05DE\u05E7"\u05D8', "\u05DB\u05DE\u05D5\u05EA"]);
  if (hi === -1) return null;
  const H = rows[hi].map(normHeader);
  const c = {
    d: colIndex(H, "\u05EA\u05D0\u05E8\u05D9\u05DA"),
    inv: colIndex(H, "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA"),
    s: colIndex(H, "\u05E9\u05DD \u05E1\u05E4\u05E7"),
    k: colIndex(H, '\u05DE\u05E7"\u05D8'),
    n: colIndex(H, "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05EA\u05D9\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8"),
    q: colIndex(H, "\u05DB\u05DE\u05D5\u05EA"),
    p: colIndex(H, "\u05DE\u05D7\u05D9\u05E8 \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4"),
    cur: colIndex(H, "\u05DE\u05D8\u05D1\u05E2 \u05E9\u05D5\u05E8\u05D4", "\u05DE\u05D8\u05D1\u05E2 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA"),
    tot: colIndex(H, '\u05E1\u05D4"\u05DB \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E0\u05D7\u05D4', '\u05E1\u05D4"\u05DB \u05DE\u05D7\u05D9\u05E8'),
    rate: colIndex(H, "\u05E9\u05E2\u05E8 \u05D7\u05DC\u05D9\u05E4\u05D9\u05DF"),
    po: colIndex(H, "\u05D4\u05D6\u05DE\u05E0\u05EA \u05E8\u05DB\u05E9"),
    pod: colIndex(H, "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D4\u05D6\u05DE\u05E0\u05D4"),
    pos: colIndex(H, "\u05EA\u05D0\u05E8\u05D9\u05DA \u05E9\u05DC\u05D9\u05D7\u05D4"),
    dc: colIndex(H, "\u05D7\u05D9\u05D5\u05D1/\u05D6\u05DB\u05D5\u05D9"),
    pk: colIndex(H, "\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u05D1\u05D0\u05E8\u05D9\u05D6\u05D4"),
    pu: colIndex(H, "\u05D9\u05D7\u05D9\u05D3\u05EA \u05E8\u05DB\u05E9")
  };
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const s = String(r[c.s] ?? "").trim();
    if (!s) continue;
    const d = toIsoDate(r[c.d]);
    if (!d) continue;
    const k = String(r[c.k] ?? "").trim(), n = String(r[c.n] ?? "").trim();
    const sign = c.dc !== -1 && String(r[c.dc]).trim() === "C" ? -1 : 1;
    const cur = normCurrency(r[c.cur]);
    const rate = c.rate !== -1 ? num(r[c.rate]) || 1 : 1;
    out.push({
      d,
      inv: String(r[c.inv] ?? ""),
      s,
      k,
      n,
      junk: isJunkSku(k, n),
      q: num(r[c.q]) * sign,
      p: num(r[c.p]),
      cur,
      tot: num(r[c.tot]) * sign,
      rate: cur === "ILS" ? 1 : rate,
      po: c.po !== -1 ? String(r[c.po] ?? "").trim() : "",
      pod: c.pod !== -1 ? toIsoDate(r[c.pod]) : "",
      pos: c.pos !== -1 ? toIsoDate(r[c.pos]) : "",
      ...c.pk !== -1 && num(r[c.pk]) > 1 ? { pk: num(r[c.pk]), pu: c.pu !== -1 ? String(r[c.pu] ?? "").trim() : "" } : {}
    });
  }
  out.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  return out;
};
var parseShipments = (rows) => {
  const hi = findHeaderRow(rows, ["Supplier Name", "Arrival Date"]);
  if (hi === -1) return null;
  const H = rows[hi].map(normHeader);
  const g = (r, ...n) => {
    const i = colIndex(H, ...n);
    return i === -1 ? "" : r[i];
  };
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const sup = String(g(r, "Supplier Name") || "").trim();
    if (!sup) continue;
    const job = String(g(r, "Job Order No") || "").trim();
    const file = String(g(r, "File Number") || "").trim();
    out.push({
      id: job || file || `${sup}-${i}`,
      job,
      file: /^0*$/.test(file) ? "" : file,
      ref: String(g(r, "Customer Reference") || "").trim(),
      sup,
      from: String(g(r, "Load Port") || "").trim(),
      to: String(g(r, "Discharge Port") || "").trim(),
      pickup: toIsoDate(g(r, "Pick Up Date")),
      dep: toIsoDate(g(r, "Departure Date")),
      arr: toIsoDate(g(r, "Arrival Date")),
      mode: String(g(r, "FCL/LCL") || "").trim(),
      qty: num(g(r, "QTY")),
      pkg: String(g(r, "Freight Package Desc") || "").trim(),
      cont: String(g(r, "Containers List") || "").trim(),
      event: String(g(r, "Last Event Desc") || "").trim(),
      transport: String(g(r, "Transport Type") || "").trim()
    });
  }
  return out;
};
var mergeShipmentFile = (prevList = [], parsed = [], today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) => {
  const prev = Object.fromEntries(prevList.map((s) => [s.id, s]));
  const fresh = parsed.map((s) => {
    const old = prev[s.id];
    let change = old?.change || null;
    if (old && old.arr && s.arr && old.arr !== s.arr) change = { from: old.arr, to: s.arr, at: today };
    return { ...s, change, firstSeen: old?.firstSeen || today, lastSeen: today };
  });
  const inFile = new Set(fresh.map((s) => s.id));
  const kept = prevList.filter((s) => !inFile.has(s.id)).map((s) => s.gone ? s : { ...s, gone: today });
  const merged = [...fresh, ...kept];
  const changedToday = merged.filter((s) => s.change && s.change.at === today);
  return { merged, fresh: fresh.length, kept: kept.length, changed: changedToday.length, delayed: changedToday.some((s) => s.change.to > s.change.from) };
};
var shipmentStage = (s, todayIso) => {
  if (s.received) return { idx: 3, label: "\u05D4\u05EA\u05E7\u05D1\u05DC", sub: "received" };
  if (s.src === "manual") {
    const st = MANUAL_SHIP_STEPS.find((x) => x.id === s.mstatus) || MANUAL_SHIP_STEPS[0];
    return { idx: st.idx, label: st.label, sub: `m-${st.id}` };
  }
  const d = s.delivery || {};
  if (d.booked) return { idx: 2, label: "\u05D4\u05D5\u05D1\u05DC\u05D4 \u05EA\u05D5\u05D0\u05DE\u05D4", sub: "booked" };
  if (d.avail) return { idx: 2, label: "\u05D6\u05DE\u05D9\u05DF \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3", sub: "avail" };
  if (!s.dep) return { idx: 0, label: "\u05D1\u05D4\u05DB\u05E0\u05D4", sub: "prep" };
  if (s.dep > todayIso) return { idx: 0, label: "\u05DE\u05DE\u05EA\u05D9\u05DF \u05DC\u05D4\u05E4\u05DC\u05D2\u05D4", sub: "prep" };
  if (!s.arr || s.arr > todayIso) return { idx: 1, label: "\u05D1\u05D3\u05E8\u05DA", sub: "sea" };
  return { idx: 2, label: "\u05D1\u05E0\u05DE\u05DC", sub: "port" };
};
var MANUAL_SHIP_STEPS = [
  { id: "waiting", label: "\u05DE\u05DE\u05EA\u05D9\u05DF \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3 \u05D0\u05E6\u05DC \u05D4\u05E1\u05E4\u05E7", idx: 0 },
  { id: "transit", label: "\u05D1\u05D3\u05E8\u05DA", idx: 1 },
  { id: "landed", label: "\u05E0\u05D7\u05EA \u05D1\u05D0\u05E8\u05E5", idx: 2 },
  { id: "customs", label: "\u05D1\u05E9\u05D7\u05E8\u05D5\u05E8 \u05DE\u05DB\u05E1", idx: 2 },
  { id: "ready", label: "\u05D6\u05DE\u05D9\u05DF \u05DC\u05D0\u05D9\u05E1\u05D5\u05E3 / \u05D1\u05D4\u05D5\u05D1\u05DC\u05D4", idx: 2 }
];
var SHIP_CARRIERS_MANUAL = {
  ups: { label: "UPS", url: (n) => `https://www.ups.com/track?loc=he_IL&tracknum=${encodeURIComponent(n)}` },
  fedex: { label: "FedEx", url: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}` },
  dhl: { label: "DHL", url: (n) => `https://www.dhl.com/il-he/home/tracking/tracking-express.html?submit=1&tracking-id=${encodeURIComponent(n)}` },
  air: { label: "\u05DE\u05D8\u05E2\u05DF \u05D0\u05D5\u05D5\u05D9\u05E8\u05D9", url: (n) => {
    const d = String(n).replace(/\D/g, "");
    return `https://www.track-trace.com/aircargo#${d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3)}` : d}`;
  } },
  other: { label: "\u05D0\u05D7\u05E8", url: null }
};
var manualToShipments = (list = [], today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) => (Array.isArray(list) ? list : []).filter((m) => m && m.id && !m.deleted).map((m) => ({
  id: m.id,
  src: "manual",
  sup: m.sup || "",
  from: m.from || "",
  to: "\u05D9\u05E9\u05E8\u05D0\u05DC",
  dep: m.dep || "",
  arr: m.arr || "",
  mode: m.carrier === "air" ? "\u05DE\u05D8\u05E2\u05DF \u05D0\u05D5\u05D5\u05D9\u05E8\u05D9" : [SHIP_CARRIERS_MANUAL[m.carrier]?.label || "", m.kind === "sea" ? "\u05D9\u05DE\u05D9" : m.kind === "courier" ? "\u05E9\u05DC\u05D9\u05D7\u05D5\u05D9\u05D5\u05EA" : "\u05D0\u05D5\u05D5\u05D9\u05E8\u05D9"].filter(Boolean).join(" \xB7 "),
  transport: m.kind === "sea" ? "Sea" : "Air",
  cont: m.track || "",
  file: "",
  ref: m.note || "",
  qty: m.pcs || null,
  pkg: m.pcs ? "\u05D7\u05D1\u05D9\u05DC\u05D5\u05EA" : "",
  kg: m.kg || null,
  event: (MANUAL_SHIP_STEPS.find((x) => x.id === m.status) || MANUAL_SHIP_STEPS[0]).label,
  change: m.change || null,
  firstSeen: m.created || today,
  lastSeen: today,
  mstatus: m.status || "waiting",
  carrier: m.carrier || "",
  track: m.track || "",
  kind: m.kind || "air",
  history: m.history || [],
  by: m.by || "",
  updated: m.updated || m.created || ""
}));
var manualLate = (s, todayIso) => s.src === "manual" && !s.received && !!s.arr && s.arr < todayIso;
var withShipMarks = (shipments = [], received = {}, delivery = {}) => shipments.map((s) => {
  const r = received[s.id], d = delivery[s.id];
  return r || d ? { ...s, ...r ? { received: r } : {}, ...d ? { delivery: d } : {} } : s;
});
var SHIP_NAME_STOP = /* @__PURE__ */ new Set(["LTD", "LIMITED", "CO", "COMPANY", "CORP", "CORPORATION", "INC", "GMBH", "SPA", "SRL", "SA", "INTERNATIONAL", "TRADE", "TRADING", "INDUSTRY", "INDUSTRIAL", "TECHNOLOGY", "TECH", "INTELLIGENT", "ELECTRIC", "ELECTRONIC", "ELECTRONICS", "MACHINE", "MOTORS", "MOTOR", "SHUTTER", "HARDWARE", "GROUP", "AND", "THE", "CITY", "CHINA", "GUANGDONG", "NINGBO", "ZHEJIANG", "SHANGHAI", "SHENZHEN", "XIAMEN", "JIANGSU", "FUJIAN", "UND", "AUTOMATISMI", "AUTOMATION", "SYSTEMS", "SYSTEM"]);
var matchShipSupplier = (fwdName, candidates) => {
  const words = String(fwdName).toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const keys = /* @__PURE__ */ new Set();
  words.forEach((w, i) => {
    if (w.length >= 4 && !SHIP_NAME_STOP.has(w)) keys.add(w);
    if (i < words.length - 1) {
      const j = w + words[i + 1];
      if (j.length >= 6) keys.add(j);
    }
  });
  if (!keys.size) return null;
  let best = null, bestScore = 0;
  candidates.forEach((cand) => {
    const flat = String(cand).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!flat) return;
    let score = 0;
    keys.forEach((k) => {
      if (flat.includes(k)) score += k.length;
    });
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  });
  return bestScore >= 5 ? best : null;
};
var shipSups = (s) => s.sups || (s.matched ? [s.matched] : []);
var shipExtraSups = (s, extra = {}) => extra.byShip?.[s.id] ?? extra.byFwd?.[s.sup] ?? [];
var withShipSups = (s, extra = {}) => {
  const sups = [...new Set([s.matched, ...shipExtraSups(s, extra)].filter(Boolean))];
  return { ...s, sups };
};
var linkShipmentsToPOs = ({ shipments = [], orders = [], manual = {} }) => {
  const posBySup = {};
  orders.forEach((o) => {
    if (o.poNumber && o.supplier) (posBySup[o.supplier] ||= /* @__PURE__ */ new Set()).add(o.poNumber);
  });
  const active = shipments.filter((s) => shipSups(s).length && s.stage?.idx <= 2);
  const activeBySup = {};
  active.forEach((s) => shipSups(s).forEach((n) => {
    (activeBySup[n] ||= []).push(s);
  }));
  const byShip = {}, howByShip = {};
  shipments.forEach((s) => {
    if (manual[s.id]) {
      byShip[s.id] = manual[s.id].slice();
      howByShip[s.id] = "manual";
      return;
    }
    const sups = shipSups(s);
    const pos = [...new Set(sups.flatMap((n) => [...posBySup[n] || []]))];
    const ref = String(s.ref || "").toUpperCase();
    const inRef = pos.filter((po) => ref && ref.includes(String(po).toUpperCase()));
    if (inRef.length) {
      byShip[s.id] = inRef;
      howByShip[s.id] = "ref";
      return;
    }
    if (s.stage?.idx <= 2 && pos.length === 1 && sups.every((n) => (activeBySup[n] || []).length === 1)) {
      byShip[s.id] = pos;
      howByShip[s.id] = "only";
      return;
    }
    byShip[s.id] = [];
    howByShip[s.id] = null;
  });
  const shipByPo = {};
  shipments.forEach((s) => (byShip[s.id] || []).forEach((po) => {
    const cur = shipByPo[po];
    if (!cur || s.arr && (!cur.arr || s.arr < cur.arr)) shipByPo[po] = s;
  }));
  return { byShip, howByShip, shipByPo };
};
var byDateDesc = (a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0;
var mergeLinesSince = (prev, fresh, since) => (since ? [...fresh, ...(prev || []).filter((l) => l.d < since)] : [...fresh]).sort(byDateDesc);
var applyInventory = (prev, parsed, { replaceStock = false, today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) } = {}) => {
  const ns = replaceStock ? {} : { ...prev.stock || {} }, nc = { ...prev.cost || {} }, nm = { ...prev.minStock || {} }, nsup = { ...prev.supplier || {} }, nmoq = { ...prev.moq || {} }, ncur = { ...prev.currency || {} }, nnames = { ...prev.names || {} }, nhist = { ...prev.costHistory || {} };
  parsed.forEach((item) => {
    const k = item.sku || item.name;
    if (item.name && item.name !== k) nnames[k] = item.name;
    if (item.quantity !== null) ns[k] = item.quantity;
    if (item.cost !== null) {
      const cur = item.currency || ncur[k] || "ILS";
      const hist = nhist[k] ? [...nhist[k]] : [];
      const last = hist[hist.length - 1];
      if (!last || Math.abs(last.c - item.cost) > 1e-9 || last.cur !== cur) {
        if (last && last.d === today) hist[hist.length - 1] = { d: today, c: item.cost, cur };
        else hist.push({ d: today, c: item.cost, cur });
        nhist[k] = hist.slice(-24);
      }
      nc[k] = item.cost;
    }
    if (item.minStock !== null) nm[k] = item.minStock;
    if (item.supplier) nsup[k] = item.supplier;
    if (item.moq !== null) nmoq[k] = item.moq;
    if (item.currency) ncur[k] = item.currency;
  });
  const stats = {
    total: parsed.length,
    withQty: parsed.filter((p) => p.quantity !== null).length,
    withCost: parsed.filter((p) => p.cost !== null).length,
    withMinStock: parsed.filter((p) => p.minStock !== null).length,
    withSupplier: parsed.filter((p) => p.supplier).length
  };
  return { stock: ns, cost: nc, minStock: nm, supplier: nsup, moq: nmoq, currency: ncur, names: nnames, costHistory: nhist, stats };
};
var applyOpenOrders = ({ prevOrders = [], parsed, receiptLog = [], draftQty = {}, today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) }) => {
  const idOf = (o) => `${o.poNumber || ""}|${o.productKey || o.productName || ""}`;
  const newIds = new Set(parsed.map(idOf));
  const SENT = /* @__PURE__ */ new Set(["\u05E0\u05E9\u05DC\u05D7\u05D4", "\u05D0\u05D5\u05E9\u05E8\u05D4"]);
  const vanished = prevOrders.filter((o) => o.fromPriority && o.poNumber && !newIds.has(idOf(o)) && (!o.poStatus || SENT.has(o.poStatus)));
  const nextLog = vanished.length ? [...receiptLog, ...vanished.map((o) => ({
    supplier: o.supplier || "",
    productKey: o.productKey || o.productName,
    poNumber: o.poNumber,
    orderDate: o.orderDate || "",
    expectedDate: o.expectedDate || "",
    receivedDate: today,
    qty: o.orderedQty || 0,
    estimated: true
  }))].slice(-2e3) : receiptLog;
  const orderedKeys = new Set(parsed.map((o) => o.productKey));
  let nextDraft = draftQty;
  if (Object.keys(draftQty).some((k) => orderedKeys.has(k))) {
    nextDraft = { ...draftQty };
    orderedKeys.forEach((k) => delete nextDraft[k]);
  }
  return { orders: [...prevOrders.filter((o) => !o.fromPriority), ...parsed], receiptLog: nextLog, draftQty: nextDraft, vanished: vanished.length };
};
var quantile = (sorted, q) => {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};
var supplierLeadTimes = ({ purchaseLines = [], poMeta = {}, transitBySupplier = {}, sinceIso = null }) => {
  const by = {};
  const seen = /* @__PURE__ */ new Set();
  purchaseLines.forEach((l) => {
    if (!l.po || !(l.q > 0) || sinceIso && l.d < sinceIso) return;
    const k = l.po + "|" + l.inv;
    if (seen.has(k)) return;
    seen.add(k);
    const m = poMeta[l.po];
    const sent = m && m.sent || l.pos || "";
    const start = sent || m && m.created || l.pod;
    if (!start) return;
    const days = (Date.parse(l.d) - Date.parse(start)) / 864e5;
    if (!(days >= 0 && days < 400)) return;
    (by[l.s] ||= []).push({ days, fromSent: !!sent, d: l.d, po: l.po });
  });
  const out = {};
  Object.entries(by).forEach(([sup, arr]) => {
    const v = arr.map((x) => x.days).sort((a, b) => a - b);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    const std = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
    const tr = (transitBySupplier[sup] || []).slice().sort((a, b) => a - b);
    const transit = tr.length ? Math.round(quantile(tr, 0.5)) : 0;
    const median3 = Math.round(quantile(v, 0.5));
    out[sup] = {
      n: v.length,
      median: median3,
      p80: Math.round(quantile(v, 0.8)),
      std: Math.round(std),
      transit,
      total: median3 + transit,
      sentShare: arr.filter((x) => x.fromSent).length / arr.length,
      samples: arr.sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 12)
    };
  });
  return out;
};
var saleLineId = (l) => `${l.inv}|${l.k}|${l.q}|${l.d}`;
var detectOutliers = (lines, { sinceIso = null, factor = 4, minQty = 5, minImpact = 0.2 } = {}) => {
  const bySku = {};
  lines.forEach((l) => {
    if (!l.x && l.q > 0 && l.k) (bySku[l.k] ||= []).push(l);
  });
  const out = {};
  for (const [k, arr] of Object.entries(bySku)) {
    if (arr.length < 10) continue;
    const qs = arr.map((l) => l.q).sort((a, b) => a - b);
    const med = quantile(qs, 0.5);
    const mad = quantile(qs.map((q) => Math.abs(q - med)).sort((a, b) => a - b), 0.5);
    const T = Math.max(factor * med, med + 5 * mad, minQty);
    const monthQty = {};
    arr.forEach((l) => {
      const m = l.d.slice(0, 7);
      monthQty[m] = (monthQty[m] || 0) + l.q;
    });
    const recent = sinceIso ? arr.filter((l) => l.d >= sinceIso) : arr;
    const recentTotal = recent.reduce((a, l) => a + l.q, 0);
    const big = arr.filter((l) => l.q > T);
    if (!big.length) continue;
    const bigByCust = {};
    big.forEach((l) => {
      bigByCust[l.c] = (bigByCust[l.c] || 0) + 1;
    });
    const list = big.filter((l) => bigByCust[l.c] < 3 && l.q >= 0.5 * monthQty[l.d.slice(0, 7)] && (!sinceIso || l.d >= sinceIso) && recentTotal > 0 && (l.q - T) / recentTotal >= minImpact).map((l) => ({ id: saleLineId(l), d: l.d, c: l.c, q: l.q, inv: l.inv, cap: Math.max(1, Math.round(T)), monthQty: monthQty[l.d.slice(0, 7)] })).sort((a, b) => a.d < b.d ? 1 : -1);
    if (list.length) out[k] = { threshold: Math.round(T), median: med, lines: list };
  }
  return out;
};
var purchasePriceHistory = (purchaseLines = []) => {
  const by = {};
  purchaseLines.forEach((l) => {
    if (l.junk || !l.k || !(l.q > 0) || !(l.p > 0)) return;
    (by[l.k] ||= []).push({ d: l.d, s: l.s, n: l.n, p: l.p, cur: l.cur || "ILS", rate: l.rate || 1, ils: l.p * (l.rate || 1), q: l.q, inv: l.inv, po: l.po || "" });
  });
  Object.values(by).forEach((a) => a.sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  return by;
};
var wMedian = (pts) => {
  const a = pts.slice().sort((x, y) => x.p - y.p);
  const tot = a.reduce((s, x) => s + (x.q || 1), 0);
  let acc = 0;
  for (const x of a) {
    acc += x.q || 1;
    if (acc >= tot / 2) return x.p;
  }
  return a.length ? a[a.length - 1].p : null;
};
var priceCheck = (hist, { now = Date.now(), poPrice = {}, catalog = {}, names = {} } = {}) => {
  const iso2 = (ms) => new Date(ms).toISOString().slice(0, 10);
  const y1 = iso2(now - 365 * 864e5);
  const out = {};
  Object.entries(hist).forEach(([k, pts]) => {
    if (!pts.length) return;
    const last = pts[pts.length - 1];
    if (/^\s*(משלוח|הובלה|שילוח|עמלה|דמי)/.test(last.n || "")) return;
    const same = pts.filter((x) => x.s === last.s && x.cur === last.cur);
    const prev = [...same].reverse().find((x) => x.inv !== last.inv && x.d <= last.d && x !== last) || null;
    const yr = same.filter((x) => x.d >= y1);
    const base = yr.filter((x) => x !== last);
    const med = base.length >= 2 ? wMedian(base) : null;
    const ps = yr.map((x) => x.p);
    const qtys = base.map((x) => x.q).sort((a, b) => a - b);
    const medQ = qtys.length ? qtys[Math.floor(qtys.length / 2)] : null;
    const allYr = pts.filter((x) => x.d >= y1);
    const spend12 = allYr.reduce((a, x) => a + x.ils * x.q, 0), qty12 = allYr.reduce((a, x) => a + x.q, 0);
    const bySup = {};
    allYr.forEach((x) => {
      if (x.s !== last.s) bySup[x.s] = x;
    });
    const others = Object.values(bySup).map((x) => ({ s: x.s, d: x.d, p: x.p, cur: x.cur, ils: x.ils })).sort((a, b) => a.ils - b.ils);
    const r = {
      k,
      name: names[k] || last.n || k,
      last,
      prev,
      med,
      min: ps.length ? Math.min(...ps) : last.p,
      max: ps.length ? Math.max(...ps) : last.p,
      n12: yr.length,
      nAll: pts.length,
      spend12,
      qty12,
      others,
      reasons: [],
      verdict: "ok",
      score: 0
    };
    r.vsPrev = prev ? (last.p / prev.p - 1) * 100 : null;
    r.vsMed = med ? (last.p / med - 1) * 100 : null;
    r.ilsVsPrev = prev && last.cur !== "ILS" ? (last.ils / prev.ils - 1) * 100 : null;
    const smallBuy = medQ && last.q < medQ / 2;
    const add = (lvl, text, score) => {
      r.reasons.push({ lvl, text });
      r.score += score;
      if (lvl === "high") r.verdict = "high";
      else if (r.verdict === "ok") r.verdict = "check";
    };
    const f = (v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`;
    if (r.vsMed != null && r.vsMed >= 10) add(smallBuy ? "check" : "high", `\u05D4\u05DE\u05D7\u05D9\u05E8 \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF ${f(r.vsMed)} \u05DE\u05E2\u05DC \u05D4\u05DE\u05D7\u05D9\u05E8 \u05D4\u05E8\u05D2\u05D9\u05DC (\u05D7\u05E6\u05D9\u05D5\u05DF 12 \u05D7\u05F3)${smallBuy ? ` \u2014 \u05D0\u05D1\u05DC \u05E0\u05E7\u05E0\u05EA\u05D4 \u05DB\u05DE\u05D5\u05EA \u05E7\u05D8\u05E0\u05D4 \u05DE\u05D4\u05E8\u05D2\u05D9\u05DC (${last.q} \u05DE\u05D5\u05DC ~${medQ})` : ""}`, r.vsMed);
    else if (r.vsPrev != null && r.vsPrev >= 10) add(smallBuy ? "check" : "high", `\u05E2\u05DC\u05D4 ${f(r.vsPrev)} \u05DE\u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05D4\u05E7\u05D5\u05D3\u05DE\u05EA`, r.vsPrev);
    else if (r.vsPrev != null && r.vsPrev >= 5) add("check", `\u05E2\u05DC\u05D4 ${f(r.vsPrev)} \u05DE\u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05D4\u05E7\u05D5\u05D3\u05DE\u05EA`, r.vsPrev);
    if (r.ilsVsPrev != null && r.vsPrev != null && Math.abs(r.vsPrev) < 3 && r.ilsVsPrev >= 5) add("check", `\u05DE\u05D7\u05D9\u05E8 \u05D4\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D4\u05E9\u05EA\u05E0\u05D4, \u05D0\u05D1\u05DC \u05D1\u05E9\u05E7\u05DC\u05D9\u05DD \u05D9\u05E7\u05E8 \u05D1-${f(r.ilsVsPrev)} \u05D1\u05D2\u05DC\u05DC \u05D4\u05E9\u05E2\u05E8`, r.ilsVsPrev / 2);
    const cheaper = others.find((o) => o.ils < last.ils * 0.9);
    if (cheaper) add("check", `\u05E1\u05E4\u05E7 \u05D0\u05D7\u05E8 \u05D6\u05D5\u05DC \u05D1-${Math.round((1 - cheaper.ils / last.ils) * 100)}% (\u05D1\u05E9\u05E7\u05DC\u05D9\u05DD) \u2014 ${cheaper.s}, ${cheaper.d.split("-").reverse().join(".")}`, 8);
    const po = poPrice[k];
    if (po && po.cur === last.cur && po.p > 0) {
      r.poP = po;
      r.poVsLast = (po.p / last.p - 1) * 100;
      if (r.poVsLast >= 5) add(r.poVsLast >= 10 ? "high" : "check", `\u05D1\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D4\u05E4\u05EA\u05D5\u05D7\u05D4 ${po.po} \u05D4\u05DE\u05D7\u05D9\u05E8 ${f(r.poVsLast)} \u05DE\u05E2\u05DC \u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4`, r.poVsLast);
    }
    const cat = catalog[k];
    if (cat && cat.p > 0 && cat.cur === last.cur) {
      r.catP = cat;
      r.catVsLast = (cat.p / last.p - 1) * 100;
      if (Math.abs(r.catVsLast) >= 10) add("check", `\u05D4\u05DE\u05D7\u05D9\u05E8 \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05E4\u05E8\u05D9\u05D8 (${cat.p}) \u05E9\u05D5\u05E0\u05D4 \u05D1-${f(-r.catVsLast)} \u05DE\u05D4\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4 \u2014 \u05DB\u05D3\u05D0\u05D9 \u05DC\u05E2\u05D3\u05DB\u05DF`, 3);
    }
    if (r.vsMed != null && r.vsMed <= -10) r.reasons.push({ lvl: "good", text: `\u05D4\u05DE\u05D7\u05D9\u05E8 \u05D4\u05D0\u05D7\u05E8\u05D5\u05DF ${f(r.vsMed)} \u05DE\u05EA\u05D7\u05EA \u05DC\u05E8\u05D2\u05D9\u05DC` });
    out[k] = r;
  });
  return out;
};
var priceIncreases = (hist, { sinceIso, minPct = 5 } = {}) => {
  const out = [];
  Object.entries(hist).forEach(([k, pts]) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i], prev = [...pts.slice(0, i)].reverse().find((x) => x.s === a.s && x.cur === a.cur && x.d < a.d);
      if (!prev || sinceIso && a.d < sinceIso) continue;
      const pct = (a.p / prev.p - 1) * 100;
      if (pct >= minPct) out.push({ k, s: a.s, d: a.d, prevD: prev.d, p: a.p, prevP: prev.p, cur: a.cur, pct, ilsPct: (a.ils / prev.ils - 1) * 100, q: a.q, inv: a.inv });
    }
  });
  return out.sort((x, y) => x.d < y.d ? 1 : -1);
};
var inactiveSkusOf = (itemsExtra = {}) => {
  const s = /* @__PURE__ */ new Set();
  for (const [k, x] of Object.entries(itemsExtra || {})) if (x && x.inactive) s.add(k);
  return s;
};
var productStartDates = ({ itemsExtra = {}, purchaseLines = [] } = {}) => {
  const out = {};
  let firstAny = null;
  const firstBuy = {};
  purchaseLines.forEach((l) => {
    if (!l.d) return;
    if (!firstAny || l.d < firstAny) firstAny = l.d;
    if (l.k && l.q > 0 && (!firstBuy[l.k] || l.d < firstBuy[l.k])) firstBuy[l.k] = l.d;
  });
  Object.entries(itemsExtra).forEach(([k, ex]) => {
    if (ex?.created) out[k] = ex.created;
  });
  if (firstAny) Object.entries(firstBuy).forEach(([k, d]) => {
    if (!out[k] && Date.parse(d) - Date.parse(firstAny) > 60 * 864e5) out[k] = d;
  });
  return out;
};
var stockTimelines = ({ stockHistory, currentStock = {}, salesLines = [], purchaseLines = [], skus, fromIso, toIso, startBy = {} }) => {
  const want = new Set(skus);
  const mv = {};
  salesLines.forEach((l) => {
    if (!l.x && want.has(l.k) && l.d >= fromIso && l.d <= toIso) {
      const m = mv[l.k] ||= {};
      m[l.d] = (m[l.d] || 0) - l.q;
    }
  });
  purchaseLines.forEach((l) => {
    if (!l.junk && want.has(l.k) && l.d >= fromIso && l.d <= toIso) {
      const m = mv[l.k] ||= {};
      m[l.d] = (m[l.d] || 0) + l.q;
    }
  });
  const snaps = {};
  const cum = {};
  (stockHistory?.days || []).slice().sort((a, b) => a.d < b.d ? -1 : 1).forEach((day) => {
    Object.assign(cum, day.s);
    want.forEach((k) => {
      if (k in cum) (snaps[k] ||= {})[day.d] = cum[k];
    });
  });
  const days = [];
  for (let t = Date.parse(toIso); t >= Date.parse(fromIso); t -= 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const out = {};
  want.forEach((k) => {
    const sn = snaps[k] || {}, m = mv[k] || {};
    let q = currentStock[k] ?? null;
    if (q == null && !Object.keys(sn).length) return;
    const series = [];
    let src = "calc";
    const start = startBy[k] || "";
    for (const d of days) {
      if (start && d < start) break;
      if (sn[d] != null) {
        q = sn[d];
        src = "snap";
      } else if (q == null) continue;
      series.push({ d, q: Math.max(0, Math.round(q * 100) / 100), src, neg: q < 0 });
      q = q - (m[d] || 0);
      if (sn[d] == null) src = "calc";
    }
    out[k] = series.reverse();
  });
  return out;
};
var stockoutSummary = (timelines) => {
  const out = {};
  Object.entries(timelines).forEach(([k, s]) => {
    let outDays = 0;
    const byMonth = {};
    s.forEach((x) => {
      const m = x.d.slice(0, 7);
      const b = byMonth[m] ||= { days: 0, out: 0 };
      b.days++;
      if (x.q <= 0 && !x.neg) {
        b.out++;
        outDays++;
      }
    });
    const monthsOut = Object.entries(byMonth).filter(([, b]) => b.out >= b.days / 2).map(([m]) => m);
    out[k] = { outDays, days: s.length, monthsOut, estimated: s.some((x) => x.src === "calc") };
  });
  return out;
};
var CORR_DAYS = 10;
var creditKinds = (lines = []) => {
  const pos = /* @__PURE__ */ new Map(), out = /* @__PURE__ */ new WeakMap(), used = /* @__PURE__ */ new Set();
  const keyOf = (l) => `${l.k}|${l.cid || l.c || ""}`;
  lines.forEach((l) => {
    if (!l.x && l.k && l.q > 0) {
      const k = keyOf(l);
      if (!pos.has(k)) pos.set(k, []);
      pos.get(k).push(l);
    }
  });
  const credits = lines.filter((l) => !l.x && l.k && l.q < 0).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  credits.forEach((c) => {
    const cands = pos.get(keyOf(c));
    if (!cands) return;
    const t = Date.parse(c.d);
    const same = (p) => !used.has(p) && p.inv !== c.inv && Math.abs(p.q + c.q) < 1e-9;
    const orig = cands.find((p) => same(p) && p.d <= c.d && (t - Date.parse(p.d)) / 864e5 <= 180);
    const re = orig && cands.find((p) => same(p) && p !== orig && p.d >= c.d && (Date.parse(p.d) - t) / 864e5 <= CORR_DAYS && (p.d > orig.d || String(p.inv) > String(orig.inv)));
    if (re) {
      used.add(re);
      used.add(orig);
      out.set(c, { kind: "correction", reissue: re, original: orig });
    }
  });
  return out;
};
var returnsAnalysis = (lines = [], { fromIso, toIso, prevFromIso, prevToIso = null } = {}) => {
  const inWin = (d) => d >= fromIso && d <= toIso;
  const prod = {}, cust = {}, inv = {}, months = {};
  let sold = 0, goods = 0, money = 0, prevGoods = 0, prevMoney = 0, prevSold = 0;
  const corrPending = [];
  const kinds = creditKinds(lines.filter((l) => l.d >= (prevFromIso || fromIso)));
  lines.forEach((l) => {
    const isPrev = prevFromIso && l.d >= prevFromIso && (prevToIso ? l.d <= prevToIso : l.d < fromIso);
    if (!inWin(l.d) && !isPrev) return;
    const corr = kinds.get(l);
    if (corr) {
      if (!isPrev) {
        sold -= -(l.v || 0);
        const p = prod[l.k];
        if (p) {
          p.soldQ += l.q;
          p.soldV += l.v;
        } else corrPending.push(l);
      } else prevSold -= -(l.v || 0);
      return;
    }
    const goodsRet = !l.x && l.q < 0, moneyCr = l.x && l.v < 0;
    if (isPrev) {
      if (l.v > 0) prevSold += l.v;
      if (goodsRet) prevGoods += -l.v;
      if (moneyCr) prevMoney += -l.v;
      return;
    }
    if (l.v > 0) sold += l.v;
    if (!l.x && l.k) {
      const p = prod[l.k] ||= { k: l.k, n: l.n, soldQ: 0, soldV: 0, retQ: 0, retV: 0, cust: {} };
      if (l.q > 0) {
        p.soldQ += l.q;
        p.soldV += l.v;
        if (!p.n) p.n = l.n;
      }
      if (l.q < 0) {
        p.retQ += -l.q;
        p.retV += -l.v;
        p.cust[l.c] = (p.cust[l.c] || 0) + -l.q;
      }
    }
    const c = cust[l.c] ||= { c: l.c, soldV: 0, goodsV: 0, moneyV: 0, invs: /* @__PURE__ */ new Set() };
    if (l.v > 0) c.soldV += l.v;
    if (goodsRet || moneyCr) {
      if (goodsRet) {
        goods += -l.v;
        c.goodsV += -l.v;
      } else {
        money += -l.v;
        c.moneyV += -l.v;
      }
      c.invs.add(l.inv);
      const iv = inv[l.inv] ||= { inv: l.inv, d: l.d, c: l.c, goodsV: 0, moneyV: 0, items: [] };
      if (goodsRet) {
        iv.goodsV += -l.v;
        iv.items.push({ k: l.k, n: l.n, q: -l.q });
      } else iv.moneyV += -l.v;
      const m = l.d.slice(0, 7);
      months[m] ||= { m, goods: 0, money: 0 };
      months[m][goodsRet ? "goods" : "money"] += -l.v;
    }
  });
  corrPending.forEach((l) => {
    const p = prod[l.k];
    if (p) {
      p.soldQ += l.q;
      p.soldV += l.v;
    }
  });
  const products = Object.values(prod).filter((p) => p.retQ > 0).map((p) => ({
    ...p,
    rate: p.soldQ > 0 ? p.retQ / p.soldQ * 100 : null,
    topCust: Object.entries(p.cust).sort((a, b) => b[1] - a[1])[0]?.[0] || ""
  })).sort((a, b) => b.retV - a.retV);
  const customers = Object.values(cust).filter((c) => c.goodsV || c.moneyV).map((c) => ({
    c: c.c,
    soldV: c.soldV,
    goodsV: c.goodsV,
    moneyV: c.moneyV,
    total: c.goodsV + c.moneyV,
    share: c.soldV > 0 ? (c.goodsV + c.moneyV) / c.soldV * 100 : null,
    n: c.invs.size
  })).sort((a, b) => b.total - a.total);
  const invoices = Object.values(inv).map((i) => ({ ...i, total: i.goodsV + i.moneyV, kind: i.goodsV && i.moneyV ? "both" : i.goodsV ? "goods" : "money" })).sort((a, b) => a.d < b.d ? 1 : -1);
  return { sold, goods, money, prevSold, prevGoods, prevMoney, products, customers, invoices, months: Object.values(months).sort((a, b) => a.m < b.m ? -1 : 1) };
};

// src/core/priorityPull.js
var SYNC_FORMS = ["LOGPART", "PORDERS", "AINVOICES", "CINVOICES", "EINVOICES", "YINVOICES", "CUSTOMERS"];
var SALES_FORMS = ["AINVOICES", "CINVOICES", "EINVOICES"];
var OPTIONAL_SALES = { CINVOICES: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05E8\u05DB\u05D6\u05D5\u05EA", EINVOICES: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05E1 \u05E7\u05D1\u05DC\u05D4" };
var FULL_MONTHS = 24;
var SYNC_MONTH_OPTIONS = [24, 36, 48, 60];
var syncMonthsOf = (v) => SYNC_MONTH_OPTIONS.includes(Number(v)) ? Number(v) : FULL_MONTHS;
var OVERLAP_DAYS = 45;
var entityFields = (xml, type) => {
  const m = xml.match(new RegExp(`<EntityType Name="${type}"[^>]*>([\\s\\S]*?)</EntityType>`));
  if (!m) return null;
  const body = m[1];
  const fields = [...body.matchAll(/<Property Name="([^"]+)" Type="([^"]+)"/g)].map((x) => x[1]);
  const nav = [...body.matchAll(/<NavigationProperty Name="([^"]+)" Type="([^"]+)"/g)].map((x) => ({ name: x[1], type: x[2].replace(/^Collection\(/, "").replace(/\)$/, "").split(".").pop() || "" }));
  return { fields, nav };
};
var describeFromMetadata = (xml, form) => {
  const top = entityFields(xml, form);
  if (!top) return null;
  const subforms = {};
  for (const n of top.nav) subforms[n.name] = entityFields(xml, n.type)?.fields || [];
  return { fields: top.fields, subforms };
};
var pick = (fields, candidates) => candidates.find((c) => fields.includes(c)) || null;
var MissingFieldError = class extends Error {
};
var need = (fields, candidates, what, form) => {
  const f = pick(fields, candidates);
  if (!f) throw new MissingFieldError(`\u05D1\u05D8\u05D5\u05E4\u05E1 ${form} \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05E9\u05D3\u05D4 \u05DC"${what}". \u05E9\u05D3\u05D5\u05EA \u05E7\u05D9\u05D9\u05DE\u05D9\u05DD: ${fields.join(", ")}`);
  return f;
};
var subformOf = (desc, test, form) => {
  const name = Object.keys(desc.subforms || {}).find(test);
  if (!name) throw new MissingFieldError(`\u05D1\u05D8\u05D5\u05E4\u05E1 ${form} \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05EA\u05EA-\u05D8\u05D5\u05E4\u05E1 \u05DE\u05EA\u05D0\u05D9\u05DD. \u05EA\u05EA\u05D9-\u05D8\u05E4\u05E1\u05D9\u05DD: ${Object.keys(desc.subforms || {}).join(", ") || "(\u05D0\u05D9\u05DF)"}`);
  return { name, fields: desc.subforms[name] };
};
var sel = (...names) => [...new Set(names.filter(Boolean))].join(",");
var dmy = (v) => {
  const s = String(v || "");
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};
var iso = (v) => {
  const m = String(v || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : "";
};
var numv = (v) => {
  const n = typeof v === "number" ? v : parseFloat(v);
  return isNaN(n) ? 0 : n;
};
var describe = (forms, form) => {
  const d = forms?.[form];
  if (!d) throw new MissingFieldError(`form ${form} not in field list`);
  if (d.error) throw new Error(d.error);
  return d;
};
var isoDaysAgo = (days, now = Date.now()) => new Date(now - days * 864e5).toISOString().slice(0, 10);
var monthWindows = (sinceIso, now = Date.now()) => {
  const out = [];
  let a = /* @__PURE__ */ new Date(sinceIso.slice(0, 10) + "T00:00:00Z");
  const end = new Date(now + 864e5);
  while (a < end) {
    const b = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1));
    out.push([a.toISOString().slice(0, 10) + "T00:00:00Z", (b < end ? b : end).toISOString().slice(0, 10) + "T00:00:00Z"]);
    a = b;
  }
  return out;
};
var F = {
  part: ["PARTNAME"],
  partDes: ["PARTDES", "PDES"],
  status: ["STATDES"],
  invFlag: ["INVFLAG"],
  supName: ["SUPDES", "CDES", "SUPNAME"],
  buyPrice: ["LASTPRICE", "PURPRICE", "BUYPRICE", "LPRICE", "COST", "PRICE"],
  buyCur: ["PURCODE", "LASTCODE", "CODE", "CURRENCY"],
  minStock: ["MINQUANT", "INVMIN", "MINBAL", "MINSTOCK"],
  moq: ["MINPURQUANT", "MINORDQUANT", "PURMINQUANT"],
  balance: ["BALANCE", "TBALANCE", "QUANT", "TQUANT"],
  ordName: ["ORDNAME"],
  ordDate: ["CURDATE", "ORDDATE"],
  lineBalance: ["TBALANCE", "BALANCE", "QBALANCE", "RTQUANT"],
  lineDue: ["REQDATE", "DUEDATE", "SUPDATE"],
  linePrice: ["PRICE", "IPRICE"],
  lineTotal: ["QPRICE", "IVPRICE", "TOTPRICE"],
  quant: ["TQUANT", "QUANT"],
  // Units: QUANT = quantity in stock units, TQUANT = in the document's unit (TUNITNAME) — e.g. 5 packs = 50 units.
  // Everything here is kept in stock units (what the stock balance and the sales use); the pack size is remembered.
  invQuant: ["QUANT"],
  txQuant: ["TQUANT"],
  txUnit: ["TUNITNAME"],
  invUnit: ["UNITNAME"],
  buyUnit: ["PUNITNAME"],
  conv: ["CONV"],
  ivNum: ["IVNUM"],
  ivDate: ["IVDATE", "CURDATE"],
  custNum: ["CUSTNAME"],
  custName: ["CDES", "CUSTDES"],
  supInvName: ["CDES", "SUPDES", "SUPNAME"],
  cur: ["CODE", "ICODE"],
  lineCur: ["ICODE", "CODE"],
  rate: ["EXCH", "IEXCH", "EXCHANGE"],
  debit: ["DEBIT"],
  family: ["FAMILYDES"],
  familyCode: ["FAMILYNAME"],
  partType: ["TYPE"],
  avgCost: ["COST"],
  listPrice: ["BASEPLPRICE"],
  lastSale: ["SALETRANSDATE"],
  lastBuy: ["PURTRANSDATE"],
  created: ["CREATEDDATE"],
  final: ["FINAL"],
  docStatus: ["STATDES"],
  hdrGross: ["QPRICE"],
  hdrNet: ["DISPRICE"],
  lineExch: ["EXCH"]
};
var finalFilter = (f) => pick(f, F.final) ? ` and ${pick(f, F.final)} eq 'Y'` : "";
var isCancelled = (r, f) => {
  const st = pick(f, F.docStatus);
  return !!(st && /מבוטל/.test(String(r[st] || "")));
};
async function pullItems(forms, query) {
  const d = describe(forms, "LOGPART");
  const f = d.fields;
  const sku = need(f, F.part, '\u05DE\u05E7"\u05D8', "LOGPART"), des = need(f, F.partDes, "\u05EA\u05D0\u05D5\u05E8", "LOGPART");
  const st = pick(f, F.status), inv = pick(f, F.invFlag), sup = pick(f, F.supName), price = pick(f, F.buyPrice), cur = pick(f, F.buyCur), min = pick(f, F.minStock), moq = pick(f, F.moq);
  const fam = pick(f, F.family), famCode = pick(f, F.familyCode), typ = pick(f, F.partType), avg = pick(f, F.avgCost), list = pick(f, F.listPrice), lastSale = pick(f, F.lastSale), lastBuy = pick(f, F.lastBuy), created = pick(f, F.created);
  const unitF = pick(f, F.invUnit), buyUnitF = pick(f, F.buyUnit), convF = pick(f, F.conv);
  const bcF = pick(f, ["BARCODE"]);
  const balSub = Object.keys(d.subforms || {}).find((n) => /BAL/.test(n));
  const balField = balSub ? pick(d.subforms[balSub], F.balance) : null;
  const rows = await query("LOGPART", {
    select: sel(sku, des, st, inv, sup, price, cur, min, moq, fam, famCode, typ, avg, list, lastSale, lastBuy, created, unitF, buyUnitF, convF, bcF),
    expand: balSub && balField ? `${balSub}($select=${balField})` : ""
  });
  const out = [], extra = {};
  for (const r of rows) {
    if (st && r[st] && r[st] !== "\u05E4\u05E2\u05D9\u05DC") {
      if (!r[sku]) continue;
      const bal2 = balSub && balField && (!inv || !r[inv] || r[inv] === "Y") ? (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) : 0;
      extra[r[sku]] = {
        inactive: true,
        status: String(r[st]),
        name: r[des] || "",
        fam: fam ? r[fam] || "" : "",
        famCode: famCode ? r[famCode] || "" : "",
        lastSale: lastSale ? iso(r[lastSale]) : "",
        lastBuy: lastBuy ? iso(r[lastBuy]) : "",
        ...bal2 ? { bal: bal2, cost: price ? numv(r[price]) || null : null, cur: cur ? r[cur] || "" : "" } : {}
      };
      continue;
    }
    extra[r[sku]] = {
      fam: fam ? r[fam] || "" : "",
      famCode: famCode ? r[famCode] || "" : "",
      type: typ ? r[typ] || "" : "",
      avgCost: avg ? numv(r[avg]) || null : null,
      listPrice: list ? numv(r[list]) || null : null,
      lastSale: lastSale ? iso(r[lastSale]) : "",
      lastBuy: lastBuy ? iso(r[lastBuy]) : "",
      created: created ? iso(r[created]) : "",
      ...unitF && r[unitF] ? { unit: r[unitF] } : {},
      ...buyUnitF && r[buyUnitF] ? { buyUnit: r[buyUnitF] } : {},
      ...convF && numv(r[convF]) > 0 && numv(r[convF]) !== 1 ? { conv: numv(r[convF]) } : {},
      ...bcF && r[bcF] ? { barcode: String(r[bcF]).trim() } : {}
    };
    if (inv && r[inv] && r[inv] !== "Y") continue;
    const bal = balSub && balField ? (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) : null;
    out.push({
      '\u05DE\u05E7"\u05D8': r[sku],
      "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8": r[des],
      "\u05D9\u05EA\u05E8\u05D4": bal ?? 0,
      "\u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4 \u05D0\u05D7\u05E8\u05D5\u05DF": price ? r[price] ?? "" : "",
      "\u05DE\u05D8\u05D1\u05E2": cur ? r[cur] ?? "" : "",
      "\u05DB\u05DE\u05D5\u05EA \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DC\u05DE\u05DC\u05D0\u05D9": min ? r[min] ?? "" : "",
      "\u05DB\u05DE\u05D5\u05EA \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05DC\u05D4\u05D6\u05DE\u05E0\u05D4": moq ? r[moq] ?? "" : "",
      "\u05E9\u05DD \u05E1\u05E4\u05E7": sup ? r[sup] ?? "" : ""
    });
  }
  return {
    rows: out,
    extra,
    hasBalances: !!(balSub && balField),
    hasCost: !!price,
    notes: balSub && balField ? [] : [`\u05D9\u05EA\u05E8\u05D5\u05EA \u05DE\u05DC\u05D0\u05D9: \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05EA\u05EA-\u05D8\u05D5\u05E4\u05E1 \u05D9\u05EA\u05E8\u05D5\u05EA \u05D1-LOGPART \u2014 \u05D4\u05DB\u05DE\u05D5\u05D9\u05D5\u05EA \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5`]
  };
}
async function pullStock(forms, query) {
  const d = describe(forms, "LOGPART");
  const f = d.fields;
  const sku = need(f, F.part, '\u05DE\u05E7"\u05D8', "LOGPART"), des = need(f, F.partDes, "\u05EA\u05D0\u05D5\u05E8", "LOGPART");
  const st = pick(f, F.status), inv = pick(f, F.invFlag);
  const balSub = Object.keys(d.subforms || {}).find((n) => /BAL/.test(n));
  const balField = balSub ? pick(d.subforms[balSub], F.balance) : null;
  if (!balSub || !balField) return { rows: [], hasBalances: false, notes: ["\u05D9\u05EA\u05E8\u05D5\u05EA \u05DE\u05DC\u05D0\u05D9: \u05DC\u05D0 \u05E0\u05DE\u05E6\u05D0 \u05EA\u05EA-\u05D8\u05D5\u05E4\u05E1 \u05D9\u05EA\u05E8\u05D5\u05EA \u05D1-LOGPART \u2014 \u05D4\u05DB\u05DE\u05D5\u05D9\u05D5\u05EA \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5"] };
  const opts = { select: sel(sku, des, st, inv), expand: `${balSub}($select=${balField})` };
  let rows;
  try {
    rows = await query("LOGPART", { ...opts, filter: st ? `${st} eq '\u05E4\u05E2\u05D9\u05DC'` : "" });
  } catch (e) {
    if (!st || /limit exceeded/i.test(e?.message || "")) throw e;
    rows = await query("LOGPART", opts);
  }
  const out = [];
  for (const r of rows) {
    if (!r[sku] || st && r[st] && r[st] !== "\u05E4\u05E2\u05D9\u05DC" || inv && r[inv] && r[inv] !== "Y") continue;
    out.push({ '\u05DE\u05E7"\u05D8': r[sku], "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8": r[des], "\u05D9\u05EA\u05E8\u05D4": (r[balSub] || []).reduce((s, b) => s + numv(b[balField]), 0) });
  }
  return { rows: out, hasBalances: true, notes: [] };
}
async function pullCustomers(forms, query, { since = null, priceLists = false } = {}) {
  const d = describe(forms, "CUSTOMERS");
  const f = d.fields;
  const num2 = need(f, ["CUSTNAME"], "\u05DE\u05E1. \u05DC\u05E7\u05D5\u05D7", "CUSTOMERS"), name = need(f, ["CUSTDES"], "\u05E9\u05DD \u05DC\u05E7\u05D5\u05D7", "CUSTOMERS");
  const cols = {
    status: pick(f, ["STATDES"]),
    created: pick(f, ["CREATEDDATE"]),
    city: pick(f, ["STATEA", "STATE"]),
    agent: pick(f, ["AGENTNAME"]),
    pay: pick(f, ["PAYDES"]),
    type: pick(f, ["CTYPENAME"]),
    zone: pick(f, ["ZONEDES"]),
    credit: pick(f, ["MAX_CREDIT"]),
    phone: pick(f, ["PHONE"]),
    email: pick(f, ["EMAIL"])
  };
  if (since && !cols.created) return { customers: {}, partial: true, skipped: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05D7\u05D3\u05E9\u05D9\u05DD: \u05D0\u05D9\u05DF \u05E9\u05D3\u05D4 \u05EA\u05D0\u05E8\u05D9\u05DA \u05E4\u05EA\u05D9\u05D7\u05D4 \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1 \u05DC\u05E7\u05D5\u05D7 \u2014 \u05DE\u05EA\u05E2\u05D3\u05DB\u05E0\u05D9\u05DD \u05E8\u05E7 \u05D1\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05D4\u05E9\u05D1\u05D5\u05E2\u05D9" };
  const plSub = priceLists ? Object.keys(d.subforms || {}).find((n) => /^CUSTPLIST/.test(n)) : null;
  const plField = plSub && (d.subforms[plSub] || []).includes("PLNAME") ? "PLNAME" : null;
  const rows = await query("CUSTOMERS", {
    select: sel(num2, name, ...Object.values(cols)),
    filter: since ? `${cols.created} ge ${since}T00:00:00Z` : "",
    expand: plSub && plField ? `${plSub}($select=${plField})` : ""
  });
  const out = {}, map = {};
  for (const r of rows) {
    const c = { num: r[num2], name: r[name] };
    for (const [k, fld] of Object.entries(cols)) if (fld) c[k] = k === "created" ? iso(r[fld]) : k === "credit" ? numv(r[fld]) || null : r[fld] || "";
    out[r[num2]] = c;
    if (plSub && plField) (r[plSub] || []).forEach((p) => {
      if (p[plField]) (map[p[plField]] ||= []).push(r[name] || r[num2]);
    });
  }
  return { customers: out, partial: !!since, ...plSub && plField ? { priceLists: map } : {} };
}
var poShape = (forms) => {
  const d = describe(forms, "PORDERS");
  const f = d.fields;
  const ord = need(f, F.ordName, "\u05DE\u05E1\u05E4\u05E8 \u05D4\u05D6\u05DE\u05E0\u05D4", "PORDERS"), date = need(f, F.ordDate, "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D4\u05D6\u05DE\u05E0\u05D4", "PORDERS");
  const sup = pick(f, F.supName), st = pick(f, F.status);
  const it = subformOf(d, (n) => /ITEMS/.test(n), "PORDERS");
  const sku = need(it.fields, F.part, '\u05DE\u05E7"\u05D8', it.name), des = pick(it.fields, F.partDes);
  const bal = need(it.fields, F.lineBalance, "\u05D9\u05EA\u05E8\u05D4 \u05DC\u05D0\u05E1\u05E4\u05E7\u05D4", it.name);
  const due = pick(it.fields, F.lineDue), price = pick(it.fields, F.linePrice);
  const qInv = pick(it.fields, F.invQuant), qTx = pick(it.fields, F.txQuant), txUnit = pick(it.fields, F.txUnit);
  const logSub = Object.keys(d.subforms || {}).find((n) => /^DOCTODOLISTLOG/.test(n));
  const logFields = logSub ? d.subforms[logSub] : [];
  const log = logSub && logFields.includes("UDATE") && logFields.includes("STATDES") ? logSub : null;
  return { ord, date, sup, st, it, sku, des, bal, due, price, log, qInv, qTx, txUnit };
};
var poMetaOf = (r, s) => {
  const hist = s.log ? (r[s.log] || []).filter((x) => x.UDATE).sort((a, b) => a.UDATE < b.UDATE ? -1 : 1) : [];
  const sentEntry = hist.find((x) => x.STATDES === "\u05E0\u05E9\u05DC\u05D7\u05D4") || hist.find((x) => x.STATDES && !/טיוטא|מבוטל|מחכה/.test(x.STATDES));
  const dues = {};
  if (s.due) for (const l of r[s.it.name] || []) {
    const d = iso(l[s.due]);
    if (l[s.sku] && d && (!dues[l[s.sku]] || d > dues[l[s.sku]])) dues[l[s.sku]] = d;
  }
  const m = { created: iso(r[s.date]), sent: sentEntry ? iso(sentEntry.UDATE) : "", status: s.st ? r[s.st] || "" : "", sup: s.sup ? r[s.sup] || "" : "" };
  if (s.due) m.dues = dues;
  return m;
};
async function pullOpenPOs(forms, query) {
  const s = poShape(forms);
  const filter = s.st ? `(${s.st} eq '\u05E0\u05E9\u05DC\u05D7\u05D4' or ${s.st} eq '\u05D0\u05D5\u05E9\u05E8\u05D4')` : "";
  const rows = await query("PORDERS", {
    select: sel(s.ord, s.date, s.sup, s.st),
    filter,
    orderby: s.ord,
    expand: [`${s.it.name}($select=${sel(s.sku, s.des, s.bal, s.due, s.price, s.qInv, s.qTx, s.txUnit)})`, s.log ? `${s.log}($select=UDATE,STATDES)` : ""].filter(Boolean).join(",")
  });
  const lines = [], meta = {};
  for (const r of rows) {
    const m = poMetaOf(r, s);
    meta[r[s.ord]] = m;
    for (const l of r[s.it.name] || []) {
      const qb = numv(l[s.bal]);
      if (qb <= 0) continue;
      const inv = s.qInv ? numv(l[s.qInv]) : 0, tx = s.qTx ? numv(l[s.qTx]) : 0;
      const pack = inv > 0 && tx > 0 && Math.abs(inv / tx - 1) > 1e-6 ? inv / tx : 1;
      const q = Math.round(qb * pack * 1e3) / 1e3;
      lines.push({
        "\u05D4\u05D6\u05DE\u05E0\u05D4": r[s.ord],
        '\u05DE\u05E7"\u05D8': l[s.sku],
        "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8": s.des ? l[s.des] : "",
        "\u05D9\u05EA\u05E8\u05D4 \u05DC\u05D0\u05E1\u05E4\u05E7\u05D4": q,
        "\u05E9\u05D5\u05D5\u05D9 \u05D9\u05EA\u05E8\u05D4": s.price ? qb * numv(l[s.price]) : "",
        "\u05EA. \u05D4\u05D6\u05DE\u05E0\u05D4": dmy(r[s.date]),
        "\u05EA. \u05D0\u05E1\u05E4\u05E7\u05D4": s.due ? dmy(l[s.due]) : "",
        "\u05E9\u05DD \u05E1\u05E4\u05E7": s.sup ? r[s.sup] : "",
        "\u05E1\u05D8\u05D8\u05D5\u05E1 \u05D4\u05D6\u05DE\u05E0\u05D4": m.status,
        "\u05EA. \u05E9\u05DC\u05D9\u05D7\u05D4": m.sent ? dmy(m.sent) : "",
        // same columns on every line (the parser reads the column order from the first line)
        "\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u05D1\u05D0\u05E8\u05D9\u05D6\u05D4": pack !== 1 ? Math.round(pack * 1e3) / 1e3 : "",
        "\u05D9\u05D7\u05D9\u05D3\u05EA \u05E8\u05DB\u05E9": pack !== 1 && s.txUnit ? l[s.txUnit] || "" : ""
      });
    }
  }
  return { lines, meta };
}
async function pullPoWindow(forms, query, [a, b]) {
  const s = poShape(forms);
  const rows = await query("PORDERS", {
    select: sel(s.ord, s.date, s.sup, s.st),
    filter: `${s.date} ge ${a} and ${s.date} lt ${b}`,
    orderby: s.ord,
    expand: [s.due ? `${s.it.name}($select=${sel(s.sku, s.due)})` : "", s.log ? `${s.log}($select=UDATE,STATDES)` : ""].filter(Boolean).join(",")
  });
  const meta = {};
  for (const r of rows) meta[r[s.ord]] = poMetaOf(r, s);
  return { meta };
}
var SALES_HEADERS = ["\u05EA\u05D0\u05E8\u05D9\u05DA", "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", "\u05DE\u05E1. \u05DC\u05E7\u05D5\u05D7", "\u05E9\u05DD \u05DC\u05E7\u05D5\u05D7", '\u05DE\u05E7"\u05D8', "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05DB\u05DE\u05D5\u05EA", '\u05E1\u05D4"\u05DB \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E0\u05D7\u05D4', "\u05D4\u05D6\u05DE\u05E0\u05D4"];
async function pullSalesWindow(forms, query, form, [a, b]) {
  const d = describe(forms, form);
  const f = d.fields;
  const iv = need(f, F.ivNum, "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", form), date = need(f, F.ivDate, "\u05EA\u05D0\u05E8\u05D9\u05DA", form);
  const cn = pick(f, F.custNum), cd = pick(f, F.custName);
  const st = pick(f, F.docStatus), gross = pick(f, F.hdrGross), net = pick(f, F.hdrNet);
  const it = subformOf(d, (n) => /ITEMS/.test(n), form);
  const sku = need(it.fields, F.part, '\u05DE\u05E7"\u05D8', it.name), des = pick(it.fields, F.partDes);
  const q = pick(it.fields, F.invQuant) || need(it.fields, F.quant, "\u05DB\u05DE\u05D5\u05EA", it.name), tot = pick(it.fields, F.lineTotal), ord = pick(it.fields, F.ordName);
  const exch = pick(it.fields, F.lineExch);
  const rows = await query(form, {
    select: sel(iv, date, cn, cd, st, gross, net),
    filter: `${date} ge ${a} and ${date} lt ${b}${finalFilter(f)}`,
    orderby: iv,
    expand: `${it.name}($select=${sel(sku, des, q, tot, ord, exch)})`
  });
  const out = [];
  for (const r of rows) {
    if (isCancelled(r, f)) continue;
    const g = gross ? numv(r[gross]) : 0, n = net ? numv(r[net]) : 0;
    const factor = g && n && Math.abs(n / g - 1) < 0.5 ? n / g : 1;
    for (const l of r[it.name] || []) {
      const rate = exch ? numv(l[exch]) || 1 : 1;
      const v = tot ? Math.round(numv(l[tot]) * rate * factor * 100) / 100 : 0;
      out.push([dmy(r[date]), r[iv], cn ? r[cn] : "", cd ? r[cd] : "", l[sku], des ? l[des] : "", numv(l[q]), v, ord ? l[ord] || "" : ""]);
    }
  }
  return { rows: out };
}
var PURCH_HEADERS = ["\u05EA\u05D0\u05E8\u05D9\u05DA", "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", "\u05E9\u05DD \u05E1\u05E4\u05E7", '\u05DE\u05E7"\u05D8', "\u05EA\u05D0\u05D5\u05E8 \u05DE\u05D5\u05E6\u05E8", "\u05DB\u05DE\u05D5\u05EA", "\u05DE\u05D7\u05D9\u05E8 \u05DC\u05D9\u05D7\u05D9\u05D3\u05D4", "\u05DE\u05D8\u05D1\u05E2 \u05E9\u05D5\u05E8\u05D4", '\u05E1\u05D4"\u05DB \u05D0\u05D7\u05E8\u05D9 \u05D4\u05E0\u05D7\u05D4', "\u05E9\u05E2\u05E8 \u05D7\u05DC\u05D9\u05E4\u05D9\u05DF", "\u05D4\u05D6\u05DE\u05E0\u05EA \u05E8\u05DB\u05E9", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05D7\u05D9\u05D5\u05D1/\u05D6\u05DB\u05D5\u05D9", "\u05EA\u05D0\u05E8\u05D9\u05DA \u05E9\u05DC\u05D9\u05D7\u05D4", "\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u05D1\u05D0\u05E8\u05D9\u05D6\u05D4", "\u05D9\u05D7\u05D9\u05D3\u05EA \u05E8\u05DB\u05E9"];
async function pullPurchaseWindow(forms, query, [a, b]) {
  const form = "YINVOICES";
  const d = describe(forms, form);
  const f = d.fields;
  const iv = need(f, F.ivNum, "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", form), date = need(f, F.ivDate, "\u05EA\u05D0\u05E8\u05D9\u05DA", form), sup = need(f, F.supInvName, "\u05E9\u05DD \u05E1\u05E4\u05E7", form);
  const cur = pick(f, F.cur), rate = pick(f, F.rate), deb = pick(f, F.debit), st = pick(f, F.docStatus);
  const it = subformOf(d, (n) => /ITEMS/.test(n), form);
  const sku = need(it.fields, F.part, '\u05DE\u05E7"\u05D8', it.name), des = pick(it.fields, F.partDes);
  const q = need(it.fields, F.quant, "\u05DB\u05DE\u05D5\u05EA", it.name), price = pick(it.fields, F.linePrice), tot = pick(it.fields, F.lineTotal);
  const lcur = pick(it.fields, F.lineCur), ord = pick(it.fields, F.ordName);
  const qInv = pick(it.fields, F.invQuant), qTx = pick(it.fields, F.txQuant), txUnit = pick(it.fields, F.txUnit);
  const lexch = pick(it.fields, F.lineExch);
  const rows = await query(form, {
    select: sel(iv, date, sup, cur, rate, deb, st),
    filter: `${date} ge ${a} and ${date} lt ${b}${finalFilter(f)}`,
    orderby: iv,
    expand: `${it.name}($select=${sel(sku, des, q, price, tot, lcur, ord, qInv, qTx, txUnit, lexch)})`
  });
  const out = [];
  for (const r of rows) {
    if (isCancelled(r, f)) continue;
    for (const l of r[it.name] || []) {
      const txq = numv(l[q]), invq = qInv ? numv(l[qInv]) : 0;
      const pack = invq && txq && Math.abs(invq / txq - 1) > 1e-6 ? invq / txq : 1;
      const qty = pack !== 1 ? invq : txq;
      const unitPrice = price ? numv(l[price]) / pack : 0;
      out.push([
        dmy(r[date]),
        r[iv],
        r[sup],
        l[sku],
        des ? l[des] : "",
        qty,
        Math.round(unitPrice * 1e4) / 1e4,
        lcur && l[lcur] || (cur ? r[cur] : "") || "",
        tot ? numv(l[tot]) : 0,
        lexch && numv(l[lexch]) || (rate ? numv(r[rate]) || "" : ""),
        ord ? l[ord] || "" : "",
        "",
        deb ? r[deb] || "" : "",
        "",
        pack !== 1 ? Math.round(pack * 1e3) / 1e3 : "",
        pack !== 1 && txUnit ? l[txUnit] || "" : ""
      ]);
    }
  }
  return { rows: out };
}
var CANCEL_DAYS = 365;
async function pullCancelled(forms, query, since) {
  const ivs = [], notes = [];
  for (const form of SALES_FORMS) {
    let d;
    try {
      d = describe(forms, form);
    } catch (e) {
      if (OPTIONAL_SALES[form]) continue;
      throw e;
    }
    const f = d.fields;
    const iv = need(f, F.ivNum, "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA", form), date = need(f, F.ivDate, "\u05EA\u05D0\u05E8\u05D9\u05DA", form), st = pick(f, F.docStatus);
    if (!st) {
      notes.push(`${form}: \u05D0\u05D9\u05DF \u05E9\u05D3\u05D4 \u05E1\u05D8\u05D8\u05D5\u05E1 \u2014 \u05D1\u05D9\u05D8\u05D5\u05DC\u05D9\u05DD \u05DC\u05D0 \u05E0\u05D1\u05D3\u05E7\u05D5`);
      continue;
    }
    try {
      const rows = await query(form, { select: sel(iv), filter: `${date} ge ${since}T00:00:00Z and ${st} eq '\u05DE\u05D1\u05D5\u05D8\u05DC\u05EA'`, orderby: iv });
      rows.forEach((r) => {
        if (r[iv]) ivs.push(String(r[iv]));
      });
    } catch (e) {
      if (OPTIONAL_SALES[form] && NOT_OPEN.test(e.message || "")) continue;
      throw e;
    }
  }
  return { ivs, since, notes };
}
var planSteps = ({ since = {}, poFull = false, now = Date.now(), months = FULL_MONTHS }) => {
  const full = isoDaysAgo(Math.round(syncMonthsOf(months) * 30.5), now);
  const sSince = since.salesLines || full, pSince = since.purchaseLines || full;
  const steps = [{ id: "items" }, { id: "customers" }, { id: "po-open" }];
  for (const w of monthWindows(poFull ? full : pSince, now)) steps.push({ id: `po:${w[0].slice(0, 10)}`, w });
  for (const form of SALES_FORMS) for (const w of monthWindows(sSince, now)) steps.push({ id: `sales:${form}:${w[0].slice(0, 10)}`, form, w });
  for (const w of monthWindows(pSince, now)) steps.push({ id: `purch:${w[0].slice(0, 10)}`, w });
  return { steps, sSince, pSince };
};
var SYNC_PARTS = {
  stock: { label: "\u05DE\u05DC\u05D0\u05D9", desc: "\u05D9\u05EA\u05E8\u05D5\u05EA \u05DE\u05DC\u05D0\u05D9 \u05E9\u05DC \u05D4\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD \u05D4\u05E4\u05E2\u05D9\u05DC\u05D9\u05DD", est: 2500 },
  items: { label: "\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9 \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD", desc: "\u05E1\u05E4\u05E7, \u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4, \u05DE\u05E9\u05E4\u05D7\u05D4, \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD \u05D5\u05D9\u05D7\u05D9\u05D3\u05D5\u05EA \u2014 \u05DB\u05D5\u05DC\u05DC \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC\u05D9\u05DD (\u05DE\u05E2\u05D3\u05DB\u05DF \u05D2\u05DD \u05D0\u05EA \u05D4\u05DE\u05DC\u05D0\u05D9)", est: 4500 },
  customers: { label: "\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05D5\u05DE\u05D7\u05D9\u05E8\u05D5\u05E0\u05D9\u05DD", desc: "\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9 \u05D4\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA, \u05D5\u05D0\u05D9\u05D6\u05D4 \u05DC\u05E7\u05D5\u05D7 \u05DE\u05E9\u05D5\u05D9\u05DA \u05DC\u05D0\u05D9\u05D6\u05D4 \u05DE\u05D7\u05D9\u05E8\u05D5\u05DF", est: 5e3 },
  poOpen: { label: "\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E8\u05DB\u05E9 \u05E4\u05EA\u05D5\u05D7\u05D5\u05EA", desc: "\u05DE\u05D4 \u05D4\u05D5\u05D6\u05DE\u05DF \u05DE\u05E1\u05E4\u05E7\u05D9\u05DD \u05D5\u05E2\u05D5\u05D3 \u05DC\u05D0 \u05D4\u05D2\u05D9\u05E2", est: 500 },
  sales: { label: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05DB\u05D9\u05E8\u05D4", desc: "\u05DE\u05D4 \u05E0\u05DE\u05DB\u05E8, \u05DC\u05DE\u05D9 \u05D5\u05DE\u05EA\u05D9", windowed: true, perDay: 160 },
  purch: { label: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E1\u05E4\u05E7 \u05D5\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E8\u05DB\u05E9", desc: "\u05E7\u05E0\u05D9\u05D5\u05EA, \u05DE\u05D7\u05D9\u05E8\u05D9 \u05E7\u05E0\u05D9\u05D4, \u05D5\u05EA\u05D0\u05E8\u05D9\u05DB\u05D9 \u05E9\u05DC\u05D9\u05D7\u05D4 \u05D5\u05D0\u05E1\u05E4\u05E7\u05D4 \u05E9\u05DC \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA", windowed: true, perDay: 20 },
  cancelled: { label: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E9\u05D1\u05D5\u05D8\u05DC\u05D5", desc: "\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05DB\u05D9\u05E8\u05D4 \u05E9\u05D1\u05D5\u05D8\u05DC\u05D5 \u05D1\u05E9\u05E0\u05D4 \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4 (\u05D2\u05DD \u05D0\u05D7\u05E8\u05D9 \u05E9\u05E0\u05DE\u05E9\u05DB\u05D5) \u2014 \u05D9\u05D5\u05E8\u05D3\u05D5\u05EA \u05DE\u05D4\u05D0\u05EA\u05E8. \u05E8\u05E5 \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05EA \u05E4\u05E2\u05DD \u05D1\u05D7\u05D5\u05D3\u05E9", est: 700 }
};
var PART_IDS = Object.keys(SYNC_PARTS);
var QUICK_PARTS = { stock: true, poOpen: true, sales: 3, purch: 3 };
var NIGHTLY_PARTS = { ...QUICK_PARTS, newCustomers: 7 };
var WEEKLY_PARTS = { items: true, customers: true, poOpen: true, sales: OVERLAP_DAYS, purch: OVERLAP_DAYS };
var MONTHLY_PARTS = { ...WEEKLY_PARTS, cancelled: true };
var MAX_GAP_DAYS = 120;
var partOfStep = (id) => id === "items" ? "items" : id === "stock" ? "stock" : id.startsWith("customers") ? "customers" : id === "po-open" ? "poOpen" : id === "cancelled" ? "cancelled" : id.startsWith("sales:") ? "sales" : id.startsWith("purch:") || id.startsWith("po:") ? "purch" : "other";
var planParts = ({ parts = {}, through = {}, has = {}, months = FULL_MONTHS, poFull = false, now = Date.now() }) => {
  const fullStart = isoDaysAgo(Math.round(syncMonthsOf(months) * 30.5), now);
  const steps = [];
  if (parts.items) steps.push({ id: "items" });
  else if (parts.stock) steps.push({ id: "stock" });
  if (parts.customers) steps.push({ id: "customers" });
  else if (parts.newCustomers) steps.push({ id: "customers-new", since: isoDaysAgo(Number(parts.newCustomers) || 7, now) });
  if (parts.poOpen) steps.push({ id: "po-open" });
  if (parts.cancelled) steps.push({ id: "cancelled", since: isoDaysAgo(CANCEL_DAYS, now) });
  const since = {}, gaps = {};
  const sinceOf = (want, slot, dataset) => {
    if (want === "full" || !has[dataset] || !through[slot]) return null;
    let d = isoDaysAgo(Math.max(1, Number(want) || 3), now);
    const t = /* @__PURE__ */ new Date(through[slot] + "T00:00:00Z");
    t.setUTCDate(t.getUTCDate() - 1);
    const fromThrough = t.toISOString().slice(0, 10);
    if (fromThrough < d) {
      d = fromThrough;
      gaps[slot] = fromThrough;
    }
    if (d < isoDaysAgo(MAX_GAP_DAYS, now)) d = isoDaysAgo(MAX_GAP_DAYS, now);
    return d < fullStart ? null : d;
  };
  let sSince = null, pSince = null;
  if (parts.sales) {
    since.salesLines = sinceOf(parts.sales, "salesLines", "procSalesLines");
    sSince = since.salesLines || fullStart;
    for (const form of SALES_FORMS) for (const w of monthWindows(sSince, now)) steps.push({ id: `sales:${form}:${w[0].slice(0, 10)}`, form, w });
  }
  if (parts.purch) {
    since.purchaseLines = sinceOf(parts.purch, "purchaseLines", "procPurchaseLines");
    pSince = since.purchaseLines || fullStart;
    for (const w of monthWindows(poFull ? fullStart : pSince, now)) steps.push({ id: `po:${w[0].slice(0, 10)}`, w });
    for (const w of monthWindows(pSince, now)) steps.push({ id: `purch:${w[0].slice(0, 10)}`, w });
  }
  return { steps, since, sSince, pSince, gaps };
};
var NOT_OPEN = /not open|לא פתוח|לא ניתן להפעיל API|not in \$metadata|not in field list/i;
async function runStep(step, { forms, query }) {
  if (step.id === "items") return pullItems(forms, query);
  if (step.id === "stock") return pullStock(forms, query);
  if (step.id === "customers") return pullCustomers(forms, query, { priceLists: true });
  if (step.id === "customers-new") return pullCustomers(forms, query, { since: step.since });
  if (step.id === "po-open") return pullOpenPOs(forms, query);
  if (step.id === "cancelled") return pullCancelled(forms, query, step.since);
  if (step.id.startsWith("po:")) return pullPoWindow(forms, query, step.w);
  if (step.id.startsWith("purch:")) return pullPurchaseWindow(forms, query, step.w);
  if (step.id.startsWith("sales:")) {
    try {
      return await pullSalesWindow(forms, query, step.form, step.w);
    } catch (e) {
      if (OPTIONAL_SALES[step.form] && NOT_OPEN.test(e.message || "")) return { rows: [], skipped: `${OPTIONAL_SALES[step.form]} (${step.form}) \u05DC\u05D0 \u05E4\u05EA\u05D5\u05D7\u05D5\u05EA \u05DC-API \u05D1-Priority \u2014 \u05D4\u05DF \u05DC\u05D0 \u05E0\u05DB\u05DC\u05DC\u05D5\u05EA \u05D1\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA.` };
      throw e;
    }
  }
  throw new Error(`unknown step ${step.id}`);
}
var stockSnapshot = (prevHist, stock, today) => {
  const hist = prevHist && prevHist.days ? prevHist : { days: [] };
  const last = {};
  (hist.days || []).filter((dd) => dd.d !== today).forEach((day) => Object.assign(last, day.s));
  const changes = {};
  Object.entries(stock).forEach(([k, q]) => {
    if (last[k] !== q) changes[k] = q;
  });
  Object.keys(last).forEach((k) => {
    if (!(k in stock) && last[k] !== 0) changes[k] = 0;
  });
  const days = (hist.days || []).filter((dd) => dd.d !== today);
  days.push({ d: today, s: changes, full: !days.length });
  return { days };
};
function finalizeSync({ prev, payloads, failed = {}, since = {}, sSince, pSince, now = Date.now(), months = FULL_MONTHS }) {
  const A = prev.appState || {}, D = prev.datasets || {};
  const today = new Date(now).toISOString().slice(0, 10);
  const stamp = today.split("-").reverse().join("-");
  const outState = {}, outSets = {}, log = [];
  const ids = Object.keys(payloads);
  const anyFailed = (prefix) => Object.keys(failed).some((k) => k === prefix || k.startsWith(prefix));
  const filesMeta = { ...A.procFilesMeta || {} };
  const through = { ...A.prioritySyncThrough || {} };
  const poMeta = { ...D.procPoMeta || {} };
  ids.filter((k) => k.startsWith("po:")).forEach((k) => Object.assign(poMeta, payloads[k].meta || {}));
  if (payloads["po-open"]) Object.assign(poMeta, payloads["po-open"].meta || {});
  outSets.procPoMeta = poMeta;
  const poSteps = ids.filter((k) => k.startsWith("po:"));
  if (poSteps.length && !anyFailed("po:") && poSteps.some((k) => Object.values(payloads[k].meta || {}).some((m) => m.dues))) outState.procPoDues = 1;
  const it = payloads.items;
  if (it) {
    const parsed = parseInventoryFile(it.rows);
    const nx = applyInventory(
      {
        stock: A.procurementStock,
        cost: A.procurementCost,
        minStock: A.procurementMinStock,
        supplier: A.procurementSupplier,
        moq: A.procurementMOQ,
        currency: A.procurementCurrency,
        names: A.procurementNames,
        costHistory: A.procurementCostHistory
      },
      parsed,
      { replaceStock: it.hasBalances, today }
    );
    Object.assign(outState, {
      procurementStock: nx.stock,
      procurementCost: nx.cost,
      procurementMinStock: nx.minStock,
      procurementSupplier: nx.supplier,
      procurementMOQ: nx.moq,
      procurementCurrency: nx.currency,
      procurementNames: nx.names,
      procurementCostHistory: nx.costHistory
    });
    const name = `Priority \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD ${stamp}.xlsx`;
    const slots = { ...A.procurementInvSlots || {} };
    slots.product = { name, ...nx.stats, importedAt: now };
    slots.masterCard = { name, total: parsed.length, withQty: 0, withCost: 0, withMinStock: 0, withSupplier: 0, importedAt: now };
    outState.procurementInvSlots = slots;
    outState.inventoryFileName = name;
    outSets.procItemsExtra = it.extra;
    if (it.hasBalances) outSets.stockHistory = stockSnapshot(D.stockHistory, nx.stock, today);
    log.push(`\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD: ${parsed.length.toLocaleString()}`);
    (it.notes || []).forEach((n) => log.push(n));
  } else if (failed.items) log.push(`\u05E4\u05E8\u05D9\u05D8\u05D9\u05DD \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5: ${failed.items}`);
  const so = !it && payloads.stock;
  if (so) {
    if (so.hasBalances) {
      const parsed = parseInventoryFile(so.rows);
      const nx = applyInventory({ stock: A.procurementStock, names: A.procurementNames }, parsed, { replaceStock: true, today });
      outState.procurementStock = nx.stock;
      outState.procurementNames = nx.names;
      const slots = { ...A.procurementInvSlots || {} };
      slots.product = { ...slots.product || {}, name: `Priority \u05DE\u05DC\u05D0\u05D9 ${stamp}`, total: parsed.length, withQty: parsed.length, importedAt: now };
      outState.procurementInvSlots = slots;
      outSets.stockHistory = stockSnapshot(D.stockHistory, nx.stock, today);
      log.push(`\u05DE\u05DC\u05D0\u05D9: ${parsed.length.toLocaleString()} \u05E4\u05E8\u05D9\u05D8\u05D9\u05DD`);
    }
    (so.notes || []).forEach((n) => log.push(n));
  } else if (failed.stock) log.push(`\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05DF: ${failed.stock}`);
  if (payloads.customers) {
    outSets.priorityCustomers = payloads.customers.customers;
    log.push(`\u05DB\u05E8\u05D8\u05D9\u05E1\u05D9 \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA: ${Object.keys(payloads.customers.customers).length.toLocaleString()}`);
    if (payloads.customers.priceLists) {
      outSets.custPriceLists = { at: now, map: payloads.customers.priceLists };
      log.push(`\u05DE\u05D7\u05D9\u05E8\u05D5\u05E0\u05D9\u05DD: ${Object.keys(payloads.customers.priceLists).length.toLocaleString()}`);
    }
  } else if (failed.customers) log.push(`\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5: ${failed.customers}`);
  const nc = payloads["customers-new"];
  if (nc) {
    const n = Object.keys(nc.customers || {}).length;
    if (n) {
      outSets.priorityCustomers = { ...D.priorityCustomers || {}, ...nc.customers };
      log.push(`\u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05D7\u05D3\u05E9\u05D9\u05DD: ${n}`);
    }
    if (nc.skipped && !n) log.push(nc.skipped);
  }
  if (payloads["po-open"]) {
    const parsed = parsePriorityOrders(payloads["po-open"].lines);
    const res = applyOpenOrders({ prevOrders: A.openOrders || [], parsed, receiptLog: A.procurementReceiptLog || [], draftQty: A.procurementDraftQty || {}, today });
    outState.openOrders = res.orders;
    if (res.receiptLog !== (A.procurementReceiptLog || [])) outState.procurementReceiptLog = res.receiptLog;
    if (res.draftQty !== (A.procurementDraftQty || {})) outState.procurementDraftQty = res.draftQty;
    const name = `Priority \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E8\u05DB\u05E9 ${stamp}.xlsx`;
    outState.ordersFileName = name;
    filesMeta.openOrders = { name, rows: parsed.length, at: now };
    log.push(`\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E8\u05DB\u05E9 \u05E4\u05EA\u05D5\u05D7\u05D5\u05EA: ${parsed.length.toLocaleString()} \u05E9\u05D5\u05E8\u05D5\u05EA`);
  }
  const salesIds = ids.filter((k) => k.startsWith("sales:"));
  if (salesIds.length && !anyFailed("sales:")) {
    const rows = [];
    const notes = /* @__PURE__ */ new Set();
    salesIds.forEach((k) => {
      rows.push(...payloads[k].rows || []);
      if (payloads[k].skipped) notes.add(payloads[k].skipped);
    });
    notes.forEach((n) => log.push(n));
    const parsed = parseSalesLines([SALES_HEADERS, ...rows]) || [];
    const merged = mergeLinesSince(D.procSalesLines || [], parsed, since.salesLines || null);
    outSets.procSalesLines = merged;
    if (merged.length) filesMeta.salesLines = { name: `Priority \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05DB\u05D9\u05E8\u05D4 ${stamp}.xlsx`, rows: merged.length, from: merged[merged.length - 1].d, to: merged[0].d, at: now };
    through.salesLines = today;
    log.push(`\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05DB\u05D9\u05E8\u05D4: ${parsed.length.toLocaleString()} \u05E9\u05D5\u05E8\u05D5\u05EA ${since.salesLines ? "\u05D7\u05D3\u05E9\u05D5\u05EA/\u05DE\u05E2\u05D5\u05D3\u05DB\u05E0\u05D5\u05EA" : `(${syncMonthsOf(months)} \u05D7\u05D5\u05D3\u05E9\u05D9\u05DD)`}`);
    if (!since.salesLines) outState.prioritySyncMonthsDone = syncMonthsOf(months);
  } else if (anyFailed("sales:")) log.push("\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05DB\u05D9\u05E8\u05D4 \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5 \u2014 \u05D7\u05DC\u05E7 \u05DE\u05D4\u05D7\u05D5\u05D3\u05E9\u05D9\u05DD \u05E0\u05DB\u05E9\u05DC\u05D5. \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05D4\u05E7\u05D5\u05D3\u05DE\u05D9\u05DD \u05E0\u05E9\u05DE\u05E8\u05D5.");
  const purchIds = ids.filter((k) => k.startsWith("purch:"));
  if (purchIds.length && !anyFailed("purch:")) {
    const rows = [];
    purchIds.forEach((k) => rows.push(...payloads[k].rows || []));
    rows.forEach((r) => {
      const m = poMeta[r[10]];
      if (m) {
        r[11] = m.created ? dmy(m.created) : "";
        r[13] = m.sent ? dmy(m.sent) : "";
      }
    });
    const parsed = parsePurchaseLines([PURCH_HEADERS, ...rows]) || [];
    const merged = mergeLinesSince(D.procPurchaseLines || [], parsed, since.purchaseLines || null);
    merged.forEach((l) => {
      if (l.po && !l.pos && poMeta[l.po]?.sent) l.pos = poMeta[l.po].sent;
      if (l.po && !l.pod && poMeta[l.po]?.created) l.pod = poMeta[l.po].created;
    });
    outSets.procPurchaseLines = merged;
    if (merged.length) filesMeta.purchaseLines = { name: `Priority \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E1\u05E4\u05E7 ${stamp}.xlsx`, rows: merged.length, from: merged[merged.length - 1].d, to: merged[0].d, at: now };
    through.purchaseLines = today;
    log.push(`\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E1\u05E4\u05E7: ${parsed.length.toLocaleString()} \u05E9\u05D5\u05E8\u05D5\u05EA`);
  } else if (anyFailed("purch:")) log.push("\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E1\u05E4\u05E7 \u05DC\u05D0 \u05E2\u05D5\u05D3\u05DB\u05E0\u05D5 \u2014 \u05D7\u05DC\u05E7 \u05DE\u05D4\u05D7\u05D5\u05D3\u05E9\u05D9\u05DD \u05E0\u05DB\u05E9\u05DC\u05D5.");
  const cx = payloads.cancelled;
  if (cx && !failed.cancelled) {
    const gone = new Set(cx.ivs || []);
    const base = outSets.procSalesLines || D.procSalesLines;
    if (Array.isArray(base) && gone.size) {
      const kept = base.filter((l) => !gone.has(l.inv));
      const removed = base.length - kept.length;
      if (removed) {
        const invs = [...new Set(base.filter((l) => gone.has(l.inv)).map((l) => l.inv))];
        outSets.procSalesLines = kept;
        log.push(`\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E9\u05D1\u05D5\u05D8\u05DC\u05D5 \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9 \u05D5\u05D4\u05D5\u05E8\u05D3\u05D5 \u05DE\u05D4\u05D0\u05EA\u05E8: ${invs.length} (${removed} \u05E9\u05D5\u05E8\u05D5\u05EA) \u2014 ${invs.slice(0, 8).join(", ")}${invs.length > 8 ? "\u2026" : ""}`);
      } else log.push(`\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E9\u05D1\u05D5\u05D8\u05DC\u05D5: ${gone.size.toLocaleString()} \u05D1\u05E9\u05E0\u05D4 \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4 \u2014 \u05D0\u05E3 \u05D0\u05D7\u05EA \u05DC\u05D0 \u05E0\u05E9\u05D0\u05E8\u05D4 \u05D1\u05D0\u05EA\u05E8`);
    }
    (cx.notes || []).forEach((n) => log.push(n));
  } else if (failed.cancelled) log.push(`\u05D1\u05D3\u05D9\u05E7\u05EA \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E9\u05D1\u05D5\u05D8\u05DC\u05D5 \u05E0\u05DB\u05E9\u05DC\u05D4: ${failed.cancelled}`);
  outState.procFilesMeta = filesMeta;
  outState.prioritySyncThrough = through;
  outState.prioritySyncAt = now;
  return { appState: outState, datasets: outSets, log, sSince, pSince };
}

// src/core/warehouse.js
var gadishBringList = ({ gadish = {}, stock = {}, names = {}, avgDaily = {}, days = 14, targetDays } = {}) => {
  const target = targetDays || Math.max(30, days * 2);
  return Object.entries(gadish).map(([k, g]) => {
    const total = stock[k];
    if (total == null || !(g > 0)) return null;
    const main = total - g, perDay = avgDaily[k] || 0;
    if (perDay <= 0) return main <= 0 ? { k, n: names[k] || "", total, gadish: g, main, perDay: 0, coverDays: 0, qty: Math.min(g, 1) } : null;
    const coverDays = Math.max(0, main) / perDay;
    if (coverDays >= days) return null;
    const qty = Math.min(g, Math.max(1, Math.ceil(target * perDay - Math.max(0, main))));
    return { k, n: names[k] || "", total, gadish: g, main, perDay: Math.round(perDay * 100) / 100, coverDays: Math.round(coverDays), qty };
  }).filter(Boolean).sort((a, b) => a.coverDays - b.coverDays);
};

// src/core/debts.js
var DEBT_BUCKETS = [
  { id: "notDue", label: "\u05E2\u05D5\u05D3 \u05DC\u05D0 \u05D4\u05D2\u05D9\u05E2 \u05DE\u05D5\u05E2\u05D3", min: -Infinity, max: 0 },
  { id: "d30", label: "1\u201330 \u05D9\u05DE\u05D9\u05DD", min: 1, max: 30 },
  { id: "d60", label: "31\u201360", min: 31, max: 60 },
  { id: "d90", label: "61\u201390", min: 61, max: 90 },
  { id: "over90", label: "\u05DE\u05E2\u05DC 90", min: 91, max: Infinity }
];
var DAY = 864e5;
var isoDay = (s) => s ? String(s).slice(0, 10) : "";
var daysBetweenIso = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY);
var bucketOf = (late) => DEBT_BUCKETS.find((b) => late >= b.min && late <= b.max)?.id || "notDue";
var debtAging = (data, { today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), limits = {}, skip = null } = {}) => {
  const customers = [];
  const totals = { bal: 0, overdue: 0, items: 0, buckets: Object.fromEntries(DEBT_BUCKETS.map((b) => [b.id, 0])), overLimit: 0, skipped: { n: 0, bal: 0, overdue: 0 } };
  const byDueMonth = {};
  Object.entries(data?.customers || {}).forEach(([id, c]) => {
    const buckets = Object.fromEntries(DEBT_BUCKETS.map((b) => [b.id, 0]));
    let overdue = 0, maxLate = 0, oldestDue = "", weightedLate = 0;
    const items = (c.items || []).map((it) => {
      const due = isoDay(it.due) || isoDay(it.d);
      const late = due ? daysBetweenIso(due, today) : 0;
      return { ...it, due, d: isoDay(it.d), late };
    }).sort((a, b) => (a.due || "").localeCompare(b.due || ""));
    let credit = -items.reduce((a2, it) => a2 + Math.min(0, Number(it.s) || 0), 0);
    items.forEach((it) => {
      const s0 = Number(it.s) || 0;
      if (s0 <= 0) {
        it.open = 0;
        return;
      }
      const take = Math.min(credit, s0);
      credit -= take;
      it.open = Math.round((s0 - take) * 100) / 100;
    });
    if (credit > 0) buckets.notDue -= credit;
    items.forEach((it) => {
      const s = it.open;
      buckets[bucketOf(it.late)] += s;
      if (it.late > 0 && s > 0) {
        overdue += s;
        weightedLate += s * it.late;
        if (it.late > maxLate) maxLate = it.late;
        if (!oldestDue || it.due < oldestDue) oldestDue = it.due;
      }
      if (s > 0 && !(skip && skip.has(id))) {
        const m = it.late > 0 ? today.slice(0, 7) : (it.due || today).slice(0, 7);
        byDueMonth[m] = (byDueMonth[m] || 0) + s;
      }
    });
    const bal = Number(c.bal) || 0;
    if (overdue > Math.max(0, bal)) overdue = Math.max(0, bal);
    const limit = Number(limits[id]) || 0;
    const row = {
      id,
      name: c.n || id,
      bal,
      ord: Number(c.ord) || 0,
      doc: Number(c.doc) || 0,
      overdue: Math.round(overdue),
      buckets,
      maxLate,
      oldestDue,
      avgLate: overdue > 0 ? Math.round(weightedLate / overdue) : 0,
      items,
      limit,
      overLimit: limit > 0 && bal > limit ? Math.round(bal - limit) : 0
    };
    customers.push(row);
    if (skip && skip.has(id)) {
      row.skipped = true;
      totals.skipped.n++;
      totals.skipped.bal += bal;
      totals.skipped.overdue += overdue;
      return;
    }
    totals.bal += bal;
    totals.overdue += overdue;
    totals.items += items.length;
    DEBT_BUCKETS.forEach((b) => {
      totals.buckets[b.id] += buckets[b.id];
    });
    if (row.overLimit) totals.overLimit++;
  });
  customers.sort((a, b) => b.overdue - a.overdue || b.bal - a.bal);
  const months = Object.keys(byDueMonth).sort().map((m) => ({ m, value: Math.round(byDueMonth[m]) }));
  return { customers, totals: { ...totals, bal: Math.round(totals.bal), overdue: Math.round(totals.overdue) }, months, at: data?.at || null, fullAt: data?.fullAt || null };
};
var debtChanges = (prev = {}, summary = []) => {
  const now = new Set(summary.map((x) => x.id));
  const changed = summary.filter((x) => !prev[x.id] || Math.abs((Number(prev[x.id].bal) || 0) - (Number(x.bal) || 0)) >= 0.5).map((x) => x.id);
  const gone = Object.keys(prev).filter((id) => !now.has(id));
  return { changed, gone };
};
var median = (arr) => {
  if (!arr.length) return null;
  const a = arr.slice().sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};
var payDelaysOf = (payLog = {}) => {
  const byCust = {};
  const all = [];
  Object.entries(payLog).forEach(([id, list]) => {
    const lates = (list || []).filter((x) => x.due && x.paid).map((x) => daysBetweenIso(x.due, x.paid));
    all.push(...lates);
    if (lates.length) byCust[id] = { median: median(lates), n: lates.length };
  });
  return { byCust, global: { median: all.length >= 10 ? median(all) : null, n: all.length } };
};
var expectedCollections = (aging, delays = { byCust: {}, global: {} }, { today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) } = {}) => {
  const months = {};
  const addDays2 = (iso2, n) => new Date(Date.parse(iso2 + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  (aging?.customers || []).forEach((c) => {
    const own = delays.byCust?.[c.id];
    const lag = own && own.n >= 2 ? Math.max(0, own.median) : Math.max(0, delays.global?.median || 0);
    c.items.forEach((it) => {
      if (!(it.open > 0)) return;
      let when = addDays2(it.due || today, lag);
      if (when < today) when = today;
      const m = when.slice(0, 7);
      months[m] = (months[m] || 0) + it.open;
    });
  });
  return Object.keys(months).sort().map((m) => ({ m, value: Math.round(months[m]) }));
};
var paidSince = (prevItems = [], nowItems = [], today) => {
  const now = new Set(nowItems.map((x) => x.iv));
  return prevItems.filter((x) => x.iv && (Number(x.s) || 0) > 0 && !now.has(x.iv)).map((x) => ({ iv: x.iv, due: x.due || x.d || "", paid: today, s: x.s }));
};

// src/core/tasks.js
var shortIls = (v) => {
  const a = Math.abs(v || 0);
  return a >= 1e6 ? `\u20AA${(v / 1e6).toFixed(1)}M` : a >= 1e3 ? `\u20AA${Math.round(v / 1e3)}K` : `\u20AA${Math.round(v || 0)}`;
};
var buildTasks = (d, { done = {}, today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), notes = {} } = {}) => {
  if (!d) return { tasks: [], hidden: 0 };
  const out = [];
  const CUST_TAB = { hold: "debt", collect: "debt", policy: "debt", watch: "marks", vip: "summary" };
  const add = (t) => out.push(t.cust && !t.go ? { ...t, go: { to: "cust", id: t.cust, tab: CUST_TAB[t.kind] || "summary" }, hint: t.hint || `\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05DC\u05E7\u05D5\u05D7${CUST_TAB[t.kind] === "debt" ? " \u2014 \u05D7\u05D5\u05D1 \u05D5\u05D2\u05D1\u05D9\u05D9\u05D4" : CUST_TAB[t.kind] === "marks" ? " \u2014 \u05E1\u05D9\u05DE\u05D5\u05E0\u05D9\u05DD \u05D5\u05DE\u05E2\u05E7\u05D1" : ""}` } : t);
  (d.custEvents || []).forEach((e) => {
    if (e.kind === "policy") add({
      key: `pol:${e.cid}:${e.inv}`,
      kind: "policy",
      value: e.v,
      cust: e.cid,
      title: e.name,
      sub: `${e.policyLabel} \u2014 \u05D9\u05E6\u05D0\u05D4 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA ${e.inv} (${shortIls(e.v)})${e.policy === "cash" ? " \xB7 \u05DC\u05D5\u05D5\u05D3\u05D0 \u05E9\u05D4\u05EA\u05E7\u05D1\u05DC \u05EA\u05E9\u05DC\u05D5\u05DD" : " \xB7 \u05DC\u05D1\u05D3\u05D5\u05E7 \u05DC\u05DE\u05D4"}`
    });
    else add({
      key: `watch:${e.kind}:${e.cid}:${e.inv || e.d}`,
      kind: "watch",
      value: 0,
      cust: e.cid,
      title: e.name,
      sub: e.kind === "buy" ? `\u05E7\u05E0\u05D4 \u2014 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA ${e.inv} (${shortIls(e.v)})` : e.kind === "paid" ? `\u05E9\u05D9\u05DC\u05DD \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA ${e.inv} (${shortIls(e.v)})` : `\u05E2\u05D1\u05E8 \u05D0\u05EA \u05EA\u05E7\u05E8\u05EA \u05D4\u05D0\u05E9\u05E8\u05D0\u05D9 \u05D1-${shortIls(e.v)}`
    });
  });
  (d.vipIssues || []).forEach((c) => add({ key: `vip:${c.cid}:${c.score}`, kind: "vip", value: 0, cust: c.cid, title: c.name, sub: `\u05E6\u05D9\u05D5\u05DF \u05D1\u05E8\u05D9\u05D0\u05D5\u05EA ${c.score} \xB7 ${c.why}` }));
  (d.debts?.holds || []).forEach((c) => add({
    key: `hold:${c.id}`,
    kind: "hold",
    value: c.overdue + c.ord + c.doc,
    cust: c.id,
    title: c.name,
    sub: `\u05D7\u05D5\u05D1 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 ${shortIls(c.overdue)} (${c.maxLate} \u05D9\u05DE\u05D9\u05DD) \xB7 ${[c.ord ? `\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E4\u05EA\u05D5\u05D7\u05D4 ${shortIls(c.ord)}` : "", c.doc ? `\u05EA\u05E2\u05D5\u05D3\u05D5\u05EA \u05DE\u05E9\u05DC\u05D5\u05D7 \u05E9\u05DC\u05D0 \u05D7\u05D5\u05D9\u05D1\u05D5 ${shortIls(c.doc)}` : ""].filter(Boolean).join(" \xB7 ")}`
  }));
  (d.debts?.followDue || []).forEach((c) => add({
    key: `collect:${c.id}`,
    kind: "collect",
    value: c.overdue || c.bal,
    cust: c.id,
    title: c.name,
    sub: `${c.follow < today ? `\u05D4\u05D9\u05D4 \u05D0\u05DE\u05D5\u05E8 \u05DC\u05D7\u05D6\u05D5\u05E8 ${c.follow.slice(8, 10)}/${c.follow.slice(5, 7)} \xB7 ` : "\u05DC\u05D7\u05D6\u05D5\u05E8 \u05D4\u05D9\u05D5\u05DD \xB7 "}${c.note || `\u05D7\u05D5\u05D1 ${shortIls(c.bal)}`}`
  }));
  (d.debts?.chase || []).forEach((c) => add({
    key: `collect:${c.id}`,
    kind: "collect",
    value: c.overdue,
    cust: c.id,
    title: c.name,
    sub: `\u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 ${shortIls(c.overdue)} \xB7 ${c.maxLate} \u05D9\u05DE\u05D9\u05DD \xB7 \u05D0\u05D9\u05DF \u05EA\u05D0\u05E8\u05D9\u05DA \u05DE\u05E2\u05E7\u05D1`
  }));
  (d.toOrder || []).forEach((s) => add({
    key: `order:${s.name}`,
    kind: "order",
    value: s.value || 0,
    view: "schedule",
    go: { to: "vendor", name: s.name },
    hint: `\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05E2\u05DE\u05D5\u05D3 \u05D4\u05E1\u05E4\u05E7 ${s.name} \u2014 \u05DB\u05DE\u05D5\u05D9\u05D5\u05EA \u05DC\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D5\u05D3\u05E3 \u05D4\u05D6\u05DE\u05E0\u05D4`,
    title: s.name,
    sub: `${s.n} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD${s.now ? ` \xB7 ${s.now} \u05D3\u05D7\u05D5\u05E4\u05D9\u05DD` : ""}${s.value ? ` \xB7 \u2248 ${shortIls(s.value)}` : ""}`
  }));
  if (d.toMakeUrgent || d.toMakeNow) add({
    key: "make",
    kind: "make",
    value: 0,
    view: "suppliers",
    go: { to: "vendor", name: "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9" },
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05E8\u05E9\u05D9\u05DE\u05EA \u05D4\u05D9\u05D9\u05E6\u05D5\u05E8 \u05D4\u05E2\u05E6\u05DE\u05D9",
    title: "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9",
    sub: `${d.toMakeUrgent ?? d.toMakeNow} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05D3\u05D7\u05D5\u05E4\u05D9\u05DD \u05DE\u05EA\u05D5\u05DA ${d.toMake}`
  });
  (d.overview?.inTransit || []).filter((x) => x.stageIdx === 2 && !x.delivery?.booked).forEach((x) => add({
    key: `book:${x.id}`,
    kind: "receive",
    value: 0,
    view: "shipments",
    go: { to: "ship", id: x.id },
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05DE\u05E9\u05DC\u05D5\u05D7 \u05D4\u05D6\u05D4",
    title: `\u05DC\u05EA\u05D0\u05DD \u05D4\u05D5\u05D1\u05DC\u05D4 \u2014 ${x.sup || ""}`,
    sub: `${x.cont || x.file || ""} \u05D1\u05E0\u05DE\u05DC`
  }));
  (d.overview?.inTransit || []).filter((x) => x.stageIdx < 2 && x.days != null && x.days <= 7).forEach((x) => add({
    key: `arr:${x.id}`,
    kind: "receive",
    value: 0,
    view: "shipments",
    go: { to: "ship", id: x.id },
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05DE\u05E9\u05DC\u05D5\u05D7 \u05D4\u05D6\u05D4",
    title: `\u05DE\u05D2\u05D9\u05E2 \u05D4\u05E9\u05D1\u05D5\u05E2 \u2014 ${x.sup || ""}`,
    sub: `${x.cont || x.file || ""} \xB7 ${x.days <= 0 ? "\u05D4\u05D9\u05D5\u05DD" : `\u05D1\u05E2\u05D5\u05D3 ${x.days} \u05D9\u05DE\u05D9\u05DD`}`
  }));
  (d.lateShips || []).forEach((x) => add({
    key: `mship:${x.id}`,
    kind: "receive",
    value: 0,
    view: "shipments",
    go: { to: "ship", id: x.id },
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05DE\u05E9\u05DC\u05D5\u05D7 \u05D4\u05D6\u05D4",
    title: `\u05DE\u05E9\u05DC\u05D5\u05D7 \u05D9\u05D3\u05E0\u05D9 \u05E9\u05E2\u05D1\u05E8 \u05DE\u05D5\u05E2\u05D3\u05D5 \u2014 ${x.sup || ""}`,
    sub: `${x.carrier || ""} ${x.track || ""} \xB7 \u05D4\u05D9\u05D4 \u05D0\u05DE\u05D5\u05E8 \u05DC\u05D4\u05D2\u05D9\u05E2 \u05DC\u05E4\u05E0\u05D9 ${x.days} \u05D9\u05DE\u05D9\u05DD`
  }));
  (d.latePOs || []).forEach((s) => add({
    key: `late:${s.name}`,
    kind: "late",
    value: s.value || 0,
    view: "orders",
    go: { to: "orders", sup: s.name, late: true },
    hint: `\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D4\u05E4\u05EA\u05D5\u05D7\u05D5\u05EA \u05E9\u05DC ${s.name}`,
    title: s.name,
    sub: `${s.lines} \u05E9\u05D5\u05E8\u05D5\u05EA \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 \xB7 \u05E2\u05D3 ${s.maxDays} \u05D9\u05DE\u05D9\u05DD${s.est ? " (\u05DE\u05E9\u05D5\u05E2\u05E8)" : ""}`
  }));
  (d.poIssues?.inactive || []).forEach((x) => add({
    key: `inact:${x.po}|${x.k}`,
    kind: "check",
    value: 0,
    view: "orders",
    go: { to: "orders", po: x.po, k: x.k },
    hint: `\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 ${x.po}`,
    title: `\u05DE\u05D5\u05E6\u05E8 \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC \u05D1\u05D4\u05D6\u05DE\u05E0\u05D4 ${x.po}`,
    sub: `${x.name || x.k} \xB7 ${x.sup || ""}`
  }));
  (d.poIssues?.stale || []).forEach((x) => add({
    key: `stale:${x.po}|${x.k}`,
    kind: "check",
    value: 0,
    view: "orders",
    go: { to: "orders", po: x.po, k: x.k },
    hint: `\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 ${x.po}`,
    title: `\u05D4\u05D6\u05DE\u05E0\u05D4 \u05EA\u05E7\u05D5\u05E2\u05D4 ${x.po}`,
    sub: `${x.name || x.k} \xB7 \u05E4\u05EA\u05D5\u05D7\u05D4 ${x.days} \u05D9\u05DE\u05D9\u05DD \u05D1\u05DC\u05D9 \u05DE\u05E9\u05DC\u05D5\u05D7`
  }));
  if (d.debts?.ancient?.n) add({
    key: `ancient:${d.debts.ancient.n}`,
    kind: "check",
    value: 0,
    title: "\u05D7\u05D5\u05D1\u05D5\u05EA \u05D1\u05E0\u05D9 \u05D9\u05D5\u05EA\u05E8 \u05DE\u05E9\u05E0\u05D4",
    sub: `${d.debts.ancient.n} \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \xB7 ${shortIls(d.debts.ancient.value)} \u2014 \u05D7\u05D5\u05D1 \u05D0\u05D1\u05D5\u05D3 \u05D0\u05D5 \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05EA \u05E9\u05DC\u05D0 \u05E0\u05E1\u05D2\u05E8\u05D4 \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9?`,
    tab: "debts",
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05D4\u05D7\u05D5\u05D1\u05D5\u05EA \u05D5\u05D4\u05D2\u05D1\u05D9\u05D9\u05D4"
  });
  (d.priceUps || []).slice(0, 5).forEach((x) => add({
    key: `price:${x.k}:${x.d}`,
    kind: "check",
    value: 0,
    view: "prices",
    go: { to: "sku", k: x.k },
    hint: "\u05E4\u05D5\u05EA\u05D7 \u05D0\u05EA \u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05DE\u05D5\u05E6\u05E8 \u2014 \u05D4\u05D9\u05E1\u05D8\u05D5\u05E8\u05D9\u05D9\u05EA \u05DE\u05D7\u05D9\u05E8\u05D9\u05DD",
    title: `\u05D4\u05EA\u05D9\u05D9\u05E7\u05E8\u05D5\u05EA \u2014 ${x.name}`,
    sub: `${x.s || ""} \xB7 ${x.pct != null ? `+${Math.round(x.pct)}%` : ""}`
  }));
  const seen = /* @__PURE__ */ new Set();
  const uniq = out.filter((t) => !seen.has(t.key) && seen.add(t.key));
  const isOff = (t) => {
    const x = done[t.key];
    return !!x && (!x.until || x.until > today);
  };
  const rank = { policy: 0, hold: 0, collect: 1, order: 1, vip: 2, late: 2, make: 2, watch: 3, receive: 3, check: 4 };
  const tasks = uniq.filter((t) => !isOff(t)).sort((a, b) => (b.value || 0) - (a.value || 0) || rank[a.kind] - rank[b.kind]);
  return { tasks, hidden: uniq.length - tasks.length };
};

// src/core/customers.js
var DAY2 = 864e5;
var back = (today, days) => new Date(Date.parse(today) - days * DAY2).toISOString().slice(0, 10);
var median2 = (a) => {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
var daysBetween2 = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY2);
var CREDIT_POLICIES = [
  { id: "normal", label: "\u05E8\u05D2\u05D9\u05DC", tone: "muted" },
  { id: "cash", label: "\u05DE\u05D6\u05D5\u05DE\u05DF \u05DE\u05E8\u05D0\u05E9", tone: "watch" },
  { id: "stop", label: "\u05E2\u05E6\u05D9\u05E8\u05EA \u05D0\u05E9\u05E8\u05D0\u05D9", tone: "now" },
  { id: "legal", label: "\u05D1\u05EA\u05D1\u05D9\u05E2\u05D4", tone: "now" },
  { id: "lost", label: "\u05D7\u05D5\u05D1 \u05D0\u05D1\u05D5\u05D3", tone: "muted" }
];
var skipDebtSet = (pol = {}) => new Set(Object.entries(pol).filter(([, p]) => p?.policy === "legal" || p?.policy === "lost").map(([id]) => id));
var isVip = (p) => !!(p?.tags || []).some((t) => t === "vip" || t === "strategic");
var linesByCustomer = (lines = []) => {
  const by = {};
  lines.forEach((l) => {
    if (!l.x && l.cid) (by[String(l.cid)] ||= []).push(l);
  });
  return by;
};
var healthScore = (lines = [], { today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), payLog = [], debt = null } = {}) => {
  const sales = lines.filter((l) => (l.v || 0) > 0);
  const invDates = [...new Set(sales.map((l) => l.d))].sort();
  if (invDates.filter((d) => d >= back(today, 730)).length < 4) return null;
  const sum = (from, to) => sales.reduce((a, l) => a + (l.d > from && l.d <= to ? l.v : 0), 0);
  const cnt = (from, to) => new Set(sales.filter((l) => l.d > from && l.d <= to).map((l) => l.inv)).size;
  const r6 = sum(back(today, 182), today), p6 = sum(back(today, 365), back(today, 182));
  const f6 = cnt(back(today, 182), today), pf6 = cnt(back(today, 365), back(today, 182));
  const gaps = [];
  for (let i = 1; i < invDates.length; i++) gaps.push(daysBetween2(invDates[i - 1], invDates[i]));
  const gap = median2(gaps.slice(-12)) || 30;
  const since = daysBetween2(invDates[invDates.length - 1], today);
  let score = 100;
  const reasons = [];
  if (p6 > 0) {
    const ch = r6 / p6 - 1;
    if (ch < -0.15) {
      const pts = Math.min(30, Math.round(-ch * 40));
      score -= pts;
      reasons.push({ t: `\u05E7\u05D5\u05E0\u05D4 ${Math.round(-ch * 100)}% \u05E4\u05D7\u05D5\u05EA \u05DE\u05D1\u05D7\u05E6\u05D9 \u05D4\u05E9\u05E0\u05D4 \u05D4\u05E7\u05D5\u05D3\u05DE\u05EA`, pts });
    } else if (ch > 0.15) reasons.push({ t: `\u05E7\u05D5\u05E0\u05D4 ${Math.round(ch * 100)}% \u05D9\u05D5\u05EA\u05E8 \u05DE\u05D1\u05D7\u05E6\u05D9 \u05D4\u05E9\u05E0\u05D4 \u05D4\u05E7\u05D5\u05D3\u05DE\u05EA`, pts: 0, good: true });
  } else if (r6 > 0) reasons.push({ t: "\u05D4\u05EA\u05D7\u05D9\u05DC \u05DC\u05E7\u05E0\u05D5\u05EA \u05D1\u05D7\u05E6\u05D9 \u05D4\u05E9\u05E0\u05D4 \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D4", pts: 0, good: true });
  if (pf6 >= 3 && f6 < pf6 * 0.7) {
    const pts = Math.min(15, Math.round((1 - f6 / pf6) * 25));
    score -= pts;
    reasons.push({ t: `\u05DE\u05D6\u05DE\u05D9\u05DF \u05E4\u05D7\u05D5\u05EA \u05E4\u05E2\u05DE\u05D9\u05DD (${f6} \u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05DE\u05D5\u05DC ${pf6})`, pts });
  }
  if (since > gap * 2 && since > 45) {
    const pts = Math.min(30, Math.round((since / gap - 2) * 10) + 10);
    score -= pts;
    reasons.push({ t: `\u05DC\u05D0 \u05E7\u05E0\u05D4 ${since} \u05D9\u05DE\u05D9\u05DD \u2014 \u05D1\u05D3\u05E8\u05DA \u05DB\u05DC\u05DC \u05DB\u05DC ${gap}`, pts });
  }
  const lates = payLog.filter((x) => x.due && x.paid).map((x) => ({ d: x.paid, late: daysBetween2(x.due, x.paid) })).sort((a, b) => a.d.localeCompare(b.d));
  if (lates.length >= 4) {
    const half = Math.floor(lates.length / 2);
    const before = median2(lates.slice(0, half).map((x) => x.late)), recent = median2(lates.slice(half).map((x) => x.late));
    if (recent > before + 10) {
      const pts = Math.min(20, Math.round((recent - before) / 3));
      score -= pts;
      reasons.push({ t: `\u05DE\u05D0\u05D7\u05E8 \u05D9\u05D5\u05EA\u05E8 \u05D1\u05EA\u05E9\u05DC\u05D5\u05DE\u05D9\u05DD (${recent} \u05D9\u05DE\u05D9\u05DD \u05DE\u05D5\u05DC ${before})`, pts });
    }
  }
  if (debt && debt.bal > 0 && debt.overdue > 0) {
    const share = debt.overdue / debt.bal;
    if (debt.maxLate > 60) {
      const pts = Math.min(25, Math.round(share * 15 + Math.min(10, debt.maxLate / 30)));
      score -= pts;
      reasons.push({ t: `${Math.round(share * 100)}% \u05DE\u05D4\u05D7\u05D5\u05D1 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8, \u05E2\u05D3 ${debt.maxLate} \u05D9\u05DE\u05D9\u05DD`, pts });
    }
  }
  score = Math.max(0, Math.round(score));
  return { score, level: score >= 75 ? "good" : score >= 50 ? "watch" : "bad", reasons: reasons.sort((a, b) => b.pts - a.pts), since, gap, r6, p6 };
};

// src/core/procModel.js
var OWN_MADE = "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9";
var isOwnMadeFamily = (fam) => /ייצור\s*עצמי/.test(String(fam || ""));
var orderBlockOf = (orderBlock, sku, supplier) => {
  const pm = orderBlock?.products?.[sku];
  if (pm === "stop") return "product";
  if (pm === "mto") return "mto";
  if (supplier && orderBlock?.suppliers?.[supplier] === "phasing" && pm !== "keep") return "supplier";
  return null;
};
var procStatus = (p) => {
  if (p.orderBlocked) return "stopped";
  if (p.currentStock === null) return "unknown";
  if (p.suggestedOrder > 0) return p.risk === "critical" ? "now" : "soon";
  if (p.overdue || p.shortNowCoveredByPO) return "watch";
  return "ok";
};
var cleanSubstitutes = (raw = {}) => {
  const out = {};
  Object.entries(raw || {}).forEach(([k, r]) => {
    if (r && r.to && r.to !== k && (r.type === "replace" || r.type === "equal")) out[k] = { to: String(r.to), type: r.type };
  });
  Object.keys(out).forEach((k) => {
    if (out[out[k].to]) delete out[k];
  });
  return out;
};
var procChip = (p) => {
  if (p.inactive) return { t: "\u05DE\u05D5\u05E6\u05E8 \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9", k: "muted" };
  if (p.orderBlocked === "sub") return { t: p.subTo.type === "replace" ? `\u05D4\u05D5\u05D7\u05DC\u05E3 \u05D1-${p.subTo.name} \u2014 \u05DE\u05D6\u05DE\u05D9\u05E0\u05D9\u05DD \u05D0\u05EA \u05D4\u05D7\u05D3\u05E9; \u05D4\u05DE\u05DC\u05D0\u05D9 \u05E9\u05E0\u05E9\u05D0\u05E8 \u05E0\u05DE\u05DB\u05E8 \u05E7\u05D5\u05D3\u05DD` : `\u05D7\u05DC\u05D5\u05E4\u05D4 \u05E9\u05DC ${p.subTo.name} \u2014 \u05DE\u05D6\u05DE\u05D9\u05E0\u05D9\u05DD \u05D3\u05E8\u05DB\u05D5`, k: "muted" };
  if (p.orderBlocked === "nosales") return { t: p.isNew ? "\u05D7\u05D3\u05E9 \u2014 \u05E2\u05D5\u05D3 \u05DC\u05D0 \u05E0\u05DE\u05DB\u05E8; \u05D1\u05DC\u05D9 \u05D4\u05DE\u05DC\u05E6\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 \u05E2\u05D3 \u05E9\u05D9\u05D4\u05D9\u05D5 \u05DE\u05DB\u05D9\u05E8\u05D5\u05EA" : "\u05DC\u05D0 \u05E0\u05DE\u05DB\u05E8 \u05D1\u05EA\u05E7\u05D5\u05E4\u05D4 \u05E9\u05E0\u05DE\u05E9\u05DB\u05D4 \u2014 \u05D1\u05DC\u05D9 \u05D4\u05DE\u05DC\u05E6\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4", k: "muted" };
  if (p.orderBlocked === "kit") return { t: "\u05E2\u05E8\u05DB\u05D4 \u2014 \u05D4\u05D1\u05D9\u05E7\u05D5\u05E9 \u05E2\u05D5\u05D1\u05E8 \u05DC\u05E8\u05DB\u05D9\u05D1\u05D9\u05DD \u05E9\u05DC\u05D4 (\u05E2\u05E5 \u05DE\u05D5\u05E6\u05E8 \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9)", k: "muted" };
  if (p.orderBlocked === "mto") return { t: p.mtoAuto === "own" ? "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9 \u2014 \u05D4\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05DE\u05EA\u05E2\u05D3\u05DB\u05DF \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9, \u05D1\u05DC\u05D9 \u05D4\u05DE\u05DC\u05E6\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4" : p.mtoAuto === "size" ? "\u05DC\u05E4\u05D9 \u05DE\u05D9\u05D3\u05D4 \u2014 \u05DC\u05D0 \u05DE\u05D7\u05D6\u05D9\u05E7\u05D9\u05DD \u05D1\u05DE\u05DC\u05D0\u05D9" : "\u05DC\u05E4\u05D9 \u05D4\u05D6\u05DE\u05E0\u05D4 \u2014 \u05D1\u05DC\u05D9 \u05DE\u05DC\u05D0\u05D9 \u05D5\u05D1\u05DC\u05D9 \u05D4\u05EA\u05E8\u05D0\u05D5\u05EA", k: "muted" };
  if (p.subFrom && p.subStock > 0) return { t: `\u05DB\u05D5\u05DC\u05DC ${p.subStock} \u05D9\u05D7\u05F3 \u05D1\u05DE\u05DC\u05D0\u05D9 \u05E9\u05DC ${p.subFrom.map((x) => x.name).join(", ")} (${p.subFrom[0].type === "replace" ? "\u05D4\u05D3\u05D2\u05DD \u05D4\u05E7\u05D5\u05D3\u05DD" : "\u05D7\u05DC\u05D5\u05E4\u05D4"})`, k: "muted" };
  if (p.negativeStock != null) return { t: `\u05DE\u05DC\u05D0\u05D9 \u05E9\u05DC\u05D9\u05DC\u05D9 \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9 (${p.negativeStock}) \u2014 \u05DC\u05D1\u05D3\u05D5\u05E7; \u05D1\u05D7\u05D9\u05E9\u05D5\u05D1 \u05E0\u05E1\u05E4\u05E8 \u05DB-0`, k: "watch" };
  if (p.overdue) return { t: `\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 ${p.overdue.maxDays} \u05D9\u05DE\u05D9\u05DD`, k: "now" };
  if (p.moqWarn) return { t: `\u05D4\u05E2\u05D9\u05D2\u05D5\u05DC \u05DC${p.moqWarn.by === "moq" ? "\u05DB\u05DE\u05D5\u05EA \u05DE\u05D9\u05E0\u05D9\u05DE\u05D5\u05DD" : "\u05D0\u05E8\u05D9\u05D6\u05D5\u05EA"} \u05DE\u05D5\u05E1\u05D9\u05E3 ${p.moqWarn.extra} \u05D9\u05D7\u05F3 \u2014 ${p.moqWarn.months != null ? `\u05DE\u05DC\u05D0\u05D9 \u05DC-${p.moqWarn.months} \u05D7\u05D5\u05D3\u05E9\u05D9\u05DD` : "\u05D1\u05DC\u05D9 \u05DE\u05DB\u05D9\u05E8\u05D5\u05EA"}`, k: "watch" };
  if (p.shortNowCoveredByPO) return { t: "\u05D7\u05E1\u05E8 \u05E2\u05DB\u05E9\u05D9\u05D5 \xB7 \u05DE\u05DB\u05D5\u05E1\u05D4 \u05D1\u05D4\u05D6\u05DE\u05E0\u05D4", k: "watch" };
  if (p.priceChangePct != null && Math.abs(p.priceChangePct) >= 3) return { t: `\u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4 ${p.priceChangePct > 0 ? "\u05E2\u05DC\u05D4" : "\u05D9\u05E8\u05D3"} ${Math.abs(p.priceChangePct).toFixed(0)}%`, k: p.priceChangePct > 0 ? "watch" : "muted" };
  if (p.demandNote?.dir === "usage") return { t: `\u05DE\u05E1\u05D5\u05DE\u05DF \u05DB\u05D7\u05D5\u05DE\u05E8 \u05DC\u05D9\u05D9\u05E6\u05D5\u05E8 \u2014 \u05D4\u05D4\u05DE\u05DC\u05E6\u05D4 \u05DC\u05E4\u05D9 ~${Math.round(p.demandNote.perMonth)} \u05D1\u05D7\u05D5\u05D3\u05E9 \u05E9\u05D9\u05D5\u05E6\u05D0\u05D9\u05DD \u05DE\u05D4\u05DE\u05DC\u05D0\u05D9`, k: "watch" };
  if (p.demandNote?.dir === "down") return { t: `\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05D1\u05D9\u05E8\u05D9\u05D3\u05D4 \u2014 \u05D4\u05D4\u05DE\u05DC\u05E6\u05D4 \u05DC\u05E4\u05D9 ${Math.round(p.demandMonthly * 10) / 10} \u05D1\u05D7\u05D5\u05D3\u05E9`, k: "watch" };
  if (p.demandNote?.dir === "up") return { t: `\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05D1\u05E2\u05DC\u05D9\u05D9\u05D4 \u2014 \u05D4\u05D4\u05DE\u05DC\u05E6\u05D4 \u05DC\u05E4\u05D9 ${Math.round(p.demandMonthly * 10) / 10} \u05D1\u05D7\u05D5\u05D3\u05E9`, k: "watch" };
  if (p.lifecycle === "dying") return { t: "\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05E6\u05D5\u05E0\u05D7\u05D5\u05EA", k: "watch" };
  if (p.isLimitedData && p.avgDataMonths > 0) return { t: `\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05DE-${p.avgDataMonths} \u05D7\u05F3 \u05D1\u05DC\u05D1\u05D3`, k: "muted" };
  if (p.effectiveCoverMonths != null && p.effectiveCoverMonths > 12) return { t: `\u05DE\u05DC\u05D0\u05D9 \u05DC-${Math.round(p.effectiveCoverMonths)} \u05D7\u05D5\u05D3\u05E9\u05D9\u05DD`, k: "muted" };
  return null;
};
var explodeKits = (salesData = [], bom = {}) => {
  if (!bom || !Object.keys(bom).length) return salesData;
  const out = salesData.slice();
  salesData.forEach((row) => {
    const parts = row.sku ? bom[row.sku] : null;
    if (!parts || !parts.length || !(row.quantity || row.total)) return;
    const totQ = parts.reduce((a, c) => a + (c.q || 0), 0) || 1;
    parts.forEach((c) => {
      if (!c.k || !(c.q > 0)) return;
      out.push({ sku: c.k, description: c.n || c.k, date: row.date, quantity: (row.quantity || 0) * c.q * (1 + (c.scrap || 0) / 100), total: (row.total || 0) * c.q / totQ, viaKit: row.sku });
    });
  });
  return out;
};
var computeProducts = (ctx) => {
  const { bom = {}, moqPriority = {} } = ctx;
  const salesData = explodeKits(ctx.salesData || [], bom);
  const moqMap = { ...moqPriority, ...ctx.moqMap || {} };
  const { excludeCurrentMonth, avgWindowMonths, stockouts, skipStockoutMonths, stockMap, minStockMap, lastSupBySku, supplierMap, costMap, itemsExtra, currencyMap, exchangeRates, costHistory, purchBySku, leadFor, incomingMap, overdueByProduct, monthsToStock, supplierConcentration, outliers, outlierDecisions, orderBlock, packOverride = {}, usageBySku = {}, usageMarks = {}, substitutes = {}, extraItems = {} } = ctx;
  if (!salesData.length) return [];
  const map = {};
  salesData.forEach((row) => {
    const key = row.sku || row.description;
    if (!key) return;
    if (!map[key]) map[key] = { sku: row.sku || "", name: row.description || key, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0, kitQty: 0 };
    if (row.viaKit) map[key].kitQty += row.quantity || 0;
    else if (row.description && map[key].name === key) map[key].name = row.description;
    map[key].totalQty += row.quantity || 0;
    map[key].totalRev += row.total || 0;
    if (row.date) {
      map[key].monthlyData[row.date] = (map[key].monthlyData[row.date] || 0) + (row.quantity || 0);
      map[key].monthlyRev[row.date] = (map[key].monthlyRev[row.date] || 0) + (row.total || 0);
    }
  });
  Object.entries(extraItems || {}).forEach(([k, x]) => {
    if (!k || map[k]) return;
    map[k] = { sku: k, name: x?.name || k, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0, kitQty: 0, noSales: true, isNew: !!x?.isNew };
  });
  const subs = cleanSubstitutes(substitutes);
  const subFromOf = {};
  Object.entries(subs).forEach(([sec, r]) => {
    const a = map[sec];
    if (!a) return;
    const t = map[r.to] ||= { sku: r.to, name: itemsExtra?.[r.to]?.name || r.to, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0, kitQty: 0 };
    Object.entries(a.monthlyData).forEach(([d, q]) => {
      t.monthlyData[d] = (t.monthlyData[d] || 0) + q;
    });
    Object.entries(a.monthlyRev).forEach(([d, v]) => {
      t.monthlyRev[d] = (t.monthlyRev[d] || 0) + v;
    });
    t.totalQty += a.totalQty;
    t.totalRev += a.totalRev;
  });
  Object.entries(subs).forEach(([sec, r]) => {
    (subFromOf[r.to] ||= []).push({ sku: sec, type: r.type, name: map[sec]?.name || itemsExtra?.[sec]?.name || sec });
  });
  let allMonthsFull = [...new Set(salesData.map((d) => d.date).filter(Boolean))].sort((a, b) => getDateVal(a) - getDateVal(b));
  allMonthsFull = dropPartialMonth(allMonthsFull, excludeCurrentMonth);
  const allMonths = avgWindowMonths === 0 ? allMonthsFull : allMonthsFull.slice(-avgWindowMonths);
  const windowMonthSet = new Set(allMonths);
  const fullMonthSet = new Set(allMonthsFull);
  Object.values(map).forEach((p) => {
    p.windowRev = Object.entries(p.monthlyRev).reduce((s, [d, v]) => windowMonthSet.has(d) ? s + v : s, 0);
    p.monthlyDataWindow = Object.fromEntries(Object.entries(p.monthlyData).filter(([d]) => windowMonthSet.has(d)));
  });
  Object.values(map).forEach((p) => {
    const ex = itemsExtra?.[p.sku];
    p.inactive = !!(ex && ex.inactive);
  });
  const totalWindowRev = Object.values(map).reduce((a, c) => a + (c.inactive ? 0 : Math.max(0, c.windowRev)), 0);
  let cumulative = 0;
  const sorted = Object.values(map).sort((a, b) => b.windowRev - a.windowRev || b.totalRev - a.totalRev);
  sorted.forEach((p) => {
    if (p.inactive) {
      p.revPct = 0;
      p.abc = "C";
      return;
    }
    const pct = totalWindowRev > 0 ? Math.max(0, p.windowRev) / totalWindowRev * 100 : 0;
    const before = cumulative;
    cumulative += pct;
    p.revPct = pct;
    p.abc = p.windowRev <= 0 ? "C" : before < 80 ? "A" : before < 95 ? "B" : "C";
  });
  const MONTH_ABBR = ["\u05D9\u05E0\u05D5", "\u05E4\u05D1\u05E8", "\u05DE\u05E8\u05E5", "\u05D0\u05E4\u05E8", "\u05DE\u05D0\u05D9", "\u05D9\u05D5\u05E0", "\u05D9\u05D5\u05DC", "\u05D0\u05D5\u05D2", "\u05E1\u05E4\u05D8", "\u05D0\u05D5\u05E7", "\u05E0\u05D5\u05D1", "\u05D3\u05E6\u05DE"];
  const lastMonthStr = allMonths[allMonths.length - 1] || "";
  const lastMonIdx = MONTH_ABBR.indexOf(lastMonthStr.split("-")[0]);
  const nowD = /* @__PURE__ */ new Date(), runKey = `${MONTH_ABBR[nowD.getMonth()]}-${String(nowD.getFullYear()).slice(2)}`;
  const nextMonIdx = lastMonIdx === -1 ? -1 : lastMonthStr === runKey ? lastMonIdx : (lastMonIdx + 1) % 12;
  return sorted.map((p) => {
    const key = p.sku || p.name;
    const firstActiveIdx = allMonths.findIndex((m) => (p.monthlyDataWindow[m] || 0) > 0);
    let avgMonthly, avgDataMonths, isLimitedData, cappedVals = [];
    const so = stockouts[p.sku] || null;
    const outMonthKeys = so ? new Set(so.monthsOut.map((m) => isoToMonthKey(m + "-01"))) : /* @__PURE__ */ new Set();
    let skippedMonths = [];
    if (firstActiveIdx === -1) {
      avgMonthly = 0;
      avgDataMonths = 0;
      isLimitedData = true;
    } else {
      let relevantMonths = allMonths.slice(firstActiveIdx);
      if (skipStockoutMonths && outMonthKeys.size) {
        const kept = relevantMonths.filter((m) => !outMonthKeys.has(m));
        if (kept.length >= 3) {
          skippedMonths = relevantMonths.filter((m) => outMonthKeys.has(m));
          relevantMonths = kept;
        }
      }
      const rawVals = relevantMonths.map((m) => p.monthlyDataWindow[m] || 0);
      const activeVals = rawVals.filter((v) => v > 0);
      cappedVals = rawVals;
      if (activeVals.length >= 3) {
        const sortedActive = [...activeVals].sort((a, b) => a - b);
        const cap = sortedActive[Math.floor(sortedActive.length / 2)] * 3;
        cappedVals = rawVals.map((v) => v > cap ? cap : v);
      }
      avgMonthly = cappedVals.reduce((a, b) => a + b, 0) / relevantMonths.length;
      avgDataMonths = relevantMonths.length;
      isLimitedData = avgDataMonths < 3;
    }
    const sparkline = allMonths.slice(-6).map((m) => ({ m, v: p.monthlyData[m] || 0 }));
    const trendSeries = allMonths.slice(-12).map((m) => ({ month: m, qty: p.monthlyData[m] || 0 }));
    const last3 = allMonths.slice(-3).reduce((a, m) => a + (p.monthlyData[m] || 0), 0) / 3;
    const prev3 = allMonths.slice(-6, -3).reduce((a, m) => a + (p.monthlyData[m] || 0), 0) / 3;
    const trend = prev3 > 0 ? (last3 - prev3) / prev3 * 100 : 0;
    const currentStock = stockMap[key] ?? stockMap[p.sku] ?? stockMap[p.name] ?? null;
    const minStock = minStockMap[key] ?? minStockMap[p.sku] ?? minStockMap[p.name] ?? null;
    const lastP = lastSupBySku[p.sku] ?? lastSupBySku[key] ?? null;
    const ex = itemsExtra[p.sku] ?? itemsExtra[key] ?? null;
    const ownMade = isOwnMadeFamily(ex?.fam);
    const supplier = ownMade ? OWN_MADE : supplierMap[key] ?? supplierMap[p.sku] ?? supplierMap[p.name] ?? lastP?.s ?? null;
    const packSet = Number(packOverride[p.sku] ?? packOverride[key]) || null;
    const packSize = packSet > 1 ? packSet : packSet === 1 ? null : lastP?.pk > 1 ? lastP.pk : ex?.conv > 1 && ex.buyUnit && ex.unit && ex.buyUnit !== ex.unit ? ex.conv : null;
    const packSource = !packSize ? null : packSet > 1 ? "manual" : lastP?.pk > 1 ? "invoice" : "card";
    const packUnit = packSize ? lastP?.pu || ex?.buyUnit || "" : "";
    let catalogCost = costMap[key] ?? costMap[p.sku] ?? costMap[p.name] ?? null;
    if (packSize && catalogCost > 0 && lastP?.p > 0 && Math.abs(catalogCost / packSize - lastP.p) < Math.abs(catalogCost - lastP.p)) catalogCost = catalogCost / packSize;
    const costFromPurchase = catalogCost == null && lastP && lastP.p > 0;
    const costFromAvg = catalogCost == null && !costFromPurchase && ex?.avgCost > 0;
    const currency = costFromPurchase ? lastP.cur : costFromAvg ? "ILS" : currencyMap[key] ?? currencyMap[p.sku] ?? currencyMap[p.name] ?? null;
    const unitCostOriginal = costFromPurchase ? lastP.p : costFromAvg ? ex.avgCost : catalogCost;
    const isForeignCost = currency && currency !== "ILS";
    const fxRate = !isForeignCost ? 1 : exchangeRates?.[currency] > 0 ? exchangeRates[currency] : lastP && lastP.cur === currency && lastP.rate > 0 ? lastP.rate : null;
    const costUsable = unitCostOriginal != null && fxRate != null;
    const unitCost = costUsable ? unitCostOriginal * fxRate : null;
    const costConverted = costUsable && isForeignCost ? currency : null;
    const costCurrencyBlocked = unitCostOriginal != null && !costUsable ? currency : null;
    const hist = costHistory[key] ?? costHistory[p.sku] ?? costHistory[p.name] ?? null;
    let priceChangePct = null, prevPrice = null, priceChangedAt = null;
    if (hist && hist.length >= 2) {
      const last = hist[hist.length - 1], prev = hist[hist.length - 2];
      if (prev.c > 0 && last.cur === prev.cur) {
        priceChangePct = (last.c - prev.c) / prev.c * 100;
        prevPrice = prev.c;
        priceChangedAt = last.d;
      }
    }
    if (priceChangePct == null) {
      const buys = (purchBySku[p.sku] || purchBySku[key] || []).filter((b) => b.p > 0);
      if (buys.length >= 2) {
        const last = buys[0];
        const prev = buys.find((b) => b.cur === last.cur && Math.abs(b.p - last.p) > 1e-6 && b.d < last.d);
        if (prev && (unitCostOriginal == null || Math.abs(last.p - unitCostOriginal) <= unitCostOriginal * 0.02)) {
          priceChangePct = (last.p - prev.p) / prev.p * 100;
          prevPrice = prev.p;
          priceChangedAt = last.d;
        }
      }
    }
    const avgDaily = avgMonthly / 30;
    const coverageMonths = currentStock !== null && avgMonthly > 0 ? currentStock / avgMonthly : null;
    const coverageDays = currentStock !== null && avgDaily > 0 ? Math.round(currentStock / avgDaily) : null;
    const firstFullIdx = allMonthsFull.findIndex((m) => (p.monthlyData[m] || 0) > 0);
    const seasonMonths = firstFullIdx === -1 ? [] : allMonthsFull.slice(firstFullIdx);
    const monthlyAvgs = MONTH_ABBR.map((mName) => {
      const vals = seasonMonths.filter((d) => d.startsWith(mName + "-")).map((d) => p.monthlyData[d] || 0);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
    const monthlyByYear = MONTH_ABBR.map((mName) => {
      const yearMap = {};
      seasonMonths.forEach((date) => {
        const hyphenIdx = date.indexOf("-");
        if (hyphenIdx === -1 || date.slice(0, hyphenIdx) !== mName) return;
        const yrRaw = date.slice(hyphenIdx + 1);
        const year = yrRaw.length <= 2 ? "20" + yrRaw.padStart(2, "0") : yrRaw;
        yearMap[year] = (yearMap[year] || 0) + (p.monthlyData[date] || 0);
      });
      return Object.entries(yearMap).map(([year, qty]) => ({ year, qty })).sort((a, b) => a.year.localeCompare(b.year));
    });
    const annualAvg = monthlyAvgs.reduce((a, b) => a + b, 0) / 12 || 1;
    const monthsWithData = monthlyAvgs.filter((v) => v > 0).length;
    const yearsOfData = seasonMonths.length / 12;
    const seasonalityReliable = yearsOfData >= 2 && monthsWithData >= 6;
    const seasonalityIdx = monthlyAvgs.map((v) => +(v / annualAvg).toFixed(2));
    const recent3 = allMonths.slice(-3);
    const recent3Avg = recent3.reduce((s, m) => s + (p.monthlyData[m] || 0), 0) / Math.max(recent3.length, 1);
    const trendFactor = Math.max(0.75, Math.min(1.4, 1 + (trend || 0) / 250));
    let seasonalFactor = 1;
    if (seasonalityReliable && nextMonIdx !== -1 && seasonalityIdx[nextMonIdx] > 0) {
      seasonalFactor = Math.max(0.5, Math.min(2, seasonalityIdx[nextMonIdx]));
    }
    const forecastNext = Math.round(recent3Avg * trendFactor * seasonalFactor);
    const stdDev = cappedVals.length > 1 ? Math.sqrt(cappedVals.reduce((s, v) => s + Math.pow(v - avgMonthly, 2), 0) / cappedVals.length) : 0;
    const cv = avgMonthly > 0 ? stdDev / avgMonthly : 0;
    const xyz = cv <= 0.5 ? "X" : cv <= 1 ? "Y" : "Z";
    const abcXyz = (p.abc || "C") + xyz;
    const last3Keys = allMonths.slice(-3);
    const last3Avg = last3Keys.reduce((a, m) => a + (p.monthlyData[m] || 0), 0) / Math.max(1, last3Keys.length);
    const last3Out = last3Keys.some((m) => outMonthKeys.has(m));
    let demandMonthly = avgMonthly, demandNote = null;
    if (avgMonthly >= 2 && xyz !== "Z" && avgDataMonths >= 6 && last3Keys.length === 3) {
      if (last3Avg < avgMonthly * 0.6 && !last3Out) {
        demandMonthly = (avgMonthly + last3Avg) / 2;
        demandNote = { dir: "down", last3: last3Avg };
      } else if (last3Avg > avgMonthly * 1.6) {
        demandMonthly = (avgMonthly + last3Avg) / 2;
        demandNote = { dir: "up", last3: last3Avg };
      }
    }
    const usage = usageBySku[p.sku] || null;
    const usageApplied = !!(usageMarks[p.sku] && usage && usage.days >= 30 && usage.perMonth > demandMonthly);
    if (usageApplied) {
      demandMonthly = usage.perMonth;
      demandNote = { dir: "usage", perMonth: usage.perMonth };
    }
    const lf = leadFor(supplier);
    const effectiveLeadTime = lf.months;
    const leadTimeOverridden = lf.source === "manual";
    const leadTimeSource = lf.source;
    const lcTrend = prev3 > 0 ? (last3 - prev3) / prev3 * 100 : 0;
    const lifecycle = lcTrend > 20 ? "growing" : lcTrend > -20 ? "stable" : lcTrend > -50 ? "declining" : "dying";
    const incomingQty = incomingMap[key] ?? incomingMap[p.sku] ?? incomingMap[p.name] ?? 0;
    const overdue = overdueByProduct[key] ?? overdueByProduct[p.sku] ?? overdueByProduct[p.name] ?? null;
    const negativeStock = currentStock != null && currentStock < 0 ? currentStock : null;
    const subFrom = subFromOf[p.sku] || null;
    const subStock = subFrom ? subFrom.reduce((t, x) => t + Math.max(0, Number(stockMap[x.sku]) || 0), 0) : 0;
    const subIncoming = subFrom ? subFrom.reduce((t, x) => t + (Number(incomingMap[x.sku]) || 0), 0) : 0;
    const stockForPlan = (currentStock != null ? Math.max(0, currentStock) : 0) + subStock;
    const effectiveStock = stockForPlan + incomingQty + subIncoming;
    const demandDaily = demandMonthly / 30;
    const effectiveCoverDays = currentStock !== null && demandDaily > 0 ? Math.round(effectiveStock / demandDaily) : null;
    const effectiveCoverMonths = currentStock !== null && demandMonthly > 0 ? effectiveStock / demandMonthly : null;
    const moq = moqMap[key] ?? moqMap[p.sku] ?? moqMap[p.name] ?? null;
    let orderBlocked = orderBlockOf(orderBlock, p.sku || key, supplier);
    const mark = orderBlock?.products?.[p.sku || key] || null;
    const customSize = /במידות|באורך\s*0{3,}|\b0{4}\s*מ"?מ/.test(String(p.name || ""));
    const mtoAuto = !orderBlocked && mark !== "keep" && (currentStock == null || currentStock <= 0) && (ownMade || customSize) ? ownMade ? "own" : "size" : null;
    if (mtoAuto) orderBlocked = "mto";
    const isKit = !!(bom[p.sku] && bom[p.sku].length);
    if (isKit && !orderBlocked) orderBlocked = "kit";
    const subTo = subs[p.sku] ? { ...subs[p.sku], name: map[subs[p.sku].to]?.name || subs[p.sku].to } : null;
    if (subTo && !orderBlocked) orderBlocked = "sub";
    if (p.noSales && !p.subFrom && !subFromOf[p.sku] && !orderBlocked) orderBlocked = "nosales";
    const plan = calcOrderPlan({ avgMonthly: demandMonthly, stdDev, abc: p.abc, leadTime: effectiveLeadTime, leadTimeStd: lf.std, monthsToStock, seasonalityIdx, seasonalityReliable, nextMonIdx, effectiveStock, minStock, moq, pack: packSize || 1 });
    const { suggestedOrderRaw, suggestedOrderFlat, safetyStock, projectedDemand, serviceLevel, seasonalApplied } = plan;
    const suggestedOrder = orderBlocked ? 0 : plan.suggestedOrder;
    const roundUp = suggestedOrder > 0 ? suggestedOrder - (plan.suggestedOrderRaw || 0) : 0;
    const moqExcessMonths = roundUp > 0 ? demandMonthly > 0 ? roundUp / demandMonthly : Infinity : 0;
    const moqWarn = moqExcessMonths > 12 ? { extra: roundUp, months: Number.isFinite(moqExcessMonths) ? Math.round(moqExcessMonths) : null, by: moq && moq > 0 ? "moq" : "pack" } : null;
    const target = projectedDemand + plan.buffer;
    const overTarget = currentStock != null ? Math.floor(effectiveStock - target) : 0;
    const postponeQty = incomingQty > 0 && overTarget > 0 ? Math.min(incomingQty, overTarget) : 0;
    const orderCost = suggestedOrder > 0 && unitCost ? suggestedOrder * unitCost : null;
    const orderCostOriginal = suggestedOrder > 0 && unitCostOriginal ? suggestedOrder * unitCostOriginal : null;
    const riskOf = (stock, covM) => stock <= 0 ? "critical" : covM < effectiveLeadTime ? "critical" : (minStock ? stock < minStock : covM < monthsToStock) ? "low" : "ok";
    const physicalRisk = currentStock !== null ? riskOf(stockForPlan, demandMonthly > 0 ? stockForPlan / demandMonthly : stockForPlan > 0 ? Infinity : 0) : "unknown";
    const risk = currentStock !== null ? riskOf(effectiveStock, effectiveCoverMonths ?? (effectiveStock > 0 ? Infinity : 0)) : "unknown";
    const shortNowCoveredByPO = incomingQty > 0 && (physicalRisk === "critical" || physicalRisk === "low") && physicalRisk !== risk;
    const coverageRiskScore = { critical: 100, low: 60, ok: 12, unknown: 45 }[risk];
    const volatilityRiskScore = Math.min(100, Math.abs(trend || 0));
    const xyzRiskScore = { X: 10, Y: 50, Z: 100 }[xyz] ?? 50;
    const leadTimeRiskScore = Math.min(100, effectiveLeadTime / 3 * 100);
    const supplierRiskScore = supplier && supplierConcentration.totalAssigned > 0 ? Math.min(100, (supplierConcentration.counts[supplier] || 0) / supplierConcentration.totalAssigned * 100 * 3) : 0;
    const riskScore = Math.round(
      coverageRiskScore * 0.4 + volatilityRiskScore * 0.2 + xyzRiskScore * 0.15 + leadTimeRiskScore * 0.15 + supplierRiskScore * 0.1
    );
    const out = { ...p, key, avgMonthly, avgDataMonths, isLimitedData, windowMonths: allMonths.length, avgDaily, sparkline, trendSeries, trend, forecastNext, seasonalFactor, seasonalityReliable, seasonalityIdx, monthlyAvgs, cv, stdDev, xyz, abcXyz, safetyStock, serviceLevel, projectedDemand, seasonalApplied, suggestedOrderFlat, lifecycle, currentStock, unitCost, unitCostOriginal, costConverted, costCurrencyBlocked, priceChangePct, prevPrice, priceChangedAt, minStock, supplier, currency, moq, effectiveLeadTime, leadTimeOverridden, leadTimeSource, leadTimeStd: lf.std, nextMonIdx, coverageMonths, coverageDays, incomingQty, overdue, effectiveStock, effectiveCoverDays, effectiveCoverMonths, suggestedOrder, suggestedOrderRaw, orderCost, orderCostOriginal, packSize, packSource, packUnit, risk, physicalRisk, shortNowCoveredByPO, riskScore };
    out.orderBlocked = orderBlocked;
    out.orderMark = mark;
    out.mtoAuto = mtoAuto;
    out.noSales = !!p.noSales && !subFromOf[p.sku];
    out.isNew = !!p.isNew;
    out.subTo = subTo;
    out.subFrom = subFrom;
    out.subStock = subStock;
    out.subIncoming = subIncoming;
    out.moqWarn = orderBlocked ? null : moqWarn;
    out.isKit = isKit;
    out.kitQty = p.kitQty || 0;
    out.moqFromPriority = moqPriority[p.sku] != null && (ctx.moqMap || {})[p.sku] == null;
    out.planTarget = target;
    out.postponeQty = postponeQty;
    out.demandMonthly = demandMonthly;
    out.demandNote = demandNote;
    out.last3Avg = last3Avg;
    out.usage = usage;
    out.usageApplied = usageApplied;
    out.negativeStock = negativeStock;
    if (p.inactive) {
      out.suggestedOrder = 0;
      out.orderCost = 0;
      out.orderBlocked = out.orderBlocked || "inactive";
    }
    out.status = procStatus(out);
    out.statusRank = { now: 0, soon: 1, watch: 2, unknown: 3, ok: 4, stopped: 5 }[out.status];
    out.chip = procChip(out);
    out.costFromPurchase = costFromPurchase;
    out.costFromAvg = costFromAvg;
    out.lastPurchase = lastP;
    out.family = ex?.fam || "";
    out.ownMade = ownMade;
    out.avgCostPriority = ex?.avgCost ?? null;
    out.listPrice = ex?.listPrice ?? null;
    out.lastSalePriority = ex?.lastSale || "";
    out.lastBuyPriority = ex?.lastBuy || "";
    out.stockout = so;
    out.skippedMonths = skippedMonths;
    out.lostQty = so && so.outDays && avgMonthly > 0 ? Math.round(so.outDays * avgMonthly / 30) : 0;
    out.avgPrice = p.totalQty > 0 ? p.totalRev / p.totalQty : null;
    const ol = outliers[p.sku] || outliers[key];
    out.outliers = ol || null;
    out.outlierPending = ol ? ol.lines.filter((l) => !outlierDecisions[l.id]).length : 0;
    out.outlierCapped = ol ? ol.lines.filter((l) => outlierDecisions[l.id] === "cap").length : 0;
    return out;
  });
};
var STALE_PO_DAYS = 180;
var poLineKey = (o) => `${o.poNumber || ""}|${o.productKey || o.productName || ""}`;
var enrichOrders = ({ openOrders = [], currencyMap = {}, exchangeRates = {}, costMap = {}, leadFor = null, shipByPo = {}, exclude = {}, inactiveSkus = null }) => openOrders.map((o) => {
  const currency = currencyMap[o.productKey] ?? currencyMap[o.productName] ?? null;
  const isForeign = currency && currency !== "ILS";
  const rate = !isForeign ? 1 : exchangeRates?.[currency] > 0 ? exchangeRates[currency] : null;
  const costUsable = o.value != null && rate != null;
  const valueILS = costUsable ? o.value * rate : null;
  const costCurrencyBlocked = o.value > 0 && isForeign && rate == null ? currency : null;
  const unitPriceOriginal = o.value > 0 && o.orderedQty > 0 ? o.value / o.orderedQty : null;
  const catalogCost = costMap[o.productKey] ?? costMap[o.productName] ?? null;
  const poPriceDiffPct = unitPriceOriginal != null && catalogCost > 0 ? (unitPriceOriginal - catalogCost) / catalogCost * 100 : null;
  const today = startOfToday();
  let expectedDt = parseFlexDate(o.expectedDate), expectedEst = "", grace = 0;
  if (!expectedDt && leadFor) {
    const start = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
    const lf = start ? leadFor(o.supplier) : null;
    if (lf && lf.months > 0) {
      expectedDt = new Date(start.getTime() + Math.round(lf.months * 30) * DAY_MS);
      expectedEst = `${String(expectedDt.getDate()).padStart(2, "0")}/${String(expectedDt.getMonth() + 1).padStart(2, "0")}/${expectedDt.getFullYear()}`;
      grace = 30;
    }
  }
  let expectedSrc = parseFlexDate(o.expectedDate) ? "priority" : expectedEst ? "lead" : "";
  const ship = o.poNumber ? shipByPo[o.poNumber] : null;
  const shipArrived = !!(ship && (ship.received || ship.stage?.idx === 3));
  let shipRef = null;
  if (ship && !parseFlexDate(o.expectedDate)) {
    shipRef = { id: ship.id, cont: ship.cont || ship.track || "", arr: ship.arr || "", dep: ship.dep || "", arrived: shipArrived, manual: ship.src === "manual" };
    if (!shipArrived && ship.arr) {
      expectedDt = parseFlexDate(ship.arr);
      grace = 7;
      expectedSrc = "ship";
      expectedEst = `${String(expectedDt.getDate()).padStart(2, "0")}/${String(expectedDt.getMonth() + 1).padStart(2, "0")}/${expectedDt.getFullYear()}`;
    }
  }
  const isOverdue = !shipArrived && !!expectedDt && (today - expectedDt) / DAY_MS > grace && o.status !== "received";
  const daysLate = isOverdue ? Math.round((today - expectedDt) / DAY_MS) : 0;
  const started = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
  const ageDays = started ? Math.round((today - started) / DAY_MS) : null;
  const lineKey = poLineKey(o);
  const stale = o.status !== "received" && ageDays != null && ageDays > STALE_PO_DAYS && !(ship && !shipArrived);
  const excluded = !!exclude[lineKey];
  const inactiveItem = !!(inactiveSkus && inactiveSkus.has(o.productKey));
  return {
    ...o,
    currency,
    valueILS,
    costCurrencyBlocked,
    costConverted: costUsable && isForeign ? currency : null,
    unitPriceOriginal,
    catalogCost,
    poPriceDiffPct,
    isOverdue,
    daysLate,
    expectedEst,
    expectedSrc,
    shipRef,
    overdueEstimated: isOverdue && expectedSrc === "lead",
    ageDays,
    stale,
    excluded,
    lineKey,
    inactiveItem
  };
});
var overdueByProductOf = (ordersEnriched) => {
  const m = {};
  ordersEnriched.filter((o) => o.isOverdue).forEach((o) => {
    const k = o.productKey || o.productName;
    if (!m[k]) m[k] = { qty: 0, maxDays: 0 };
    m[k].qty += o.orderedQty || 0;
    m[k].maxDays = Math.max(m[k].maxDays, o.daysLate);
  });
  return m;
};
var incomingMapOf = (openOrders, exclude = {}) => {
  const map = {};
  openOrders.filter((o) => o.status !== "received" && !exclude[poLineKey(o)]).forEach((o) => {
    const k = o.productKey || o.productName;
    map[k] = (map[k] || 0) + (o.orderedQty || 0);
  });
  return map;
};
var supplierConcentrationOf = (supplierMap) => {
  const counts = {};
  let totalAssigned = 0;
  Object.values(supplierMap).forEach((s) => {
    if (!s) return;
    counts[s] = (counts[s] || 0) + 1;
    totalAssigned++;
  });
  return { counts, totalAssigned };
};
var IMPORT_DEFAULT_LEAD = 3;
var makeLeadFor = ({ leadStats = {}, leadTimeMap = {}, leadAddTransit = {}, leadTime, importSuppliers = null }) => (sup) => {
  const st = sup ? leadStats[sup] : null;
  const computedDays = st && st.n >= 1 ? st.median + (leadAddTransit[sup] ? st.transit : 0) : null;
  const std = st && st.n >= 3 ? st.std / 30 : 0;
  if (sup && leadTimeMap[sup] != null) return { months: leadTimeMap[sup], source: "manual", std, computedDays, st };
  if (computedDays != null) return { months: Math.max(0.25, Math.round(computedDays / 30 * 10) / 10), source: st.n >= 3 ? "computed" : "computed-few", std, computedDays, st };
  if (sup && importSuppliers && importSuppliers.has(sup)) return { months: Math.max(leadTime, IMPORT_DEFAULT_LEAD), source: "import-default", std: 0, computedDays: null, st };
  return { months: leadTime, source: "global", std: 0, computedDays: null, st };
};
var importSuppliersOf = (purchaseLines = []) => {
  const set = /* @__PURE__ */ new Set();
  purchaseLines.forEach((l) => {
    if (l.s && l.cur && l.cur !== "ILS" && l.cur !== '\u05E9"\u05D7') set.add(l.s);
  });
  return set;
};
var usageFromSnapshots = ({ stockHistory, purchaseLines = [], salesLines = [], bom = {} } = {}) => {
  const days = (stockHistory?.days || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
  if (days.length < 2) return {};
  const d0 = days[0].d, d1 = days[days.length - 1].d;
  const fullSpan = Math.round((Date.parse(d1) - Date.parse(d0)) / 864e5);
  if (fullSpan < 14) return {};
  const dates = days.map((x) => x.d);
  const bucketOf2 = (d) => {
    if (!(d > d0 && d <= d1)) return -1;
    let lo = 1, hi = dates.length - 1;
    while (lo < hi) {
      const m = lo + hi >> 1;
      if (dates[m] < d) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const inB = [], soldB = [];
  purchaseLines.forEach((l) => {
    if (l.junk || !l.k) return;
    const i = bucketOf2(l.d);
    if (i < 0) return;
    (inB[i] ||= {})[l.k] = (inB[i][l.k] || 0) + (l.q || 0);
  });
  salesLines.forEach((l) => {
    if (l.x || !l.k) return;
    const i = bucketOf2(l.d);
    if (i < 0) return;
    (soldB[i] ||= {})[l.k] = (soldB[i][l.k] || 0) + (l.q || 0);
    (bom?.[l.k] || []).forEach((c) => {
      if (c.k && c.q > 0) soldB[i][c.k] = (soldB[i][c.k] || 0) + (l.q || 0) * c.q * (1 + (c.scrap || 0) / 100);
    });
  });
  const unexplained = [];
  {
    const cur2 = { ...days[0].s };
    for (let i = 1; i < days.length; i++) {
      let n = 0;
      const ch = days[i].s || {}, inn = inB[i] || {}, sold = soldB[i] || {};
      for (const k of Object.keys(ch)) {
        if (Math.abs((cur2[k] || 0) + (inn[k] || 0) - (sold[k] || 0) - ch[k]) > 0.5) n++;
      }
      Object.assign(cur2, ch);
      unexplained[i] = n;
    }
  }
  const sorted = unexplained.slice(1).sort((a, b) => a - b);
  const median3 = sorted.length ? sorted[sorted.length >> 1] : 0;
  const skip = /* @__PURE__ */ new Set();
  for (let i = 1; i < days.length; i++) if (unexplained[i] >= 50 && unexplained[i] > median3 * 4) skip.add(i);
  const start = { ...days[0].s }, cur = { ...days[0].s }, outQ = {}, soldQ = {};
  let span = fullSpan;
  const skipped = [];
  for (let i = 1; i < days.length; i++) {
    const ch = days[i].s || {};
    if (skip.has(i)) {
      span -= Math.round((Date.parse(days[i].d) - Date.parse(days[i - 1].d)) / 864e5);
      skipped.push(days[i].d);
      Object.assign(cur, ch);
      continue;
    }
    const inn = inB[i] || {}, sold = soldB[i] || {};
    const ks = /* @__PURE__ */ new Set([...Object.keys(ch), ...Object.keys(inn)]);
    for (const k of ks) {
      const before = cur[k] || 0, after = k in ch ? ch[k] : before;
      outQ[k] = (outQ[k] || 0) + before + (inn[k] || 0) - after;
    }
    for (const [k, q] of Object.entries(sold)) soldQ[k] = (soldQ[k] || 0) + q;
    Object.assign(cur, ch);
  }
  if (span < 14) return {};
  const out = {};
  Object.keys(start).forEach((k) => {
    if (!(start[k] >= 0) || !(cur[k] >= 0)) return;
    const outflow = outQ[k] || 0;
    if (!(outflow > 0)) return;
    out[k] = {
      days: span,
      from: d0,
      to: d1,
      outflow: Math.round(outflow * 100) / 100,
      sold: Math.round((soldQ[k] || 0) * 100) / 100,
      perMonth: Math.round(outflow / span * 30 * 10) / 10,
      skipped
    };
  });
  return out;
};
var parsePayTerms = (txt) => {
  const t = String(txt || "").replace(/\s+/g, "");
  const m = t.match(/^(?:ש|שוטף)\+?(\d{1,3})$/) || t.match(/שוטף\+?(\d{1,3})/);
  if (m) return { eom: true, days: Number(m[1]) };
  const n = t.match(/^(?:נטו|net)?\+?(\d{1,3})$/i);
  if (n) return { eom: false, days: Number(n[1]) };
  if (/מזומן|מראש|cash/i.test(t)) return { eom: false, days: 0 };
  return null;
};
var termsFor = (sup, { manual = {}, supInfo = {} } = {}) => {
  const m = manual[sup];
  if (m) return { dep: Number(m.dep) || 0, base: m.base || "arrival", eom: !!m.eom, days: Number(m.days) || 0, source: "manual" };
  const p = parsePayTerms(supInfo.bySup?.[sup]?.pay);
  if (p) return { dep: 0, base: "arrival", eom: p.eom, days: p.days, source: "priority", text: supInfo.bySup[sup].pay };
  return { dep: 0, base: "arrival", eom: false, days: 0, source: "none" };
};
var addDays = (d, n) => new Date(d.getTime() + n * DAY_MS);
var endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
var payDateOf = (baseDate, t) => !baseDate ? null : addDays(t.eom ? endOfMonth(baseDate) : baseDate, t.days || 0);
var orderPayments = (orders = [], { manual = {}, supInfo = {}, today = startOfToday() } = {}) => {
  const out = [];
  orders.filter((o) => o.status !== "received" && !o.excluded).forEach((o) => {
    const v = o.valueILS || 0;
    if (!(v > 0)) return;
    const t = termsFor(o.supplier, { manual, supInfo });
    const arrival = parseFlexDate(o.expectedDate) || (o.expectedEst ? parseFlexDate(o.expectedEst) : null);
    const estimated = !parseFlexDate(o.expectedDate) && o.expectedSrc !== "ship";
    const sent = parseFlexDate(o.sentDate) || parseFlexDate(o.orderDate);
    const dep = t.dep > 0 ? Math.min(100, t.dep) / 100 : 0;
    if (dep > 0) {
      if (!sent || sent >= today) out.push({ o, date: sent || today, value: v * dep, kind: "deposit", estimated: !sent, terms: t });
    }
    let base = arrival;
    if (t.base === "departure") base = o.shipRef?.dep ? parseFlexDate(o.shipRef.dep) : arrival ? addDays(arrival, -30) : null;
    const date = payDateOf(base, t);
    out.push({ o, date, value: v * (1 - dep), kind: "balance", estimated, terms: t });
  });
  return out;
};

// src/core/digest.js
var excessOf = (products, marginMonths = 3) => {
  const rows = [];
  products.forEach((p) => {
    if (!(p.avgMonthly > 0) || !(p.currentStock > 0)) return;
    const buffer = Math.max(p.safetyStock || 0, p.minStock || 0);
    const needed = (p.projectedDemand || 0) + buffer + p.avgMonthly * marginMonths;
    const total = p.currentStock + (p.incomingQty || 0);
    const excessQty = Math.floor(total - needed);
    if (excessQty <= 0) return;
    const onHandExcess = Math.min(excessQty, p.currentStock);
    const poExcess = Math.min(p.incomingQty || 0, excessQty);
    rows.push({
      ...p,
      excessQty,
      onHandExcess,
      poExcess,
      coverMonths: total / p.avgMonthly,
      excessValue: p.unitCost ? onHandExcess * p.unitCost : null,
      poExcessValue: p.unitCost ? poExcess * p.unitCost : null
    });
  });
  return rows.sort((a, b) => (b.excessValue || 0) - (a.excessValue || 0));
};
var trendingProducts = (lines, { now = Date.now(), products = [], names = {}, purchaseLines = [], stockHistory = null, currentStock = {}, inactive = null } = {}) => {
  const iso2 = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso2(now), a0 = iso2(now - 29 * DAY_MS), b0 = iso2(now - (29 + 365) * DAY_MS);
  const skip = (k) => inactive && inactive.has(k);
  const by = {}, firstSale = {}, firstBuy = {};
  let dataStart = today;
  lines.forEach((l) => {
    if (l.d && l.d < dataStart) dataStart = l.d;
    if (l.x || l.junk || !l.k || !l.q) return;
    if (l.q > 0 && (!firstSale[l.k] || l.d < firstSale[l.k])) firstSale[l.k] = l.d;
    if (l.d < b0 || l.d > today || skip(l.k)) return;
    const x = by[l.k] ||= { k: l.k, name: names[l.k] || l.n || l.k, q: 0, v: 0, pq: 0, pv: 0, inv: {}, soldDays: /* @__PURE__ */ new Set() };
    if (l.q > 0) x.soldDays.add(l.d);
    if (l.d >= a0) {
      x.q += l.q;
      x.v += l.v || 0;
      if (l.q > 0) {
        const key = l.inv || l.d + "|" + (l.cid || l.c);
        const iv = x.inv[key] ||= { q: 0, c: l.c || "" };
        iv.q += l.q;
      }
    } else {
      x.pq += l.q;
      x.pv += l.v || 0;
    }
  });
  purchaseLines.forEach((l) => {
    if (!l.junk && l.k && l.q > 0 && l.d && (!firstBuy[l.k] || l.d < firstBuy[l.k])) firstBuy[l.k] = l.d;
  });
  const ks = Object.keys(by).filter((k) => by[k].q >= 5 || by[k].pq >= 5);
  const tl = ks.length ? stockTimelines({ stockHistory, currentStock, salesLines: lines, purchaseLines, skus: ks, fromIso: b0, toIso: today }) : {};
  const prodBy = {};
  products.forEach((p) => {
    if (p.sku) prodBy[p.sku] = p;
  });
  const rows = ks.map((k) => {
    const x = by[k];
    const fs = firstSale[k], fb = firstBuy[k];
    const first = fs && fb ? fs < fb ? fs : fb : fs || fb || "";
    const histStart = dataStart > b0 ? dataStart : b0;
    const arrived = first && Date.parse(first) - Date.parse(dataStart) > 60 * DAY_MS ? first : "";
    const start = arrived && arrived > histStart ? arrived : histStart;
    const startPrev = start;
    const recentFrom = start > a0 ? start : a0;
    let prevOut = 0, recentOut = 0;
    (tl[k] || []).forEach((t) => {
      if (!(t.q <= 0 && !t.neg && !x.soldDays.has(t.d))) return;
      if (t.d >= startPrev && t.d < a0) prevOut++;
      else if (t.d >= recentFrom && t.d <= today) recentOut++;
    });
    const span = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS));
    const prevDays = span(startPrev, a0) - prevOut;
    const recentDays = span(recentFrom, today) + 1 - recentOut;
    const isNew = prevDays < 30;
    const prevPace = !isNew ? x.pq / prevDays * 30 : null;
    const recentPace = recentDays > 0 ? x.q / recentDays * 30 : x.q;
    const pct = prevPace > 0 ? (recentPace / prevPace - 1) * 100 : null;
    const prevV = !isNew ? x.pv / prevDays * 30 : 0;
    const big = Object.values(x.inv).sort((a, b) => b.q - a.q)[0];
    let single = null;
    if (big && big.q >= 5 && big.q >= x.q * 0.6 && (pct == null || pct >= 40)) {
      const rest = x.q - big.q, restPace = recentDays > 0 ? rest / recentDays * 30 : rest;
      if (isNew || !prevPace || (restPace / prevPace - 1) * 100 < 40) single = { q: Math.round(big.q), c: big.c };
    }
    const p = prodBy[k];
    const coverWeeks = p && p.currentStock != null && x.q > 0 ? Math.max(0, Math.round((p.currentStock + (p.incomingQty || 0)) / (recentPace / 30) / 7)) : null;
    return {
      k,
      name: x.name,
      q: Math.round(x.q),
      prevQ: prevPace != null ? Math.round(prevPace * 10) / 10 : 0,
      pct,
      delta: x.v - prevV,
      coverWeeks,
      isNew,
      noPrev: !isNew && !(prevPace > 0),
      since: arrived && arrived > b0 ? arrived : null,
      prevDays,
      prevOut,
      recentOut,
      single
    };
  });
  const up = rows.filter((x) => x.q >= 5 && (x.pct == null || x.pct >= 40)).sort((a, b) => (a.single ? 1 : 0) - (b.single ? 1 : 0) || b.delta - a.delta);
  const down = rows.filter((x) => x.prevQ >= 5 && x.pct != null && x.pct <= -40 && x.recentOut < 7).sort((a, b) => a.delta - b.delta);
  return { up, down };
};
var buildDigest = ({ app = {}, sets = {} }, { now = Date.now(), withDetail = false } = {}) => {
  const iso2 = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso2(now);
  const salesLinesAll = applyCardNames(sets.procSalesLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const salesLines = salesLinesAll.filter((l) => !l.x);
  const purchaseLines = applyCardNames(sets.procPurchaseLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const shipments = withShipMarks([...sets.procShipments || [], ...manualToShipments(app.procShipManual, today)], app.procShipReceived || {}, app.procShipDelivery || {});
  const lateShips = shipments.filter((s) => manualLate(s, today)).map((s) => ({ id: s.id, sup: s.sup || s.ref || "\u05DC\u05DC\u05D0 \u05E1\u05E4\u05E7", track: s.track, carrier: s.mode, arr: s.arr, status: s.event, days: Math.round(daysBetween(s.arr, today)) }));
  const stockMap = app.procurementStock || {};
  const supplierMap = app.procurementSupplier || {};
  const costMap = app.procurementCost || {}, currencyMap = app.procurementCurrency || {};
  const exchangeRates = app.exchangeRates || {};
  const openOrders = app.openOrders || [];
  const shipSupOverride = app.procShipSupplierMap || {};
  const inactive = inactiveSkusOf(sets.procItemsExtra || {});
  const outliers = detectOutliers(salesLines, { sinceIso: iso2(now - 365 * DAY_MS) });
  const decisions = app.procOutlierDecisions || {};
  const caps = {};
  Object.values(outliers).forEach((o) => o.lines.forEach((l) => {
    if (decisions[l.id] === "cap") caps[l.id] = l.cap;
  }));
  const linesForPlan = Object.keys(caps).length ? salesLines.map((l) => {
    const c = caps[saleLineId(l)];
    return c != null ? { ...l, q: c } : l;
  }) : salesLines;
  const salesData = mergeLinesIntoMonthly(sets.dashboardSalesData || [], linesForPlan);
  const from = iso2(now - 364 * DAY_MS);
  const skus = [...new Set(salesLines.filter((l) => l.d >= from).map((l) => l.k))].filter((k) => k && stockMap[k] != null);
  const stockouts = stockoutSummary(stockTimelines({ stockHistory: sets.stockHistory, currentStock: stockMap, salesLines, purchaseLines, skus, fromIso: from, toIso: today, startBy: productStartDates({ itemsExtra: sets.procItemsExtra || {}, purchaseLines }) }));
  const knownSuppliers = [.../* @__PURE__ */ new Set([...purchaseLines.map((l) => l.s), ...Object.values(supplierMap).filter(Boolean), ...openOrders.map((o) => o.supplier).filter(Boolean)])];
  const supOf = (s) => shipSupOverride[s.sup] === "" ? null : shipSupOverride[s.sup] ?? matchShipSupplier(s.sup, knownSuppliers);
  const transitBySupplier = {};
  shipments.forEach((s) => {
    if (s.src === "manual") return;
    const sup = supOf(s);
    if (sup && s.dep && s.arr) {
      const d = daysBetween(s.dep, s.arr);
      if (d > 0 && d < 120) (transitBySupplier[sup] ||= []).push(d);
    }
  });
  const leadStats = supplierLeadTimes({ purchaseLines, poMeta: sets.procPoMeta || {}, transitBySupplier, sinceIso: iso2(now - 540 * DAY_MS) });
  const leadFor = makeLeadFor({ leadStats, importSuppliers: importSuppliersOf(purchaseLines), leadTimeMap: app.procurementLeadTime || {}, leadAddTransit: app.procLeadAddTransit || {}, leadTime: app.procDefaultLeadTime != null && Number.isFinite(Number(app.procDefaultLeadTime)) ? Number(app.procDefaultLeadTime) : 1 });
  const shipsAll = shipments.map((s) => withShipSups({ ...s, matched: supOf(s), stage: shipmentStage(s, today), delayDays: s.change ? Math.round(daysBetween(s.change.from, s.change.to)) : 0 }, app.procShipExtraSups || {}));
  const links = linkShipmentsToPOs({ shipments: shipsAll, orders: openOrders, manual: app.procShipPoLinks || {} });
  const poExclude = app.procPoExclude || {};
  const ordersEnriched = enrichOrders({ openOrders, currencyMap, exchangeRates, costMap, leadFor, shipByPo: links.shipByPo, exclude: poExclude, inactiveSkus: inactive });
  const purchBySku = {}, lastSupBySku = {};
  purchaseLines.forEach((l) => {
    if (l.junk) return;
    (purchBySku[l.k] ||= []).push(l);
    if (!lastSupBySku[l.k]) lastSupBySku[l.k] = l;
  });
  const productsAll = computeProducts({
    bom: app.procBom?.kits || {},
    moqPriority: app.procSupInfo?.moq || {},
    usageMarks: app.procUsageMarks || {},
    substitutes: app.procSubstitutes || {},
    usageBySku: usageFromSnapshots({ bom: app.procBom?.kits || {}, stockHistory: sets.stockHistory, purchaseLines, salesLines }),
    salesData,
    excludeCurrentMonth: app.excludeCurrentMonth !== false,
    avgWindowMonths: Number.isFinite(Number(app.procAvgWindow)) && app.procAvgWindow != null ? Number(app.procAvgWindow) : 12,
    stockouts,
    skipStockoutMonths: app.procSkipStockoutMonths !== "0" && app.procSkipStockoutMonths !== 0,
    stockMap,
    minStockMap: app.procurementMinStock || {},
    lastSupBySku,
    supplierMap,
    costMap,
    itemsExtra: sets.procItemsExtra || {},
    currencyMap,
    exchangeRates,
    costHistory: app.procurementCostHistory || {},
    purchBySku,
    leadFor,
    incomingMap: incomingMapOf(openOrders, poExclude),
    overdueByProduct: overdueByProductOf(ordersEnriched),
    moqMap: app.procurementMOQ || {},
    monthsToStock: Number(app.procMonthsToStock) || 2,
    supplierConcentration: supplierConcentrationOf(supplierMap),
    outliers,
    outlierDecisions: decisions,
    orderBlock: app.procOrderBlock || {},
    packOverride: app.procPackSize || {}
  });
  const products = productsAll.filter((p) => !p.inactive);
  const bySup = {};
  products.filter((p) => p.suggestedOrder > 0 && !p.ownMade).forEach((p) => {
    const s = bySup[p.supplier || "\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D9\u05D3\u05D5\u05E2"] ||= { name: p.supplier || "\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D9\u05D3\u05D5\u05E2", n: 0, now: 0, value: 0, lead: p.effectiveLeadTime };
    s.n++;
    if (p.status === "now") s.now++;
    s.value += p.orderCost || 0;
  });
  const toOrder = Object.values(bySup).sort((a, b) => b.now - a.now || b.value - a.value);
  const latePOs = ordersEnriched.filter((o) => o.isOverdue).sort((a, b) => b.daysLate - a.daysLate);
  const lateBySup = {};
  latePOs.forEach((o) => {
    const s = lateBySup[o.supplier || "\u2014"] ||= { name: o.supplier || "\u2014", lines: 0, maxDays: 0, pos: /* @__PURE__ */ new Set(), est: true };
    s.lines++;
    if (!o.overdueEstimated) s.est = false;
    s.maxDays = Math.max(s.maxDays, o.daysLate);
    if (o.poNumber) s.pos.add(o.poNumber);
  });
  const delayed = shipments.map((s) => ({ ...s, stage: shipmentStage(s, today), delayDays: s.change ? Math.round(daysBetween(s.change.from, s.change.to)) : 0 })).filter((s) => s.stage.idx < 2 && s.delayDays > 0).sort((a, b) => b.delayDays - a.delayDays);
  const hist = purchasePriceHistory(purchaseLines.filter((l) => !inactive.has(l.k)));
  const names = app.procurementNames || {};
  const priceUps = priceIncreases(hist, { sinceIso: iso2(now - 7 * DAY_MS) }).map((x) => ({ ...x, name: names[x.k] || hist[x.k]?.[0]?.n || x.k }));
  const excess = excessOf(products, 3);
  const excessValue = excess.reduce((a, p) => a + (p.excessValue || 0), 0);
  const excessPOs = excess.filter((p) => p.poExcess > 0);
  const sum = (a, b) => salesLinesAll.filter((l) => l.d >= a && l.d <= b && l.v > 0).reduce((s, l) => s + l.v, 0);
  const w0 = iso2(now - 6 * DAY_MS), ly0 = iso2(now - (364 + 6) * DAY_MS), ly1 = iso2(now - 364 * DAY_MS);
  const week = { v: sum(w0, today), lastYear: sum(ly0, ly1), from: w0, to: today };
  const productMoves = trendingProducts(salesLinesAll, { now, products, names: app.procurementNames || {}, purchaseLines, stockHistory: sets.stockHistory, currentStock: stockMap, inactive });
  const ret = returnsAnalysis(salesLinesAll, { fromIso: iso2(now - 30 * DAY_MS), toIso: today });
  const returnSpikes = ret.products.filter((p) => !inactive.has(p.k)).filter((p) => p.rate != null && p.rate >= 10 && p.retQ >= 3).slice(0, 8);
  return {
    generatedAt: now,
    today,
    syncAt: app.prioritySyncAt ? Number(app.prioritySyncAt) : null,
    toOrder,
    toOrderTotal: toOrder.reduce((a, s) => a + s.value, 0),
    toOrderNow: products.filter((p) => p.status === "now" && !p.ownMade).length,
    toMake: products.filter((p) => p.ownMade && p.suggestedOrder > 0).length,
    toMakeNow: products.filter((p) => p.ownMade && p.status === "now").length,
    // own-made that is nearly out (under procOwnMadeAlertDays, default 14, or no stock) — the urgent part
    toMakeUrgent: products.filter((p) => p.ownMade && p.status === "now" && ((p.currentStock ?? 0) <= 0 || p.effectiveCoverDays != null && p.effectiveCoverDays < (Number(app.procOwnMadeAlertDays) || 14))).length,
    toMakeList: products.filter((p) => p.ownMade && p.suggestedOrder > 0 && p.currentStock != null).sort((a, b) => (b.status === "now") - (a.status === "now") || (a.effectiveCoverDays ?? 999) - (b.effectiveCoverDays ?? 999)).slice(0, 15).map((p) => ({ name: p.name, sku: p.sku, stock: p.currentStock, coverDays: p.effectiveCoverDays != null ? Math.round(p.effectiveCoverDays) : null, qty: p.suggestedOrder, now: p.status === "now" })),
    latePOs: Object.values(lateBySup).map((s) => ({ ...s, pos: [...s.pos] })).sort((a, b) => b.maxDays - a.maxDays),
    latePOLines: latePOs.length,
    delayed: delayed.slice(0, 10).map((s) => ({ cont: s.cont, file: s.file || "", sup: s.sup, arr: s.arr, from: s.change?.from, delayDays: s.delayDays })),
    priceUps: priceUps.slice(0, 15),
    excessValue,
    excessPOs: excessPOs.slice(0, 10).map((p) => ({ name: p.name, sku: p.sku, supplier: p.supplier, poExcess: p.poExcess, value: p.poExcessValue })),
    excessPOCount: excessPOs.length,
    overview: (() => {
      const lastSale = {};
      salesLinesAll.forEach((l) => {
        if (!l.x && l.k && l.q > 0 && (!lastSale[l.k] || l.d > lastSale[l.k])) lastSale[l.k] = l.d;
      });
      const d90 = iso2(now - 90 * DAY_MS), wk = iso2(now + 7 * DAY_MS);
      let stockValue = 0, cogs = 0, deadValue = 0, deadCount = 0;
      products.forEach((p) => {
        const v = p.unitCost != null ? Math.max(0, p.currentStock || 0) * p.unitCost : 0;
        stockValue += v;
        if (p.unitCost != null) cogs += (p.avgMonthly || 0) * p.unitCost;
        if ((p.currentStock || 0) > 0 && (!lastSale[p.sku] || lastSale[p.sku] < d90)) {
          deadValue += v;
          deadCount++;
        }
      });
      const poPrice = {}, catalog = {};
      ordersEnriched.forEach((o) => {
        if (o.unitPriceOriginal > 0) poPrice[o.productKey] = { p: o.unitPriceOriginal, cur: o.currency || "ILS", po: o.poNumber || "" };
      });
      Object.entries(costMap).forEach(([k, v]) => {
        if (v > 0) catalog[k] = { p: v, cur: currencyMap[k] || "ILS" };
      });
      const blocked = new Set(products.filter((p) => p.orderBlocked).map((p) => p.sku));
      const pc = Object.values(priceCheck(hist, { now, poPrice, catalog, names })).filter((x) => !blocked.has(x.k));
      const active = shipsAll.filter((s) => s.stage.idx <= 2);
      const arriving = active.filter((s) => s.arr && s.arr >= today && s.arr <= wk);
      const inTransit = active.map((s) => ({
        id: s.id,
        sup: s.sups.length ? s.sups.join(" + ") : s.sup || (s.src === "manual" ? s.ref || "\u05DC\u05DC\u05D0 \u05E1\u05E4\u05E7" : ""),
        sups: s.sups,
        fwdSup: s.sup,
        matched: s.sups.length > 0,
        cont: s.cont,
        file: s.file || "",
        arr: s.arr,
        dep: s.dep,
        stage: s.stage.label,
        stageIdx: s.stage.idx,
        sub: s.stage.sub,
        delivery: s.delivery || null,
        fromPort: s.from || "",
        toPort: s.to || "",
        mode: s.mode || "",
        gone: s.gone || null,
        days: s.arr ? Math.round(daysBetween(today, s.arr)) : null,
        delayDays: s.delayDays,
        from: s.change?.from || null,
        pos: links.byShip[s.id] || [],
        thisWeek: !!(s.arr && s.arr >= today && s.arr <= wk)
      })).sort((a, b) => (a.arr || "9999") < (b.arr || "9999") ? -1 : 1);
      return {
        stockValue,
        daysOfInventory: cogs > 0 && stockValue > 0 ? Math.round(stockValue / (cogs / 30)) : null,
        deadValue,
        deadCount,
        excessValue,
        toOrder: products.filter((p) => p.suggestedOrder > 0 && p.currentStock != null && !p.ownMade).length,
        toOrderValue: products.filter((p) => p.suggestedOrder > 0 && p.currentStock != null && !p.ownMade).reduce((a, p) => a + (p.orderCost || 0), 0),
        arrivingWeek: arriving.length,
        delayedCount: delayed.length,
        inTransitCount: active.length,
        inTransit,
        atPort: active.filter((s) => s.stage.idx === 2).length,
        toBook: active.filter((s) => s.stage.idx === 2 && !s.delivery?.booked).length,
        priceHigh: pc.filter((x) => x.verdict === "high").length,
        priceCheck: pc.filter((x) => x.verdict !== "ok").length
      };
    })(),
    allProductsLite: Object.fromEntries(products.filter((p) => /^[AB]/.test(p.abc || "")).map((p) => [p.sku || p.key, { name: p.name, stock: p.currentStock, incoming: p.incomingQty || 0 }])),
    alertSource: {
      stock: products.filter((p) => p.status === "now" && /^[AB]/.test(p.abc || "") && p.avgMonthly > 0).map((p) => ({
        k: p.sku || p.key,
        name: p.name,
        supplier: p.supplier || "",
        ownMade: !!p.ownMade,
        stock: p.currentStock,
        incoming: p.incomingQty || 0,
        coverDays: p.effectiveCoverDays != null ? Math.round(p.effectiveCoverDays) : null,
        leadMonths: p.effectiveLeadTime,
        qty: p.suggestedOrder,
        abc: p.abc,
        ...p.packSize > 1 ? { pack: p.packSize } : {}
      })),
      ships: delayed.map((s) => ({ id: s.id, cont: s.cont, file: s.file || "", sup: s.sup, arr: s.arr, from: s.change?.from, delayDays: s.delayDays }))
    },
    lateShips,
    // customer debts (Priority's obligo, pulled every night): aging by due date and the most overdue customers
    debts: sets.custDebts ? (() => {
      const a = debtAging(sets.custDebts, { today, limits: app.custCreditLimits || {}, skip: skipDebtSet(app.custPolicy || {}) });
      a.customers = a.customers.filter((c) => !c.skipped);
      const notes = app.custDebtNotes || {};
      const lite = (c) => ({ id: c.id, name: c.name, bal: Math.round(c.bal), overdue: c.overdue, maxLate: c.maxLate, oldestDue: c.oldestDue, ord: Math.round(c.ord), doc: Math.round(c.doc) });
      const delays = payDelaysOf(app.custPayLog || {});
      const ancientList = a.customers.filter((c) => c.maxLate > 365 && c.overdue > 0);
      return {
        at: a.at,
        total: a.totals.bal,
        overdue: a.totals.overdue,
        buckets: a.totals.buckets,
        overLimit: a.totals.overLimit,
        top: a.customers.filter((c) => c.maxLate > 60 && c.overdue > 0).slice(0, 10).map(lite),
        // old debt + an open order / delivery note not invoiced yet → check before releasing more goods
        holds: a.customers.filter((c) => c.maxLate > 60 && c.overdue > 0 && (c.ord > 0 || c.doc > 0)).map(lite),
        followDue: a.customers.filter((c) => notes[c.id]?.follow && notes[c.id].follow <= today).map((c) => ({ ...lite(c), follow: notes[c.id].follow, note: notes[c.id].text || "" })),
        // the biggest overdue debts (30+ days, over ₪5K) with no follow-up date — what to chase next (not the ancient ones)
        chase: a.customers.filter((c) => c.maxLate > 30 && c.maxLate <= 365 && c.overdue >= 5e3 && !notes[c.id]?.follow).slice(0, 8).map(lite),
        ancient: { n: ancientList.length, value: Math.round(ancientList.reduce((s2, c) => s2 + c.overdue, 0)) },
        payDelay: delays.global,
        cashIn: expectedCollections(a, delays, { today }),
        skipped: a.totals.skipped
      };
    })() : null,
    // customer policy / watch events of the last 2 days: a customer on "stop credit" / "cash first" who got goods,
    // and what watched customers did (bought, paid, crossed the credit limit)
    custEvents: (() => {
      const pol = app.custPolicy || {}, watch = app.custWatch || {};
      const ids = /* @__PURE__ */ new Set([...Object.keys(watch), ...Object.entries(pol).filter(([, p]) => p?.policy === "stop" || p?.policy === "cash").map(([id]) => id)]);
      if (!ids.size) return [];
      const from2 = new Date(Date.parse(today) - 2 * 864e5).toISOString().slice(0, 10);
      const ev = [];
      const byInv = {};
      salesLines.forEach((l) => {
        const id = String(l.cid || "");
        if (!ids.has(id) || l.d < from2 || !((l.v || 0) > 0)) return;
        const x = byInv[id + "|" + l.inv] ||= { cid: id, name: l.c, inv: l.inv, d: l.d, v: 0 };
        x.v += l.v;
      });
      Object.values(byInv).forEach((x) => {
        const p = pol[x.cid]?.policy;
        if (p === "stop" || p === "cash") ev.push({ kind: "policy", policy: p, ...x });
        else if (watch[x.cid]?.buy) ev.push({ kind: "buy", ...x });
      });
      const log = app.custPayLog || {};
      Object.keys(watch).filter((id) => watch[id]?.pay).forEach((id) => (log[id] || []).filter((e) => e.paid >= from2).forEach((e) => ev.push({ kind: "paid", cid: id, inv: e.iv, d: e.paid, v: e.s })));
      const debtsC = sets.custDebts?.customers || {}, limits = app.custCreditLimits || {};
      Object.keys(watch).filter((id) => watch[id]?.limit && limits[id] && (debtsC[id]?.bal || 0) > limits[id]).forEach((id) => ev.push({ kind: "limit", cid: id, name: debtsC[id].n, v: Math.round(debtsC[id].bal - limits[id]), d: today, inv: "" }));
      ev.forEach((e) => {
        if (!e.name) e.name = debtsC[e.cid]?.n || e.cid;
        e.policyLabel = CREDIT_POLICIES.find((p) => p.id === e.policy)?.label || "";
      });
      return ev;
    })(),
    // VIP / strategic customers whose health dropped
    vipIssues: (() => {
      const pol = app.custPolicy || {};
      const vips = Object.keys(pol).filter((id) => isVip(pol[id]));
      if (!vips.length) return [];
      const set = new Set(vips);
      const by = linesByCustomer(salesLines.filter((l) => set.has(String(l.cid))));
      return vips.map((id) => {
        const h = healthScore(by[id] || [], { today, payLog: (app.custPayLog || {})[id] || [] });
        return h && h.score < 60 ? { cid: id, name: (by[id] || [])[0]?.c || id, score: h.score, why: h.reasons[0]?.t || "" } : null;
      }).filter(Boolean);
    })(),
    // money out: open purchase orders by the supplier's payment terms (the same calculation as the cash-flow chart)
    cashOut: (() => {
      const b = {};
      const cur = today.slice(0, 7);
      orderPayments(ordersEnriched, { manual: app.procPayTerms || {}, supInfo: app.procSupInfo || {} }).forEach((pm) => {
        if (!pm.date) return;
        let m = `${pm.date.getFullYear()}-${String(pm.date.getMonth() + 1).padStart(2, "0")}`;
        if (m < cur) m = cur;
        b[m] = (b[m] || 0) + pm.value;
      });
      return Object.keys(b).sort().map((m) => ({ m, value: Math.round(b[m]) }));
    })(),
    // excess stock, for "who to offer it to" (customer card, the excess view)
    excessItems: excess.filter((p) => p.onHandExcess > 0).slice(0, 400).map((p) => ({ k: p.sku, name: p.name, qty: Math.round(p.onHandExcess), value: Math.round(p.excessValue || 0), months: Math.round(p.coverMonths || 0) })),
    // open PO lines to look at: half a year old with no shipment, or an item that is inactive in Priority
    poIssues: {
      stale: ordersEnriched.filter((o) => o.stale && !o.excluded).map((o) => ({ po: o.poNumber, sup: o.supplier, k: o.productKey, name: o.productName, qty: o.orderedQty, days: o.ageDays })).sort((a, b) => b.days - a.days),
      inactive: ordersEnriched.filter((o) => o.inactiveItem && o.status !== "received").map((o) => ({ po: o.poNumber, sup: o.supplier, k: o.productKey, name: o.productName, qty: o.orderedQty }))
    },
    // stock + open orders already above the plan: part of the open orders can wait
    postpone: products.filter((p) => p.postponeQty > 0 && !p.orderBlocked).map((p) => ({ k: p.sku || p.key, name: p.name, sup: p.supplier || "", qty: p.postponeQty, value: p.unitCost ? Math.round(p.postponeQty * p.unitCost) : null })).sort((a, b) => (b.value || 0) - (a.value || 0)),
    // what the plan expects each product to sell in the first month it covers (saved once a month for the accuracy check)
    forecastSource: productsAll.filter((p) => !p.inactive && !p.isKit && p.sku && (p.demandMonthly >= 1 || /^[AB]/.test(p.abc || "")) && p.demandMonthly > 0).map((p) => {
      const f = p.seasonalityReliable && p.nextMonIdx >= 0 ? Math.max(0.5, Math.min(2, p.seasonalityIdx[p.nextMonIdx] || 1)) : 1;
      return { k: p.sku, plan: Math.round(p.demandMonthly * f * 10) / 10, fc: p.forecastNext };
    }),
    week,
    productsUp: productMoves.up.slice(0, 10),
    productsDown: productMoves.down.slice(0, 6),
    returnSpikes,
    // second warehouse (גדיש): what to bring to the main one — the main has < N days of sales and גדיש has some
    gadishBring: (() => {
      const g = app.whGadish || {};
      if (!Object.keys(g).length) return [];
      const avgDaily = {};
      productsAll.forEach((p) => {
        if (p.sku && p.avgMonthly > 0) avgDaily[p.sku] = p.avgMonthly / 30.4;
      });
      return gadishBringList({ gadish: g, stock: app.procurementStock || {}, names, avgDaily, days: Number(app.whGadishDays) || 14 });
    })(),
    // the website's AI assistant reads these (the email never asks for them)
    ...withDetail ? { detail: {
      products: productsAll.map((p) => ({
        sku: p.sku || "",
        name: p.name,
        supplier: p.supplier || "",
        abc: p.abc || "",
        status: p.status,
        inactive: !!p.inactive,
        ownMade: !!p.ownMade,
        orderBlocked: p.orderBlocked || null,
        stock: p.currentStock,
        incoming: p.incomingQty || 0,
        avgMonthly: p.avgMonthly != null ? Math.round(p.avgMonthly * 10) / 10 : null,
        coverDays: p.effectiveCoverDays,
        leadMonths: p.effectiveLeadTime,
        suggestedOrder: p.suggestedOrder || 0,
        unitCost: p.unitCost != null ? Math.round(p.unitCost * 100) / 100 : null,
        minStock: p.minStock ?? null,
        lifecycle: p.lifecycle || "",
        ...p.packSize > 1 ? { packSize: p.packSize } : {}
      })),
      orders: ordersEnriched.map((o) => ({
        po: o.poNumber || "",
        supplier: o.supplier || "",
        sku: o.productKey || "",
        name: names[o.productKey] || o.productName || "",
        qty: o.orderedQty || 0,
        ordered: o.orderDate || "",
        expected: o.expectedDate || (o.expectedEst ? `~${o.expectedEst} (estimated)` : ""),
        late: o.isOverdue ? o.daysLate : 0,
        valueILS: o.valueILS != null ? Math.round(o.valueILS) : null
      })),
      shipments: shipments.map((s) => {
        const w = withShipSups({ ...s, matched: supOf(s) }, app.procShipExtraSups || {});
        const st = shipmentStage(s, today);
        return {
          container: s.cont || "",
          file: s.file || "",
          supplier: w.sups?.length ? w.sups.join(" + ") : s.sup,
          forwarderName: s.sup,
          from: s.from || "",
          to: s.to || "",
          departed: s.dep || "",
          arrival: s.arr || "",
          stage: st.label,
          received: st.idx === 3,
          delayDays: s.change ? Math.round(daysBetween(s.change.from, s.change.to)) : 0,
          delivery: s.delivery || null
        };
      })
    } } : {}
  };
};
var esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
var ils = (v) => "\u20AA" + Math.round(v || 0).toLocaleString("en-US");
var pctS = (v) => `<span dir="ltr">${v > 0 ? "+" : ""}${v.toFixed(0)}%</span>`;
var moveNoteText = (x) => [
  x.since ? `\u05D1\u05DE\u05DC\u05D0\u05D9 \u05DE-${isoToDisplay(x.since)}` : "",
  x.single ? `\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D1\u05D5\u05D3\u05D3\u05EA \u05E9\u05DC ${x.single.q} \u05D9\u05D7'${x.single.c ? " (" + x.single.c + ")" : ""}` : "",
  x.prevOut >= 7 ? `${x.prevOut} \u05D9\u05DE\u05D9\u05DD \u05D7\u05E1\u05E8 \u05D1\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05E0\u05E1\u05E4\u05E8\u05D5` : ""
].filter(Boolean).join(" \xB7 ");
var moveNote = (x) => {
  const t = moveNoteText(x);
  return t ? " \xB7 " + esc(t) : "";
};
var contCell = (x) => `${esc(x.cont || "\u2014")}${x.file ? `<br><span style="color:#94a3b8;font-size:11px">\u05EA\u05D9\u05E7 ${esc(x.file)}</span>` : ""}`;
var prodLink = (siteUrl, name, sku) => sku && siteUrl ? `<a href="${siteUrl}#sku=${encodeURIComponent(sku)}" style="color:inherit;text-decoration:underline">${esc(name)}</a>` : esc(name);
var renderDigestHtml = (d, { siteUrl }) => {
  const sec = (title, inner, link) => `<tr><td style="padding:18px 22px;border-top:1px solid #e2e8f0">
    <h2 style="margin:0 0 10px;font-size:16px;color:#0f172a">${esc(title)}</h2>${inner}
    ${link ? `<p style="margin:10px 0 0"><a href="${esc(link)}" style="color:#1F5FBF;font-size:13px">\u05E4\u05EA\u05D7 \u05D1\u05D0\u05EA\u05E8 \u2190</a></p>` : ""}</td></tr>`;
  const table = (head, rows) => rows.length ? `<table width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:13px">
    <tr style="background:#f1f5f9;color:#475569">${head.map((h) => `<th align="right" style="font-weight:600">${esc(h)}</th>`).join("")}</tr>
    ${rows.map((r) => `<tr>${r.map((c) => `<td align="right" style="border-bottom:1px solid #f1f5f9">${c}</td>`).join("")}</tr>`).join("")}</table>` : '<p style="margin:0;color:#64748b;font-size:13px">\u05D0\u05D9\u05DF</p>';
  const p = (t) => `<p style="margin:0 0 8px;font-size:14px;color:#334155">${t}</p>`;
  const proc = `${siteUrl}`;
  return `<!doctype html><html dir="rtl" lang="he"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden" dir="rtl">
    <tr><td style="background:#0f172a;color:#fff;padding:18px 22px"><div style="font-size:18px;font-weight:bold">\u05E1\u05D9\u05DB\u05D5\u05DD \u05E9\u05D1\u05D5\u05E2\u05D9 \u2014 \u05E8\u05DB\u05E9 \u05D5\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA</div>
      <div style="font-size:12px;opacity:.75;margin-top:4px">${esc(isoToDisplay(d.today))}${d.syncAt ? ` \xB7 \u05E0\u05EA\u05D5\u05E0\u05D9 Priority \u05DE-${esc(new Date(d.syncAt).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : ""}</div></td></tr>
    ${sec("\u05DE\u05D4 \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05D4\u05E9\u05D1\u05D5\u05E2", p(`<b>${d.toOrderNow}</b> \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05E2\u05DB\u05E9\u05D9\u05D5 \xB7 \u05E9\u05D5\u05D5\u05D9 \u05DE\u05E9\u05D5\u05E2\u05E8 \u05E9\u05DC \u05DB\u05DC \u05D4\u05D4\u05DE\u05DC\u05E6\u05D5\u05EA <b>${ils(d.toOrderTotal)}</b>`) + p("<b>\u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05DE\u05E1\u05E4\u05E7\u05D9\u05DD</b>") + table(["\u05E1\u05E4\u05E7", "\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD", "\u05D3\u05D7\u05D5\u05E3", "\u05E9\u05D5\u05D5\u05D9 \u05DE\u05E9\u05D5\u05E2\u05E8", "\u05D6\u05DE\u05DF \u05D0\u05E1\u05E4\u05E7\u05D4"], d.toOrder.slice(0, 12).map((s) => [esc(s.name), s.n, s.now ? `<b style="color:#C8322B">${s.now}</b>` : "\u2014", s.value ? ils(s.value) : "\u2014", `${s.lead} \u05D7\u05F3`])) + ((d.toMakeList || []).length ? '<div style="height:12px"></div>' + p(`<b>\u05DC\u05D9\u05D9\u05E6\u05D5\u05E8</b> \u2014 ${d.toMake} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD${d.toMakeNow ? ` (\u05DE\u05D4\u05DD <b style="color:#C8322B">${d.toMakeNow}</b> \u05D3\u05D7\u05D5\u05E4\u05D9\u05DD)` : ""}`) + table(["\u05DE\u05D5\u05E6\u05E8", "\u05DE\u05DC\u05D0\u05D9", "\u05DE\u05E1\u05E4\u05D9\u05E7 \u05DC", "\u05DC\u05D9\u05D9\u05E6\u05E8"], d.toMakeList.map((x) => [`${x.now ? '<b style="color:#C8322B">\u25CF</b> ' : ""}${prodLink(siteUrl, x.name, x.k || x.sku)}<br><span style="color:#94a3b8;font-size:11px">${esc(x.sku || "")}</span>`, x.stock ?? "\u2014", x.coverDays == null ? "\u2014" : `${x.coverDays} \u05D9\u05DE\u05D9\u05DD`, `<b>${(x.qty || 0).toLocaleString("en-US")}</b>`])) + (d.toMake > d.toMakeList.length ? p(`<span style="font-size:12px;color:#64748b">\u05D5\u05E2\u05D5\u05D3 ${d.toMake - d.toMakeList.length} \u2014 \u05D1\u05D0\u05EA\u05E8</span>`) : "") : ""), proc)}
    ${sec("\u05DE\u05D4 \u05D1\u05D3\u05E8\u05DA \u2014 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 \u05D5\u05E0\u05D3\u05D7\u05D4", p(`\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E8\u05DB\u05E9 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8: <b>${d.latePOLines}</b> \u05E9\u05D5\u05E8\u05D5\u05EA`) + table(["\u05E1\u05E4\u05E7", "\u05E9\u05D5\u05E8\u05D5\u05EA", "\u05D0\u05D9\u05D7\u05D5\u05E8 \u05DE\u05E8\u05D1\u05D9", "\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA"], d.latePOs.slice(0, 8).map((s) => [esc(s.name), s.lines, `${s.maxDays} \u05D9\u05DE\u05D9\u05DD${s.est ? " (\u05DE\u05E9\u05D5\u05E2\u05E8)" : ""}`, esc(s.pos.slice(0, 4).join(", "))])) + (d.delayed.length ? '<div style="height:10px"></div>' + table(["\u05DE\u05DB\u05D5\u05DC\u05D4 / \u05EA\u05D9\u05E7", "\u05E1\u05E4\u05E7", "\u05D4\u05D2\u05E2\u05D4", "\u05E0\u05D3\u05D7\u05D4"], d.delayed.map((s) => [contCell(s), esc(s.sup), esc(isoToDisplay(s.arr)), `${s.delayDays} \u05D9\u05DE\u05D9\u05DD (\u05D4\u05D9\u05D4 ${esc(isoToDisplay(s.from))})`])) : "") + ((d.lateShips || []).length ? '<div style="height:10px"></div>' + p(`<b>\u05DE\u05E9\u05DC\u05D5\u05D7\u05D9\u05DD \u05D9\u05D3\u05E0\u05D9\u05D9\u05DD (\u05D0\u05D5\u05D5\u05D9\u05E8\u05D9 / \u05E9\u05DC\u05D9\u05D7\u05D5\u05D9\u05D5\u05EA) \u05E9\u05E2\u05D1\u05E8 \u05DE\u05D5\u05E2\u05D3 \u05D4\u05D4\u05D2\u05E2\u05D4 \u05E9\u05DC\u05D4\u05DD \u05D5\u05DC\u05D0 \u05E1\u05D5\u05DE\u05E0\u05D5 \u05E9\u05D4\u05D2\u05D9\u05E2\u05D5:</b> ${d.lateShips.length}`) + table(["\u05E1\u05E4\u05E7", "\u05D7\u05D1\u05E8\u05D4 / \u05DE\u05E1\u05E4\u05E8 \u05DE\u05E2\u05E7\u05D1", "\u05E9\u05DC\u05D1", "\u05D4\u05D9\u05D4 \u05D0\u05DE\u05D5\u05E8 \u05DC\u05D4\u05D2\u05D9\u05E2"], d.lateShips.slice(0, 10).map((x) => [esc(x.sup || "\u2014"), `${esc(x.carrier || "")} <span style="font-family:monospace">${esc(x.track || "")}</span>`, esc(x.status || ""), `${esc(isoToDisplay(x.arr))} (\u05DC\u05E4\u05E0\u05D9 ${x.days} \u05D9\u05DE\u05D9\u05DD)`])) : "") + ((d.poIssues?.stale || []).length ? '<div style="height:10px"></div>' + p(`<b>\u05E9\u05D5\u05E8\u05D5\u05EA \u05E4\u05EA\u05D5\u05D7\u05D5\u05EA \u05D9\u05D5\u05EA\u05E8 \u05DE\u05D7\u05E6\u05D9 \u05E9\u05E0\u05D4 \u05D1\u05DC\u05D9 \u05DE\u05E9\u05DC\u05D5\u05D7 \u05D1\u05D3\u05E8\u05DA</b> \u2014 \u05E2\u05D3\u05D9\u05D9\u05DF \u05E0\u05E1\u05E4\u05E8\u05D5\u05EA \u05DB"\u05D1\u05D3\u05E8\u05DA"; \u05D0\u05DD \u05DC\u05D0 \u05D9\u05D2\u05D9\u05E2\u05D5, \u05DC\u05E1\u05DE\u05DF \u05D1\u05D0\u05EA\u05E8 "\u05DC\u05D0 \u05DC\u05E1\u05E4\u05D5\u05E8": ${d.poIssues.stale.length}`) + table(["\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05E1\u05E4\u05E7", "\u05DE\u05D5\u05E6\u05E8", "\u05DB\u05DE\u05D5\u05EA", "\u05E4\u05EA\u05D5\u05D7\u05D4"], d.poIssues.stale.slice(0, 8).map((x) => [esc(x.po || ""), esc(x.sup || ""), esc(x.name || x.k), x.qty ?? "\u2014", `${x.days} \u05D9\u05DE\u05D9\u05DD`])) : "") + ((d.poIssues?.inactive || []).length ? '<div style="height:10px"></div>' + p(`<b style="color:#C8322B">\u05DE\u05D5\u05E6\u05E8 \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9 \u05D1\u05D4\u05D6\u05DE\u05E0\u05D4 \u05E4\u05EA\u05D5\u05D7\u05D4:</b> ${d.poIssues.inactive.length}`) + table(["\u05D4\u05D6\u05DE\u05E0\u05D4", "\u05E1\u05E4\u05E7", "\u05DE\u05D5\u05E6\u05E8", "\u05DB\u05DE\u05D5\u05EA"], d.poIssues.inactive.slice(0, 8).map((x) => [esc(x.po || ""), esc(x.sup || ""), `${esc(x.name || "")}<br><span style="color:#94a3b8;font-size:11px">${esc(x.k || "")}</span>`, x.qty ?? "\u2014"])) : "") + ((d.postpone || []).length ? '<div style="height:10px"></div>' + p(`<b>\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D3\u05D7\u05D5\u05EA</b> \u2014 \u05D4\u05DE\u05DC\u05D0\u05D9 \u05D5\u05D4\u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05D4\u05E4\u05EA\u05D5\u05D7\u05D5\u05EA \u05DB\u05D1\u05E8 \u05DE\u05E2\u05DC \u05DE\u05D4 \u05E9\u05D4\u05EA\u05DB\u05E0\u05D5\u05DF \u05E6\u05E8\u05D9\u05DA: ${d.postpone.length} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD, \u05E9\u05D5\u05D5\u05D9 ${ils(d.postpone.reduce((a, x) => a + (x.value || 0), 0))}`) + table(["\u05DE\u05D5\u05E6\u05E8", "\u05E1\u05E4\u05E7", "\u05D0\u05E4\u05E9\u05E8 \u05DC\u05D3\u05D7\u05D5\u05EA", "\u05E9\u05D5\u05D5\u05D9"], d.postpone.slice(0, 8).map((x) => [esc(x.name), esc(x.sup || "\u2014"), `${x.qty} \u05D9\u05D7\u05F3`, x.value ? ils(x.value) : "\u2014"])) : ""), proc)}
    ${d.debts ? sec("\u05D7\u05D5\u05D1\u05D5\u05EA \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA", p(`\u05E1\u05DA \u05D4\u05D7\u05D5\u05D1: <b>${ils(d.debts.total)}</b> \xB7 \u05DE\u05D6\u05D4 \u05E2\u05D1\u05E8 \u05DE\u05D5\u05E2\u05D3 \u05D4\u05EA\u05E9\u05DC\u05D5\u05DD: <b style="color:#C8322B">${ils(d.debts.overdue)}</b>${d.debts.overLimit ? ` \xB7 <b>${d.debts.overLimit}</b> \u05DC\u05E7\u05D5\u05D7\u05D5\u05EA \u05DE\u05E2\u05DC \u05EA\u05E7\u05E8\u05EA \u05D4\u05D0\u05E9\u05E8\u05D0\u05D9` : ""}`) + table(DEBT_BUCKETS.map((b) => b.label), [DEBT_BUCKETS.map((b) => ils(d.debts.buckets[b.id] || 0))]) + (d.debts.top.length ? '<div style="height:10px"></div>' + p("<b>\u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 \u05E9\u05DC \u05D9\u05D5\u05EA\u05E8 \u05DE-60 \u05D9\u05D5\u05DD</b>") + table(["\u05DC\u05E7\u05D5\u05D7", "\u05D7\u05D5\u05D1", "\u05D1\u05D0\u05D9\u05D7\u05D5\u05E8", "\u05D4\u05D0\u05D9\u05D7\u05D5\u05E8 \u05D4\u05D2\u05D3\u05D5\u05DC"], d.debts.top.map((c) => [esc(c.name), ils(c.bal), `<b style="color:#C8322B">${ils(c.overdue)}</b>`, `${c.maxLate} \u05D9\u05DE\u05D9\u05DD`])) : ""), proc) : ""}
    ${sec("\u05D4\u05EA\u05D9\u05D9\u05E7\u05E8\u05D5\u05D9\u05D5\u05EA \u05D1\u05D7\u05E9\u05D1\u05D5\u05E0\u05D9\u05D5\u05EA \u05E1\u05E4\u05E7 \u05D4\u05E9\u05D1\u05D5\u05E2", table(["\u05DE\u05D5\u05E6\u05E8", "\u05E1\u05E4\u05E7", "\u05E7\u05D5\u05D3\u05DD", "\u05E2\u05DB\u05E9\u05D9\u05D5", "\u05E9\u05D9\u05E0\u05D5\u05D9"], d.priceUps.map((x) => [prodLink(siteUrl, x.name, x.k || x.sku), esc(x.s), `${x.prevP} ${esc(x.cur)}`, `<b>${x.p} ${esc(x.cur)}</b>`, `<b style="color:#C8322B">${pctS(x.pct)}</b>`])), proc)}
    ${sec("\u05DE\u05DC\u05D0\u05D9 \u05E2\u05D5\u05D3\u05E3", p(`\u05DB\u05E1\u05E3 \u05E9\u05D9\u05D5\u05E9\u05D1 \u05D1\u05DE\u05DC\u05D0\u05D9 \u05E2\u05D5\u05D3\u05E3: <b>${ils(d.excessValue)}</b> \xB7 \u05D4\u05D6\u05DE\u05E0\u05D5\u05EA \u05E4\u05EA\u05D5\u05D7\u05D5\u05EA \u05E2\u05DC \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05D1\u05E2\u05D5\u05D3\u05E3: <b>${d.excessPOCount}</b>`) + table(["\u05DE\u05D5\u05E6\u05E8", "\u05E1\u05E4\u05E7", "\u05D1\u05D4\u05D6\u05DE\u05E0\u05D4 \u05DE\u05D9\u05D5\u05EA\u05E8\u05EA", "\u05E9\u05D5\u05D5\u05D9"], d.excessPOs.map((x) => [prodLink(siteUrl, x.name, x.k || x.sku), esc(x.supplier || "\u2014"), `${x.poExcess} \u05D9\u05D7\u05F3`, x.value ? ils(x.value) : "\u2014"])), proc)}
    ${sec("\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA", p(`7 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD: <b>${ils(d.week.v)}</b>${d.week.lastYear ? ` \xB7 \u05D0\u05D5\u05EA\u05D5 \u05E9\u05D1\u05D5\u05E2 \u05D0\u05E9\u05EA\u05E7\u05D3 ${ils(d.week.lastYear)} (<b>${pctS((d.week.v / d.week.lastYear - 1) * 100)}</b>)` : ""}`) + ((d.productsUp || []).length ? '<div style="height:6px"></div>' + p("<b>\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05D1\u05E2\u05DC\u05D9\u05D9\u05D4</b> \u2014 \u05E0\u05DE\u05DB\u05E8 \u05D1-30 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD \u05DE\u05D5\u05DC \u05D4\u05DE\u05DE\u05D5\u05E6\u05E2 \u05D4\u05D7\u05D5\u05D3\u05E9\u05D9 \u05D4\u05E8\u05D2\u05D9\u05DC \u05E9\u05DC\u05D5 \u05D1\u05E9\u05E0\u05D4 \u05E9\u05DC\u05E4\u05E0\u05D9 (\u05DE\u05D0\u05D6 \u05E9\u05D4\u05D2\u05D9\u05E2 \u05DC\u05DE\u05DC\u05D0\u05D9, \u05D1\u05DC\u05D9 \u05D9\u05DE\u05D9\u05DD \u05E9\u05D4\u05D9\u05D4 \u05D7\u05E1\u05E8)") + table(["\u05DE\u05D5\u05E6\u05E8", "30 \u05D9\u05D5\u05DD", "\u05DE\u05DE\u05D5\u05E6\u05E2 \u05E8\u05D2\u05D9\u05DC \u05DC\u05D7\u05D5\u05D3\u05E9", "\u05E9\u05D9\u05E0\u05D5\u05D9", "\u05DE\u05DC\u05D0\u05D9 \u05DE\u05E1\u05E4\u05D9\u05E7 \u05DC"], d.productsUp.map((x) => [`${prodLink(siteUrl, x.name, x.k || x.sku)}<br><span style="color:#94a3b8;font-size:11px">${esc(x.k)}${moveNote(x)}</span>`, x.q.toLocaleString("en-US"), x.isNew ? "\u05D7\u05D3\u05E9" : x.noPrev ? "\u05DC\u05D0 \u05E0\u05DE\u05DB\u05E8" : x.prevQ.toLocaleString("en-US"), x.pct != null ? `<b style="color:#2E8B57">${pctS(x.pct)}</b>` : "\u2014", x.coverWeeks == null ? "\u2014" : x.coverWeeks < 4 ? `<b style="color:#C8322B">${x.coverWeeks} \u05E9\u05D1\u05D5\u05E2\u05D5\u05EA</b>` : `${x.coverWeeks} \u05E9\u05D1\u05D5\u05E2\u05D5\u05EA`])) : "") + ((d.productsDown || []).length ? '<div style="height:10px"></div>' + p("<b>\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05D1\u05D9\u05E8\u05D9\u05D3\u05D4</b> \u2014 \u05D0\u05D5\u05EA\u05D5 \u05D7\u05D9\u05E9\u05D5\u05D1; \u05DE\u05D5\u05E6\u05E8 \u05E9\u05D4\u05D9\u05D4 \u05D7\u05E1\u05E8 \u05D1\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05DE\u05D5\u05E4\u05D9\u05E2 \u05DB\u05D0\u05DF") + table(["\u05DE\u05D5\u05E6\u05E8", "30 \u05D9\u05D5\u05DD", "\u05DE\u05DE\u05D5\u05E6\u05E2 \u05E8\u05D2\u05D9\u05DC \u05DC\u05D7\u05D5\u05D3\u05E9", "\u05E9\u05D9\u05E0\u05D5\u05D9"], d.productsDown.map((x) => [`${prodLink(siteUrl, x.name, x.k || x.sku)}<br><span style="color:#94a3b8;font-size:11px">${esc(x.k)}${moveNote(x)}</span>`, x.q.toLocaleString("en-US"), x.prevQ.toLocaleString("en-US"), `<b style="color:#C8322B">${pctS(x.pct)}</b>`])) : "") + (d.returnSpikes.length ? '<div style="height:6px"></div>' + p("<b>\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05E2\u05DD \u05D4\u05E8\u05D1\u05D4 \u05D4\u05D7\u05D6\u05E8\u05D5\u05EA \u05D1-30 \u05D4\u05D9\u05DE\u05D9\u05DD \u05D4\u05D0\u05D7\u05E8\u05D5\u05E0\u05D9\u05DD:</b>") + table(["\u05DE\u05D5\u05E6\u05E8", "\u05E0\u05DE\u05DB\u05E8\u05D5", "\u05D7\u05D6\u05E8\u05D5", "\u05D0\u05D7\u05D5\u05D6"], d.returnSpikes.map((x) => [esc(x.n), x.soldQ, x.retQ, `<b style="color:#C8322B">${x.rate.toFixed(0)}%</b>`])) : ""), proc)}
    <tr><td style="padding:14px 22px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:11px">\u05E0\u05E9\u05DC\u05D7 \u05D0\u05D5\u05D8\u05D5\u05DE\u05D8\u05D9\u05EA \u05DB\u05DC \u05D9\u05D5\u05DD \u05E8\u05D0\u05E9\u05D5\u05DF \u05DE\u05D4\u05D0\u05EA\u05E8 BizData \xB7 \u05D4\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05DE-Priority (\u05E7\u05E8\u05D9\u05D0\u05D4 \u05D1\u05DC\u05D1\u05D3)</td></tr>
  </table></td></tr></table></body></html>`;
};
var pickAlerts = (d, sent = {}, { now = Date.now(), repeatDays = 14 } = {}) => {
  const fresh = (key) => !sent[key] || now - Date.parse(sent[key]) > repeatDays * 864e5;
  const stock = (d.alertSource?.stock || []).filter((x) => fresh(`stock:${x.k}`)).sort((x, y) => String(x.abc).localeCompare(String(y.abc)) || (x.coverDays ?? 999) - (y.coverDays ?? 999));
  const ships = (d.alertSource?.ships || []).filter((x) => !sent[`ship:${x.id}:${x.arr}`]);
  return { stock, ships, keys: [...stock.map((x) => `stock:${x.k}`), ...ships.map((x) => `ship:${x.id}:${x.arr}`)] };
};
var isSnoozed = (x, snooze = {}, todayIso) => {
  const z = snooze[x.k];
  if (!z) return false;
  if (z.until) return z.until >= todayIso;
  if (z.untilStock) return !((x.stock ?? 0) > (z.stock ?? 0));
  return false;
};
var pickMorningAlerts = (d, state = {}, snooze = {}, { now = Date.now(), ownMadeDays = 14, todayDone = {} } = {}) => {
  const today = new Date(now).toISOString().slice(0, 10);
  const prevTasks = new Set(state.taskKeys || []);
  const taskList = buildTasks(d, { done: todayDone, today }).tasks.filter((t) => t.kind !== "order" && t.kind !== "make");
  const tasks = taskList.map((t) => ({ ...t, isNew: !prevTasks.has(t.key) }));
  const prev = state.items || {};
  const all = d.alertSource?.stock || [];
  const snoozed = all.filter((x) => isSnoozed(x, snooze, today));
  const urgentEnough = (x) => !x.ownMade || (x.stock ?? 0) <= 0 || x.coverDays != null && x.coverDays < ownMadeDays;
  const current = all.filter((x) => !isSnoozed(x, snooze, today) && urgentEnough(x)).map((x) => {
    const p = prev[x.k];
    const since = p?.since || today;
    return { ...x, isNew: !p, since, days: Math.max(0, Math.round((Date.parse(today) - Date.parse(since)) / 864e5)) };
  }).sort((a, b) => b.isNew - a.isNew || String(a.abc).localeCompare(String(b.abc)) || (a.coverDays ?? 999) - (b.coverDays ?? 999));
  const inNow = new Set(all.map((x) => x.k));
  const resolved = Object.entries(prev).filter(([k]) => !inNow.has(k)).map(([k, p]) => {
    const cur = (d.allProductsLite || {})[k] || {};
    const why = (cur.incoming || 0) > (p.incoming || 0) ? "\u05E0\u05E4\u05EA\u05D7\u05D4 \u05D4\u05D6\u05DE\u05E0\u05D4" : (cur.stock ?? 0) > (p.stock ?? 0) ? "\u05D4\u05DE\u05DC\u05D0\u05D9 \u05E2\u05DC\u05D4" : "\u05DB\u05D1\u05E8 \u05DC\u05D0 \u05D1\u05E1\u05D9\u05DB\u05D5\u05DF";
    return { k, name: p.name || cur.name || k, why };
  });
  const items = {};
  [...current, ...snoozed].forEach((x) => {
    items[x.k] = { since: prev[x.k]?.since || today, stock: x.stock ?? null, incoming: x.incoming || 0, name: x.name };
  });
  const buy = current.filter((x) => !x.ownMade), make = current.filter((x) => x.ownMade);
  const groups = {};
  buy.forEach((x) => {
    (groups[x.supplier || "\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D9\u05D3\u05D5\u05E2"] ||= []).push(x);
  });
  const bySupplier = Object.entries(groups).map(([name, items2]) => ({ name, items: items2, newCount: items2.filter((x) => x.isNew).length, minCover: Math.min(...items2.map((x) => x.coverDays ?? 999)) })).sort((a, b) => (b.newCount > 0) - (a.newCount > 0) || a.minCover - b.minCover || b.items.length - a.items.length);
  return { current, buy, make, bySupplier, ownMadeDays, resolved, snoozedCount: snoozed.length, lateShips: d.lateShips || [], tasks, nextState: { items, lastSent: state.lastSent || null, taskKeys: taskList.map((t) => t.key) } };
};
var renderStatusRow = (st) => {
  if (!st) return "";
  const fmtD = (iso2) => {
    try {
      return new Date(iso2).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return "\u2014";
    }
  };
  const bits = [
    `\u05E1\u05E0\u05DB\u05E8\u05D5\u05DF \u05D0\u05D7\u05E8\u05D5\u05DF \u05E9\u05D4\u05E6\u05DC\u05D9\u05D7: <b>${st.lastOk ? esc(fmtD(st.lastOk)) : "\u2014"}</b>`,
    st.quotaPct != null ? `\u05DE\u05DB\u05E1\u05EA \u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9 \u05D4\u05D7\u05D5\u05D3\u05E9: <b>${Math.round(st.quotaPct)}%</b>` : "",
    st.expiryDays != null ? `\u05DE\u05E9\u05EA\u05DE\u05E9 \u05D4-API \u05D1\u05EA\u05D5\u05E7\u05E3 \u05E2\u05D5\u05D3 <b>${st.expiryDays}</b> \u05D9\u05DE\u05D9\u05DD` : ""
  ].filter(Boolean);
  const warn = (st.warn || []).map((w) => `<div style="color:#C8322B;font-weight:bold;margin-top:4px">\u26A0 ${esc(w)}</div>`).join("");
  return `<tr><td style="padding:10px 18px;background:${warn ? "#fef2f2" : "#f8fafc"};border-top:1px solid #e2e8f0;font-size:12px;color:#475569">\u05DE\u05E6\u05D1 \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA: ${bits.join(" \xB7 ")}${warn}</td></tr>`;
};
var renderMorningHtml = (m, ships = [], { siteUrl, gadish = [], status = null }) => {
  const row = (cells) => `<tr>${cells.map((c) => `<td align="right" style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:13px;vertical-align:top">${c}</td>`).join("")}</tr>`;
  const head = (cells) => `<tr style="background:#f1f5f9;color:#475569">${cells.map((c) => `<th align="right" style="padding:6px;font-size:12px;font-weight:600">${esc(c)}</th>`).join("")}</tr>`;
  const tag = (x) => x.isNew ? '<span style="background:#C8322B;color:#fff;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:bold">\u05D7\u05D3\u05E9</span> ' : `<span style="color:#b45309;font-size:11px;font-weight:bold">\u05D1\u05E8\u05E9\u05D9\u05DE\u05D4 ${x.days} ${x.days === 1 ? "\u05D9\u05D5\u05DD" : "\u05D9\u05DE\u05D9\u05DD"}</span> `;
  const itemRow = (x, verb) => row([
    `${tag(x)}<b>${prodLink(siteUrl, x.name, x.k || x.sku)}</b><br><span style="color:#94a3b8;font-size:11px">${esc(x.k)}</span>`,
    x.stock ?? "\u2014",
    x.incoming || "\u2014",
    x.coverDays == null ? "\u2014" : `<b style="color:#C8322B">${x.coverDays} \u05D9\u05DE\u05D9\u05DD</b>`,
    `<b>${(x.qty || 0).toLocaleString("en-US")}</b> ${verb}${x.pack > 1 && x.qty > 0 ? `<br><span style="color:#64748b;font-size:11px">${Math.round(x.qty / x.pack * 10) / 10} \u05D0\u05E8\u05D9\u05D6\u05D5\u05EA \u05E9\u05DC ${x.pack}</span>` : ""}`
  ]);
  const cols = (verb) => head(["\u05DE\u05D5\u05E6\u05E8", "\u05DE\u05DC\u05D0\u05D9", "\u05D1\u05D3\u05E8\u05DA", "\u05DE\u05E1\u05E4\u05D9\u05E7 \u05DC", verb]);
  const buy = m.buy || m.current.filter((x) => !x.ownMade), make = m.make || m.current.filter((x) => x.ownMade);
  let shown = 0;
  const LIMIT = 60;
  const supBlocks = (m.bySupplier || []).map((g) => {
    if (shown >= LIMIT) return "";
    const items = g.items.slice(0, Math.max(0, LIMIT - shown));
    shown += items.length;
    return `<tr><td colspan="5" style="padding:10px 6px 4px;font-size:14px;font-weight:bold;color:#0f172a;border-bottom:2px solid #e2e8f0"><bdi>${esc(g.name)}</bdi> <span style="font-weight:normal;color:#64748b;font-size:12px">\u2014 ${g.items.length === 1 ? "\u05DE\u05D5\u05E6\u05E8 \u05D0\u05D7\u05D3" : `${g.items.length} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD`}${g.newCount ? `, ${g.newCount === 1 ? "\u05D7\u05D3\u05E9 \u05D0\u05D7\u05D3" : `${g.newCount} \u05D7\u05D3\u05E9\u05D9\u05DD`}` : ""}</span></td></tr>` + items.map((x) => itemRow(x, "\u05DC\u05D4\u05D6\u05DE\u05D9\u05DF")).join("");
  }).join("");
  const shipRows = ships.map((x) => row([contCell(x), esc(x.sup), esc(isoToDisplay(x.from || "")), `<b>${esc(isoToDisplay(x.arr || ""))}</b>`, `<b style="color:#C8322B">+${x.delayDays} \u05D9\u05DE\u05D9\u05DD</b>`]));
  const newCount = m.current.filter((x) => x.isNew).length;
  const title = [buy.length ? `${buy.length} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05DE-${(m.bySupplier || []).length} \u05E1\u05E4\u05E7\u05D9\u05DD` : "", make.length ? `${make.length} \u05DC\u05D9\u05D9\u05E6\u05D5\u05E8` : "", (m.lateShips || []).length ? `${m.lateShips.length} \u05DE\u05E9\u05DC\u05D5\u05D7\u05D9\u05DD \u05E9\u05E2\u05D1\u05E8 \u05DE\u05D5\u05E2\u05D3\u05DD` : ""].filter(Boolean).join(" \xB7 ") || "\u05D4\u05DB\u05DC \u05D8\u05D5\u05E4\u05DC";
  return `<!doctype html><html dir="rtl" lang="he"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 8px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:660px;width:100%;background:#fff;border-radius:12px;overflow:hidden" dir="rtl">
  <tr><td style="background:#C8322B;color:#fff;padding:14px 18px;font-size:17px;font-weight:bold">\u05EA\u05D6\u05DB\u05D5\u05E8\u05EA \u05D1\u05D5\u05E7\u05E8 \u2014 ${esc(title)}${newCount ? ` <span style="font-size:13px;font-weight:normal">(${newCount} \u05D7\u05D3\u05E9\u05D9\u05DD)</span>` : ""}</td></tr>
  ${(m.tasks || []).length ? (() => {
    const KIND = { policy: ["\u05DE\u05D3\u05D9\u05E0\u05D9\u05D5\u05EA \u05DC\u05E7\u05D5\u05D7", "#C8322B"], watch: ["\u05DE\u05E2\u05E7\u05D1 \u05DC\u05E7\u05D5\u05D7", "#2E8B57"], vip: ["\u05DC\u05E7\u05D5\u05D7 VIP", "#D9822B"], hold: ["\u05DC\u05D1\u05D3\u05D5\u05E7 \u05DC\u05E4\u05E0\u05D9 \u05E9\u05DE\u05E9\u05D7\u05E8\u05E8\u05D9\u05DD \u05E1\u05D7\u05D5\u05E8\u05D4", "#C8322B"], collect: ["\u05DC\u05D2\u05D1\u05D5\u05EA", "#C8322B"], receive: ["\u05DC\u05E7\u05D1\u05DC", "#2E8B57"], late: ["\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8", "#D9822B"], check: ["\u05DC\u05D1\u05D3\u05D5\u05E7", "#64748b"] };
    const list = m.tasks.slice().sort((a, b) => b.isNew - a.isNew).slice(0, 15);
    return `<tr><td style="padding:14px 18px"><h2 style="margin:0 0 4px;font-size:15px;color:#0f172a">\u05DE\u05E9\u05D9\u05DE\u05D5\u05EA \u05D4\u05D9\u05D5\u05DD (${m.tasks.length})</h2>
    <p style="margin:0 0 8px;font-size:12px;color:#64748b">\u05DE\u05DB\u05DC \u05D4\u05DE\u05E2\u05E8\u05DB\u05EA \u2014 \u05DC\u05E4\u05D9 \u05DB\u05DE\u05D4 \u05DB\u05E1\u05E3 \u05E2\u05DC \u05D4\u05DB\u05E3. \u05D1\u05D0\u05EA\u05E8, \u05D1"\u05D4\u05D9\u05D5\u05DD \u05E9\u05DC\u05D9", \u05D0\u05E4\u05E9\u05E8 \u05DC\u05E1\u05DE\u05DF "\u05D8\u05D5\u05E4\u05DC" \u05D0\u05D5 "\u05D3\u05D7\u05D4".</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${list.map((t) => row([`<span style="color:${KIND[t.kind]?.[1] || "#64748b"};font-size:11px;font-weight:bold">${esc(KIND[t.kind]?.[0] || "")}</span>${t.isNew ? ' <span style="background:#C8322B;color:#fff;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:bold">\u05D7\u05D3\u05E9</span>' : ""}<br><b>${esc(t.title)}</b><br><span style="color:#64748b;font-size:12px">${esc(t.sub)}</span>`])).join("")}</table>
    ${m.tasks.length > list.length ? `<p style="margin:6px 0 0;font-size:12px;color:#64748b">\u05D5\u05E2\u05D5\u05D3 ${m.tasks.length - list.length} \u05D1\u05D0\u05EA\u05E8</p>` : ""}</td></tr>`;
  })() : ""}
  ${m.resolved.length ? `<tr><td style="padding:12px 18px;background:#f0fdf4;font-size:13px;color:#166534"><b>\u05D8\u05D5\u05E4\u05DC\u05D5 \u05DE\u05D0\u05D6 \u05D0\u05EA\u05DE\u05D5\u05DC:</b> ${m.resolved.map((r) => `${esc(r.name)} \u2014 ${esc(r.why)}`).join(" \xB7 ")}</td></tr>` : ""}
  ${buy.length ? `<tr><td style="padding:14px 18px"><h2 style="margin:0 0 4px;font-size:15px;color:#0f172a">\u05DC\u05D4\u05D6\u05DE\u05D9\u05DF \u05DE\u05E1\u05E4\u05E7\u05D9\u05DD</h2>
    <p style="margin:0 0 8px;font-size:12px;color:#64748b">\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05DE\u05E8\u05DB\u05D6\u05D9\u05D9\u05DD (A/B) \u05E9\u05D4\u05DE\u05DC\u05D0\u05D9 + \u05DE\u05D4 \u05E9\u05D1\u05D3\u05E8\u05DA \u05DC\u05D0 \u05D9\u05D7\u05D6\u05D9\u05E7 \u05E2\u05D3 \u05E9\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D7\u05D3\u05E9\u05D4 \u05EA\u05D2\u05D9\u05E2 \u2014 \u05DC\u05E4\u05D9 \u05E1\u05E4\u05E7. \u05DB\u05DC \u05DE\u05D5\u05E6\u05E8 \u05E0\u05E9\u05D0\u05E8 \u05DB\u05D0\u05DF \u05DB\u05DC \u05D1\u05D5\u05E7\u05E8 \u05E2\u05D3 \u05E9\u05E0\u05E4\u05EA\u05D7\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4 \u05D0\u05D5 \u05E9\u05D4\u05DE\u05DC\u05D0\u05D9 \u05E2\u05D5\u05DC\u05D4.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${cols("\u05DE\u05D5\u05DE\u05DC\u05E5")}${supBlocks}</table>${buy.length > shown ? `<p style="margin:8px 0 0;font-size:12px;color:#64748b">\u05D5\u05E2\u05D5\u05D3 ${buy.length - shown} \u2014 \u05D4\u05E8\u05E9\u05D9\u05DE\u05D4 \u05D4\u05DE\u05DC\u05D0\u05D4 \u05D1\u05D0\u05EA\u05E8</p>` : ""}</td></tr>` : ""}
  ${make.length ? `<tr><td style="padding:14px 18px;border-top:1px solid #e2e8f0"><h2 style="margin:0 0 4px;font-size:15px;color:#475569">\u05DC\u05D9\u05D9\u05E6\u05D5\u05E8 \u2014 \u05E4\u05D7\u05D5\u05EA \u05D3\u05D7\u05D5\u05E3</h2>
    <p style="margin:0 0 8px;font-size:12px;color:#64748b">\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9 \u05E9\u05E0\u05E9\u05D0\u05E8 \u05DC\u05D5 \u05DE\u05DC\u05D0\u05D9 \u05DC\u05E4\u05D7\u05D5\u05EA \u05DE-${m.ownMadeDays || 14} \u05D9\u05D5\u05DD (\u05D0\u05D5 \u05E9\u05E0\u05D2\u05DE\u05E8).</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${cols("\u05DC\u05D9\u05D9\u05E6\u05E8")}${make.slice(0, 25).map((x) => itemRow(x, "\u05DC\u05D9\u05D9\u05E6\u05E8")).join("")}</table></td></tr>` : ""}
  ${gadish.length ? `<tr><td style="padding:14px 18px;border-top:1px solid #e2e8f0"><h2 style="margin:0 0 8px;font-size:15px;color:#0f172a">\u05DC\u05D4\u05D1\u05D9\u05D0 \u05DE\u05D2\u05D3\u05D9\u05E9 \u05DC\u05DE\u05D2\u05D3\u05DC \u05D4\u05E2\u05DE\u05E7 (${gadish.length})</h2>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${head(["\u05DE\u05D5\u05E6\u05E8", "\u05D1\u05DE\u05D2\u05D3\u05DC \u05D4\u05E2\u05DE\u05E7", "\u05D1\u05D2\u05D3\u05D9\u05E9", "\u05DC\u05D4\u05D1\u05D9\u05D0"])}${gadish.slice(0, 25).map((x) => row([`<b>${prodLink(siteUrl, x.n || x.k, x.k)}</b><br><span style="color:#94a3b8;font-size:11px">${esc(x.k)}${x.perDay ? ` \xB7 \u05DE\u05E1\u05E4\u05D9\u05E7 \u05DC\u05DB-${x.coverDays} \u05D9\u05DE\u05D9\u05DD` : ""}</span>`, Math.round(x.main * 100) / 100, Math.round(x.gadish * 100) / 100, `<b>${Math.round(x.qty * 100) / 100}</b>`])).join("")}</table></td></tr>` : ""}
  ${(m.lateShips || []).length ? `<tr><td style="padding:14px 18px;border-top:1px solid #e2e8f0"><h2 style="margin:0 0 4px;font-size:15px;color:#0f172a">\u05DE\u05E9\u05DC\u05D5\u05D7\u05D9\u05DD (\u05D0\u05D5\u05D5\u05D9\u05E8\u05D9 / \u05E9\u05DC\u05D9\u05D7\u05D5\u05D9\u05D5\u05EA) \u05E9\u05E2\u05D1\u05E8 \u05DE\u05D5\u05E2\u05D3 \u05D4\u05D4\u05D2\u05E2\u05D4 \u05E9\u05DC\u05D4\u05DD (${m.lateShips.length})</h2>
    <p style="margin:0 0 8px;font-size:12px;color:#64748b">\u05DC\u05D0 \u05E1\u05D5\u05DE\u05E0\u05D5 \u05D1\u05D0\u05EA\u05E8 \u05DB"\u05D4\u05D2\u05D9\u05E2". \u05D0\u05DD \u05D4\u05D2\u05D9\u05E2\u05D5 \u2014 \u05DE\u05E1\u05DE\u05E0\u05D9\u05DD \u05D1\u05D0\u05EA\u05E8; \u05D0\u05DD \u05DC\u05D0 \u2014 \u05DE\u05E2\u05D3\u05DB\u05E0\u05D9\u05DD \u05EA\u05D0\u05E8\u05D9\u05DA \u05D7\u05D3\u05E9.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${head(["\u05E1\u05E4\u05E7", "\u05D7\u05D1\u05E8\u05D4 / \u05DE\u05E1\u05E4\u05E8 \u05DE\u05E2\u05E7\u05D1", "\u05E9\u05DC\u05D1", "\u05D4\u05D9\u05D4 \u05D0\u05DE\u05D5\u05E8 \u05DC\u05D4\u05D2\u05D9\u05E2"])}${m.lateShips.slice(0, 20).map((x) => row([`<b>${esc(x.sup || "\u2014")}</b>`, `${esc(x.carrier || "")}<br><span style="font-family:monospace;font-size:12px">${esc(x.track || "")}</span>`, esc(x.status || ""), `<b style="color:#C8322B">${esc(isoToDisplay(x.arr || ""))}</b><br><span style="font-size:11px;color:#64748b">\u05DC\u05E4\u05E0\u05D9 ${x.days} \u05D9\u05DE\u05D9\u05DD</span>`])).join("")}</table></td></tr>` : ""}
  ${ships.length ? `<tr><td style="padding:14px 18px;border-top:1px solid #e2e8f0"><h2 style="margin:0 0 8px;font-size:15px;color:#0f172a">\u05DE\u05E9\u05DC\u05D5\u05D7\u05D9\u05DD \u05E9\u05E0\u05D3\u05D7\u05D5 (${ships.length})</h2>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${head(["\u05DE\u05DB\u05D5\u05DC\u05D4", "\u05E1\u05E4\u05E7", "\u05D4\u05D9\u05D4", "\u05E2\u05DB\u05E9\u05D9\u05D5", "\u05D3\u05D7\u05D9\u05D9\u05D4"])}${shipRows.join("")}</table></td></tr>` : ""}
  ${renderStatusRow(status)}
  <tr><td style="padding:12px 18px;border-top:1px solid #e2e8f0"><a href="${esc(siteUrl)}" style="color:#1F5FBF;font-size:13px">\u05E4\u05EA\u05D7 \u05D1\u05D0\u05EA\u05E8 \u2190</a>
    <span style="color:#94a3b8;font-size:11px"> \xB7 \u05DE\u05D5\u05E6\u05E8 \u05E9\u05DC\u05D0 \u05E8\u05D5\u05E6\u05D9\u05DD \u05E2\u05DC\u05D9\u05D5 \u05EA\u05D6\u05DB\u05D5\u05E8\u05EA: \u05D1\u05DB\u05E8\u05D8\u05D9\u05E1 \u05D4\u05DE\u05D5\u05E6\u05E8 \u05D1\u05D0\u05EA\u05E8 \u2014 "\u05D0\u05DC \u05EA\u05D6\u05DB\u05D9\u05E8 \u05DC\u05D9" \u05D0\u05D5 "\u05DC\u05E4\u05D9 \u05D4\u05D6\u05DE\u05E0\u05D4"${m.snoozedCount ? ` \xB7 ${m.snoozedCount} \u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05DE\u05D5\u05E9\u05EA\u05E7\u05D9\u05DD \u05DB\u05E8\u05D2\u05E2` : ""}</span></td></tr>
  </table></td></tr></table></body></html>`;
};
var renderAlertsHtml = (a, { siteUrl }) => {
  const row = (cells) => `<tr>${cells.map((c) => `<td align="right" style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:13px">${c}</td>`).join("")}</tr>`;
  const head = (cells) => `<tr style="background:#f1f5f9;color:#475569">${cells.map((c) => `<th align="right" style="padding:6px;font-size:12px;font-weight:600">${esc(c)}</th>`).join("")}</tr>`;
  const stockRows = a.stock.slice(0, 25).map((x) => row([
    `<b>${prodLink(siteUrl, x.name, x.k || x.sku)}</b><br><span style="color:#94a3b8;font-size:11px">${esc(x.k)} \xB7 ${esc(x.ownMade ? "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9" : x.supplier || "\u05E1\u05E4\u05E7 \u05DC\u05D0 \u05D9\u05D3\u05D5\u05E2")}</span>`,
    x.stock ?? "\u2014",
    x.incoming || "\u2014",
    x.coverDays == null ? "\u2014" : `<b style="color:#C8322B">${x.coverDays} \u05D9\u05DE\u05D9\u05DD</b>`,
    `${x.leadMonths} \u05D7\u05F3`,
    `<b>${(x.qty || 0).toLocaleString("en-US")}</b> ${x.ownMade ? "\u05DC\u05D9\u05D9\u05E6\u05E8" : "\u05DC\u05D4\u05D6\u05DE\u05D9\u05DF"}`
  ]));
  const shipRows = a.ships.map((x) => row([contCell(x), esc(x.sup), esc(isoToDisplay(x.from || "")), `<b>${esc(isoToDisplay(x.arr || ""))}</b>`, `<b style="color:#C8322B">+${x.delayDays} \u05D9\u05DE\u05D9\u05DD</b>`]));
  return `<!doctype html><html dir="rtl" lang="he"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 8px">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#fff;border-radius:12px;overflow:hidden" dir="rtl">
  <tr><td style="background:#C8322B;color:#fff;padding:14px 18px;font-size:17px;font-weight:bold">\u05D4\u05EA\u05E8\u05D0\u05D4 \u2014 \u05D3\u05D5\u05E8\u05E9 \u05D8\u05D9\u05E4\u05D5\u05DC \u05E2\u05DB\u05E9\u05D9\u05D5</td></tr>
  ${a.stock.length ? `<tr><td style="padding:14px 18px"><h2 style="margin:0 0 8px;font-size:15px;color:#0f172a">\u05DE\u05D5\u05E6\u05E8\u05D9\u05DD \u05DE\u05E8\u05DB\u05D6\u05D9\u05D9\u05DD \u05E9\u05E2\u05D5\u05DE\u05D3\u05D9\u05DD \u05DC\u05D4\u05D9\u05D2\u05DE\u05E8 (${a.stock.length})</h2>
    <p style="margin:0 0 8px;font-size:13px;color:#475569">\u05D4\u05DE\u05DC\u05D0\u05D9 + \u05DE\u05D4 \u05E9\u05D1\u05D3\u05E8\u05DA \u05DC\u05D0 \u05D9\u05D7\u05D6\u05D9\u05E7 \u05E2\u05D3 \u05E9\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D7\u05D3\u05E9\u05D4 \u05EA\u05D2\u05D9\u05E2.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${head(["\u05DE\u05D5\u05E6\u05E8", "\u05DE\u05DC\u05D0\u05D9", "\u05D1\u05D3\u05E8\u05DA", "\u05DE\u05E1\u05E4\u05D9\u05E7 \u05DC", "\u05D6\u05DE\u05DF \u05D0\u05E1\u05E4\u05E7\u05D4", "\u05DE\u05D5\u05DE\u05DC\u05E5"])}${stockRows.join("")}</table>${a.stock.length > 25 ? `<p style="margin:8px 0 0;font-size:12px;color:#64748b">\u05D5\u05E2\u05D5\u05D3 ${a.stock.length - 25} \u2014 \u05D4\u05E8\u05E9\u05D9\u05DE\u05D4 \u05D4\u05DE\u05DC\u05D0\u05D4 \u05D1\u05D0\u05EA\u05E8</p>` : ""}</td></tr>` : ""}
  ${a.ships.length ? `<tr><td style="padding:14px 18px;border-top:1px solid #e2e8f0"><h2 style="margin:0 0 8px;font-size:15px;color:#0f172a">\u05DE\u05E9\u05DC\u05D5\u05D7\u05D9\u05DD \u05E9\u05E0\u05D3\u05D7\u05D5 (${a.ships.length})</h2>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${head(["\u05DE\u05DB\u05D5\u05DC\u05D4", "\u05E1\u05E4\u05E7", "\u05D4\u05D9\u05D4", "\u05E2\u05DB\u05E9\u05D9\u05D5", "\u05D3\u05D7\u05D9\u05D9\u05D4"])}${shipRows.join("")}</table></td></tr>` : ""}
  <tr><td style="padding:12px 18px;border-top:1px solid #e2e8f0"><a href="${esc(siteUrl)}" style="color:#1F5FBF;font-size:13px">\u05E4\u05EA\u05D7 \u05D1\u05D0\u05EA\u05E8 \u2190</a>
    <span style="color:#94a3b8;font-size:11px"> \xB7 \u05DB\u05DC \u05E4\u05E8\u05D9\u05D8 \u05E0\u05E9\u05DC\u05D7 \u05E4\u05E2\u05DD \u05D0\u05D7\u05EA (\u05DE\u05D5\u05E6\u05E8 \u2014 \u05E9\u05D5\u05D1 \u05E8\u05E7 \u05D0\u05D7\u05E8\u05D9 \u05E9\u05D1\u05D5\u05E2\u05D9\u05D9\u05DD \u05D0\u05DD \u05E2\u05D3\u05D9\u05D9\u05DF \u05D7\u05E1\u05E8)</span></td></tr>
  </table></td></tr></table></body></html>`;
};
export {
  CANCEL_DAYS,
  FULL_MONTHS,
  MAX_GAP_DAYS,
  MONTHLY_PARTS,
  MissingFieldError,
  NIGHTLY_PARTS,
  OVERLAP_DAYS,
  PART_IDS,
  PURCH_HEADERS,
  QUICK_PARTS,
  SALES_FORMS,
  SALES_HEADERS,
  SYNC_FORMS,
  SYNC_MONTH_OPTIONS,
  SYNC_PARTS,
  WEEKLY_PARTS,
  buildDigest,
  debtChanges,
  describeFromMetadata,
  finalizeSync,
  isoDaysAgo,
  mergeShipmentFile,
  monthWindows,
  paidSince,
  parseShipments,
  partOfStep,
  pickAlerts,
  pickMorningAlerts,
  planParts,
  planSteps,
  renderAlertsHtml,
  renderDigestHtml,
  renderMorningHtml,
  runStep,
  syncMonthsOf
};
