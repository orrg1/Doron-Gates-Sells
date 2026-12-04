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
var isoToMonthKey = (iso2) => iso2 ? `${HebrewMonthsMap[+iso2.slice(5, 7) - 1]}-${iso2.slice(2, 4)}` : "";
var daysBetween = (a, b) => (parseFlexDate(b) - parseFlexDate(a)) / DAY_MS;
var normCurrency = (c) => {
  const s = String(c || "").toLowerCase().replace(/\s+/g, "");
  if (!s || ['\u05E9"\u05D7', "\u05E9\u05D7", "\u20AA", "ils", "nis"].includes(s)) return "ILS";
  if (["$", "usd", "us$", "\u05D3\u05D5\u05DC\u05E8"].includes(s)) return "USD";
  if (["eur", "\u20AC", "\u05D0\u05D9\u05E8\u05D5", "\u05D9\u05D5\u05E8\u05D5"].includes(s)) return "EUR";
  return String(c).trim();
};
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
var WALKIN_NAME = "\u05DC\u05E7\u05D5\u05D7 \u05DE\u05D6\u05D3\u05DE\u05DF";
var WALKIN_RE = /^\s*לקוח\s+מזדמן/;
var isWalkinCard = (card) => !!(card && WALKIN_RE.test(String(card.name || "")));
var applyCustomerNames = (lines, cards = {}) => {
  if (!Array.isArray(lines) || !lines.length) return lines || [];
  const latest = {};
  lines.forEach((l) => {
    if (l.cid && l.c && (!latest[l.cid] || l.d > latest[l.cid].d)) latest[l.cid] = { d: l.d, c: l.c };
  });
  const nameOf = {};
  Object.keys(latest).forEach((cid) => {
    nameOf[cid] = String(cards?.[cid]?.name || latest[cid].c).trim();
  });
  const cidsByName = {};
  Object.entries(nameOf).forEach(([cid, n]) => {
    (cidsByName[n] ||= []).push(cid);
  });
  const walkin = new Set(Object.keys(nameOf).filter((cid) => isWalkinCard(cards?.[cid]) || WALKIN_RE.test(nameOf[cid])));
  return lines.map((l) => {
    if (!l.cid) return l;
    if (walkin.has(l.cid)) return l.c === WALKIN_NAME && l.walkin ? l : { ...l, c: WALKIN_NAME, cn: l.c, walkin: true };
    const n = nameOf[l.cid];
    const shown = cidsByName[n]?.length > 1 ? `${n} (${l.cid})` : n;
    return shown && shown !== l.c ? { ...l, c: shown, cn: l.c } : l;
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
    const median = Math.round(quantile(v, 0.5));
    out[sup] = {
      n: v.length,
      median,
      p80: Math.round(quantile(v, 0.8)),
      std: Math.round(std),
      transit,
      total: median + transit,
      sentShare: arr.filter((x) => x.fromSent).length / arr.length,
      samples: arr.sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 12)
    };
  });
  return out;
};
var supplierOnTime = ({ purchaseLines = [], poMeta = {}, sinceIso = null, graceDays = 3 }) => {
  const by = {};
  const seen = /* @__PURE__ */ new Set();
  purchaseLines.forEach((l) => {
    if (!l.po || !l.k || !(l.q > 0) || sinceIso && l.d < sinceIso) return;
    const due = poMeta[l.po]?.dues?.[l.k];
    if (!due) return;
    const key = l.po + "|" + l.k + "|" + l.inv;
    if (seen.has(key)) return;
    seen.add(key);
    const late = Math.round((Date.parse(l.d) - Date.parse(due)) / 864e5);
    if (!Number.isFinite(late)) return;
    const s = by[l.s] ||= { n: 0, onTime: 0, lateDaysSum: 0, lateN: 0 };
    s.n++;
    if (late <= graceDays) s.onTime++;
    else {
      s.lateN++;
      s.lateDaysSum += late;
    }
  });
  const out = {};
  Object.entries(by).forEach(([sup, s]) => {
    out[sup] = { n: s.n, onTime: s.onTime, pct: Math.round(s.onTime / s.n * 100), avgLateDays: s.lateN ? Math.round(s.lateDaysSum / s.lateN) : 0 };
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
var inactiveWithStock = (itemsExtra = {}, { exchangeRates = {} } = {}) => Object.entries(itemsExtra || {}).filter(([, x]) => x && x.inactive && x.bal > 0).map(([k, x]) => {
  const cur = normCurrency(x.cur);
  const rate = cur === "ILS" ? 1 : exchangeRates[cur] > 0 ? exchangeRates[cur] : null;
  const unit = x.cost > 0 && rate ? x.cost * rate : null;
  return { k, n: x.name || k, bal: x.bal, status: x.status || "\u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC", unit, value: unit != null ? unit * x.bal : null, lastSale: x.lastSale || "", fam: x.fam || "" };
}).sort((a, b) => (b.value || 0) - (a.value || 0) || b.bal - a.bal);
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
var regularPairs = (lines = [], { now = Date.now(), minMonths = 4 } = {}) => {
  const iso2 = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso2(now), yearAgo = iso2(now - 365 * 864e5), lookFrom = iso2(now - 730 * 864e5);
  const pairs = {}, custLast = {};
  lines.forEach((l) => {
    if (l.x || l.walkin || !l.k || !(l.q > 0) || l.d < lookFrom || l.d > today) return;
    const ck = l.cid || l.c;
    if (!ck) return;
    if (!custLast[ck] || l.d > custLast[ck]) custLast[ck] = l.d;
    const p = pairs[ck + "|" + l.k] ||= { cid: l.cid, c: l.c, k: l.k, n: l.n, days: /* @__PURE__ */ new Set(), lines: [] };
    p.days.add(l.d);
    p.lines.push(l);
  });
  const DAY2 = 864e5, out = [];
  Object.values(pairs).forEach((p) => {
    const days = [...p.days].sort();
    const last = days[days.length - 1];
    if (last < yearAgo) return;
    const fromIso = iso2(Date.parse(last) - 365 * DAY2);
    const recent = days.filter((d) => d >= fromIso);
    const months = new Set(recent.map((d) => d.slice(0, 7)));
    if (months.size < minMonths) return;
    const gaps = [];
    for (let i = 1; i < recent.length; i++) gaps.push((Date.parse(recent[i]) - Date.parse(recent[i - 1])) / DAY2);
    gaps.sort((a, b) => a - b);
    const medGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 30;
    let q = 0, v = 0, lastQ = 0;
    p.lines.forEach((l) => {
      if (l.d >= fromIso) {
        q += l.q;
        v += l.v || 0;
      }
      if (l.d === last) lastQ += l.q;
    });
    const spanMonths = Math.max(1, (Date.parse(last) - Date.parse(recent[0])) / DAY2 / 30.4);
    const ck = p.cid || p.c;
    out.push({
      cid: p.cid,
      c: p.c,
      k: p.k,
      n: p.n,
      last,
      lastQ,
      silence: Math.round((now - Date.parse(last)) / DAY2),
      medGap,
      everyDays: Math.round(medGap),
      timesBought: recent.length,
      months: months.size,
      avgQty: Math.round(q / recent.length * 10) / 10,
      monthlyQty: Math.round(q / spanMonths * 10) / 10,
      yearlyValue: Math.round(v / spanMonths * 12),
      customerLast: custLast[ck],
      customerActive: !!custLast[ck] && (now - Date.parse(custLast[ck])) / DAY2 <= 60
    });
  });
  return out;
};
var stoppedBuying = (lines = [], opts = {}) => regularPairs(lines, opts).filter((p) => p.silence > Math.max(60, p.medGap * 2.5)).sort((a, b) => b.yearlyValue - a.yearlyValue);
var dueToReorder = (lines = [], opts = {}) => {
  const DAY2 = 864e5;
  return regularPairs(lines, opts).filter((p) => p.silence >= p.medGap + Math.max(5, p.medGap * 0.2) && p.silence <= Math.max(60, p.medGap * 2.5)).map((p) => ({ ...p, expected: new Date(Date.parse(p.last) + Math.round(p.medGap) * DAY2).toISOString().slice(0, 10), daysLate: Math.round(p.silence - p.medGap) })).sort((a, b) => b.yearlyValue - a.yearlyValue);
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
var procChip = (p) => {
  if (p.inactive) return { t: "\u05DE\u05D5\u05E6\u05E8 \u05DC\u05D0 \u05E4\u05E2\u05D9\u05DC \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9", k: "muted" };
  if (p.orderBlocked === "mto") return { t: p.mtoAuto === "own" ? "\u05D9\u05D9\u05E6\u05D5\u05E8 \u05E2\u05E6\u05DE\u05D9 \u2014 \u05D4\u05DE\u05DC\u05D0\u05D9 \u05DC\u05D0 \u05DE\u05EA\u05E2\u05D3\u05DB\u05DF \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9, \u05D1\u05DC\u05D9 \u05D4\u05DE\u05DC\u05E6\u05EA \u05D4\u05D6\u05DE\u05E0\u05D4" : p.mtoAuto === "size" ? "\u05DC\u05E4\u05D9 \u05DE\u05D9\u05D3\u05D4 \u2014 \u05DC\u05D0 \u05DE\u05D7\u05D6\u05D9\u05E7\u05D9\u05DD \u05D1\u05DE\u05DC\u05D0\u05D9" : "\u05DC\u05E4\u05D9 \u05D4\u05D6\u05DE\u05E0\u05D4 \u2014 \u05D1\u05DC\u05D9 \u05DE\u05DC\u05D0\u05D9 \u05D5\u05D1\u05DC\u05D9 \u05D4\u05EA\u05E8\u05D0\u05D5\u05EA", k: "muted" };
  if (p.negativeStock != null) return { t: `\u05DE\u05DC\u05D0\u05D9 \u05E9\u05DC\u05D9\u05DC\u05D9 \u05D1\u05E4\u05E8\u05D9\u05D5\u05E8\u05D9\u05D8\u05D9 (${p.negativeStock}) \u2014 \u05DC\u05D1\u05D3\u05D5\u05E7; \u05D1\u05D7\u05D9\u05E9\u05D5\u05D1 \u05E0\u05E1\u05E4\u05E8 \u05DB-0`, k: "watch" };
  if (p.overdue) return { t: `\u05D4\u05D6\u05DE\u05E0\u05D4 \u05D1\u05D0\u05D9\u05D7\u05D5\u05E8 ${p.overdue.maxDays} \u05D9\u05DE\u05D9\u05DD`, k: "now" };
  if (p.shortNowCoveredByPO) return { t: "\u05D7\u05E1\u05E8 \u05E2\u05DB\u05E9\u05D9\u05D5 \xB7 \u05DE\u05DB\u05D5\u05E1\u05D4 \u05D1\u05D4\u05D6\u05DE\u05E0\u05D4", k: "watch" };
  if (p.priceChangePct != null && Math.abs(p.priceChangePct) >= 3) return { t: `\u05DE\u05D7\u05D9\u05E8 \u05E7\u05E0\u05D9\u05D4 ${p.priceChangePct > 0 ? "\u05E2\u05DC\u05D4" : "\u05D9\u05E8\u05D3"} ${Math.abs(p.priceChangePct).toFixed(0)}%`, k: p.priceChangePct > 0 ? "watch" : "muted" };
  if (p.demandNote?.dir === "usage") return { t: `\u05E0\u05E6\u05E8\u05DA \u05D2\u05DD \u05DC\u05D9\u05D9\u05E6\u05D5\u05E8 \u2014 ~${Math.round(p.demandNote.perMonth)} \u05D1\u05D7\u05D5\u05D3\u05E9 (\u05DC\u05E4\u05D9 \u05D4\u05DE\u05DC\u05D0\u05D9)`, k: "watch" };
  if (p.demandNote?.dir === "down") return { t: `\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05D1\u05D9\u05E8\u05D9\u05D3\u05D4 \u2014 \u05D4\u05D4\u05DE\u05DC\u05E6\u05D4 \u05DC\u05E4\u05D9 ${Math.round(p.demandMonthly * 10) / 10} \u05D1\u05D7\u05D5\u05D3\u05E9`, k: "watch" };
  if (p.demandNote?.dir === "up") return { t: `\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05D1\u05E2\u05DC\u05D9\u05D9\u05D4 \u2014 \u05D4\u05D4\u05DE\u05DC\u05E6\u05D4 \u05DC\u05E4\u05D9 ${Math.round(p.demandMonthly * 10) / 10} \u05D1\u05D7\u05D5\u05D3\u05E9`, k: "watch" };
  if (p.lifecycle === "dying") return { t: "\u05DE\u05DB\u05D9\u05E8\u05D5\u05EA \u05E6\u05D5\u05E0\u05D7\u05D5\u05EA", k: "watch" };
  if (p.isLimitedData && p.avgDataMonths > 0) return { t: `\u05E0\u05EA\u05D5\u05E0\u05D9\u05DD \u05DE-${p.avgDataMonths} \u05D7\u05F3 \u05D1\u05DC\u05D1\u05D3`, k: "muted" };
  if (p.effectiveCoverMonths != null && p.effectiveCoverMonths > 12) return { t: `\u05DE\u05DC\u05D0\u05D9 \u05DC-${Math.round(p.effectiveCoverMonths)} \u05D7\u05D5\u05D3\u05E9\u05D9\u05DD`, k: "muted" };
  return null;
};
var computeProducts = (ctx) => {
  const { salesData, excludeCurrentMonth, avgWindowMonths, stockouts, skipStockoutMonths, stockMap, minStockMap, lastSupBySku, supplierMap, costMap, itemsExtra, currencyMap, exchangeRates, costHistory, purchBySku, leadFor, incomingMap, overdueByProduct, moqMap, monthsToStock, supplierConcentration, outliers, outlierDecisions, orderBlock, packOverride = {}, usageBySku = {} } = ctx;
  if (!salesData.length) return [];
  const map = {};
  salesData.forEach((row) => {
    const key = row.sku || row.description;
    if (!key) return;
    if (!map[key]) map[key] = { sku: row.sku || "", name: row.description || key, monthlyData: {}, monthlyRev: {}, totalQty: 0, totalRev: 0 };
    map[key].totalQty += row.quantity || 0;
    map[key].totalRev += row.total || 0;
    if (row.date) {
      map[key].monthlyData[row.date] = (map[key].monthlyData[row.date] || 0) + (row.quantity || 0);
      map[key].monthlyRev[row.date] = (map[key].monthlyRev[row.date] || 0) + (row.total || 0);
    }
  });
  let allMonthsFull = [...new Set(salesData.map((d) => d.date).filter(Boolean))].sort((a, b) => getDateVal(a) - getDateVal(b));
  if (excludeCurrentMonth && allMonthsFull.length > 1) allMonthsFull = allMonthsFull.slice(0, -1);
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
  const nextMonIdx = lastMonIdx !== -1 ? (lastMonIdx + 1) % 12 : -1;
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
    const usageApplied = !!(usage && usage.days >= 60 && usage.perMonth > Math.max(demandMonthly, 0.1) * 1.3);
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
    const stockForPlan = currentStock != null ? Math.max(0, currentStock) : 0;
    const effectiveStock = stockForPlan + incomingQty;
    const demandDaily = demandMonthly / 30;
    const effectiveCoverDays = currentStock !== null && demandDaily > 0 ? Math.round(effectiveStock / demandDaily) : null;
    const effectiveCoverMonths = currentStock !== null && demandMonthly > 0 ? effectiveStock / demandMonthly : null;
    const moq = moqMap[key] ?? moqMap[p.sku] ?? moqMap[p.name] ?? null;
    let orderBlocked = orderBlockOf(orderBlock, p.sku || key, supplier);
    const mark = orderBlock?.products?.[p.sku || key] || null;
    const customSize = /במידות|באורך\s*0{3,}|\b0{4}\s*מ"?מ/.test(String(p.name || ""));
    const mtoAuto = !orderBlocked && mark !== "keep" && (currentStock == null || currentStock <= 0) && (ownMade || customSize) ? ownMade ? "own" : "size" : null;
    if (mtoAuto) orderBlocked = "mto";
    const plan = calcOrderPlan({ avgMonthly: demandMonthly, stdDev, abc: p.abc, leadTime: effectiveLeadTime, leadTimeStd: lf.std, monthsToStock, seasonalityIdx, seasonalityReliable, nextMonIdx, effectiveStock, minStock, moq, pack: packSize || 1 });
    const { suggestedOrderRaw, suggestedOrderFlat, safetyStock, projectedDemand, serviceLevel, seasonalApplied } = plan;
    const suggestedOrder = orderBlocked ? 0 : plan.suggestedOrder;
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
var enrichOrders = ({ openOrders = [], currencyMap = {}, exchangeRates = {}, costMap = {}, leadFor = null }) => openOrders.map((o) => {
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
  const isOverdue = !!expectedDt && (today - expectedDt) / DAY_MS > grace && o.status !== "received";
  const daysLate = isOverdue ? Math.round((today - expectedDt) / DAY_MS) : 0;
  return { ...o, currency, valueILS, costCurrencyBlocked, costConverted: costUsable && isForeign ? currency : null, unitPriceOriginal, catalogCost, poPriceDiffPct, isOverdue, daysLate, expectedEst, overdueEstimated: isOverdue && !!expectedEst };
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
var incomingMapOf = (openOrders) => {
  const map = {};
  openOrders.filter((o) => o.status !== "received").forEach((o) => {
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
var usageFromSnapshots = ({ stockHistory, purchaseLines = [], salesLines = [] } = {}) => {
  const days = (stockHistory?.days || []).slice().sort((a, b) => a.d < b.d ? -1 : 1);
  if (days.length < 2) return {};
  const d0 = days[0].d, d1 = days[days.length - 1].d;
  const span = Math.round((Date.parse(d1) - Date.parse(d0)) / 864e5);
  if (span < 14) return {};
  const start = { ...days[0].s }, end = {};
  days.forEach((day) => Object.assign(end, day.s));
  const inQ = {}, soldQ = {};
  purchaseLines.forEach((l) => {
    if (!l.junk && l.k && l.d > d0 && l.d <= d1) inQ[l.k] = (inQ[l.k] || 0) + (l.q || 0);
  });
  salesLines.forEach((l) => {
    if (!l.x && l.k && l.d > d0 && l.d <= d1) soldQ[l.k] = (soldQ[l.k] || 0) + (l.q || 0);
  });
  const out = {};
  Object.keys(start).forEach((k) => {
    const s0 = start[k], s1 = end[k];
    if (!(s0 >= 0) || !(s1 >= 0)) return;
    const outflow = s0 + (inQ[k] || 0) - s1;
    if (!(outflow > 0)) return;
    out[k] = {
      days: span,
      from: d0,
      to: d1,
      outflow: Math.round(outflow * 100) / 100,
      sold: Math.round((soldQ[k] || 0) * 100) / 100,
      perMonth: Math.round(outflow / span * 30 * 10) / 10
    };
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

// audit-tmp/audit.js
var productsOf = ({ app, sets }, now) => {
  const iso2 = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso2(now);
  const salesLinesAll = applyCardNames(sets.procSalesLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const salesLines = salesLinesAll.filter((l) => !l.x);
  const purchaseLines = applyCardNames(sets.procPurchaseLines || [], app.procurementNames || {}, sets.procItemsExtra || {});
  const shipments = withShipMarks(sets.procShipments || [], app.procShipReceived || {}, app.procShipDelivery || {});
  const stockMap = app.procurementStock || {};
  const supplierMap = app.procurementSupplier || {};
  const costMap = app.procurementCost || {}, currencyMap = app.procurementCurrency || {};
  const exchangeRates = app.exchangeRates || {};
  const openOrders = app.openOrders || [];
  const shipSupOverride = app.procShipSupplierMap || {};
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
    const sup = supOf(s);
    if (sup && s.dep && s.arr) {
      const d = daysBetween(s.dep, s.arr);
      if (d > 0 && d < 120) (transitBySupplier[sup] ||= []).push(d);
    }
  });
  const leadStats = supplierLeadTimes({ purchaseLines, poMeta: sets.procPoMeta || {}, transitBySupplier, sinceIso: iso2(now - 540 * DAY_MS) });
  const leadFor = makeLeadFor({ leadStats, importSuppliers: importSuppliersOf(purchaseLines), leadTimeMap: app.procurementLeadTime || {}, leadAddTransit: app.procLeadAddTransit || {}, leadTime: app.procDefaultLeadTime != null && Number.isFinite(Number(app.procDefaultLeadTime)) ? Number(app.procDefaultLeadTime) : 1 });
  const ordersEnriched = enrichOrders({ openOrders, currencyMap, exchangeRates, costMap, leadFor });
  const purchBySku = {}, lastSupBySku = {};
  purchaseLines.forEach((l) => {
    if (l.junk) return;
    (purchBySku[l.k] ||= []).push(l);
    if (!lastSupBySku[l.k]) lastSupBySku[l.k] = l;
  });
  const productsAll = computeProducts({
    usageBySku: usageFromSnapshots({ stockHistory: sets.stockHistory, purchaseLines, salesLines }),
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
    incomingMap: incomingMapOf(openOrders),
    overdueByProduct: overdueByProductOf(ordersEnriched),
    moqMap: app.procurementMOQ || {},
    monthsToStock: Number(app.procMonthsToStock) || 2,
    supplierConcentration: supplierConcentrationOf(supplierMap),
    outliers,
    outlierDecisions: decisions,
    orderBlock: app.procOrderBlock || {},
    packOverride: app.procPackSize || {}
  });
  return { productsAll, ordersEnriched, leadFor, stockMap, costMap, currencyMap, exchangeRates, salesLines };
};
var DAY = 864e5;
var iso = (ms) => new Date(ms).toISOString().slice(0, 10);
var r0 = (n) => Math.round(n || 0);
var top = (a, n = 12) => a.slice(0, n);
var runAudit = ({ app = {}, sets = {} }, { now = Date.now(), parts = ["cust", "sup", "stock"] } = {}) => {
  const out = {};
  const lines = applyCustomerNames(sets.procSalesLines || [], sets.priorityCustomers || {});
  const today = iso(now);
  if (parts.includes("cust")) {
    const C = {};
    const namesById = {}, idsByName = {};
    let noCid = 0, noCidV = 0;
    lines.forEach((l) => {
      if (!l.cid) {
        noCid++;
        noCidV += l.v || 0;
      }
      if (l.cid) (namesById[l.cid] ||= /* @__PURE__ */ new Set()).add(l.c);
      if (l.c) (idsByName[l.c] ||= /* @__PURE__ */ new Set()).add(l.cid || "");
    });
    const cards = sets.priorityCustomers || {};
    C.customersCount = new Set(lines.filter((l) => !l.walkin).map((l) => l.c)).size;
    C.walkinLines = lines.filter((l) => l.walkin).length;
    C.walkinV12 = Math.round(lines.filter((l) => l.walkin && l.d >= iso(now - 365 * DAY)).reduce((a, l) => a + (l.v || 0), 0));
    C.lines = lines.length;
    C.noCid = noCid;
    C.noCidV = r0(noCidV);
    C.idsWithSeveralNames = Object.entries(namesById).filter(([, s]) => s.size > 1).map(([id, s]) => ({ id, n: s.size, names: [...s].slice(0, 4) }));
    C.namesWithSeveralIds = Object.entries(idsByName).filter(([, s]) => s.size > 1).length;
    C.idsNotInCards = [...new Set(lines.map((l) => l.cid).filter(Boolean))].filter((id) => !cards[id]).length;
    let cardNameDiff = 0;
    const cardNameDiffEx = [];
    Object.entries(namesById).forEach(([id, s]) => {
      const cn = cards[id]?.name;
      if (cn && ![...s].includes(cn)) {
        cardNameDiff++;
        if (cardNameDiffEx.length < 8) cardNameDiffEx.push({ id, card: cn, inv: [...s] });
      }
    });
    C.cardNameDiff = cardNameDiff;
    C.cardNameDiffEx = cardNameDiffEx;
    const curMonth = today.slice(0, 7);
    const months = [...new Set(lines.map((l) => l.d.slice(0, 7)))].sort();
    const eff = months.filter((m) => m < curMonth);
    const last2 = eff.slice(-2), last12 = eff.slice(-12);
    const byCust = {};
    lines.forEach((l) => {
      const c = byCust[l.c] ||= { c: l.c, cid: l.cid, m: {}, tot: 0, neg: 0, days: /* @__PURE__ */ new Set() };
      const m = l.d.slice(0, 7);
      c.m[m] = (c.m[m] || 0) + (l.v || 0);
      c.tot += l.v || 0;
      if ((l.v || 0) < 0) c.neg += l.v;
      if (l.v > 0) c.days.add(l.d);
    });
    const custs = Object.values(byCust);
    const effSet = new Set(eff);
    const firstEff = (c) => Object.keys(c.m).filter((m) => effSet.has(m)).sort()[0];
    const churned = custs.filter((c) => c.c !== WALKIN_NAME).filter((c) => {
      const f = firstEff(c);
      if (!f) return false;
      const isNew = eff.indexOf(f) >= eff.length - 2;
      return !isNew && last2.every((m) => !(c.m[m] > 0)) && !(c.m[last2[0]] < 0 || c.m[last2[1]] < 0);
    });
    const gapMonths = (c) => {
      const ms = Object.keys(c.m).filter((m) => c.m[m] > 0).sort();
      const g = [];
      for (let i = 1; i < ms.length; i++) {
        const [y1, m1] = ms[i - 1].split("-").map(Number), [y2, m2] = ms[i].split("-").map(Number);
        g.push((y2 - y1) * 12 + m2 - m1);
      }
      g.sort((a, b) => a - b);
      return g.length ? g[Math.floor(g.length / 2)] : null;
    };
    const churnRecentlyActive = churned.filter((c) => last12.some((m) => c.m[m] > 0));
    C.churnedAll = churned.length;
    C.churnedActiveInLast12 = churnRecentlyActive.length;
    C.churnedIrregular = churnRecentlyActive.filter((c) => (gapMonths(c) || 0) > 2).length;
    C.churnedOneTimers = churnRecentlyActive.filter((c) => Object.keys(c.m).filter((m) => c.m[m] > 0).length <= 2).length;
    C.churnedBoughtThisMonth = churnRecentlyActive.filter((c) => c.m[curMonth] > 0).length;
    C.churnedBigLost = top(churnRecentlyActive.map((c) => ({ c: c.c, y12: r0(last12.reduce((a, m) => a + (c.m[m] || 0), 0)), gap: gapMonths(c), activeMonths: Object.keys(c.m).filter((m) => c.m[m] > 0).length, thisMonth: r0(c.m[curMonth] || 0) })).sort((a, b) => b.y12 - a.y12), 15);
    C.custNegativeTotal = custs.filter((c) => c.tot < 0).map((c) => ({ c: c.c, tot: r0(c.tot) })).slice(0, 10);
    C.creditsSum12 = r0(lines.filter((l) => l.d.slice(0, 7) >= (last12[0] || "") && l.v < 0).reduce((a, l) => a + l.v, 0));
    C.sales12 = r0(lines.filter((l) => l.d.slice(0, 7) >= (last12[0] || "") && l.d.slice(0, 7) < curMonth).reduce((a, l) => a + (l.v || 0), 0));
    C.negMonths12 = custs.reduce((a, c) => a + last12.filter((m) => c.m[m] < 0).length, 0);
    const reg = regularPairs(lines, { now });
    const st = stoppedBuying(lines, { now }), due = dueToReorder(lines, { now });
    C.regularPairs = reg.length;
    C.stopped = st.length;
    C.due = due.length;
    const pairDays = {};
    lines.forEach((l) => {
      if (l.q > 0 && l.k) (pairDays[(l.cid || l.c) + "|" + l.k] ||= []).push(l.d);
    });
    const lyPause = (p) => {
      const from = iso(Date.parse(p.last) - 365 * DAY + p.medGap * DAY), to = iso(now - 365 * DAY);
      return !(pairDays[(p.cid || p.c) + "|" + p.k] || []).some((d) => d > from && d <= to);
    };
    C.stoppedSeasonalLike = st.filter(lyPause).length;
    C.stoppedCustomerGone = st.filter((p) => !p.customerActive).length;
    C.stoppedTop = top(st.map((p) => ({ c: p.c, k: p.k, n: p.n, silence: p.silence, every: p.everyDays, y: p.yearlyValue, custActive: p.customerActive, seasonal: lyPause(p) })), 10);
    C.dueShortGap = due.filter((p) => p.medGap <= 10).length;
    const pl = sets.custPriceLists?.map || {};
    const cardNames = new Set(Object.values(cards).map((x) => x.name));
    const plNames = /* @__PURE__ */ new Set();
    Object.values(pl).forEach((a) => a.forEach((n) => plNames.add(n)));
    C.priceListCustomers = plNames.size;
    C.priceListNameNotCard = [...plNames].filter((n) => !cardNames.has(n)).length;
    C.priceListDupNames = Object.values(cards).reduce((m, x) => {
      m[x.name] = (m[x.name] || 0) + 1;
      return m;
    }, {});
    C.priceListDupNames = Object.entries(C.priceListDupNames).filter(([n, k]) => k > 1 && plNames.has(n)).map(([n, k]) => ({ n, k })).slice(0, 10);
    C.cardDupNames = Object.values(Object.values(cards).reduce((m, x) => {
      (m[x.name] ||= []).push(x.num);
      return m;
    }, {})).filter((a) => a.length > 1).length;
    out.cust = C;
  }
  if (parts.includes("sup")) {
    const S = {};
    const pls = sets.procPurchaseLines || [];
    const poMeta = sets.procPoMeta || {};
    S.lines = pls.length;
    const y1 = iso(now - 365 * DAY);
    const recent = pls.filter((l) => l.d >= y1 && !l.junk);
    S.lines12 = recent.length;
    S.withPo12 = recent.filter((l) => l.po).length;
    S.withPoMeta12 = recent.filter((l) => l.po && poMeta[l.po]).length;
    S.withDue12 = recent.filter((l) => l.po && poMeta[l.po]?.dues?.[l.k]).length;
    S.zeroPrice12 = recent.filter((l) => !(l.p > 0)).length;
    S.curDist = recent.reduce((m, l) => {
      m[l.cur] = (m[l.cur] || 0) + 1;
      return m;
    }, {});
    const rates = {};
    recent.forEach((l) => {
      if (l.cur !== "ILS") (rates[l.cur] ||= []).push(l.rate);
    });
    S.rates = Object.fromEntries(Object.entries(rates).map(([c, a]) => {
      a.sort((x, y) => x - y);
      return [c, { n: a.length, min: a[0], med: a[Math.floor(a.length / 2)], max: a[a.length - 1], ones: a.filter((x) => x === 1).length }];
    }));
    S.appRates = app.exchangeRates || {};
    const ot = supplierOnTime({ purchaseLines: pls, poMeta, sinceIso: y1 });
    S.onTimeSample = recent.filter((l) => l.po && poMeta[l.po]?.dues?.[l.k]).slice(0, 12).map((l) => ({ po: l.po, k: l.k, s: l.s, inv: l.d, due: poMeta[l.po].dues[l.k], created: poMeta[l.po].created, sent: poMeta[l.po].sent }));
    S.duesPerPo = Object.values(poMeta).filter((m) => m.dues && Object.keys(m.dues).length).length;
    S.onTime = Object.entries(ot).map(([s, x]) => ({ s, ...x })).sort((a, b) => b.n - a.n).slice(0, 15);
    const lt = supplierLeadTimes({ purchaseLines: pls, poMeta, sinceIso: iso(now - 540 * DAY) });
    S.lead = Object.entries(lt).map(([s, x]) => ({ s, n: x.n, median: x.median, p80: x.p80, sentShare: Math.round(x.sentShare * 100) })).sort((a, b) => b.n - a.n).slice(0, 15);
    const hist = purchasePriceHistory(pls);
    const inc = priceIncreases(hist, { sinceIso: y1, minPct: 5 });
    S.increases12 = inc.length;
    S.increasesHuge = top(inc.filter((x) => x.pct >= 80).map((x) => ({ k: x.k, s: x.s, d: x.d, prevP: x.prevP, p: x.p, cur: x.cur, pct: r0(x.pct), q: x.q })), 15);
    S.increasesHugeN = inc.filter((x) => x.pct >= 80).length;
    S.ilsSpend12BySup = Object.entries(recent.reduce((m, l) => {
      m[l.s] = (m[l.s] || 0) + (l.tot || 0) * (l.rate || 1);
      return m;
    }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, v]) => ({ s, v: r0(v) }));
    const mixCur = Object.entries(hist).filter(([, pts]) => {
      const by = {};
      pts.filter((x) => x.d >= y1).forEach((x) => {
        (by[x.s] ||= /* @__PURE__ */ new Set()).add(x.cur);
      });
      return Object.values(by).some((s) => s.size > 1);
    });
    S.mixedCurrencyItems = mixCur.length;
    const oo = app.openOrders || [];
    S.openLines = oo.length;
    const staleDays = (o) => {
      const d = o.orderDate || "";
      const m = d.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
      const t = m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}`) : Date.parse(d);
      return Number.isFinite(t) ? Math.round((now - t) / DAY) : null;
    };
    const st = oo.map((o) => ({ po: o.poNumber, k: o.productKey, s: o.supplier, q: o.remainingQty ?? o.orderedQty, age: staleDays(o), due: o.expectedDate || "" })).filter((o) => o.age != null);
    S.openOver180 = st.filter((o) => o.age > 180).length;
    S.openOver365 = st.filter((o) => o.age > 365).length;
    S.openOldest = top(st.sort((a, b) => b.age - a.age), 12);
    S.openNoDue = oo.filter((o) => !o.expectedDate).length;
    const openPos = new Set(oo.map((o) => o.poNumber));
    S.poMetaStatus = Object.values(poMeta).reduce((m, x) => {
      m[x.status || "?"] = (m[x.status || "?"] || 0) + 1;
      return m;
    }, {});
    S.ships = (sets.procShipments || []).length;
    S.shipLinks = Object.keys(app.procShipPoLinks || {}).length;
    S.shipLinkedClosed = Object.entries(app.procShipPoLinks || {}).filter(([id, pos]) => pos.some((p) => !openPos.has(p))).map(([id, pos]) => ({ id, pos: pos.filter((p) => !openPos.has(p)) }));
    out.sup = S;
  }
  if (parts.includes("stock")) {
    const T = {};
    const M = productsOf({ app, sets }, now);
    const products = M.productsAll.filter((p) => !p.inactive);
    T.products = products.length;
    T.inactive = M.productsAll.length - products.length;
    const ex = excessOf(products, 3);
    T.excessN = ex.length;
    T.excessValue = r0(ex.reduce((a, p) => a + (p.excessValue || 0), 0));
    T.excessNoCost = ex.filter((p) => p.excessValue == null).length;
    const ex2 = excessOf(products.map((p) => ({ ...p, avgMonthly: p.demandMonthly })), 3);
    T.excessByDemandN = ex2.length;
    T.excessByDemandValue = r0(ex2.reduce((a, p) => a + (p.excessValue || 0), 0));
    const k1 = new Set(ex.map((p) => p.sku)), k2 = new Set(ex2.map((p) => p.sku));
    T.excessOnlyByAvg = top(ex.filter((p) => !k2.has(p.sku)).map((p) => ({ k: p.sku, n: p.name, avg: +p.avgMonthly.toFixed(1), dem: +(p.demandMonthly || 0).toFixed(1), note: p.demandNote?.dir || "", v: r0(p.excessValue) })).sort((a, b) => b.v - a.v), 10);
    T.excessOnlyByAvgN = ex.filter((p) => !k2.has(p.sku)).length;
    T.excessOnlyByDemandN = ex2.filter((p) => !k1.has(p.sku)).length;
    T.excessMto = ex.filter((p) => p.orderBlocked === "mto").length;
    T.excessMtoValue = r0(ex.filter((p) => p.orderBlocked === "mto").reduce((a, p) => a + (p.excessValue || 0), 0));
    T.excessTop = top(ex.map((p) => ({ k: p.sku, n: p.name, s: p.supplier, stock: p.currentStock, inc: p.incomingQty || 0, avg: +p.avgMonthly.toFixed(1), dem: +(p.demandMonthly || 0).toFixed(1), cover: +p.coverMonths.toFixed(1), v: r0(p.excessValue), unit: p.unitCost != null ? +p.unitCost.toFixed(1) : null, cur: p.currency, mto: p.orderBlocked || "" })), 15);
    T.excessPO = ex.filter((p) => p.poExcess > 0).length;
    T.excessPOValue = r0(ex.reduce((a, p) => a + (p.poExcessValue || 0), 0));
    const dead = products.filter((p) => !(p.avgMonthly > 0) && p.currentStock > 0);
    T.deadN = dead.length;
    T.deadValue = r0(dead.reduce((a, p) => a + (p.unitCost || 0) * p.currentStock, 0));
    T.deadNoCost = dead.filter((p) => p.unitCost == null).length;
    T.noCost = products.filter((p) => p.currentStock > 0 && p.unitCost == null).length;
    T.costBlocked = products.filter((p) => p.costCurrencyBlocked).length;
    T.negStock = products.filter((p) => p.negativeStock != null).length;
    const iws = inactiveWithStock(sets.procItemsExtra || {}, { exchangeRates: M.exchangeRates });
    T.inactiveWithStockN = iws.length;
    T.inactiveWithStockValue = r0(iws.reduce((a, x) => a + (x.value || 0), 0));
    T.inactiveWithStockNoValue = iws.filter((x) => x.value == null).length;
    T.inactiveTop = top(iws.map((x) => ({ k: x.k, n: x.n, bal: x.bal, v: r0(x.value), lastSale: x.lastSale })), 8);
    const inactiveSet = inactiveSkusOf(sets.procItemsExtra || {});
    T.inactiveOnOpenPO = (app.openOrders || []).filter((o) => inactiveSet.has(o.productKey)).map((o) => ({ po: o.poNumber, k: o.productKey }));
    const act = M.ordersEnriched.filter((o) => o.status !== "received");
    T.openOrders = act.length;
    T.openValue = r0(act.reduce((a, o) => a + (o.valueILS || 0), 0));
    T.openNoValue = act.filter((o) => !(o.valueILS > 0)).length;
    T.openWithRealDate = act.filter((o) => o.expectedDate).length;
    T.openWithEst = act.filter((o) => !o.expectedDate && o.expectedEst).length;
    const pageLead = (o) => {
      const lt = app.procurementLeadTime || {};
      return o.supplier && lt[o.supplier] != null ? lt[o.supplier] : app.leadTime ?? app.procDefaultLeadTime ?? 1;
    };
    const parse = (d) => {
      if (!d) return null;
      const m = String(d).match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
      const t = m ? Date.parse(`${m[3]}-${m[2]}-${m[1]}`) : Date.parse(d);
      return Number.isFinite(t) ? t : null;
    };
    let diffMonth = 0, pastPage = 0, pastValue = 0;
    const ex3 = [];
    act.forEach((o) => {
      if (o.expectedDate) return;
      const od = parse(o.orderDate);
      if (od == null) return;
      const pageT = od + Math.round(Number(pageLead(o)) * 30) * DAY;
      if (pageT < now) {
        pastPage++;
        pastValue += o.valueILS || 0;
      }
      const modelT = parse(o.expectedEst);
      if (modelT != null && iso(pageT).slice(0, 7) !== iso(modelT).slice(0, 7)) {
        diffMonth++;
        if (ex3.length < 8) ex3.push({ po: o.poNumber, s: o.supplier, order: o.orderDate, page: iso(pageT), model: o.expectedEst });
      }
    });
    T.cashPageVsModelDiffMonth = diffMonth;
    T.cashPageVsModelEx = ex3;
    T.cashPagePastDue = pastPage;
    T.cashPagePastValue = r0(pastValue);
    T.appLeadKeys = { leadTime: app.leadTime, procDefaultLeadTime: app.procDefaultLeadTime };
    out.stock = T;
  }
  return out;
};
export {
  runAudit
};
