// Shared helpers and small components used by the app screens (split out of App.jsx — no behaviour change).
import React, { useState, useMemo, useEffect, useRef, useCallback, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { buildDigest, moveNoteText } from './core/digest.js';
import { aiToolDeclarations, runAiTool, AI_SYSTEM_PROMPT } from './core/aiTools.js';
import { installResizableColumns } from './resizableColumns.js';
import { installMobileTables } from './mobileTables.js';
import { installTapTips } from './tapTips.js';
import ClothingPage from './ClothingPage.jsx';
import GadishPage from './GadishPage.jsx';
import SyncCenter, { usePrioritySync, SyncBanner } from './SyncCenter.jsx';
import { GADISH_KEY, GADISH_DAYS_KEY, MAIN_WH, SECOND_WH, avgDailyBySku, gadishBringList } from './core/warehouse.js';
import { loadClothing, dueCount as clothingDueCount } from './clothingModel.js';
import * as XLSXLib from 'xlsx';
import { supabase, flushAll, queueDataset, subscribeStatus } from './cloud.js';
import { PageHeader as UIPageHeader, Segmented as UISegmented } from './ui.jsx';
import { debtAging } from './core/debts.js';
import { buildTasks, TASK_KINDS } from './core/tasks.js';
import { CREDIT_POLICIES, DEFAULT_TAGS, noCreditSet, linesByCustomer, healthScore } from './core/customers.js';
import { fetchItemPrices, fetchCustomersByPriceList } from './itemPrices.js';
import { cleanSubstitutes, excessBuyers, priceListCheck, orderPayments, termsFor, parsePayTerms, supplierReliabilityOf, forecastAccuracy, OWN_MADE, procStatus, PROC_STATUS_LABEL, procChip, computeProducts, enrichOrders, overdueByProductOf, incomingMapOf, supplierConcentrationOf, makeLeadFor, importSuppliersOf, usageFromSnapshots } from './core/procModel.js';
import { applyCardNames, applyCustomerNames, WALKIN_NAME, activeWatchOff, lineNote, productReturns, inactiveSkusOf, inactiveWithStock, salesOverview, dueToReorder, supplierReturns, orderCalendar, priceCheck, stoppedBuying, linkShipmentsToPOs, productStartDates, supplierOnTime, returnsAnalysis, brandsAnalysis, purchasePriceHistory, priceIncreases, supplierPriceIndex, stockTimelines, stockoutSummary, detectOutliers, saleLineId, supplierLeadTimes, applyInventory, applyOpenOrders, mergeLinesSince, HebrewMonthsMap, HebrewMonthsReverse, excelDateToJS, normalizeDate, getDateVal, monthsDiff, parsePriorityOrders, parseInventoryFile, parseCustomerMonthlyFile, parseCustomerProductFile, MONTH_FULL_LABELS, MONTH_ABBR_LABELS_SHORT, parseFlexDate, DAY_MS, startOfToday, SERVICE_LEVEL, calcOrderPlan, normHeader, findHeaderRow, colIndex, toIsoDate, isoToDisplay, isoToMonthKey, daysBetween, num, normCurrency, isJunkSku, linesCoverage, linesRange, NON_PRODUCT_LABEL, mergeLinesIntoMonthly, customerMonthlyFromLines, customerProductsFromLines, PROC_FILE_SIGNATURES, detectProcFileType, parseSalesLines, parsePurchaseLines, parseShipments, shipmentStage, SHIP_NAME_STOP, matchShipSupplier, withShipMarks, shipDeliveryText, SHIP_TRUCK_TYPES, mergeShipmentFile, withShipSups, shipExtraSups, MANUAL_SHIP_STEPS, SHIP_CARRIERS_MANUAL, guessCarrier, manualTrackUrl, manualToShipments, manualLate } from './core/data.js';
import {
  Search, Upload, TrendingUp, Package, Calendar, DollarSign, Filter,
  ArrowDown, X, Tag, Box, ChevronDown, Activity, Layers, Sparkles, Bot,
  Loader2, FileText, Check, Trash2, Truck, Wallet, LayoutDashboard,
  FileSpreadsheet, AlertTriangle, ChevronLeft, ChevronRight,
  BarChart3, Download, MousePointerClick, MessageSquare, Send, Moon, Sun,
  Info, Bell, User, Settings, Eye, EyeOff, ClipboardCheck, TrendingDown, Zap,
  PieChart as PieChartIcon, Target, ArrowUpRight, ArrowDownRight, Home,
  ShoppingCart, ClipboardList, Sliders, TriangleAlert, Star, CircleDot,
  Minus, RefreshCw, SlidersHorizontal, MoreHorizontal, Factory, Warehouse,
  Menu, RotateCcw, CheckCircle2, ExternalLink, Shirt, Plus, Pencil, Printer, UserPlus, History,
} from 'lucide-react';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, Area, AreaChart
} from 'recharts';

export const CatalogPage = React.lazy(() => import('./CatalogPage.jsx'));

export const DataHygienePage = React.lazy(() => import('./DataHygienePage.jsx'));

export const YearCountPage = React.lazy(() => import('./YearCountPage.jsx'));

export const DebtsPage = React.lazy(() => import('./DebtsPage.jsx'));

export const CustomerCard = React.lazy(() => import('./CustomerCard.jsx'));

export const CustMarksPage = React.lazy(() => import('./CustMarksPage.jsx'));

export const GlobalSearch = React.lazy(() => import('./GlobalSearch.jsx'));

// Excel parsing ships with the site; the CDN copy (loaded later) is only a fallback.
// Without this, uploads silently fail whenever the CDN is slow or blocked.
if (typeof window !== 'undefined' && !window.XLSX) window.XLSX = XLSXLib;

// ─── API ───────────────────────────────────────────────
// API key is managed via the settings modal (stored in localStorage)

// ─── HELPERS ───────────────────────────────────────────
// Smart search: '*' acts as a wildcard matching any characters (including none).
// "מנוע*1000" matches "מנוע נגרר 1000", "מנוע חדש 1000 וואט", etc.
// If no '*' is present, falls back to plain substring search (existing behavior).
export const smartMatch = (text, query) => {
  if (!query) return true;
  if (!text) return false;
  const t = text.toString().toLowerCase();
  const q = query.toString().toLowerCase().trim();
  if (!q) return true;

  if (q.includes('*')) {
    // Escape regex special chars except '*', then convert '*' to '.*'
    const escaped = q
      .split('*')
      .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    try {
      return new RegExp(escaped).test(t);
    } catch {
      return t.includes(q.replace(/\*/g, ''));
    }
  }
  return t.includes(q);
};

// Negative amounts: the minus sign must stay on the left of the number. In an
// RTL page a bare "-₪809K" gets reordered by the browser into "809K-₪", so the
// value is isolated as a left-to-right run (U+2066 … U+2069).
export const ltrIsolate = (t) => `\u2066${t}\u2069`;

export const fmtPct = (v, d = 1) => v < 0 ? ltrIsolate(`${v.toFixed(d)}%`) : `${v.toFixed(d)}%`;

export const formatCurrency = (val) => {
  if (isNaN(val)) return '₪0';
  const t = new Intl.NumberFormat('he-IL', { style:'currency', currency:'ILS', maximumFractionDigits:0 }).format(Math.abs(val));
  return val < 0 ? ltrIsolate('-' + t.replace(/[\u200e\u200f]/g,'').trim()) : t;
};

export const formatShort = (val) => {
  if (isNaN(val)) return '₪0';
  const a = Math.abs(val);
  const t = a >= 1_000_000 ? `₪${(a/1_000_000).toFixed(1)}M` : a >= 1_000 ? `₪${(a/1_000).toFixed(0)}K` : null;
  if (t === null) return formatCurrency(val);
  return val < 0 ? ltrIsolate('-' + t) : t;
};

// Returns a display symbol for a stored currency code. Defaults to ₪ when
// unknown/missing, since that's the original app-wide assumption.
export const currencySymbol = (code) => {
  if (code === 'USD') return '$';
  if (code === 'EUR') return '€';
  return '₪';
};

// Format a unit price with its real currency — NOT converted to ILS.
export const formatUnitCost = (amount, code) => {
  if (amount==null || isNaN(amount)) return '';
  return `${currencySymbol(code)}${amount.toLocaleString(undefined,{maximumFractionDigits:2})}`;
};

// ─── PROCUREMENT TABLE COLUMN RESIZE ───────────────────
// Shared between the main "by product" table and every per-supplier table,
// so a manual resize (or auto-fit) looks the same everywhere.
export const PROC_COL_KEYS = ['name','order','status','stock','coverage','avg','supplier'];

export const PROC_COL_LABELS = { name:'מוצר', order:'להזמין', status:'מצב', stock:'מלאי + בדרך', coverage:'כיסוי', avg:'ממוצע לחודש', supplier:'ספק' };

export const PROC_COL_DEFAULTS = { name:300, order:120, status:150, stock:150, coverage:140, avg:120, supplier:160 };

export const PROC_COL_MIN = { name:160, order:90, status:110, stock:110, coverage:100, avg:90, supplier:90 };

export let _measureCanvas = null;

export const measureTextWidth = (text, font) => {
  if (!_measureCanvas) _measureCanvas = document.createElement('canvas');
  const ctx = _measureCanvas.getContext('2d');
  ctx.font = font;
  return ctx.measureText(String(text)).width;
};

// ─── PROCUREMENT STATUS — one status and at most one note per row ─────
// Color language (same everywhere): red = act now, orange = pay attention,
// green = fine, gray = secondary / no data. Blue is only for info & actions.
export const procStatusCls = (st, dark) => ({
  now:     dark ? 'bg-red-500/15 text-red-300'       : 'bg-red-50 text-red-700',
  soon:    dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  watch:   dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  ok:      dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700',
  unknown: dark ? 'bg-slate-700 text-slate-300'      : 'bg-slate-100 text-slate-600',
  stopped: dark ? 'bg-slate-700/60 text-slate-400'   : 'bg-slate-100 text-slate-500',
}[st]);

export const procDotColor = { now:'#C8322B', soon:'#D9822B', watch:'#D9822B', ok:'#2E8B57', unknown:'#8A919E', stopped:'#64748b' };

export const procChipCls = (k, dark) => ({
  now:   dark ? 'bg-red-500/15 text-red-300'       : 'bg-red-50 text-red-700',
  watch: dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  muted: dark ? 'bg-slate-700 text-slate-300'      : 'bg-slate-100 text-slate-600',
  soon:  dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  ok:    dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-800',
}[k] || (dark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'));

// Pulls the actual displayed value for a column, per product — used to
// auto-fit a column to its longest real value (not a guess).
export const getProcColValue = (key, p) => {
  switch (key) {
    case 'name':     return p.name||'';
    case 'supplier': return p.supplier||'';
    case 'order':    return p.suggestedOrder?`${p.suggestedOrder.toLocaleString()} יח׳`:'—';
    case 'status':   return PROC_STATUS_LABEL[procStatus(p)]||'';
    case 'stock':    return p.currentStock!=null?`${p.currentStock.toLocaleString()} יח׳`:'';
    case 'coverage': return p.effectiveCoverDays!=null?`${p.effectiveCoverDays} יום`:'';
    case 'avg':      return `${p.avgMonthly.toFixed(1)} יח׳`;
    default: return '';
  }
};

// Extra px to account for icons/badges/padding that surround the text but
// aren't captured by a plain text measurement (varies per column).
export const PROC_COL_EXTRA_PADDING = { name:90, order:40, status:50, stock:40, coverage:40, avg:30, supplier:30 };

// ─── IndexedDB storage for large datasets ──────────────────────
// localStorage caps out at ~5-10MB per origin (hard browser limit, not
// something the app can raise). Heavy datasets — raw sales/suppliers
// transactions and customer files — can outgrow that on real businesses with
// years of history. IndexedDB has a much larger quota (typically tied to
// available disk space), so those specific datasets live there instead.
// Everything else (settings, filenames, per-SKU procurement maps) stays in
// localStorage since it's small, bounded, and benefits from staying
// synchronous (simpler useState initializers, no loading flicker).
export const IDB_NAME = 'BizDataProDB';

export const IDB_STORE = 'kv';

export let _idbPromise = null;

export const openIDB = () => {
  if (_idbPromise) return _idbPromise;
  _idbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('IndexedDB not supported')); return; }
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _idbPromise;
};

export const idbGet = async (key) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
};

export const idbSet = async (key, value) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => { queueDataset(key, value); resolve(true); };
    tx.onerror = () => reject(tx.error);
  });
};

export const idbDelete = async (key) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => { queueDataset(key, null); resolve(true); };
    tx.onerror = () => reject(tx.error);
  });
};

// Keys that live in IndexedDB instead of localStorage (the heavy datasets).
export const IDB_KEYS = ['dashboardSalesData','dashboardSuppliersData','customerMonthlyData','customerProductData'];

// ─── Soft-delete (trash) for the heavy datasets ─────────────────
// Clearing a whole tab (sales/suppliers/customers) is one click and easy to
// hit by accident — a wrong tab, a wrong button. Before actually clearing,
// the previous value is stashed under `_trash_<key>` for 7 days (purged by
// the app-load effect), so "Restore" is possible without re-importing from
// Priority. Not used for tiny per-row deletes (e.g. one open order) — only
// for whole-dataset clears, where re-import is the expensive alternative.
export const trashSet = async (key, value, extra) => {
  try { await idbSet('_trash_' + key, { value, extra, deletedAt: Date.now() }); } catch { /* best-effort safety net only */ }
};

export const trashGet = async (key) => { try { return await idbGet('_trash_' + key); } catch { return null; } };

export const trashClear = async (key) => { try { await idbDelete('_trash_' + key); } catch { /* best-effort */ } };

export const COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#06b6d4','#84cc16','#f43f5e','#6366f1'];

export const CHART_COLORS = { blue:'#3b82f6', green:'#10b981', amber:'#f59e0b', red:'#ef4444', purple:'#8b5cf6' };

// ─── PARSING ───────────────────────────────────────────
export const parseCSVLine = (line) => {
  const row = []; let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (line[i+1]==='"') { cur+='"'; i++; } else inQ=!inQ; }
    else if (c===',' && !inQ) { row.push(cur.trim()); cur=''; }
    else cur+=c;
  }
  row.push(cur.trim()); return row;
};

export const detectHeaders = (lines) => {
  const known = ['תאריך','חודש','מקט','מק"ט',"מק'ט",'תיאור','תאור','כמות','סכום','הכנסה','מחיר','יחידה',"יח'",'ספק','שם ספק','שם הספק','Supplier','הוצאה'];
  for (let i=0; i<Math.min(lines.length,30); i++) {
    if (!known.some(k=>lines[i].includes(k))) continue;
    const h = parseCSVLine(lines[i]).map(c=>c.replace(/^"|"$/g,'').replace(/""/g,'"').trim());
    if (h.filter(c=>known.some(k=>c.includes(k))).length>=2) return { index:i, headers:h };
  }
  const fi = lines.findIndex(l=>l.trim());
  if (fi===-1) return { index:-1, headers:[] };
  return { index:fi, headers:parseCSVLine(lines[fi]).map(c=>c.replace(/^"|"$/g,'').replace(/""/g,'"').trim()) };
};

export const parseCSV = (text) => {
  const lines = text.split('\n');
  const { index, headers } = detectHeaders(lines);
  if (index===-1) return { data:[], type:'unknown' };
  const type = headers.some(h=>h.includes('ספק')||h.includes('Supplier')||h.includes('הוצאה')) ? 'suppliers' : 'sales';
  const result = [];
  for (let i=index+1; i<lines.length; i++) {
    const line = lines[i]; if (!line.trim()) continue;
    const vals = parseCSVLine(line);
    const row = {}; let hasData=false;
    headers.forEach((h,j) => { if (!h||j>=vals.length) return; row[h]=vals[j]; if(vals[j]?.trim()) hasData=true; });
    if (hasData) result.push(row);
  }
  return { data:result, type };
};

export const processRow = (row, index, fileName, type) => {
  const id = `${Date.now()}-${Math.random().toString(36).substr(2,9)}-${index}-${fileName}`;
  let date = '';
  if (row['שנה'] && row['חודש']) {
    date = `${row['חודש']}-${row['שנה'].toString().slice(-2)}`;
  } else {
    date = normalizeDate(row['תאריך'] || row['חודש']);
  }
  const rawTotal = row['סה"כ סכום']||row['הכנסה בשקלים']||row['הוצאה משוערכת']||row["הוצאה כולל מע'מ"]||row['סה"כ']||'0';
  const total = parseFloat(rawTotal.toString().replace(/[^\d.-]/g,''));
  const quantity = parseFloat((row['כמות']||'0').toString().replace(/[^\d.-]/g,''));
  const sku = row['מקט מוצר']||row["מק'ט"]||row['מקט']||row["מס' ספק"]||'';
  const description = row['תיאור מוצר']||row['תאור מוצר']||row['שם ספק']||row['שם הספק']||'';
  const supplier = row['ספק']||row['שם ספק']||row['שם הספק']||'כללי';
  return { id, date, sku, description, quantity:isNaN(quantity)?0:quantity, total:isNaN(total)?0:total, unit:row['יחידה']||row["יח'"], supplier };
};

// ─── UI COMPONENTS ────────────────────────────────────

// Animated number counter
export const AnimatedNumber = ({ value, formatter = (v) => v, duration = 800 }) => {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);
  useEffect(() => {
    const start = prevRef.current, end = value, startTime = performance.now();
    const tick = (now) => {
      const t = Math.min((now - startTime) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const current = start + (end - start) * ease;
      setDisplay(current);
      if (t < 1) requestAnimationFrame(tick);
      else prevRef.current = end;
    };
    requestAnimationFrame(tick);
  }, [value, duration]);
  return <span>{formatter(display)}</span>;
};

// Sparkline mini chart
export const Sparkline = ({ data, color = '#3b82f6', positive = true }) => {
  if (!data || data.length < 2) return null;
  const vals = data.map(d => d.value || 0);
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const w = 80, h = 32;
  const coords = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - ((v - min) / range) * h]);
  const points = coords.map(([x,y]) => `${x},${y}`).join(' ');
  const areaPoints = `0,${h} ${points} ${w},${h}`;
  const gradId = `sparkGrad-${color.replace('#','')}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="opacity-90">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35}/>
          <stop offset="100%" stopColor={color} stopOpacity={0}/>
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} stroke="none"/>
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

// KPI Card with sparkline
export const KPICard = ({ title, value, formatted, subtext, icon: Icon, color, trend, sparkData, isDarkMode, onClick }) => {
  // compact key number — same look as the overview (small title, big number, one line under it)
  const accent = { blue: '#2563eb', green: '#059669', amber: '#d97706', red: '#dc2626', purple: '#7c3aed', cyan: '#0891b2' }[color] || '#2563eb';
  const hasTrend = trend !== undefined && trend !== null && !isNaN(trend);
  return (
    <div onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? (e => { if (e.key === 'Enter') onClick(); }) : undefined}
      className={`rounded-2xl border px-4 py-3 transition-colors ${onClick ? 'cursor-pointer' : ''} ${isDarkMode ? `bg-slate-800 border-slate-700 ${onClick ? 'hover:bg-slate-700/40' : ''}` : `bg-white border-slate-200/80 ${onClick ? 'hover:bg-slate-50' : ''}`}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-xs flex items-center gap-1.5 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{Icon && <Icon className="w-3.5 h-3.5" style={{ color: accent }} />}{title}</p>
          <p className={`text-2xl font-bold tabular-nums leading-tight mt-0.5 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{formatted || value}</p>
        </div>
        {sparkData && <span className="hidden sm:block pt-1"><Sparkline data={sparkData} color={accent} /></span>}
      </div>
      {(hasTrend || subtext) && (
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-snug">
          {hasTrend && <span className={`font-bold ${trend >= 0 ? 'text-emerald-500' : 'text-red-500'}`} dir="ltr">{trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}%</span>}
          {subtext && <span className={isDarkMode ? 'text-slate-400' : 'text-slate-500'}>{subtext}</span>}
        </p>
      )}
    </div>
  );
};

// Overview Dashboard Page
// ─── STOCK COUNT PAGE ─────────────────────────────────────
// A plain count list for the warehouse: pick items, type what's on the shelf, see the
// difference from Priority, and tick each line once it was fixed by hand in Priority.
// Nothing is sent to Priority. The list is kept in localStorage ('stockCount'), which the
// cloud layer saves to the server, so a count started on the phone continues on the PC.
export const readJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };

// Search: SKU or description, any part of it. '*' = any run of characters ("WOLF*24V").
// Without '*', every word must appear somewhere (in any order).
export const countMatcher = (q) => {
  const t = q.trim().toLowerCase();
  if (!t) return () => false;
  if (t.includes('*')) {
    const re = new RegExp(t.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i');
    return (sku, name) => re.test(sku) || re.test(name);
  }
  const words = t.split(/\s+/).filter(Boolean);
  return (sku, name) => { const hay = (sku + ' ' + name).toLowerCase(); return words.every(w => hay.includes(w)); };
};

export const StockCountPage = ({ isDarkMode }) => {
  const stock = useMemo(() => readJson('procurementStock', {}), []);
  const names = useMemo(() => readJson('procurementNames', {}), []);
  const syncAt = useMemo(() => { try { return Number(localStorage.getItem('prioritySyncAt')) || null; } catch { return null; } }, []);
  const catalog = useMemo(() => {
    const keys = new Set([...Object.keys(names), ...Object.keys(stock)]);
    return [...keys].filter(Boolean).map(k => ({ k, n: names[k] || '', q: stock[k] ?? null })).sort((a, b) => a.k.localeCompare(b.k));
  }, [names, stock]);
  const [items, setItemsState] = useState(() => readJson('stockCount', { items: [] }).items || []);
  const setItems = (fn) => setItemsState(prev => {
    const next = typeof fn === 'function' ? fn(prev) : fn;
    try { localStorage.setItem('stockCount', JSON.stringify({ items: next })); } catch { /* kept on screen */ }
    return next;
  });
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all'); // all | todo | diff | done
  const inList = useMemo(() => new Set(items.map(x => x.k)), [items]);
  const results = useMemo(() => { const m = countMatcher(q); return q.trim() ? catalog.filter(x => m(x.k, x.n)) : []; }, [q, catalog]);
  const add = (list) => setItems(prev => { const have = new Set(prev.map(x => x.k)); return [...prev, ...list.filter(x => !have.has(x.k)).map(x => ({ k: x.k, n: x.n, addedAt: Date.now() }))]; });
  const setCount = (k, v) => setItems(prev => prev.map(x => x.k !== k ? x : (v === '' ? { ...x, counted: undefined, sysAtCount: undefined, countedAt: undefined }
    : { ...x, counted: Number(v), sysAtCount: x.sysAtCount ?? (stock[k] ?? null), countedAt: Date.now() })));
  const toggleDone = (k) => setItems(prev => prev.map(x => x.k !== k ? x : { ...x, done: !x.done, doneAt: !x.done ? Date.now() : undefined }));
  const remove = (k) => setItems(prev => prev.filter(x => x.k !== k));
  const diffOf = (x) => x.counted == null || x.sysAtCount == null ? null : Math.round((x.counted - x.sysAtCount) * 100) / 100;
  const counts = { all: items.length, todo: items.filter(x => x.counted == null).length, diff: items.filter(x => (diffOf(x) || 0) !== 0 && !x.done).length, done: items.filter(x => x.done).length };
  const shown = items.filter(x => filter === 'all' ? true : filter === 'todo' ? x.counted == null : filter === 'diff' ? (diffOf(x) || 0) !== 0 && !x.done : x.done)
    .slice().sort((a, b) => (a.done - b.done));
  const exportExcel = () => {
    const rows = items.filter(x => x.counted != null);
    const aoa = [['מק"ט', 'מוצר', 'רשום ב-Priority', 'נספר', 'הפרש', 'עודכן ב-Priority', 'נספר בתאריך'],
      ...rows.map(x => [x.k, x.n, x.sysAtCount ?? '', x.counted, diffOf(x) ?? '', x.done ? 'כן' : '', x.countedAt ? new Date(x.countedAt).toLocaleString('he-IL') : ''])];
    const wb = XLSXLib.utils.book_new(); const ws = XLSXLib.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 16 }, { wch: 40 }, { wch: 14 }, { wch: 8 }, { wch: 8 }, { wch: 14 }, { wch: 18 }];
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSXLib.utils.book_append_sheet(wb, ws, 'ספירת מלאי');
    XLSXLib.writeFile(wb, `ספירת_מלאי_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500', strong = isDarkMode ? 'text-slate-100' : 'text-slate-800';
  const card = `rounded-2xl border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`;
  const fmt = (v) => v == null ? '—' : Number(v).toLocaleString();
  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className={`${card} p-4 space-y-3`}>
        <div>
          <h2 className={`font-bold ${strong}`}>הוספת מוצרים לספירה</h2>
          <p className={`text-xs ${muted}`}>חיפוש לפי מק"ט או תיאור, גם חלק ממנו. <b>*</b> = כל רצף תווים, למשל <span dir="ltr" className="font-mono">WOLF*24V</span>. מלאי Priority נכון ל-{syncAt ? new Date(syncAt).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'הסנכרון האחרון'}.</p>
        </div>
        <div className="relative">
          <Search className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3 ${muted}`} />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder='מק"ט או תיאור (אפשר עם *)' aria-label="חיפוש מוצר לספירה" enterKeyHint="search"
            className={`w-full pr-9 pl-3 py-3 rounded-xl border text-base focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200'}`} />
        </div>
        {!catalog.length && <p className={`text-sm ${isDarkMode ? 'text-orange-300' : 'text-orange-700'}`}>אין עדיין רשימת פריטים — סנכרן מ-Priority (מרכז הסנכרונים בתפריט).</p>}
        {q.trim() && (
          <div className={`rounded-xl border ${isDarkMode ? 'border-slate-700' : 'border-slate-200'}`}>
            <div className={`flex items-center gap-2 px-3 py-2 text-xs border-b ${isDarkMode ? 'border-slate-700' : 'border-slate-100'} ${muted}`}>
              <span className="flex-1">{results.length.toLocaleString()} תוצאות</span>
              {results.length > 1 && results.length <= 300 && (
                <button type="button" onClick={() => add(results)} className={`font-semibold ${isDarkMode ? 'text-blue-300' : 'text-blue-700'}`}>הוסף את כולן ({results.filter(x => !inList.has(x.k)).length})</button>
              )}
            </div>
            <ul className={`max-h-80 overflow-y-auto divide-y ${isDarkMode ? 'divide-slate-700/60' : 'divide-slate-100'}`}>
              {results.slice(0, 60).map(x => (
                <li key={x.k}>
                  <button type="button" disabled={inList.has(x.k)} onClick={() => add([x])}
                    className={`w-full text-right px-3 py-2.5 flex items-center gap-3 ${inList.has(x.k) ? 'opacity-50' : (isDarkMode ? 'active:bg-slate-700' : 'active:bg-slate-100')}`}>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm font-semibold leading-snug ${strong}`}>{x.n || x.k}</span>
                      <span className={`text-xs font-mono ${muted}`}><SkuLink sku={x.k}/></span>
                    </span>
                    <span className={`text-xs ${muted}`}>ב-Priority: <b className={strong}>{fmt(x.q)}</b></span>
                    <span className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-lg font-bold ${inList.has(x.k) ? (isDarkMode ? 'bg-slate-700 text-slate-400' : 'bg-slate-100 text-slate-400') : 'bg-blue-600 text-white'}`}>{inList.has(x.k) ? '✓' : '+'}</span>
                  </button>
                </li>
              ))}
              {results.length > 60 && <li className={`px-3 py-2 text-xs ${muted}`}>ועוד {results.length - 60} — צמצם את החיפוש</li>}
              {!results.length && <li className={`px-3 py-3 text-sm ${muted}`}>לא נמצא מוצר</li>}
            </ul>
          </div>
        )}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="p-4 flex flex-wrap items-center gap-2">
          <h2 className={`font-bold flex-1 ${strong}`}>רשימת ספירה</h2>
          <button type="button" onClick={exportExcel} disabled={!items.some(x => x.counted != null)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-40 ${isDarkMode ? 'border-slate-600 text-slate-200' : 'border-slate-300 text-slate-700'}`}>Excel</button>
          {counts.done > 0 && <button type="button" onClick={() => { if (window.confirm(`להסיר מהרשימה ${counts.done} פריטים שכבר עודכנו ב-Priority?`)) setItems(prev => prev.filter(x => !x.done)); }} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${isDarkMode ? 'border-slate-600 text-slate-200' : 'border-slate-300 text-slate-700'}`}>נקה מה שעודכן</button>}
        </div>
        <div role="group" aria-label="סינון" className="px-4 pb-3 flex flex-wrap gap-1.5 text-xs">
          {[['all', 'הכל'], ['todo', 'לא נספרו'], ['diff', 'עם הפרש — לעדכון'], ['done', 'עודכנו']].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-full font-semibold ${filter === k ? 'bg-blue-600 text-white' : (isDarkMode ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600')}`}>{l} ({counts[k]})</button>
          ))}
        </div>
        {!items.length ? <p className={`px-4 pb-6 text-sm ${muted}`}>הרשימה ריקה. חפש מוצרים למעלה והוסף אותם.</p> : (
          <ul className={`divide-y border-t ${isDarkMode ? 'divide-slate-700/60 border-slate-700' : 'divide-slate-100 border-slate-100'}`}>
            {shown.map(x => {
              const d = diffOf(x);
              const now = stock[x.k] ?? null;
              const prioFixed = x.counted != null && now != null && now === x.counted && d !== 0;
              return (
                <li key={x.k} className={`px-4 py-3 ${x.done ? 'opacity-55' : ''}`}>
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold leading-snug ${strong}`}>{x.n || x.k}</p>
                      <p className={`text-xs font-mono ${muted}`}><SkuLink sku={x.k}/></p>
                    </div>
                    <button type="button" onClick={() => remove(x.k)} aria-label={`הסר את ${x.n || x.k}`} className={`p-1.5 rounded-lg ${muted}`}><X className="w-4 h-4" /></button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <div className="text-center min-w-[64px]"><p className={`text-[11px] ${muted}`}>ב-Priority</p><p className={`text-lg font-bold tabular-nums ${strong}`}>{fmt(x.sysAtCount ?? now)}</p></div>
                    <label className="text-center">
                      <span className={`block text-[11px] ${muted}`}>נספר</span>
                      <input type="number" inputMode="decimal" min="0" step="any" value={x.counted ?? ''} onChange={e => setCount(x.k, e.target.value)} aria-label={`כמות שנספרה — ${x.n || x.k}`}
                        className={`w-24 text-center text-lg font-bold py-1.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`} />
                    </label>
                    <div className="text-center min-w-[64px]"><p className={`text-[11px] ${muted}`}>הפרש</p>
                      <p className={`text-lg font-bold tabular-nums ${d == null ? muted : d === 0 ? 'text-emerald-500' : 'text-red-500'}`} dir="ltr">{d == null ? '—' : d === 0 ? '✓' : `${d > 0 ? '+' : ''}${d}`}</p></div>
                    <label className={`mr-auto inline-flex items-center gap-2 text-sm font-semibold cursor-pointer select-none ${x.done ? (isDarkMode ? 'text-emerald-300' : 'text-emerald-700') : strong}`}>
                      <input type="checkbox" checked={!!x.done} onChange={() => toggleDone(x.k)} className="w-6 h-6 accent-emerald-600" />
                      עודכן ב-Priority
                    </label>
                  </div>
                  {prioFixed && !x.done && <p className={`mt-1 text-xs ${isDarkMode ? 'text-emerald-300' : 'text-emerald-700'}`}>נראה שכבר עודכן — בסנכרון האחרון Priority מראה {fmt(now)}</p>}
                  {x.counted != null && x.sysAtCount != null && now != null && now !== x.sysAtCount && !prioFixed && <p className={`mt-1 text-xs ${muted}`}>מאז הספירה Priority השתנה ל-{fmt(now)}</p>}
                </li>
              );
            })}
            {!shown.length && <li className={`px-4 py-4 text-sm ${muted}`}>אין פריטים בסינון הזה</li>}
          </ul>
        )}
      </div>
    </div>
  );
};

// ─── CUSTOMERS PAGE ─────────────────────────────────────
// policy / tag chips of a customer (set in the customer card)
export const CustMarkChips = ({ p, defs }) => {
  if (!p) return null;
  const pol = p.policy && p.policy !== 'normal' ? CREDIT_POLICIES.find(x => x.id === p.policy) : null;
  const tags = (p.tags || []).map(t => (defs || DEFAULT_TAGS).find(x => x.id === t)).filter(Boolean);
  if (!pol && !tags.length) return null;
  return (<>
    {pol && <span className={`mr-1.5 inline-block align-middle text-[10px] font-bold px-1.5 py-0.5 rounded ${pol.tone==='now'?'bg-red-600 text-white':pol.tone==='watch'?'bg-amber-100 text-amber-900':'bg-slate-200 text-slate-700'}`}>{pol.label}</span>}
    {tags.map(t => <span key={t.id} className="mr-1 inline-block align-middle text-[10px] font-bold px-1.5 py-0.5 rounded text-white" style={{ background: t.color }}>{t.label}</span>)}
  </>);
};

// ─── OVERVIEW: the morning screen — how sales are going and what needs attention today ───
// Same numbers as the weekly email and the procurement page (buildDigest on the stored data).
export const OVERVIEW_APP_KEYS = ['procurementStock','procurementSupplier','procurementCost','procurementCurrency','exchangeRates','openOrders','procShipSupplierMap',
  'procOutlierDecisions','procurementLeadTime','procLeadAddTransit','excludeCurrentMonth','procSkipStockoutMonths','procurementMinStock','procurementCostHistory',
  'procurementMOQ','procurementNames','prioritySyncAt','procAvgWindow','procMonthsToStock','procDefaultLeadTime','procOrderBlock','procShipPoLinks','procShipReceived','procShipDelivery','procShipExtraSups','procUsageMarks','procSubstitutes','procAlertSnooze','procOwnMadeAlertDays','procPackSize','procShipManual','procPoExclude','procPayTerms','procForecastLog','procBom','procSupInfo','custCreditLimits','custDebtNotes','custPayLog','todayDone','custPolicy','custWatch','custTagDefs'];

export const readAppState = (keys) => { const o = {}; keys.forEach(k => { let v = null; try { v = localStorage.getItem(k); } catch { /* none */ } if (v == null) return; try { o[k] = JSON.parse(v); } catch { o[k] = v; } }); return o; };

// Empty State
// "Sync from Priority" call-to-action used on the sales and customers tabs.
export const PrioritySyncBar = ({ isDarkMode, range, lastSyncAt, onSync, what }) => (
  <div className={`flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl text-sm border ${isDarkMode?'bg-blue-500/10 border-blue-500/20 text-blue-200':'bg-blue-50 border-blue-200 text-blue-900'}`}>
    <RefreshCw className="w-4 h-4 shrink-0"/>
    <p className="flex-1 min-w-[240px]">
      {range
        ? <>{what} מתעדכנים מחשבוניות המכירה ב-Priority ({isoToDisplay(range.from)}–{isoToDisplay(range.to)}){lastSyncAt ? ` · סונכרן לאחרונה ${new Date(lastSyncAt).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}` : ''}. לא צריך להעלות קבצים.</>
        : <>אפשר למשוך את {what} ישירות מ-Priority, בלי קבצים. הסנכרון הראשון לוקח כמה דקות.</>}
    </p>
    {onSync && <button type="button" onClick={onSync} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">
      <Activity className="w-4 h-4"/> סנכרן עכשיו מ-Priority
    </button>}
  </div>
);

export const EmptyState = ({ isDarkMode, activeTab, onSync, onOpenFiles }) => (
  <div className="flex flex-col items-center justify-center h-full text-center p-8 animate-in fade-in zoom-in duration-500">
    <div className="relative mb-6">
      <div className={`absolute inset-0 rounded-3xl blur-2xl opacity-40 ${isDarkMode?'bg-blue-600':'bg-blue-300'}`}/>
      <div className={`relative p-8 rounded-3xl ${isDarkMode?'bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700':'bg-gradient-to-br from-slate-50 to-white border border-slate-100'}`}>
        <FileSpreadsheet className={`w-14 h-14 ${isDarkMode?'text-slate-500':'text-slate-300'}`} />
      </div>
    </div>
    <h3 className={`text-2xl font-bold mb-2 ${isDarkMode?'text-white':'text-slate-800'}`}>אין נתונים עדיין</h3>
    <p className={`max-w-xs mb-4 text-sm leading-relaxed ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
      {activeTab==='sales' ? 'הנתונים מגיעים מחשבוניות המכירה ב-Priority.' : 'הנתונים האלה מגיעים מקובץ ישן.'}
    </p>
    {activeTab==='sales' && onSync && (
      <button type="button" onClick={onSync} className="mb-3 inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">
        <Activity className="w-4 h-4"/> סנכרן מכירות מ-Priority
      </button>
    )}
    {onOpenFiles && (
      <button type="button" onClick={onOpenFiles} className={`text-xs font-semibold underline ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
        היסטוריה ישנה מקבצים (בהגדרות)
      </button>
    )}
  </div>
);

// Autocomplete
export const Autocomplete = ({ options, value, onChange, placeholder, icon: Icon, multiple=false, maxSelections=Infinity, isDarkMode }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef(null);
  useEffect(() => { if (!multiple) setSearch(value||''); }, [value, multiple]);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); if (!multiple) setSearch(value||''); else setSearch(''); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [value, multiple]);
  const filtered = useMemo(() => !search ? options : options.filter(o=>smartMatch(o, search)), [options, search]);
  const handleSelect = (opt) => {
    if (multiple) { onChange(value.includes(opt) ? value.filter(v=>v!==opt) : value.length<maxSelections ? [...value,opt] : value); setSearch(''); }
    else { onChange(opt); setSearch(opt); setOpen(false); }
  };
  const limitReached = multiple && value.length >= maxSelections;
  return (
    <div className="relative w-full" ref={ref}>
      <div
        className={`relative flex items-center flex-wrap gap-1.5 w-full pl-9 pr-4 py-2.5 border rounded-xl transition-all cursor-text
          ${isDarkMode?'bg-slate-900 border-slate-700 focus-within:border-blue-500 text-white':'bg-white border-slate-200 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-50 text-slate-800'}
          ${limitReached?isDarkMode?'border-orange-500/40':'border-orange-200 bg-orange-50/50':''}`}
        onClick={() => document.getElementById(`ac-${placeholder}`)?.focus()}
      >
        {Icon && <Icon className={`absolute right-3 top-3 w-4 h-4 pointer-events-none ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>}
        {multiple && Array.isArray(value) && value.map(v=>(
          <span key={v} className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg border ${isDarkMode?'bg-blue-500/20 text-blue-200 border-blue-500/30':'bg-blue-50 text-blue-700 border-blue-100'}`}>
            <span className="max-w-[100px] truncate">{v}</span>
            <X className="w-3 h-3 cursor-pointer hover:text-red-500" onClick={e=>{e.stopPropagation();onChange(value.filter(x=>x!==v));}}/>
          </span>
        ))}
        <input id={`ac-${placeholder}`} type="text" className={`flex-1 bg-transparent border-none focus:ring-0 text-sm min-w-[80px] p-0 ${isDarkMode?'text-white placeholder-slate-500':'text-slate-700 placeholder-slate-400'}`}
          placeholder={multiple&&value.length>0?(limitReached?'מקסימום':''):placeholder}
          value={search} disabled={limitReached}
          onChange={e=>{setSearch(e.target.value);setOpen(true);if(!multiple&&!e.target.value)onChange('');}}
          onFocus={()=>setOpen(true)}
        />
        {(search||(multiple&&value.length>0)||(!multiple&&value))
          ? <button onClick={e=>{e.stopPropagation();setSearch('');onChange(multiple?[]:'');if(!multiple)setOpen(false);}} className="absolute left-2 top-3 text-slate-400 hover:text-red-500"><X className="w-4 h-4"/></button>
          : <ChevronDown className={`absolute left-2 top-3 w-4 h-4 pointer-events-none ${isDarkMode?'text-slate-600':'text-slate-300'}`}/>
        }
      </div>
      {open && !limitReached && (
        <div
          style={isDarkMode?{background:'#1e293b',borderColor:'#334155',color:'#f1f5f9'}:{background:'#fff',borderColor:'#f1f5f9',color:'#0f172a'}}
          className="absolute z-50 w-full mt-1.5 border rounded-xl shadow-2xl max-h-52 overflow-y-auto text-right animate-in fade-in slide-in-from-top-1 duration-150">
          {filtered.length>0 ? filtered.map((opt,i)=>{
            const sel = multiple?value.includes(opt):value===opt;
            return <div key={i}
              style={isDarkMode
                ? { borderBottomColor:'rgba(51,65,85,0.5)', color: sel?'#93c5fd':'#cbd5e1', background: sel?'rgba(30,58,138,0.3)':'transparent' }
                : { borderBottomColor:'#f8fafc', color: sel?'#1d4ed8':'#334155', background: sel?'#eff6ff':'transparent' }
              }
              className="px-4 py-2.5 cursor-pointer text-sm flex items-center justify-between border-b last:border-0 transition-colors hover:opacity-80"
              onClick={()=>handleSelect(opt)}>
              <span className={sel?'font-medium':''}>{opt}</span>
              {sel && <Check className="w-4 h-4 text-blue-500"/>}
            </div>;
          }) : <div style={isDarkMode?{color:'#64748b'}:{color:'#94a3b8'}} className="px-4 py-3 text-sm text-center">לא נמצאו תוצאות</div>}
        </div>
      )}
    </div>
  );
};

// AI Report Modal
export const AIModal = ({ isOpen, onClose, loading, report, isDarkMode }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className={`rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden ${isDarkMode?'bg-slate-800 border border-slate-700':'bg-white'}`}>
        <div className={`p-6 border-b flex justify-between items-center ${isDarkMode?'border-slate-700 bg-slate-900/50':'border-slate-100 bg-gradient-to-l from-indigo-50 to-white'}`}>
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${isDarkMode?'bg-indigo-500/20':'bg-indigo-100'}`}><Sparkles className="w-5 h-5 text-indigo-500"/></div>
            <h2 className={`text-lg font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>תובנות AI</h2>
          </div>
          <button onClick={onClose} className={`p-2 rounded-full ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-100'}`}><X className={`w-5 h-5 ${isDarkMode?'text-slate-400':'text-slate-500'}`}/></button>
        </div>
        <div className="p-6 overflow-y-auto flex-1 text-right" dir="rtl">
          {loading ? (
            <div className="flex flex-col items-center py-12 gap-4">
              <Loader2 className="w-10 h-10 text-indigo-500 animate-spin"/>
              <p className={`font-medium animate-pulse ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מנתח נתונים...</p>
            </div>
          ) : (
            <p className={`whitespace-pre-wrap leading-relaxed ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{report || 'לא ניתן להפיק דוח.'}</p>
          )}
        </div>
        <div className={`p-4 border-t flex justify-end ${isDarkMode?'border-slate-700 bg-slate-900/30':'border-slate-100 bg-slate-50'}`}>
          <button onClick={onClose} className={`px-6 py-2 rounded-xl text-sm font-medium border ${isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>סגור</button>
        </div>
      </div>
    </div>
  );
};

// Bought in packs, sold by the unit: "= 4 חב׳ של 10" next to a quantity in units
export const packText = (p, qty) => {
  if (!(p?.packSize > 1) || !(qty > 0)) return '';
  const n = qty / p.packSize, unit = p.packUnit && !/^יח/.test(p.packUnit) ? p.packUnit : 'חב׳';
  return `= ${Number.isInteger(Math.round(n * 1000) / 1000) ? Math.round(n) : n.toFixed(1)} ${unit} של ${p.packSize}`;
};

// ── A SKU anywhere on the site opens the product card (the procurement drawer, over the current page) ──
export const ProductCardCtx = React.createContext(null);

export const SkuLink = ({ sku, children, className = '', title }) => {
  const ctx = React.useContext(ProductCardCtx);
  const label = children ?? sku;
  if (!ctx || !sku) return <span className={className}>{label}</span>;
  return (
    <span role="button" tabIndex={0} title={title || `פתח כרטיס פריט ${sku}`}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); ctx.open(sku); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ctx.open(sku); } }}
      className={`${className} cursor-pointer underline decoration-dotted decoration-1 underline-offset-2 hover:decoration-solid hover:text-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 rounded-sm`}>{label}</span>
  );
};

// ── Selling prices in the product drawer: live from Priority (src/itemPrices.js) ──
export const curSym = (c) => { const t = String(c || '').trim(); return !t || /ש"?ח|ILS|NIS|₪/i.test(t) ? '₪' : t === 'דולר' ? '$' : t; };

export const fmtPrice = (v, c) => v == null ? '—' : `${curSym(c)}${Number(v).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;

export const ItemPricesPanel = ({ sku, unitCost, isDarkMode, buyers = null }) => {
  // loaded from Priority only when asked (it counts towards the quota, and a card opens far more often than prices are needed)
  const [st, setSt] = useState({ loading: false, err: '', data: null });
  const [asked, setAsked] = useState(false);
  const [custs, setCusts] = useState({ loading: false, err: '', map: null, at: null });
  const [showAll, setShowAll] = useState(false);
  const [openPl, setOpenPl] = useState(null);
  const load = useCallback(async (force = false) => {
    setSt(s => ({ ...s, loading: true, err: '' }));
    try { setSt({ loading: false, err: '', data: await fetchItemPrices(sku, { force }) }); }
    catch (e) { setSt({ loading: false, err: e.message, data: null }); }
  }, [sku]);
  const loadCusts = useCallback(async (force = false) => {
    setCusts(c => ({ ...c, loading: true, err: '' }));
    try { const r = await fetchCustomersByPriceList({ idbGet, idbSet, force }); setCusts({ loading: false, err: '', map: r.map, at: r.at }); }
    catch (e) { setCusts(c => ({ ...c, loading: false, err: e.message })); }
  }, []);
  useEffect(() => { setShowAll(false); setOpenPl(null); setAsked(false); setSt({ loading: false, err: '', data: null }); }, [sku]);
  const ask = () => { setAsked(true); load(); };
  useEffect(() => { if (st.data?.lists?.length && !custs.map && !custs.loading && !custs.err) loadCusts(); }, [st.data, custs.map, custs.loading, custs.err, loadCusts]);
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500', strong = isDarkMode ? 'text-white' : 'text-slate-900';
  const box = isDarkMode ? 'border-slate-700' : 'border-slate-200';
  const margin = (price, cur) => (unitCost > 0 && price > 0 && curSym(cur) === '₪') ? Math.round((1 - unitCost / price) * 100) : null;
  const marginTag = (price, cur, block = false) => { const m = margin(price, cur); return m == null ? null : <span className={`${block ? 'block text-[10px] font-normal' : 'text-[11px]'} ${m < 15 ? (isDarkMode?'text-red-300':'text-red-600') : muted}`}>{block ? '' : ' · '}רווח {m}%</span>; };
  const d = st.data;
  const relevant = (x) => !!(buyers && custs.map?.[x.pl]?.some(n => buyers.has(n)));
  const ranked = d ? [...d.lists].sort((a, b) => (relevant(b) - relevant(a)) || (b.approved - a.approved)) : [];
  const base = ranked.filter(x => x.approved && (!buyers || !custs.map || relevant(x)));
  const lists = showAll ? ranked : base;
  const hidden = d ? ranked.length - base.length : 0;
  const nets = d ? d.lists.filter(x => x.approved).map(x => ({ x, v: x.net ?? x.price, m: margin(x.net ?? x.price, x.cur) })).filter(o => o.v > 0) : [];
  const lowM = nets.filter(o => o.m != null && o.m < 15).sort((a, b) => a.m - b.m);
  const vmin = nets.length ? Math.min(...nets.map(o => o.v)) : null, vmax = nets.length ? Math.max(...nets.map(o => o.v)) : null;
  if (!asked) return (
    <section className="flex flex-wrap items-center gap-2">
      <h3 className={`text-sm font-bold ${strong}`}>מחירי מכירה</h3>
      <span className={`text-xs ${muted}`}>מחיר בסיס, מחירוני לקוח ומחירים מיוחדים — נקרא מפריוריטי</span>
      <button type="button" onClick={ask} className={`mr-auto px-3 py-1.5 rounded-lg border text-xs font-semibold ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>הצג מחירי מכירה</button>
    </section>
  );
  return (
    <section>
      <h3 className={`text-sm font-bold mb-1 flex items-center gap-2 ${strong}`}>מחירי מכירה
        <span className={`text-[11px] font-normal ${muted}`}>{st.loading ? 'טוען מפריוריטי…' : d ? `מפריוריטי, ${new Date(d.at).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})}` : ''}</span>
        {!st.loading && <button type="button" onClick={()=>load(true)} className={`text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>רענן</button>}
      </h3>
      {st.err && <p className={`text-xs ${isDarkMode?'text-red-300':'text-red-600'}`}>לא הצלחתי לקרוא את המחירים מפריוריטי: {st.err}</p>}
      {d && (
        <div className="space-y-2">
          {d.base.length > 0
            ? <div className="flex flex-wrap gap-2">{d.base.map(b => (
                <div key={b.label} className={`border rounded-lg px-3 py-1.5 ${box}`}>
                  <p className={`text-[11px] ${muted}`}>{b.label}</p>
                  <p className={`text-sm font-bold ${strong}`}>{fmtPrice(b.price, b.cur)}{marginTag(b.price, b.cur)}</p>
                </div>))}
              </div>
            : <p className={`text-xs ${muted}`}>אין מחיר בסיס בכרטיס הפריט.</p>}
          {d.lists.length > 0 && (
            <p className={`text-xs ${muted}`}>
              {d.lists.filter(x=>x.approved).length} מחירונים{vmin != null ? <> · <b className={strong}>{fmtPrice(vmin)}–{fmtPrice(vmax)}</b></> : null}{d.custPrices.length ? ` · ${d.custPrices.length} מחירים מיוחדים` : ''}
              {lowM.length > 0 && <span className={`block font-semibold ${isDarkMode?'text-red-300':'text-red-600'}`}>⚠ {lowM.slice(0, 3).map(o => `${o.x.name}: רווח ${o.m}%`).join(' · ')}{lowM.length > 3 ? ` ועוד ${lowM.length - 3}` : ''}</span>}
              {buyers && custs.map && <span className="block">מוצגים קודם המחירונים של לקוחות שקנו את המוצר בשנה האחרונה</span>}
            </p>
          )}
          {d.lists.length > 0 ? (
            <div className={`border rounded-lg overflow-hidden ${box}`}>
              <div className={`grid gap-2 px-3 py-1.5 text-[11px] font-semibold ${isDarkMode?'bg-slate-900/60 text-slate-400':'bg-slate-50 text-slate-500'}`} style={{gridTemplateColumns:'minmax(0,1fr) 72px 44px 80px 64px'}}>
                <span>מחירון לקוח</span><span>מחיר</span><span>הנחה</span><span>אחרי הנחה</span><span>לקוחות</span>
              </div>
              {lists.map((x, i) => {
                const cl = custs.map?.[x.pl]; const open = openPl === `${x.pl}|${i}`;
                return (
                  <div key={`${x.pl}|${i}`} className={`border-t ${box}`}>
                    <div className="grid gap-2 px-3 py-1.5 text-xs items-center" style={{gridTemplateColumns:'minmax(0,1fr) 72px 44px 80px 64px'}}>
                      <span className="min-w-0">
                        <span className={`block truncate ${strong}`} title={x.name}>{x.name}{!x.approved && <span className={`mr-1 text-[10px] ${muted}`}>({x.status || 'לא מאושר'})</span>}</span>
                        <span className={`text-[10px] ${muted}`}>{x.qty > 1 ? `מ-${x.qty} ${x.unit || 'יח׳'} · ` : ''}{x.date ? `עודכן ${isoToDisplay(x.date)}` : ''}</span>
                      </span>
                      <span>{fmtPrice(x.price, x.cur)}</span>
                      <span className={muted}>{x.discount ? `${x.discount}%` : '—'}</span>
                      <span className={`font-semibold ${strong}`}>{fmtPrice(x.net ?? x.price, x.cur)}{marginTag(x.net ?? x.price, x.cur, true)}</span>
                      <span>{custs.loading && !cl ? <span className={muted}>…</span> : cl?.length
                        ? <button type="button" onClick={()=>setOpenPl(open ? null : `${x.pl}|${i}`)} className={`underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{cl.length}</button>
                        : <span className={muted}>{custs.map ? '0' : '—'}</span>}</span>
                    </div>
                    {open && cl && <p className={`px-3 pb-2 text-[11px] leading-relaxed ${muted}`}>{cl.join(' · ')}</p>}
                  </div>
                );
              })}
              {hidden > 0 && <button type="button" onClick={()=>setShowAll(v=>!v)} className={`w-full text-right px-3 py-1.5 text-[11px] border-t ${box} ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{showAll ? 'הצג רק את הרלוונטיים' : `הצג עוד ${hidden} מחירונים (לקוחות שלא קנו את המוצר / לא מאושרים)`}</button>}
            </div>
          ) : <p className={`text-xs ${muted}`}>הפריט לא מופיע באף מחירון לקוח.</p>}
          {custs.err && <p className={`text-[11px] ${muted}`}>שיוך הלקוחות למחירונים לא נטען: {custs.err} <button type="button" onClick={()=>loadCusts(true)} className="underline">נסה שוב</button></p>}
          {d.custPrices.length > 0 && (
            <div>
              <p className={`text-xs font-semibold mb-1 ${strong}`}>מחירים מיוחדים ללקוחות</p>
              <ul className="text-xs space-y-0.5">{d.custPrices.map((c, i) => (
                <li key={i} className="flex justify-between gap-2"><bdi className="truncate">{c.name}</bdi>
                  <span className={strong}>{c.price ? fmtPrice(c.price, c.cur) : ''}{c.discount ? ` · הנחה ${c.discount}%` : ''}{c.familyDiscount ? ` · הנחת משפחה ${c.familyDiscount}%` : ''}{c.price ? marginTag(c.price, c.cur) : null}</span></li>))}
              </ul>
            </div>
          )}
          {unitCost > 0 && <p className={`text-[11px] ${muted}`}>הרווח מחושב מול עלות ₪{Number(unitCost).toLocaleString('he-IL',{maximumFractionDigits:2})} ליחידה (מחירים לפני מע״מ).</p>}
        </div>
      )}
    </section>
  );
};

// Chat Window
// The assistant writes light markdown: **bold**, "- " / "* " / "1. " lists. Rendered as plain elements (no HTML injection).
export const ChatSkus = ({ text }) => {
  const ctx = React.useContext(ProductCardCtx);
  if (!ctx) return text;
  // a known SKU in the answer ("WOLF 600 (959008206)", "מק״ט 959008206") → a link to its card
  const parts = String(text).split(/([A-Za-z0-9][A-Za-z0-9.\-_/]{2,})/g);
  return parts.map((t, i) => (i % 2 && ctx.isSku(t)) ? <SkuLink key={i} sku={t} className="font-mono"/> : <React.Fragment key={i}>{t}</React.Fragment>);
};

export const ChatInline = ({ text }) => String(text).split(/(\*\*[^*]+\*\*)/g).map((t, i) => /^\*\*[^*]+\*\*$/.test(t) ? <b key={i}><ChatSkus text={t.slice(2, -2)}/></b> : <ChatSkus key={i} text={t}/>);

export const ChatText = ({ text }) => {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = []; let list = null;
  const flush = () => { if (list) { out.push(<ul key={`u${out.length}`} className="list-disc pr-5 space-y-0.5">{list}</ul>); list = null; } };
  lines.forEach((ln, i) => {
    const m = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m) { (list ||= []).push(<li key={i}><ChatInline text={m[1]}/></li>); return; }
    flush();
    if (!ln.trim()) { out.push(<div key={i} className="h-1.5"/>); return; }
    const h = ln.match(/^#{1,4}\s+(.*)$/);
    out.push(<p key={i} className={h ? 'font-bold' : ''}><ChatInline text={h ? h[1] : ln}/></p>);
  });
  flush();
  return <div className="space-y-1">{out}</div>;
};

export const CHAT_EXAMPLES = ['מה קנה הלקוח הכי גדול שלנו השנה?', 'אילו מוצרים ירדו הכי הרבה ברבעון האחרון לעומת הקודם?', 'מה צריך להזמין עכשיו מבנינקה?', 'אילו משלוחים בדרך ומתי הם מגיעים?'];

export const ChatWindow = ({ isOpen, onClose, onSend, messages, thinking, status = '', isDarkMode }) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);
  useEffect(() => { if (isOpen) bottomRef.current?.scrollIntoView({behavior:'smooth'}); }, [messages, isOpen, status]);
  const submit = (e) => { e.preventDefault(); if (!input.trim() || thinking) return; onSend(input); setInput(''); };
  if (!isOpen) return null;
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  return (
    <div dir="rtl" className={`fixed bottom-24 left-6 z-50 w-[420px] h-[560px] max-md:inset-x-2 max-md:w-auto max-md:bottom-2 max-md:h-[75vh] rounded-2xl shadow-2xl border flex flex-col overflow-hidden animate-in slide-in-from-bottom-8 fade-in duration-300 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
      <div className="p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="bg-white/20 p-1.5 rounded-lg"><Bot className="w-4 h-4"/></div>
          <div>
            <p className="font-bold text-sm">עוזר AI</p>
            <p className="text-[10px] opacity-70">שאל על מכירות, לקוחות, מלאי, רכש ומשלוחים</p>
          </div>
        </div>
        <button onClick={onClose} aria-label="סגור" className="hover:bg-white/20 rounded-full p-1.5"><X className="w-4 h-4"/></button>
      </div>
      <div className={`flex-1 overflow-y-auto p-4 space-y-3 ${isDarkMode?'bg-slate-900':'bg-slate-50'}`}>
        {messages.length===0 && (
          <div className={`text-center text-sm mt-6 ${muted}`}>
            <Sparkles className="w-8 h-8 mx-auto mb-3 opacity-30"/>
            <p className="mb-3">שאל כל שאלה על הנתונים שלך. למשל:</p>
            <div className="space-y-2">
              {CHAT_EXAMPLES.map(q => (
                <button key={q} type="button" onClick={() => onSend(q)} className={`block w-full text-right px-3 py-2 rounded-xl border text-xs ${isDarkMode?'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300':'border-slate-200 bg-white hover:bg-blue-50 text-slate-700'}`}>{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m,i)=>(
          <div key={i} className={`flex ${m.role==='user'?'justify-start':'justify-end'}`}>
            <div className={`max-w-[90%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${m.role==='user'?(isDarkMode?'bg-slate-700 text-white rounded-br-sm border border-slate-600':'bg-white text-slate-800 rounded-br-sm border border-slate-100 shadow-sm'):(isDarkMode?'bg-indigo-950/60 text-slate-100 border border-indigo-900 rounded-bl-sm':'bg-indigo-50 text-slate-800 border border-indigo-100 rounded-bl-sm')}`}>
              {m.role==='user' ? m.content : <ChatText text={m.content}/>}
              {m.sources?.length > 0 && (
                <details className={`mt-2 text-[11px] ${muted}`}>
                  <summary className="cursor-pointer select-none">מבוסס על ({m.sources.length})</summary>
                  <ul className="mt-1 space-y-0.5 list-disc pr-4">{m.sources.map((x, j) => <li key={j}>{x}</li>)}</ul>
                </details>
              )}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex justify-end">
            <div className={`px-3 py-2 rounded-2xl rounded-bl-sm flex items-center gap-2 ${isDarkMode?'bg-slate-800':'bg-indigo-50'}`}>
              <div className="flex gap-1.5">{[0,150,300].map(d=><div key={d} className="w-2 h-2 bg-blue-400 rounded-full animate-bounce" style={{animationDelay:`${d}ms`}}/>)}</div>
              {status && <span className={`text-[11px] ${muted}`}>{status}</span>}
            </div>
          </div>
        )}
        <div ref={bottomRef}/>
      </div>
      <form onSubmit={submit} className={`p-3 border-t flex gap-2 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
        <input type="text" value={input} onChange={e=>setInput(e.target.value)} placeholder="הקלד שאלה..." aria-label="שאלה לעוזר"
          className={`flex-1 border rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-700 border-slate-600 text-white placeholder-slate-400':'bg-slate-50 border-slate-200'}`}/>
        <button type="submit" aria-label="שלח" disabled={thinking||!input.trim()} className={`p-2.5 rounded-full text-white transition-all active:scale-95 ${thinking||!input.trim()?'bg-slate-400 cursor-not-allowed':'bg-blue-600 hover:bg-blue-700 shadow-md'}`}>
          <Send className="w-4 h-4"/>
        </button>
      </form>
    </div>
  );
};

// Sort indicator
// Several supplier names (Hebrew and Latin mixed) — each isolated so the order never scrambles in RTL.
export const SupNames = ({ names }) => names.map((n, i) => <React.Fragment key={n}>{i > 0 && <span className="mx-1.5 opacity-50">·</span>}<bdi>{n}</bdi></React.Fragment>);

// "חסר" — a value the forwarder's file (or the person) hasn't given yet.
export const Missing = () => <span className="text-orange-600 font-semibold">חסר</span>;

// After the port: the person marks that the container is available for pickup, then that trucking is booked
// (type: מכולנוע / רגילה, pickup date, free note). Saved per shipment (procShipDelivery).
// Payment terms per supplier, for the cash-flow forecast (saved on the server). Priority's terms are the default.
export const PayTermsEditor = ({ open, onToggle, suppliers = [], payTerms = {}, supInfo = {}, onChange, isDarkMode }) => {
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const inp = `px-2 py-1 rounded-lg border text-xs w-16 ${isDarkMode ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;
  const sel = isDarkMode ? { background: '#0f172a', color: '#f1f5f9' } : {};
  return (
    <div className="mt-2">
      <button type="button" onClick={onToggle} aria-expanded={open} className={`text-xs font-semibold underline ${isDarkMode ? 'text-blue-300' : 'text-blue-700'}`}>
        {open ? 'סגור' : 'תנאי תשלום לפי ספק'} ({suppliers.length} ספקים עם הזמנות פתוחות)
      </button>
      {open && (
        <div className={`mt-2 overflow-x-auto rounded-xl border ${isDarkMode ? 'border-slate-700' : 'border-slate-200'}`}>
          <table className={`w-full text-xs text-right min-w-[640px] ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
            <thead className={isDarkMode ? 'bg-slate-900 text-slate-400' : 'bg-slate-50 text-slate-500'}>
              <tr><th className="px-3 py-2">ספק</th><th className="px-3 py-2">בפריוריטי</th><th className="px-3 py-2">מקדמה %</th><th className="px-3 py-2">יתרה — מתי</th><th className="px-3 py-2">ימים</th><th className="px-3 py-2">סוף חודש (שוטף)</th><th className="px-3 py-2"></th></tr>
            </thead>
            <tbody className={`divide-y ${isDarkMode ? 'divide-slate-700/60' : 'divide-slate-100'}`}>
              {suppliers.sort().map(sup => {
                const t = termsFor(sup, { manual: payTerms, supInfo });
                const cur = payTerms[sup] || { dep: 0, base: 'arrival', eom: t.eom, days: t.days };
                const set = (patch) => onChange(sup, { ...cur, ...patch });
                const pri = supInfo.bySup?.[sup]?.pay || '';
                return (
                  <tr key={sup}>
                    <td className="px-3 py-1.5 font-semibold">{sup}</td>
                    <td className={`px-3 py-1.5 ${muted}`}>{pri || '—'}{pri && !parsePayTerms(pri) ? ' (לא זוהה)' : ''}</td>
                    <td className="px-3 py-1.5"><input type="number" min="0" max="100" aria-label={`מקדמה ${sup}`} value={cur.dep ?? 0} onChange={e => set({ dep: Number(e.target.value) || 0 })} className={inp} /></td>
                    <td className="px-3 py-1.5">
                      <select value={cur.base || 'arrival'} aria-label={`בסיס תשלום ${sup}`} onChange={e => set({ base: e.target.value })} style={sel} className={`px-2 py-1 rounded-lg border text-xs ${isDarkMode ? 'border-slate-600' : 'border-slate-300 bg-white'}`}>
                        <option value="arrival">אחרי הגעה</option><option value="departure">ביציאת המשלוח</option>
                      </select>
                    </td>
                    <td className="px-3 py-1.5"><input type="number" min="0" aria-label={`ימים ${sup}`} value={cur.days ?? 0} onChange={e => set({ days: Number(e.target.value) || 0 })} className={inp} /></td>
                    <td className="px-3 py-1.5"><input type="checkbox" aria-label={`שוטף ${sup}`} checked={!!cur.eom} onChange={e => set({ eom: e.target.checked })} /></td>
                    <td className="px-3 py-1.5">{payTerms[sup] ? <button type="button" onClick={() => onChange(sup, null)} className={`underline ${muted}`}>חזרה לפריוריטי</button> : <span className={muted}>{t.source === 'priority' ? 'מפריוריטי' : 'לא הוגדר — ביום ההגעה'}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// A shipment entered by hand (air freight, UPS / FedEx / DHL) — new or edit.
export const ManualShipmentForm = ({ initial = null, suppliers = [], isDarkMode, onSave, onCancel }) => {
  const [f, setF] = useState(() => initial ? { ...initial } : { kind: 'air', carrier: '', track: '', sup: '', from: '', dep: new Date().toISOString().slice(0, 10), arr: '', pcs: '', kg: '', note: '', status: 'waiting' });
  const [carrierTouched, setCarrierTouched] = useState(!!initial?.carrier);
  const set = (patch) => setF(prev => ({ ...prev, ...patch }));
  const onTrack = (v) => { const g = guessCarrier(v); set({ track: v, ...(!carrierTouched && g ? { carrier: g, kind: g === 'air' ? 'air' : g === 'other' ? f.kind : 'courier' } : {}) }); };
  const inp = `w-full mt-1 px-3 py-2 rounded-xl border text-sm ${isDarkMode ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;
  const lab = `text-xs font-semibold ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`;
  const sel = isDarkMode ? { background: '#0f172a', color: '#f1f5f9' } : {};
  const ok = (f.track || f.note) && f.arr; // supplier is optional: a new supplier, or a shipment not from a supplier
  return (
    <form onSubmit={e => { e.preventDefault(); if (ok) onSave(f); }} className={`rounded-2xl border p-5 space-y-3 ${isDarkMode ? 'bg-slate-800 border-blue-500/40' : 'bg-white border-blue-200'}`}>
      <p className={`font-bold ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>{initial ? 'עריכת משלוח' : 'משלוח חדש (ידני)'}</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className={lab}>מספר מעקב / שטר מטען (AWB)
          <input value={f.track} onChange={e => onTrack(e.target.value)} placeholder="1Z… / 123-45678901 / 10 ספרות…" className={`${inp} font-mono`} dir="ltr" />
        </label>
        <label className={lab}>חברה
          <select value={f.carrier} onChange={e => { setCarrierTouched(true); const c = e.target.value; set({ carrier: c, kind: c === 'air' ? 'air' : c && c !== 'other' ? 'courier' : f.kind }); }} className={inp} style={sel}>
            <option value="">—</option>
            {Object.entries(SHIP_CARRIERS_MANUAL).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
          </select>
        </label>
        <label className={lab}>סוג
          <select value={f.kind} onChange={e => set({ kind: e.target.value })} className={inp} style={sel}>
            <option value="air">אווירי</option><option value="courier">שליחויות</option><option value="sea">ימי (לא בקובץ המשלח)</option>
          </select>
        </label>
        <label className={lab}>ספק <span className="font-normal opacity-70">(רשות — מהרשימה, שם חדש, או ריק)</span>
          <input value={f.sup} onChange={e => set({ sup: e.target.value })} list="manual-ship-sups" placeholder="בחר מהרשימה או הקלד" className={inp} />
          <datalist id="manual-ship-sups">{suppliers.map(n => <option key={n} value={n} />)}</datalist>
        </label>
        <label className={lab}>מאיפה<input value={f.from} onChange={e => set({ from: e.target.value })} placeholder="עיר / מדינה" className={inp} /></label>
        <label className={lab}>שלב
          <select value={f.status} onChange={e => set({ status: e.target.value })} className={inp} style={sel}>
            {MANUAL_SHIP_STEPS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <label className={lab}>יצא / נשלח<input type="date" value={f.dep} onChange={e => set({ dep: e.target.value })} className={inp} /></label>
        <label className={lab}>הגעה משוערת<input type="date" value={f.arr} onChange={e => set({ arr: e.target.value })} className={inp} required /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className={lab}>חבילות<input type="number" min="0" value={f.pcs} onChange={e => set({ pcs: e.target.value })} className={inp} /></label>
          <label className={lab}>משקל (ק"ג)<input type="number" min="0" step="any" value={f.kg} onChange={e => set({ kg: e.target.value })} className={inp} /></label>
        </div>
      </div>
      <label className={`${lab} block`}>הערה<input value={f.note} onChange={e => set({ note: e.target.value })} placeholder="מה במשלוח, מספר הזמנה, איש קשר…" className={inp} /></label>
      <div className="flex gap-2">
        <button type="submit" disabled={!ok} className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">{initial ? 'שמור שינויים' : 'הוסף משלוח'}</button>
        <button type="button" onClick={onCancel} className={`px-4 py-2 rounded-xl text-sm font-semibold border ${isDarkMode ? 'border-slate-600 text-slate-300' : 'border-slate-300 text-slate-700'}`}>ביטול</button>
        {!ok && <span className={`text-xs self-center ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>צריך ספק, הגעה משוערת, ומספר מעקב (או הערה)</span>}
      </div>
    </form>
  );
};

export const ShipDeliveryPanel = ({ s, onChange, isDarkMode }) => {
  const d = s.delivery || {};
  const today = new Date().toISOString().slice(0, 10);
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500', strong = isDarkMode ? 'text-slate-100' : 'text-slate-800';
  const input = `px-2 py-1.5 rounded-lg border text-sm ${isDarkMode ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-300 bg-white'}`;
  const atPort = s.stage.idx === 2;
  return (
    <div className={`rounded-xl border px-3 py-3 space-y-2 ${atPort && !d.booked ? (isDarkMode ? 'border-orange-500/40 bg-orange-500/5' : 'border-orange-200 bg-orange-50/60') : (isDarkMode ? 'border-slate-700' : 'border-slate-200')}`}>
      <p className={`text-xs font-bold ${strong}`}>הובלה מהנמל{atPort && !d.booked ? <span className="mr-2 text-orange-600">{d.avail ? 'לתאם הובלה' : 'לבדוק זמינות'}</span> : null}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="inline-flex items-center gap-2 min-h-[36px]">
          <input type="checkbox" className="w-4 h-4" checked={!!d.avail} onChange={e => onChange({ avail: e.target.checked ? (d.avail || today) : '' })}/>
          <span className={strong}>התקבלה זמינות</span>
        </label>
        {d.avail && <input type="date" aria-label="תאריך זמינות" value={d.avail} onChange={e => onChange({ avail: e.target.value || today })} className={input}/>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="inline-flex items-center gap-2 min-h-[36px]">
          <input type="checkbox" className="w-4 h-4" checked={!!d.booked} onChange={e => onChange(e.target.checked ? { booked: true, avail: d.avail || today } : { booked: false })}/>
          <span className={strong}>תואמה הובלה</span>
        </label>
        {d.booked && (
          <>
            <div role="group" aria-label="סוג הובלה" className="inline-flex rounded-lg border overflow-hidden text-sm">
              {SHIP_TRUCK_TYPES.map(t => (
                <button key={t} type="button" aria-pressed={d.type === t} onClick={() => onChange({ type: d.type === t ? '' : t })}
                  className={`px-3 py-1.5 font-semibold ${d.type === t ? 'bg-blue-600 text-white' : (isDarkMode ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-50')}`}>{t}</button>
              ))}
            </div>
            <label className={`inline-flex items-center gap-2 ${muted}`}>איסוף
              <input type="date" value={d.pickup || ''} onChange={e => onChange({ pickup: e.target.value })} className={input}/>
            </label>
            <input type="text" aria-label="הערה להובלה" placeholder="הערה (נהג, מספר הזמנה…)" defaultValue={d.note || ''} onBlur={e => { if ((e.target.value || '') !== (d.note || '')) onChange({ note: e.target.value.trim() }); }}
              className={`${input} flex-1 min-w-[160px]`}/>
          </>
        )}
      </div>
      {d.booked && (!d.type || !d.pickup) && <p className="text-xs text-orange-600 font-semibold">חסר: {[!d.type && 'סוג הובלה', !d.pickup && 'תאריך איסוף'].filter(Boolean).join(', ')}</p>}
    </div>
  );
};

// Grey tag for a product whose Priority item card is not active (shown only in search results).
export const InactiveBadge = ({ isDarkMode }) => (
  <span className={`mr-2 inline-block align-middle text-[10px] font-medium px-1.5 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-200 text-slate-500'}`}>לא פעיל</span>
);

export const SortIcon = ({ colKey, sortConfig }) => {
  if (sortConfig.key !== colKey) return <ArrowDown className="w-3 h-3 opacity-20 inline ml-1"/>;
  return sortConfig.direction === 'asc' ? <ArrowDown className="w-3 h-3 inline ml-1 text-blue-500 rotate-180"/> : <ArrowDown className="w-3 h-3 inline ml-1 text-blue-500"/>;
};

// ─── Click-to-sort for any table ───────────────────────────────────
// One hook per page; every table on it gets an id. Click a header: sort up,
// click again: down, third click: back to the table's own default order.
// Values are compared smartly — numbers as numbers, dates (dd/mm/yyyy,
// yyyy-mm-dd, mm-yy) as dates, text in Hebrew order — and empty cells always
// go to the bottom.
export const sortKeyOf = (v) => {
  if (v == null || v === '' || (typeof v === 'number' && isNaN(v))) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof Date) return isNaN(v) ? null : v.getTime();
  const s = String(v).trim();
  if (s === '—' || s === '-') return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2]-1, +m[3]);
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return Date.UTC(y, +m[2]-1, +m[1]); }
  m = s.match(/^(\d{1,2})-(\d{2})$/); // "MM-YY" month keys
  if (m) return Date.UTC(2000 + +m[2], +m[1]-1, 1);
  return s;
};

export const compareSortKeys = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return a.localeCompare(b, 'he', { numeric: true, sensitivity: 'base' });
};

export const useTableSort = () => {
  const [sorts, setSorts] = useState({});
  const toggle = (id, key, firstDir) => setSorts(prev => {
    const cur = prev[id];
    const next = !cur || cur.key !== key ? { key, dir: firstDir } : cur.dir === firstDir ? { key, dir: firstDir === 'asc' ? 'desc' : 'asc' } : null;
    return { ...prev, [id]: next };
  });
  // getters: { key: row => value } — anything not listed is read as row[key].
  const sortRows = (id, rows, getters = {}) => {
    const st = sorts[id];
    if (!st || !rows) return rows;
    const get = getters[st.key] || (r => r?.[st.key]);
    const mul = st.dir === 'asc' ? 1 : -1;
    return rows.map((r, i) => [r, sortKeyOf(get(r)), i]).sort((x, y) => {
      if (x[1] === null || y[1] === null) return x[1] === y[1] ? x[2] - y[2] : x[1] === null ? 1 : -1;
      return compareSortKeys(x[1], y[1]) * mul || x[2] - y[2];
    }).map(x => x[0]);
  };
  const sortIcon = (id, key) => {
    const st = sorts[id];
    const on = st && st.key === key;
    return <ArrowDown aria-hidden="true" className={`w-3 h-3 shrink-0 transition-transform ${on ? 'text-blue-500' : 'opacity-25'} ${on && st.dir === 'asc' ? 'rotate-180' : ''}`}/>;
  };
  const ariaSort = (id, key) => { const st = sorts[id]; return st && st.key === key ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none'; };
  const sortButton = (id, key, label, firstDir = 'asc') => (
    <button type="button" onClick={(e) => { e.stopPropagation(); toggle(id, key, firstDir); }}
      title="לחץ למיון"
      className="inline-flex items-center gap-1 text-right hover:text-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
      <span>{label}</span>{sortIcon(id, key)}
    </button>
  );
  // <th> for real tables
  const sortTh = (id, key, label, { className = 'px-4 py-3', firstDir = 'asc', style, title } = {}) => (
    <th key={key} className={className} style={style} title={title} aria-sort={ariaSort(id, key)}>{sortButton(id, key, label, firstDir)}</th>
  );
  // header cell for div-grid "tables"
  const sortHead = (id, key, label, { className = '', firstDir = 'asc' } = {}) => (
    <div key={key} className={className}>{sortButton(id, key, label, firstDir)}</div>
  );
  const setSort = (id, key, dir = 'asc') => setSorts(prev => ({ ...prev, [id]: key ? { key, dir } : null }));
  return { sortRows, sortTh, sortHead, setSort, sortState: sorts };
};

// Builds a downloadable RTL .xls from an HTML table body (same approach used
// everywhere else in the app — ExcelJS doesn't load reliably from CDN).
export const downloadXls = (sheetName, bodyHtml, fileName) => {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${sheetName}</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml></head><body>${bodyHtml}</body></html>`;
  const blob = new Blob(['﻿'+html], { type:'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.style.display='none'; a.href=url; a.setAttribute('download', fileName);
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
};

export const escHtml = (s) => String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// ─── PURCHASING FILES: sales lines, supplier invoice lines, forwarder report ───
// Each Priority report / forwarder file has its own header row (the forwarder
// file has a 5-line title block above it), so every parser first finds the row
// that holds the expected column names instead of assuming row 1.
export const readSheetAsRows = (file) => new Promise((resolve, reject) => {
  if (!window.XLSX) { reject(new Error('ספריית Excel עדיין נטענת — נסה שוב בעוד רגע.')); return; }
  const r = new FileReader();
  r.onload = (ev) => {
    try {
      const wb = window.XLSX.read(new Uint8Array(ev.target.result), { type:'array', cellDates:true });
      resolve(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, defval:'', raw:true }));
    } catch { reject(new Error('לא הצלחתי לקרוא את הקובץ — ודא שזה קובץ Excel תקין.')); }
  };
  r.onerror = () => reject(new Error('קריאת הקובץ נכשלה.'));
  r.readAsArrayBuffer(file);
});

// ─── PROCUREMENT PAGE ──────────────────────────────────
// Phone-width screens get card lists instead of wide tables.
export const useIsNarrow = () => {
  const q = '(max-width: 639px)';
  const [n, setN] = useState(() => { try { return window.matchMedia(q).matches; } catch { return false; } });
  useEffect(() => {
    let m; try { m = window.matchMedia(q); } catch { return undefined; }
    const on = () => setN(m.matches); m.addEventListener?.('change', on); return () => m.removeEventListener?.('change', on);
  }, []);
  return n;
};

// ─── Container tracking links (free): the carrier is known from the container's 4-letter owner code ───
export const CARRIERS = [
  ['MSC', ['MSCU','MEDU','MSDU','MSMU','MSNU'], n => `https://www.msc.com/en/track-a-shipment?trackingNumber=${n}&trackingMode=0`],
  ['Maersk', ['MAEU','MSKU','MRKU','MRSU','MSAU','SEAU','SUDU','MCPU','MNBU'], n => `https://www.maersk.com/tracking/${n}`],
  ['Hapag-Lloyd', ['HLCU','HLXU','HAMU','UACU','HLBU'], n => `https://www.hapag-lloyd.com/en/online-business/track/track-by-container-solution.html?container=${n}`],
  ['ZIM', ['ZIMU','ZCSU','ZWFU'], n => `https://www.zim.com/tools/track-a-shipment?consnumber=${n}`],
  ['CMA CGM', ['CMAU','CGMU','APLU','APHU','ANNU','CNIU'], n => `https://www.cma-cgm.com/ebusiness/tracking/search?SearchBy=Container&Reference=${n}`],
  ['COSCO', ['COSU','CSNU','CBHU','CCLU','CSLU','OOLU','OOCU'], n => `https://elines.coscoshipping.com/ebusiness/cargoTracking?trackingType=CONTAINER&number=${n}`],
  ['ONE', ['ONEU','NYKU','MOLU','KKFU','KKLU'], null],
  ['Evergreen', ['EGHU','EISU','EMCU','EGSU','EITU'], null],
  ['Yang Ming', ['YMLU','YMMU'], null],
  ['HMM', ['HDMU','HMMU'], null],
  ['Wan Hai', ['WHLU','WHSU'], null],
  ['PIL', ['PCIU'], null],
];

export const genericTrackUrl = (n) => `https://www.searates.com/container/tracking/?number=${n}`;

export const containerLinks = (contText) => {
  const nums = [...new Set((String(contText||'').toUpperCase().match(/[A-Z]{4}\s?\d{7}/g) || []).map(x => x.replace(/\s/g,'')))];
  return nums.map(n => {
    const c = CARRIERS.find(([, codes]) => codes.includes(n.slice(0,4)));
    return { n, carrier: c ? c[0] : null, url: c && c[2] ? c[2](n) : genericTrackUrl(n) };
  });
};

// ─── Substitutes in the product card: "replaced by" / "replaces" / "equal to" another product ───
export const SubstitutePanel = ({ p, subs, setSub, productsAll, stockMap, isDarkMode, onOpen }) => {
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState('replacedBy'); // replacedBy | replaces | equal
  const [q, setQ] = useState('');
  const [orderThis, setOrderThis] = useState(true);
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500', strong = isDarkMode ? 'text-slate-100' : 'text-slate-800';
  const card = isDarkMode ? 'bg-slate-900/40 border border-slate-700' : 'bg-slate-50 border border-slate-200';
  const sku = p.sku || p.key;
  const nameOf = (k) => productsAll.find(x => (x.sku || x.key) === k)?.name || k;
  const links = [];
  if (subs[sku]) links.push({ sec: sku, to: subs[sku].to, type: subs[sku].type, other: subs[sku].to });
  Object.entries(subs).forEach(([sec, r]) => { if (r.to === sku) links.push({ sec, to: sku, type: r.type, other: sec }); });
  const label = (l) => l.type === 'replace' ? (l.sec === sku ? 'הוחלף ב' : 'מחליף את') : 'שווה ל';
  const orderLabel = (l) => l.type === 'equal' ? (l.to === sku ? 'מזמינים את המוצר הזה' : 'מזמינים את החלופה') : (l.sec === sku ? 'מזמינים את החדש' : 'מזמינים את המוצר הזה');
  const matches = q.trim().length >= 2 ? productsAll.filter(x => (x.sku || x.key) !== sku && (String(x.sku).toLowerCase().includes(q.trim().toLowerCase()) || String(x.name).includes(q.trim()))).slice(0, 8) : [];
  const pick = (other) => {
    if (mode === 'replacedBy') setSub(sku, { to: other, type: 'replace' });
    else if (mode === 'replaces') setSub(other, { to: sku, type: 'replace' });
    else if (orderThis) setSub(other, { to: sku, type: 'equal' }); else setSub(sku, { to: other, type: 'equal' });
    setAdding(false); setQ('');
  };
  const btn = `text-xs font-semibold underline ${isDarkMode ? 'text-blue-300' : 'text-blue-700'}`;
  return (
    <div className={`rounded-xl px-3 py-2.5 text-sm space-y-1.5 ${card}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <b className={strong}>מוצר חלופי</b>
        {!links.length && !adding && <span className={`text-xs ${muted}`}>אין — אם יש מוצר שמחליף אותו או שווה לו, כדאי להגדיר כדי שהמלאי וההזמנות יחושבו יחד</span>}
        {!adding && <button type="button" className={`${btn} mr-auto`} onClick={() => setAdding(true)}>+ הוסף</button>}
      </div>
      {links.map(l => {
        const st = stockMap[l.other];
        return (
          <div key={l.sec + l.to} className="flex items-center gap-2 flex-wrap text-xs">
            <span className={muted}>{label(l)}</span>
            <button type="button" className={btn} onClick={() => onOpen?.(l.other)}>{nameOf(l.other)}</button>
            <span className={muted}>({l.other}) · במלאי {st ?? '—'}</span>
            <span className={`rounded px-1.5 py-0.5 ${isDarkMode ? 'bg-slate-700 text-slate-200' : 'bg-white text-slate-600 border border-slate-200'}`}>{orderLabel(l)}</span>
            {l.type === 'equal' && <button type="button" className={btn} onClick={() => { setSub(l.sec, null); setSub(l.to, { to: l.sec, type: 'equal' }); }}>החלף את מי מזמינים</button>}
            <button type="button" className={`${btn} mr-auto`} onClick={() => setSub(l.sec, null)}>הסר</button>
          </div>
        );
      })}
      {adding && (
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[['replacedBy', 'המוצר הזה הוחלף ב…'], ['replaces', 'המוצר הזה מחליף את…'], ['equal', 'שווה ל… (שניהם נמכרים)']].map(([k, t]) => (
              <button key={k} type="button" onClick={() => setMode(k)} aria-pressed={mode === k}
                className={`px-2 py-1 rounded-md border ${mode === k ? 'bg-blue-600 border-blue-600 text-white' : isDarkMode ? 'border-slate-600 text-slate-200' : 'border-slate-300 text-slate-700 bg-white'}`}>{t}</button>
            ))}
          </div>
          {mode === 'equal' && <label className={`flex items-center gap-2 text-xs ${strong}`}><input type="checkbox" checked={orderThis} onChange={e => setOrderThis(e.target.checked)} /> מזמינים את המוצר הזה (אחרת — את החלופה)</label>}
          <p className={`text-[11px] ${muted}`}>{mode === 'equal' ? 'המלאי של שניהם נספר יחד, והמלצת ההזמנה אחת — על המוצר שמזמינים.' : 'המכירות של הישן נספרות כביקוש של החדש, הישן לא מוזמן יותר, והמלאי שנשאר ממנו נספר לחדש.'}</p>
          <div className="flex items-center gap-2">
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder='מק"ט או שם המוצר' aria-label="חיפוש מוצר חלופי"
              className={`flex-1 px-2.5 py-1.5 rounded-lg border text-sm ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-white border-slate-300'}`} />
            <button type="button" className={btn} onClick={() => { setAdding(false); setQ(''); }}>ביטול</button>
          </div>
          {matches.length > 0 && (
            <ul className={`rounded-lg border divide-y text-xs ${isDarkMode ? 'border-slate-700 divide-slate-700' : 'border-slate-200 divide-slate-100 bg-white'}`}>
              {matches.map(x => (
                <li key={x.sku || x.key}><button type="button" onClick={() => pick(x.sku || x.key)} className={`w-full text-right px-2.5 py-1.5 ${isDarkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`}>
                  <b className={strong}>{x.name}</b> <span className={muted}>· {x.sku} · במלאי {x.currentStock ?? '—'}</span></button></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

// short labels for the phone bottom bar
export const NAV_SHORT = { hygiene:'ניקיון', overview:'סקירה', sales:'מכירות', customers:'לקוחות', products:'מוצרים', procurement:'רכש', warehouses:'מחסנים', stockcount:'ספירה', yearcount:'ספירה שנתית', summary:'רווח והפסד', clothing:'ביגוד' };

export const NavPinsEditor = ({ items, pins, onSave, onReset, onClose, isDarkMode }) => {
  const [sel, setSel] = useState(pins);
  const MAX = 5;
  const toggle = (id) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : s.length >= MAX ? s : [...s, id]);
  const move = (id, d) => setSel(s => { const i = s.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= s.length) return s; const n = s.slice(); [n[i], n[j]] = [n[j], n[i]]; return n; });
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const ordered = [...sel.map(id => items.find(n => n.id === id)).filter(Boolean), ...items.filter(n => !sel.includes(n.id))];
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center" role="dialog" aria-modal="true" aria-label="התאמת התפריט התחתון" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose}/>
      <div className={`relative w-full md:max-w-md rounded-t-2xl md:rounded-2xl p-4 pb-[max(16px,env(safe-area-inset-bottom))] max-h-[85vh] overflow-y-auto ${isDarkMode ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-800'}`}>
        <div className="flex items-center justify-between mb-1"><h2 className="font-bold">התפריט התחתון בטלפון</h2>
          <button type="button" onClick={onClose} aria-label="סגור" className={`p-2 rounded-lg ${muted}`}><X className="w-4 h-4"/></button></div>
        <p className={`text-xs mb-3 ${muted}`}>בחרו עד {MAX} מסכים וסדרו אותם — הראשון ברשימה יהיה מימין. כל השאר נשארים תחת "עוד". נשמר בטלפון הזה בלבד.</p>
        <ul className="space-y-1.5">
          {ordered.map(n => { const on = sel.includes(n.id), i = sel.indexOf(n.id); return (
            <li key={n.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${on ? (isDarkMode ? 'border-blue-500/50 bg-blue-500/10' : 'border-blue-300 bg-blue-50') : (isDarkMode ? 'border-slate-700' : 'border-slate-200')}`}>
              <label className="flex items-center gap-2 flex-1 cursor-pointer text-sm font-medium">
                <input type="checkbox" checked={on} disabled={!on && sel.length >= MAX} onChange={() => toggle(n.id)}/>
                <n.icon className="w-4 h-4"/>{n.label}{on && <span className={`text-[11px] ${muted}`}>· {i + 1}</span>}
              </label>
              {on && <><button type="button" onClick={() => move(n.id, -1)} disabled={i === 0} aria-label={`הזז את ${n.label} למעלה`} className={`p-1.5 rounded-lg border text-xs disabled:opacity-30 ${isDarkMode ? 'border-slate-600' : 'border-slate-300'}`}>▲</button>
                <button type="button" onClick={() => move(n.id, 1)} disabled={i === sel.length - 1} aria-label={`הזז את ${n.label} למטה`} className={`p-1.5 rounded-lg border text-xs disabled:opacity-30 ${isDarkMode ? 'border-slate-600' : 'border-slate-300'}`}>▼</button></>}
            </li>); })}
        </ul>
        {sel.length >= MAX && <p className={`text-xs mt-2 ${muted}`}>נבחרו {MAX} — כדי להוסיף מסך אחר, בטלו אחד.</p>}
        <div className="flex items-center gap-2 mt-4">
          <button type="button" disabled={!sel.length} onClick={() => onSave(sel)} className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm disabled:opacity-40">שמור</button>
          <button type="button" onClick={onReset} className={`px-3 py-2.5 rounded-xl border text-sm ${isDarkMode ? 'border-slate-600' : 'border-slate-300'}`}>ברירת מחדל</button>
        </div>
      </div>
    </div>, document.body);
};

// ─── SHARED GEMINI HELPER ──────────────────────────────────────────
// Tries models in order — if one fails moves to the next automatically
export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];

export const callGemini = async (prompt, apiKey) => {
  if (!apiKey) throw new Error('לא הוגדר API Key. פתח ⚙️ הגדרות והכנס מפתח Gemini.');
  let lastErr = '';
  // Try both API versions
  const apiVersions = ['v1beta', 'v1'];
  for (const model of GEMINI_MODELS) {
    for (const ver of apiVersions) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/${ver}/models/${model}:generateContent?key=${apiKey}`,
          { method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ contents:[{ parts:[{ text:prompt }] }] }) }
        );
        const d = await res.json();
        if (!res.ok) {
          const msg = d?.error?.message || `HTTP ${res.status}`;
          lastErr = `[${ver}/${model}] ${msg}`;
          // Bad key — stop immediately
          if (res.status === 400 || res.status === 403) throw new Error(lastErr);
          continue;
        }
        const text = d.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
        lastErr = `[${ver}/${model}] תשובה ריקה`;
      } catch(e) {
        if (e.message.startsWith('[')) { lastErr = e.message; }
        else lastErr = `[${ver}/${model}] ${e.message}`;
        // Re-throw on auth errors
        if (lastErr.includes('403') || lastErr.includes('400')) throw new Error(lastErr);
      }
    }
  }
  throw new Error(lastErr || 'כל המודלים נכשלו');
};

// ─── AI assistant with tools: the model asks for data, the site computes it (src/core/aiTools.js) ───
export let geminiToolModel = null;

 // the first model that answered — used for the rest of the session
export const geminiGoneModels = new Set();

 // models this key cannot use (not found / retired) — skipped from then on
export const geminiError = (status, msg) => {
  if (status === 429 || /quota|rate limit|resource.?exhausted/i.test(msg)) return 'הגעת למגבלת הבקשות של Google ל-Gemini. נסה שוב בעוד דקה (במפתח חינמי יש מגבלה לדקה וליום).';
  if (/api key not valid|API_KEY_INVALID|permission|unauthori[sz]ed/i.test(msg) || status === 403) return 'מפתח ה-Gemini לא תקין או בלי הרשאה. בדוק אותו ב-⚙️ הגדרות.';
  return null;
};

export const geminiChatWithTools = async ({ apiKey, system, history = [], question, tools, runTool, onStep, maxRounds = 6 }) => {
  if (!apiKey) throw new Error('לא הוגדר API Key. פתח ⚙️ הגדרות והכנס מפתח Gemini.');
  const contents = [...history, { role: 'user', parts: [{ text: question }] }];
  const steps = [];
  const call = async (body) => {
    const models = (geminiToolModel ? [geminiToolModel, ...GEMINI_MODELS.filter(m => m !== geminiToolModel)] : GEMINI_MODELS).filter(m => !geminiGoneModels.has(m));
    let lastErr = '';
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        let res, d;
        try {
          res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          d = await res.json().catch(() => ({}));
        } catch (e) { lastErr = `[${model}] ${e.message}`; continue; }
        if (res.ok) { geminiToolModel = model; return d; }
        const msg = d?.error?.message || `HTTP ${res.status}`;
        const friendly = geminiError(res.status, msg);
        if (friendly) throw new Error(friendly);
        lastErr = `[${model}] ${msg}`;
        if (res.status === 404 || /not found|not supported|deprecated|no longer available/i.test(msg)) geminiGoneModels.add(model);
        if (res.status >= 500 && attempt === 0) { await new Promise(r => setTimeout(r, 1200)); continue; } // a busy server: once more
        break; // 404 / model not available / bad request for this model → the next model
      }
    }
    throw new Error(lastErr || 'כל המודלים נכשלו');
  };
  for (let round = 0; round <= maxRounds; round++) {
    const last = round === maxRounds; // the last round: answer from what was collected, no more tools
    const d = await call({
      systemInstruction: { parts: [{ text: system }] }, contents,
      tools: [{ functionDeclarations: tools }], toolConfig: { functionCallingConfig: { mode: last ? 'NONE' : 'AUTO' } },
      generationConfig: { temperature: 0.2 },
    });
    const cand = d?.candidates?.[0];
    const parts = cand?.content?.parts || [];
    const calls = parts.filter(p => p.functionCall);
    if (calls.length && !last) {
      contents.push({ role: 'model', parts }); // sent back as is (keeps the model's thought signatures)
      const responses = [];
      for (const p of calls) {
        const { name, args, id } = p.functionCall;
        const r = await runTool(name, args || {});
        steps.push(r.label); onStep?.(r.label);
        responses.push({ functionResponse: { name, ...(id ? { id } : {}), response: r.result } });
      }
      contents.push({ role: 'user', parts: responses });
      continue;
    }
    const text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
    if (text) return { text, steps };
    if (cand?.finishReason && cand.finishReason !== 'STOP') throw new Error(`Gemini לא החזיר תשובה (${cand.finishReason})`);
    return { text: 'לא התקבלה תשובה. נסה לנסח את השאלה אחרת.', steps };
  }
  return { text: 'השאלה דרשה יותר מדי חיפושים. נסה לפצל אותה לשאלות קטנות יותר.', steps };
};

// ─── MAIN APP ─────────────────────────────────────────
// access: { full: true } — everything; or { full: false, areas: ['gadish' | 'stockcount' | 'clothing'] } — only those screens
// (the server enforces it too: such a user can read and write only the data of those screens)
export const AREA_TABS = { gadish: 'warehouses', stockcount: 'stockcount', clothing: 'clothing', yearcount: 'yearcount' };
