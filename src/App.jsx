import React, { useState, useMemo, useEffect, useRef, useCallback, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { buildDigest, moveNoteText } from './core/digest.js';
import { aiToolDeclarations, runAiTool, AI_SYSTEM_PROMPT } from './core/aiTools.js';
import { installResizableColumns } from './resizableColumns.js';
import { installMobileTables } from './mobileTables.js';
import { installTapTips } from './tapTips.js';
const CatalogPage = React.lazy(() => import('./CatalogPage.jsx'));
const DataHygienePage = React.lazy(() => import('./DataHygienePage.jsx'));
import ClothingPage from './ClothingPage.jsx';
import GadishPage from './GadishPage.jsx';
import SyncCenter, { usePrioritySync, SyncBanner } from './SyncCenter.jsx';
import { GADISH_KEY, GADISH_DAYS_KEY, MAIN_WH, SECOND_WH, avgDailyBySku, gadishBringList } from './core/warehouse.js';
import { loadClothing, dueCount as clothingDueCount } from './clothingModel.js';
import * as XLSXLib from 'xlsx';
import { supabase, flushAll, queueDataset, subscribeStatus } from './cloud.js';
import { PageHeader as UIPageHeader, Segmented as UISegmented } from './ui.jsx';
const YearCountPage = React.lazy(() => import('./YearCountPage.jsx'));
const DebtsPage = React.lazy(() => import('./DebtsPage.jsx'));
const CustomerCard = React.lazy(() => import('./CustomerCard.jsx'));
const CustMarksPage = React.lazy(() => import('./CustMarksPage.jsx'));
const GlobalSearch = React.lazy(() => import('./GlobalSearch.jsx'));
import { debtAging } from './core/debts.js';
import { buildTasks, TASK_KINDS } from './core/tasks.js';
import { CREDIT_POLICIES, DEFAULT_TAGS, noCreditSet, linesByCustomer, healthScore } from './core/customers.js';
import { fetchItemPrices, fetchCustomersByPriceList } from './itemPrices.js';
import { cleanSubstitutes, excessBuyers, priceListCheck, orderPayments, termsFor, parsePayTerms, supplierReliabilityOf, forecastAccuracy, OWN_MADE, procStatus, PROC_STATUS_LABEL, procChip, computeProducts, enrichOrders, overdueByProductOf, incomingMapOf, supplierConcentrationOf, makeLeadFor, importSuppliersOf, usageFromSnapshots } from './core/procModel.js';
import { applyCardNames, applyCustomerNames, WALKIN_NAME, activeWatchOff, lineNote, productReturns, inactiveSkusOf, inactiveWithStock, salesOverview, dueToReorder, supplierReturns, orderCalendar, priceCheck, stoppedBuying, linkShipmentsToPOs, productStartDates, supplierOnTime, returnsAnalysis, brandsAnalysis, purchasePriceHistory, priceIncreases, supplierPriceIndex, stockTimelines, stockoutSummary, detectOutliers, saleLineId, supplierLeadTimes, applyInventory, applyOpenOrders, mergeLinesSince, HebrewMonthsMap, HebrewMonthsReverse, excelDateToJS, normalizeDate, getDateVal, monthsDiff, parsePriorityOrders, parseInventoryFile, parseCustomerMonthlyFile, parseCustomerProductFile, MONTH_FULL_LABELS, MONTH_ABBR_LABELS_SHORT, parseFlexDate, DAY_MS, startOfToday, SERVICE_LEVEL, calcOrderPlan, normHeader, findHeaderRow, colIndex, toIsoDate, isoToDisplay, isoToMonthKey, daysBetween, num, normCurrency, isJunkSku, linesCoverage, linesRange, NON_PRODUCT_LABEL, mergeLinesIntoMonthly, customerMonthlyFromLines, customerProductsFromLines, PROC_FILE_SIGNATURES, detectProcFileType, parseSalesLines, parsePurchaseLines, parseShipments, shipmentStage, SHIP_NAME_STOP, matchShipSupplier, withShipMarks, shipDeliveryText, SHIP_TRUCK_TYPES, mergeShipmentFile, withShipSups, shipExtraSups, MANUAL_SHIP_STEPS, SHIP_CARRIERS_MANUAL, guessCarrier, manualTrackUrl, manualToShipments, manualLate } from './core/data.js';

// Excel parsing ships with the site; the CDN copy (loaded later) is only a fallback.
// Without this, uploads silently fail whenever the CDN is slow or blocked.
if (typeof window !== 'undefined' && !window.XLSX) window.XLSX = XLSXLib;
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

// ─── API ───────────────────────────────────────────────
// API key is managed via the settings modal (stored in localStorage)

// ─── HELPERS ───────────────────────────────────────────
// Smart search: '*' acts as a wildcard matching any characters (including none).
// "מנוע*1000" matches "מנוע נגרר 1000", "מנוע חדש 1000 וואט", etc.
// If no '*' is present, falls back to plain substring search (existing behavior).
const smartMatch = (text, query) => {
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
const ltrIsolate = (t) => `\u2066${t}\u2069`;
const fmtPct = (v, d = 1) => v < 0 ? ltrIsolate(`${v.toFixed(d)}%`) : `${v.toFixed(d)}%`;
const formatCurrency = (val) => {
  if (isNaN(val)) return '₪0';
  const t = new Intl.NumberFormat('he-IL', { style:'currency', currency:'ILS', maximumFractionDigits:0 }).format(Math.abs(val));
  return val < 0 ? ltrIsolate('-' + t.replace(/[\u200e\u200f]/g,'').trim()) : t;
};

const formatShort = (val) => {
  if (isNaN(val)) return '₪0';
  const a = Math.abs(val);
  const t = a >= 1_000_000 ? `₪${(a/1_000_000).toFixed(1)}M` : a >= 1_000 ? `₪${(a/1_000).toFixed(0)}K` : null;
  if (t === null) return formatCurrency(val);
  return val < 0 ? ltrIsolate('-' + t) : t;
};

// Returns a display symbol for a stored currency code. Defaults to ₪ when
// unknown/missing, since that's the original app-wide assumption.
const currencySymbol = (code) => {
  if (code === 'USD') return '$';
  if (code === 'EUR') return '€';
  return '₪';
};
// Format a unit price with its real currency — NOT converted to ILS.
const formatUnitCost = (amount, code) => {
  if (amount==null || isNaN(amount)) return '';
  return `${currencySymbol(code)}${amount.toLocaleString(undefined,{maximumFractionDigits:2})}`;
};

// ─── PROCUREMENT TABLE COLUMN RESIZE ───────────────────
// Shared between the main "by product" table and every per-supplier table,
// so a manual resize (or auto-fit) looks the same everywhere.
const PROC_COL_KEYS = ['name','order','status','stock','coverage','avg','supplier'];
const PROC_COL_LABELS = { name:'מוצר', order:'להזמין', status:'מצב', stock:'מלאי + בדרך', coverage:'כיסוי', avg:'ממוצע לחודש', supplier:'ספק' };
const PROC_COL_DEFAULTS = { name:300, order:120, status:150, stock:150, coverage:140, avg:120, supplier:160 };
const PROC_COL_MIN = { name:160, order:90, status:110, stock:110, coverage:100, avg:90, supplier:90 };

let _measureCanvas = null;
const measureTextWidth = (text, font) => {
  if (!_measureCanvas) _measureCanvas = document.createElement('canvas');
  const ctx = _measureCanvas.getContext('2d');
  ctx.font = font;
  return ctx.measureText(String(text)).width;
};

// ─── PROCUREMENT STATUS — one status and at most one note per row ─────
// Color language (same everywhere): red = act now, orange = pay attention,
// green = fine, gray = secondary / no data. Blue is only for info & actions.
const procStatusCls = (st, dark) => ({
  now:     dark ? 'bg-red-500/15 text-red-300'       : 'bg-red-50 text-red-700',
  soon:    dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  watch:   dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  ok:      dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700',
  unknown: dark ? 'bg-slate-700 text-slate-300'      : 'bg-slate-100 text-slate-600',
  stopped: dark ? 'bg-slate-700/60 text-slate-400'   : 'bg-slate-100 text-slate-500',
}[st]);
const procDotColor = { now:'#C8322B', soon:'#D9822B', watch:'#D9822B', ok:'#2E8B57', unknown:'#8A919E', stopped:'#64748b' };
const procChipCls = (k, dark) => ({
  now:   dark ? 'bg-red-500/15 text-red-300'       : 'bg-red-50 text-red-700',
  watch: dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  muted: dark ? 'bg-slate-700 text-slate-300'      : 'bg-slate-100 text-slate-600',
  soon:  dark ? 'bg-orange-500/15 text-orange-300' : 'bg-orange-50 text-orange-800',
  ok:    dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-800',
}[k] || (dark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'));

// Pulls the actual displayed value for a column, per product — used to
// auto-fit a column to its longest real value (not a guess).
const getProcColValue = (key, p) => {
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
const PROC_COL_EXTRA_PADDING = { name:90, order:40, status:50, stock:40, coverage:40, avg:30, supplier:30 };

// ─── IndexedDB storage for large datasets ──────────────────────
// localStorage caps out at ~5-10MB per origin (hard browser limit, not
// something the app can raise). Heavy datasets — raw sales/suppliers
// transactions and customer files — can outgrow that on real businesses with
// years of history. IndexedDB has a much larger quota (typically tied to
// available disk space), so those specific datasets live there instead.
// Everything else (settings, filenames, per-SKU procurement maps) stays in
// localStorage since it's small, bounded, and benefits from staying
// synchronous (simpler useState initializers, no loading flicker).
const IDB_NAME = 'BizDataProDB';
const IDB_STORE = 'kv';
let _idbPromise = null;
const openIDB = () => {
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
const idbGet = async (key) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
};
const idbSet = async (key, value) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
    tx.oncomplete = () => { queueDataset(key, value); resolve(true); };
    tx.onerror = () => reject(tx.error);
  });
};
const idbDelete = async (key) => {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => { queueDataset(key, null); resolve(true); };
    tx.onerror = () => reject(tx.error);
  });
};
// Keys that live in IndexedDB instead of localStorage (the heavy datasets).
const IDB_KEYS = ['dashboardSalesData','dashboardSuppliersData','customerMonthlyData','customerProductData'];

// ─── Soft-delete (trash) for the heavy datasets ─────────────────
// Clearing a whole tab (sales/suppliers/customers) is one click and easy to
// hit by accident — a wrong tab, a wrong button. Before actually clearing,
// the previous value is stashed under `_trash_<key>` for 7 days (purged by
// the app-load effect), so "Restore" is possible without re-importing from
// Priority. Not used for tiny per-row deletes (e.g. one open order) — only
// for whole-dataset clears, where re-import is the expensive alternative.
const trashSet = async (key, value, extra) => {
  try { await idbSet('_trash_' + key, { value, extra, deletedAt: Date.now() }); } catch { /* best-effort safety net only */ }
};
const trashGet = async (key) => { try { return await idbGet('_trash_' + key); } catch { return null; } };
const trashClear = async (key) => { try { await idbDelete('_trash_' + key); } catch { /* best-effort */ } };





const COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#06b6d4','#84cc16','#f43f5e','#6366f1'];
const CHART_COLORS = { blue:'#3b82f6', green:'#10b981', amber:'#f59e0b', red:'#ef4444', purple:'#8b5cf6' };

// ─── PARSING ───────────────────────────────────────────
const parseCSVLine = (line) => {
  const row = []; let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (line[i+1]==='"') { cur+='"'; i++; } else inQ=!inQ; }
    else if (c===',' && !inQ) { row.push(cur.trim()); cur=''; }
    else cur+=c;
  }
  row.push(cur.trim()); return row;
};

const detectHeaders = (lines) => {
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

const parseCSV = (text) => {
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

const processRow = (row, index, fileName, type) => {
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
const AnimatedNumber = ({ value, formatter = (v) => v, duration = 800 }) => {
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
const Sparkline = ({ data, color = '#3b82f6', positive = true }) => {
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
const KPICard = ({ title, value, formatted, subtext, icon: Icon, color, trend, sparkData, isDarkMode, onClick }) => {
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
const readJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
// Search: SKU or description, any part of it. '*' = any run of characters ("WOLF*24V").
// Without '*', every word must appear somewhere (in any order).
const countMatcher = (q) => {
  const t = q.trim().toLowerCase();
  if (!t) return () => false;
  if (t.includes('*')) {
    const re = new RegExp(t.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i');
    return (sku, name) => re.test(sku) || re.test(name);
  }
  const words = t.split(/\s+/).filter(Boolean);
  return (sku, name) => { const hay = (sku + ' ' + name).toLowerCase(); return words.every(w => hay.includes(w)); };
};
const StockCountPage = ({ isDarkMode }) => {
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
const CustMarkChips = ({ p, defs }) => {
  if (!p) return null;
  const pol = p.policy && p.policy !== 'normal' ? CREDIT_POLICIES.find(x => x.id === p.policy) : null;
  const tags = (p.tags || []).map(t => (defs || DEFAULT_TAGS).find(x => x.id === t)).filter(Boolean);
  if (!pol && !tags.length) return null;
  return (<>
    {pol && <span className={`mr-1.5 inline-block align-middle text-[10px] font-bold px-1.5 py-0.5 rounded ${pol.tone==='now'?'bg-red-600 text-white':pol.tone==='watch'?'bg-amber-100 text-amber-900':'bg-slate-200 text-slate-700'}`}>{pol.label}</span>}
    {tags.map(t => <span key={t.id} className="mr-1 inline-block align-middle text-[10px] font-bold px-1.5 py-0.5 rounded text-white" style={{ background: t.color }}>{t.label}</span>)}
  </>);
};
const CustomersPage = ({ requestedTab = null, onRequestedTabHandled = null, monthlyData, productData, isDarkMode, fileNames, excludeCurrentMonth, priorityRange = null, fileCounts = {}, customerCards = {}, debtsById = {}, custMarks = { pol: {} }, onOpenDebts = null, onOpenCustomer = null, onSyncPriority = null, lastSyncAt = null, stoppedPairs = [], duePairs = [], watchOff = {}, offSet = new Set(), onToggleWatch = null, section = 'list', healthById = {}, excessOffers = [] }) => {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '' | active | new | churned | off | walkin
  const [excessShowAll, setExcessShowAll] = useState(false);
  const [quick, setQuick] = useState(''); // quick filter chips: debt | late60 | risk | health | vip | credit
  const [markFilter, setMarkFilter] = useState('');
  const [picked, setPicked] = useState(() => new Set()); // customer numbers picked for "לא במעקב" (churned list)
  const [sortConfig, setSortConfig] = useState({ key:'totalRevenue', direction:'desc' });
  const { sortRows, sortTh } = useTableSort();
  const [stoppedActiveOnly, setStoppedActiveOnly] = useState(true);
  const [stoppedShowAll, setStoppedShowAll] = useState(false);
  const [dueShowAll, setDueShowAll] = useState(false);
  const isNarrow = useIsNarrow();
  const [custTab, setCustTab] = useState(requestedTab || 'all'); // phones: one list at a time
  const [custShown, setCustShown] = useState(30);
  useEffect(() => { if (requestedTab) { setCustTab(requestedTab); onRequestedTabHandled?.(); } }, [requestedTab]);
  // Phone card for a customer×product pair ("due" = call now, "stopped" = stopped buying it).
  const pairCard = (x, kind) => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const due = kind==='due';
    const badge = due ? `באיחור ${x.daysLate} ימים` : `לפני ${x.silence} ימים`;
    const tone = due ? (isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-800') : (isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-800');
    return (
      <li key={(x.cid||x.c)+'|'+x.k} className="px-4 py-3.5 space-y-1">
        <div className="flex items-start gap-2">
          <p className={`flex-1 min-w-0 font-bold text-[15px] leading-snug ${strong}`}>{x.c}</p>
          <span className={`shrink-0 whitespace-nowrap text-xs font-bold px-2 py-1 rounded-lg ${tone}`}>{badge}</span>
        </div>
        <p className={`text-sm leading-snug ${strong}`}>{x.n}</p>
        <p className={`text-xs leading-relaxed ${muted}`}>
          <span className="whitespace-nowrap">{due?'קונה':'קנה'} כל ~{x.everyDays} ימים</span>{' · '}
          <span className="whitespace-nowrap">אחרון {isoToDisplay(x.last)}</span>{' · '}
          <span className={`whitespace-nowrap font-bold ${strong}`}>{formatShort(x.yearlyValue)} לשנה</span>
        </p>
        {!due && !x.customerActive && x.customerLast && <p className={`text-xs ${isDarkMode?'text-orange-300':'text-orange-700'}`}>לא קנה כלום מאז {isoToDisplay(x.customerLast)}</p>}
      </li>
    );
  };
  // Regular buyers who passed their usual interval — call before they buy elsewhere.
  const renderDue = () => {
    if (!duePairs.length) return null;
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const list = sortRows('due', duePairs);
    const shown = dueShowAll ? list : list.slice(0, 15);
    return (
      <section aria-label="לקוחות שהגיע הזמן שיזמינו" className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
        <div className="px-5 py-4">
          <h3 className={`font-bold ${strong}`}>לקוחות שהגיע הזמן שיזמינו ({list.length})</h3>
          <p className={`text-xs mt-0.5 ${muted}`}>לקוח שקונה מוצר באופן קבוע ועבר את הזמן הרגיל שלו — עוד לא "הפסיק", זה הזמן להתקשר. ממוין לפי שווי שנתי.</p>
        </div>
        {isNarrow ? (
          <ul className={`divide-y border-t ${isDarkMode?'divide-slate-700/60 border-slate-700':'divide-slate-100 border-slate-100'}`}>
            {shown.map(x => pairCard(x,'due'))}
          </ul>
        ) : (
        <div className="overflow-x-auto">
          <table className={`w-full text-sm text-right min-w-[820px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
            <thead className={`text-[11px] font-semibold ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
              <tr>
                {sortTh('due','c','לקוח',{className:'px-4 py-2.5'})}
                {sortTh('due','n','מוצר',{className:'px-4 py-2.5'})}
                {sortTh('due','everyDays','קונה בדרך כלל',{className:'px-4 py-2.5'})}
                {sortTh('due','last','קנייה אחרונה',{className:'px-4 py-2.5',firstDir:'desc'})}
                {sortTh('due','expected','היה צפוי',{className:'px-4 py-2.5'})}
                {sortTh('due','daysLate','באיחור',{className:'px-4 py-2.5',firstDir:'desc'})}
                {sortTh('due','yearlyValue','שווי לשנה',{className:'px-4 py-2.5',firstDir:'desc'})}
              </tr>
            </thead>
            <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
              {shown.map(x => (
                <tr key={(x.cid||x.c)+'|'+x.k} className={isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}>
                  <td className={`px-4 py-2.5 font-semibold ${strong}`}>{x.c}</td>
                  <td className="px-4 py-2.5"><p className={strong}>{x.n}</p><p className={`text-[11px] font-mono ${muted}`}><SkuLink sku={x.k}/></p></td>
                  <td className="px-4 py-2.5 text-xs">כל ~{x.everyDays} ימים · ~{x.avgQty} יח׳ בפעם</td>
                  <td className="px-4 py-2.5 text-xs">{isoToDisplay(x.last)}</td>
                  <td className="px-4 py-2.5 text-xs">{isoToDisplay(x.expected)}</td>
                  <td className={`px-4 py-2.5 text-xs font-bold ${isDarkMode?'text-orange-300':'text-orange-700'}`}>{x.daysLate} ימים</td>
                  <td className={`px-4 py-2.5 text-xs font-bold tabular-nums ${strong}`}>{formatShort(x.yearlyValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {list.length > 15 && (
          <button type="button" onClick={()=>setDueShowAll(v=>!v)} className={`w-full py-2.5 text-xs font-semibold border-t ${isDarkMode?'border-slate-700 text-pink-300':'border-slate-100 text-pink-700'} hover:underline`}>
            {dueShowAll ? 'הצג פחות' : `הצג את כל ${list.length}`}
          </button>
        )}
      </section>
    );
  };
  // Customers who used to buy a product regularly and stopped — a list to call.
  const renderStopped = () => {
    if (!stoppedPairs.length) return null;
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const list = sortRows('stopped', stoppedPairs.filter(x => !stoppedActiveOnly || x.customerActive));
    const shown = stoppedShowAll ? list : list.slice(0, 15);
    return (
      <section aria-label="לקוחות שהפסיקו לקנות מוצר" className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
        <div className="px-5 py-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[240px]">
            <h3 className={`font-bold ${strong}`}>לקוחות שהפסיקו לקנות מוצר ({list.length})</h3>
            <p className={`text-xs mt-0.5 ${muted}`}>לקוח שקנה מוצר באופן קבוע (ב-4 חודשים שונים לפחות בשנה) ועבר הרבה יותר מהרגיל מאז הפעם האחרונה. ממוין לפי שווי שנתי.</p>
          </div>
          <label className={`inline-flex items-center gap-2 text-xs cursor-pointer ${muted}`}>
            <input type="checkbox" checked={stoppedActiveOnly} onChange={e=>setStoppedActiveOnly(e.target.checked)} className="w-4 h-4 accent-pink-600"/>
            רק לקוחות שעדיין קונים מאיתנו דברים אחרים
          </label>
        </div>
        {isNarrow ? (
          <ul className={`divide-y border-t ${isDarkMode?'divide-slate-700/60 border-slate-700':'divide-slate-100 border-slate-100'}`}>
            {shown.map(x => pairCard(x,'stopped'))}
          </ul>
        ) : (
        <div className="overflow-x-auto">
          <table className={`w-full text-sm text-right min-w-[760px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
            <thead className={`text-[11px] font-semibold ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
              <tr>
                {sortTh('stopped','c','לקוח',{className:'px-4 py-2.5'})}
                {sortTh('stopped','n','מוצר',{className:'px-4 py-2.5'})}
                {sortTh('stopped','everyDays','קנה בדרך כלל',{className:'px-4 py-2.5'})}
                {sortTh('stopped','last','קנייה אחרונה',{className:'px-4 py-2.5',firstDir:'desc'})}
                {sortTh('stopped','silence','מאז',{className:'px-4 py-2.5',firstDir:'desc'})}
                {sortTh('stopped','yearlyValue','שווי לשנה',{className:'px-4 py-2.5',firstDir:'desc'})}
              </tr>
            </thead>
            <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
              {shown.map(x => (
                <tr key={(x.cid||x.c)+'|'+x.k} className={isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5"><p className={`font-semibold ${strong}`}>{x.c}</p>{!x.customerActive && x.customerLast && <p className={`text-[11px] ${isDarkMode?'text-orange-300':'text-orange-700'}`}>לא קנה כלום מאז {isoToDisplay(x.customerLast)}</p>}</td>
                  <td className="px-4 py-2.5"><p className={strong}>{x.n}</p><p className={`text-[11px] font-mono ${muted}`}><SkuLink sku={x.k}/></p></td>
                  <td className="px-4 py-2.5 text-xs">כל ~{x.everyDays} ימים · ~{x.monthlyQty} יח׳ לחודש</td>
                  <td className="px-4 py-2.5 text-xs">{isoToDisplay(x.last)}</td>
                  <td className={`px-4 py-2.5 text-xs font-bold ${isDarkMode?'text-red-300':'text-red-700'}`}>{x.silence} ימים</td>
                  <td className={`px-4 py-2.5 text-xs font-bold tabular-nums ${strong}`}>{formatShort(x.yearlyValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {list.length > 15 && (
          <button type="button" onClick={()=>setStoppedShowAll(v=>!v)} className={`w-full py-2.5 text-xs font-semibold border-t ${isDarkMode?'border-slate-700 text-pink-300':'border-slate-100 text-pink-700'} hover:underline`}>
            {stoppedShowAll ? 'הצג פחות' : `הצג את כל ${list.length}`}
          </button>
        )}
      </section>
    );
  };
  const [expandedCustomer, setExpandedCustomer] = useState(null);
  const [customerPage, setCustomerPage] = useState(1);
  const customerItemsPerPage = 50;
  const [periodFilter, setPeriodFilter] = useState({ start:'', end:'' });
  const availableMonths = useMemo(() => [...new Set(monthlyData.map(d=>d.date))].sort((a,b)=>getDateVal(a)-getDateVal(b)), [monthlyData]);
  useEffect(() => {
    if (!availableMonths.length || periodFilter.start) return;
    setPeriodFilter({ start:availableMonths[0], end:availableMonths[availableMonths.length-1] });
  }, [availableMonths]);
  const filteredMonthlyData = useMemo(() => {
    if (!periodFilter.start) return monthlyData;
    const startVal = getDateVal(periodFilter.start), endVal = getDateVal(periodFilter.end||periodFilter.start);
    return monthlyData.filter(d => { const v=getDateVal(d.date); return v>=startVal && v<=endVal; });
  }, [monthlyData, periodFilter]);
  const [trendHover, setTrendHover] = useState(null); // {key, rect}
  useEffect(() => {
    if (!trendHover) return;
    const close = () => setTrendHover(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [trendHover]);

  // ─── Per-customer aggregation from the monthly file (time dimension) ───
  const customers = useMemo(() => {
    if (!filteredMonthlyData.length) return [];
    const allMonths = [...new Set(filteredMonthlyData.map(d=>d.date))].sort((a,b)=>getDateVal(a)-getDateVal(b));
    // The most recent month is usually only partially invoiced — keep it in the
    // revenue total (that money is real), but exclude it from average/trend/churn
    // math so one incomplete month doesn't masquerade as a real decline.
    const effectiveMonths = (excludeCurrentMonth && allMonths.length>1) ? allMonths.slice(0,-1) : allMonths;
    const map = {};
    filteredMonthlyData.forEach(d => {
      if (!map[d.customer]) map[d.customer] = { name:d.customer, customerId:d.customerId, monthly:{} };
      if (d.fromLines && d.customerId) map[d.customer].customerId = d.customerId; // the Priority number (lines), over a file's id
      map[d.customer].monthly[d.date] = (map[d.customer].monthly[d.date]||0) + d.revenue;
    });
    const list = Object.values(map).map(c => {
      const months = Object.keys(c.monthly).sort((a,b)=>getDateVal(a)-getDateVal(b));
      const totalRevenue = months.reduce((s,m)=>s+c.monthly[m],0);
      const effMonthsForCustomer = months.filter(m=>effectiveMonths.includes(m));
      const avgMonthly = effMonthsForCustomer.length ? effMonthsForCustomer.reduce((s,m)=>s+c.monthly[m],0)/effMonthsForCustomer.length : 0;
      const firstMonth = months[0];
      const lastActiveMonth = months[months.length-1];
      // Trend — last 3 vs previous 3 *actual calendar months* (from the
      // overall effectiveMonths list, zero-filled), NOT the customer's own
      // last 3 active months. A customer who buys irregularly (e.g. Jan,
      // Mar, Jul) would otherwise have "recent 3" span half a year while
      // "previous 3" spans a different, unequal stretch — comparing real
      // amounts over mismatched time windows and producing a misleading %.
      const recent = effectiveMonths.slice(-3).reduce((s,m)=>s+(c.monthly[m]||0),0);
      const prev = effectiveMonths.slice(-6,-3).reduce((s,m)=>s+(c.monthly[m]||0),0);
      const trend = prev>0 ? ((recent-prev)/prev*100) : (recent>0?100:0);
      const isNew = effectiveMonths.indexOf(firstMonth) >= effectiveMonths.length-2;
      // Churned = zero revenue across the last 2 *effective* months (i.e. excluding
      // the partial one when the toggle is on).
      const last2Sum = effectiveMonths.slice(-2).reduce((s,m)=>s+(c.monthly[m]||0),0);
      const isChurned = !isNew && last2Sum === 0 && months.length>0;
      // walk-in sales (many one-time buyers under one card) — no churn / new / decline for them
      const walkin = c.name === WALKIN_NAME;
      // taken off watch by the person (until the customer buys again) — no churn / new / decline for them
      const off = !walkin && offSet.has(String(c.customerId));
      const buyMonths = months.filter(m => c.monthly[m] > 0).length;
      const status = walkin ? 'walkin' : off ? 'off' : isChurned ? 'churned' : isNew ? 'new' : 'active';
      // Early warning, before churn: 3 straight *effective* months of decline
      // (each strictly lower than the one before, last one still >0 revenue —
      // a customer who already hit 0 belongs in "churned" above, not here).
      // Combined with ABC (computed in the pass below) so the alert only
      // fires for revenue-significant customers worth calling, not noise.
      // Same calendar-based (zero-filled) window as `trend` above — a real
      // 3-calendar-month decline, not 3 non-zero months that might span
      // much longer than a quarter for an irregular buyer.
      const last3Cal = effectiveMonths.slice(-3);
      const decliningStreak = !walkin && !off && last3Cal.length===3
        && last3Cal.every((m,i)=> i===0 || (c.monthly[m]||0) < (c.monthly[last3Cal[i-1]]||0))
        && (c.monthly[last3Cal[2]]||0) > 0;
      return { ...c, recentBuy: months.slice(-1)[0] && effectiveMonths.slice(-2).concat(months.slice(-1)).some(m => (c.monthly[m]||0) > 0 && (effectiveMonths.slice(-2).includes(m) || effectiveMonths.indexOf(m) === -1)), months, totalRevenue, avgMonthly, firstMonth, lastActiveMonth, trend, status, decliningStreak, buyMonths, offMark: off ? watchOff[String(c.customerId)] : null };
    });
    // Customer card from Priority (city, agent, payment terms, customer since) — by number, else by name.
    const byName = {}; Object.values(customerCards).forEach(k => { if (k?.name) byName[k.name] = k; });
    list.forEach(c => {
      const card = customerCards[c.customerId] || byName[c.name];
      if (!card) return;
      c.city = card.city || ''; c.agent = card.agent || ''; c.pay = card.pay || ''; c.since = card.created || '';
      c.custType = card.type || ''; c.zone = card.zone || ''; c.credit = card.credit || null; c.cardStatus = card.status || '';
    });
    const totalAll = list.reduce((s,c)=>s+c.totalRevenue,0);
    const sorted = [...list].sort((a,b)=>b.totalRevenue-a.totalRevenue);
    let cumulative = 0;
    sorted.forEach(c => {
      const pct = totalAll>0 ? (c.totalRevenue/totalAll)*100 : 0;
      cumulative += pct;
      c.revPct = pct;
      c.abc = cumulative<=80 ? 'A' : cumulative<=95 ? 'B' : 'C';
      c.atRisk = c.status==='active' && c.decliningStreak && (c.abc==='A'||c.abc==='B');
    });
    return sorted;
  }, [filteredMonthlyData, excludeCurrentMonth, customerCards, offSet, watchOff]);

  // Customer segmentation by ABC (revenue concentration) — replaces the monthly
  // trend chart here, since that's already covered in the "מכירות" tab.
  const abcSegments = useMemo(() => {
    const groups = { A:{count:0,revenue:0}, B:{count:0,revenue:0}, C:{count:0,revenue:0} };
    customers.forEach(c => { groups[c.abc].count++; groups[c.abc].revenue += c.totalRevenue; });
    return ['A','B','C'].map(k => ({ name:k, value:groups[k].revenue, count:groups[k].count }));
  }, [customers]);

  const productsByCustomer = useMemo(() => {
    const map = {};
    productData.forEach(d => {
      if (!map[d.customer]) map[d.customer] = [];
      map[d.customer].push(d);
    });
    Object.values(map).forEach(arr => arr.sort((a,b)=>b.revenue-a.revenue));
    return map;
  }, [productData]);

  const topProductsOverall = useMemo(() => {
    const map = {};
    productData.forEach(d => { map[d.product] = (map[d.product]||0) + d.revenue; });
    return Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,total])=>({name,total}));
  }, [productData]);

  // ─── Cross-sell — which products tend to be bought by the same customers ───
  // For every customer, every pair of distinct products they bought together
  // counts as one co-occurrence. Pairs are ranked by how many customers share
  // them, which is a simple but honest proxy for "people who buy X also buy Y" —
  // no purchase-order/timing data is available, only the customer-product file's
  // aggregate totals, so this can't say whether purchases happened in the same
  // transaction, only that the same customer bought both at some point.
  const crossSellPairs = useMemo(() => {
    const pairCounts = {};
    Object.values(productsByCustomer).forEach(items => {
      const uniqueProducts = [...new Set(items.map(it=>it.product))];
      if (uniqueProducts.length < 2 || uniqueProducts.length > 60) return; // skip customers with 1 product (no pair) or absurdly many (noise, likely a distributor)
      for (let i=0; i<uniqueProducts.length; i++) {
        for (let j=i+1; j<uniqueProducts.length; j++) {
          const key = [uniqueProducts[i], uniqueProducts[j]].sort().join('␟');
          pairCounts[key] = (pairCounts[key]||0) + 1;
        }
      }
    });
    return Object.entries(pairCounts)
      .map(([key,count]) => { const [a,b] = key.split('␟'); return { a, b, count }; })
      .filter(p => p.count >= 2) // require at least 2 customers sharing the pair to call it a pattern, not coincidence
      .sort((a,b) => b.count - a.count)
      .slice(0, 15);
  }, [productsByCustomer]);

  const kpis = useMemo(() => {
    const totalRevenue = customers.reduce((s,c)=>s+c.totalRevenue,0);
    const newCount = customers.filter(c=>c.status==='new').length;
    const churnedCount = customers.filter(c=>c.status==='churned').length;
    const atRiskCount = customers.filter(c=>c.atRisk).length;
    const top1Pct = customers[0]?.revPct||0;
    const top5Pct = customers.slice(0,5).reduce((s,c)=>s+c.revPct,0);
    return { totalRevenue, newCount, churnedCount, atRiskCount, top1Pct, top5Pct, count: customers.filter(c=>c.status!=='walkin').length };
  }, [customers]);

  // debt and health per customer (from the debts dataset and the sales lines) — columns + quick filters
  const customersX = useMemo(() => customers.map(c => {
    const id = c.customerId ? String(c.customerId) : ''; const d = id ? debtsById[id] : null; const h = id ? healthById[id] : null;
    return (d || h) ? { ...c, debtBal: d?.bal || 0, debtOverdue: d?.overdue || 0, debtLate: d?.maxLate || 0, health: h?.score ?? null, healthWhy: h?.why || '' } : c;
  }), [customers, debtsById, healthById]);
  const QUICK = useMemo(() => {
    const pm = (c) => c.customerId ? custMarks.pol[String(c.customerId)] : null;
    return [
      ['debt', 'חוב באיחור', c => c.debtOverdue > 0],
      ['late60', 'באיחור מעל 60 יום', c => c.debtOverdue > 0 && c.debtLate > 60],
      ['risk', 'בסיכון נטישה', c => !!c.atRisk],
      ['health', 'בריאות נמוכה', c => c.health != null && c.health < 50],
      ['vip', 'VIP', c => (pm(c)?.tags || []).includes('vip')],
      ['credit', 'עצירת אשראי / מזומן', c => ['stop', 'cash'].includes(pm(c)?.policy)],
    ];
  }, [custMarks]);
  const quickCounts = useMemo(() => Object.fromEntries(QUICK.map(([k, , f]) => [k, customersX.filter(c => c.status !== 'walkin' && f(c)).length])), [QUICK, customersX]);
  const filtered = useMemo(() => {
    let data = customersX;
    if (quick) { const f = QUICK.find(q => q[0] === quick)?.[2]; if (f) data = data.filter(f); }
    if (search) data = data.filter(c=>smartMatch(c.name, search) || smartMatch(c.city||'', search));
    if (cityFilter) data = data.filter(c => (c.city||'') === cityFilter);
    if (statusFilter) data = data.filter(c => c.status === statusFilter);
    if (markFilter) { const [kind, val] = markFilter.split(':'); data = data.filter(c => { const pm = c.customerId ? custMarks.pol[String(c.customerId)] : null; return kind === 'p' ? pm?.policy === val : (pm?.tags || []).includes(val); }); }
    const STATUS_LABEL = { new:'חדש', churned:'נטש', active:'פעיל', walkin:'מזדמן', off:'לא במעקב' };
    const get = sortConfig.key==='status' ? (c => STATUS_LABEL[c.status]||'פעיל') : (c => c[sortConfig.key]);
    const mul = sortConfig.direction==='asc' ? 1 : -1;
    return [...data].sort((a,b)=>{
      const va=sortKeyOf(get(a)), vb=sortKeyOf(get(b));
      if (va===null || vb===null) return va===vb ? 0 : va===null ? 1 : -1;
      return compareSortKeys(va, vb) * mul;
    });
  }, [customersX, quick, QUICK, search, cityFilter, statusFilter, markFilter, custMarks, sortConfig]);
  const cityOptions = useMemo(() => {
    const m = {}; customers.forEach(c => { if (c.city) m[c.city] = (m[c.city]||0) + 1; });
    return Object.entries(m).sort((a,b) => b[1]-a[1]);
  }, [customers]);
  const hasCards = customers.some(c => c.city || c.since);
  useEffect(() => setCustomerPage(1), [search, sortConfig, customers, statusFilter, quick, markFilter, cityFilter]);
  useEffect(() => setPicked(new Set()), [statusFilter]);
  const customerTotalPages = Math.ceil(filtered.length / customerItemsPerPage) || 1;
  const paginatedCustomers = useMemo(() => filtered.slice((customerPage-1)*customerItemsPerPage, customerPage*customerItemsPerPage), [filtered, customerPage]);

  const reqSort = (key, first='asc') => setSortConfig(p=>({ key, direction: p.key===key ? (p.direction==='asc'?'desc':'asc') : first }));

  const statusBadge = (status) => {
    if (status==='new') return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'}`}>חדש</span>;
    if (status==='churned') return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-red-500/20 text-red-300':'bg-red-100 text-red-700'}`}>נטש</span>;
    if (status==='off') return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-slate-500/20 text-slate-300':'bg-slate-100 text-slate-600'}`}>לא במעקב</span>;
    if (status==='walkin') return <span title="מכירות ללקוחות מזדמנים — לא נספר כלקוח ולא בהתראות" className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-slate-500/20 text-slate-300':'bg-slate-100 text-slate-600'}`}>מזדמן</span>;
    return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-emerald-500/20 text-emerald-300':'bg-emerald-100 text-emerald-700'}`}>פעיל</span>;
  };

  // Per-customer monthly revenue chart, opened by clicking the trend % badge.
  // Uses the customer's own `months`/`monthly` map already computed above — no
  // re-scanning needed, and shows the FULL history available for that customer.
  // "לא במעקב": the person decides a customer is not relevant — out of the churn count and the customer alerts
  // (money stays in every total) until the customer buys again.
  const statusCounts = useMemo(() => { const m = {}; customers.forEach(c => { m[c.status] = (m[c.status]||0) + 1; }); return m; }, [customers]);
  const watchNote = (c) => {
    const muted = isDarkMode?'text-slate-500':'text-slate-400';
    if (c.status==='off' && c.offMark) return <p className={`text-[10px] w-full ${muted}`}>סומן {isoToDisplay(c.offMark.at)}{c.offMark.by ? ` · ${c.offMark.by.split('@')[0]}` : ''} · יחזור למעקב אם יקנה שוב</p>;
    if (c.status==='churned' && c.buyMonths<=2) return <p className={`text-[10px] w-full ${isDarkMode?'text-amber-300/80':'text-amber-700'}`}>{c.buyMonths===1 ? 'קנה רק בחודש אחד' : 'קנה רק בחודשיים'} — אולי לסמן "לא במעקב"?</p>;
    return null;
  };
  const watchButton = (c) => {
    if (!onToggleWatch || c.status==='walkin' || !c.customerId) return null;
    const off = c.status==='off';
    return (
      <button type="button" onClick={e=>{ e.stopPropagation(); onToggleWatch([{ id:String(c.customerId), name:c.name }], !off); }}
        title={off ? 'להחזיר למעקב: ייספר שוב בנטישה ובהתראות' : 'לא רלוונטי: לא ייספר בנטישה ולא יופיע בהתראות (המכירות נשארות בסכומים). חוזר למעקב לבד אם יקנה שוב.'}
        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${isDarkMode?'border-slate-600 text-slate-400 hover:text-slate-100':'border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300'}`}>
        {off ? <><Eye className="w-3 h-3"/>החזר למעקב</> : <><EyeOff className="w-3 h-3"/>{c.status==='churned' ? 'לא במעקב' : ''}</>}
      </button>
    );
  };
  // quick filter chips (shared by the desktop table and the phone list)
  const quickChips = (cls = '') => (
    <div className={`flex flex-wrap gap-1.5 ${cls}`} role="group" aria-label="סינון מהיר">
      {QUICK.filter(([k]) => quickCounts[k] > 0 || quick === k).map(([k, label]) => (
        <button key={k} type="button" aria-pressed={quick===k} onClick={()=>{ setQuick(quick===k?'':k); setCustShown(30); }}
          className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${quick===k ? 'bg-pink-600 text-white border-pink-600' : (isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 text-slate-600 bg-white hover:bg-slate-50')}`}>
          {label} <span className="opacity-70 tabular-nums">{quickCounts[k]}</span>
        </button>
      ))}
    </div>
  );
  const debtCell = (c) => !c.debtBal ? <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span> : (
    <button type="button" onClick={e=>{ e.stopPropagation(); onOpenDebts?.(); }} title="פתח את החובות והגבייה" className="text-right leading-tight">
      <span className="block tabular-nums text-xs font-semibold">{formatShort(c.debtBal)}</span>
      {c.debtOverdue > 0 && <span className={`block text-[10px] font-bold tabular-nums ${c.debtLate>60?'text-red-500':(isDarkMode?'text-amber-300':'text-amber-700')}`}>באיחור {formatShort(c.debtOverdue)} · {c.debtLate} ימ׳{c.recentBuy && c.debtLate>30 ? ' · עדיין קונה' : ''}</span>}
    </button>
  );
  const healthCell = (c) => c.health == null ? <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span> : (
    <span title={c.healthWhy || 'ציון בריאות 0–100: מגמת קנייה, תדירות, שתיקה ותשלומים'} className={`inline-block min-w-[34px] text-center text-xs font-bold px-1.5 py-0.5 rounded tabular-nums ${c.health>=75?(isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-700'):c.health>=50?(isDarkMode?'bg-amber-500/15 text-amber-300':'bg-amber-50 text-amber-700'):(isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-700')}`}>{c.health}</span>
  );
  const statusSelect = (cls) => (
    <select aria-label="סינון לפי סטטוס" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}
      style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}} className={cls}>
      <option value="">כל הסטטוסים</option>
      {[['active','פעיל'],['new','חדש'],['churned','נטשו'],['off','לא במעקב'],['walkin','מזדמן']].filter(([k]) => statusCounts[k] || statusFilter===k).map(([k,l]) => <option key={k} value={k}>{l} ({statusCounts[k]||0})</option>)}
    </select>
  );
  const CustomerTrendButton = (c) => {
    const isOpen = trendHover?.key===c.name;
    const series = c.months.map(m => ({ month:m, revenue:c.monthly[m]||0 }));
    const avg = c.avgMonthly||0;
    return (
      <span className="relative inline-block" style={{lineHeight:0}}>
        <button
          onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();setTrendHover(prev=>prev?.key===c.name?null:{key:c.name,rect:r});}}
          className={`flex items-center gap-1 text-xs font-bold whitespace-nowrap rounded px-1 -mx-1 transition-opacity ${!c.trend?(isDarkMode?'text-slate-500':'text-slate-400'):c.trend>0?'text-emerald-500':'text-red-500'} ${isOpen?'opacity-100 underline':'hover:opacity-70'}`}
          title="לחץ לגרף הכנסה חודשי">
          {c.trend>5?<ArrowUpRight className="w-3.5 h-3.5"/>:c.trend<-5?<ArrowDownRight className="w-3.5 h-3.5"/>:<Minus className="w-3.5 h-3.5"/>}
          {c.trend?`${Math.abs(c.trend).toFixed(0)}%`:'—'}
        </button>
        {isOpen && (
          <div className={`rounded-2xl border shadow-2xl text-right ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}
            onClick={e=>e.stopPropagation()}
            style={{
              position:'fixed', zIndex:9999, width: Math.min(440, window.innerWidth-16), padding:'16px', lineHeight:'normal',
              ...(trendHover?.rect ? {
                ...(trendHover.rect.top > 350
                  ? { bottom: window.innerHeight - trendHover.rect.top + 8 }
                  : { top: trendHover.rect.bottom + 8 }),
                ...(()=>{
                  const popupW = Math.min(440, window.innerWidth - 16);
                  const wantedRight = window.innerWidth - trendHover.rect.right + 8;
                  const right = Math.max(8, Math.min(wantedRight, window.innerWidth - popupW - 8));
                  return { right };
                })(),
              } : { top:100, right:8 })
            }}>
            <div className="flex items-center justify-between mb-2 gap-3">
              <p className={`text-sm font-bold shrink-0 ${isDarkMode?'text-white':'text-slate-800'}`}>📈 הכנסה חודשית</p>
              <button onClick={e=>{e.stopPropagation();setTrendHover(null);}}
                className={`shrink-0 p-1 rounded-full transition-colors ${isDarkMode?'hover:bg-slate-700 text-slate-400 hover:text-white':'hover:bg-slate-100 text-slate-400 hover:text-slate-700'}`}>
                <X className="w-4 h-4"/>
              </button>
            </div>
            <p className={`text-xs truncate mb-3 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{c.name}</p>
            {series.length<2 ? (
              <p className={`text-xs py-8 text-center ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין מספיק נתונים להצגת גרף</p>
            ) : (
              <>
                <div style={{width: Math.min(408, window.innerWidth-48), height:200}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={series} margin={{top:5,right:5,bottom:0,left:-15}}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode?'#334155':'#e2e8f0'} vertical={false}/>
                      <XAxis dataKey="month" tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false}/>
                      <YAxis tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false} width={32} tickFormatter={v=>`${(v/1000).toFixed(0)}k`}/>
                      <RechartsTooltip
                        content={({active, payload, label}) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload;
                          if (!row) return null;
                          const rev = row.revenue||0;
                          const diff = avg>0 ? Math.round((rev/avg - 1)*100) : null;
                          return (
                            <div style={{background:isDarkMode?'#1e293b':'#fff', border:`1px solid ${isDarkMode?'#334155':'#e2e8f0'}`, borderRadius:8, fontSize:12, padding:'8px 10px', direction:'rtl'}}>
                              <p style={{color:isDarkMode?'#e2e8f0':'#1e293b', fontWeight:'bold', marginBottom:4}}>{label}</p>
                              <p style={{color:isDarkMode?'#cbd5e1':'#334155'}}>{formatCurrency(rev)}</p>
                              {diff!=null && <p style={{color: diff>=0?'#10b981':'#ef4444', fontSize:11, marginTop:2}}>{diff>=0?'+':''}{diff}% מהממוצע ({formatShort(avg)})</p>}
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="revenue" name="הכנסה" radius={[4,4,0,0]}>
                        {series.map((d,i)=>(
                          <Cell key={i} fill={d.revenue >= avg ? '#ec4899' : (isDarkMode?'#475569':'#cbd5e1')}/>
                        ))}
                      </Bar>
                      {avg>0 && <Line type="monotone" dataKey={()=>avg} stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="4 3" dot={false} activeDot={false} name="ממוצע" isAnimationActive={false}/>}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className={`flex items-center justify-between mt-2 text-[11px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                  <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm" style={{background:'#ec4899'}}/>מעל הממוצע</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-4 border-t border-dashed" style={{borderColor:'#3b82f6'}}/>ממוצע ({formatShort(avg)})</span>
                  <span className={`font-bold ${c.trend>0?'text-emerald-500':c.trend<0?'text-red-500':''}`}>מגמה: {c.trend?`${c.trend>0?'+':''}${c.trend.toFixed(0)}%`:'—'}</span>
                </div>
              </>
            )}
          </div>
        )}
      </span>
    );
  };

  const hasAnyData = monthlyData.length>0 || productData.length>0;

  const uploadCards = (
    <div className="space-y-3">
      <PrioritySyncBar isDarkMode={isDarkMode} range={priorityRange} lastSyncAt={lastSyncAt} onSync={onSyncPriority} what="נתוני הלקוחות"/>
      {(fileNames.monthly || fileNames.product) && (
        <p className={`text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>טעונים גם קבצי לקוחות ישנים ({[fileNames.monthly, fileNames.product].filter(Boolean).join(', ')}) — ניהול בהגדרות ← היסטוריה ישנה מקבצים.</p>
      )}
    </div>
  );

  if (!hasAnyData) {
    return (
      <div className="space-y-6 animate-in fade-in duration-400">
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="relative mb-4">
            <div className={`absolute inset-0 rounded-full blur-2xl opacity-40 ${isDarkMode?'bg-pink-600':'bg-pink-300'}`}/>
            <div className={`relative p-6 rounded-full ${isDarkMode?'bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700':'bg-gradient-to-br from-slate-50 to-white border border-slate-100'}`}><User className={`w-12 h-12 ${isDarkMode?'text-slate-500':'text-slate-300'}`}/></div>
          </div>
          <h3 className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>אין נתוני לקוחות עדיין</h3>
          <p className={`mt-2 max-w-sm ${isDarkMode?'text-slate-400':'text-slate-500'}`}>לחץ "סנכרן עכשיו מ-Priority" למעלה. קבצי לקוחות ישנים אפשר לטעון בהגדרות ← היסטוריה ישנה מקבצים</p>
        </div>
        {uploadCards}
      </div>
    );
  }

  const periodBar = (availableMonths.length>0 && (
            <div className={`flex items-center gap-3 px-4 py-3 rounded-2xl border flex-wrap ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
              <div className={`p-2 rounded-xl ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}><Filter className={`w-4 h-4 ${isDarkMode?'text-slate-300':'text-slate-500'}`}/></div>
              <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm ${isDarkMode?'bg-slate-900 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                <Calendar className={`w-4 h-4 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                <select value={periodFilter.start} onChange={e=>setPeriodFilter(p=>({...p,start:e.target.value}))}
                  style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}}
                  className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                  {availableMonths.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
                <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span>
                <select value={periodFilter.end} onChange={e=>setPeriodFilter(p=>({...p,end:e.target.value}))}
                  style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}}
                  className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                  {availableMonths.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              {(periodFilter.start!==availableMonths[0]||periodFilter.end!==availableMonths[availableMonths.length-1]) && (
                <button onClick={()=>setPeriodFilter({start:availableMonths[0],end:availableMonths[availableMonths.length-1]})} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${isDarkMode?'bg-red-500/10 text-red-400 hover:bg-red-500/20':'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                  <X className="w-3.5 h-3.5"/> אפס לכל הטווח
                </button>
              )}
            </div>
          ));
  const topBlock = (productData.length>0 && (
        <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
            <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><Box className="w-4 h-4 text-slate-400"/>מוצרים מובילים (כל הלקוחות)</h3>
            <span className={`text-[11px] px-2 py-1 rounded-lg ${isDarkMode?'bg-orange-500/10 text-orange-400':'bg-orange-50 text-orange-700'}`}>{priorityRange ? `חשבוניות Priority ${isoToDisplay(priorityRange.from)}–${isoToDisplay(priorityRange.to)} — לא לפי בורר התאריכים` : 'על כל התקופה בקובץ — לא ניתן לסינון לפי תאריך'}</span>
          </div>
          <p className={`text-xs mb-4 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>קובץ "מכירות ללקוח לפי מוצר" לא כולל עמודת חודש — הסכומים כאן הם סכום מצטבר על כל מה שיובא, בלי קשר לבורר התאריכים שמעל.</p>
          <div className="space-y-1.5">
            {topProductsOverall.map((p,i) => (
              <div key={i} className={`flex items-center justify-between gap-3 text-sm px-3 py-2 rounded-lg ${isDarkMode?'bg-slate-700/30':'bg-slate-50'}`}>
                <span className={`${isNarrow?'leading-snug':'truncate'} ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{p.name}</span>
                <span className={`font-bold shrink-0 ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatShort(p.total)}</span>
              </div>
            ))}
          </div>
        </div>
      ));
  const crossBlock = (crossSellPairs.length>0 && (
        <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
            <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><Box className="w-4 h-4 text-slate-400"/>נקנים יחד (Cross-sell)</h3>
            <span className={`text-[11px] px-2 py-1 rounded-lg ${isDarkMode?'bg-orange-500/10 text-orange-400':'bg-orange-50 text-orange-700'}`}>{priorityRange ? `חשבוניות Priority ${isoToDisplay(priorityRange.from)}–${isoToDisplay(priorityRange.to)} — לא לפי בורר התאריכים` : 'על כל התקופה בקובץ — לא ניתן לסינון לפי תאריך'}</span>
          </div>
          <p className={`text-xs mb-4 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>זוגות מוצרים שאותו לקוח קנה את שניהם (לא בהכרח באותה עסקה). מבוסס על {Object.keys(productsByCustomer).length.toLocaleString()} לקוחות עם פירוט מוצרים.</p>
          <div className="space-y-1.5">
            {crossSellPairs.map((pair,i) => (
              <div key={i} className={`flex items-center justify-between gap-3 text-sm px-3 py-2.5 rounded-lg ${isDarkMode?'bg-slate-700/30':'bg-slate-50'}`}>
                {isNarrow ? (
                  <div className={`min-w-0 flex-1 text-sm leading-snug space-y-0.5 ${isDarkMode?'text-slate-300':'text-slate-700'}`}>
                    <p>{pair.a}</p>
                    <p><span className={isDarkMode?'text-slate-500':'text-slate-400'}>+ </span>{pair.b}</p>
                  </div>
                ) : (
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className={`truncate ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{pair.a}</span>
                  <span className={`shrink-0 ${isDarkMode?'text-slate-600':'text-slate-300'}`}>+</span>
                  <span className={`truncate ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{pair.b}</span>
                </div>
                )}
                <span className={`shrink-0 text-xs font-bold px-2 py-1 rounded-full ${isDarkMode?'bg-pink-500/15 text-pink-300':'bg-pink-50 text-pink-700'}`}>{pair.count} לקוחות</span>
              </div>
            ))}
          </div>
        </div>
      ));
  // ─── Excess stock → customers who bought it before and went quiet on it (from the procurement excess list) ───
  const excessEmptyText = excessOffers === null ? 'רשימת המלאי העודף מתעדכנת כשנכנסים למסך הסקירה.' : 'אין כרגע לקוחות שקנו מוצרים שיש מהם עודף במלאי.';
  const renderExcess = () => {
    if (!excessOffers?.length) return null;
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const shown = excessShowAll ? excessOffers : excessOffers.slice(0, 15);
    const nameEl = (c) => onOpenCustomer ? <button type="button" onClick={()=>onOpenCustomer(c.cid)} className={`font-semibold hover:underline text-right ${strong}`}>{c.name}</button> : <span className={`font-semibold ${strong}`}>{c.name}</span>;
    return (
      <section aria-label="למי להציע מלאי עודף" className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
        <div className="px-5 py-4">
          <h3 className={`font-bold ${strong}`}>למי להציע מלאי עודף ({excessOffers.length})</h3>
          <p className={`text-xs mt-0.5 ${muted}`}>לקוחות שקנו בשנתיים האחרונות מוצר שיש ממנו עודף במלאי, ולא קנו אותו בחודשיים האחרונים. בלי לקוחות בעצירת אשראי, בתביעה או חוב אבוד.</p>
        </div>
        {isNarrow ? (
          <ul className={`divide-y border-t ${isDarkMode?'divide-slate-700/60 border-slate-700':'divide-slate-100 border-slate-100'}`}>
            {shown.map(c => (
              <li key={c.cid} className="px-4 py-3.5 space-y-1">
                <div className="flex items-start gap-2"><span className="flex-1 min-w-0 text-[15px]">{nameEl(c)}</span><b className={`shrink-0 text-sm tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>{formatShort(c.value)}</b></div>
                <p className={`text-xs leading-relaxed ${muted}`}>{c.items.slice(0, 3).map(it => it.n).join(' · ')}{c.items.length>3 ? ` ועוד ${c.items.length-3}` : ''}</p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto"><table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
            <thead className={`text-[11px] ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}><tr>{['לקוח','עיר','מוצרים בעודף שקנה','קנה לאחרונה','פוטנציאל'].map(h => <th key={h} className="px-4 py-2.5">{h}</th>)}</tr></thead>
            <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>{shown.map(c => (
              <tr key={c.cid}>
                <td className="px-4 py-2.5">{nameEl(c)}</td>
                <td className="px-4 py-2.5 text-xs">{c.city || '—'}</td>
                <td className="px-4 py-2.5 text-xs max-w-[420px]">{c.items.slice(0, 4).map(it => <span key={it.k} className="block truncate">{it.n} <span className={muted}>· קנה {it.hisQ.toLocaleString()} · בעודף {Math.round(it.excessQty||0).toLocaleString()}</span></span>)}{c.items.length>4 && <span className={muted}>ועוד {c.items.length-4}</span>}</td>
                <td className="px-4 py-2.5 text-xs tabular-nums">{isoToDisplay(c.last)}</td>
                <td className={`px-4 py-2.5 font-bold tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatShort(c.value)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {excessOffers.length > 15 && <button type="button" onClick={()=>setExcessShowAll(v=>!v)} className={`w-full min-h-[44px] text-sm font-semibold border-t ${isDarkMode?'border-slate-700 text-pink-300':'border-slate-100 text-pink-700'}`}>{excessShowAll ? 'הצג פחות' : `הצג את כל ${excessOffers.length}`}</button>}
      </section>
    );
  };
  // ─── Phone layout: filter + compact numbers on top, one list at a time, extras folded at the bottom ───
  const renderNarrow = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const stoppedN = stoppedPairs.filter(x => !stoppedActiveOnly || x.customerActive).length;
    const opps = section==='opps';
    const tab = opps ? (custTab==='all' ? 'due' : custTab) : 'all';
    const tabs = opps ? [['due','להתקשר',duePairs.length],['stopped','הפסיקו',stoppedN],['excess','להציע עודף',excessOffers.length]] : [];
    const tiles = !opps && monthlyData.length ? [
      ['לקוחות', kpis.count.toLocaleString(), ''],
      ['הכנסה', formatShort(kpis.totalRevenue), ''],
      ['חדשים', kpis.newCount, isDarkMode?'text-emerald-300':'text-emerald-700'],
      ['נטשו', kpis.churnedCount, isDarkMode?'text-red-300':'text-red-700'],
      ['בסיכון', kpis.atRiskCount, isDarkMode?'text-amber-300':'text-amber-700'],
      ['5 מובילים', `${kpis.top5Pct.toFixed(0)}%`, ''],
    ] : [];
    const SORTS = [['totalRevenue|desc','הכנסה'],['avgMonthly|desc','ממוצע חודשי'],['trend|asc','ירידה חדה'],['trend|desc','עלייה'],...(Object.keys(debtsById).length?[['debtOverdue|desc','חוב באיחור']]:[]),...(Object.keys(healthById).length?[['health|asc','בריאות נמוכה']]:[]),['name|asc','שם']];
    const abcColor = (k) => k==='A'?'#f59e0b':k==='B'?'#3b82f6':(isDarkMode?'#475569':'#cbd5e1');
    const abcTotal = abcSegments.reduce((t,x)=>t+x.value,0) || 1;
    const fold = (title, body) => (
      <details className={`${box} group`}>
        <summary className={`list-none cursor-pointer px-4 py-3.5 flex items-center justify-between font-bold ${strong}`}>
          {title}<ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180"/>
        </summary>
        <div className="px-4 pb-4">{body}</div>
      </details>
    );
    return (
      <div className="space-y-3 animate-in fade-in duration-400">
        {periodBar}
        {tiles.length>0 && (
          <div className="grid grid-cols-3 gap-2">
            {tiles.map(([t,v,c]) => (
              <div key={t} className={`${box} px-3 py-2.5`}>
                <p className={`text-lg font-bold tabular-nums leading-tight ${c||strong}`}>{v}</p>
                <p className={`text-xs ${muted}`}>{t}</p>
              </div>
            ))}
          </div>
        )}
        {tabs.length>0 && <div role="tablist" aria-label="הזדמנויות מכירה" className={`grid grid-cols-3 gap-1 p-1 rounded-xl sticky -top-3 z-10 ${isDarkMode?'bg-slate-900':'bg-slate-200'}`}>
          {tabs.map(([id,label,n]) => (
            <button key={id} type="button" role="tab" aria-selected={tab===id} onClick={()=>setCustTab(id)}
              className={`min-h-[44px] rounded-lg text-sm font-semibold leading-tight ${tab===id?(isDarkMode?'bg-slate-700 text-white shadow':'bg-white text-slate-900 shadow'):muted}`}>
              {label}<span className="block text-xs font-normal opacity-80">{n.toLocaleString()}</span>
            </button>
          ))}
        </div>}

        {tab==='all' && (monthlyData.length===0 ? (
          <p className={`text-sm text-center py-8 ${muted}`}>אין נתוני מכירות חודשיים ללקוחות — סנכרן מ-Priority.</p>
        ) : (
          <section aria-label="כל הלקוחות" className={`${box} overflow-hidden`}>
            <div className="p-3 space-y-2">
              <div className="relative">
                <Search className={`absolute right-3 top-3.5 w-4 h-4 ${muted}`}/>
                <input type="search" value={search} onChange={e=>{setSearch(e.target.value); setCustShown(30);}} placeholder={hasCards?'חיפוש לקוח או עיר':'חיפוש לקוח'}
                  className={`w-full pr-10 pl-3 py-3 border rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-pink-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
              </div>
              <div className="flex gap-2">
                <select aria-label="מיון" value={`${sortConfig.key}|${sortConfig.direction}`} onChange={e=>{const [key,direction]=e.target.value.split('|'); setSortConfig({key,direction}); setCustShown(30);}}
                  style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                  className={`flex-1 min-w-0 px-3 py-2.5 border rounded-xl text-sm ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`}>
                  {SORTS.map(([v,l]) => <option key={v} value={v}>מיון: {l}</option>)}
                </select>
                {statusSelect(`flex-1 min-w-0 px-3 py-2.5 border rounded-xl text-sm ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`)}
                {cityOptions.length>0 && (
                  <select aria-label="סינון לפי עיר" value={cityFilter} onChange={e=>{setCityFilter(e.target.value); setCustShown(30);}}
                    style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                    className={`flex-1 min-w-0 px-3 py-2.5 border rounded-xl text-sm ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`}>
                    <option value="">כל הערים</option>
                    {cityOptions.map(([c,n]) => <option key={c} value={c}>{c} ({n})</option>)}
                  </select>
                )}
              </div>
              {quickChips()}
            </div>
            <ul className={`divide-y border-t ${isDarkMode?'divide-slate-700/60 border-slate-700':'divide-slate-100 border-slate-100'}`}>
              {filtered.slice(0, custShown).map(c => {
                const isOpen = expandedCustomer===c.name;
                const myProducts = productsByCustomer[c.name] || [];
                return (
                  <li key={c.name}>
                    <div role="button" tabIndex={0} aria-expanded={isOpen} onClick={()=>setExpandedCustomer(isOpen?null:c.name)}
                      onKeyDown={e=>{ if (e.key==='Enter'||e.key===' ') { e.preventDefault(); setExpandedCustomer(isOpen?null:c.name); } }}
                      className="px-4 py-3.5 space-y-1.5 cursor-pointer">
                      <div className="flex items-start gap-2">
                        <span className={`shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold ${c.abc==='A'?(isDarkMode?'bg-orange-500/20 text-orange-300':'bg-orange-100 text-orange-700'):c.abc==='B'?(isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500')}`}>{c.abc}</span>
                        <p className={`flex-1 min-w-0 font-bold text-[15px] leading-snug ${strong}`}>{c.name}</p>
                        <span onClick={e=>e.stopPropagation()}>{CustomerTrendButton(c)}</span>
                      </div>
                      <div className="flex items-baseline gap-3 flex-wrap">
                        <b className={`text-base tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>{formatShort(c.totalRevenue)}</b>
                        <span className={`text-xs ${muted}`}>ממוצע {formatShort(c.avgMonthly)} לחודש</span>
                      </div>
                      <div className={`flex items-center gap-1.5 flex-wrap text-xs ${muted}`}>
                        {statusBadge(c.status)}
                        <span onClick={e=>e.stopPropagation()}>{watchButton(c)}</span>
                        {c.atRisk && <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-orange-500/20 text-orange-300':'bg-orange-100 text-orange-700'}`}><TriangleAlert className="w-3 h-3"/>בסיכון</span>}
                        {c.city && <span>· {c.city}</span>}
                        {c.debtOverdue > 0 && <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${c.debtLate>60?(isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-700'):(isDarkMode?'bg-amber-500/15 text-amber-300':'bg-amber-50 text-amber-700')}`}>באיחור {formatShort(c.debtOverdue)}</span>}
                        {c.health != null && <span onClick={e=>e.stopPropagation()}>{healthCell(c)}</span>}
                        {myProducts.length>0 && <ChevronDown className={`w-4 h-4 mr-auto transition-transform ${isOpen?'rotate-180':''}`}/>}
                      </div>
                    </div>
                    {isOpen && (
                      <div className={`px-4 pb-4 pt-1 space-y-2 ${isDarkMode?'bg-slate-900/40':'bg-slate-50'}`}>
                        {watchNote(c)}
                        {onOpenCustomer && c.customerId && c.status!=='walkin' && <button type="button" onClick={()=>onOpenCustomer(String(c.customerId))} className={`mt-2 w-full min-h-[44px] rounded-xl text-sm font-bold ${isDarkMode?'bg-pink-500/20 text-pink-200':'bg-pink-50 text-pink-700'}`}>פתח כרטיס לקוח</button>}
                        {(c.pay || c.since) && <p className={`text-xs pt-2 ${muted}`}>{[c.pay && `תשלום: ${c.pay}`, c.since && `לקוח מאז ${isoToDisplay(c.since)}`].filter(Boolean).join(' · ')}</p>}
                        {myProducts.length>0 ? (
                          <>
                            <p className={`text-xs font-bold pt-1 ${muted}`}>מוצרים שקנה ({myProducts.length})</p>
                            <ul className="space-y-1.5">
                              {myProducts.slice(0, 15).map((p,i) => (
                                <li key={i} className="flex items-start gap-3 text-sm">
                                  <span className={`flex-1 min-w-0 leading-snug ${strong}`}>{p.product}<span className={`block text-xs ${muted}`}>{p.quantity.toLocaleString()} יח׳</span></span>
                                  <b className={`shrink-0 tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>{formatShort(p.revenue)}</b>
                                </li>
                              ))}
                            </ul>
                            {myProducts.length>15 && <p className={`text-xs ${muted}`}>ועוד {myProducts.length-15} מוצרים</p>}
                          </>
                        ) : <p className={`text-xs pt-2 ${muted}`}>אין פירוט מוצרים ללקוח הזה</p>}
                      </div>
                    )}
                  </li>
                );
              })}
              {filtered.length===0 && <li className={`px-4 py-10 text-center text-sm ${muted}`}>לא נמצאו לקוחות</li>}
            </ul>
            {filtered.length > custShown && (
              <button type="button" onClick={()=>setCustShown(n=>n+50)} className={`w-full min-h-[48px] text-sm font-semibold border-t ${isDarkMode?'border-slate-700 text-pink-300':'border-slate-100 text-pink-700'}`}>
                הצג עוד ({(filtered.length-custShown).toLocaleString()} נוספים)
              </button>
            )}
          </section>
        ))}
        {tab==='due' && (renderDue() || <p className={`text-sm text-center py-8 ${muted}`}>אין כרגע לקוחות שעברו את הזמן הרגיל שלהם.</p>)}
        {tab==='stopped' && (renderStopped() || <p className={`text-sm text-center py-8 ${muted}`}>אין לקוחות שהפסיקו לקנות מוצר.</p>)}
        {tab==='excess' && (renderExcess() || <p className={`text-sm text-center py-8 ${muted}`}>{excessEmptyText}</p>)}

        {!opps && monthlyData.length>0 && fold('פילוח ABC לפי הכנסה', (
          <div className="space-y-2">
            <div className="flex h-3 rounded-full overflow-hidden">
              {abcSegments.map(seg => <div key={seg.name} style={{width:`${seg.value/abcTotal*100}%`, background:abcColor(seg.name)}}/>)}
            </div>
            {abcSegments.map(seg => (
              <div key={seg.name} className="flex items-center gap-2 text-sm">
                <span className="w-2.5 h-2.5 rounded-full" style={{background:abcColor(seg.name)}}/>
                <b className={strong}>קבוצה {seg.name}</b><span className={`text-xs ${muted}`}>{seg.count} לקוחות</span>
                <b className={`mr-auto tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>{formatShort(seg.value)}</b>
              </div>
            ))}
            <p className={`text-xs ${muted}`}>A = 80% מההכנסה · B = עד 95% · C = שאר 5%</p>
          </div>
        ))}
        {!opps && topProductsOverall.length>0 && fold('מוצרים מובילים', (
          <ul className="space-y-2">
            {topProductsOverall.map((p,i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <span className={`flex-1 min-w-0 leading-snug ${strong}`}>{p.name}</span>
                <b className={`shrink-0 tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>{formatShort(p.total)}</b>
              </li>
            ))}
          </ul>
        ))}
        {!opps && crossSellPairs.length>0 && fold('נקנים יחד', (
          <ul className={`divide-y ${isDarkMode?'divide-slate-700/60':'divide-slate-100'}`}>
            {crossSellPairs.map((pair,i) => (
              <li key={i} className="py-2.5 flex items-start gap-3">
                <div className={`flex-1 min-w-0 text-sm leading-snug space-y-0.5 ${strong}`}>
                  <p>{pair.a}</p>
                  <p><span className={muted}>+ </span>{pair.b}</p>
                </div>
                <span className={`shrink-0 text-xs font-bold px-2 py-1 rounded-full ${isDarkMode?'bg-pink-500/15 text-pink-300':'bg-pink-50 text-pink-700'}`}>{pair.count} לקוחות</span>
              </li>
            ))}
          </ul>
        ))}
        {!opps && uploadCards}
      </div>
    );
  };
  if (isNarrow) return renderNarrow();
  if (section==='opps') return (
    <div className="space-y-6 animate-in fade-in duration-400">
      {renderDue()}
      {renderStopped()}
      {renderExcess() || <p className={`text-sm text-center py-6 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{excessEmptyText}</p>}
    </div>
  );
  return (
    <div className="space-y-4 animate-in fade-in duration-400">
      {monthlyData.length>0 && (
        <>
          {periodBar}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <KPICard title="לקוחות" formatted={kpis.count.toLocaleString()} icon={User} color="purple" isDarkMode={isDarkMode}/>
            <KPICard title="הכנסה כוללת" formatted={formatShort(kpis.totalRevenue)} icon={DollarSign} color="blue" isDarkMode={isDarkMode}/>
            <KPICard title="לקוחות חדשים" formatted={kpis.newCount.toString()} icon={ArrowUpRight} color="green" isDarkMode={isDarkMode}/>
            <KPICard title="לקוחות שנטשו" formatted={kpis.churnedCount.toString()} icon={ArrowDownRight} color="red" subtext={excludeCurrentMonth?"0 הכנסה ב-2 חודשים (לא כולל החודש הנוכחי)":"0 הכנסה ב-2 החודשים האחרונים"} isDarkMode={isDarkMode}/>
            <KPICard title="בסיכון נטישה" formatted={kpis.atRiskCount.toString()} icon={TriangleAlert} color="amber" subtext="לקוחות A/B בירידה 3 חודשים רצופים" isDarkMode={isDarkMode}/>
            <KPICard title="ריכוזיות (5 מובילים)" formatted={`${kpis.top5Pct.toFixed(0)}%`} icon={TriangleAlert} color={kpis.top5Pct>50?'amber':'cyan'} subtext={`לקוח בודד: ${kpis.top1Pct.toFixed(0)}%`} isDarkMode={isDarkMode}/>
          </div>

          {abcSegments.length>0 && (() => {
            const tot = abcSegments.reduce((a, x) => a + x.value, 0) || 1;
            const col = (n) => n==='A'?'#f59e0b':n==='B'?'#3b82f6':(isDarkMode?'#475569':'#cbd5e1');
            return (
              <div className={`px-4 py-3 rounded-2xl border flex flex-wrap items-center gap-x-5 gap-y-2 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200/80'}`}>
                <span className={`text-sm font-bold ${isDarkMode?'text-slate-100':'text-slate-800'}`} title="A = 80% מההכנסה · B = עד 95% · C = שאר 5%">פילוח ABC</span>
                <div className="flex-1 min-w-[160px] h-2.5 rounded-full overflow-hidden flex" dir="rtl">
                  {abcSegments.map(seg => <div key={seg.name} style={{ width: `${seg.value / tot * 100}%`, background: col(seg.name) }} title={`קבוצה ${seg.name}: ${formatCurrency(seg.value)} · ${seg.count} לקוחות`} />)}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {abcSegments.map(seg => (
                    <span key={seg.name} className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ background: col(seg.name) }} />
                      <b className={isDarkMode?'text-slate-200':'text-slate-700'}>{seg.name}</b>
                      <span className={isDarkMode?'text-slate-400':'text-slate-500'}>{seg.count} לקוחות · {formatShort(seg.value)}</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className={`px-5 py-4 border-b flex flex-wrap justify-between items-center gap-3 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
              <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><User className="w-4 h-4 text-slate-400"/>לקוחות <span className={`text-xs font-normal px-2 py-0.5 rounded-full ${isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500'}`}>{filtered.length.toLocaleString()}</span></h3>
              <div className="flex items-center gap-2">
              {statusSelect(`px-3 py-2 border rounded-xl text-xs ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`)}
              {Object.keys(custMarks.pol||{}).length>0 && (
                <select aria-label="סינון לפי סימון" value={markFilter} onChange={e=>setMarkFilter(e.target.value)}
                  style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                  className={`px-3 py-2 border rounded-xl text-xs ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`}>
                  <option value="">כל הסימונים</option>
                  {CREDIT_POLICIES.filter(p=>p.id!=='normal').map(p => <option key={p.id} value={'p:'+p.id}>{p.label}</option>)}
                  {(custMarks.tags || DEFAULT_TAGS).map(t => <option key={t.id} value={'t:'+t.id}>{t.label}</option>)}
                </select>
              )}
              {cityOptions.length>0 && (
                <select aria-label="סינון לפי עיר" value={cityFilter} onChange={e=>setCityFilter(e.target.value)}
                  style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                  className={`px-3 py-2 border rounded-xl text-xs ${isDarkMode?'border-slate-700':'bg-slate-50 border-slate-200'}`}>
                  <option value="">כל הערים</option>
                  {cityOptions.map(([c,n]) => <option key={c} value={c}>{c} ({n})</option>)}
                </select>
              )}
              <div className="relative">
                <Search className={`absolute right-3 top-2.5 w-3.5 h-3.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                <input type="text" value={search} onChange={e=>setSearch(e.target.value)} placeholder={hasCards?'חיפוש לקוח או עיר...':'חיפוש לקוח...'}
                  className={`pr-9 pl-3 py-2 border rounded-xl text-xs w-48 focus:outline-none focus:ring-2 focus:ring-pink-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
              </div>
              </div>
            </div>
            {QUICK.some(([k]) => quickCounts[k] > 0) && <div className={`px-5 py-2.5 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>{quickChips()}</div>}
            {statusFilter==='churned' && onToggleWatch && (
              <div className={`px-5 py-2.5 border-b flex flex-wrap items-center gap-3 text-xs ${isDarkMode?'border-slate-700 bg-slate-900/40 text-slate-300':'border-slate-100 bg-slate-50 text-slate-600'}`}>
                <span>מסמנים כאן לקוחות שלא רלוונטיים — הם יורדו מספירת הנטישה ומההתראות (המכירות נשארות בסכומים), ויחזרו למעקב לבד אם יקנו שוב.</span>
                <button type="button" onClick={()=>setPicked(new Set(filtered.filter(c=>c.buyMonths<=2 && c.customerId).map(c=>String(c.customerId))))}
                  className={`px-2 py-1 rounded-lg border font-semibold ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-200 bg-white hover:bg-slate-100'}`}>בחר מי שקנה רק פעם-פעמיים</button>
                {picked.size>0 && <>
                  <button type="button" onClick={()=>{ onToggleWatch(filtered.filter(c=>picked.has(String(c.customerId))).map(c=>({ id:String(c.customerId), name:c.name })), true); setPicked(new Set()); }}
                    className="px-2.5 py-1 rounded-lg font-bold bg-slate-700 text-white hover:bg-slate-800 inline-flex items-center gap-1"><EyeOff className="w-3.5 h-3.5"/>סמן {picked.size} כ"לא במעקב"</button>
                  <button type="button" onClick={()=>setPicked(new Set())} className="underline">נקה בחירה</button>
                </>}
              </div>
            )}
            <div className="overflow-x-auto max-h-[460px]">
              <table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`text-[11px] font-semibold uppercase tracking-widest sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                  <tr>
                    {statusFilter==='churned' && onToggleWatch && <th className="px-3 py-3 w-8">
                      <input type="checkbox" aria-label="בחר את כל הלקוחות בעמוד" checked={paginatedCustomers.length>0 && paginatedCustomers.every(c=>picked.has(String(c.customerId)))}
                        onChange={e=>setPicked(prev=>{ const n=new Set(prev); paginatedCustomers.forEach(c=>{ if (!c.customerId) return; if (e.target.checked) n.add(String(c.customerId)); else n.delete(String(c.customerId)); }); return n; })}/>
                    </th>}
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='name'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('name','asc')}>לקוח<SortIcon colKey="name" sortConfig={sortConfig}/></th>
                    {hasCards && <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='city'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('city','asc')}>עיר<SortIcon colKey="city" sortConfig={sortConfig}/></th>}
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='abc'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('abc','asc')}>ABC<SortIcon colKey="abc" sortConfig={sortConfig}/></th>
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='totalRevenue'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('totalRevenue','desc')}>הכנסה כוללת<SortIcon colKey="totalRevenue" sortConfig={sortConfig}/></th>
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='avgMonthly'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('avgMonthly','desc')}>ממוצע חודשי<SortIcon colKey="avgMonthly" sortConfig={sortConfig}/></th>
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='trend'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('trend','desc')}>מגמה<SortIcon colKey="trend" sortConfig={sortConfig}/></th>
                    <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='status'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('status','asc')}>סטטוס<SortIcon colKey="status" sortConfig={sortConfig}/></th>
                    {Object.keys(debtsById).length>0 && <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500 whitespace-nowrap" aria-sort={sortConfig.key==='debtOverdue'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('debtOverdue','desc')}>חוב<SortIcon colKey="debtOverdue" sortConfig={sortConfig}/></th>}
                    {Object.keys(healthById).length>0 && <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500" aria-sort={sortConfig.key==='health'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('health','asc')}>בריאות<SortIcon colKey="health" sortConfig={sortConfig}/></th>}
                    {hasCards && <th className="px-4 py-3 cursor-pointer select-none hover:text-pink-500 whitespace-nowrap" aria-sort={sortConfig.key==='since'?(sortConfig.direction==='asc'?'ascending':'descending'):'none'} onClick={()=>reqSort('since','desc')}>לקוח מאז<SortIcon colKey="since" sortConfig={sortConfig}/></th>}
                    {productData.length>0 && <th className="px-4 py-3"></th>}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {paginatedCustomers.map(c => {
                    const isOpen = expandedCustomer===c.name;
                    const myProducts = productsByCustomer[c.name];
                    return (
                      <React.Fragment key={c.name}>
                        <tr className={`transition-colors ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50/80'}`}>
                          {statusFilter==='churned' && onToggleWatch && <td className="px-3 py-3">
                            {c.customerId && <input type="checkbox" aria-label={`בחר ${c.name}`} checked={picked.has(String(c.customerId))}
                              onChange={e=>setPicked(prev=>{ const n=new Set(prev); if (e.target.checked) n.add(String(c.customerId)); else n.delete(String(c.customerId)); return n; })}/>}
                          </td>}
                          <td className={`px-4 py-3 font-medium ${isDarkMode?'text-slate-100':'text-slate-800'}`}>
                            {onOpenCustomer && c.customerId && c.status!=='walkin' ? <button type="button" onClick={e=>{ e.stopPropagation(); onOpenCustomer(String(c.customerId)); }} className="hover:underline text-right" title="כרטיס לקוח">{c.name}</button> : c.name}
                            <CustMarkChips p={c.customerId ? custMarks.pol[String(c.customerId)] : null} defs={custMarks.tags}/>
                            {c.pay && <p className={`text-[11px] font-normal ${isDarkMode?'text-slate-500':'text-slate-400'}`}>תשלום: {c.pay}</p>}
                          </td>
                          {hasCards && <td className="px-4 py-3 text-xs">{c.city || '—'}</td>}
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold ${c.abc==='A'?(isDarkMode?'bg-orange-500/20 text-orange-400':'bg-orange-100 text-orange-700'):c.abc==='B'?(isDarkMode?'bg-blue-500/20 text-blue-400':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500')}`} title={`${c.revPct.toFixed(1)}% מההכנסות`}>{c.abc}</span>
                          </td>
                          <td className={`px-4 py-3 font-bold tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatCurrency(c.totalRevenue)}</td>
                          <td className="px-4 py-3">{formatShort(c.avgMonthly)}</td>
                          <td className="px-4 py-3">
                            {CustomerTrendButton(c)}
                          </td>
                          <td className="px-4 py-3 flex items-center gap-1.5 flex-wrap">
                            {statusBadge(c.status)}
                            {watchButton(c)}
                            {c.atRisk && (
                              <span title="ירידה 3 חודשים רצופים בהכנסה — כדאי ליצור קשר לפני שהלקוח נוטש לגמרי" className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${isDarkMode?'bg-orange-500/20 text-orange-300':'bg-orange-100 text-orange-700'}`}>
                                <TriangleAlert className="w-2.5 h-2.5"/>בסיכון
                              </span>
                            )}
                            {watchNote(c)}
                          </td>
                          {Object.keys(debtsById).length>0 && <td className="px-4 py-3">{debtCell(c)}</td>}
                          {Object.keys(healthById).length>0 && <td className="px-4 py-3">{healthCell(c)}</td>}
                          {hasCards && <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">{c.since ? isoToDisplay(c.since) : '—'}</td>}
                          {productData.length>0 && (
                            <td className="px-4 py-3">
                              {myProducts?.length>0 && (
                                <button onClick={()=>setExpandedCustomer(isOpen?null:c.name)} className={`p-1 rounded ${isDarkMode?'text-slate-400 hover:text-pink-400':'text-slate-500 hover:text-pink-600'}`}>
                                  <ChevronDown className={`w-4 h-4 transition-transform ${isOpen?'rotate-180':''}`}/>
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                        {isOpen && myProducts?.length>0 && (() => {
                          const myTotal = myProducts.reduce((s,p)=>s+p.revenue,0);
                          return (
                          <tr>
                            <td colSpan={hasCards?9:7} className={`px-4 py-3 ${isDarkMode?'bg-slate-900/40':'bg-slate-50'}`}>
                              <div className="flex items-center justify-between mb-1">
                                <p className={`text-xs font-bold ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מוצרים שנרכשו — {c.name} ({myProducts.length} מוצרים שונים)</p>
                                <p className={`text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>סה"כ {formatCurrency(myTotal)}</p>
                              </div>
                              <p className={`text-[10px] mb-2 ${isDarkMode?'text-slate-600':'text-slate-400'}`}>{priorityRange ? `מחשבוניות Priority ${isoToDisplay(priorityRange.from)}–${isoToDisplay(priorityRange.to)} — לא מסונן לפי טווח התאריכים` : 'על כל התקופה בקובץ — לא ניתן לסינון לפי תאריך'}</p>
                              <div className="overflow-x-auto max-h-64">
                                <table className="w-full text-xs text-right">
                                  <thead className={`${isDarkMode?'text-slate-500':'text-slate-400'}`}>
                                    <tr>
                                      {sortTh('custProducts','product','מוצר',{className:'px-2 py-1.5 font-medium'})}
                                      {sortTh('custProducts','sku','מק"ט',{className:'px-2 py-1.5 font-medium'})}
                                      {sortTh('custProducts','quantity','כמות',{className:'px-2 py-1.5 font-medium',firstDir:'desc'})}
                                      {sortTh('custProducts','revenue','הכנסה',{className:'px-2 py-1.5 font-medium',firstDir:'desc'})}
                                      {sortTh('custProducts','pct','% מהלקוח',{className:'px-2 py-1.5 font-medium',firstDir:'desc'})}
                                    </tr>
                                  </thead>
                                  <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-200'}`}>
                                    {sortRows('custProducts', myProducts, { pct: p => p.revenue }).map((p,i) => (
                                      <tr key={i}>
                                        <td className={`px-2 py-1.5 ${isDarkMode?'text-slate-200':'text-slate-700'}`}>{p.product}</td>
                                        <td className={`px-2 py-1.5 font-mono ${isDarkMode?'text-slate-500':'text-slate-400'}`}><SkuLink sku={p.sku}/></td>
                                        <td className={`px-2 py-1.5 ${isDarkMode?'text-slate-300':'text-slate-600'}`}>{p.quantity.toLocaleString()}</td>
                                        <td className={`px-2 py-1.5 font-bold ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatCurrency(p.revenue)}</td>
                                        <td className={`px-2 py-1.5 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{myTotal>0?((p.revenue/myTotal)*100).toFixed(1):'0'}%</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                          );
                        })()}
                      </React.Fragment>
                    );
                  })}
                  {filtered.length===0 && <tr><td colSpan={hasCards?9:7} className={`px-4 py-16 text-center text-sm ${isDarkMode?'text-slate-600':'text-slate-400'}`}>לא נמצאו לקוחות</td></tr>}
                </tbody>
              </table>
            </div>
            <div className={`px-5 py-3.5 border-t flex justify-between items-center text-xs ${isDarkMode?'bg-slate-900/30 border-slate-700 text-slate-500':'bg-slate-50 border-slate-100 text-slate-500'}`}>
              <span>מציג {filtered.length>0?(customerPage-1)*customerItemsPerPage+1:0}–{Math.min(customerPage*customerItemsPerPage,filtered.length)} מתוך {filtered.length.toLocaleString()}</span>
              <div className="flex items-center gap-2">
                <button onClick={()=>setCustomerPage(p=>Math.max(1,p-1))} disabled={customerPage===1} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronRight className="w-3.5 h-3.5"/></button>
                <span className="font-mono px-2">{customerPage}/{customerTotalPages}</span>
                <button onClick={()=>setCustomerPage(p=>Math.min(customerTotalPages,p+1))} disabled={customerPage===customerTotalPages} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronLeft className="w-3.5 h-3.5"/></button>
              </div>
            </div>
          </div>
        </>
      )}

      {topBlock}
      {crossBlock}
      {uploadCards}
    </div>
  );
};

// ─── OVERVIEW: the morning screen — how sales are going and what needs attention today ───
// Same numbers as the weekly email and the procurement page (buildDigest on the stored data).
const OVERVIEW_APP_KEYS = ['procurementStock','procurementSupplier','procurementCost','procurementCurrency','exchangeRates','openOrders','procShipSupplierMap',
  'procOutlierDecisions','procurementLeadTime','procLeadAddTransit','excludeCurrentMonth','procSkipStockoutMonths','procurementMinStock','procurementCostHistory',
  'procurementMOQ','procurementNames','prioritySyncAt','procAvgWindow','procMonthsToStock','procDefaultLeadTime','procOrderBlock','procShipPoLinks','procShipReceived','procShipDelivery','procShipExtraSups','procUsageMarks','procSubstitutes','procAlertSnooze','procOwnMadeAlertDays','procPackSize','procShipManual','procPoExclude','procPayTerms','procForecastLog','procBom','procSupInfo','custCreditLimits','custDebtNotes','custPayLog','todayDone','custPolicy','custWatch','custTagDefs'];
const readAppState = (keys) => { const o = {}; keys.forEach(k => { let v = null; try { v = localStorage.getItem(k); } catch { /* none */ } if (v == null) return; try { o[k] = JSON.parse(v); } catch { o[k] = v; } }); return o; };
const OverviewPage = ({ isDarkMode, setActiveTab, onOpenCustomers = null, onOpenProc, onOpenCustomer = null, onGo = null, salesLines = [], stoppedCount = 0, dueCount = 0 }) => {
  const [sets, setSets] = useState(null);
  const [openMove, setOpenMove] = useState(null);
  const [marksAt, setMarksAt] = useState(0); // bumps after a shipment is marked here → the digest re-reads the marks
  const markReceivedHere = (id) => {
    try { const m = JSON.parse(localStorage.getItem('procShipReceived') || '{}'); m[id] = new Date().toISOString().slice(0, 10); localStorage.setItem('procShipReceived', JSON.stringify(m)); } catch { /* best-effort */ }
    setMarksAt(Date.now());
  };
  useEffect(() => {
    let off = false;
    (async () => {
      const out = {};
      for (const k of ['procPurchaseLines','procShipments','stockHistory','procPoMeta','procItemsExtra','dashboardSalesData','custDebts']) { try { out[k] = await idbGet(k); } catch { out[k] = null; } }
      if (!off) setSets(out);
    })();
    return () => { off = true; };
  }, []);
  const sales = useMemo(() => salesOverview(salesLines), [salesLines]);
  const digest = useMemo(() => {
    if (!sets || !salesLines.length) return null;
    try { return buildDigest({ app: readAppState(OVERVIEW_APP_KEYS), sets: { ...sets, procSalesLines: salesLines } }); } catch (e) { console.error('overview', e); return null; }
  }, [sets, salesLines, marksAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // excess stock for the customer card ("what to offer him") — kept on this device only
  useEffect(() => { if (digest?.excessItems) { try { localStorage.setItem('procExcessSnapshot', JSON.stringify({ at: Date.now(), items: digest.excessItems })); } catch { /* best-effort */ } } }, [digest]);
  // "היום שלי": the tasks from the whole system; done / put off is shared (app_state todayDone)
  const [todayDone, setTodayDoneState] = useState(() => { try { return JSON.parse(localStorage.getItem('todayDone') || '{}') || {}; } catch { return {}; } });
  const setTaskDone = (key, days) => setTodayDoneState(prev => {
    const today = new Date().toISOString().slice(0, 10);
    const next = Object.fromEntries(Object.entries(prev).filter(([, v]) => !v.until || v.until > today)); // drop expired
    if (days === null) delete next[key];
    else next[key] = { until: days ? new Date(Date.now() + days * 86400000).toISOString().slice(0, 10) : null, at: new Date().toISOString() };
    try { localStorage.setItem('todayDone', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  const taskData = useMemo(() => buildTasks(digest, { done: todayDone }), [digest, todayDone]);
  const [taskFilter, setTaskFilter] = useState('all');
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [chartMode, setChartMode] = useState('month');
  const [trendTab, setTrendTab] = useState('cust');
  const clothingDue = useMemo(() => { try { return clothingDueCount(loadClothing()); } catch { return 0; } }, []);
  const gadishBring = useMemo(() => {
    try {
      const g = JSON.parse(localStorage.getItem(GADISH_KEY) || '{}') || {}; if (!Object.keys(g).length || !salesLines.length) return 0;
      const stock = JSON.parse(localStorage.getItem('procurementStock') || '{}') || {};
      return gadishBringList({ gadish: g, stock, avgDaily: avgDailyBySku(salesLines), days: Number(localStorage.getItem(GADISH_DAYS_KEY)) || 14 }).length;
    } catch { return 0; }
  }, [salesLines]);
  const countPending = useMemo(() => { try { return (JSON.parse(localStorage.getItem('stockCount') || '{}').items || []).filter(x => x.counted != null && x.sysAtCount != null && x.counted !== x.sysAtCount && !x.done).length; } catch { return 0; } }, []);
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500', strong = isDarkMode ? 'text-slate-100' : 'text-slate-800';
  const card = `rounded-2xl border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`;
  const vsLY = (cur, prev) => {
    if (!sales.hasLastYear || !prev) return null;
    const pct = (cur / prev - 1) * 100;
    return <span className={`text-xs font-bold ${pct >= 0 ? 'text-emerald-500' : 'text-red-500'}`} dir="ltr">{pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%</span>;
  };
  if (!salesLines.length) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Home className={`w-12 h-12 mb-3 ${isDarkMode ? 'text-slate-600' : 'text-slate-300'}`} />
        <h3 className={`text-xl font-bold ${strong}`}>ברוך הבא ל-BizData Pro</h3>
        <p className={`mt-2 max-w-sm ${muted}`}>סנכרן מ-Priority (מרכז הסנכרונים בתפריט) כדי לראות כאן את התמונה המלאה.</p>
      </div>
    );
  }
  const o = digest?.overview;
  const kpis = [
    ['החודש עד היום', formatShort(sales.mtd), vsLY(sales.mtd, sales.mtdLY), sales.hasLastYear ? `אשתקד באותם ימים ${formatShort(sales.mtdLY)}` : ''],
    ['מתחילת השנה', formatShort(sales.ytd), vsLY(sales.ytd, sales.ytdLY), sales.hasLastYear ? `אשתקד ${formatShort(sales.ytdLY)}` : ''],
    ['7 הימים האחרונים', formatShort(sales.week), vsLY(sales.week, sales.weekLY), sales.hasLastYear ? `אותו שבוע אשתקד ${formatShort(sales.weekLY)}` : ''],
    ['לקוחות שקנו החודש', sales.customersMonth.toLocaleString(), null, sales.newReliable ? `${sales.newCustomers} מהם חדשים` : ''],
  ];
  const actions = [
    { k: 'order', t: 'להזמין מספקים', v: o ? o.toOrder : '…', sub: o && o.toOrderValue ? `≈ ${formatShort(o.toOrderValue)}` : 'מוצרים', go: () => onOpenProc('schedule'), tone: o?.toOrder ? 'now' : 'ok' },
    { k: 'make', t: 'לייצור — דחוף', v: digest ? (digest.toMakeUrgent ?? digest.toMakeNow) : '…', sub: digest ? `נגמר בקרוב · מתוך ${digest.toMake} לייצר` : 'מוצרים', go: () => onOpenProc('suppliers'), tone: digest?.toMakeUrgent ? 'soon' : 'ok', hide: digest && !digest.toMake },
    { k: 'late', t: 'הזמנות רכש באיחור', v: digest ? digest.latePOLines : '…', sub: 'שורות', go: () => onOpenProc('orders'), tone: digest?.latePOLines ? 'soon' : 'ok' },
    { k: 'ship', t: 'משלוחים בדרך', v: o ? o.inTransitCount : '…', sub: o ? `${o.arrivingWeek} מגיעים השבוע${o.delayedCount ? ` · ${o.delayedCount} נדחו` : ''}` : '', go: () => onOpenProc('shipments'), tone: o?.delayedCount ? 'soon' : 'ok' },
    { k: 'truck', t: 'לתאם הובלה', v: o ? o.toBook : '…', sub: 'משלוחים בנמל בלי הובלה מתואמת', go: () => onOpenProc('shipments'), tone: 'soon', hide: !o || !o.toBook },
    { k: 'price', t: 'מחירים לבדיקה', v: o ? o.priceCheck : '…', sub: o ? `${o.priceHigh} במחיר גבוה` : '', go: () => onOpenProc('prices'), tone: o?.priceHigh ? 'soon' : 'ok' },
    { k: 'due', t: 'לקוחות שהגיע זמנם', v: dueCount, sub: 'עברו את הזמן הרגיל שלהם', go: () => onOpenCustomers ? onOpenCustomers('due') : setActiveTab('customers'), tone: dueCount ? 'soon' : 'ok' },
    { k: 'stop', t: 'לקוחות שהפסיקו', v: stoppedCount, sub: 'מוצר שהפסיקו לקנות', go: () => onOpenCustomers ? onOpenCustomers('stopped') : setActiveTab('customers'), tone: 'ok' },
    { k: 'gadish', t: `להביא מ${SECOND_WH}`, v: gadishBring, sub: `ב${MAIN_WH} נשאר מעט, ב${SECOND_WH} יש`, go: () => setActiveTab('warehouses'), tone: gadishBring ? 'soon' : 'ok', hide: !gadishBring },
    { k: 'clothing', t: 'סבב ביגוד', v: clothingDue, sub: 'עובדים שהגיע מועד הסבב שלהם', go: () => setActiveTab('clothing'), tone: clothingDue ? 'soon' : 'ok', hide: !clothingDue },
    { k: 'count', t: 'ספירות לעדכון', v: countPending, sub: 'הפרשים שעוד לא עודכנו ב-Priority', go: () => setActiveTab('stockcount'), tone: countPending ? 'soon' : 'ok', hide: !countPending },
  ].filter(a => !a.hide);
  const toneDot = { now: '#C8322B', soon: '#D9822B', ok: '#2E8B57' };
  const MONTHS_HE = ['ינו׳','פבר׳','מרץ','אפר׳','מאי','יוני','יולי','אוג׳','ספט׳','אוק׳','נוב׳','דצמ׳'];
  const year = new Date().getFullYear();
  const monthData = sales.months.map(m => ({ ...m, label: MONTHS_HE[m.m - 1] }));
  const weekData = sales.weeks.map(w => ({ ...w, label: `${w.w.slice(8, 10)}/${w.w.slice(5, 7)}` }));
  const axisColor = isDarkMode ? '#94a3b8' : '#64748b';
  const moverList = (hint, list, up) => ( // a tap on a row shows the calculation (phones have no hover)
    <div className="px-4 pb-4">
      <p className={`text-[11px] mb-2 ${muted}`}>{hint}</p>
      {!list?.length ? <p className={`text-xs ${muted}`}>{digest ? 'אין' : 'טוען…'}</p> : (
        <ul className="space-y-2">
          {list.map(x => {
            const note = moveNoteText(x);
            const usual = x.isNew ? 'חדש' : x.noPrev ? 'לא נמכר קודם' : x.prevQ;
            const how = x.isNew ? `${x.q} יח' ב-30 יום. המוצר במלאי פחות מחודש לפני כן — אין עם מה להשוות.`
              : `${x.q} יח' ב-30 הימים האחרונים, מול ממוצע של ${x.prevQ} לחודש ב-${x.prevDays} ימים שהמוצר היה במלאי לפני כן${x.prevOut ? ` (${x.prevOut} ימים שהיה חסר לא נספרו)` : ''}.`;
            return (
              <li key={x.k} className="text-sm" title={how}>
                <div role="button" tabIndex={0} aria-expanded={openMove === x.k} onClick={() => setOpenMove(openMove === x.k ? null : x.k)} onKeyDown={e => { if (e.key === 'Enter') setOpenMove(openMove === x.k ? null : x.k); }} className="flex items-center gap-2 cursor-pointer">
                  <span className={`flex-1 min-w-0 truncate ${strong}`}><SkuLink sku={x.k}>{x.name}</SkuLink></span>
                  <span className={`text-xs tabular-nums whitespace-nowrap ${muted}`}>{x.q} מול {usual}</span>
                  <span className={`text-xs font-bold w-14 text-left ${x.pct == null ? muted : up ? 'text-emerald-500' : 'text-red-500'}`} dir="ltr">{x.pct == null ? '—' : `${x.pct > 0 ? '+' : ''}${x.pct.toFixed(0)}%`}</span>
                </div>
                {note && <p className={`text-[11px] ${x.single ? 'text-amber-600' : muted}`}>{note}</p>}
                {openMove === x.k && <p className={`text-[11px] mt-0.5 ${muted}`}>{how}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
  // ── layout pieces ──
  const linkCls = `text-xs font-semibold ${isDarkMode ? 'text-blue-300 hover:text-blue-200' : 'text-blue-700 hover:text-blue-900'}`;
  const hover = isDarkMode ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50';
  const divide = isDarkMode ? 'divide-slate-700/60' : 'divide-slate-100';
  const Spark = ({ vals, color = '#2563eb' }) => {
    const v = (vals || []).filter(x => x != null); if (v.length < 3) return null;
    const max = Math.max(...v), min = Math.min(...v), W = 72, H = 22;
    const pts = v.map((x, i) => `${(W - (i / (v.length - 1)) * W).toFixed(1)},${(H - 2 - ((x - min) / (max - min || 1)) * (H - 4)).toFixed(1)}`).join(' ');
    return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="shrink-0"><polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>;
  };
  const CardHead = ({ title, hint, action }) => (
    <div className="px-4 pt-3.5 pb-2 flex items-baseline gap-2">
      <h2 className={`font-bold text-[15px] ${strong}`}>{title}</h2>
      {hint && <span className={`text-xs ${muted}`}>{hint}</span>}
      {action && <span className="mr-auto">{action}</span>}
    </div>
  );
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : 'ערב טוב';
  const todayTxt = new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
  const weekVals = sales.weeks.map(w => w.v).reverse(); // drawn right→left (RTL): newest on the left
  const monthVals = sales.months.filter(m => m.cur != null && m.cur > 0).map(m => m.cur).reverse();
  const sparks = [weekVals, monthVals, weekVals, null];

  // tasks: one list, by urgency
  const KIND = TASK_KINDS;
  const counts = {}; taskData.tasks.forEach(t => { counts[t.kind] = (counts[t.kind] || 0) + 1; });
  const taskList = taskData.tasks.filter(t => taskFilter === 'all' || t.kind === taskFilter);
  const nowTasks = taskList.filter(t => KIND[t.kind]?.tone === 'now'), laterTasks = taskList.filter(t => KIND[t.kind]?.tone !== 'now');
  const LIMIT = 7;
  const nowShown = showAllTasks ? nowTasks : nowTasks.slice(0, LIMIT);
  const laterShown = showAllTasks ? laterTasks : laterTasks.slice(0, Math.max(0, LIMIT - nowShown.length));
  const hiddenCount = taskList.length - nowShown.length - laterShown.length;
  const goTask = (t) => { if (t.go && onGo) onGo(t.go, t.view); else if (t.cust && onOpenCustomer) onOpenCustomer(t.cust); else if (t.view) onOpenProc(t.view); else if (t.tab) setActiveTab(t.tab); };
  // counts that are not tasks of their own → a row of shortcuts under the list (only what isn't zero)
  const shortcuts = actions.filter(a => ['truck', 'price', 'due', 'stop', 'gadish', 'clothing', 'count'].includes(a.k) && typeof a.v === 'number' && a.v > 0);
  const taskRow = (t) => (
    <li key={t.key} className={`group px-4 py-2.5 flex items-center gap-3 ${hover}`}>
      <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: toneDot[KIND[t.kind]?.tone || 'ok'] }} />
      <button type="button" onClick={() => goTask(t)} title={t.hint || ''} className="flex-1 min-w-0 text-right">
        <span className={`block text-sm font-semibold truncate ${strong}`}>{t.title}</span>
        <span className={`block text-xs truncate ${muted}`}><span className="font-semibold">{KIND[t.kind]?.label}</span>{t.sub ? ` · ${t.sub}` : ''}</span>
      </button>
      {t.value > 0 && <span className={`text-sm font-bold tabular-nums shrink-0 ${strong}`}>{formatShort(t.value)}</span>}
      <div className="flex gap-1 shrink-0">
        <button type="button" onClick={() => setTaskDone(t.key, 14)} title="סמן שטופל — יורד מהרשימה ל-14 יום; אם המצב לא השתנה עד אז, יחזור" aria-label={`טופל: ${t.title}`} className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center ${isDarkMode ? 'border-slate-600 text-emerald-300 hover:bg-emerald-500/10' : 'border-slate-200 text-emerald-700 hover:bg-emerald-50'}`}><Check className="w-4 h-4" /></button>
        <select aria-label={`דחה: ${t.title}`} title="דחה" value="" onChange={e => { if (e.target.value) setTaskDone(t.key, Number(e.target.value)); }} style={isDarkMode ? { background: '#0f172a', color: '#f1f5f9' } : {}}
          className={`h-8 w-[4.25rem] px-1 rounded-lg text-xs border ${isDarkMode ? 'border-slate-600' : 'border-slate-200 bg-white text-slate-600'}`}>
          <option value="">דחה</option><option value="1">למחר</option><option value="3">3 ימים</option><option value="7">שבוע</option><option value="30">חודש</option>
        </select>
      </div>
    </li>
  );
  const groupHead = (t, n) => <li className={`px-4 pt-3 pb-1 text-[11px] font-bold tracking-wide ${muted}`}>{t} · {n}</li>;

  // money: the next 3 months of committed money + the 6-month totals
  const money = digest?.debts && digest.cashOut ? (() => {
    const now = new Date(), months = [];
    for (let i = 0; i < 6; i++) { const dt = new Date(now.getFullYear(), now.getMonth() + i, 1); months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`); }
    const inM = Object.fromEntries((digest.debts.cashIn || []).map(x => [x.m, x.value])), outM = Object.fromEntries(digest.cashOut.map(x => [x.m, x.value]));
    const rows = months.map(m => ({ m, in: inM[m] || 0, out: outM[m] || 0 }));
    return { rows: rows.slice(0, 3), max: Math.max(1, ...rows.slice(0, 3).map(r => Math.max(r.in, r.out))), tin: rows.reduce((a, r) => a + r.in, 0), tout: rows.reduce((a, r) => a + r.out, 0) };
  })() : null;
  const nextShips = (o?.inTransit || []).slice().sort((a, b) => (a.arr || '9').localeCompare(b.arr || '9')).slice(0, 3);
  const stockTiles = [
    ['שווי המלאי', o ? formatShort(o.stockValue) : '…', 'לפי מחיר קנייה', () => onOpenProc('products')],
    ['ימי מלאי', o?.daysOfInventory != null ? `${o.daysOfInventory}` : '—', 'בקצב הנוכחי', () => onOpenProc('products')],
    ['עודף', o ? formatShort(o.excessValue) : '…', 'מעבר לצורך', () => onOpenProc('excess')],
    ['תקוע', o ? formatShort(o.deadValue) : '…', o ? `${o.deadCount} פריטים, 90 יום` : '', () => onOpenProc('dead')],
  ];
  const seg = (opts, val, set, label) => (
    <div role="tablist" aria-label={label} className={`inline-flex p-0.5 rounded-lg ${isDarkMode ? 'bg-slate-900' : 'bg-slate-100'}`}>
      {opts.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={val === k} onClick={() => set(k)} className={`px-2.5 py-1 rounded-md text-xs font-semibold ${val === k ? (isDarkMode ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : muted}`}>{l}</button>)}
    </div>
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className={`text-xl font-bold ${strong}`}>{hello}</h1>
        <span className={`text-sm ${muted}`}>{todayTxt}{sales.lastDate ? ` · מכירות עד ${isoToDisplay(sales.lastDate)}` : ''}</span>
      </header>

      <section aria-label="מכירות" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map(([t, v, chg, sub], i) => (
          <div key={t} className={`${card} px-4 py-3`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className={`text-xs ${muted}`}>{t}</p>
                <p className={`text-2xl font-bold tabular-nums leading-tight mt-0.5 ${strong}`}>{v}</p>
              </div>
              <span className="hidden sm:block pt-1"><Spark vals={sparks[i]} color={i === 1 ? '#7c3aed' : '#2563eb'} /></span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-snug">{chg}<span className={muted}>{sub}</span></p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <section aria-label="היום שלי" className={`${card} overflow-hidden lg:col-span-2`}>
          <CardHead title="היום שלי" hint={digest ? `${taskData.tasks.length} משימות${taskData.hidden ? ` · ${taskData.hidden} טופלו / נדחו` : ''}` : 'טוען…'}
            action={Object.keys(counts).length > 1 && (
              <select aria-label="סינון משימות" value={taskFilter} onChange={e => setTaskFilter(e.target.value)} style={isDarkMode ? { background: '#0f172a', color: '#f1f5f9' } : {}}
                className={`text-xs rounded-lg border px-2 py-1 ${isDarkMode ? 'border-slate-600' : 'border-slate-200 bg-white text-slate-600'}`}>
                <option value="all">כל הסוגים ({taskData.tasks.length})</option>
                {Object.keys(KIND).filter(k => counts[k]).map(k => <option key={k} value={k}>{KIND[k].label} ({counts[k]})</option>)}
              </select>
            )} />
          {!digest ? <p className={`px-4 pb-5 text-sm ${muted}`}>טוען את המשימות…</p>
            : !taskList.length ? <p className={`px-4 pb-5 text-sm ${muted}`}>אין משימות פתוחות 🎉</p> : (
              <ul className={`divide-y ${divide}`}>
                {nowShown.length > 0 && groupHead('עכשיו', nowTasks.length)}
                {nowShown.map(taskRow)}
                {laterShown.length > 0 && groupHead('השבוע', laterTasks.length)}
                {laterShown.map(taskRow)}
              </ul>
            )}
          {(hiddenCount > 0 || showAllTasks) && taskList.length > LIMIT && <button type="button" onClick={() => setShowAllTasks(v => !v)} className={`w-full py-2.5 text-xs font-semibold border-t ${isDarkMode ? 'border-slate-700 text-blue-300' : 'border-slate-100 text-blue-700'}`}>{showAllTasks ? 'הצג פחות' : `הצג עוד ${hiddenCount}`}</button>}
          {shortcuts.length > 0 && (
            <div className={`px-4 py-2.5 border-t flex flex-wrap gap-1.5 ${isDarkMode ? 'border-slate-700 bg-slate-900/30' : 'border-slate-100 bg-slate-50/60'}`}>
              {shortcuts.map(a => (
                <button key={a.k} type="button" onClick={a.go} title={a.sub} className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${isDarkMode ? 'border-slate-600 text-slate-300 hover:bg-slate-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: toneDot[a.tone] }} />{a.t} <b className={`tabular-nums ${strong}`}>{a.v.toLocaleString()}</b>
                </button>
              ))}
            </div>
          )}
          {taskData.hidden > 0 && <button type="button" onClick={() => { if (window.confirm('להחזיר לרשימה את כל המשימות שסומנו "טופל" או נדחו?')) { Object.keys(todayDone).forEach(k => setTaskDone(k, null)); } }} className={`w-full py-1.5 text-[11px] border-t ${isDarkMode ? 'border-slate-700' : 'border-slate-100'} ${muted} hover:underline`}>החזר משימות שטופלו / נדחו ({taskData.hidden})</button>}
        </section>

        <div className="space-y-4">
          {money && (
            <section aria-label="כסף" className={card}>
              <CardHead title="כסף" hint="שכבר מחויב" action={<button type="button" onClick={() => setActiveTab('debts')} className={linkCls}>חובות ←</button>} />
              <div className="px-4 space-y-2">
                {money.rows.map(r => (
                  <div key={r.m} className="grid grid-cols-[3rem_1fr_4.5rem] items-center gap-2 text-xs">
                    <span className={muted}>{MONTHS_HE[Number(r.m.slice(5)) - 1]}</span>
                    <div className="space-y-0.5">
                      <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${Math.max(2, r.in / money.max * 100)}%` }} title={`נכנס ${formatCurrency(r.in)}`} />
                      <div className="h-2 rounded-full bg-orange-400" style={{ width: `${Math.max(2, r.out / money.max * 100)}%` }} title={`יוצא ${formatCurrency(r.out)}`} />
                    </div>
                    <span className={`text-left tabular-nums font-bold ${r.in - r.out >= 0 ? (isDarkMode ? 'text-emerald-300' : 'text-emerald-700') : 'text-red-500'}`} dir="ltr">{r.in - r.out >= 0 ? '+' : ''}{formatShort(r.in - r.out)}</span>
                  </div>
                ))}
              </div>
              <div className={`mt-3 grid grid-cols-3 border-t text-center ${isDarkMode ? 'border-slate-700 divide-slate-700' : 'border-slate-100 divide-slate-100'} divide-x divide-x-reverse`}>
                {[['נכנס · 6 ח׳', money.tin, 'text-emerald-600'], ['יוצא · 6 ח׳', money.tout, 'text-orange-500'], ['חוב באיחור', digest.debts.overdue || 0, 'text-red-500']].map(([l, v, c]) => (
                  <div key={l} className="py-2.5 px-1"><p className={`text-[10px] ${muted}`}>{l}</p><p className={`text-sm font-bold tabular-nums ${c}`}>{formatShort(v)}</p></div>
                ))}
              </div>
            </section>
          )}

          {o?.inTransitCount > 0 && (
            <section aria-label="משלוחים" className={card}>
              <CardHead title="משלוחים בדרך" hint={String(o.inTransitCount)} action={<button type="button" onClick={() => onOpenProc('shipments')} className={linkCls}>לכל המשלוחים ←</button>} />
              <div className="px-4 grid grid-cols-3 gap-2 text-center">
                {[['מגיעים השבוע', o.arrivingWeek, ''], ['בנמל', o.atPort || 0, o.toBook ? `${o.toBook} לתאם הובלה` : ''], ['נדחו', o.delayedCount || 0, '']].map(([l, v, s2]) => (
                  <button key={l} type="button" onClick={() => onOpenProc('shipments')} className={`rounded-xl py-2 ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'} ${hover}`}>
                    <p className={`text-lg font-bold tabular-nums ${l === 'נדחו' && v ? 'text-orange-500' : strong}`}>{v}</p>
                    <p className={`text-[10px] leading-tight ${muted}`}>{l}</p>
                    {s2 && <p className="text-[10px] leading-tight font-semibold text-orange-600">{s2}</p>}
                  </button>
                ))}
              </div>
              {nextShips.length > 0 && (
                <ul className={`mt-2 divide-y border-t ${divide} ${isDarkMode ? 'border-slate-700' : 'border-slate-100'}`}>
                  {nextShips.map(x => (
                    <li key={x.id} className="px-4 py-2 flex items-center gap-2 text-xs">
                      <span className={`flex-1 min-w-0 truncate font-semibold ${strong}`}>{x.sups?.length ? x.sups.join(', ') : (x.sup || (x.src === 'manual' ? (x.ref || 'ללא ספק') : '') || x.cont || '—')}</span>
                      <span className={`tabular-nums ${x.thisWeek ? 'font-bold text-blue-600' : muted}`}>{x.arr ? isoToDisplay(x.arr) : x.stage}</span>
                      {x.stageIdx === 2 && <button type="button" onClick={() => markReceivedHere(x.id)} className={`px-2 py-1 rounded-lg border font-semibold ${isDarkMode ? 'border-emerald-500/40 text-emerald-300' : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'}`}>הגיע</button>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section aria-label="מלאי" className={card}>
            <CardHead title="מלאי" action={<button type="button" onClick={() => onOpenProc('products')} className={linkCls}>לרכש ←</button>} />
            <div className={`grid grid-cols-2 border-t ${isDarkMode ? 'border-slate-700' : 'border-slate-100'}`}>
              {stockTiles.map(([t, v, sub, go], i) => (
                <button key={t} type="button" onClick={go} className={`px-4 py-3 text-right ${hover} ${i % 2 === 0 ? (isDarkMode ? 'border-l border-slate-700' : 'border-l border-slate-100') : ''} ${i < 2 ? (isDarkMode ? 'border-b border-slate-700' : 'border-b border-slate-100') : ''}`}>
                  <span className={`block text-[11px] ${muted}`}>{t}</span>
                  <span className={`block text-lg font-bold tabular-nums ${strong}`}>{v}</span>
                  <span className={`block text-[10px] ${muted}`}>{sub}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <section aria-label="גרף מכירות" className={`${card} lg:col-span-2`}>
          <CardHead title="מכירות" hint={chartMode === 'month' ? `${year}${sales.hasLastYear ? ` מול ${year - 1}` : ''}` : '12 השבועות האחרונים · האחרון חלקי'}
            action={seg([['month', 'חודשי'], ['week', 'שבועי']], chartMode, setChartMode, 'תצוגת גרף')} />
          <div style={{ height: 240 }} dir="ltr" className="px-2 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'month' ? (
                <ComposedChart data={monthData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#eef2f7'} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} reversed axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: axisColor }} width={48} tickFormatter={v => formatShort(v)} orientation="right" axisLine={false} tickLine={false} />
                  <RechartsTooltip formatter={(v, n) => [formatCurrency(v), n === 'cur' ? String(year) : String(year - 1)]} />
                  {sales.hasLastYear && <Bar dataKey="prev" fill={isDarkMode ? '#475569' : '#dbe3ee'} radius={[3, 3, 0, 0]} isAnimationActive={false} />}
                  <Bar dataKey="cur" fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </ComposedChart>
              ) : (
                <ComposedChart data={weekData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#eef2f7'} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} reversed axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: axisColor }} width={48} tickFormatter={v => formatShort(v)} orientation="right" axisLine={false} tickLine={false} />
                  <RechartsTooltip formatter={v => [formatCurrency(v), 'מכירות']} labelFormatter={l => `שבוע מ-${l}`} />
                  <Bar dataKey="v" fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
          {chartMode === 'month' && sales.hasLastYear && <p className={`px-4 pb-3 text-[11px] ${muted}`}><span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-600 align-middle" /> {year} · <span className={`inline-block w-2.5 h-2.5 rounded-sm align-middle ${isDarkMode ? 'bg-slate-600' : 'bg-slate-300'}`} /> {year - 1}</p>}
        </section>

        <section aria-label="מגמות" className={card}>
          <CardHead title="30 הימים האחרונים" />
          <div className="px-4 pb-2">{seg([['cust', 'לקוחות מובילים'], ['up', 'בעלייה'], ['down', 'בירידה']], trendTab, setTrendTab, 'מגמות')}</div>
          {trendTab === 'cust' ? (
            <ul className="px-4 pb-4 space-y-1.5">
              {sales.topCustomers.slice(0, 7).map((c, i) => (
                <li key={c.c + i} className="flex items-center gap-2 text-sm">
                  <span className={`w-4 text-xs tabular-nums ${muted}`}>{i + 1}</span>
                  {onOpenCustomer && c.cid ? <button type="button" onClick={() => onOpenCustomer(String(c.cid))} className={`flex-1 min-w-0 truncate text-right hover:underline ${strong}`} title={c.c}>{c.c}</button>
                    : <span className={`flex-1 min-w-0 truncate ${strong}`} title={c.c}>{c.c}</span>}
                  <span className={`text-xs font-bold tabular-nums ${strong}`}>{formatShort(c.v)}</span>
                </li>
              ))}
            </ul>
          ) : moverList(trendTab === 'up' ? 'נמכר ב-30 הימים האחרונים מול הממוצע החודשי הרגיל שלו בשנה שלפני (בלי ימים שהיה חסר). לחיצה על שורה מציגה את החישוב.' : 'אותו חישוב. מוצר שהיה חסר במלאי שבוע או יותר החודש לא מופיע כאן — זה חוסר, לא ירידה בביקוש.', (trendTab === 'up' ? digest?.productsUp : digest?.productsDown)?.slice(0, 6), trendTab === 'up')}
        </section>
      </div>
    </div>
  );
};

// Empty State
// "Sync from Priority" call-to-action used on the sales and customers tabs.
const PrioritySyncBar = ({ isDarkMode, range, lastSyncAt, onSync, what }) => (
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

const EmptyState = ({ isDarkMode, activeTab, onSync, onOpenFiles }) => (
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
const Autocomplete = ({ options, value, onChange, placeholder, icon: Icon, multiple=false, maxSelections=Infinity, isDarkMode }) => {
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
const AIModal = ({ isOpen, onClose, loading, report, isDarkMode }) => {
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
const packText = (p, qty) => {
  if (!(p?.packSize > 1) || !(qty > 0)) return '';
  const n = qty / p.packSize, unit = p.packUnit && !/^יח/.test(p.packUnit) ? p.packUnit : 'חב׳';
  return `= ${Number.isInteger(Math.round(n * 1000) / 1000) ? Math.round(n) : n.toFixed(1)} ${unit} של ${p.packSize}`;
};

// ── A SKU anywhere on the site opens the product card (the procurement drawer, over the current page) ──
const ProductCardCtx = React.createContext(null);
const SkuLink = ({ sku, children, className = '', title }) => {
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
const curSym = (c) => { const t = String(c || '').trim(); return !t || /ש"?ח|ILS|NIS|₪/i.test(t) ? '₪' : t === 'דולר' ? '$' : t; };
const fmtPrice = (v, c) => v == null ? '—' : `${curSym(c)}${Number(v).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;
const ItemPricesPanel = ({ sku, unitCost, isDarkMode, buyers = null }) => {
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
const ChatSkus = ({ text }) => {
  const ctx = React.useContext(ProductCardCtx);
  if (!ctx) return text;
  // a known SKU in the answer ("WOLF 600 (959008206)", "מק״ט 959008206") → a link to its card
  const parts = String(text).split(/([A-Za-z0-9][A-Za-z0-9.\-_/]{2,})/g);
  return parts.map((t, i) => (i % 2 && ctx.isSku(t)) ? <SkuLink key={i} sku={t} className="font-mono"/> : <React.Fragment key={i}>{t}</React.Fragment>);
};
const ChatInline = ({ text }) => String(text).split(/(\*\*[^*]+\*\*)/g).map((t, i) => /^\*\*[^*]+\*\*$/.test(t) ? <b key={i}><ChatSkus text={t.slice(2, -2)}/></b> : <ChatSkus key={i} text={t}/>);
const ChatText = ({ text }) => {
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
const CHAT_EXAMPLES = ['מה קנה הלקוח הכי גדול שלנו השנה?', 'אילו מוצרים ירדו הכי הרבה ברבעון האחרון לעומת הקודם?', 'מה צריך להזמין עכשיו מבנינקה?', 'אילו משלוחים בדרך ומתי הם מגיעים?'];
const ChatWindow = ({ isOpen, onClose, onSend, messages, thinking, status = '', isDarkMode }) => {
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
const SupNames = ({ names }) => names.map((n, i) => <React.Fragment key={n}>{i > 0 && <span className="mx-1.5 opacity-50">·</span>}<bdi>{n}</bdi></React.Fragment>);
// "חסר" — a value the forwarder's file (or the person) hasn't given yet.
const Missing = () => <span className="text-orange-600 font-semibold">חסר</span>;
// After the port: the person marks that the container is available for pickup, then that trucking is booked
// (type: מכולנוע / רגילה, pickup date, free note). Saved per shipment (procShipDelivery).
// Payment terms per supplier, for the cash-flow forecast (saved on the server). Priority's terms are the default.
const PayTermsEditor = ({ open, onToggle, suppliers = [], payTerms = {}, supInfo = {}, onChange, isDarkMode }) => {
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
const ManualShipmentForm = ({ initial = null, suppliers = [], isDarkMode, onSave, onCancel }) => {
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
const ShipDeliveryPanel = ({ s, onChange, isDarkMode }) => {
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
const InactiveBadge = ({ isDarkMode }) => (
  <span className={`mr-2 inline-block align-middle text-[10px] font-medium px-1.5 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-200 text-slate-500'}`}>לא פעיל</span>
);
const SortIcon = ({ colKey, sortConfig }) => {
  if (sortConfig.key !== colKey) return <ArrowDown className="w-3 h-3 opacity-20 inline ml-1"/>;
  return sortConfig.direction === 'asc' ? <ArrowDown className="w-3 h-3 inline ml-1 text-blue-500 rotate-180"/> : <ArrowDown className="w-3 h-3 inline ml-1 text-blue-500"/>;
};


// ─── Click-to-sort for any table ───────────────────────────────────
// One hook per page; every table on it gets an id. Click a header: sort up,
// click again: down, third click: back to the table's own default order.
// Values are compared smartly — numbers as numbers, dates (dd/mm/yyyy,
// yyyy-mm-dd, mm-yy) as dates, text in Hebrew order — and empty cells always
// go to the bottom.
const sortKeyOf = (v) => {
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
const compareSortKeys = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return a.localeCompare(b, 'he', { numeric: true, sensitivity: 'base' });
};
const useTableSort = () => {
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
const downloadXls = (sheetName, bodyHtml, fileName) => {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${sheetName}</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml></head><body>${bodyHtml}</body></html>`;
  const blob = new Blob(['﻿'+html], { type:'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.style.display='none'; a.href=url; a.setAttribute('download', fileName);
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
};
const escHtml = (s) => String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// ─── PURCHASING FILES: sales lines, supplier invoice lines, forwarder report ───
// Each Priority report / forwarder file has its own header row (the forwarder
// file has a 5-line title block above it), so every parser first finds the row
// that holds the expected column names instead of assuming row 1.
const readSheetAsRows = (file) => new Promise((resolve, reject) => {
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
const useIsNarrow = () => {
  const q = '(max-width: 639px)';
  const [n, setN] = useState(() => { try { return window.matchMedia(q).matches; } catch { return false; } });
  useEffect(() => {
    let m; try { m = window.matchMedia(q); } catch { return undefined; }
    const on = () => setN(m.matches); m.addEventListener?.('change', on); return () => m.removeEventListener?.('change', on);
  }, []);
  return n;
};

// ─── Container tracking links (free): the carrier is known from the container's 4-letter owner code ───
const CARRIERS = [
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
const genericTrackUrl = (n) => `https://www.searates.com/container/tracking/?number=${n}`;
const containerLinks = (contText) => {
  const nums = [...new Set((String(contText||'').toUpperCase().match(/[A-Z]{4}\s?\d{7}/g) || []).map(x => x.replace(/\s/g,'')))];
  return nums.map(n => {
    const c = CARRIERS.find(([, codes]) => codes.includes(n.slice(0,4)));
    return { n, carrier: c ? c[0] : null, url: c && c[2] ? c[2](n) : genericTrackUrl(n) };
  });
};

// ─── Substitutes in the product card: "replaced by" / "replaces" / "equal to" another product ───
const SubstitutePanel = ({ p, subs, setSub, productsAll, stockMap, isDarkMode, onOpen }) => {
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
const NAV_SHORT = { hygiene:'ניקיון', overview:'סקירה', sales:'מכירות', customers:'לקוחות', products:'מוצרים', procurement:'רכש', warehouses:'מחסנים', stockcount:'ספירה', yearcount:'ספירה שנתית', summary:'רווח והפסד', clothing:'ביגוד' };
const NavPinsEditor = ({ items, pins, onSave, onReset, onClose, isDarkMode }) => {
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

const ProcurementPage = ({ onCatalog = null, onOpenCustomer = null, customerCards = {}, onOpenWarehouses = null, sharedSalesLines = null, cardRequest = null, isVisible = true, onShowPage = null, requestedFocus = null, requestedView = null, onRequestedViewHandled, onOpenSyncCenter, onSalesLinesChange, onCustomersChange, salesData: salesDataRaw, suppliersData = [], onOpenSupplierAnalytics, isDarkMode, apiKey, costMap, setCostMap, currencyMap, setCurrencyMap, exchangeRates, jumpTo, onJumpToSales, excludeCurrentMonth, otherSources = [] }) => {
  const [stockMap, setStockMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementStock')||'{}'); } catch { return {}; } });
  // SKU → product name, captured from the inventory file. Needed so items
  // that are in stock but never appear in sales can still be shown by name
  // in the dead-stock report (before this, they didn't exist anywhere).
  const [nameMap, setNameMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementNames')||'{}'); } catch { return {}; } });
  // SKU → [{d:'yyyy-mm-dd', c:cost, cur}] — a new entry is appended whenever an
  // inventory import brings a different purchase price than the last one seen.
  const [costHistory, setCostHistory] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementCostHistory')||'{}'); } catch { return {}; } });
  // Log of orders that were received — the only way to measure how long a
  // supplier REALLY takes vs. the lead time configured for it.
  const [receiptLog, setReceiptLog] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementReceiptLog')||'[]'); } catch { return []; } });
  const saveReceiptLog = (log) => {
    const trimmed = log.slice(-2000);
    setReceiptLog(trimmed);
    try { localStorage.setItem('procurementReceiptLog', JSON.stringify(trimmed)); } catch { /* best-effort */ }
  };

  // ── Purchasing files (sales lines, supplier invoice lines, forwarder report) ──
  // Big datasets live in IndexedDB; a small summary of each file lives in localStorage.
  // All stored invoice lines (incl. value-only lines, x:1); procurement looks only at product lines.
  const [salesLinesRaw, setSalesLinesAll] = useState([]); // as stored; salesLinesAll (below) has the item-card names
  // Item-card extras from Priority: family, own production, average cost, list price, last sale / purchase
  const [itemsExtra, setItemsExtra] = useState({});
  const [familyFilter, setFamilyFilter] = useState('');
  const [outlierOnly, setOutlierOnly] = useState(false);
  const [noCostOnly, setNoCostOnly] = useState(false);
  const [subOnly, setSubOnly] = useState(false); // products that have a substitute // products with no purchase price (from the head chip)
  // Daily stock snapshots written by the nightly server sync ({ days:[{ d, s:{sku:qty} }] })
  const [stockHistory, setStockHistory] = useState({ days: [] });
  // Months a product was out of stock don't count as "low demand" in its average (on by default).
  const [skipStockoutMonths, setSkipStockoutMonths] = useState(() => { try { return localStorage.getItem('procSkipStockoutMonths') !== '0'; } catch { return true; } });
  const setSalesLines = (arr) => { setSalesLinesAll(arr); onSalesLinesChange?.(arr); };
  // Product names from the Priority item cards (the invoice-line text can carry a note — kept as l.ln)
  const salesLinesAll = useMemo(() => applyCardNames(salesLinesRaw, nameMap, itemsExtra), [salesLinesRaw, nameMap, itemsExtra]);
  const salesLines = useMemo(() => salesLinesAll.filter(l => !l.x), [salesLinesAll]);
  const [purchaseLinesRaw, setPurchaseLines] = useState([]);
  const purchaseLines = useMemo(() => applyCardNames(purchaseLinesRaw, nameMap, itemsExtra), [purchaseLinesRaw, nameMap, itemsExtra]);
  const [shipments, setShipments] = useState([]);
  const [filesMeta, setFilesMeta] = useState(() => { try { return JSON.parse(localStorage.getItem('procFilesMeta')||'{}'); } catch { return {}; } });
  const [fileBusy, setFileBusy] = useState(null);   // slot key being loaded
  const [fileMsg, setFileMsg] = useState(null);     // {slot, kind:'ok'|'error', text}
  // Shipment → POs it carries, as the person set it ({ shipId: [poNumber, …] }).
  // Shipments the person marked as received: { shipmentId: ISO date } (saved to the server like every setting).
  const [shipReceived, setShipReceived] = useState(() => { try { return JSON.parse(localStorage.getItem('procShipReceived')||'{}'); } catch { return {}; } });
  const markShipReceived = (id, on) => setShipReceived(prev => {
    const next = { ...prev }; if (on) next[id] = new Date().toISOString().slice(0,10); else delete next[id];
    try { localStorage.setItem('procShipReceived', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  // Trucking after the port, marked by hand: { shipmentId: { avail, booked, type, pickup, note } } (saved to the server).
  const [shipDelivery, setShipDelivery] = useState(() => { try { return JSON.parse(localStorage.getItem('procShipDelivery')||'{}'); } catch { return {}; } });
  const setDelivery = (id, patch) => setShipDelivery(prev => {
    const cur = { ...(prev[id] || {}), ...patch };
    Object.keys(cur).forEach(k => { if (cur[k] === '' || cur[k] === false || cur[k] == null) delete cur[k]; });
    const next = { ...prev }; if (Object.keys(cur).length) next[id] = cur; else delete next[id];
    try { localStorage.setItem('procShipDelivery', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  // More than one Priority supplier in a container (same group, e.g. Beninca + HiMotion + SEAV + MyOne):
  // { byShip: { shipId: [names] }, byFwd: { forwarder supplier name: [names] } } — byFwd is the default for that name.
  const [shipExtraSup, setShipExtraSup] = useState(() => { try { return JSON.parse(localStorage.getItem('procShipExtraSups')||'{}'); } catch { return {}; } });
  const saveShipExtra = (next) => { setShipExtraSup(next); try { localStorage.setItem('procShipExtraSups', JSON.stringify(next)); } catch { /* best-effort */ } };
  const setShipExtraFor = (s, list) => saveShipExtra({ ...shipExtraSup, byShip: { ...(shipExtraSup.byShip || {}), [s.id]: list } });
  const makeShipExtraDefault = (s, list) => {
    const byShip = { ...(shipExtraSup.byShip || {}) };
    shipments.forEach(x => { if (x.sup === s.sup) delete byShip[x.id]; }); // every shipment of this forwarder name follows the default
    saveShipExtra({ byShip, byFwd: { ...(shipExtraSup.byFwd || {}), [s.sup]: list } });
  };
  const [shipFilter, setShipFilter] = useState('active');
  // Shipments entered by hand (air / courier) — saved on the server; each change goes into its history.
  const [shipManual, setShipManualState] = useState(() => { try { const v = JSON.parse(localStorage.getItem('procShipManual')||'[]'); return Array.isArray(v) ? v : []; } catch { return []; } });
  const [shipForm, setShipForm] = useState(null); // null | 'new' | shipment id
  const [myEmail, setMyEmail] = useState('');
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setMyEmail(data?.user?.email || '')).catch(() => {}); }, []);
  const saveShipManual = (next) => { setShipManualState(next); try { localStorage.setItem('procShipManual', JSON.stringify(next)); } catch { /* best-effort */ } };
  const upsertShipManual = (f) => {
    const now = new Date().toISOString(), today = now.slice(0, 10), by = (myEmail || '').split('@')[0];
    const clean = { ...f, pcs: f.pcs === '' ? null : Number(f.pcs) || null, kg: f.kg === '' ? null : Number(f.kg) || null, track: String(f.track || '').trim() };
    const old = f.id ? shipManual.find(x => x.id === f.id) : null;
    if (!old) {
      saveShipManual([{ ...clean, id: `M-${Date.now().toString(36)}`, created: today, updated: now, by, history: [{ at: now, by, what: 'נוסף' }] }, ...shipManual]);
      return;
    }
    const what = [];
    const stepName = (id) => MANUAL_SHIP_STEPS.find(x => x.id === id)?.label || id;
    if (old.status !== clean.status) what.push(`שלב: ${stepName(clean.status)}`);
    if (old.arr !== clean.arr) what.push(`הגעה משוערת: ${isoToDisplay(old.arr) || '—'} ← ${isoToDisplay(clean.arr) || '—'}`);
    if (old.track !== clean.track) what.push(`מספר מעקב: ${clean.track || '—'}`);
    ['sup', 'from', 'dep', 'pcs', 'kg', 'note', 'carrier', 'kind'].forEach(k => { if ((old[k] ?? '') !== (clean[k] ?? '')) what.push(k === 'sup' ? `ספק: ${clean.sup}` : k === 'note' ? 'הערה עודכנה' : k === 'dep' ? `יצא: ${isoToDisplay(clean.dep)}` : 'פרטים עודכנו'); });
    const change = old.arr && clean.arr && old.arr !== clean.arr ? { from: old.arr, to: clean.arr, at: today } : (old.change || null);
    saveShipManual(shipManual.map(x => x.id === f.id ? { ...x, ...clean, change, updated: now, history: [...(x.history || []), ...(what.length ? [{ at: now, by, what: [...new Set(what)].join(' · ') }] : [])].slice(-60) } : x));
  };
  const setShipManualStatus = (id, status) => { const m = shipManual.find(x => x.id === id); if (m) upsertShipManual({ ...m, status }); };
  const deleteShipManual = (id) => saveShipManual(shipManual.filter(x => x.id !== id));
  const [shipPoManual, setShipPoManual] = useState(() => { try { return JSON.parse(localStorage.getItem('procShipPoLinks')||'{}'); } catch { return {}; } });
  const saveShipPo = (next) => { setShipPoManual(next); try { localStorage.setItem('procShipPoLinks', JSON.stringify(next)); } catch { /* best-effort */ } };
  const [shipSupOverride, setShipSupOverride] = useState(() => { try { return JSON.parse(localStorage.getItem('procShipSupplierMap')||'{}'); } catch { return {}; } });
  // What is no longer ordered: suppliers being phased out, products marked 'stop' (never again) or 'keep'
  // (still ordered from a supplier that is being phased out). Saved on the server → the email and alerts follow it.
  const [orderBlock, setOrderBlockState] = useState(() => { try { const v = JSON.parse(localStorage.getItem('procOrderBlock')||'{}'); return { suppliers: v.suppliers||{}, products: v.products||{} }; } catch { return { suppliers:{}, products:{} }; } });
  // "Don't remind me" for the morning email: { sku: { until:'YYYY-MM-DD' } | { untilStock:true, stock } } (saved to the server)
  // pack size set by hand per SKU (bought in packs, sold by the unit) — { sku: n }; 1 = "not a pack" (overrides Priority)
  const [packOverride, setPackOverrideState] = useState(() => { try { return JSON.parse(localStorage.getItem('procPackSize')||'{}') || {}; } catch { return {}; } });
  const setPackSize = (sku, n) => setPackOverrideState(prev => { const next = { ...prev }; if (n == null || n === '') delete next[sku]; else next[sku] = Number(n); try { localStorage.setItem('procPackSize', JSON.stringify(next)); } catch { /* best-effort */ } return next; });
  // substitutes: { secondarySku: { to: primarySku, type: 'replace' | 'equal' } } — the primary is the one ordered
  const [substitutes, setSubstitutesState] = useState(() => { try { return JSON.parse(localStorage.getItem('procSubstitutes')||'{}') || {}; } catch { return {}; } });
  const setSubstitute = (sku, val) => setSubstitutesState(prev => {
    const next = { ...prev }; if (val) next[sku] = { ...val, at: new Date().toISOString().slice(0,10) }; else delete next[sku];
    // one link per product: a product that becomes primary can't stay someone's secondary, and vice versa
    if (val) { delete next[val.to]; Object.keys(next).forEach(k => { if (next[k].to === sku) delete next[k]; }); }
    try { localStorage.setItem('procSubstitutes', JSON.stringify(next)); } catch { /* best-effort */ }
    try { window.dispatchEvent(new Event('bizdata:substitutes')); } catch { /* none */ }
    return next;
  });
  // products the person marked as used in production: their plan follows what leaves the stock
  const [usageMarks, setUsageMarksState] = useState(() => { try { return JSON.parse(localStorage.getItem('procUsageMarks')||'{}') || {}; } catch { return {}; } });
  const setUsageMark = (sku, on) => setUsageMarksState(prev => {
    const next = { ...prev }; if (on) next[sku] = new Date().toISOString().slice(0,10); else delete next[sku];
    try { localStorage.setItem('procUsageMarks', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  const [alertSnooze, setAlertSnoozeState] = useState(() => { try { return JSON.parse(localStorage.getItem('procAlertSnooze')||'{}') || {}; } catch { return {}; } });
  const setAlertSnooze = (sku, val) => setAlertSnoozeState(prev => {
    const next = { ...prev }; if (val) next[sku] = { ...val, at: new Date().toISOString().slice(0,10) }; else delete next[sku];
    try { localStorage.setItem('procAlertSnooze', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  const saveOrderBlock = (next) => { setOrderBlockState(next); try { localStorage.setItem('procOrderBlock', JSON.stringify(next)); } catch { /* kept on screen */ } };
  const setSupplierPhasing = (name, on) => { const sup = { ...orderBlock.suppliers }; if (on) sup[name] = 'phasing'; else delete sup[name]; saveOrderBlock({ ...orderBlock, suppliers: sup }); };
  const setProductMark = (sku, mark) => { const pr = { ...orderBlock.products }; if (mark) pr[sku] = mark; else delete pr[sku]; saveOrderBlock({ ...orderBlock, products: pr }); };
  const setProductMarks = (skus, mark) => { const pr = { ...orderBlock.products }; skus.forEach(k => { if (mark) pr[k] = mark; else delete pr[k]; }); saveOrderBlock({ ...orderBlock, products: pr }); };
  // Order quantities the user typed (SKU → qty), kept until the PO shows up in Priority's open-orders file.
  const [draftQty, setDraftQty] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementDraftQty')||'{}'); } catch { return {}; } });
  const saveDraft = (next) => { setDraftQty(next); try { localStorage.setItem('procurementDraftQty', JSON.stringify(next)); } catch { /* best-effort */ } };
  // Switching view / supplier re-renders a big page — as a transition, the tap answers at once and the
  // heavy render can be interrupted (scrolling and taps stay responsive meanwhile); a thin bar shows it is working.
  const [viewPending, startViewTransition] = useTransition();
  const [vendor, setVendorNow] = useState(null);       // supplier page open (name) or null = supplier list
  const setVendor = useCallback((v) => startViewTransition(() => setVendorNow(v)), []);
  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorItemSearch, setVendorItemSearch] = useState(''); // products inside the open supplier
  const [copiedVendor, setCopiedVendor] = useState(null);
  const sharedSalesLinesRef = useRef(sharedSalesLines); sharedSalesLinesRef.current = sharedSalesLines;
  // App finished loading the lines after this page mounted (or a sync elsewhere changed them): take them
  useEffect(() => { if (Array.isArray(sharedSalesLines) && sharedSalesLines.length && sharedSalesLines !== salesLinesRaw) setSalesLinesAll(sharedSalesLines); }, [sharedSalesLines]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // the invoice lines are already in memory (App loaded them at start) — read them again only if not
        const hasShared = Array.isArray(sharedSalesLinesRef.current) && sharedSalesLinesRef.current.length > 0;
        const [a, b, c, x, h] = await Promise.all([hasShared ? sharedSalesLinesRef.current : idbGet('procSalesLines'), idbGet('procPurchaseLines'), idbGet('procShipments'), idbGet('procItemsExtra'), idbGet('stockHistory')]);
        if (cancelled) return;
        if (h && Array.isArray(h.days)) setStockHistory(h);
        if (x && typeof x === 'object') setItemsExtra(x);
        if (Array.isArray(a)) setSalesLinesAll(a);
        if (Array.isArray(b)) setPurchaseLines(b);
        if (Array.isArray(c)) setShipments(c);
      } catch { /* IndexedDB unavailable — the slots simply show "not loaded" */ }
    })();
    return () => { cancelled = true; };
  }, []);
  const saveFileMeta = (slot, meta) => {
    setFilesMeta(prev => {
      const next = { ...prev, [slot]: { ...meta, at: Date.now() } };
      try { localStorage.setItem('procFilesMeta', JSON.stringify(next)); } catch { /* best-effort */ }
      return next;
    });
  };
  const SLOT_TITLES = { salesLines:'שורות חשבוניות מכירה', purchaseLines:'שורות חשבוניות ספק', shipments:'דוח משלוחים מהמשלח', openOrders:'הזמנות רכש פתוחות', inventory:'יתרות מלאי', masterCard:'כרטיס פריט' };
  // opts.mergeFrom ('YYYY-MM-DD'): incremental Priority pull — keep stored lines before that date, replace the rest.
  const handleProcFile = async (e, slot, opts = {}) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    setFileBusy(slot); setFileMsg(null);
    try {
      const rows = await readSheetAsRows(file);
      const detected = detectProcFileType(rows);
      if (detected && detected !== slot) {
        setFileMsg({ slot, kind:'error', text:`זה נראה כמו קובץ "${SLOT_TITLES[detected]||detected}", לא "${SLOT_TITLES[slot]}". העלה אותו במשבצת המתאימה.` });
        return;
      }
      if (slot === 'salesLines') {
        let parsed = parseSalesLines(rows);
        if (!parsed) throw new Error('לא נמצאו עמודות תאריך / שם לקוח / מק"ט / כמות בקובץ.');
        if (opts.mergeFrom) parsed = mergeLinesSince(salesLinesRaw, parsed, opts.mergeFrom);
        if (!parsed.length) throw new Error('לא נמצאו שורות מכירה.');
        await idbSet('procSalesLines', parsed);
        setSalesLines(parsed);
        saveFileMeta(slot, { name:file.name, rows:parsed.length, from:parsed[parsed.length-1].d, to:parsed[0].d });
        setFileMsg({ slot, kind:'ok', text:`נטענו ${parsed.length.toLocaleString()} שורות מכירה (${isoToDisplay(parsed[parsed.length-1].d)}–${isoToDisplay(parsed[0].d)})` });
      } else if (slot === 'purchaseLines') {
        let parsed = parsePurchaseLines(rows);
        if (!parsed) throw new Error('לא נמצאו עמודות תאריך / שם ספק / מק"ט / כמות בקובץ.');
        if (opts.mergeFrom) parsed = mergeLinesSince(purchaseLines, parsed, opts.mergeFrom);
        if (!parsed.length) throw new Error('לא נמצאו שורות קנייה.');
        await idbSet('procPurchaseLines', parsed);
        setPurchaseLines(parsed);
        saveFileMeta(slot, { name:file.name, rows:parsed.length, from:parsed[parsed.length-1].d, to:parsed[0].d });
        setFileMsg({ slot, kind:'ok', text:`נטענו ${parsed.length.toLocaleString()} שורות קנייה מ-${new Set(parsed.map(x=>x.s)).size} ספקים` });
      } else if (slot === 'shipments') {
        const parsed = parseShipments(rows);
        if (!parsed) throw new Error('לא נמצאו העמודות Supplier Name / Arrival Date בקובץ.');
        const today = new Date().toISOString().slice(0,10);
        const m = mergeShipmentFile(shipments, parsed, today);
        const merged = m.merged;
        await idbSet('procShipments', merged);
        setShipments(merged);
        saveFileMeta(slot, { name:file.name, rows:merged.length });
        setFileMsg({ slot, kind:'ok', text:`נטענו ${m.fresh} משלוחים מהקובץ${m.changed?` · ${m.changed} שינו תאריך הגעה`:''}${m.kept?` · ${m.kept} שכבר לא בדוח נשמרו`:''}` });
        // a pushed-back arrival date → let the server email an alert (after the file reached the server)
        if (m.delayed) {
          flushAll().then(() => supabase.functions.invoke('priority-sync', { body: { action: 'alerts' } })).catch(() => { /* alerts are best-effort */ });
        }
      }
    } catch (err) {
      setFileMsg({ slot, kind:'error', text: err.message || 'טעינת הקובץ נכשלה.' });
    } finally { setFileBusy(null); }
  };

  // Monthly sales the page works from: months covered by the sales-lines file
  // come from the lines (exact, incl. zero-priced kit components and returns);
  // older months still come from the monthly file loaded in "מכירות".
  // ── Stock history (last 12 months): real nightly snapshots, estimated before them ──
  const stockWindow = useMemo(() => { const to = new Date().toISOString().slice(0,10); return { from: new Date(Date.now() - 364*DAY_MS).toISOString().slice(0,10), to }; }, []);
  const stockTl = useMemo(() => {
    const skus = [...new Set(salesLines.filter(l => l.d >= stockWindow.from).map(l => l.k))].filter(k => k && (stockMap[k] != null));
    return stockTimelines({ stockHistory, currentStock: stockMap, salesLines, purchaseLines, skus, fromIso: stockWindow.from, toIso: stockWindow.to, startBy: productStartDates({ itemsExtra, purchaseLines }) });
  }, [stockHistory, stockMap, salesLines, purchaseLines, stockWindow, itemsExtra]);
  const stockouts = useMemo(() => stockoutSummary(stockTl), [stockTl]);
  const firstSnapshot = stockHistory.days?.length ? stockHistory.days.map(d => d.d).sort()[0] : null;
  // ── Purchase prices over time (supplier invoices) ──
  // Inactive products (status on the Priority item card): hidden from every list, shown only when searched
  const inactiveSet = useMemo(() => inactiveSkusOf(itemsExtra), [itemsExtra]);
  const inactiveStock = useMemo(() => inactiveWithStock(itemsExtra, { exchangeRates }), [itemsExtra, exchangeRates]);
  const priceHist = useMemo(() => purchasePriceHistory(inactiveSet.size ? purchaseLines.filter(l => !inactiveSet.has(l.k)) : purchaseLines), [purchaseLines, inactiveSet]);
  const invoicePriceUps = useMemo(() => priceIncreases(priceHist, { sinceIso: new Date(Date.now() - 120*DAY_MS).toISOString().slice(0,10) }), [priceHist]);
  const supIndex = useMemo(() => supplierPriceIndex(priceHist), [priceHist]);

  // ── Unusually large deals: detected per product; YOU decide per deal whether the
  // forecast treats it as "large but normal" (cap) or keeps it as is. Undecided = kept.
  const [outlierDecisions, setOutlierDecisions] = useState(() => { try { return JSON.parse(localStorage.getItem('procOutlierDecisions')||'{}'); } catch { return {}; } });
  const decideOutlier = (id, val) => {
    setOutlierDecisions(prev => {
      const next = { ...prev }; if (val == null) delete next[id]; else next[id] = val;
      try { localStorage.setItem('procOutlierDecisions', JSON.stringify(next)); } catch { /* best-effort */ }
      return next;
    });
  };
  const outliers = useMemo(() => detectOutliers(salesLines, { sinceIso: new Date(Date.now() - 365*DAY_MS).toISOString().slice(0,10) }), [salesLines]);
  const salesLinesForPlan = useMemo(() => {
    const caps = {};
    Object.values(outliers).forEach(o => o.lines.forEach(l => { if (outlierDecisions[l.id] === 'cap') caps[l.id] = l.cap; }));
    if (!Object.keys(caps).length) return salesLines;
    return salesLines.map(l => { const c = caps[saleLineId(l)]; return c != null ? { ...l, q: c } : l; });
  }, [salesLines, outliers, outlierDecisions]);
  const salesData = useMemo(() => mergeLinesIntoMonthly(salesDataRaw, salesLinesForPlan), [salesDataRaw, salesLinesForPlan]);

  // Per-SKU indexes for the product drawer and supplier figures
  const linesBySku = useMemo(() => { const m = {}; salesLines.forEach(l => { (m[l.k] ||= []).push(l); }); return m; }, [salesLines]);
  const purchBySku = useMemo(() => { const m = {}; purchaseLines.forEach(l => { if (!l.junk) (m[l.k] ||= []).push(l); }); return m; }, [purchaseLines]);
  // Supplier per SKU from the most recent purchase (fallback when the item card has none)
  const lastSupBySku = useMemo(() => { const m = {}; purchaseLines.forEach(l => { if (!l.junk && !m[l.k]) m[l.k] = l; }); return m; }, [purchaseLines]);
  // Supplier-level figures from supplier invoices
  const purchBySupplier = useMemo(() => {
    const out = {};
    const cutoff = new Date(Date.now() - 365*DAY_MS).toISOString().slice(0,10);
    const leadSeen = new Set();
    purchaseLines.forEach(l => {
      const s = out[l.s] ||= { spend12:0, lastInv:'', lastPo:'', lastPoDate:'', leadSum:0, leadN:0, curCount:{}, lines:0 };
      if (l.d >= cutoff) s.spend12 += l.tot * (l.rate || 1);
      if (l.d > s.lastInv) s.lastInv = l.d;
      if (l.pod && l.pod > s.lastPoDate) { s.lastPoDate = l.pod; s.lastPo = l.po; }
      s.curCount[l.cur] = (s.curCount[l.cur]||0) + 1; s.lines++;
      const lk = l.po + '|' + l.inv;
      if (l.pod && l.po && !leadSeen.has(lk)) { leadSeen.add(lk); const days = daysBetween(l.pod, l.d); if (days >= 0 && days < 400) { s.leadSum += days; s.leadN++; } }
    });
    Object.values(out).forEach(s => {
      s.avgLeadDays = s.leadN ? Math.round(s.leadSum / s.leadN) : null;
      s.mainCur = Object.entries(s.curCount).sort((a,b)=>b[1]-a[1])[0]?.[0] || 'ILS';
    });
    return out;
  }, [purchaseLines]);
  const [minStockMap, setMinStockMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementMinStock')||'{}'); } catch { return {}; } });
  const [supplierMap, setSupplierMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementSupplier')||'{}'); } catch { return {}; } });
  const [moqMap, setMoqMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementMOQ')||'{}'); } catch { return {}; } });
  // Lead time per SUPPLIER (months) — overrides the global slider for that supplier's
  // products. Keyed by supplier name since lead time is fundamentally a shipping-route
  // property, not a per-product one (a supplier in China ships everything slowly).
  const [leadTimeMap, setLeadTimeMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementLeadTime')||'{}'); } catch { return {}; } });
  const [colWidths, setColWidths] = useState(() => {
    try { return { ...PROC_COL_DEFAULTS, ...JSON.parse(localStorage.getItem('procurementColWidths')||'{}') }; }
    catch { return { ...PROC_COL_DEFAULTS }; }
  });
  useEffect(() => { localStorage.setItem('procurementColWidths', JSON.stringify(colWidths)); }, [colWidths]);
  const resizeRef = useRef(null); // {key, startX, startWidth, liveWidth}
  const handleColResizeMove = useCallback((e) => {
    const r = resizeRef.current; if (!r) return;
    // RTL layout: dragging the handle left (clientX decreasing) widens the column
    // to its left, since the column's right edge stays anchored.
    const delta = r.startX - e.clientX;
    const min = PROC_COL_MIN[r.key]||50;
    const newWidth = Math.max(min, r.startWidth + delta);
    r.liveWidth = newWidth;
    // Mutate the DOM directly while dragging — updating React state on every
    // mousemove would re-render every row in every visible table (main +
    // every expanded supplier table) on every pixel of movement, which is
    // what made resizing feel sluggish on large product lists.
    document.querySelectorAll(`col[data-colkey="${r.key}"]`).forEach(col => { col.style.width = newWidth+'px'; });
    document.querySelectorAll(`th[data-colkey="${r.key}"]`).forEach(th => { th.style.width = newWidth+'px'; th.style.maxWidth = newWidth+'px'; });
    document.querySelectorAll(`table[data-proctable]`).forEach(t => {
      const total = PROC_COL_KEYS.reduce((s,k)=> s + (k===r.key ? newWidth : (parseFloat(t.querySelector(`col[data-colkey="${k}"]`)?.style.width)||PROC_COL_DEFAULTS[k])), 0);
      t.style.width = total+'px';
    });
  }, []);
  const handleColResizeEnd = useCallback(() => {
    const r = resizeRef.current;
    // Commit the final width to React state once — this is the only re-render
    // the whole resize gesture triggers, keeping everything else in sync
    // (other tables that weren't visible/mounted during the drag, persistence, etc).
    if (r && r.liveWidth != null) {
      setColWidths(prev => ({ ...prev, [r.key]: r.liveWidth }));
    }
    resizeRef.current = null;
    document.removeEventListener('mousemove', handleColResizeMove);
    document.removeEventListener('mouseup', handleColResizeEnd);
  }, [handleColResizeMove]);
  const handleColResizeStart = useCallback((key, e) => {
    e.preventDefault(); e.stopPropagation();
    resizeRef.current = { key, startX: e.clientX, startWidth: colWidths[key]||PROC_COL_DEFAULTS[key]||100, liveWidth: null };
    document.addEventListener('mousemove', handleColResizeMove);
    document.addEventListener('mouseup', handleColResizeEnd);
  }, [colWidths, handleColResizeMove, handleColResizeEnd]);
  // Double-click a column's resize handle: shrink it to just fit its longest value.
  const autoFitProcColumn = useCallback((key, items) => {
    const font = '13px system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
    const values = [PROC_COL_LABELS[key], ...items.map(p=>getProcColValue(key,p))];
    const maxTextWidth = values.reduce((m,v)=>Math.max(m, measureTextWidth(v, font)), 0);
    const padding = PROC_COL_EXTRA_PADDING[key]||30;
    const min = PROC_COL_MIN[key]||50;
    setColWidths(prev => ({ ...prev, [key]: Math.max(min, Math.ceil(maxTextWidth + padding)) }));
  }, []);
  // Planning settings are remembered (and shared with the server, so the weekly email uses the same ones).
  const [monthsToStock, setMonthsToStockState] = useState((() => { try { const v = Number(localStorage.getItem('procMonthsToStock')); return Number.isFinite(v) && localStorage.getItem('procMonthsToStock') !== null ? v : 2; } catch { return 2; } })());
  const [leadTime, setLeadTimeState] = useState((() => { try { const v = Number(localStorage.getItem('procDefaultLeadTime')); return Number.isFinite(v) && localStorage.getItem('procDefaultLeadTime') !== null ? v : 1; } catch { return 1; } })());
  const setMonthsToStock = (v) => { setMonthsToStockState(v); try { localStorage.setItem('procMonthsToStock', String(v)); } catch { /* not remembered */ } };
  const setLeadTime = (v) => { setLeadTimeState(v); try { localStorage.setItem('procDefaultLeadTime', String(v)); } catch { /* not remembered */ } };
  const [abcFilter, setAbcFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all'); // 'all'|'critical'|'low'|'ok'|'unknown'
  // Set by the action cards at the top: 'all' | 'order' | 'late'
  const [actionFilter, setActionFilter] = useState('all');
  // Product whose details drawer is open (by key), or null
  const [drawerKey, setDrawerKey] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview');
  useEffect(() => { if (!drawerKey) setDrawerTab('overview'); }, [drawerKey]);
  // Planning settings panel (uploads + parameters) — collapsed by default once
  // inventory files exist, so the page opens on "what to do", not on setup.
  const [settingsOpen, setSettingsOpen] = useState(() => { try { if (window.matchMedia?.('(max-width: 639px)').matches || localStorage.getItem('prioritySyncAt')) return false; const sl = JSON.parse(localStorage.getItem('procurementInvSlots')||'null'); return !(sl && (sl.product || sl.masterCard)); } catch { return true; } });
  const [searchTerm, setSearchTerm] = useState('');
  // Arrived here via a "jump to procurement" link from the Sales tab — drop the
  // product name straight into this page's own search box.
  // From the global search / the sales tab: go straight to the product — the products list, no filters
  // hiding it, and its card opened when the name or SKU matches exactly (see jumpPending below).
  const [jumpPending, setJumpPending] = useState(null);
  useEffect(() => {
    if (jumpTo?.vendor) { setViewMode('suppliers'); setVendor(jumpTo.vendor); setVendorItemSearch(''); setDrawerKey(null); return; }
    if (!jumpTo?.term) return;
    setViewMode('products'); setVendor(null);
    setAbcFilter('all'); setRiskFilter('all'); setActionFilter('all'); setFamilyFilter(''); setOutlierOnly(false);
    setSearchTerm(jumpTo.term); setJumpPending(jumpTo.term);
  }, [jumpTo]); // eslint-disable-line react-hooks/exhaustive-deps
  // Default: most urgent first, then by order value — "what do I do first".
  const [sortConfig, setSortConfig] = useState({ key:'statusRank', direction:'asc' });
  const [editingStock, setEditingStock] = useState(null);
  const [editingMOQ, setEditingMOQ] = useState(null);
  const [editingPack, setEditingPack] = useState(null);
  const [retSort, setRetSort] = useState('qty'); // supplier page: most returned products — by units / rate / ₪
  const [editingLeadTime, setEditingLeadTime] = useState(null); // supplier name being edited
  const [invLoading, setInvLoading] = useState(false);
  const [invUploadError, setInvUploadError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [invFileName, setInvFileName] = useState(() => localStorage.getItem('inventoryFileName')||'');
  // Two independent, optional upload slots — mirrors the "לקוחות" tab UX: each
  // slot shows its own filename/stats when filled, or an upload prompt when
  // empty, so it's obvious at a glance which of the two expected files is
  // still missing. Both slots feed into the SAME shared maps (stockMap, costMap,
  // etc.) since both file types carry the same per-item columns — the split is
  // purely about which file the person needs to go find, not about the data model.
  const [invSlots, setInvSlots] = useState(() => {
    try { return JSON.parse(localStorage.getItem('procurementInvSlots')||'null') || { product:null, masterCard:null }; }
    catch { return { product:null, masterCard:null }; }
  });
  const [importBanner, setImportBanner] = useState(null); // {count, skipped}
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [deadStockDays, setDeadStockDaysState] = useState((() => { try { const v = Number(localStorage.getItem('procDeadStockDays')); return Number.isFinite(v) && localStorage.getItem('procDeadStockDays') !== null ? v : 90; } catch { return 90; } })());
  const setDeadStockDays = (v) => { setDeadStockDaysState(v); try { localStorage.setItem('procDeadStockDays', String(v)); } catch { /* not remembered */ } };
  const [avgWindowMonths, setAvgWindowMonthsState] = useState((() => { try { const v = Number(localStorage.getItem('procAvgWindow')); return Number.isFinite(v) && localStorage.getItem('procAvgWindow') !== null ? v : 12; } catch { return 12; } })()); // lookback window for the averages (0 = all)
  const setAvgWindowMonths = (v) => { setAvgWindowMonthsState(v); try { localStorage.setItem('procAvgWindow', String(v)); } catch { /* not remembered */ } };
  // Free period comparison — same concept as the one in "מכירות", but scoped
  // here to inform purchasing decisions: did demand for products actually
  // shift between two custom periods, beyond what the fixed trend window shows.
  const [showProcCompare, setShowProcCompare] = useState(false);
  const procAvailableMonths = useMemo(() => [...new Set(salesData.map(d=>d.date).filter(Boolean))].sort((a,b)=>getDateVal(a)-getDateVal(b)), [salesData]);
  const [procPeriodA, setProcPeriodA] = useState({ start:'', end:'' });
  const [procPeriodB, setProcPeriodB] = useState({ start:'', end:'' });
  useEffect(() => {
    if (!showProcCompare || !procAvailableMonths.length || procPeriodA.start) return;
    const end = procAvailableMonths[procAvailableMonths.length-1];
    const aStart = procAvailableMonths[Math.max(0, procAvailableMonths.length-3)];
    const bEnd = procAvailableMonths[Math.max(0, procAvailableMonths.length-4)] || procAvailableMonths[0];
    const bStart = procAvailableMonths[Math.max(0, procAvailableMonths.length-6)];
    setProcPeriodA({ start:aStart, end });
    setProcPeriodB({ start:bStart, end:bEnd });
  }, [showProcCompare, procAvailableMonths]);
  const procCompareStats = useMemo(() => {
    if (!showProcCompare || !procPeriodA.start || !procPeriodB.start) return null;
    const calc = (period) => {
      const startVal = getDateVal(period.start), endVal = getDateVal(period.end||period.start);
      const rows = salesData.filter(d => { const v=getDateVal(d.date); return v>=startVal && v<=endVal; });
      const revenue = rows.reduce((a,c)=>a+(c.total||0),0);
      const qty = rows.reduce((a,c)=>a+(c.quantity||0),0);
      const byProduct = {};
      rows.forEach(r => { const n=r.description; if(!n) return; byProduct[n]=(byProduct[n]||0)+(r.quantity||0); });
      const top = Object.entries(byProduct).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,qty])=>({name,qty}));
      return { revenue, qty, top };
    };
    const a = calc(procPeriodA), b = calc(procPeriodB);
    const qtyDelta = b.qty>0 ? ((a.qty-b.qty)/b.qty*100) : (a.qty>0?100:0);
    return { a, b, qtyDelta };
  }, [showProcCompare, procPeriodA, procPeriodB, salesData]);
  const [whatIfMultiplier, setWhatIfMultiplier] = useState(1.2); // +20% default
  const [whatIfActive, setWhatIfActive] = useState(false);
  const [openOrders, setOpenOrders] = useState(() => {
    try { return JSON.parse(localStorage.getItem('openOrders')||'[]'); } catch { return []; }
  });
  const [ordersFileName, setOrdersFileName] = useState(() => localStorage.getItem('ordersFileName')||'');
  const [ordersSortConfig] = useState({ key:null, direction:'asc' }); // default order; header clicks sort via useTableSort
  const { sortRows, sortTh, sortHead, setSort, sortState } = useTableSort();

  // ── Currency-aware open orders ──────────────────────────────────
  // parsePriorityOrders never captured a currency (Priority's "שווי יתרה"
  // column is just a number, in whatever currency that supplier bills in),
  // so this table was always showing "₪" on foreign-supplier orders no
  // matter what. Currency is resolved the same way as the main products
  // table — via currencyMap, matched by SKU/product name — which also means
  // it now benefits from the per-supplier currency override in the
  // "ספקים" view. valueILS is null (not silently 1:1) when the currency is
  // foreign and no exchange rate is set in Settings.
  const knownSuppliers = useMemo(() => {
    const set = new Set();
    purchaseLines.forEach(l => set.add(l.s));
    Object.values(supplierMap).forEach(s => s && set.add(s));
    openOrders.forEach(o => o.supplier && set.add(o.supplier));
    return [...set].sort((a,b)=>a.localeCompare(b,'he'));
  }, [purchaseLines, supplierMap, openOrders]);
  const todayIso = new Date().toISOString().slice(0,10);
  const shipmentsEnriched = useMemo(() => withShipMarks([...shipments, ...manualToShipments(shipManual, todayIso)], shipReceived, shipDelivery).map(s => {
    const override = shipSupOverride[s.sup];
    const matched = override === '' ? null : (override ?? matchShipSupplier(s.sup, knownSuppliers));
    const stage = shipmentStage(s, todayIso);
    const delayDays = s.change ? Math.round(daysBetween(s.change.from, s.change.to)) : 0;
    const daysToArrival = s.arr ? Math.round(daysBetween(todayIso, s.arr)) : null;
    return withShipSups({ ...s, matched, manual: override !== undefined, stage, delayDays, daysToArrival, late: manualLate(s, todayIso) }, shipExtraSup);
  // received last (newest first); the rest by arrival date, nearest first, no date at the bottom
  }).sort((a,b) => (a.stage.idx===3) - (b.stage.idx===3) || (a.stage.idx===3 ? (b.received||'').localeCompare(a.received||'') : (a.arr||'9999').localeCompare(b.arr||'9999'))), [shipments, shipManual, shipReceived, shipDelivery, shipExtraSup, shipSupOverride, knownSuppliers, todayIso]);

  // ── Supplier lead time from real orders (PO sent → supplier invoice) ──
  const [poMeta, setPoMeta] = useState({});
  useEffect(() => { idbGet('procPoMeta').then(v => { if (v && typeof v === 'object') setPoMeta(v); }).catch(() => {}); }, []);
  // Per supplier: add the forwarder's transit time (departure → arrival) on top — for importers whose invoice comes with the shipment.
  const [leadAddTransit, setLeadAddTransit] = useState(() => { try { return JSON.parse(localStorage.getItem('procLeadAddTransit')||'{}'); } catch { return {}; } });
  const toggleLeadTransit = (sup) => { const n = { ...leadAddTransit }; if (n[sup]) delete n[sup]; else n[sup] = true; setLeadAddTransit(n); try { localStorage.setItem('procLeadAddTransit', JSON.stringify(n)); } catch { /* best-effort */ } };
  const transitBySupplier = useMemo(() => {
    const m = {}; shipments.forEach(s => {
      const sup = shipSupOverride[s.sup] === '' ? null : (shipSupOverride[s.sup] ?? matchShipSupplier(s.sup, knownSuppliers));
      if (sup && s.dep && s.arr) { const d = daysBetween(s.dep, s.arr); if (d > 0 && d < 120) (m[sup] ||= []).push(d); }
    }); return m;
  }, [shipments, shipSupOverride, knownSuppliers]);
  const leadStats = useMemo(() => supplierLeadTimes({ purchaseLines, poMeta, transitBySupplier,
    sinceIso: new Date(Date.now() - 540*DAY_MS).toISOString().slice(0,10) }), [purchaseLines, poMeta, transitBySupplier]);
  // Which lead time a supplier gets: your manual setting first, then the computed one (3+ deliveries), then the global slider.
  const importSuppliers = useMemo(() => importSuppliersOf(purchaseLines), [purchaseLines]);
  const leadFor = useMemo(() => makeLeadFor({ leadStats, leadTimeMap, leadAddTransit, leadTime, importSuppliers }), [leadStats, leadTimeMap, leadAddTransit, leadTime, importSuppliers]);
  // open POs; one without a delivery date in Priority gets an estimate (sent + the supplier's lead time)
  // shipments ↔ POs (from the raw open orders): a PO on a shipment takes the shipment's arrival date
  const shipLinks = useMemo(() => linkShipmentsToPOs({ shipments: shipmentsEnriched, orders: openOrders, manual: shipPoManual }), [shipmentsEnriched, openOrders, shipPoManual]);
  // read from Priority by the weekly sync (read only): kits' bill of materials, and per supplier: payment terms,
  // minimum quantities and the supplier's own part numbers
  const procBom = useMemo(() => { try { return JSON.parse(localStorage.getItem('procBom')||'null')?.kits || {}; } catch { return {}; } }, []);
  const supInfo = useMemo(() => { try { return JSON.parse(localStorage.getItem('procSupInfo')||'null') || {}; } catch { return {}; } }, []);
  // open PO lines the person said are not really coming ({ lineKey: date }) — not counted as "on the way"
  const [poExclude, setPoExcludeState] = useState(() => { try { return JSON.parse(localStorage.getItem('procPoExclude')||'{}') || {}; } catch { return {}; } });
  const togglePoExclude = (key, on) => setPoExcludeState(prev => { const next = { ...prev }; if (on) next[key] = new Date().toISOString().slice(0,10); else delete next[key]; try { localStorage.setItem('procPoExclude', JSON.stringify(next)); } catch { /* best-effort */ } return next; });
  const ordersEnriched = useMemo(() => enrichOrders({ openOrders, currencyMap, exchangeRates, costMap, leadFor, shipByPo: shipLinks.shipByPo, exclude: poExclude, inactiveSkus: inactiveSet }), [openOrders, currencyMap, exchangeRates, costMap, leadFor, shipLinks, poExclude, inactiveSet]);
  const overdueOrders = useMemo(() => ordersEnriched.filter(o=>o.isOverdue), [ordersEnriched]);
  const [showOverdueOnly, setShowOverdueOnly] = useState(false);
  // one thing asked for from another screen (the overview's tasks): a shipment, a supplier's orders, one PO line
  const [procFocus, setProcFocus] = useState(null);
  // Per product: how much of what's "on the way" is actually late.
  const overdueByProduct = useMemo(() => overdueByProductOf(ordersEnriched), [ordersEnriched]);
  const ordersBlockedCurrencies = useMemo(() => [...new Set(ordersEnriched.filter(o=>o.costCurrencyBlocked).map(o=>o.costCurrencyBlocked))], [ordersEnriched]);

  // ── Cash flow forecast — buckets open orders by expected delivery month ──
  // Uses valueILS (above) so mixed-currency open orders don't get summed as
  // if they were all ₪.
  const parseOrderDate = parseFlexDate;
  // Payment terms per supplier (the person's setting; else Priority's supplier card, e.g. "ש120")
  const [payTerms, setPayTermsState] = useState(() => { try { return JSON.parse(localStorage.getItem('procPayTerms')||'{}') || {}; } catch { return {}; } });
  const setPayTerm = (sup, t) => setPayTermsState(prev => { const next = { ...prev }; if (t) next[sup] = t; else delete next[sup]; try { localStorage.setItem('procPayTerms', JSON.stringify(next)); } catch { /* best-effort */ } return next; });
  const [cfMode, setCfMode] = useState(() => { try { return localStorage.getItem('procCfMode') || 'payment'; } catch { return 'payment'; } });
  const [termsOpen, setTermsOpen] = useState(false);
  const cashFlowForecast = useMemo(() => {
    if (cfMode === 'payment') {
      // by the day the money leaves: deposit when the order is sent, balance by the supplier's terms after arrival
      const pays = orderPayments(ordersEnriched, { manual: payTerms, supInfo });
      const buckets = {}; let noDateValue = 0, noDateCount = 0, lateValue = 0, lateCount = 0;
      const now = new Date(), curKey = `${now.getFullYear()}-${String(now.getMonth()).padStart(2,'0')}`;
      pays.forEach(pm => {
        const dt = pm.date;
        if (!dt) { noDateValue += pm.value; noDateCount++; return; }
        let key = `${dt.getFullYear()}-${String(dt.getMonth()).padStart(2,'0')}`, year = dt.getFullYear(), monthIdx = dt.getMonth();
        if (key < curKey) { key = curKey; year = now.getFullYear(); monthIdx = now.getMonth(); lateValue += pm.value; lateCount++; }
        const b = (buckets[key] ||= { key, year, monthIdx, actualValue:0, estimatedValue:0, actualCount:0, estimatedCount:0, depositValue:0 });
        if (pm.kind === 'deposit') b.depositValue += pm.value;
        if (pm.estimated) { b.estimatedValue += pm.value; b.estimatedCount++; } else { b.actualValue += pm.value; b.actualCount++; }
      });
      const sorted = Object.values(buckets).sort((a,b)=>a.key.localeCompare(b.key));
      let cumulative = 0;
      const data = sorted.map(b => { const v = b.actualValue + b.estimatedValue; cumulative += v;
        return { month: `${MONTH_ABBR_LABELS_SHORT[b.monthIdx]}-${String(b.year).slice(2)}`, actual: Math.round(b.actualValue), estimated: Math.round(b.estimatedValue), value: Math.round(v), cumulative: Math.round(cumulative), count: b.actualCount + b.estimatedCount, deposit: Math.round(b.depositValue) }; });
      const total = pays.reduce((a, pm) => a + pm.value, 0);
      return { data, anyEstimated: sorted.some(b => b.estimatedValue > 0), noDateValue: Math.round(noDateValue), noDateCount, lateValue: Math.round(lateValue), lateCount, totalValue: Math.round(total), mode: 'payment' };
    }
    const active = ordersEnriched.filter(o => o.status !== 'received' && !o.excluded);
    const buckets = {};
    let noDateValue = 0, noDateCount = 0, lateValue = 0, lateCount = 0;
    const now = new Date(), curKey = `${now.getFullYear()}-${String(now.getMonth()).padStart(2,'0')}`;
    active.forEach(o => {
      // a real delivery date from Priority, else the model's estimate (sent date + the supplier's
      // measured lead time — the same date the order tables show)
      let dt = parseOrderDate(o.expectedDate);
      let estimated = false;
      if (!dt && o.expectedEst) { dt = parseOrderDate(o.expectedEst); estimated = !!dt && o.expectedSrc !== 'ship'; }
      if (!dt) { noDateValue += o.valueILS||0; noDateCount++; return; } // no date to work with at all
      let key = `${dt.getFullYear()}-${String(dt.getMonth()).padStart(2,'0')}`;
      let year = dt.getFullYear(), monthIdx = dt.getMonth();
      // the date already passed and the goods are not in yet → the payment is still ahead: count it this month
      if (key < curKey) { key = curKey; year = now.getFullYear(); monthIdx = now.getMonth(); lateValue += o.valueILS||0; lateCount++; }
      if (!buckets[key]) buckets[key] = { key, year, monthIdx, actualValue:0, estimatedValue:0, actualCount:0, estimatedCount:0 };
      if (estimated) { buckets[key].estimatedValue += o.valueILS||0; buckets[key].estimatedCount++; }
      else { buckets[key].actualValue += o.valueILS||0; buckets[key].actualCount++; }
    });
    const sorted = Object.values(buckets).sort((a,b)=>a.key.localeCompare(b.key));
    let cumulative = 0;
    const data = sorted.map(b => {
      const monthTotal = b.actualValue + b.estimatedValue;
      cumulative += monthTotal;
      return {
        month: `${MONTH_ABBR_LABELS_SHORT[b.monthIdx]}-${String(b.year).slice(2)}`,
        actual: Math.round(b.actualValue), estimated: Math.round(b.estimatedValue),
        value: Math.round(monthTotal), cumulative: Math.round(cumulative),
        count: b.actualCount + b.estimatedCount,
      };
    });
    const anyEstimated = sorted.some(b => b.estimatedValue > 0);
    return { data, anyEstimated, noDateValue: Math.round(noDateValue), noDateCount, lateValue: Math.round(lateValue), lateCount, totalValue: Math.round(active.reduce((s,o)=>s+(o.valueILS||0),0)), mode: 'arrival' };
  }, [ordersEnriched, cfMode, payTerms, supInfo]);
  const [aiInsightOpen, setAiInsightOpen] = useState(false);
  const [aiInsightLoading, setAiInsightLoading] = useState(false);
  const [aiInsightText, setAiInsightText] = useState('');
  const [viewMode, setViewModeNow] = useState(() => { try { return localStorage.getItem('procLastView') || 'schedule'; } catch { return 'schedule'; } });
  useEffect(() => { try { localStorage.setItem('procLastView', viewMode); } catch { /* best-effort */ } }, [viewMode]);
  const setViewMode = useCallback((v) => startViewTransition(() => setViewModeNow(v)), []);
  // A view asked for from another screen (overview cards)
  useEffect(() => { if (!requestedView) return; setViewMode(requestedView); onRequestedViewHandled?.(); }, [requestedView]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!requestedFocus?.view) return; setViewMode(requestedFocus.view); setProcFocus(requestedFocus); if (requestedFocus.view === 'orders') setShowOverdueOnly(false); window.scrollTo?.({ top: 0 }); }, [requestedFocus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (procFocus && procFocus.view !== viewMode) setProcFocus(null); }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusBanner = (text) => (
    <div className={`flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-xl border text-sm ${isDarkMode?'bg-blue-500/10 border-blue-500/30 text-blue-100':'bg-blue-50 border-blue-200 text-blue-900'}`}>
      <Filter className="w-4 h-4 shrink-0"/><span className="font-semibold">{text}</span>
      <button type="button" onClick={()=>setProcFocus(null)} className="mr-auto text-xs font-bold underline">הצג הכל</button>
    </div>
  );
  const [expandedSuppliers, setExpandedSuppliers] = useState(new Set());

  const toggleSupplier = (name) => setExpandedSuppliers(prev => {
    const next = new Set(prev);
    next.has(name) ? next.delete(name) : next.add(name);
    return next;
  });

  // ── Import open orders from Priority Excel ──────────────────────
  const [ordersUploadError, setOrdersUploadError] = useState(null);
  const handlePriorityOrdersUpload = async (e, opts = {}) => {
    const file = e.target.files?.[0]; if (!file) return;
    setOrdersLoading(true);
    setOrdersUploadError(null);
    const process = (rows) => {
      const parsed = parsePriorityOrders(rows);
      if (!parsed.length) {
        setOrdersUploadError('לא זוהו שורות בקובץ — ודא שזה קובץ "הזמנות רכש פתוחות" מ-Priority עם עמודות מק"ט/יתרה לאספקה.');
        setOrdersLoading(false);
        return;
      }
      // Orders that were open in the previous Priority import and are gone
      // from this one were (almost always) received in between. Log them as
      // received today — an estimate, flagged as such — so supplier
      // reliability can be measured without manual bookkeeping.
      const res = applyOpenOrders({ prevOrders: openOrders, parsed, receiptLog, draftQty });
      if (res.receiptLog !== receiptLog) saveReceiptLog(res.receiptLog);
      if (res.draftQty !== draftQty) saveDraft(res.draftQty);
      saveFileMeta('openOrders', { name:file.name, rows:parsed.length });
      saveOrders(res.orders);
      setOrdersFileName(file.name);
      localStorage.setItem('ordersFileName', file.name);
      setImportBanner({ count: parsed.length, skipped: rows.length - parsed.length });
      setTimeout(() => setImportBanner(null), 6000);
      setOrdersLoading(false);
      if (!opts.silent) setViewMode('orders');
    };
    if (file.name.match(/\.xlsx?$/) && window.XLSX) {
      const r = new FileReader();
      r.onload = ev => {
        try {
          const wb = window.XLSX.read(ev.target.result, { type: 'binary' });
          const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
          process(rows);
        } catch { setOrdersUploadError('לא הצלחתי לקרוא את הקובץ — ודא שזה קובץ Excel (.xlsx/.xls) תקין.'); setOrdersLoading(false); }
      };
      r.readAsBinaryString(file);
    } else {
      const r = new FileReader();
      r.onload = ev => {
        const lines = ev.target.result.split('\n').filter(l => l.trim());
        if (!lines.length) { setOrdersUploadError('הקובץ ריק.'); setOrdersLoading(false); return; }
        const headers = parseCSVLine(lines[0]).map(c => c.replace(/^"|"$/g,'').trim());
        const rows = lines.slice(1).map(line => {
          const vals = parseCSVLine(line).map(c => c.replace(/^"|"$/g,'').trim());
          const obj = {}; headers.forEach((h,i) => { obj[h] = vals[i]||''; }); return obj;
        }).filter(r => Object.values(r).some(v => v));
        process(rows);
      };
      r.readAsText(file);
    }
    e.target.value = '';
  };

  // Clears only the Priority-imported orders + filename, keeping manually
  // added ones intact (mirrors the "fromPriority" split already used on import).
  const clearPriorityOrders = () => {
    const manual = openOrders.filter(o => !o.fromPriority);
    saveOrders(manual);
    setOrdersFileName('');
    localStorage.removeItem('ordersFileName');
  };

  const sortedOpenOrders = useMemo(() => {
    let base = showOverdueOnly ? ordersEnriched.filter(o=>o.isOverdue) : ordersEnriched;
    if (procFocus?.view === 'orders') {
      if (procFocus.po) base = base.filter(o => String(o.poNumber) === String(procFocus.po) && (!procFocus.k || String(o.productKey) === String(procFocus.k)));
      else if (procFocus.sup) base = base.filter(o => o.supplier === procFocus.sup);
    }
    if (!ordersSortConfig.key) return base;
    return [...base].sort((a,b) => {
      const va = a[ordersSortConfig.key] ?? '', vb = b[ordersSortConfig.key] ?? '';
      let cmp;
      if (typeof va === 'number' || typeof vb === 'number') cmp = (va||0) - (vb||0);
      else cmp = String(va).localeCompare(String(vb), 'he');
      return ordersSortConfig.direction === 'asc' ? cmp : -cmp;
    });
  }, [ordersEnriched, ordersSortConfig, showOverdueOnly, procFocus]);

  const saveStock = (key, val) => {
    const n = parseFloat(val);
    const updated = { ...stockMap, [key]: isNaN(n) ? 0 : n };
    setStockMap(updated);
    localStorage.setItem('procurementStock', JSON.stringify(updated));
  };

  const saveMOQ = (key, val) => {
    const n = parseFloat(val);
    const updated = { ...moqMap };
    if (isNaN(n) || n <= 0) { delete updated[key]; } else { updated[key] = n; }
    setMoqMap(updated);
    localStorage.setItem('procurementMOQ', JSON.stringify(updated));
  };

  const saveLeadTime = (supplierName, val) => {
    const n = parseFloat(val);
    const updated = { ...leadTimeMap };
    if (isNaN(n) || n < 0) { delete updated[supplierName]; } else { updated[supplierName] = n; }
    setLeadTimeMap(updated);
    localStorage.setItem('procurementLeadTime', JSON.stringify(updated));
  };

  // Force the currency for every SKU under one supplier — bypasses whatever
  // the imported file's currency column did or didn't say. Currency is
  // fundamentally a property of the SUPPLIER, not each row, and Priority
  // exports don't always carry a clean per-row currency value — a supplier
  // showing a currency mix in costByCurrency is usually that detection
  // failing partway through, not an actual multi-currency supplier. This
  // lets the person correct it once per supplier instead of per SKU.
  const saveSupplierCurrency = (supplierName, code, items) => {
    const updated = { ...currencyMap };
    items.forEach(p => {
      const k = p.key || p.sku || p.name;
      if (!k) return;
      if (code === '') delete updated[k]; else updated[k] = code;
    });
    setCurrencyMap(updated);
    localStorage.setItem('procurementCurrency', JSON.stringify(updated));
  };

  const generateProcurementInsight = async () => {
    if (!apiKey) { setAiInsightText('⚠️ הוסף API Key של Gemini ב-⚙️ הגדרות.'); setAiInsightOpen(true); return; }
    setAiInsightOpen(true); setAiInsightLoading(true); setAiInsightText('');
    try {
      const critical = products.filter(p=>p.risk==='critical'&&p.suggestedOrder>0).slice(0,8);
      const low      = products.filter(p=>p.risk==='low'&&p.suggestedOrder>0).slice(0,8);
      const topA     = products.filter(p=>p.abc==='A'&&p.suggestedOrder>0).slice(0,5);
      const totalOrder = products.reduce((a,p)=>a+p.suggestedOrder,0);
      const totalCost  = products.reduce((a,p)=>a+(p.orderCost||0),0);
      const critLines = critical.length
        ? critical.map(p=>'• '+p.name+': מלאי '+(p.currentStock??'?')+', ממוצע '+p.avgMonthly.toFixed(0)+'/חודש, להזמין '+p.suggestedOrder).join('\n')
        : 'אין';
      const lowLines = low.length
        ? low.map(p=>'• '+p.name+': '+(p.coverageDays??'?')+' ימי כיסוי, להזמין '+p.suggestedOrder).join('\n')
        : 'אין';
      const topALines = topA.length
        ? topA.map(p=>'• '+p.name+': '+p.revPct.toFixed(1)+'% מהכנסות, תחזית '+p.forecastNext+'/חודש').join('\n')
        : 'אין';
      const prompt = 'אתה יועץ לוגיסטיקה ורכש. תן המלצות קצרות בעברית.\n\n'
        +'== קריטי ==\n'+critLines+'\n\n'
        +'== נמוך ==\n'+lowLines+'\n\n'
        +'== A לרכש ==\n'+topALines+'\n\n'
        +'סה"כ להזמנה: '+totalOrder.toLocaleString()+' יח\' | עלות: ₪'+Math.round(totalCost).toLocaleString()+'\n\n'
        +'== הזמנות באיחור ==\n'+(overdueOrders.length ? overdueOrders.slice(0,8).map(o=>'• '+o.productName+' מ-'+(o.supplier||'?')+': איחור '+o.daysLate+' ימים, '+o.orderedQty+' יח\'').join('\n') : 'אין')+'\n\n'
        +'== עליות מחיר קניה ==\n'+(invoicePriceUps.length ? invoicePriceUps.slice(0,6).map(x=>'• '+(nameMap[x.k]||x.k)+': +'+x.pct.toFixed(1)+'%').join('\n') : 'אין')+'\n\n'
        +'תן: 1) עדיפויות 2) אזהרות 3) המלצה לשיפור.';
      const text = await callGemini(prompt, apiKey);
      setAiInsightText(text);
    } catch(e) { setAiInsightText('❌ ' + e.message); }
    finally { setAiInsightLoading(false); }
  };

  const saveOrders = (orders) => {
    setOpenOrders(orders);
    localStorage.setItem('openOrders', JSON.stringify(orders));
  };
  const deleteOrder = (id) => saveOrders(openOrders.filter(o=>o.id!==id));

  // ── Supplier reliability — real lead time & on-time rate from received orders ──
  const onTimeStats = useMemo(() => supplierOnTime({ purchaseLines, poMeta,
    sinceIso: new Date(Date.now() - 540*DAY_MS).toISOString().slice(0,10) }), [purchaseLines, poMeta]);
  const supplierReliability = useMemo(() => {
    const out = {};
    receiptLog.forEach(r => {
      const sup = r.supplier || 'ספק לא ידוע';
      if (!out[sup]) out[sup] = { deliveries:0, leadDaysSum:0, leadDaysN:0, onTimeN:0, onTimeBase:0, estimatedN:0, openOverdue:0, openCount:0 };
      const s = out[sup]; s.deliveries++; if (r.estimated) s.estimatedN++;
      const od = parseFlexDate(r.orderDate), rd = parseFlexDate(r.receivedDate), ed = parseFlexDate(r.expectedDate);
      if (od && rd && rd >= od) { s.leadDaysSum += (rd-od)/DAY_MS; s.leadDaysN++; }
      if (ed && rd) { s.onTimeBase++; if (rd <= new Date(ed.getTime() + 3*DAY_MS)) s.onTimeN++; } // 3-day grace
    });
    ordersEnriched.forEach(o => {
      const sup = o.supplier || 'ספק לא ידוע';
      if (!out[sup]) out[sup] = { deliveries:0, leadDaysSum:0, leadDaysN:0, onTimeN:0, onTimeBase:0, estimatedN:0, openOverdue:0, openCount:0 };
      out[sup].openCount++; if (o.isOverdue) out[sup].openOverdue++;
    });
    Object.values(out).forEach(s => {
      s.avgLeadDays = s.leadDaysN ? Math.round(s.leadDaysSum/s.leadDaysN) : null;
      s.onTimePct = s.onTimeBase ? Math.round(s.onTimeN/s.onTimeBase*100) : null;
      s.onTimeSource = s.onTimeBase ? 'estimate' : null;
    });
    // Preferred: promised date on the PO line (REQDATE) vs the supplier invoice date.
    Object.entries(onTimeStats).forEach(([sup, t]) => {
      if (!out[sup]) out[sup] = { deliveries:0, leadDaysSum:0, leadDaysN:0, onTimeN:0, onTimeBase:0, estimatedN:0, openOverdue:0, openCount:0, avgLeadDays:null };
      Object.assign(out[sup], { onTimePct: t.pct, onTimeN: t.onTime, onTimeBase: t.n, avgLateDays: t.avgLateDays, onTimeSource: 'po' });
    });
    return out;
  }, [receiptLog, ordersEnriched, onTimeStats]);

  // Map incoming quantities by product key for use in calculations
  const incomingMap = useMemo(() => incomingMapOf(openOrders, poExclude), [openOrders, poExclude]);

  // opts.replaceStock: the file is the COMPLETE item list (Priority sync) — stock
  // balances are replaced, not merged, so items from older files don't linger.
  const handleInvUpload = async (e, slotKey, opts = {}) => {
    const file = e.target.files?.[0]; if (!file) return;
    setInvLoading(true);
    const applyRows = (rows) => {
      const parsed = parseInventoryFile(rows);
      if (!parsed.length) {
        setInvUploadError('לא זוהו שורות בקובץ — ודא שיש בו עמודות מק"ט/שם מוצר וכמות/עלות.');
        setInvLoading(false);
        return;
      }
      const nx = applyInventory({ stock:stockMap, cost:costMap, minStock:minStockMap, supplier:supplierMap, moq:moqMap, currency:currencyMap, names:nameMap, costHistory },
        parsed, { replaceStock: !!opts.replaceStock });
      const { stock:ns, cost:nc, minStock:nm, supplier:nsup, moq:nmoq, currency:ncur, names:nnames, costHistory:nhist } = nx;
      setStockMap(ns); setCostMap(nc); setMinStockMap(nm); setSupplierMap(nsup); setMoqMap(nmoq); setCurrencyMap(ncur);
      setNameMap(nnames); setCostHistory(nhist);
      try {
        localStorage.setItem('procurementNames', JSON.stringify(nnames));
        localStorage.setItem('procurementCostHistory', JSON.stringify(nhist));
      } catch { /* non-critical — reported below if the main maps also fail */ }
      // Same class of failure as the customer-file uploads: writing this much
      // data can hit the browser's storage quota. If it does, the in-memory
      // state above still updates (so the table looks fine right now), but
      // without a successful write here it's silently lost on next refresh —
      // so any failure must be surfaced, not swallowed.
      try {
        localStorage.setItem('procurementStock', JSON.stringify(ns));
        localStorage.setItem('procurementCost', JSON.stringify(nc));
        localStorage.setItem('procurementMinStock', JSON.stringify(nm));
        localStorage.setItem('procurementSupplier', JSON.stringify(nsup));
        localStorage.setItem('procurementMOQ', JSON.stringify(nmoq));
        localStorage.setItem('procurementCurrency', JSON.stringify(ncur));
        localStorage.setItem('inventoryFileName', file.name);
        setInvUploadError(null);
      } catch {
        setInvUploadError('הקובץ נטען למסך אבל לא נשמר בדפדפן — כנראה אחסון הדפדפן מלא. פנה מקום ונסה שוב, אחרת המידע ייעלם ברענון.');
      }
      setInvFileName(file.name);
      const { withQty, withCost, withMinStock, withSupplier } = nx.stats;
      setInvSlots(prev => {
        const next = { ...prev, [slotKey]: { name: file.name, total: parsed.length, withQty, withCost, withMinStock, withSupplier, importedAt: Date.now() } };
        try { localStorage.setItem('procurementInvSlots', JSON.stringify(next)); } catch { setInvUploadError('הקובץ נטען למסך אבל לא נשמר בדפדפן — כנראה אחסון הדפדפן מלא. פנה מקום ונסה שוב, אחרת המידע ייעלם ברענון.'); }
        return next;
      });
      setInvLoading(false);
    };
    if (file.name.match(/\.xlsx?$/) && window.XLSX) {
      const r = new FileReader();
      r.onload = (ev) => { try { const wb=window.XLSX.read(ev.target.result,{type:'binary'}); applyRows(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''})); } catch { setInvUploadError('לא הצלחתי לקרוא את הקובץ — ודא שזה קובץ Excel (.xlsx/.xls) תקין.'); setInvLoading(false); } };
      r.readAsBinaryString(file);
    } else {
      const r = new FileReader();
      r.onload = (ev) => {
        const lines = ev.target.result.split('\n').filter(l=>l.trim());
        if (!lines.length) { setInvUploadError('הקובץ ריק.'); setInvLoading(false); return; }
        const headers = parseCSVLine(lines[0]).map(c=>c.replace(/^"|"$/g,'').trim());
        const rows = lines.slice(1).map(line => {
          const vals = parseCSVLine(line).map(c=>c.replace(/^"|"$/g,'').trim());
          const obj={}; headers.forEach((h,i)=>{obj[h]=vals[i]||'';});  return obj;
        }).filter(r=>Object.values(r).some(v=>v));
        applyRows(rows);
      };
      r.readAsText(file);
    }
    e.target.value='';
  };

  // Clears just this slot's displayed filename/stats — NOT the merged inventory
  // data itself (stockMap/costMap/etc), since both files write into the same
  // shared maps and there's no reliable way to "un-merge" one file's contribution.
  // Use "נקה את כל נתוני המלאי" below for a true full reset.
  const clearInvSlot = (slotKey) => {
    setInvSlots(prev => {
      const next = { ...prev, [slotKey]: null };
      localStorage.setItem('procurementInvSlots', JSON.stringify(next));
      return next;
    });
  };

  const clearInventory = () => {
    setStockMap({}); setCostMap({}); setMinStockMap({}); setSupplierMap({}); setMoqMap({}); setCurrencyMap({});
    setNameMap({}); localStorage.removeItem('procurementNames');
    // Price history is intentionally kept — it's the record of past prices,
    // and wiping it on every inventory reset would defeat its purpose.
    setInvFileName(''); setInvSlots({ product:null, masterCard:null });
    localStorage.removeItem('procurementStock'); localStorage.removeItem('procurementCost');
    localStorage.removeItem('procurementMinStock'); localStorage.removeItem('procurementSupplier');
    localStorage.removeItem('procurementMOQ');
    localStorage.removeItem('procurementCurrency');
    localStorage.removeItem('inventoryFileName');
    localStorage.removeItem('procurementInvSlots');
    localStorage.removeItem('procurementImportedFiles');
  };

  // ── Supplier concentration — what share of the SKU catalog (that has a
  // supplier assigned at all) depends on the same supplier. Computed from
  // supplierMap directly (not from `products`) to avoid a circular
  // dependency, since this feeds into the risk score computed below. ──
  const supplierConcentration = useMemo(() => supplierConcentrationOf(supplierMap), [supplierMap]);

  // what really left the stock (incl. production use) from the nightly snapshots

  const moqPriority = useMemo(() => supInfo.moq || {}, [supInfo]);
  // items with no sales in the period: known from names / stock / purchases / open orders — their card opens too;
  // "new" = bought in the last 6 months or on order now (those also show in the products list)
  const extraItems = useMemo(() => {
    const since = new Date(Date.now() - 183 * 86400000).toISOString().slice(0, 10);
    const recent = new Set();
    Object.entries(costHistory || {}).forEach(([k, arr]) => { if (Array.isArray(arr) && arr.some(x => x && x.d >= since)) recent.add(k); });
    (receiptLog || []).forEach(r => { if (r?.productKey && String(r.receivedDate || '') >= since) recent.add(r.productKey); });
    (openOrders || []).forEach(o => { if (o?.productKey) recent.add(o.productKey); });
    const out = {};
    new Set([...Object.keys(nameMap || {}), ...Object.keys(stockMap || {}), ...recent]).forEach(k => { if (k) out[k] = { name: nameMap?.[k] || k, isNew: recent.has(k) }; });
    return out;
  }, [nameMap, stockMap, costHistory, receiptLog, openOrders]);
  const usageBySku = useMemo(() => usageFromSnapshots({ stockHistory, purchaseLines, salesLines, bom: procBom }), [stockHistory, purchaseLines, salesLines, procBom]);
  const productsAll = useMemo(() => computeProducts({ extraItems, bom: procBom, moqPriority, usageBySku, salesData, excludeCurrentMonth, avgWindowMonths, stockouts, skipStockoutMonths, stockMap, minStockMap, lastSupBySku, supplierMap, costMap, itemsExtra, currencyMap, exchangeRates, costHistory, purchBySku, leadFor, incomingMap, overdueByProduct, moqMap, monthsToStock, supplierConcentration, outliers, outlierDecisions, orderBlock, packOverride, usageMarks, substitutes }),
    [extraItems, procBom, moqPriority, usageBySku, usageMarks, substitutes, leadFor, stockouts, skipStockoutMonths, outliers, outlierDecisions, salesData, stockMap, costMap, costHistory, minStockMap, supplierMap, moqMap, currencyMap, leadTimeMap, leadStats, leadAddTransit, monthsToStock, leadTime, incomingMap, overdueByProduct, avgWindowMonths, excludeCurrentMonth, supplierConcentration, exchangeRates, lastSupBySku, purchBySku, itemsExtra, orderBlock, packOverride]);
  // the working list: active items that sold, plus new items not sold yet (older unsold stock lives under 'תקוע')
  const products = useMemo(() => productsAll.filter(p => !p.inactive && (!p.noSales || p.isNew)), [productsAll]);
  useEffect(() => {
    if (!jumpPending || !productsAll.length) return;
    const t = String(jumpPending).trim().toLowerCase();
    const exact = productsAll.filter(p => String(p.name||'').trim().toLowerCase() === t || String(p.sku||'').trim().toLowerCase() === t);
    const hits = exact.length ? exact : productsAll.filter(p => smartMatch(p.name, jumpPending) || smartMatch(p.sku, jumpPending));
    if (hits.length === 1 || exact.length === 1) setDrawerKey((exact[0] || hits[0]).key);
    setJumpPending(null);
  }, [jumpPending, productsAll]);
  // A SKU clicked anywhere on the site (App → cardRequest): open its card, even while this page is hidden
  const [cardPending, setCardPending] = useState(null);
  const [cardMissing, setCardMissing] = useState(null);
  useEffect(() => { if (cardRequest?.sku) setCardPending(cardRequest); }, [cardRequest]);
  useEffect(() => {
    if (!cardPending || !productsAll.length) return;
    const t = String(cardPending.sku).trim().toLowerCase();
    const hit = productsAll.find(p => String(p.sku || '').trim().toLowerCase() === t) || productsAll.find(p => p.key === cardPending.sku)
      || productsAll.find(p => String(p.name || '').trim().toLowerCase() === t);
    if (hit) setDrawerKey(hit.key); else setCardMissing(cardPending.sku);
    setCardPending(null);
  }, [cardPending, productsAll]);
  useEffect(() => { if (!cardMissing) return; const t = setTimeout(() => setCardMissing(null), 4500); return () => clearTimeout(t); }, [cardMissing]);

  const filtered = useMemo(() => {
    let data = searchTerm ? productsAll : products; // inactive products only when searched for
    if (abcFilter!=='all') data=data.filter(p=>p.abc===abcFilter);
    if (familyFilter) data=data.filter(p=>(p.family||'ללא משפחה')===familyFilter);
    if (riskFilter!=='all') data=data.filter(p=>p.risk===riskFilter);
    if (actionFilter==='order') data=data.filter(p=>p.suggestedOrder>0 && !p.ownMade);
    if (actionFilter==='late') data=data.filter(p=>p.overdue);
    if (outlierOnly) data=data.filter(p=>p.outlierPending>0);
    if (noCostOnly) data=data.filter(p=>!(p.unitCostOriginal>0));
    if (subOnly) data=data.filter(p=>p.subTo||p.subFrom);
    if (searchTerm) data=data.filter(p=>smartMatch(p.name, searchTerm)||smartMatch(p.sku, searchTerm));
    return [...data].sort((a,b)=>{
      const va=a[sortConfig.key], vb=b[sortConfig.key];
      const aEmpty = va===null||va===undefined||va==='';
      const bEmpty = vb===null||vb===undefined||vb==='';
      // Always push empty/unknown values to the bottom, regardless of sort direction —
      // otherwise they get compared against a numeric sentinel and scatter randomly.
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      if (typeof va === 'string' || typeof vb === 'string') {
        const cmp = String(va).localeCompare(String(vb), 'he');
        return sortConfig.direction==='asc' ? cmp : -cmp;
      }
      const cmp = sortConfig.direction==='asc'?(va<vb?-1:va>vb?1:0):(va>vb?-1:va<vb?1:0);
      return cmp || (b.orderCost||0)-(a.orderCost||0) || (b.totalRev||0)-(a.totalRev||0);
    });
  }, [products, productsAll, abcFilter, familyFilter, outlierOnly, noCostOnly, subOnly, riskFilter, actionFilter, searchTerm, sortConfig]);
  const outlierPendingCount = useMemo(() => products.filter(p => p.outlierPending > 0).length, [products]);
  const familyOptions = useMemo(() => {
    const m = {}; products.forEach(p => { if (Object.keys(itemsExtra).length) { const f = p.family || 'ללא משפחה'; m[f] = (m[f]||0) + 1; } });
    return Object.entries(m).sort((a,b) => b[1]-a[1]);
  }, [products, itemsExtra]);

  // ─── Progressive rendering for the main table ───────────────────
  // With large catalogs (1000+ SKUs), building/diffing every row on every
  // interaction (typing in search, sorting, etc.) is what makes the page feel
  // sluggish — most of that cost is rows the user can't even see yet. Instead
  // we render an initial batch and grow it as the user scrolls near the
  // bottom, via an IntersectionObserver sentinel row.
  const isNarrow = useIsNarrow();
  const PROC_BATCH_SIZE = isNarrow ? 40 : 150; // a phone shows ~6 cards at a time — build fewer up front, more as you scroll
  const [visibleCount, setVisibleCount] = useState(PROC_BATCH_SIZE);
  const renderProductCards = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    if (!filtered.length) return <p className={`px-4 py-16 text-center text-sm ${muted}`}>לא נמצאו מוצרים</p>;
    return (
      <ul className={`divide-y ${isDarkMode?'divide-slate-700/60':'divide-slate-100'}`}>
        {visibleProducts.map(p => (
          <li key={p.key} className="cv-auto">
            <button type="button" onClick={()=>setDrawerKey(p.key)} className={`w-full text-right px-4 py-3 space-y-1.5 ${isDarkMode?'active:bg-slate-700/40':'active:bg-slate-50'}`}>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p className={`font-semibold text-sm leading-snug ${strong}`}>{p.name}</p>
                  <p className={`text-[11px] font-mono ${muted}`}>{p.sku}{p.supplier ? <span className="font-sans"> · {p.supplier}</span> : null}</p>
                </div>
                <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${procStatusCls(p.status, isDarkMode)}`}><span className="w-1.5 h-1.5 rounded-full" style={{background:procDotColor[p.status]}}/>{PROC_STATUS_LABEL[p.status]}</span>
              </div>
              {p.chip && <p className={`inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls(p.chip.k, isDarkMode)}`}>{p.chip.t}</p>}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[['מלאי', p.currentStock==null?'—':p.currentStock.toLocaleString()], ['ממוצע לח׳', p.avgMonthly? (Math.round(p.avgMonthly*10)/10).toLocaleString() : '0'],
                  ['מספיק ל', p.effectiveCoverDays==null?'—':`${Math.round(p.effectiveCoverDays)} י׳`], [p.ownMade?'לייצר':'להזמין', p.currentStock!=null && p.suggestedOrder>0 ? `${p.suggestedOrder.toLocaleString()}${p.packSize>1 ? ` (${p.suggestedOrder/p.packSize}×${p.packSize})` : ''}` : '—']].map(([l,v]) => (
                  <div key={l} className={`rounded-lg py-1 ${isDarkMode?'bg-slate-900/50':'bg-slate-50'}`}><p className={`text-[10px] ${muted}`}>{l}</p><p className={`text-sm font-bold tabular-nums ${strong}`}>{v}</p></div>
                ))}
              </div>
            </button>
          </li>
        ))}
        {visibleCount < filtered.length && (
          <li ref={loadMoreSentinelRef}><button type="button" onClick={()=>setVisibleCount(c=>c+PROC_BATCH_SIZE)} className={`w-full py-3 text-sm font-semibold ${isDarkMode?'text-blue-300':'text-blue-700'}`}>הצג עוד ({(filtered.length-visibleCount).toLocaleString()})</button></li>
        )}
      </ul>
    );
  };
  useEffect(() => { setVisibleCount(PROC_BATCH_SIZE); }, [filtered]);
  const loadMoreSentinelRef = useRef(null);
  useEffect(() => {
    const el = loadMoreSentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        setVisibleCount(v => Math.min(filtered.length, v + PROC_BATCH_SIZE));
      }
    }, { rootMargin: '600px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [filtered.length, viewMode, isNarrow, visibleCount < filtered.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleProducts = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  // ── Data completeness stats ────────────────────────────────
  const completeness = useMemo(() => {
    const total     = products.length;
    const withStock = products.filter(p => p.currentStock !== null).length;
    const withCost  = products.filter(p => p.unitCostOriginal !== null && p.unitCostOriginal > 0).length;
    const withOrders= products.filter(p => p.incomingQty > 0).length;
    const withAll   = products.filter(p => p.currentStock !== null && p.unitCostOriginal !== null && p.unitCostOriginal > 0).length;
    const noData    = products.filter(p => p.currentStock === null && (p.unitCostOriginal === null || p.unitCostOriginal === 0)).length;
    return { total, withStock, withCost, withOrders, withAll, noData,
      stockPct:  total ? Math.round(withStock/total*100) : 0,
      costPct:   total ? Math.round(withCost/total*100)  : 0,
      allPct:    total ? Math.round(withAll/total*100)   : 0,
    };
  }, [products]);

  // Dead stock analysis — products not sold in deadStockDays
  const deadStockData = useMemo(() => {
    if (!salesData.length) return [];
    // Find latest date in dataset
    const MONTHS_REV = {'ינו':0,'פבר':1,'מרץ':2,'אפר':3,'מאי':4,'יונ':5,'יול':6,'אוג':7,'ספט':8,'אוק':9,'נוב':10,'דצמ':11};
    const toDate = (dateStr) => {
      if (!dateStr) return null;
      const [m,y] = dateStr.split('-');
      const mIdx = MONTHS_REV[m];
      if (mIdx===undefined) return null;
      return new Date(2000+parseInt(y), mIdx, 15);
    };
    const allDates = salesData.map(d=>d.date).filter(Boolean).map(toDate).filter(Boolean);
    if (!allDates.length) return [];
    const latestDate = new Date(Math.max(...allDates.map(d=>d.getTime())));
    const threshold = new Date(latestDate.getTime() - deadStockDays * 24*60*60*1000);

    // Items that are in stock but have NO sales at all in the data. `products`
    // is built from sales only, so these never existed anywhere in the page —
    // yet they're usually the most expensive dead stock. Pull them straight
    // from the inventory maps.
    // Inactive products (Priority item status) that still have stock — money on a shelf, to clear out.
    const inactiveDead = inactiveStock.map(x => {
      const lastSaleDate = x.lastSale ? new Date(x.lastSale) : null;
      return { key:x.k, sku:x.k, name:x.n, abc:'C', xyz:'', abcXyz:'C', currentStock:x.bal, unitCost:x.unit, unitCostOriginal:x.unit, currency:'ILS', family:x.fam,
        supplier: supplierMap[x.k] ?? null, lastSaleDate, daysSince: lastSaleDate ? Math.round((Date.now()-lastSaleDate)/DAY_MS) : null, neverSold: !lastSaleDate,
        stockValue: x.bal * (x.unit ?? 0), inactive: true, inactiveStatus: x.status };
    });
    const known = new Set();
    products.forEach(p => { known.add(p.key); if (p.sku) known.add(p.sku); if (p.name) known.add(p.name); });
    const neverSold = Object.entries(stockMap)
      .filter(([k,q]) => q > 0 && !known.has(k) && !known.has(nameMap[k]))
      .map(([k,q]) => {
        const currency = currencyMap[k] ?? null;
        const isForeign = currency && currency !== 'ILS';
        const rate = !isForeign ? 1 : (exchangeRates?.[currency]>0 ? exchangeRates[currency] : null);
        const ex = itemsExtra[k];
        const avgOnly = costMap[k] == null && ex?.avgCost > 0;
        const unitCostOriginal = avgOnly ? ex.avgCost : costMap[k] ?? null;
        const unitCost = avgOnly ? ex.avgCost : (unitCostOriginal!=null && rate!=null) ? unitCostOriginal*rate : null;
        // Priority's item card knows the real last sale even when it is older than the invoice lines we hold.
        const lastSaleDate = ex?.lastSale ? new Date(ex.lastSale) : null;
        return {
          key:k, sku:k, name:nameMap[k]||k, abc:'C', xyz:'', abcXyz:'C', currentStock:q, unitCost, unitCostOriginal,
          currency: avgOnly ? 'ILS' : currency, family: ex?.fam || '',
          costCurrencyBlocked: !avgOnly && unitCostOriginal!=null && rate==null ? currency : null,
          supplier: supplierMap[k] ?? null, lastSaleDate, daysSince: lastSaleDate ? Math.round((Date.now()-lastSaleDate)/(24*60*60*1000)) : null, neverSold: !lastSaleDate,
          stockValue: q * (unitCost ?? 0),
        };
      });

    return [...products
      .filter(p => {
        // Find last sale date for this product
        const saleDates = Object.entries(p.monthlyData)
          .filter(([,v])=>v>0)
          .map(([d])=>toDate(d))
          .filter(Boolean);
        if (!saleDates.length) return p.currentStock > 0 && !p.isNew; // never sold but has stock (a new item, bought lately, isn't stuck yet)
        const lastSale = new Date(Math.max(...saleDates.map(d=>d.getTime())));
        return lastSale < threshold && p.currentStock > 0; // unknown stock is not "stuck" stock
      })
      .map(p => {
        const saleDates = Object.entries(p.monthlyData)
          .filter(([,v])=>v>0)
          .map(([d])=>toDate(d))
          .filter(Boolean);
        const fromCard = p.lastSalePriority ? new Date(p.lastSalePriority) : null;
        const lastSaleDate = saleDates.length
          ? new Date(Math.max(...saleDates.map(d=>d.getTime())))
          : fromCard;
        const daysSince = saleDates.length
          ? Math.round((latestDate-lastSaleDate)/(24*60*60*1000))
          : fromCard ? Math.round((Date.now()-fromCard)/(24*60*60*1000)) : null;
        const stockValue = (p.currentStock??0) * (p.unitCost??0);
        return { ...p, lastSaleDate, daysSince, stockValue, neverSold: !lastSaleDate };
      }), ...neverSold, ...inactiveDead]
      .filter(r => !substitutes[r.sku])
      .sort((a,b) => (b.stockValue||0)-(a.stockValue||0));
  }, [products, salesData, deadStockDays, stockMap, nameMap, costMap, currencyMap, supplierMap, exchangeRates, itemsExtra, inactiveStock, substitutes]);

  // ── Excess stock: items that DO sell, but stock (+ what's on the way) is far
  // beyond what the plan needs: demand over lead time + target months, plus the
  // safety buffer, plus a margin of `excessMarginMonths`.
  const [excessMarginMonths, setExcessMarginMonths] = useState(3);
  const excessData = useMemo(() => {
    const rows = [];
    products.forEach(p => {
      if (!(p.avgMonthly > 0) || !(p.currentStock > 0) || p.subTo) return;
      const buffer = Math.max(p.safetyStock || 0, p.minStock || 0);
      const needed = (p.projectedDemand || 0) + buffer + p.avgMonthly * excessMarginMonths;
      const total = p.currentStock + (p.incomingQty || 0);
      const excessQty = Math.floor(total - needed);
      if (excessQty <= 0) return;
      const onHandExcess = Math.min(excessQty, p.currentStock);
      const poExcess = Math.min(p.incomingQty || 0, excessQty);   // on order but not needed
      const coverMonths = total / p.avgMonthly;
      rows.push({ ...p, excessQty, onHandExcess, poExcess, coverMonths,
        excessValue: p.unitCost ? onHandExcess * p.unitCost : null, poExcessValue: p.unitCost ? poExcess * p.unitCost : null });
    });
    return rows.sort((a, b) => (b.excessValue || 0) - (a.excessValue || 0));
  }, [products, excessMarginMonths]); // substitutes (p.subTo) are left out — their stock is counted on the product ordered
  const excessSummary = useMemo(() => {
    const bySup = {}, byFam = {};
    let value = 0, poValue = 0, poCount = 0;
    excessData.forEach(p => {
      value += p.excessValue || 0; poValue += p.poExcessValue || 0; if (p.poExcess > 0) poCount++;
      const s = p.supplier || 'ספק לא ידוע', f = p.family || 'ללא משפחה';
      (bySup[s] ||= { name:s, value:0, n:0 }); bySup[s].value += p.excessValue || 0; bySup[s].n++;
      (byFam[f] ||= { name:f, value:0, n:0 }); byFam[f].value += p.excessValue || 0; byFam[f].n++;
    });
    const top = (m) => Object.values(m).sort((a, b) => b.value - a.value).slice(0, 8);
    return { value, poValue, poCount, bySup: top(bySup), byFam: top(byFam) };
  }, [excessData]);

  const deadStockValue = useMemo(() =>
    deadStockData.reduce((a,p)=>a+(p.stockValue||0),0), [deadStockData]);

  // ── Procurement schedule: when to order each product ──────────
  // Uses each product's OWN lead time (per-supplier override) and counts
  // stock already on the way — the old version used the global slider and
  // on-hand stock only, so a 3-month supplier got a far-too-late date.
  const scheduleData = useMemo(() => {
    const today = new Date();
    return products
      .filter(p => p.currentStock !== null && p.avgMonthly > 0 && p.suggestedOrder > 0)
      .map(p => {
        const leadDays = p.effectiveLeadTime * 30;
        const daysUntilOrder = (p.effectiveCoverDays||0) - leadDays;
        const orderByDate = new Date(today.getTime() + daysUntilOrder*24*60*60*1000);
        const urgency = daysUntilOrder <= 0 ? 'critical' : daysUntilOrder <= 7 ? 'urgent' : daysUntilOrder <= 14 ? 'soon' : daysUntilOrder <= 30 ? 'planned' : 'later';
        return { ...p, daysUntilOrder: Math.round(daysUntilOrder), orderByDate, urgency };
      })
      .sort((a,b) => a.daysUntilOrder - b.daysUntilOrder);
  }, [products]);

  // ── What-If: recalculate with demand multiplier ─────────────
  // Same calculation as the main table (calcOrderPlan) with the demand
  // multiplied — so it respects per-supplier lead time, open orders, MOQ,
  // seasonality and minimum stock, and the "change" column is a true delta.
  // (It also used to depend on a flag that was never switched on, so the
  // scenario table was always empty.)
  const whatIfProducts = useMemo(() => {
    if (!whatIfActive && viewMode!=='whatif') return [];
    return products.map(p => {
      const adjAvg = p.avgMonthly * whatIfMultiplier;
      const plan = calcOrderPlan({ avgMonthly:p.avgMonthly, stdDev:p.stdDev, abc:p.abc, leadTime:p.effectiveLeadTime, leadTimeStd:p.leadTimeStd, monthsToStock, seasonalityIdx:p.seasonalityIdx, seasonalityReliable:p.seasonalityReliable, nextMonIdx:p.nextMonIdx, effectiveStock:p.effectiveStock, minStock:p.minStock, moq:p.moq, multiplier:whatIfMultiplier });
      const adjOrder = plan.suggestedOrder;
      const adjCovDays = (p.currentStock!==null && adjAvg>0) ? Math.round(p.effectiveStock/(adjAvg/30)) : null;
      return { ...p, adjAvg, adjOrder, adjCovDays, orderDelta: adjOrder - p.suggestedOrder };
    }).filter(p => p.adjOrder > 0 || p.suggestedOrder > 0);
  }, [products, whatIfMultiplier, whatIfActive, viewMode, monthsToStock]);

  const reqSort = (key) => setSortConfig(p=>({key, direction:p.key===key&&p.direction==='desc'?'asc':'desc'}));
  const abcCounts = useMemo(()=>({ A:products.filter(p=>p.abc==='A').length, B:products.filter(p=>p.abc==='B').length, C:products.filter(p=>p.abc==='C').length }), [products]);
  const riskCounts = useMemo(()=>({ critical:products.filter(p=>p.risk==='critical').length, low:products.filter(p=>p.risk==='low').length, ok:products.filter(p=>p.risk==='ok').length, unknown:products.filter(p=>p.risk==='unknown').length, coveredByPO:products.filter(p=>p.shortNowCoveredByPO).length }), [products]);
  const totalOrderUnits = useMemo(()=>filtered.reduce((a,p)=>a+p.suggestedOrder,0),[filtered]);
  const totalOrderCost  = useMemo(()=>filtered.reduce((a,p)=>a+(p.orderCost||0),0),[filtered]);
  const blockedCurrencies = useMemo(() => [...new Set(products.filter(p=>p.costCurrencyBlocked).map(p=>p.costCurrencyBlocked))], [products]);
  const stockedCount = useMemo(()=>products.filter(p=>p.currentStock!==null).length,[products]);
  // Numbers for the four action cards — always over ALL products, not the filtered table.
  const actionKpis = useMemo(() => {
    const toOrder = products.filter(p=>p.suggestedOrder>0 && p.currentStock!==null && !p.ownMade);
    const toMake = products.filter(p=>p.suggestedOrder>0 && p.currentStock!==null && p.ownMade);
    const stockValue = products.reduce((s,p)=>s+(p.unitCost!=null?Math.max(0,p.currentStock??0)*p.unitCost:0),0);
    const monthlyCogs = products.reduce((s,p)=>s+(p.unitCost!=null?(p.avgMonthly||0)*p.unitCost:0),0);
    return {
      orderCount: toOrder.length,
      makeCount: toMake.length,
      orderCost: toOrder.reduce((s,p)=>s+(p.orderCost||0),0),
      urgentCount: toOrder.filter(p=>p.status==='now').length,
      lateValue: overdueOrders.reduce((s,o)=>s+(o.valueILS||0),0),
      stockValue,
      daysOfInventory: monthlyCogs>0 && stockValue>0 ? Math.round(stockValue/(monthlyCogs/30)) : null,
    };
  }, [products, overdueOrders]);

  // Group products-to-order by supplier — must be after filtered
  const supplierGroups = useMemo(() => {
    const groups = {};
    filtered.forEach(p => {
      const sup = p.supplier || 'ספק לא ידוע';
      if (!groups[sup]) groups[sup] = { name: sup, items: [], totalUnits: 0, totalCost: 0, costByCurrency: {}, criticalCount: 0, stockValue: 0, monthlyCogs: 0, missingCost: 0 };
      groups[sup].items.push(p);
      groups[sup].totalUnits += p.suggestedOrder;
      groups[sup].totalCost  += p.orderCost || 0; // ₪-converted — used for the blended headline total & supplier sort
      if (p.orderCostOriginal) {
        const cur = p.currency || 'ILS';
        groups[sup].costByCurrency[cur] = (groups[sup].costByCurrency[cur]||0) + p.orderCostOriginal; // native currency — kept pure, never blended
      }
      if (p.risk === 'critical') groups[sup].criticalCount++;
      // Inventory tied up with this supplier (₪) and its monthly consumption at cost
      if (p.unitCost!=null) {
        groups[sup].stockValue  += Math.max(0, p.currentStock??0) * p.unitCost;
        groups[sup].monthlyCogs += (p.avgMonthly||0) * p.unitCost;
      } else if ((p.currentStock??0) > 0) groups[sup].missingCost++;
    });
    Object.values(groups).forEach(g => {
      // Days of inventory = how many days the stock lasts at the current sales pace;
      // turns/year = how many times a year the stock is sold through.
      g.daysOfInventory = g.monthlyCogs>0 ? Math.round(g.stockValue/(g.monthlyCogs/30)) : (g.stockValue>0 ? Infinity : null);
      g.turnsPerYear = g.stockValue>0 ? (g.monthlyCogs*12)/g.stockValue : null;
    });
    return Object.values(groups)
      .sort((a, b) => b.totalCost - a.totalCost || b.totalUnits - a.totalUnits);
  }, [filtered]);
  const inventoryTotals = useMemo(() => {
    const stockValue = supplierGroups.reduce((a,g)=>a+g.stockValue,0);
    const monthlyCogs = supplierGroups.reduce((a,g)=>a+g.monthlyCogs,0);
    return { stockValue, monthlyCogs, daysOfInventory: monthlyCogs>0 ? Math.round(stockValue/(monthlyCogs/30)) : null, turnsPerYear: stockValue>0 ? monthlyCogs*12/stockValue : null };
  }, [supplierGroups]);

  // ── Shipments ↔ Priority suppliers ──────────────────────────────

  const setShipSupplier = (fwdName, prioName) => {
    const next = { ...shipSupOverride };
    if (prioName === '__auto') delete next[fwdName]; else next[fwdName] = prioName;
    setShipSupOverride(next);
    try { localStorage.setItem('procShipSupplierMap', JSON.stringify(next)); } catch { /* best-effort */ }
  };
  const activeShipsBySupplier = useMemo(() => {
    const m = {};
    shipmentsEnriched.filter(s => s.stage.idx <= 2).forEach(s => s.sups.forEach(n => { (m[n] ||= []).push(s); }));
    return m;
  }, [shipmentsEnriched]);
  // When will what's on order for a product arrive: the supplier's next shipment
  // from the forwarder file if there is one, otherwise the PO's expected date.
  const productEta = useMemo(() => {
    const m = {};
    // suppliers where at least one PO is tied to a shipment: their other POs are NOT guessed onto a shipment
    const supWithLinks = new Set(Object.keys(shipLinks.shipByPo).flatMap(po => shipLinks.shipByPo[po].sups || [shipLinks.shipByPo[po].matched]));
    ordersEnriched.forEach(o => {
      const k = o.productKey || o.productName;
      const linked = o.poNumber ? shipLinks.shipByPo[o.poNumber] : null;
      const guess = !linked && !supWithLinks.has(o.supplier) ? (activeShipsBySupplier[o.supplier] || []).find(s => s.arr) : null;
      const ship = (linked && linked.stage.idx < 2 && linked.arr) ? linked : guess;
      const cand = ship ? { iso: ship.arr, cont: ship.cont, delayed: ship.delayDays > 0, src: linked ? 'ship' : 'shipGuess' }
        : (parseFlexDate(o.expectedDate) ? { iso: toIsoDate(parseFlexDate(o.expectedDate)), cont:'', delayed: o.isOverdue, src:'po' } : null);
      if (cand && (!m[k] || cand.iso < m[k].iso)) m[k] = cand;
    });
    return m;
  }, [ordersEnriched, activeShipsBySupplier, shipLinks]);
  const etaFor = (p) => productEta[p.key] ?? productEta[p.sku] ?? productEta[p.name] ?? null;

  // ── Supplier list ───────────────────────────────────────────────
  const orderQtyFor = (p) => draftQty[p.key] != null ? draftQty[p.key] : (p.currentStock !== null && !p.orderBlocked ? p.suggestedOrder : 0);
  const vendors = useMemo(() => {
    const groups = {};
    products.forEach(p => { const s = p.supplier || 'ספק לא ידוע'; (groups[s] ||= []).push(p); });
    return Object.entries(groups).map(([name, items]) => {
      const toOrder = items.filter(p => orderQtyFor(p) > 0);
      const value = toOrder.reduce((a,p) => a + orderQtyFor(p) * (p.unitCost || 0), 0);
      const worstRank = Math.min(...items.map(p => p.statusRank ?? 4));
      const orders = ordersEnriched.filter(o => o.supplier === name);
      const ships = activeShipsBySupplier[name] || [];
      const nextShip = ships.find(s => s.arr) || null;
      const pb = purchBySupplier[name] || null;
      const rel = supplierReliability[name] || null;
      const leadInfo = leadFor(name);
      const lead = leadInfo.months;
      const lastPo = [pb?.lastPoDate, ...orders.map(o => o.orderDate ? toIsoDate(parseFlexDate(o.orderDate)) : '')].filter(Boolean).sort().pop() || '';
      return {
        name, items, toOrder, value, worstRank,
        worst: ['now','soon','watch','unknown','ok'][worstRank] || 'ok',
        draftCount: items.filter(p => draftQty[p.key] != null).length,
        ordersCount: orders.length, ordersLate: orders.filter(o => o.isOverdue).length,
        ships, nextShip, shipDelayed: ships.some(s => s.delayDays > 0),
        pb, rel, lead, leadInfo, lastPo, ownMade: name === OWN_MADE, phasing: orderBlock.suppliers[name] === 'phasing',
        actualLeadDays: leadInfo.st?.median ?? rel?.avgLeadDays ?? null,
      };
    }).sort((a,b) => (a.phasing - b.phasing) || (b.ownMade - a.ownMade) || a.worstRank - b.worstRank || b.value - a.value || (b.pb?.spend12||0) - (a.pb?.spend12||0));
  }, [products, draftQty, ordersEnriched, activeShipsBySupplier, purchBySupplier, supplierReliability, leadTimeMap, leadTime, leadStats, leadAddTransit, orderBlock]);
  const vendorObj = vendor ? vendors.find(v => v.name === vendor) : null;
  const setDraftFor = (p, val) => {
    const next = { ...draftQty };
    if (val === '' || val == null) delete next[p.key];
    else next[p.key] = Math.max(0, Math.round(Number(val) || 0));
    saveDraft(next);
  };
  const clearVendorDraft = (v) => { const next = { ...draftQty }; v.items.forEach(p => delete next[p.key]); saveDraft(next); };
  const copyVendorList = async (v) => {
    const lines = v.items.filter(p => orderQtyFor(p) > 0).map(p => `${p.sku||p.key}\t${orderQtyFor(p)}\t${p.name}`).join('\n');
    try { await navigator.clipboard.writeText(lines); setCopiedVendor(v.name); setTimeout(() => setCopiedVendor(null), 2500); }
    catch { setCopiedVendor('error'); }
  };

  // ── Supplier spend trend — from the "ספקים" expense file ──
  // Monthly spend per supplier: last 3 full months vs the 3 before, plus 12-month total.
  // Spend per supplier from the supplier invoice lines (₪, credits net out) — calendar months.
  const supplierSpend = useMemo(() => {
    if (!purchaseLines.length) return [];
    const now = new Date();
    const months = [];
    for (let i = excludeCurrentMonth ? 12 : 11; i >= (excludeCurrentMonth ? 1 : 0); i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
    }
    const last3 = new Set(months.slice(-3)), prev3 = new Set(months.slice(-6,-3)), last12 = new Set(months);
    const by = {};
    purchaseLines.forEach(l => {
      const m = (l.d || '').slice(0, 7); if (!last12.has(m)) return;
      const name = l.s || 'לא ידוע';
      const x = by[name] ||= { name, last3:0, prev3:0, last12:0, series:{} };
      const v = (l.tot || 0) * (l.rate || 1);
      x.last12 += v; x.series[m] = (x.series[m]||0) + v;
      if (last3.has(m)) x.last3 += v;
      if (prev3.has(m)) x.prev3 += v;
    });
    return Object.values(by)
      .map(x => ({ ...x, changePct: x.prev3>0 ? (x.last3-x.prev3)/x.prev3*100 : null, sparkline: months.map(m=>({m, v:x.series[m]||0})) }))
      .filter(x => x.last12 > 0)
      .sort((a,b) => b.last12 - a.last12);
  }, [purchaseLines, excludeCurrentMonth]);

  // ── Open POs priced away from the catalog ──
  const poPriceDeviations = useMemo(() => ordersEnriched
    .filter(o => o.poPriceDiffPct!=null && Math.abs(o.poPriceDiffPct) >= 3)
    .sort((a,b) => Math.abs(b.poPriceDiffPct) - Math.abs(a.poPriceDiffPct)), [ordersEnriched]);

  // ── Supplier order draft (supplier-facing — no internal ABC/coverage data) ──
  const exportSupplierDraft = (grp) => {
    const items = grp.items.filter(p=>p.suggestedOrder>0);
    if (!items.length) return;
    const dateStr = new Date().toLocaleDateString('he-IL');
    let body = `<h2 style="font-family:Calibri;font-size:16px">הזמנת רכש — ${escHtml(grp.name)}</h2><p style="font-family:Calibri;font-size:12px">תאריך: ${dateStr}</p>`;
    body += `<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Calibri;font-size:12px;direction:rtl"><thead><tr style="background:#1e293b;color:#fff"><th>#</th><th>מק"ט</th><th>תאור</th><th>כמות</th><th>מחיר יחידה</th><th>סה"כ</th><th>מטבע</th></tr></thead><tbody>`;
    const totals = {};
    items.forEach((p,i) => {
      const cur = p.currency || 'ILS';
      const line = p.unitCostOriginal ? p.suggestedOrder*p.unitCostOriginal : null;
      if (line!=null) totals[cur] = (totals[cur]||0) + line;
      body += `<tr><td style="text-align:center">${i+1}</td><td>${escHtml(p.sku||p.name)}</td><td>${escHtml(p.name)}</td><td style="text-align:center;font-weight:bold">${p.suggestedOrder}${p.packSize>1 ? `<br><span style="font-weight:normal;font-size:11px">${escHtml(packText(p, p.suggestedOrder).slice(2))}</span>` : ''}</td><td style="text-align:center">${p.unitCostOriginal!=null?p.unitCostOriginal.toFixed(2):''}</td><td style="text-align:center">${line!=null?line.toFixed(2):''}</td><td style="text-align:center">${cur}</td></tr>`;
    });
    Object.entries(totals).forEach(([cur,amt]) => {
      body += `<tr style="font-weight:bold;background:#f1f5f9"><td colspan="5" style="text-align:left">סה"כ (${cur})</td><td style="text-align:center">${amt.toFixed(2)}</td><td style="text-align:center">${cur}</td></tr>`;
    });
    body += `</tbody></table>`;
    const safeName = grp.name.replace(/[\\/:*?"<>|]/g,'_');
    downloadXls('הזמנה', body, `הזמנה_${safeName}_${dateStr.replace(/[./]/g,'-')}.xls`);
  };
  // After sending a draft: record its lines as open orders, so the next
  // calculation already counts them as "on the way" and nothing is ordered twice.
  const registerSupplierDraftAsOrders = (grp) => {
    const items = grp.items.filter(p=>p.suggestedOrder>0);
    if (!items.length) return;
    if (!window.confirm(`לרשום ${items.length} שורות מ"${grp.name}" כהזמנות פתוחות? הן ייכנסו לחישוב כ"בדרך".`)) return;
    const todayIso = new Date().toISOString().slice(0,10);
    const lt = grp.items[0]?.effectiveLeadTime ?? leadTime;
    const exp = new Date(); exp.setDate(exp.getDate() + Math.round(lt*30));
    const added = items.map((p,i) => ({
      id: Date.now().toString(36)+i+Math.random().toString(36).slice(2,6),
      productKey: p.key, productName: p.name, supplier: grp.name==='ספק לא ידוע' ? '' : grp.name,
      orderedQty: p.suggestedOrder, orderDate: todayIso, expectedDate: exp.toISOString().slice(0,10),
      status: 'ordered', poNumber: '', notes: 'נרשם מטיוטת הזמנה', value: p.orderCostOriginal||0,
    }));
    saveOrders([...openOrders, ...added]);
  };

  // ─── Manager PDF report ──────────────────────────────────────
  // jsPDF's built-in fonts have no Hebrew glyphs, so the report is built as a
  // styled HTML element and rasterized via html2canvas into the PDF as an
  // image — the only reliable way to get correct Hebrew/RTL text into a PDF
  // without embedding a custom font.
  const generatePDFReport = async () => {
    setPdfGenerating(true);
    try {
      // bundled with the site, loaded only when a report is made (no outside CDN)
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const criticalItems = products.filter(p=>p.risk==='critical').sort((a,b)=>(b.orderCost||0)-(a.orderCost||0)).slice(0,15);
      const lowItems = products.filter(p=>p.risk==='low').sort((a,b)=>(b.orderCost||0)-(a.orderCost||0)).slice(0,15);
      const topSuppliers = supplierGroups.filter(g=>g.totalUnits>0).slice(0,8);
      const dateStr = new Date().toLocaleDateString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric' });

      const container = document.createElement('div');
      container.style.cssText = 'position:fixed;top:-10000px;right:-10000px;width:780px;background:#fff;direction:rtl;font-family:Arial,sans-serif;color:#0f172a;padding:32px;';
      const rowHtml = (p) => `<tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:6px 8px;font-size:11px;">${p.name||''}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:center;">${p.abc||''}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:center;">${p.supplier||'—'}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:center;">${p.currentStock??'—'}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:center;font-weight:bold;color:${p.risk==='critical'?'#dc2626':'#d97706'};">${p.suggestedOrder.toLocaleString()}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:center;">${p.orderCostOriginal?formatUnitCost(Math.round(p.orderCostOriginal),p.currency):'—'}</td>
      </tr>`;
      const tableHead = `<tr style="background:#1e293b;color:#fff;"><th style="padding:6px 8px;font-size:11px;text-align:right;">מוצר</th><th style="padding:6px 8px;font-size:11px;">ABC</th><th style="padding:6px 8px;font-size:11px;">ספק</th><th style="padding:6px 8px;font-size:11px;">מלאי</th><th style="padding:6px 8px;font-size:11px;">להזמין</th><th style="padding:6px 8px;font-size:11px;">עלות</th></tr>`;

      container.innerHTML = `
        <div style="text-align:center;margin-bottom:24px;border-bottom:3px solid #1e293b;padding-bottom:16px;">
          <h1 style="font-size:22px;margin:0 0 4px;">דוח תכנון רכש</h1>
          <p style="font-size:12px;color:#64748b;margin:0;">${dateStr}</p>
        </div>
        <div style="display:flex;gap:12px;margin-bottom:24px;">
          <div style="flex:1;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:24px;font-weight:bold;color:#dc2626;">${riskCounts.critical}</div>
            <div style="font-size:11px;color:#7f1d1d;">קריטי — הזמן מיד</div>
          </div>
          <div style="flex:1;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:24px;font-weight:bold;color:#d97706;">${riskCounts.low}</div>
            <div style="font-size:11px;color:#78350f;">מלאי נמוך</div>
          </div>
          <div style="flex:1;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:24px;font-weight:bold;color:#1d4ed8;">${totalOrderUnits.toLocaleString()}</div>
            <div style="font-size:11px;color:#1e3a8a;">יח' להזמנה</div>
          </div>
          <div style="flex:1;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:12px;text-align:center;">
            <div style="font-size:20px;font-weight:bold;color:#059669;">${formatShort(totalOrderCost)}</div>
            <div style="font-size:11px;color:#064e3b;">עלות הזמנה משוערת</div>
          </div>
        </div>
        ${blockedCurrencies.length ? `<p style="margin:-12px 0 20px;font-size:11px;color:#b45309;text-align:center;">⚠ הסכום הכולל אינו כולל עלויות ב-${blockedCurrencies.join('/')} (אין שער חליפין מוגדר בהגדרות)</p>` : ''}
        ${criticalItems.length ? `<h2 style="font-size:15px;margin:20px 0 8px;color:#dc2626;">⛔ פריטים קריטיים — הזמן מיד (${criticalItems.length})</h2>
        <table style="width:100%;border-collapse:collapse;"><thead>${tableHead}</thead><tbody>${criticalItems.map(rowHtml).join('')}</tbody></table>` : ''}
        ${lowItems.length ? `<h2 style="font-size:15px;margin:20px 0 8px;color:#d97706;">⚠ מלאי נמוך (${lowItems.length})</h2>
        <table style="width:100%;border-collapse:collapse;"><thead>${tableHead}</thead><tbody>${lowItems.map(rowHtml).join('')}</tbody></table>` : ''}
        ${topSuppliers.length ? `<h2 style="font-size:15px;margin:20px 0 8px;">📦 ספקים מובילים להזמנה</h2>
        <table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#1e293b;color:#fff;"><th style="padding:6px 8px;font-size:11px;text-align:right;">ספק</th><th style="padding:6px 8px;font-size:11px;">פריטים</th><th style="padding:6px 8px;font-size:11px;">יח'</th><th style="padding:6px 8px;font-size:11px;">עלות</th></tr></thead><tbody>
          ${topSuppliers.map(g => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:6px 8px;font-size:11px;">${g.name}</td><td style="padding:6px 8px;font-size:11px;text-align:center;">${g.items.filter(p=>p.suggestedOrder>0).length}</td><td style="padding:6px 8px;font-size:11px;text-align:center;">${g.totalUnits.toLocaleString()}</td><td style="padding:6px 8px;font-size:11px;text-align:center;">${Object.entries(g.costByCurrency).map(([cur,amt])=>formatUnitCost(Math.round(amt),cur==='ILS'?null:cur)).join(' + ')}</td></tr>`).join('')}
        </tbody></table>` : ''}
        <p style="margin-top:24px;font-size:10px;color:#94a3b8;text-align:center;">נוצר אוטומטית על ידי BizData Pro</p>
      `;
      document.body.appendChild(container);

      const canvas = await html2canvas(container, { scale: 2, backgroundColor: '#ffffff' });
      document.body.removeChild(container);

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = 210, pageHeight = 297;
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight, position = 0;
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      pdf.save('דוח_תכנון_רכש_'+new Date().toLocaleDateString('he-IL').replace(/\//g,'-')+'.pdf');
    } catch (e) {
      console.error('PDF generation failed:', e);
      alert('יצירת ה-PDF נכשלה — נסה שוב.');
    } finally {
      setPdfGenerating(false);
    }
  };

  const ABCBadge = ({cls, xyz, abcXyz}) => {
    const abcStyle = {
      A: isDarkMode?'bg-orange-500/20 text-orange-300 border-orange-500/40':'bg-orange-50 text-orange-700 border-orange-300',
      B: isDarkMode?'bg-blue-500/20 text-blue-300 border-blue-500/30':'bg-blue-50 text-blue-700 border-blue-200',
      C: isDarkMode?'bg-slate-600/40 text-slate-400 border-slate-600':'bg-slate-100 text-slate-500 border-slate-200',
    };
    const xyzStyle = {
      X: isDarkMode?'text-emerald-400':'text-emerald-600',
      Y: isDarkMode?'text-orange-400':'text-orange-600',
      Z: isDarkMode?'text-red-400':'text-red-600',
    };
    const tooltips = {
      AX:'ערך גבוה + ביקוש קבוע — רכש שגרתי אוטומטי',
      AY:'ערך גבוה + ביקוש משתנה — דרוש מעקב',
      AZ:'ערך גבוה + ביקוש אי-סדיר — סיכון גבוה',
      BX:'ערך בינוני + ביקוש קבוע',
      BY:'ערך בינוני + ביקוש משתנה',
      BZ:'ערך בינוני + ביקוש אי-סדיר',
      CX:'ערך נמוך + ביקוש קבוע — שקול הפסקה',
      CY:'ערך נמוך + ביקוש משתנה',
      CZ:'ערך נמוך + ביקוש אי-סדיר — שקול ביטול',
    };
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border cursor-help gap-0.5 ${abcStyle[cls]||abcStyle.C}`}
        title={tooltips[abcXyz]||abcXyz}>
        {cls}<span className={`text-[10px] ${xyzStyle[xyz]||''}`}>{xyz||''}</span>
      </span>
    );
  };
const SeasonalityButton = (p) => (
                      <div className="relative" style={{lineHeight:0}}>
                            <button
                              onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();setSeasonHover(prev=>prev?.key===p.key?null:{key:p.key,rect:r});}}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${isDarkMode?'text-blue-300 hover:bg-slate-700':'text-blue-700 hover:bg-blue-50'}`}>
                              <Calendar className="w-3.5 h-3.5"/> עונתיות לפי חודש ושנה
                            </button>
                            {seasonHover?.key===p.key && (
                              <div className={`rounded-2xl border shadow-2xl text-right ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}
                                onClick={e=>e.stopPropagation()}
                                style={{
                                  position:'fixed',
                                  lineHeight:'normal',
                                  zIndex:9999,
                                  width:'max-content',
                                  padding:'16px',
                                  ...(seasonHover?.rect ? {
                                    // Open upward if enough space, else downward
                                    ...(seasonHover.rect.top > 350
                                      ? { bottom: window.innerHeight - seasonHover.rect.top + 8 }
                                      : { top: seasonHover.rect.bottom + 8 }),
                                    // Position so popup stays within viewport
                                    ...(()=>{
                                      const popupW = Math.min(
                                        24 * 36 + 60,  // max: 24 months * 36px + year col
                                        window.innerWidth - 16
                                      );
                                      const wantedRight = window.innerWidth - seasonHover.rect.right + 8;
                                      const right = Math.max(8, Math.min(wantedRight, window.innerWidth - popupW - 8));
                                      return { right };
                                    })(),
                                  } : { top:100, right:8 })
                                }}>
                                {/* Header */}
                                <div className="flex items-center justify-between mb-3 gap-3">
                                  <p className={`text-sm font-bold shrink-0 ${isDarkMode?'text-white':'text-slate-800'}`}>עונתיות חודשית</p>
                                  <p className={`text-xs truncate ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{p.name}</p>
                                  <button
                                    onClick={e=>{e.stopPropagation();setSeasonHover(null);}}
                                    className={`shrink-0 p-1 rounded-full transition-colors ${isDarkMode?'hover:bg-slate-700 text-slate-400 hover:text-white':'hover:bg-slate-100 text-slate-400 hover:text-slate-700'}`}>
                                    <X className="w-4 h-4"/>
                                  </button>
                                </div>
                                {/* Table: months as columns, years as rows */}
                                {(() => {
                                  // Build: months as columns (ינו-דצמ order), years as rows
                                  const monthOrder = ['ינו','פבר','מרץ','אפר','מאי','יונ','יול','אוג','ספט','אוק','נוב','דצמ'];
                                  const monthFull  = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];

                                  // Parse all entries: {year, month, qty}
                                  const cells = {}; // cells[year][monthAbbr] = qty
                                  Object.entries(p.monthlyData||{}).forEach(([date, qty]) => {
                                    if (!qty || !date) return;
                                    const hyphen = date.indexOf('-');
                                    if (hyphen === -1) return;
                                    const mon = date.slice(0, hyphen);
                                    const yrRaw = date.slice(hyphen + 1);
                                    const yr = yrRaw.length <= 2 ? '20' + yrRaw.padStart(2,'0') : yrRaw;
                                    if (!cells[yr]) cells[yr] = {};
                                    cells[yr][mon] = (cells[yr][mon]||0) + qty;
                                  });

                                  const years = Object.keys(cells).sort();
                                  if (!years.length) return <p className={`text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין נתונים</p>;

                                  // Only include months that have data in at least one year
                                  const activeMons = monthOrder.filter(m => years.some(yr => cells[yr]?.[m]));

                                  return (
                                    <table className="border-collapse text-right" style={{tableLayout:'auto'}}>
                                      <thead>
                                        <tr>
                                          <th className={`text-xs pb-2 pr-3 text-right ${isDarkMode?'text-slate-400':'text-slate-500'}`} style={{minWidth:'48px'}}>שנה</th>
                                          {activeMons.map(m=>(
                                            <th key={m} className={`text-xs pb-2 text-center font-semibold px-2 ${isDarkMode?'text-slate-300':'text-slate-600'}`} style={{minWidth:'32px'}}>{m}</th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {years.map((yr,ri)=>(
                                          <tr key={yr} className={ri>0?`border-t ${isDarkMode?'border-slate-700':'border-slate-100'}`:''}>
                                            <td className={`text-xs font-bold py-1.5 pr-3 ${isDarkMode?'text-slate-200':'text-slate-700'}`}>{yr}</td>
                                            {activeMons.map(m=>{
                                              const qty = cells[yr]?.[m];
                                              const avg = p.avgMonthly||1;
                                              const ratio = qty ? qty/avg : 0;
                                              const bg = !qty?''
                                                :ratio>=1.3?(isDarkMode?'bg-emerald-500/25':'bg-emerald-50')
                                                :ratio>=1.1?(isDarkMode?'bg-emerald-500/10':'bg-emerald-50/40')
                                                :ratio>=0.8?''
                                                :ratio>=0.5?(isDarkMode?'bg-orange-500/15':'bg-orange-50')
                                                :(isDarkMode?'bg-red-500/15':'bg-red-50');
                                              const tc = !qty?(isDarkMode?'text-slate-700':'text-slate-300')
                                                :ratio>=1.2?(isDarkMode?'text-emerald-300':'text-emerald-700')
                                                :ratio>=0.8?(isDarkMode?'text-slate-200':'text-slate-700')
                                                :ratio>=0.5?(isDarkMode?'text-orange-300':'text-orange-700')
                                                :(isDarkMode?'text-red-400':'text-red-600');
                                              return (
                                                <td key={m} className={`text-center py-1.5 px-2 text-xs font-semibold rounded-sm ${bg} ${tc}`}>
                                                  {qty||'—'}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        ))}
                                        {years.length>1 && (
                                          <tr className={`border-t-2 ${isDarkMode?'border-slate-600':'border-slate-300'}`}>
                                            <td className={`text-xs font-bold py-2 pr-3 ${isDarkMode?'text-slate-300':'text-slate-700'}`}>ממוצע</td>
                                            {activeMons.map(m=>{
                                              const vals = years.map(yr=>cells[yr]?.[m]).filter(Boolean);
                                              const avg = vals.length ? Math.round(vals.reduce((a,b)=>a+b,0)/vals.length) : 0;
                                              return (
                                                <td key={m} className={`text-center py-2 px-2 text-xs font-bold ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                                                  {avg||'—'}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        )}
                                      </tbody>
                                    </table>
                                  );
                                })()}
                                {/* Legend */}
                                <div className={`flex items-center gap-4 mt-3 pt-3 border-t text-xs ${isDarkMode?'border-slate-700 text-slate-400':'border-slate-100 text-slate-500'}`}>
                                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-400/60 inline-block"/>שיא</span>
                                  <span className="flex items-center gap-1.5"><span className={`w-3 h-3 rounded inline-block ${isDarkMode?'bg-slate-600':'bg-slate-200'}`}/>ממוצע</span>
                                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-orange-400/60 inline-block"/>שפל</span>
                                  <span className={`mr-auto text-[10px] opacity-60`}>כמויות בפועל</span>
                                </div>
                              </div>
                            )}
                          </div>
);

  // Resize handle: sits on a <th>, lets you drag to resize, double-click to auto-fit.
  const renderColResizeHandle = (key, items) => (
    <div
      onMouseDown={e=>handleColResizeStart(key, e)}
      onClick={e=>{e.preventDefault(); e.stopPropagation();}}
      onDoubleClick={e=>{e.preventDefault(); e.stopPropagation(); autoFitProcColumn(key, items);}}
      title="גרור לשינוי רוחב · לחיצה כפולה להתאמה אוטומטית"
      style={{ position:'absolute', insetInlineEnd:-4, top:0, bottom:0, width:8, cursor:'col-resize', zIndex:5 }}
      className="group/resize"
    >
      <div className={`h-full w-px mx-auto ${isDarkMode?'bg-slate-700 group-hover/resize:bg-blue-400':'bg-slate-200 group-hover/resize:bg-blue-400'}`}/>
    </div>
  );
  // Shared header row — used by the main "by product" table AND every per-supplier
  // table, so column widths/behavior stay perfectly consistent everywhere.
  const renderProcTableHeader = (items) => (
    <tr>
      {PROC_COL_KEYS.map(key => {
        const extraCls = key==='order' ? `font-bold ${isDarkMode?'text-slate-100':'text-slate-800'}` : '';
        const sortKeyMap = { name:'name', supplier:'supplier', status:'statusRank', avg:'avgMonthly', stock:'currentStock', coverage:'effectiveCoverDays', order:'suggestedOrder' };
        const sortKey = sortKeyMap[key];
        return (
          <th key={key}
            data-colkey={key}
            className={`px-4 py-2.5 relative whitespace-nowrap select-none ${sortKey?`cursor-pointer hover:text-blue-500`:''} ${extraCls}`}
            style={{ width: colWidths[key], maxWidth: colWidths[key] }}
            onClick={sortKey ? ()=>reqSort(sortKey) : undefined}>
            {PROC_COL_LABELS[key]}{sortKey && <SortIcon colKey={sortKey} sortConfig={sortConfig}/>}
            {renderColResizeHandle(key, items)}
          </th>
        );
      })}
    </tr>
  );

// One row = one decision. Name (+ABC, SKU, a single note), how much to
// order, one status, stock + on the way, coverage, average, supplier.
// Everything else lives in the product drawer (click the row).
const renderProductRow = (p) => {
                const isEditing = editingStock===p.key;
                const st = p.status || procStatus(p);
                const chip = p.chip;
                const coverPct = p.effectiveCoverDays!=null ? Math.min(100, p.effectiveCoverDays/((p.effectiveLeadTime+monthsToStock)*30||1)*100) : 0;
                const isSel = drawerKey===p.key;
                return (
                  <tr key={p.key}
                    onClick={()=>setDrawerKey(p.key)}
                    onKeyDown={e=>{ if (e.key==='Enter' && e.target===e.currentTarget) setDrawerKey(p.key); }}
                    tabIndex={0}
                    aria-label={`${p.name} — פתח פרטים`}
                    className={`transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isSel?(isDarkMode?'bg-slate-700/60':'bg-blue-50/70'):(isDarkMode?'hover:bg-slate-700/40':'hover:bg-slate-50')}`}>
                    {/* Name */}
                    <td className="px-4 py-3 overflow-hidden">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className={`font-semibold text-sm truncate ${isDarkMode?'text-slate-100':'text-slate-800'}`} title={p.name}>{p.name}</p>
                        <span title={`סיווג ${p.abcXyz}`} className={`shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600'}`}>{p.abc}</span>
                        {p.outlierPending>0 && <span title="יש עסקה חריגה שמחכה להחלטה — פתח את המוצר" className={`shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>עסקה חריגה</span>}
                        {p.outlierCapped>0 && !p.outlierPending && <span title="עסקה חריגה נכללת בממוצע בגודל רגיל" className={`shrink-0 text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls('muted',isDarkMode)}`}>ממוצע מתוקן</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-1 min-w-0">
                        {p.sku&&p.sku!==p.name&&<span className={`text-xs font-mono shrink-0 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{p.sku}</span>}
                        {chip && <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded truncate ${procChipCls(chip.k, isDarkMode)}`}>{chip.t}</span>}
                      </div>
                    </td>
                    {/* Order */}
                    <td className="px-4 py-3">
                      {p.suggestedOrder>0 ? (
                        <div className="flex flex-col">
                          <span className={`text-lg font-bold tabular-nums leading-tight ${isDarkMode?'text-white':'text-slate-900'}`}>{p.suggestedOrder.toLocaleString()} <span className="text-xs font-medium opacity-60">יח׳</span></span>
                          {p.packSize > 1 && <span className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{packText(p, p.suggestedOrder)}</span>}
                          {p.orderCost ? <span className={`text-xs tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{formatShort(p.orderCost)}</span>
                            : p.costCurrencyBlocked ? <span className={`text-xs ${isDarkMode?'text-orange-300':'text-orange-700'}`} title="חסר שער חליפין בהגדרות">חסר שער {p.costCurrencyBlocked}</span> : null}
                        </div>
                      ) : <span className={`text-sm ${isDarkMode?'text-slate-500':'text-slate-400'}`}>—</span>}
                    </td>
                    {/* Status */}
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${procStatusCls(st, isDarkMode)}`}>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{background: procDotColor[st]}}/>
                        {PROC_STATUS_LABEL[st]}
                      </span>
                    </td>
                    {/* Stock (editable) + on the way */}
                    <td className="px-4 py-3" onClick={e=>e.stopPropagation()}>
                      {isEditing ? (
                        <input type="number" autoFocus defaultValue={p.currentStock??''} aria-label="מלאי נוכחי"
                          onBlur={e=>{saveStock(p.key,e.target.value);setEditingStock(null);}}
                          onKeyDown={e=>{if(e.key==='Enter'){saveStock(p.key,e.target.value);setEditingStock(null);}if(e.key==='Escape')setEditingStock(null);}}
                          style={isDarkMode?{background:'#1e293b',color:'#f1f5f9',borderColor:'#3b82f6'}:{}}
                          className="w-24 px-2 py-1.5 border-2 border-blue-500 rounded-lg text-sm text-right focus:outline-none" placeholder="0"
                        />
                      ) : (
                        <button type="button" onClick={()=>setEditingStock(p.key)} title="לחץ לעריכת המלאי"
                          className={`flex flex-col items-start text-right rounded-lg px-2 py-1 -mx-2 transition-colors ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-100'}`}>
                          {p.currentStock!==null ? (
                            <span className={`text-sm font-semibold tabular-nums ${p.currentStock<=0?(isDarkMode?'text-red-300':'text-red-700'):(isDarkMode?'text-slate-100':'text-slate-800')}`}>{p.currentStock.toLocaleString()} יח׳</span>
                          ) : (
                            <span className={`text-sm ${isDarkMode?'text-slate-400':'text-slate-500'}`}>הזן מלאי</span>
                          )}
                          <span className={`text-xs ${p.overdue?(isDarkMode?'text-red-300':'text-red-700'):(isDarkMode?'text-slate-400':'text-slate-500')}`}>
                            {p.incomingQty>0 ? `+ ${p.incomingQty.toLocaleString()} בדרך` : 'אין בדרך'}
                          </span>
                        </button>
                      )}
                    </td>
                    {/* Coverage (stock + on the way) */}
                    <td className="px-4 py-3">
                      {p.effectiveCoverDays!=null ? (
                        <div className="flex flex-col gap-1.5">
                          <span className={`text-sm font-semibold tabular-nums ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{p.effectiveCoverDays.toLocaleString()} יום</span>
                          <div className={`h-1.5 w-24 rounded-full overflow-hidden ${isDarkMode?'bg-slate-700':'bg-slate-200'}`}>
                            <div className="h-full rounded-full" style={{ width: coverPct.toFixed(0)+'%', background: procDotColor[st] }}/>
                          </div>
                        </div>
                      ) : <span className={`text-sm ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{p.avgMonthly>0?'—':'אין מכירות'}</span>}
                    </td>
                    {/* Average */}
                    <td className={`px-4 py-3 text-sm tabular-nums ${isDarkMode?'text-slate-300':'text-slate-700'}`}>
                      {p.avgMonthly>0 ? `${p.avgMonthly.toFixed(1)} יח׳` : '—'}
                    </td>
                    {/* Supplier */}
                    <td className="px-4 py-3 overflow-hidden">
                      <span className={`text-sm truncate block ${isDarkMode?'text-slate-300':'text-slate-600'}`} title={p.supplier||''}>{p.supplier||'—'}</span>
                    </td>
                  </tr>
                );
};

  // ── Product drawer — every detail that used to crowd the row ──
  const renderProductDrawer = () => {
    const p = drawerKey ? productsAll.find(x=>x.key===drawerKey) : null;
    if (!p) return null;
    const st = p.status || procStatus(p);
    const buffer = Math.max(p.safetyStock||0, p.minStock||0);
    const horizon = p.effectiveLeadTime + monthsToStock;
    const need = Math.max(0, Math.ceil((p.projectedDemand||0) + buffer - (p.currentStock??0) - (p.incomingQty||0)));
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const card = isDarkMode?'bg-slate-900/60':'bg-slate-50';
    const productOrders = ordersEnriched.filter(o => (o.productKey||o.productName)===p.key || o.productKey===p.sku || o.productName===p.name);
    const calcRows = [
      { label: `צפי מכירות ל-${horizon} חודשים (אספקה ${p.effectiveLeadTime} + יעד ${monthsToStock})${p.seasonalApplied?' · לפי עונתיות':''}`, value: `${Math.round(p.projectedDemand||0).toLocaleString()} יח׳` },
      { label: p.minStock>p.safetyStock ? `מלאי ביטחון — מינימום מ-Priority` : `מלאי ביטחון (רמת שירות ${p.serviceLevel}%)`, value: `+ ${buffer.toLocaleString()} יח׳` },
      { label: 'פחות מלאי קיים', value: `− ${Math.max(0,p.currentStock??0).toLocaleString()} יח׳` },
      { label: 'פחות מה שבדרך', value: `− ${(p.incomingQty||0).toLocaleString()} יח׳` },
      { label: 'חסר', value: `${need.toLocaleString()} יח׳` },
      ...(p.moq || p.packSize > 1 ? [{ label: `אחרי עיגול ${[p.moq ? `למינימום הזמנה (${p.moq})` : '', p.packSize > 1 ? `לאריזות של ${p.packSize}` : ''].filter(Boolean).join(' ו')}`, value: `${p.suggestedOrder.toLocaleString()} יח׳${p.packSize > 1 ? ` (${packText(p, p.suggestedOrder).slice(2)})` : ''}`, total:true }] : [{ label: 'להזמין', value: `${p.suggestedOrder.toLocaleString()} יח׳`, total:true }]),
    ];
    // ── the product card: a fixed head (name, status, key numbers, tabs) + four tabs ──
    const sLines = linesBySku[p.sku] || linesBySku[p.key] || [];
    const back90 = new Date(Date.now() - 90*DAY_MS).toISOString().slice(0,10);
    const sale90 = sLines.reduce((a, l) => (l.d >= back90 && l.q > 0 && l.v > 0) ? { q: a.q + l.q, v: a.v + l.v } : a, { q: 0, v: 0 });
    const avgSale = sale90.q >= 2 ? sale90.v / sale90.q : null;
    const marginPct = avgSale && p.unitCost > 0 ? Math.round((1 - p.unitCost / avgSale) * 100) : null;
    const plFlag = priceCheckRows.find(r => r.k === (p.sku || p.key));
    const navList = filtered.filter(x => !x.isGroup && x.key);
    const navIdx = navList.findIndex(x => x.key === p.key);
    const goNav = (d) => { const n = navList[navIdx + d]; if (n) setDrawerKey(n.key); };
    const kitParts = procBom[p.sku] || null;
    const usedIn = Object.entries(procBom).filter(([, parts]) => parts.some(c => c.k === p.sku)).map(([k, parts]) => ({ k, q: parts.find(c => c.k === p.sku)?.q || 1, name: productsAll.find(x => x.sku === k)?.name || k }));
    const supCodes = Object.entries(supInfo.supPart || {}).map(([sup, m]) => ({ sup, code: m?.[p.sku] })).filter(x => x.code);
    const tabs = [['overview','סקירה'],['sales','מכירות ולקוחות'],['purch','רכש'],['stock','מלאי']];
    const tabOn = (t) => drawerTab === t;
    const keyNums = [
      ['מלאי', p.currentStock == null ? '—' : `${Math.round(p.currentStock).toLocaleString()}`, p.currentStock != null && p.currentStock <= 0],
      ['בדרך', p.incomingQty ? `${Math.round(p.incomingQty).toLocaleString()}` : '—', false],
      ['מספיק ל-', p.effectiveCoverDays != null ? `${p.effectiveCoverDays} יום` : '—', p.effectiveCoverDays != null && p.effectiveCoverDays < 30],
      ['בחודש (ממוצע)', p.demandMonthly != null ? `${Math.round(p.demandMonthly * 10) / 10}` : (p.avgMonthly != null ? `${Math.round(p.avgMonthly * 10) / 10}` : '—'), false],
      ['מחיר קנייה', p.unitCostOriginal != null ? formatUnitCost(p.unitCostOriginal, p.currency) : '—', false],
      ['רווח גולמי', marginPct != null ? `${marginPct}%` : '—', marginPct != null && marginPct < 15],
    ];
    // one chart: units sold per month (this year vs a year earlier), stock at month end, the forecast ahead
    const chartData = (() => {
      const byYm = {};
      if (sLines.length) sLines.forEach(l => { const ym = l.d.slice(0,7); byYm[ym] = (byYm[ym]||0) + l.q; });
      else Object.entries(p.monthlyData||{}).forEach(([mk,q]) => { const [m,y] = mk.split('-'); const mi = HebrewMonthsReverse[m]; if (mi) byYm[`20${y}-${String(mi).padStart(2,'0')}`] = q; });
      if (!Object.keys(byYm).length) return null;
      const stockEnd = {}; (stockTl[p.sku] || []).forEach(x => { stockEnd[x.d.slice(0,7)] = x.q; });
      const now = new Date(), rows = [];
      const ymOf = (y, m) => `${y}-${String(m+1).padStart(2,'0')}`;
      for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const ym = ymOf(d.getFullYear(), d.getMonth()); const prev = ymOf(d.getFullYear()-1, d.getMonth());
        rows.push({ label: `${MONTH_ABBR_LABELS_SHORT[d.getMonth()]}`, cur: byYm[ym] != null ? Math.round(byYm[ym]) : 0, prev: byYm[prev] != null ? Math.round(byYm[prev]) : null, stock: stockEnd[ym] ?? null, partial: i === 0 }); }
      const fc = p.demandMonthly ?? p.avgMonthly;
      if (fc > 0) for (let i = 1; i <= 3; i++) { const d = new Date(now.getFullYear(), now.getMonth() + i, 1); const prev = ymOf(d.getFullYear()-1, d.getMonth());
        rows.push({ label: MONTH_ABBR_LABELS_SHORT[d.getMonth()], fc: Math.round(fc), prev: byYm[prev] != null ? Math.round(byYm[prev]) : null }); }
      return rows;
    })();
    const sec = (title, children, hint) => (
      <section>
        <h3 className={`text-sm font-bold mb-2 ${strong}`}>{title}{hint && <span className={`mr-2 text-xs font-normal ${muted}`}>{hint}</span>}</h3>
        {children}
      </section>
    );
    // Portal to <body>: an animated (transformed) ancestor would otherwise
    // turn position:fixed into position-relative-to-that-ancestor.
    return createPortal(
      <div className={`fixed inset-0 z-50 ${isDarkMode?'dark':''}`} role="dialog" aria-modal="true" aria-label={`פרטי מוצר: ${p.name}`}
        onKeyDown={e=>{ if (e.key==='Escape') setDrawerKey(null); if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') { if (e.key==='ArrowRight') goNav(-1); if (e.key==='ArrowLeft') goNav(1); } }}>
        <div className="absolute inset-0 bg-slate-900/30" onClick={()=>setDrawerKey(null)}/>
        <aside className={`absolute top-0 bottom-0 left-0 w-full md:max-w-[780px] flex flex-col md:shadow-2xl animate-in slide-in-from-left duration-200 ${isDarkMode?'bg-slate-800 text-slate-200':'bg-white text-slate-700'}`} dir="rtl">
          {/* ── fixed head ── */}
          <div className={`shrink-0 px-5 pt-4 border-b ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h2 className={`text-lg font-bold leading-snug ${strong}`}>{p.name}</h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
                  <span className={`text-sm ${muted}`}>{[p.sku&&p.sku!==p.name?p.sku:null, p.supplier, `סיווג ${p.abcXyz}`].filter(Boolean).join(' · ')}</span>
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold ${procStatusCls(st, isDarkMode)}`}>
                    <span className="w-2 h-2 rounded-full" style={{background: procDotColor[st]}}/>{PROC_STATUS_LABEL[st]}
                  </span>
                  {p.chip && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${procChipCls(p.chip.k, isDarkMode)}`}>{p.chip.t}</span>}
                  {plFlag && <span title={plFlag.belowCost ? 'המחיר ללקוחות ב-90 הימים האחרונים נמוך מהעלות' : `העלות עלתה ${plFlag.costPct.toFixed(0)}% והמחיר ללקוחות ${plFlag.pricePct != null ? `${plFlag.pricePct.toFixed(0)}%` : 'לא השתנה'}`}
                    className={`text-xs font-semibold px-2 py-0.5 rounded ${procChipCls('now', isDarkMode)}`}>{plFlag.belowCost ? 'נמכר מתחת לעלות' : 'מחירון לעדכן'}</span>}
                </div>
              </div>
              {navIdx >= 0 && navList.length > 1 && (
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={()=>goNav(-1)} disabled={navIdx<=0} aria-label="המוצר הקודם" title="המוצר הקודם ברשימה (→)" className={`p-2 rounded-lg border disabled:opacity-30 ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-200 hover:bg-slate-50'}`}><ChevronRight className="w-4 h-4"/></button>
                  <span className={`text-[11px] tabular-nums ${muted}`}>{navIdx+1}/{navList.length}</span>
                  <button type="button" onClick={()=>goNav(1)} disabled={navIdx>=navList.length-1} aria-label="המוצר הבא" title="המוצר הבא ברשימה (←)" className={`p-2 rounded-lg border disabled:opacity-30 ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-200 hover:bg-slate-50'}`}><ChevronLeft className="w-4 h-4"/></button>
                </div>
              )}
              <button type="button" autoFocus onClick={()=>setDrawerKey(null)} aria-label="סגור" className={`p-2 rounded-lg border shrink-0 ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-200 hover:bg-slate-50'}`}><X className="w-4 h-4"/></button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
              {keyNums.map(([l, v, warn]) => (
                <div key={l} className={`rounded-lg px-2.5 py-1.5 ${card}`}>
                  <p className={`text-[10px] ${muted}`}>{l}</p>
                  <p className={`text-sm font-bold tabular-nums ${warn ? 'text-red-500' : strong}`}>{v}</p>
                </div>
              ))}
            </div>
            <div role="tablist" aria-label="לשוניות כרטיס מוצר" className={`flex gap-0.5 mt-3 mb-2 p-0.5 rounded-lg w-fit max-w-full overflow-x-auto [scrollbar-width:none] ${isDarkMode?'bg-slate-900':'bg-slate-100'}`}>
              {tabs.map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tabOn(k)} onClick={()=>setDrawerTab(k)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-md text-sm font-semibold whitespace-nowrap transition-colors ${tabOn(k) ? (isDarkMode?'bg-slate-700 text-white':'bg-white text-slate-900 shadow-sm') : (isDarkMode?'text-slate-400 hover:text-slate-200':'text-slate-500 hover:text-slate-800')}`}>{l}</button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="p-5 space-y-6">
          {tabOn('overview') && (<>
            {/* what to do */}
            <div className={`rounded-xl px-4 py-3 ${card}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div>
                  <p className={`text-xs ${muted}`}>המלצה</p>
                  <p className={`text-lg font-bold ${strong}`}>{p.currentStock===null ? 'חסר נתון מלאי' : p.suggestedOrder>0 ? `להזמין ${p.suggestedOrder.toLocaleString()} יח׳${p.packSize > 1 ? ` (${packText(p, p.suggestedOrder).slice(2)})` : ''}` : 'אין צורך להזמין עכשיו'}</p>
                  {p.suggestedOrder>0 && <p className={`text-xs ${muted}`}>עלות {p.orderCost ? formatShort(p.orderCost) : (p.orderCostOriginal ? formatUnitCost(Math.round(p.orderCostOriginal), p.currency) : '—')}{p.effectiveCoverDays!=null ? ` · המלאי + מה שבדרך מספיק ל-${p.effectiveCoverDays} יום` : ''}</p>}
                </div>
                {p.supplier && <button type="button" onClick={()=>{ setDrawerKey(null); setViewMode('suppliers'); setVendor(p.supplier); if (!isVisible) onShowPage?.(); }}
                  className={`mr-auto px-3 py-1.5 rounded-lg border text-xs font-semibold ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>עמוד הספק — כמויות ודף הזמנה</button>}
              </div>
                {(() => { // the morning reminder email lists this product every day while it is "order now" (A/B)
                  const key = p.sku || p.key, z = alertSnooze[key];
                  const today = new Date().toISOString().slice(0,10);
                  const active = z && (z.until ? z.until >= today : z.untilStock ? !((p.currentStock ?? 0) > (z.stock ?? 0)) : false);
                  const inMail = st === 'now' && /^[AB]/.test(p.abc || '');
                  if (!inMail && !active) return null;
                  const plus = (d) => new Date(Date.now() + d*86400000).toISOString().slice(0,10);
                  const btn = `text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-300 hover:bg-slate-50'}`;
                  return (
                    <div className={`mt-3 rounded-lg px-3 py-2.5 text-xs space-y-2 ${isDarkMode?'bg-slate-800':'bg-amber-50'}`}>
                      {active ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={strong}>לא מופיע בתזכורת הבוקר {z.until ? `עד ${isoToDisplay(z.until)}` : 'עד שייכנס מלאי'}</span>
                          <button type="button" onClick={()=>setAlertSnooze(key, null)} className={btn}>החזר לתזכורת</button>
                        </div>
                      ) : (
                        <>
                          <p className={strong}>מופיע כל בוקר בתזכורת במייל עד שתיפתח הזמנה או שהמלאי יעלה. החלטת לא להזמין כרגע?</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={muted}>אל תזכיר לי:</span>
                            <button type="button" onClick={()=>setAlertSnooze(key, { until: plus(7) })} className={btn}>שבוע</button>
                            <button type="button" onClick={()=>setAlertSnooze(key, { until: plus(30) })} className={btn}>חודש</button>
                            <button type="button" onClick={()=>setAlertSnooze(key, { untilStock: true, stock: p.currentStock ?? 0 })} className={btn}>עד שייכנס מלאי</button>
                            <button type="button" onClick={()=>setProductMark(key, 'mto')} className={btn} title="מוצר שמייצרים / מזמינים רק מול הזמנת לקוח — בלי מלאי, בלי המלצות ובלי התראות">לעולם לא — מוצר לפי הזמנה</button>
                            <label className={`inline-flex items-center gap-1 ${muted}`}>עד
                              <input type="date" min={plus(1)} onChange={e=>{ if (e.target.value) setAlertSnooze(key, { until: e.target.value }); }} className={`px-2 py-1 rounded-lg border ${isDarkMode?'border-slate-600 bg-slate-900':'border-slate-300 bg-white'}`}/>
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}
            </div>

            {chartData && (
              <section>
                <h3 className={`text-sm font-bold mb-1 ${strong}`}>מכירות ומלאי</h3>
                <p className={`text-[11px] mb-2 ${muted}`}>יחידות בחודש · כחול = 12 החודשים האחרונים (האחרון חלקי) · אפור = שנה קודמת · בהיר = תחזית{chartData.some(r => r.stock != null) ? ' · קו = מלאי בסוף החודש' : ''}</p>
                <div style={{height:200}} dir="ltr" className="max-md:pointer-events-none">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{top:4,right:4,left:-16,bottom:0}} barGap={1} barCategoryGap="18%">
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#eef2f7'}/>
                      <XAxis dataKey="label" tick={{fontSize:10}} reversed interval={0}/>
                      <YAxis yAxisId="q" tick={{fontSize:10}} allowDecimals={false} orientation="right"/>
                      {chartData.some(r => r.stock != null) && <YAxis yAxisId="s" tick={{fontSize:10}} allowDecimals={false} orientation="left" hide/>}
                      <RechartsTooltip formatter={(v, n) => [`${v} יח׳`, n==='cur'?'נמכר':n==='prev'?'שנה קודמת':n==='fc'?'תחזית':'מלאי']}/>
                      <Bar yAxisId="q" dataKey="prev" fill={isDarkMode?'#475569':'#dbe3ee'} radius={[2,2,0,0]} isAnimationActive={false}/>
                      <Bar yAxisId="q" dataKey="cur" stackId="now" fill="#2563eb" radius={[2,2,0,0]} isAnimationActive={false}/>
                      <Bar yAxisId="q" dataKey="fc" stackId="now" fill="#93c5fd" radius={[2,2,0,0]} isAnimationActive={false}/>
                      {chartData.some(r => r.stock != null) && <Line yAxisId="s" type="stepAfter" dataKey="stock" stroke="#f59e0b" strokeWidth={2} dot={false} connectNulls isAnimationActive={false}/>}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            <SubstitutePanel p={p} subs={substitutes} setSub={setSubstitute} productsAll={productsAll} stockMap={stockMap} isDarkMode={isDarkMode} onOpen={(k)=>setDrawerKey(k)}/>

            {/* Why this quantity */}
            <details className="group">
              <summary className={`cursor-pointer list-none text-sm font-bold mb-2 flex items-center gap-1.5 ${strong}`}><ChevronDown className={`w-4 h-4 transition-transform group-open:rotate-180 ${muted}`}/>למה הכמות הזו?</summary>
              <div className={`rounded-xl border overflow-hidden text-sm ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
                {calcRows.map((r,i) => (
                  <div key={i} className={`flex justify-between gap-3 px-4 py-2.5 ${i>0?(isDarkMode?'border-t border-slate-700':'border-t border-slate-100'):''} ${r.total?(isDarkMode?'bg-slate-900/60 font-bold':'bg-slate-50 font-bold'):''}`}>
                    <span>{r.label}</span><span className="tabular-nums whitespace-nowrap font-semibold">{r.value}</span>
                  </div>
                ))}
              </div>
            </details>

            {/* Unusually large deals — the person decides how the forecast treats each one */}
            {p.outliers && (
              <section>
                <h3 className={`text-sm font-bold mb-1 ${strong}`}>עסקאות חריגות</h3>
                <p className={`text-xs mb-2 ${muted}`}>שורות גדולות פי כמה מהרגיל (רגיל: עד ~{p.outliers.threshold} יח׳ בשורה), שלבדן הן לפחות חצי מהמכירות של אותו חודש. "גודל רגיל" = בממוצע ובתחזית השורה נספרת כ-{p.outliers.threshold} יח׳.</p>
                <div className="space-y-2">
                  {p.outliers.lines.map(l => {
                    const dec = outlierDecisions[l.id];
                    const btn = (val, label) => (
                      <button type="button" onClick={()=>decideOutlier(l.id, dec===val ? null : val)} aria-pressed={dec===val}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${dec===val ? 'bg-blue-600 border-blue-600 text-white' : (isDarkMode?'border-slate-600 text-slate-200':'border-slate-300 text-slate-700 bg-white')}`}>{label}</button>
                    );
                    return (
                      <div key={l.id} className={`rounded-lg px-3 py-2 text-sm ${card}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <b className={strong}>{l.q.toLocaleString()} יח׳</b>
                          <span className={`truncate ${strong}`} title={l.c}>{l.c}</span>
                          <span className={muted}>{isoToDisplay(l.d)} · {l.inv}</span>
                          <span className={`text-xs ${muted}`}>({Math.round(l.q / l.monthQty * 100)}% מהחודש)</span>
                          {lineNote(l) && <span className={`text-xs ${isDarkMode?'text-amber-300':'text-amber-700'}`}>הערה בחשבונית: {lineNote(l)}</span>}
                          {!dec && <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>מחכה להחלטה</span>}
                        </div>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {btn('keep', 'זה ביקוש רגיל — להשאיר')}
                          {btn('cap', `חד-פעמי — לספור כ-${l.cap} יח׳`)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

          </>)}

          {tabOn('sales') && (<>
            {/* Sales by month & year — from invoice lines when loaded, else the monthly file */}
            {(() => {
              const lines = linesBySku[p.sku] || linesBySku[p.key] || [];
              const byYm = {};
              if (lines.length) lines.forEach(l => { const ym = l.d.slice(0,7); byYm[ym] = (byYm[ym]||0) + l.q; });
              else Object.entries(p.monthlyData||{}).forEach(([mk,q]) => { const [m,y] = mk.split('-'); const mi = HebrewMonthsReverse[m]; if (mi) byYm[`20${y}-${String(mi).padStart(2,'0')}`] = q; });
              const years = [...new Set(Object.keys(byYm).map(k=>k.slice(0,4)))].sort().slice(-3);
              if (!years.length) return null;
              const max = Math.max(1, ...Object.values(byYm));
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-2 ${strong}`}>כמה נמכר ומתי</h3>
                  <div className="grid gap-[3px] text-[11px] text-center" style={{gridTemplateColumns:'40px repeat(12, minmax(0,1fr)) 46px'}}>
                    <span/>
                    {MONTH_ABBR_LABELS_SHORT.map(m => <span key={m} className={muted}>{m}</span>)}
                    <span className={`font-bold ${muted}`}>סה״כ</span>
                    {years.map(y => {
                      const vals = MONTH_ABBR_LABELS_SHORT.map((_,i) => byYm[`${y}-${String(i+1).padStart(2,'0')}`]);
                      return (
                        <React.Fragment key={y}>
                          <span className={`font-bold text-right self-center ${strong}`}>{y}</span>
                          {vals.map((v,i) => {
                            const a = v>0 ? 0.14 + 0.78*(v/max) : 0;
                            return <span key={i} title={v!=null?`${MONTH_ABBR_LABELS_SHORT[i]} ${y}: ${v} יח׳`:''} className="h-6 rounded flex items-center justify-center font-semibold tabular-nums"
                              style={v>0?{background:`rgba(31,95,191,${a.toFixed(2)})`,color:a>0.5?'#fff':(isDarkMode?'#BFD3F2':'#1B3E77')}:{background:v===undefined?'transparent':(isDarkMode?'#1E293B':'#F1F3F6'),color:isDarkMode?'#475569':'#B4BAC4'}}>{v>0?Math.round(v):(v===undefined?'':'·')}</span>;
                          })}
                          <span className={`font-bold self-center tabular-nums ${strong}`}>{Math.round(vals.reduce((a,b)=>a+(b||0),0)).toLocaleString()}</span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                  {!lines.length && <p className={`text-xs mt-1.5 ${muted}`}>לפרטים לפי לקוח ועסקה — טען את "שורות חשבוניות מכירה".</p>}
                </section>
              );
            })()}

            {/* Who bought it — last 12 months, from invoice lines */}
            {(() => {
              const lines = linesBySku[p.sku] || linesBySku[p.key] || [];
              if (!lines.length) return null;
              const cutoff = new Date(Date.now() - 365*DAY_MS).toISOString().slice(0,10);
              const byC = {};
              lines.forEach(l => { if (l.d < cutoff) return; const c = byC[l.c] ||= { name:l.c, cid:l.cid, q:0, n:0, v:0, last:'' }; c.q += l.q; c.v += l.v || 0; if (l.q>0) c.n++; if (l.d > c.last) c.last = l.d; });
              const all = Object.values(byC).filter(c=>c.q>0).sort((a,b)=>b.q-a.q);
              const total = all.reduce((a,c)=>a+c.q,0);
              const top = all.slice(0,6);
              const biggest = lines.filter(l=>l.d>=cutoff && l.q>0).sort((a,b)=>b.q-a.q)[0];
              return (
                <section>
                  <div className="flex items-baseline justify-between mb-2">
                    <h3 className={`text-sm font-bold ${strong}`}>מי קנה — 12 חודשים</h3>
                    <span className={`text-xs ${muted}`}>{all.length} לקוחות · {Math.round(total).toLocaleString()} יח׳</span>
                  </div>
                  <div className="space-y-1.5">
                    {top.map(c => (
                      <div key={c.name} className="flex items-center gap-2 text-sm">
                        {onOpenCustomer && c.cid ? <button type="button" onClick={()=>onOpenCustomer(String(c.cid))} className={`w-40 truncate text-right hover:underline ${strong}`} title={c.name}>{c.name}</button> : <span className={`w-40 truncate ${strong}`} title={c.name}>{c.name}</span>}
                        <div className={`flex-1 h-2 rounded-full ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}><div className="h-2 rounded-full bg-blue-600" style={{width:`${Math.max(3, c.q/top[0].q*100)}%`}}/></div>
                        <b className={`w-14 text-left tabular-nums ${strong}`}>{Math.round(c.q).toLocaleString()}</b>
                        <span className={`w-20 text-xs ${muted}`}>{c.n} עסקאות</span>
                        <span className={`w-20 text-xs tabular-nums ${muted}`} title="מחיר ממוצע ליחידה ללקוח הזה (לפני מע״מ)">{c.q>0 && c.v>0 ? `₪${Math.round(c.v/c.q).toLocaleString()} ליח׳` : ''}</span>
                      </div>
                    ))}
                  </div>
                  {top.length && total>0 && top[0].q/total >= 0.4 && <p className={`text-xs mt-2 font-semibold ${isDarkMode?'text-orange-300':'text-orange-700'}`}>{Math.round(top[0].q/total*100)}% מהכמות הלכה ללקוח אחד — הביקוש תלוי בו.</p>}
                  {biggest && <p className={`text-xs mt-1 ${muted}`}>העסקה הגדולה ביותר: {Math.round(biggest.q)} יח׳ ל{biggest.c} ב-{isoToDisplay(biggest.d)}</p>}
                  {all.length > 6 && <p className={`text-[11px] mt-1 ${muted}`}>ועוד {all.length-6} לקוחות</p>}
                </section>
              );
            })()}

            {/* Customers who stopped buying this product */}
            {(() => {
              const lines = linesBySku[p.sku] || linesBySku[p.key] || [];
              if (!lines.length) return null;
              const today = new Date().toISOString().slice(0,10), back = (d) => new Date(Date.now() - d*DAY_MS).toISOString().slice(0,10);
              const byC = {};
              lines.forEach(l => { if (!(l.q > 0) || l.d < back(730)) return; const c = byC[l.c] ||= { name:l.c, cid:l.cid, q:0, n:0, last:'' }; c.q += l.q; c.n++; if (l.d > c.last) c.last = l.d; });
              const list = Object.values(byC).filter(c => c.n >= 2 && c.last < back(180)).sort((a,b) => b.q - a.q);
              if (!list.length) return null;
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-1 ${strong}`}>הפסיקו לקנות ({list.length})</h3>
                  <p className={`text-xs mb-2 ${muted}`}>קנו לפחות פעמיים בשנתיים האחרונות, ולא קנו חצי שנה</p>
                  <div className="space-y-1">
                    {list.slice(0, 8).map(c => (
                      <div key={c.name} className="flex items-center gap-2 text-sm">
                        {onOpenCustomer && c.cid ? <button type="button" onClick={()=>onOpenCustomer(String(c.cid))} className={`flex-1 min-w-0 truncate text-right hover:underline ${strong}`} title={c.name}>{c.name}</button> : <span className={`flex-1 min-w-0 truncate ${strong}`} title={c.name}>{c.name}</span>}
                        <span className={`text-xs tabular-nums ${muted}`}>{Math.round(c.q).toLocaleString()} יח׳ · {c.n} פעמים</span>
                        <span className={`text-xs tabular-nums w-20 text-left ${muted}`}>אחרון {isoToDisplay(c.last)}</span>
                      </div>
                    ))}
                  </div>
                  {list.length > 8 && <p className={`text-[11px] mt-1 ${muted}`}>ועוד {list.length-8}</p>}
                </section>
              );
            })()}

            {p.sku && <ItemPricesPanel sku={p.sku} unitCost={p.unitCost} isDarkMode={isDarkMode} buyers={new Set(sLines.filter(l => l.q > 0 && l.d >= new Date(Date.now() - 365*DAY_MS).toISOString().slice(0,10)).map(l => l.c))}/>}

            {/* Returns, last 12 months — the same count as the supplier page, with every credit line */}
            {(() => {
              const r = productReturns(linesBySku[p.sku] || linesBySku[p.key] || []);
              if (!r.rows.length) return null;
              const tag = { return: ['החזרה', isDarkMode?'bg-red-900/40 text-red-200':'bg-red-50 text-red-700'], warranty: ['החלפה / אחריות', isDarkMode?'bg-amber-900/40 text-amber-200':'bg-amber-50 text-amber-800'], correction: ['תיקון חשבונית', isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600'] };
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-1 ${strong}`}>החזרות ב-12 חודשים</h3>
                  <p className={`text-xs mb-2 ${muted}`}>הוחזרו <b className={strong}>{Math.round(r.retQ)}</b> מתוך {Math.round(r.soldQ)} שנמכרו{r.rate!=null && <> · <b className={r.rate>=5?'text-red-500':strong}>{r.rate.toFixed(1)}%</b></>}
                    {r.corrQ > 0 && <> · {Math.round(r.corrQ)} יח׳ זוכו והוחשבנו מחדש (לא נספרו)</>}</p>
                  <div className={`rounded-xl border overflow-hidden text-xs ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
                    {r.rows.slice(0, 12).map((x, i) => (
                      <div key={i} className={`flex items-center gap-2 px-3 py-1.5 flex-wrap ${i?(isDarkMode?'border-t border-slate-700':'border-t border-slate-100'):''}`}>
                        <span className={`w-16 shrink-0 ${muted}`}>{isoToDisplay(x.d)}</span>
                        <span className={`flex-1 min-w-[8rem] truncate ${strong}`} title={x.c}>{x.c}{x.note && <span className={`block text-[11px] truncate ${muted}`}>הערה בחשבונית: {x.note}</span>}</span>
                        <b className={`tabular-nums ${strong}`}>{Math.round(x.q*100)/100}</b>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${tag[x.kind][1]}`} title={x.kind==='correction' ? `זוכה בחשבונית ${x.inv} והוחשב מחדש בחשבונית ${x.reissue}` : `חשבונית ${x.inv}`}>{tag[x.kind][0]}</span>
                      </div>
                    ))}
                  </div>
                  {r.rows.length > 12 && <p className={`text-[11px] mt-1 ${muted}`}>ועוד {r.rows.length - 12} שורות זיכוי.</p>}
                </section>
              );
            })()}

            {/* Latest transactions */}
            {(() => {
              const lines = (linesBySku[p.sku] || linesBySku[p.key] || []).slice(0,8);
              if (!lines.length) return null;
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-2 ${strong}`}>עסקאות אחרונות</h3>
                  <div className={`rounded-xl border overflow-hidden text-sm ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
                    <div className={`grid gap-2 px-3 py-2 text-xs font-semibold ${isDarkMode?'bg-slate-900/60 text-slate-400':'bg-slate-50 text-slate-500'}`} style={{gridTemplateColumns:'70px minmax(0,1fr) 56px 76px 90px'}}>{sortHead('drawerLines','d','תאריך',{firstDir:'desc'})}{sortHead('drawerLines','c','לקוח')}{sortHead('drawerLines','q','כמות',{firstDir:'desc'})}{sortHead('drawerLines','unit','מחיר ליח׳',{firstDir:'desc'})}{sortHead('drawerLines','inv','חשבונית')}</div>
                    {sortRows('drawerLines', lines, { unit: l => (l.q ? l.v / l.q : null) }).map((l,i) => (
                      <div key={i} className={`grid gap-2 px-3 py-2 ${isDarkMode?'border-t border-slate-700':'border-t border-slate-100'}`} style={{gridTemplateColumns:'70px minmax(0,1fr) 56px 76px 90px'}}>
                        <span className={muted}>{isoToDisplay(l.d)}</span>
                        <span className={`truncate ${strong}`} title={lineNote(l) ? `${l.c} — הערה בחשבונית: ${lineNote(l)}` : l.c}>{l.c}{lineNote(l) && <span className={`block text-[11px] font-normal truncate ${isDarkMode?'text-amber-300':'text-amber-700'}`}>הערה בחשבונית: {lineNote(l)}</span>}</span>
                        <b className={`tabular-nums ${l.q<0?(isDarkMode?'text-red-300':'text-red-700'):strong}`}>{l.q<0?`${l.q} (החזרה)`:l.q}</b>
                        {(() => { // price per unit on this invoice line: line amount (after line discount, before VAT) ÷ quantity
                          const u = l.q ? l.v / l.q : null;
                          if (u == null || !Number.isFinite(u)) return <span className={muted}>—</span>;
                          const low = p.unitCost > 0 && u > 0 && u < p.unitCost;
                          return <span className={`tabular-nums ${low ? 'text-red-600 font-bold' : strong}`} title={low ? `נמוך מעלות הקנייה (₪${Math.round(p.unitCost*100)/100})` : 'סכום השורה ÷ כמות, אחרי הנחת שורה, לפני מע"מ'}>₪{(Math.round(u*100)/100).toLocaleString('he-IL')}</span>;
                        })()}
                        <span className={`text-xs font-mono ${muted}`}>{l.inv}</span>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {onJumpToSales && (
              <button type="button" onClick={()=>{ setDrawerKey(null); onJumpToSales(p.name); }}
                className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-semibold ${isDarkMode?'border-slate-600 hover:bg-slate-700':'border-slate-200 hover:bg-slate-50'}`}>
                <TrendingUp className="w-4 h-4"/> פתח את המוצר במכירות
              </button>
            )}
          </>)}

          {tabOn('purch') && (<>
            {/* Purchase price over time */}
            {(() => {
              const pts = priceHist[p.sku];
              if (!pts || pts.length < 2) return null;
              const curs = [...new Set(pts.map(x => x.cur))];
              const mainCur = curs[0];
              const data = pts.map(x => ({ d: x.d, p: x.cur === mainCur ? x.p : null, ils: Math.round(x.ils * 100) / 100, s: x.s }));
              const first = pts.find(x => x.cur === mainCur), last = [...pts].reverse().find(x => x.cur === mainCur);
              const chg = first && last ? (last.p / first.p - 1) * 100 : null;
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-1 flex items-center gap-2 ${strong}`}>מחיר קנייה לאורך זמן
                    <button type="button" onClick={()=>{ setPriceSku(p.sku); setViewMode('prices'); setDrawerKey(null); if (!isVisible) onShowPage?.(); }} className={`text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>בדיקת מחיר מלאה</button>
                  </h3>
                  <p className={`text-xs mb-2 ${muted}`}>{pts.length} חשבוניות ספק{chg!=null ? ` · מ-${isoToDisplay(first.d)}: ${chg>=0?'+':''}${chg.toFixed(1)}% ב-${mainCur==='ILS'?'₪':mainCur}` : ''}{mainCur!=='ILS' ? ' · כחול = מטבע הספק, אפור = בשקלים' : ''}</p>
                  <div style={{height:120}} dir="ltr" className="max-md:pointer-events-none">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={data} margin={{top:4,right:4,left:-20,bottom:0}}>
                        <XAxis dataKey="d" tick={{fontSize:10}} tickFormatter={d=>d.slice(5,7)+'/'+d.slice(2,4)}/>
                        <YAxis yAxisId="a" tick={{fontSize:10}} domain={['auto','auto']}/>
                        {mainCur!=='ILS' && <YAxis yAxisId="b" orientation="right" tick={{fontSize:10}} domain={['auto','auto']} hide/>}
                        <RechartsTooltip labelFormatter={d=>isoToDisplay(d)} formatter={(v,n)=>[v, n==='ils'?'₪':mainCur]}/>
                        {mainCur!=='ILS' && <Line yAxisId="b" type="stepAfter" dataKey="ils" stroke="#94A3B8" dot={false} isAnimationActive={false}/>}
                        <Line yAxisId="a" type="stepAfter" dataKey={mainCur==='ILS'?'ils':'p'} stroke="#1F5FBF" dot={{r:2}} connectNulls isAnimationActive={false}/>
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              );
            })()}

            {/* Purchase history — from supplier invoice lines */}
            {(() => {
              const buys = (purchBySku[p.sku] || purchBySku[p.key] || []).slice(0,6);
              if (!buys.length) return null;
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-2 ${strong}`}>קניות אחרונות</h3>
                  <div className={`rounded-xl border overflow-hidden text-sm ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
                    <div className={`grid gap-2 px-3 py-2 text-xs font-semibold ${isDarkMode?'bg-slate-900/60 text-slate-400':'bg-slate-50 text-slate-500'}`} style={{gridTemplateColumns:'70px minmax(0,1fr) 50px 80px 76px'}}>{sortHead('drawerBuys','d','חשבונית',{firstDir:'desc'})}{sortHead('drawerBuys','s','ספק')}{sortHead('drawerBuys','q','כמות',{firstDir:'desc'})}{sortHead('drawerBuys','p','מחיר יח׳',{firstDir:'desc'})}{sortHead('drawerBuys','lead','מהזמנה',{firstDir:'desc'})}</div>
                    {sortRows('drawerBuys', buys, { lead: b => b.pod ? daysBetween(b.pod, b.d) : null }).map((b,i) => (
                      <div key={i} className={`grid gap-2 px-3 py-2 ${isDarkMode?'border-t border-slate-700':'border-t border-slate-100'}`} style={{gridTemplateColumns:'70px minmax(0,1fr) 50px 80px 76px'}}>
                        <span className={muted}>{isoToDisplay(b.d)}</span>
                        <span className={`truncate ${strong}`} title={b.s}>{b.s}</span>
                        <b className={`tabular-nums ${strong}`}>{b.q}</b>
                        <span className={`tabular-nums ${strong}`}>{formatUnitCost(b.p, b.cur==='ILS'?null:b.cur)}</span>
                        <span className={`text-xs ${muted}`} title={b.po}>{b.pod ? `${Math.round(daysBetween(b.pod, b.d))} יום` : '—'}</span>
                      </div>
                    ))}
                  </div>
                  {p.costFromPurchase && <p className={`text-xs mt-1.5 ${muted}`}>אין מחיר בכרטיס הפריט — העלות מחושבת לפי החשבונית האחרונה.</p>}
                </section>
              );
            })()}

            {/* Open orders for this product */}
            {productOrders.length>0 && (
              <section>
                <h3 className={`text-sm font-bold mb-2 ${strong}`}>בדרך ({productOrders.length})</h3>
                <div className="space-y-2">
                  {productOrders.map(o => (
                    <div key={o.id} className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${card}`}>
                      <span>{o.orderedQty.toLocaleString()} יח׳{o.poNumber?` · ${o.poNumber}`:''}</span>
                      <span className={o.isOverdue?(isDarkMode?'text-red-300 font-semibold':'text-red-700 font-semibold'):muted}>
                        {(() => { const sh = (activeShipsBySupplier[o.supplier]||[]).find(x=>x.arr); return sh ? `${sh.cont||'משלוח'} · הגעה ${isoToDisplay(sh.arr)}${sh.delayDays>0?' (נדחה)':''}` : (o.isOverdue ? `באיחור ${o.daysLate} ימים` : (o.expectedDate ? `צפוי ${o.expectedDate}` : 'ללא תאריך')); })()}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {supCodes.length > 0 && sec('מק״ט אצל הספק', (
              <div className="space-y-1 text-sm">{supCodes.map(x => (
                <div key={x.sup} className="flex justify-between gap-3"><span className={muted}>{x.sup}</span><b className={`font-mono ${strong}`} dir="ltr">{x.code}</b></div>
              ))}</div>
            ), supCodes.length > 1 ? `${supCodes.length} ספקים` : '')}

            {/* Purchasing */}
            <section>
              <h3 className={`text-sm font-bold mb-2 ${strong}`}>רכש</h3>
              <dl className="grid grid-cols-[minmax(0,13rem)_1fr] gap-x-4 gap-y-2 text-sm">
                {p.demandNote && <><dt className={muted}>ביקוש לתכנון</dt><dd className={`font-semibold ${strong}`}>{Math.round(p.demandMonthly*10)/10} בחודש
                  <span className={`block text-xs font-normal ${muted}`}>{p.demandNote.dir==='usage' ? `מסומן כחומר לייצור — לפי מה שיצא מהמלאי; ממוצע המכירות ${Math.round(p.avgMonthly*10)/10}` : `באמצע בין ממוצע 12 החודשים (${Math.round(p.avgMonthly*10)/10}) ל-3 החודשים האחרונים (${Math.round(p.last3Avg*10)/10})`}</span></dd></>}
                {p.usage && <><dt className={muted}>יצא מהמלאי בפועל</dt><dd className={`font-semibold ${strong}`}>~{p.usage.perMonth} בחודש
                  <span className={`block text-xs font-normal ${muted}`}>{p.usage.outflow.toLocaleString()} יח׳ ב-{p.usage.days} ימים (מתמונות המלאי הלילי), מתוכן {p.usage.sold.toLocaleString()} נמכרו בחשבוניות{usageMarks[p.sku] ? '' : ' · לא משפיע על ההמלצה (אפשר לסמן "נכנס לייצור" בלשונית מלאי)'}</span></dd></>}
                {p.negativeStock != null && <><dt className={muted}>מלאי בפריוריטי</dt><dd className={`font-semibold ${isDarkMode?'text-amber-300':'text-amber-700'}`}>{p.negativeStock} <span className={`block text-xs font-normal ${muted}`}>שלילי — כנראה קליטה או ספירה שלא דווחה. בהמלצה נספר כ-0.</span></dd></>}
                <dt className={muted}>זמן אספקה</dt><dd className={`font-semibold ${strong}`}>{p.effectiveLeadTime} ח׳{({manual:' (ידני)',computed:' (מחושב מההזמנות)','computed-few':' (מחושב מ-1–2 משלוחים — הערכה)','import-default':' (ברירת מחדל ליבוא)',global:' (כללי)'})[p.leadTimeSource]||''}</dd>
                <dt className={muted}>מחיר קניה</dt>
                <dd className={`font-semibold ${strong}`}>
                  {p.unitCostOriginal!=null ? formatUnitCost(p.unitCostOriginal, p.currency) : '—'}
                  {p.costFromAvg && <span className={`mr-2 text-xs ${muted}`}>(עלות ממוצעת מ-Priority — אין מחיר בכרטיס)</span>}
                  {p.priceChangePct!=null && Math.abs(p.priceChangePct)>=0.5 && <span className={`mr-2 text-xs ${p.priceChangePct>0?(isDarkMode?'text-orange-300':'text-orange-700'):muted}`}>({p.priceChangePct>0?'עלה':'ירד'} {Math.abs(p.priceChangePct).toFixed(1)}% מ-{formatUnitCost(p.prevPrice, p.currency)})</span>}
                </dd>
                <dt className={muted}>מינימום הזמנה (MOQ)</dt>
                <dd>
                  {editingMOQ===p.key ? (
                    <input type="number" autoFocus defaultValue={p.moq??''} aria-label="מינימום הזמנה"
                      onBlur={e=>{saveMOQ(p.key,e.target.value);setEditingMOQ(null);}}
                      onKeyDown={e=>{e.stopPropagation(); if(e.key==='Enter'){saveMOQ(p.key,e.target.value);setEditingMOQ(null);} if(e.key==='Escape')setEditingMOQ(null);}}
                      style={isDarkMode?{background:'#1e293b',color:'#f1f5f9'}:{}}
                      className="w-24 px-2 py-1 border-2 border-blue-500 rounded-lg text-sm text-right focus:outline-none"/>
                  ) : (
                    <button type="button" onClick={()=>setEditingMOQ(p.key)} className={`font-semibold underline decoration-dotted underline-offset-4 ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{p.moq ? `${p.moq} יח׳` : 'הוסף'}</button>
                  )}
                </dd>
                <dt className={muted}>אריזת רכש</dt>
                <dd>
                  {editingPack===p.key ? (
                    <input type="number" min="1" autoFocus defaultValue={p.packSize ?? ''} aria-label="יחידות באריזה"
                      onBlur={e=>{setPackSize(p.sku||p.key, e.target.value===''?null:e.target.value);setEditingPack(null);}}
                      onKeyDown={e=>{e.stopPropagation(); if(e.key==='Enter'){setPackSize(p.sku||p.key, e.target.value===''?null:e.target.value);setEditingPack(null);} if(e.key==='Escape')setEditingPack(null);}}
                      style={isDarkMode?{background:'#1e293b',color:'#f1f5f9'}:{}}
                      className="w-24 px-2 py-1 border-2 border-blue-500 rounded-lg text-sm text-right focus:outline-none"/>
                  ) : (
                    <span>
                      <button type="button" onClick={()=>setEditingPack(p.key)} className={`font-semibold underline decoration-dotted underline-offset-4 ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{p.packSize > 1 ? `${p.packUnit && !/^יח/.test(p.packUnit) ? p.packUnit : 'חבילה'} של ${p.packSize} יח׳` : 'יחידה בודדת'}</button>
                      {p.packSize > 1 && <span className={`mr-2 text-xs ${muted}`}>{p.packSource==='manual' ? '(נקבע ידנית)' : p.packSource==='invoice' ? '(לפי חשבונית הספק)' : '(לפי כרטיס הפריט)'} · נמכר ביחידה</span>}
                      {p.packSource==='manual' && <button type="button" onClick={()=>setPackSize(p.sku||p.key, null)} className={`mr-2 text-xs underline ${muted}`}>חזור לפריוריטי</button>}
                    </span>
                  )}
                </dd>
                <dt className={muted}>מינימום מלאי (Priority)</dt><dd className={`font-semibold ${strong}`}>{p.minStock ?? '—'}</dd>
                <dt className={muted}>סטטוס הזמנה</dt>
                <dd>
                  <select aria-label="סטטוס הזמנה" value={p.orderMark||''} onChange={e=>setProductMark(p.sku||p.key, e.target.value||null)}
                    style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                    className={`px-2 py-1 rounded-lg border text-xs font-semibold ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
                    <option value="">{p.mtoAuto ? 'אוטומטי — זוהה כ"לפי הזמנה"' : 'רגיל'}</option>
                    <option value="stop">לא להזמין יותר</option>
                    <option value="mto">לפי הזמנה — בלי מלאי ובלי התראות</option>
                    {(orderBlock.suppliers[p.supplier]==='phasing' || p.orderMark==='keep' || p.mtoAuto) && <option value="keep">ממשיכים להזמין</option>}
                  </select>
                  {p.orderBlocked && <span className={`mr-2 text-[11px] ${muted}`}>{p.orderBlocked==='supplier' ? 'הספק בהפסקה' : p.orderBlocked==='mto' ? 'לפי הזמנה' : p.orderBlocked==='kit' ? 'ערכה — מזמינים את הרכיבים' : p.orderBlocked==='sub' ? (p.subTo?.type==='replace' ? `הוחלף ב-${p.subTo.name}` : `מוזמן דרך ${p.subTo?.name}`) : 'לא מזמינים'} — לא נכלל בהמלצות ובהתראות</span>}
                </dd>
                {p.family && <><dt className={muted}>משפחת מוצר</dt><dd className={`font-semibold ${strong}`}>{p.family}{p.ownMade && <span className={`mr-2 text-[11px] px-1.5 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>ייצור עצמי</span>}</dd></>}
                {p.avgCostPriority>0 && <><dt className={muted}>עלות ממוצעת (Priority)</dt><dd className={`font-semibold ${strong}`}>{formatUnitCost(p.avgCostPriority, null)}</dd></>}
                {p.listPrice>0 && <><dt className={muted}>מחיר מחירון</dt><dd className={`font-semibold ${strong}`}>{formatUnitCost(p.listPrice, null)}{p.avgCostPriority>0 && <span className={`mr-2 text-xs ${muted}`}>רווח {Math.round((1 - p.avgCostPriority/p.listPrice)*100)}%</span>}</dd></>}
                {(p.lastSalePriority || p.lastBuyPriority) && <><dt className={muted}>מכירה / קנייה אחרונה</dt><dd className={`font-semibold ${strong}`}>{p.lastSalePriority ? isoToDisplay(p.lastSalePriority) : '—'} / {p.lastBuyPriority ? isoToDisplay(p.lastBuyPriority) : '—'}</dd></>}
                <dt className={muted}>ציון סיכון</dt><dd className={`font-semibold ${strong}`} title="כיסוי מלאי 40% · תנודתיות ביקוש 20% · יציבות XYZ 15% · זמן אספקה 15% · ריכוזיות ספק 10%">{p.riskScore} / 100</dd>
              </dl>
            </section>

          </>)}

          {tabOn('stock') && (<>
            {/* Stock that left beyond what was invoiced — information only, unless the person marks the product as used in production */}
            {(() => {
              const u = p.usage; const on = !!usageMarks[p.sku];
              const gap = u ? Math.round((u.outflow - u.sold) * 10) / 10 : 0;
              if (!on && !(u && gap > 0.5)) return null;
              return (
                <div className={`rounded-xl px-3 py-2.5 text-sm space-y-1.5 ${card}`}>
                  {u && <p className={muted}>ב-{u.days} הימים האחרונים יצאו מהמלאי <b className={strong}>{u.outflow.toLocaleString()}</b>, נמכרו בחשבוניות (כולל בתוך ערכות) <b className={strong}>{u.sold.toLocaleString()}</b>{gap > 0.5 ? <> — הפרש <b className={strong}>{gap.toLocaleString()}</b></> : null}
                    <span className="block text-xs">הפרש יכול לבוא מתעודות משלוח שעוד לא חויבו, תיקוני מלאי או ייצור.{u.skipped?.length ? ` ימים של תיקון מלאי גורף (${u.skipped.map(d=>isoToDisplay(d)).join(', ')}) לא נספרו.` : ''}</span></p>}
                  <label className={`flex items-center gap-2 text-xs font-semibold cursor-pointer ${strong}`}>
                    <input type="checkbox" checked={on} onChange={e=>setUsageMark(p.sku, e.target.checked)}/>
                    נכנס לייצור — לתכנן את ההזמנה לפי מה שיוצא מהמלאי{u ? ` (~${u.perMonth} בחודש)` : ''} ולא רק לפי המכירות
                  </label>
                  {on && u && u.days < 30 && <p className="text-xs text-amber-600">עוד אין 30 ימים של תמונות מלאי — בינתיים ההמלצה לפי המכירות.</p>}
                </div>
              );
            })()}
            {/* Where the stock is: מגדל העמק / גדיש (the site keeps גדיש; Priority has the total) */}
            {(() => {
              let g = 0; try { g = Number((JSON.parse(localStorage.getItem(GADISH_KEY) || '{}') || {})[p.sku]) || 0; } catch { /* none */ }
              if (p.currentStock == null && !g) return null;
              const main = p.currentStock == null ? null : Math.round((p.currentStock - g) * 100) / 100;
              return (
                <div className={`rounded-xl px-3 py-2 text-sm flex items-center gap-x-3 gap-y-1 flex-wrap ${card}`}>
                  <span><span className={muted}>מלאי בפריוריטי </span><b className={strong}>{p.currentStock ?? '—'}</b></span>
                  <span><span className={muted}>{MAIN_WH} </span><b className={main != null && main < 0 ? 'text-red-500' : strong}>{main ?? '—'}</b></span>
                  <span><span className={muted}>{SECOND_WH} </span><b className={strong}>{g}</b></span>
                  {onOpenWarehouses && <button type="button" onClick={()=>{ setDrawerKey(null); onOpenWarehouses(); }} className={`mr-auto text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>עדכון {SECOND_WH}</button>}
                </div>
              );
            })()}

            {/* Stock over the last 12 months */}
            {(() => {
              const tl = stockTl[p.sku];
              if (!tl || !tl.length) return null;
              const data = tl.filter((_, i) => i % 3 === 0 || i === tl.length - 1).map(x => ({ d: x.d, q: x.q, est: x.src === 'calc' }));
              const so = p.stockout;
              return (
                <section>
                  <h3 className={`text-sm font-bold mb-1 ${strong}`}>מלאי ב-12 החודשים האחרונים</h3>
                  <p className={`text-xs mb-2 ${muted}`}>{firstSnapshot ? `מ-${isoToDisplay(firstSnapshot)} לפי צילום יומי מ-Priority; לפני כן משוער (מלאי היום פחות קניות ועוד מכירות — בלי ספירות ותיקונים).` : 'משוער — מלאי היום פחות קניות ועוד מכירות. מהסנכרון הלילי הבא נשמר גם צילום יומי אמיתי.'}</p>
                  <div style={{height:120}} dir="ltr" className="max-md:pointer-events-none">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data} margin={{top:4,right:4,left:-20,bottom:0}}>
                        <XAxis dataKey="d" tick={{fontSize:10}} tickFormatter={d=>d.slice(5,7)+'/'+d.slice(2,4)} interval={Math.max(1, Math.floor(data.length/6))}/>
                        <YAxis tick={{fontSize:10}} allowDecimals={false}/>
                        <RechartsTooltip formatter={(v)=>[`${v} יח׳`,'מלאי']} labelFormatter={d=>isoToDisplay(d)}/>
                        <Area type="stepAfter" dataKey="q" stroke="#1F5FBF" fill="#1F5FBF" fillOpacity={0.15} isAnimationActive={false}/>
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  {so && (
                    <p className={`text-xs mt-1.5 ${so.outDays ? (isDarkMode?'text-orange-300':'text-orange-700') : muted}`}>
                      {so.outDays ? `${so.outDays} ימים בלי מלאי ב-12 החודשים האחרונים` : 'לא היו ימים בלי מלאי'}
                      {p.skippedMonths?.length ? ` · ${p.skippedMonths.length} חודשי חוסר לא נספרו בממוצע` : ''}
                    </p>
                  )}
                </section>
              );
            })()}

            {(kitParts || usedIn.length > 0) && sec('ערכות', (
              <div className="space-y-3 text-sm">
                {kitParts && (
                  <div>
                    <p className={`text-xs mb-1 ${muted}`}>המוצר הוא ערכה — מורכב מ:</p>
                    {kitParts.map(c => <div key={c.k} className="flex justify-between gap-3"><SkuLink sku={c.k} className={strong}>{productsAll.find(x => x.sku === c.k)?.name || c.k}</SkuLink><span className="tabular-nums">{c.q} יח׳</span></div>)}
                  </div>
                )}
                {usedIn.length > 0 && (
                  <div>
                    <p className={`text-xs mb-1 ${muted}`}>משמש ב-{usedIn.length} ערכות:</p>
                    {usedIn.map(k => <div key={k.k} className="flex justify-between gap-3"><SkuLink sku={k.k} className={strong}>{k.name}</SkuLink><span className="tabular-nums">{k.q} יח׳ בערכה</span></div>)}
                  </div>
                )}
              </div>
            ))}
          </>)}
          </div>
          </div>
        </aside>
      </div>,
      document.body
    );
  };

  const MiniSparkline = ({data}) => {
    if (!data||data.length<2) return null;
    const vals=data.map(d=>d.v), min=Math.min(...vals), max=Math.max(...vals), range=max-min||1;
    const w=60, h=24;
    const pts=vals.map((v,i)=>`${(i/(vals.length-1))*w},${h-((v-min)/range)*(h-4)-2}`).join(' ');
    return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}><polyline points={pts} fill="none" stroke={vals[vals.length-1]>=vals[0]?'#10b981':'#ef4444'} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"/></svg>;
  };

  // Seasonality popup — shown on hover over calendar icon
  const [seasonHover, setSeasonHover] = useState(null); // {key, rect}

  // Close seasonality popup on click outside
  useEffect(() => {
    if (!seasonHover) return;
    const close = () => setSeasonHover(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [seasonHover]);

  // Trend chart popup — shown on click over the trend % badge
  const [trendHover, setTrendHover] = useState(null); // {key, rect}
  useEffect(() => {
    if (!trendHover) return;
    const close = () => setTrendHover(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [trendHover]);




  // ══ PRIORITY SYNC — everything about it is in the sync center (SyncCenter.jsx, the sidebar button) ══
  // Here only the "last synced" line and a chip when the last job failed.
  const prioSync = { busy: false, at: (() => { try { return Number(localStorage.getItem('prioritySyncAt')) || null; } catch { return null; } })() };
  const [lastSyncJob, setLastSyncJob] = useState(null);
  useEffect(() => {
    let cancelled = false;
    supabase.from('sync_jobs').select('status,finished_at,error').in('status', ['done', 'error']).order('id', { ascending: false }).limit(1)
      .then(({ data }) => { if (!cancelled && data?.length) setLastSyncJob(data[0]); }, () => { /* status line only */ });
    return () => { cancelled = true; };
  }, []);

  // Weekly summary email: preview it, or send it now (it also goes out by itself every Sunday 07:00).
  const [digestMsg, setDigestMsg] = useState('');
  const [docPreview, setDocPreview] = useState(null); // { kind:'digest'|'print', title, html } shown in a dialog
  useEffect(() => {
    if (!docPreview) return;
    const onKey = (e) => { if (e.key === 'Escape') setDocPreview(null); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [docPreview]);
  const digestAction = async (send) => {
    setDigestMsg(send ? 'שולח…' : 'מכין תצוגה מקדימה…');
    try {
      const { data, error } = await supabase.functions.invoke('priority-sync', { body: { action: 'digest', send } });
      if (error) { let msg = error.message; try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* generic */ } throw new Error(msg); }
      if (send) setDigestMsg(`נשלח אל ${(data.to||[]).join(', ')}`);
      else { setDocPreview({ kind:'digest', title:'תצוגה מקדימה — סיכום שבועי', html: data.html }); setDigestMsg(''); }
    } catch (e) { setDigestMsg(`לא הצליח: ${e.message || e}`); }
  };
  const [ownMadeDays, setOwnMadeDaysState] = useState(() => { try { return localStorage.getItem('procOwnMadeAlertDays') || '14'; } catch { return '14'; } });
  const setOwnMadeDays = (v) => { setOwnMadeDaysState(v); const n = Math.round(Number(v)); if (n >= 1 && n <= 120) { try { localStorage.setItem('procOwnMadeAlertDays', String(n)); } catch { /* best-effort */ } } };
  const [alertsOn, setAlertsOnState] = useState(() => { try { return localStorage.getItem('alertsEnabled') !== 'false'; } catch { return true; } });
  const setAlertsOn = (v) => { setAlertsOnState(v); try { localStorage.setItem('alertsEnabled', v ? 'true' : 'false'); } catch { /* sent to the server with the next save */ } };
  const [alertsMsg, setAlertsMsg] = useState('');
  // "Send now": the morning reminder (products to order — always the full current list) + new shipment delays
  const checkAlertsNow = async () => {
    setAlertsMsg('שולח…');
    try {
      await flushAll(); // the snoozes set on this screen reach the server first
      const call = async (body) => {
        const { data, error } = await supabase.functions.invoke('priority-sync', { body });
        if (error) { let msg = error.message; try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* generic */ } throw new Error(msg); }
        return data;
      };
      const m = await call({ action: 'morning', force: true });
      const a = await call({ action: 'alerts' });
      const parts = [
        m.sent ? `נשלחה תזכורת: ${m.current} מוצרים להזמין${m.resolved ? ` · ${m.resolved} טופלו` : ''}${m.snoozed ? ` · ${m.snoozed} מושתקים` : ''}` : 'אין מוצרים להזמין — לא נשלחה תזכורת',
        a.sent ? `נשלחה התראה על ${a.ships} משלוחים שנדחו` : '',
      ].filter(Boolean);
      setAlertsMsg(parts.join(' · '));
    } catch (e) { setAlertsMsg(`לא הצליח: ${e.message || e}`); }
  };
  const docFrameRef = useRef(null);
  const renderDocPreview = () => {
    if (!docPreview) return null;
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const close = () => setDocPreview(null);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60" role="dialog" aria-modal="true" aria-label={docPreview.title}
        onClick={e=>{ if (e.target===e.currentTarget) close(); }}>
        <div className={`w-full max-w-3xl h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2rem)] flex flex-col rounded-2xl overflow-hidden shadow-2xl ${isDarkMode?'bg-slate-800':'bg-white'}`}>
          <div className={`shrink-0 flex items-center gap-3 px-4 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
            <b className={`flex-1 ${strong}`}>{docPreview.title}</b>
            {docPreview.kind==='digest' && (
              <button type="button" onClick={()=>{ close(); if (window.confirm('לשלוח את הסיכום השבועי עכשיו?')) digestAction(true); }}
                className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">שלח עכשיו</button>
            )}
            {docPreview.kind==='print' && (
              <>
                {docPreview.onExcel && <button type="button" onClick={docPreview.onExcel} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${isDarkMode?'border-slate-600 text-slate-200':'border-slate-300 text-slate-700'}`}>Excel</button>}
                <button type="button" onClick={()=>{ try { docFrameRef.current?.contentWindow?.print(); } catch { window.print(); } }}
                  className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">הדפס / PDF</button>
              </>
            )}
            <button type="button" onClick={close} aria-label="סגור" autoFocus
              className={`p-2 rounded-full ${isDarkMode?'text-slate-300 hover:bg-slate-700':'text-slate-500 hover:bg-slate-100'}`}><X className="w-5 h-5"/></button>
          </div>
          <iframe ref={docFrameRef} title={docPreview.title} srcDoc={docPreview.html}
            sandbox={docPreview.kind==='print' ? 'allow-same-origin allow-modals' : 'allow-popups allow-popups-to-escape-sandbox'} className="flex-1 w-full bg-slate-100 border-0"/>
        </div>
      </div>
    );
  };
  const renderPriorityCard = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    return (
      <div className={`rounded-xl border p-4 space-y-3 ${isDarkMode?'bg-blue-500/5 border-blue-500/30':'bg-blue-50/60 border-blue-200'}`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px]">
            <p className={`font-bold text-sm ${strong}`}>סנכרון ישיר מ-Priority</p>
            <p className={`text-xs mt-0.5 ${muted}`}>פריטים, מלאי, הזמנות רכש, לקוחות, חשבוניות מכירה וספק — נמשכים מ-Priority בשרת (קריאה בלבד), לבד כל לילה. הכל — סנכרון עכשיו או של חלק אחד, מצב, מכסת השורות וההיסטוריה — במרכז הסנכרונים.</p>
            {prioSync.at && <p className={`text-xs mt-1 ${muted}`}>סנכרון אחרון: {new Date(prioSync.at).toLocaleString('he-IL', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' })}</p>}
          </div>
          <button type="button" onClick={()=>onOpenSyncCenter?.()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">
            <Activity className="w-4 h-4"/> מרכז הסנכרונים
          </button>
        </div>
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${muted}`}>
          <span>סיכום שבועי במייל — כל יום ראשון ב-07:00:</span>
          <button type="button" onClick={()=>digestAction(false)} className={`font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>תצוגה מקדימה</button>
          <button type="button" onClick={()=>{ if (window.confirm('לשלוח את הסיכום השבועי עכשיו?')) digestAction(true); }} className={`font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>שלח עכשיו</button>
          {digestMsg && <span role="status">{digestMsg}</span>}
        </div>
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${muted}`}>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={alertsOn} onChange={e=>setAlertsOn(e.target.checked)} className="w-4 h-4 accent-blue-600"/>
            <span>התראות במייל — כל בוקר ב-07:30: מוצרים מרכזיים (A/B) שצריך להזמין, עד שנפתחת הזמנה או שהמלאי עולה; ומשלוח שתאריך ההגעה שלו נדחה</span>
          </label>
          {alertsOn && <label className="inline-flex items-center gap-1.5">ייצור עצמי רק כשנשאר פחות מ-
            <input type="number" min="1" max="120" value={ownMadeDays} onChange={e=>setOwnMadeDays(e.target.value)} aria-label="ימי מלאי לייצור עצמי בתזכורת"
              className={`w-14 px-1.5 py-0.5 rounded border text-center ${isDarkMode?'bg-slate-900 border-slate-600 text-slate-100':'bg-white border-slate-300'}`}/> ימים</label>}
          {alertsOn && <button type="button" onClick={checkAlertsNow} className={`font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>שלח תזכורת עכשיו</button>}
          {alertsMsg && <span role="status">{alertsMsg}</span>}
        </div>
      </div>
    );
  };

  // ══ FILES PANEL — every upload explains exactly which file it expects ══
  const FILE_SLOT_DEFS = [
    { key:'inventory', title:'יתרות מלאי', report:'דוח יתרות מלאי מ-Priority (מלאי נוכחי לפי מוצר)', gives:'כמה יש עכשיו במחסן מכל מוצר', cols:['מק"ט','תאור מוצר','יתרה'], freq:'לפני כל סבב הזמנות', staleDays:7 },
    { key:'masterCard', title:'כרטיס פריט', report:'ייצוא כרטיסי פריטים מ-Priority', gives:'ספק, מחיר קניה, מטבע ומינימום מלאי לכל מוצר', cols:['מק"ט','שם ספק','מחיר קניה אחרון','מטבע','כמות מינימום למלאי'], freq:'פעם בחודש, או כשמחירים משתנים', staleDays:60 },
    { key:'openOrders', title:'הזמנות רכש פתוחות', report:'דוח הזמנות רכש פתוחות מ-Priority (עם יתרה לאספקה)', gives:'מה כבר הוזמן ועוד לא הגיע — כדי לא להזמין פעמיים', cols:['הזמנה','מק"ט','יתרה לאספקה','שם ספק','ת. הזמנה','ת. אספקה'], freq:'לפני כל סבב הזמנות, ואחרי שהוצאת הזמנה', staleDays:3 },
    { key:'salesLines', title:'שורות חשבוניות מכירה', report:'דוח שורות חשבוניות ללקוחות מ-Priority — לפחות 12 חודשים אחורה', gives:'כמה נמכר, מתי ולמי — עד רמת החשבונית', cols:['תאריך','חשבונית','שם לקוח','מק"ט','כמות','סה"כ אחרי הנחה'], freq:'פעם בשבוע (הקובץ החדש מחליף את הקודם)', staleDays:14 },
    { key:'purchaseLines', title:'שורות חשבוניות ספק', report:'דוח שורות חשבוניות ספק מ-Priority', gives:'מה קנית, באיזה מחיר, וכמה זמן עבר מההזמנה', cols:['תאריך','שם ספק','מק"ט','כמות','מחיר ליחידה','מטבע שורה','הזמנת רכש','תאריך ההזמנה'], freq:'פעם בשבוע', staleDays:30 },
    { key:'shipments', title:'דוח משלוחים מהמשלח', report:'האקסל היומי שמגיע מהמשלח ("דוח הזמנות ללקוחות")', gives:'מכולות בדרך, תאריכי הגעה ודחיות', cols:['Supplier Name','Containers List','Departure Date','Arrival Date','Last Event Desc'], freq:'כל יום', staleDays:2 },
  ];
  const slotStatus = (key) => {
    if (key==='inventory' || key==='masterCard') {
      const f = invSlots[key==='inventory'?'product':'masterCard'];
      return f ? { loaded:true, name:f.name, at:f.importedAt, detail:`${f.total.toLocaleString()} פריטים` } : { loaded:false };
    }
    if (key==='openOrders') {
      const n = openOrders.filter(o=>o.fromPriority).length;
      return ordersFileName ? { loaded:true, name:ordersFileName, at:filesMeta.openOrders?.at, detail:`${n} שורות פתוחות` } : { loaded:false };
    }
    const m = filesMeta[key];
    const has = key==='salesLines' ? salesLines.length : key==='purchaseLines' ? purchaseLines.length : shipments.length;
    if (!m || !has) return { loaded:false };
    const range = m.from ? ` · ${isoToDisplay(m.from)}–${isoToDisplay(m.to)}` : '';
    return { loaded:true, name:m.name, at:m.at, detail:`${m.rows.toLocaleString()} שורות${range}` };
  };
  const guardedUpload = async (e, slot, handler) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const rows = await readSheetAsRows(f);
      const det = detectProcFileType(rows);
      const ok = !det || det === slot || ((slot==='inventory'||slot==='masterCard') && (det==='inventory'||det==='masterCard'));
      if (!ok) { setFileMsg({ slot, kind:'error', text:`זה נראה כמו קובץ "${SLOT_TITLES[det]||det}", לא "${SLOT_TITLES[slot]}". העלה אותו במשבצת המתאימה.` }); e.target.value=''; return; }
    } catch { /* let the original handler report read errors */ }
    setFileMsg(null);
    handler(e);
  };
  // Delete what one slot loaded — independently of the other slots.
  const forgetSyncThrough = (slot) => {
    try { const t = JSON.parse(localStorage.getItem('prioritySyncThrough')||'{}'); delete t[slot]; localStorage.setItem('prioritySyncThrough', JSON.stringify(t)); } catch { /* best-effort */ }
  };
  const dropFileMeta = (slot) => setFilesMeta(prev => {
    const next = { ...prev }; delete next[slot];
    try { localStorage.setItem('procFilesMeta', JSON.stringify(next)); } catch { /* best-effort */ }
    return next;
  });
  const SLOT_DELETE_NOTE = {
    inventory: 'יימחקו יתרות המלאי. כרטיס הפריט (ספק, מחיר, מינימום) יישאר.',
    masterCard: 'יימחקו ספק, מחיר קנייה, מטבע, מינימום מלאי ו-MOQ לכל המוצרים. יתרות המלאי יישארו.',
    openOrders: 'יימחקו ההזמנות הפתוחות שנטענו מקובץ/Priority. הזמנות שהוספת ידנית יישארו.',
    salesLines: 'יימחקו כל שורות חשבוניות המכירה. ההיסטוריה תילקח שוב רק מקובץ המכירות החודשיות (אם נטען). הסנכרון הבא מ-Priority יהיה מלא.',
    purchaseLines: 'יימחקו כל שורות חשבוניות הספק. הסנכרון הבא מ-Priority יהיה מלא.',
    shipments: 'יימחקו כל המשלוחים, כולל מעקב שינויי תאריך ההגעה.',
  };
  const clearProcSlot = async (key) => {
    if (!window.confirm(`למחוק את "${SLOT_TITLES[key]}"?\n${SLOT_DELETE_NOTE[key]||''}`)) return;
    setFileMsg(null);
    if (key === 'salesLines' || key === 'purchaseLines' || key === 'shipments') {
      const idbKey = { salesLines:'procSalesLines', purchaseLines:'procPurchaseLines', shipments:'procShipments' }[key];
      try { await idbDelete(idbKey); } catch { /* best-effort */ }
      if (key === 'salesLines') setSalesLines([]); else if (key === 'purchaseLines') setPurchaseLines([]); else setShipments([]);
      dropFileMeta(key); forgetSyncThrough(key);
    } else if (key === 'openOrders') {
      clearPriorityOrders(); dropFileMeta('openOrders');
    } else if (key === 'inventory') {
      setStockMap({}); localStorage.removeItem('procurementStock');
      clearInvSlot('product'); setInvFileName(''); localStorage.removeItem('inventoryFileName');
    } else if (key === 'masterCard') {
      setSupplierMap({}); setMinStockMap({}); setMoqMap({}); setCurrencyMap({}); setCostMap({});
      ['procurementSupplier','procurementMinStock','procurementMOQ','procurementCurrency','procurementCost'].forEach(k => localStorage.removeItem(k));
      clearInvSlot('masterCard');
    }
    setFileMsg({ slot:key, kind:'ok', text:'נמחק.' });
  };
  const renderSlotCard = (d, i) => {
            const muted = isDarkMode?'text-slate-400':'text-slate-500';
            const strong = isDarkMode?'text-slate-100':'text-slate-800';
            const st = slotStatus(d.key);
            const ageDays = st.at ? Math.floor((Date.now()-st.at)/DAY_MS) : null;
            const stale = st.loaded && ageDays!=null && ageDays > d.staleDays;
            const busy = fileBusy===d.key || (d.key==='openOrders'&&ordersLoading) || ((d.key==='inventory'||d.key==='masterCard')&&invLoading);
            const onPick = (e) => {
              if (d.key==='inventory') return guardedUpload(e, d.key, ev=>handleInvUpload(ev,'product'));
              if (d.key==='masterCard') return guardedUpload(e, d.key, ev=>handleInvUpload(ev,'masterCard'));
              if (d.key==='openOrders') return guardedUpload(e, d.key, handlePriorityOrdersUpload);
              return handleProcFile(e, d.key);
            };
            const msg = fileMsg?.slot===d.key ? fileMsg : (d.key==='openOrders'&&ordersUploadError ? {kind:'error',text:ordersUploadError} : ((d.key==='inventory'||d.key==='masterCard')&&invUploadError&&!fileMsg ? {kind:'error',text:invUploadError} : null));
            return (
              <div key={d.key} className={`rounded-xl border p-4 flex flex-col gap-2.5 ${isDarkMode?'bg-slate-900/40 border-slate-700':'bg-slate-50/60 border-slate-200'}`}>
                <div className="flex items-start gap-2">
                  <span className={`shrink-0 w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${isDarkMode?'bg-slate-700 text-slate-200':'bg-white border border-slate-300 text-slate-700'}`}>{i+1}</span>
                  <div className="flex-1 min-w-0">
                    <p className={`font-bold text-sm ${strong}`}>{d.title}</p>
                    <p className={`text-xs mt-0.5 ${muted}`}>{d.gives}</p>
                  </div>
                  <span className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded ${!st.loaded ? procChipCls('muted',isDarkMode) : stale ? procChipCls('watch',isDarkMode) : (isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-700')}`}>
                    {!st.loaded ? 'לא נטען' : stale ? `ישן · ${ageDays} ימים` : 'עדכני'}
                  </span>
                </div>
                <dl className="text-xs space-y-1.5">
                  <div><dt className={`inline font-semibold ${strong}`}>איזה קובץ: </dt><dd className={`inline ${muted}`}>{d.report}</dd></div>
                  <div>
                    <dt className={`font-semibold mb-1 ${strong}`}>עמודות שצריכות להיות בקובץ:</dt>
                    <dd className="flex flex-wrap gap-1">{d.cols.map(c => <span key={c} className={`px-1.5 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-200':'bg-white border border-slate-200 text-slate-700'}`}>{c}</span>)}</dd>
                  </div>
                  <div><dt className={`inline font-semibold ${strong}`}>מתי לעדכן: </dt><dd className={`inline ${muted}`}>{d.freq}</dd></div>
                </dl>
                {st.loaded && (
                  <p className={`text-xs truncate ${muted}`} title={st.name}>
                    <FileSpreadsheet className="w-3.5 h-3.5 inline -mt-0.5 ml-1"/>{st.name} · {st.detail}{st.at?` · נטען ${new Date(st.at).toLocaleDateString('he-IL')}`:''}
                  </p>
                )}
                {msg && <p className={`text-xs font-semibold px-2 py-1.5 rounded ${msg.kind==='ok'?(isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-800'):(isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-700')}`}>{msg.text}</p>}
                <div className="mt-auto flex gap-2">
                <label className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${busy?'opacity-60 cursor-wait':''} ${st.loaded?(isDarkMode?'border border-slate-600 text-slate-200 hover:bg-slate-700':'border border-slate-300 text-slate-700 bg-white hover:bg-slate-50'):'bg-blue-600 hover:bg-blue-700 text-white'}`}>
                  {busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <Upload className="w-4 h-4"/>}
                  {busy ? 'טוען…' : st.loaded ? `החלף קובץ ${d.title}` : `העלה קובץ ${d.title}`}
                  <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" disabled={busy} onChange={onPick}/>
                </label>
                {st.loaded && !busy && (
                  <button type="button" onClick={() => clearProcSlot(d.key)} aria-label={`מחק ${d.title}`} title={`מחק ${d.title}`}
                    className={`shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-semibold border ${isDarkMode?'border-slate-600 text-red-300 hover:bg-red-500/10':'border-slate-300 bg-white text-red-700 hover:bg-red-50'}`}>
                    <Trash2 className="w-4 h-4"/>מחק
                  </button>
                )}
                </div>
              </div>
            );
  };
  const renderFilesPanel = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    return (
      <section aria-label="קבצים" className="space-y-3">
        {renderPriorityCard()}
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className={`text-base font-bold ${strong}`}>קבצים</h3>
          <span className={`text-sm ${muted}`}>כל משבצת מקבלת קובץ אחד מסוים. אם תעלה קובץ למשבצת הלא נכונה, תופיע הודעה לאיזו משבצת הוא שייך.</span>
        </div>
        {(() => { const d = FILE_SLOT_DEFS.find(x => x.key === 'shipments'); return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{renderSlotCard(d, 0)}</div>
        ); })()}
        <details className={`rounded-xl border ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
          <summary className={`cursor-pointer select-none px-4 py-3 text-sm font-semibold ${strong}`}>
            העלאה ידנית (רק אם Priority לא זמין)
            <span className={`mr-2 text-xs font-normal ${muted}`}>מלאי, כרטיס פריט, הזמנות פתוחות ושורות חשבוניות — מתעדכנים לבד מהסנכרון</span>
          </summary>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 p-3 pt-0">
            {FILE_SLOT_DEFS.filter(x => x.key !== 'shipments').map((d, i) => renderSlotCard(d, i + 1))}
          </div>
        </details>
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${muted}`}>
          <span>היסטוריה לפני תקופת שורות החשבוניות נלקחת מקובץ "מכירות חודשיות לפי מוצר" (הגדרות ← היסטוריה ישנה מקבצים){salesDataRaw.length?' (נטען)':' (לא נטען)'}.</span>
          {(invSlots.product || invSlots.masterCard) && <button type="button" onClick={clearInventory} className={`font-semibold ${isDarkMode?'text-red-300':'text-red-700'} hover:underline`}>נקה את נתוני המלאי וכרטיס הפריט</button>}
        </div>
      </section>
    );
  };

  // ══ 12-month sales strip (one cell per month, darker = more units) ══
  // A plain render function (not a component) — components defined inside
  // other components remount on every render.
  const renderSalesStrip = (series, compact) => {
    const max = Math.max(1, ...series.map(d => d.qty||0));
    const size = compact ? 22 : 26;
    return (
      <div className="flex gap-0.5" aria-label={`מכירות 12 חודשים: ${series.map(d=>`${d.month} ${d.qty||0}`).join(', ')}`}>
        {series.map(d => {
          const v = d.qty||0;
          const a = v>0 ? 0.14 + 0.78*(v/max) : 0;
          const style = v>0
            ? { width:size, height:size, background:`rgba(31,95,191,${a.toFixed(2)})`, color: a>0.5 ? '#FFFFFF' : (isDarkMode?'#BFD3F2':'#1B3E77') }
            : { width:size, height:size, background: isDarkMode?'#1E293B':'#F1F3F6', color: isDarkMode?'#475569':'#B4BAC4' };
          return <span key={d.month} title={`${d.month}: ${v.toLocaleString()} יח׳`} style={style} className="rounded flex items-center justify-center text-[10px] font-semibold tabular-nums">{v ? (v>=1000?Math.round(v/100)/10+'k':Math.round(v)) : '·'}</span>;
        })}
      </div>
    );
  };

  // ══ SUPPLIERS: list → supplier page ══
  // Lead time on the supplier page: what is used, what the orders say, and the manual setting.
  const [leadDraft, setLeadDraft] = useState('');
  const renderLeadPanel = (v) => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const li = v.leadInfo, st = li.st;
    const srcLabel = { manual:'הגדרה ידנית שלך', computed:'מחושב מההזמנות', global:'ברירת המחדל הכללית (אין מספיק הזמנות)' }[li.source];
    return (
      <div className={`rounded-2xl border px-5 py-4 space-y-3 text-sm ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <b className={strong}>{v.ownMade ? 'זמן ייצור בתכנון' : 'זמן אספקה בתכנון'}: {v.lead} ח׳</b>
          <span className={muted}>{srcLabel}</span>
        </div>
        {st ? (
          <div className={`grid grid-cols-2 md:grid-cols-5 gap-3 rounded-xl p-3 ${isDarkMode?'bg-slate-900/50':'bg-slate-50'}`}>
            <div><p className={`text-xs ${muted}`}>בדרך כלל (חציון)</p><b className={strong}>{st.median} יום</b></div>
            <div><p className={`text-xs ${muted}`}>ב-80% מהמקרים עד</p><b className={strong}>{st.p80} יום</b></div>
            <div><p className={`text-xs ${muted}`}>פיזור</p><b className={strong}>± {st.std} יום</b></div>
            <div><p className={`text-xs ${muted}`}>מבוסס על</p><b className={strong}>{st.n} משלוחים</b><p className={`text-[11px] ${muted}`}>{Math.round(st.sentShare*100)}% מתאריך שליחה</p></div>
            <div>
              <p className={`text-xs ${muted}`}>שילוח לפי דוח המשלח</p>
              {st.transit ? (
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={!!leadAddTransit[v.name]} onChange={()=>toggleLeadTransit(v.name)}/>
                  <span className={strong}>+{st.transit} יום</span>
                </label>
              ) : <b className={muted}>—</b>}
            </div>
          </div>
        ) : <p className={muted}>עוד אין מספיק הזמנות עם חשבונית ספק כדי לחשב (צריך לפחות 3).</p>}
        {st && <p className={`text-xs ${muted}`}>הזמן נמדד מהיום שבו ההזמנה עברה ב-Priority לסטטוס "נשלחה" ועד חשבונית הספק. {st.transit ? 'אם הספק מוציא חשבונית כשהסחורה יוצאת אליך (יבוא), סמן "+ שילוח" כדי להוסיף את זמן ההפלגה.' : ''}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="lead-manual" className={`text-xs font-semibold ${strong}`}>הגדרה ידנית (חודשים):</label>
          <input id="lead-manual" type="number" min="0" step="0.5" inputMode="decimal" value={leadDraft} placeholder={leadTimeMap[v.name]!=null ? String(leadTimeMap[v.name]) : '—'}
            onChange={e=>setLeadDraft(e.target.value)}
            style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
            className={`w-24 px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300'}`}/>
          <button type="button" disabled={leadDraft===''} onClick={()=>{ saveLeadTime(v.name, leadDraft); setLeadDraft(''); }}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold disabled:opacity-40">שמור</button>
          {leadTimeMap[v.name]!=null && (
            <button type="button" onClick={()=>saveLeadTime(v.name, '')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${isDarkMode?'border-slate-600 text-red-300':'border-slate-300 text-red-700'}`}>
              מחק הגדרה ידנית{li.computedDays!=null ? ` (יעבור למחושב: ${Math.round(li.computedDays/30*10)/10} ח׳)` : ''}
            </button>
          )}
        </div>
      </div>
    );
  };
  // ══ STOCKOUTS: days without stock and the sales they likely cost ══
  // ── Forecast accuracy (the server saves the plan's forecast once a month; here it is compared with real sales) ──
  const forecastLog = useMemo(() => { try { return JSON.parse(localStorage.getItem('procForecastLog')||'{}') || {}; } catch { return {}; } }, []);
  const accuracy = useMemo(() => {
    if (!Object.keys(forecastLog).length) return null;
    const act = {};
    salesLinesForPlan.forEach(l => {
      if (l.x || !l.k || !l.d) return; const m = l.d.slice(0, 7);
      const add = (k, q) => { const key = k + '|' + m; act[key] = (act[key] || 0) + q; };
      add(l.k, l.q || 0);
      (procBom[l.k] || []).forEach(c => add(c.k, (l.q || 0) * c.q * (1 + (c.scrap || 0) / 100)));
    });
    const names = Object.fromEntries(productsAll.map(p => [p.sku, p.name]));
    return forecastAccuracy(forecastLog, (k, m) => act[k + '|' + m] || 0, { currentMonth: new Date().toISOString().slice(0, 7), names });
  }, [forecastLog, salesLinesForPlan, procBom, productsAll]);
  const [bomMsg, setBomMsg] = useState('');
  const refreshBom = async () => {
    setBomMsg('קורא מפריוריטי…');
    try {
      const { data, error } = await supabase.functions.invoke('priority-sync', { body: { action: 'bom' } });
      if (error) { let msg = error.message; try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* generic */ } throw new Error(msg); }
      setBomMsg(`נקרא: ${data.kits} ערכות · תנאי תשלום ל-${data.suppliers} ספקים · כמות מינימום ל-${data.moq} פריטים · ${data.supParts} מק"טי ספק (${data.rows} שורות). רענן את הדף כדי שהחישוב ישתמש בהם.`);
    } catch (e) { setBomMsg(`לא הצליח: ${e.message || e}`); }
  };
  const renderAccuracy = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const a = accuracy;
    const bias = (v) => v==null ? '—' : <span className={`font-bold tabular-nums ${Math.abs(v)<10?'':(v>0?(isDarkMode?'text-orange-300':'text-orange-600'):'text-red-500')}`} dir="ltr">{v>0?'+':''}{v}%</span>;
    const items = a ? a.items.filter(x => x.act >= 3 || x.plan >= 3) : [];
    const over = items.filter(x => x.biasPct != null && x.biasPct > 0).sort((x, y) => (y.plan - y.act) - (x.plan - x.act)).slice(0, 15);
    const under = items.filter(x => x.biasPct != null && x.biasPct < 0).sort((x, y) => (x.plan - x.act) - (y.plan - y.act)).slice(0, 15);
    const tbl = (rows, title, hint) => (
      <div className={`${box} overflow-hidden`}>
        <div className="px-5 pt-4 pb-2"><p className={`font-bold text-sm ${strong}`}>{title}</p><p className={`text-xs ${muted}`}>{hint}</p></div>
        <div className="overflow-x-auto"><table className={`w-full text-xs text-right min-w-[560px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
          <thead className={isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}><tr><th className="px-3 py-2">מוצר</th><th className="px-3 py-2">חודשים</th><th className="px-3 py-2">צפי</th><th className="px-3 py-2">נמכר</th><th className="px-3 py-2">סטייה</th></tr></thead>
          <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>{rows.map(x => (
            <tr key={x.k}><td className="px-3 py-2"><button type="button" onClick={()=>{ const p = productsAll.find(q=>q.sku===x.k); if (p) setDrawerKey(p.key); }} className="underline text-right">{x.name}</button><span className={`block font-mono ${muted}`}>{x.k}</span></td>
              <td className="px-3 py-2 tabular-nums">{x.months}</td><td className="px-3 py-2 tabular-nums">{Math.round(x.plan)}</td><td className="px-3 py-2 tabular-nums">{Math.round(x.act)}</td><td className="px-3 py-2">{bias(x.biasPct)}</td></tr>
          ))}</tbody></table></div>
      </div>
    );
    const kitsN = Object.keys(procBom).length;
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} p-5`}>
          <p className={`font-bold ${strong}`}>דיוק התחזית</p>
          <p className={`text-xs mt-0.5 ${muted}`}>בתחילת כל חודש השרת שומר כמה התכנון מצפה שכל מוצר יימכר החודש (הביקוש שעליו בנויה המלצת ההזמנה, כולל עונתיות). אחרי שהחודש נגמר משווים למה שנמכר בפועל. <b>טעות ממוצעת</b> — כמה יחידות התחזית פספסה בסך הכל, ביחס למה שנמכר (פחות = טוב יותר). <b>הטיה</b> — חיובית: התחזית גבוהה מדי (קונים יותר מדי); שלילית: נמוכה מדי (סכנת חוסרים).</p>
        </div>
        {!a || !a.months.length ? (
          <div className={`${box} p-6 text-sm ${muted}`}>
            {Object.keys(forecastLog).length
              ? <>התחזית של {(a?.pending || Object.keys(forecastLog)).map(m => `${m.slice(5)}/${m.slice(0,4)}`).join(', ')} נשמרה. ההשוואה הראשונה תופיע אחרי שהחודש ייגמר.</>
              : 'עוד אין תחזית שמורה. השרת שומר אותה בתזכורת הבוקר הראשונה של כל חודש (מהיום — בבוקר הבא).'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[['טעות ממוצעת', a.wape!=null?`${a.wape}%`:'—'], ['הטיה', bias(a.biasPct)], ['חודשים שנבדקו', a.months.length], ['מוצרים', a.items.length]].map(([t, v]) => (
                <div key={t} className={`${box} p-4`}><p className={`text-xs ${muted}`}>{t}</p><p className={`text-xl font-bold ${strong}`}>{v}</p></div>
              ))}
            </div>
            <div className={`${box} overflow-hidden`}><div className="overflow-x-auto"><table className={`w-full text-xs text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}><tr><th className="px-3 py-2">חודש</th><th className="px-3 py-2">מוצרים</th><th className="px-3 py-2">צפי (יח׳)</th><th className="px-3 py-2">נמכר (יח׳)</th><th className="px-3 py-2">טעות ממוצעת</th><th className="px-3 py-2">הטיה</th></tr></thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>{a.months.map(m => <tr key={m.m}><td className="px-3 py-2">{m.m.slice(5)}/{m.m.slice(0,4)}</td><td className="px-3 py-2 tabular-nums">{m.n}</td><td className="px-3 py-2 tabular-nums">{m.plan.toLocaleString()}</td><td className="px-3 py-2 tabular-nums">{m.act.toLocaleString()}</td><td className="px-3 py-2 tabular-nums">{m.wape!=null?`${m.wape}%`:'—'}</td><td className="px-3 py-2">{bias(m.biasPct)}</td></tr>)}</tbody>
            </table></div></div>
            {over.length > 0 && tbl(over, 'התחזית גבוהה מדי', 'קונים יותר ממה שנמכר — כדאי לבדוק אם המכירות ירדו לטווח ארוך (ולשקול לקצר את חלון הממוצע)')}
            {under.length > 0 && tbl(under, 'התחזית נמוכה מדי', 'נמכר יותר ממה שצפינו — סכנת חוסרים; אולי מגמת עלייה שהממוצע עוד לא תפס')}
          </>
        )}
        <div className={`${box} p-5 space-y-2`}>
          <p className={`font-bold text-sm ${strong}`}>נתונים נוספים מפריוריטי (קריאה בלבד, מתעדכן בסנכרון השבועי)</p>
          <p className={`text-xs ${muted}`}>
            עצי מוצר (ערכות): {kitsN ? `${kitsN} ערכות — כל מכירה של ערכה נספרת כביקוש לרכיבים שלה` : 'עוד לא נקראו'} ·
            תנאי תשלום: {supInfo.bySup ? `${Object.keys(supInfo.bySup).length} ספקים` : 'עוד לא נקראו'} ·
            כמויות מינימום: {supInfo.moq ? `${Object.keys(supInfo.moq).length} פריטים` : 'עוד לא נקראו'}
            {supInfo.at ? ` · עודכן ${new Date(supInfo.at).toLocaleDateString('he-IL')}` : ''}
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" onClick={refreshBom} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>קרא עכשיו מפריוריטי</button>
            {bomMsg && <span className={`text-xs ${muted}`}>{bomMsg}</span>}
          </div>
        </div>
      </div>
    );
  };
  const renderStockouts = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`;
    const list = products.filter(p => p.stockout?.outDays > 0).map(p => ({ ...p, outDays: p.stockout.outDays, lostValue: p.avgPrice ? p.lostQty * p.avgPrice : null }));
    const rows = sortRows('stockouts', list.sort((a,b) => (b.lostValue||0) - (a.lostValue||0)));
    const total = list.reduce((a,p) => a + (p.lostValue||0), 0);
    const bySup = {}; list.forEach(p => { const k = p.supplier || 'ספק לא ידוע'; (bySup[k] ||= { name:k, v:0, n:0 }); bySup[k].v += p.lostValue||0; bySup[k].n++; });
    const supTop = Object.values(bySup).sort((a,b) => b.v - a.v).slice(0, 8);
    const max = Math.max(1, ...supTop.map(x => x.v));
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} p-5 flex flex-wrap items-center gap-6`}>
          <div className="flex-1 min-w-[260px]">
            <p className={`font-bold ${strong}`}>חוסרים — ימים בלי מלאי ב-12 החודשים האחרונים</p>
            <p className={`text-xs mt-0.5 ${muted}`}>{firstSnapshot ? `מ-${isoToDisplay(firstSnapshot)} לפי צילום מלאי יומי; לפני כן משוער מהמכירות והקניות.` : 'משוער מהמכירות והקניות (מלאי היום פחות קניות ועוד מכירות). מהסנכרון הלילי נשמר צילום יומי אמיתי, והתמונה תהיה מדויקת יותר מיום ליום.'} "הפסד" = ימי חוסר × ממוצע יומי × מחיר מכירה ממוצע — אומדן, לא חשבון.</p>
          </div>
          <label className={`flex items-center gap-2 text-sm cursor-pointer ${strong}`}>
            <input type="checkbox" checked={skipStockoutMonths} onChange={e=>{ setSkipStockoutMonths(e.target.checked); try { localStorage.setItem('procSkipStockoutMonths', e.target.checked?'1':'0'); } catch { /* best-effort */ } }}/>
            לא לספור בממוצע חודשים שבהם המוצר היה חסר
          </label>
          <div><p className={`text-xs ${muted}`}>אומדן מכירות שהפסדנו</p><p className={`text-2xl font-bold ${strong}`}>{formatShort(total)}</p><p className={`text-xs ${muted}`}>{list.length} מוצרים</p></div>
        </div>
        {supTop.length>0 && (
          <div className={`${box} p-5 space-y-2`}>
            <p className={`text-sm font-bold mb-1 ${strong}`}>לפי ספק</p>
            {supTop.map(x => (
              <div key={x.name} className="flex items-center gap-2 text-sm">
                <span className={`w-48 truncate ${strong}`} title={x.name}>{x.name}</span>
                <div className={`flex-1 h-2 rounded-full ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}><div className="h-2 rounded-full bg-red-500" style={{width:`${Math.max(3, x.v/max*100)}%`}}/></div>
                <b className={`w-20 text-left tabular-nums ${strong}`}>{formatShort(x.v)}</b>
                <span className={`w-16 text-xs ${muted}`}>{x.n} מוצרים</span>
              </div>
            ))}
          </div>
        )}
        <div className={`${box} overflow-hidden`}>
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[760px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={`text-[11px] font-semibold sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                <tr>
                  {sortTh('stockouts','name','מוצר',{className:'px-4 py-2.5'})}
                  {sortTh('stockouts','supplier','ספק',{className:'px-4 py-2.5'})}
                  {sortTh('stockouts','outDays','ימים בלי מלאי',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('stockouts','avgMonthly','ממוצע לחודש',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('stockouts','lostQty','יח׳ שהפסדנו',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('stockouts','lostValue','שווי',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('stockouts','currentStock','מלאי היום',{className:'px-4 py-2.5',firstDir:'desc'})}
                </tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {rows.map(p => (
                  <tr key={p.key} onClick={()=>setDrawerKey(p.key)} className={`cursor-pointer ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                    <td className="px-4 py-2.5"><p className={`font-medium truncate max-w-[260px] ${strong}`} title={p.name}>{p.name}</p><p className={`text-[11px] font-mono ${muted}`}>{p.sku}{p.stockout.estimated ? ' · משוער' : ''}</p></td>
                    <td className="px-4 py-2.5 text-xs">{p.supplier || '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums font-semibold">{p.outDays}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.avgMonthly.toFixed(p.avgMonthly<10?1:0)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.lostQty.toLocaleString()}</td>
                    <td className={`px-4 py-2.5 tabular-nums font-bold ${strong}`}>{p.lostValue!=null ? formatShort(p.lostValue) : '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.currentStock?.toLocaleString() ?? '—'}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className={`px-4 py-12 text-center ${muted}`}>לא נמצאו ימים בלי מלאי</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ══ PRICES FROM SUPPLIER INVOICES: increases + supplier price index ══
  // ── Everything marked as not ordered, in one place ──
  const renderBlocked = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const bySku = {}; products.forEach(p => { bySku[p.sku||p.key] = p; });
    const phasing = Object.keys(orderBlock.suppliers);
    const marked = Object.entries(orderBlock.products).map(([k, m]) => ({ k, m, p: bySku[k] }));
    const btn = `text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`;
    const list = (title, items, note) => (
      <div className={box}>
        <div className="px-5 py-3"><p className={`font-bold text-sm ${strong}`}>{title} ({items.length})</p>{note && <p className={`text-xs mt-0.5 ${muted}`}>{note}</p>}</div>
        {!items.length ? <p className={`px-5 pb-4 text-xs ${muted}`}>אין</p> : (
          <div className="overflow-x-auto max-h-[28rem] overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
                <tr>{['מק"ט','מוצר','ספק','מלאי','נמכר בחודש',''].map((h,i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {items.map(({ k, p }) => (
                  <tr key={k}>
                    <td className={`px-3 py-2 text-xs font-mono ${muted}`}>{k}</td>
                    <td className={`px-3 py-2 ${strong}`}>{p ? <button type="button" onClick={()=>setDrawerKey(p.key)} className="text-right hover:underline">{p.name}</button> : (nameMap[k] || '—')}</td>
                    <td className="px-3 py-2 text-xs">{p?.supplier || '—'}</td>
                    <td className="px-3 py-2 text-xs tabular-nums">{p?.currentStock ?? '—'}</td>
                    <td className="px-3 py-2 text-xs tabular-nums">{p?.avgMonthly ? p.avgMonthly.toFixed(p.avgMonthly<10?1:0) : ''}</td>
                    <td className="px-3 py-2"><button type="button" onClick={()=>setProductMark(k, null)} className={btn}>בטל סימון</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} p-5`}>
          <p className={`font-bold ${strong}`}>ספקים ומוצרים שלא מזמינים</p>
          <p className={`text-xs mt-0.5 ${muted}`}>מה שמסומן כאן לא מופיע בהמלצות, בלוח ההזמנות, בתחזית התזרים, ב"מחירים לבדיקה", בהתראות ובמייל השבועי. מכירות, מלאי, הזמנות פתוחות ומשלוחים ממשיכים להופיע כרגיל. מסמנים בעמוד הספק או בכרטיס המוצר.</p>
        </div>
        <div className={box}>
          <div className="px-5 py-3"><p className={`font-bold text-sm ${strong}`}>ספקים בהפסקה ({phasing.length})</p></div>
          {!phasing.length ? <p className={`px-5 pb-4 text-xs ${muted}`}>אין</p> : (
            <ul className={`divide-y border-t ${isDarkMode?'divide-slate-700/60 border-slate-700':'divide-slate-100 border-slate-100'}`}>
              {phasing.map(name => {
                const items = products.filter(p => p.supplier === name);
                const keep = items.filter(p => p.orderMark === 'keep').length;
                return (
                  <li key={name} className="px-5 py-2.5 flex flex-wrap items-center gap-3 text-sm">
                    <button type="button" onClick={()=>{ setVendor(name); setViewMode('suppliers'); }} className={`font-semibold hover:underline ${strong}`}>{name}</button>
                    <span className={`text-xs ${muted}`}>{items.length} מוצרים · {keep} "ממשיכים להזמין"</span>
                    <div className="flex-1"/>
                    <button type="button" onClick={()=>{ if (window.confirm(`להחזיר את "${name}" לספק פעיל?`)) setSupplierPhasing(name, false); }} className={btn}>החזר לפעיל</button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {list('מוצרים "לא להזמין יותר"', marked.filter(x => x.m === 'stop'), 'יוצאים מהרכש אצל כל ספק. נשארים במלאי עד שנגמרים.')}
        {list('מוצרים "ממשיכים להזמין"', marked.filter(x => x.m === 'keep'), 'החריגים: עדיין מזמינים אותם, גם שהספק שלהם בהפסקה.')}
        {list('מוצרים "לפי הזמנה"', marked.filter(x => x.m === 'mto'), 'מייצרים / מזמינים רק מול הזמנת לקוח — בלי יעד מלאי, בלי המלצות ובלי התראות. מכירות ומלאי ממשיכים להופיע כרגיל.')}
      </div>
    );
  };

  // ── Supplier scorecard: price trend + customer returns on the supplier's products (+ on time) ──
  const supOfSku = useMemo(() => { const m = {}; products.forEach(p => { if (p.sku && p.supplier) m[p.sku] = p.supplier; }); return m; }, [products]);
  const supReturns = useMemo(() => supplierReturns(salesLines, k => supOfSku[k]), [salesLines, supOfSku]);
  // reliability from what really happens: shipment arrival dates that moved, and how steady the measured lead time is
  const supRel = useMemo(() => supplierReliabilityOf({ shipments: shipmentsEnriched, leadStats, sinceIso: new Date(Date.now() - 540*DAY_MS).toISOString().slice(0,10) }), [shipmentsEnriched, leadStats]);
  const scoreRows = useMemo(() => {
    const idx = Object.fromEntries(supIndex.map(x => [x.name, x]));
    return vendors.filter(v => v.name !== 'ספק לא ידוע').map(v => {
      const pi = idx[v.name], rt = supReturns[v.name];
      return { name: v.name, ownMade: v.ownMade, items: v.items.length,
        curPct: pi ? pi.curPct : null, fxPct: pi ? pi.fxPct : null, ilsPct: pi ? pi.ilsPct : null, priceN: pi ? pi.n : 0,
        retRate: rt?.rate ?? null, retQ: rt?.retQ || 0, retV: rt?.retV || 0, soldQ: rt?.soldQ || 0, corrQ: rt?.corrQ || 0, topRet: rt?.products?.[0] || null, retProducts: rt?.products || [],
        onTime: v.rel?.onTimePct ?? null, onTimeSrc: v.rel?.onTimeSource || null, spend12: v.pb?.spend12 || 0,
        rel: supRel[v.name] || null, relScore: supRel[v.name]?.score ?? null, delayedPct: supRel[v.name]?.delayedPct ?? null, leadMedian: supRel[v.name]?.leadMedian ?? null };
    });
  }, [vendors, supIndex, supReturns, supRel]);
  const renderScorecard = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const pct = (v, bad = 3) => v==null ? <span className={muted}>—</span> : <span className={`font-bold tabular-nums ${v>=bad?'text-red-500':v<=-bad?'text-emerald-500':''}`} dir="ltr">{v>0?'+':''}{v.toFixed(1)}%</span>;
    const rateCls = (r) => r==null ? muted : r>=5 ? 'text-red-500' : r>=2 ? (isDarkMode?'text-orange-300':'text-orange-600') : (isDarkMode?'text-emerald-300':'text-emerald-600');
    const rows = sortRows('score', scoreRows, { topRet: x => x.topRet?.retQ || null });
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <p className={`font-bold ${strong}`}>ציון ספקים</p>
          <p className={`text-xs mt-0.5 ${muted}`}><b>מגמת מחירים</b> — אותם מוצרים, 6 החודשים האחרונים מול שנה קודם, משוקלל לפי כמות: כמה הספק העלה במטבע שלו, כמה הוסיף השער, וכמה יצא בשקלים. <b>החזרות</b> — יחידות שלקוחות החזירו מתוך מה שנמכר מהמוצרים של הספק ב-12 החודשים האחרונים. <b>אמינות</b> (0–100) — מתחיל ב-100 ויורד על משלוחים שתאריך ההגעה שלהם נדחה (בקובץ המשלח, 18 חודשים), על אורך הדחיות ועל זמן אספקה שקופץ מהזמנה להזמנה. <b>זמן אספקה בפועל</b> — חציון הימים משליחת ההזמנה ועד חשבונית הספק, ± כמה הוא משתנה. לחיצה על ספק פותחת את העמוד שלו.</p>
        </div>
        <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <div className="overflow-x-auto">
            <table className={`w-full text-sm text-right min-w-[980px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={`text-[11px] font-semibold ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
                <tr>
                  {sortTh('score','name','ספק',{className:`px-4 py-2.5 sticky right-0 z-[1] ${isDarkMode?'bg-slate-900':'bg-slate-50'}`})}
                  {sortTh('score','curPct','מחיר הספק',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','fxPct','השפעת שער',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','ilsPct','סה״כ בשקלים',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','retRate','החזרות',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','retV','שווי החזרות',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','topRet','מוחזר הכי הרבה',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','relScore','אמינות',{className:'px-3 py-2.5',firstDir:'asc'})}
                  {sortTh('score','delayedPct','משלוחים שנדחו',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','leadMedian','זמן אספקה בפועל',{className:'px-3 py-2.5',firstDir:'desc'})}
                  {sortTh('score','spend12','קניות 12 ח׳',{className:'px-3 py-2.5',firstDir:'desc'})}
                </tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {rows.map(x => (
                  <tr key={x.name} onClick={()=>{ setVendor(x.name); setViewMode('suppliers'); }} className={`cursor-pointer ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                    <td className={`px-4 py-2.5 font-semibold sticky right-0 z-[1] max-w-[180px] ${isDarkMode?'bg-slate-800':'bg-white'} ${strong}`}>{x.ownMade && <Factory className="w-4 h-4 inline ml-1 text-violet-500" aria-hidden="true"/>}{x.name}<span className={`block text-[11px] font-normal ${muted}`}>{x.items} מוצרים{x.priceN ? ` · ${x.priceN} בהשוואת מחיר` : ''}</span></td>
                    <td className="px-3 py-2.5 text-xs">{pct(x.curPct)}</td>
                    <td className="px-3 py-2.5 text-xs">{pct(x.fxPct)}</td>
                    <td className="px-3 py-2.5 text-xs">{pct(x.ilsPct)}</td>
                    <td className={`px-3 py-2.5 text-xs font-bold tabular-nums ${rateCls(x.retRate)}`}>{x.retRate==null ? '—' : `${x.retRate.toFixed(1)}%`}<span className={`block text-[10px] font-normal ${muted}`}>{x.retQ ? `${Math.round(x.retQ)} מתוך ${Math.round(x.soldQ).toLocaleString()}` : ''}</span></td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">{x.retV ? formatShort(x.retV) : ''}</td>
                    <td className="px-3 py-2.5 text-xs max-w-[220px]">{x.topRet ? <><span className={`block truncate ${strong}`} title={x.topRet.n}>{x.topRet.n}</span><span className={muted}>{Math.round(x.topRet.retQ)} יח׳{x.topRet.rate!=null?` · ${x.topRet.rate.toFixed(0)}%`:''}</span></> : '—'}</td>
                    <td className="px-3 py-2.5 text-xs">{x.relScore==null ? <span className={muted}>—</span> : <span className={`font-bold tabular-nums ${x.relScore>=80?(isDarkMode?'text-emerald-300':'text-emerald-600'):x.relScore>=60?(isDarkMode?'text-orange-300':'text-orange-600'):'text-red-500'}`}>{x.relScore}</span>}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">{x.rel?.ships ? <>{x.rel.delayed}/{x.rel.ships}{x.rel.delayed ? <span className={`block text-[10px] ${muted}`}>ממוצע {x.rel.avgDelay} ימי דחייה</span> : null}</> : '—'}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">{x.rel?.leadMedian!=null ? <>{x.rel.leadMedian} ימים{x.rel.leadN>=3 ? <span className={muted}> ±{x.rel.leadStd}</span> : null}<span className={`block text-[10px] ${muted}`}>{x.rel.leadN} אספקות{x.rel.transit!=null?` · שיט ${x.rel.transit} ימים`:''}</span></> : '—'}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">{x.spend12 ? formatShort(x.spend12) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ── Order calendar & spend forecast ──
  const calendar = useMemo(() => orderCalendar(products, { monthsToStock, openOrders: ordersEnriched, skipSuppliers: [OWN_MADE] }), [products, monthsToStock, ordersEnriched]);
  const [calOpen, setCalOpen] = useState(null);
  const [calUrg, setCalUrg] = useState('');
  const [prodMoreOpen, setProdMoreOpen] = useState(false);
  const renderCalendar = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const MONTHS_HE = ['ינו׳','פבר׳','מרץ','אפר׳','מאי','יוני','יולי','אוג׳','ספט׳','אוק׳','נוב׳','דצמ׳'];
    const mLabel = (m) => `${MONTHS_HE[Number(m.slice(5,7))-1]} ${m.slice(2,4)}`;
    const cash = calendar.months.map(m => ({ ...m, label: mLabel(m.m), open: Math.round(m.open), planned: Math.round(m.planned) }));
    const total = cash.reduce((a, m) => a + m.open + m.planned, 0);
    const badge = (d) => d <= 0 ? ['עכשיו', procChipCls('now', isDarkMode)] : d <= 7 ? ['השבוע', procChipCls('watch', isDarkMode)] : d <= 14 ? ['בשבועיים', procChipCls('watch', isDarkMode)] : [null, procChipCls('muted', isDarkMode)];
    const supsInCash = [...new Set(calendar.months.flatMap(m => Object.keys(m.bySup)))]
      .map(name => ({ name, total: calendar.months.reduce((a, m) => a + (m.bySup[name] || 0), 0) })).sort((a, b) => b.total - a.total);
    const urgOf = (d) => d <= 0 ? 'now' : d <= 7 ? 'week' : d <= 31 ? 'month' : 'later';
    const URG = [['now','עכשיו'],['week','השבוע'],['month','החודש']];
    const urgCount = Object.fromEntries(URG.map(([k]) => [k, calendar.suppliers.filter(x => urgOf(x.daysToNext)===k)]));
    const supShown = calUrg ? calendar.suppliers.filter(x => urgOf(x.daysToNext)===calUrg) : calendar.suppliers;
    const makeN = actionKpis.makeCount || 0;
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} px-4 py-3 flex flex-wrap items-center gap-2`}>
          <p className={`font-bold ${strong}`}>להזמין — לפי ספק</p>
          <span className={`text-xs ${muted}`}>{calendar.suppliers.length} ספקים · לחיצה על ספק פותחת את המוצרים ודף הזמנה</span>
          <div className="flex flex-wrap gap-1.5 mr-auto">
            <button type="button" aria-pressed={!calUrg} onClick={()=>setCalUrg('')} className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${!calUrg?'bg-slate-900 text-white border-slate-900':(isDarkMode?'border-slate-600 text-slate-300':'border-slate-200 bg-white text-slate-600')}`}>הכל {calendar.suppliers.length}</button>
            {URG.filter(([k]) => urgCount[k].length).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={calUrg===k} onClick={()=>setCalUrg(calUrg===k?'':k)} title={`שווי משוער ${formatShort(urgCount[k].reduce((a,x)=>a+(x.value||0),0))}`}
                className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${calUrg===k?'bg-slate-900 text-white border-slate-900':(isDarkMode?'border-slate-600 text-slate-300':'border-slate-200 bg-white text-slate-600')}`}>
                <span className="inline-block w-1.5 h-1.5 rounded-full ml-1.5 align-middle" style={{background: k==='now'?procDotColor.now:k==='week'?procDotColor.soon:'#94a3b8'}}/>{l} {urgCount[k].length}
              </button>
            ))}
          </div>
        </div>
        <details className="group">
          <summary className={`cursor-pointer text-xs ${muted} hover:underline list-none`}>איך מחושב "להזמין עד"?</summary>
          <p className={`text-xs mt-1 ${muted}`}>
לכל ספק — מתי ההזמנה הבאה צריכה לצאת (לפי המוצר הראשון שהמלאי שלו + מה שבדרך, פחות מלאי הביטחון, לא יחזיק את זמן האספקה), ואילו מוצרים כדאי לצרף אליה (שיגיעו לנקודת הזמנה עד 30 יום אחריה). לא כולל ייצור עצמי.</p>
        </details>
        <div className={`${box} overflow-hidden`}>
          {!calendar.suppliers.length ? <p className={`px-5 py-10 text-center text-sm ${muted}`}>אין מוצרים עם מלאי ומכירות לחישוב</p> : (
            <ul className={`divide-y ${isDarkMode?'divide-slate-700/60':'divide-slate-100'}`}>
              {supShown.map(s => {
                const [bt, bc] = badge(s.daysToNext);
                const open = calOpen === s.name;
                return (
                  <li key={s.name}>
                    <button type="button" onClick={()=>setCalOpen(open ? null : s.name)} aria-expanded={open} className={`w-full text-right px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                      <span className="flex-1 min-w-[200px]">
                        <span className={`block font-semibold ${strong}`}>{s.name}</span>
                        <span className={`text-xs ${muted}`}>זמן אספקה {s.lead} ח׳ · {s.join} מוצרים בהזמנה{s.nowCount ? ` · ל-${s.nowCount} היה צריך להזמין כבר` : ''}</span>
                      </span>
                      <span className="text-left">
                        <span className={`block text-xs ${muted}`}>להזמין עד</span>
                        <span className={`block font-bold ${strong}`}>{s.daysToNext <= 0 ? 'היום' : isoToDisplay(s.next)}</span>
                      </span>
                      {bt && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${bc}`}>{bt}</span>}
                      <span className="text-left min-w-[80px]"><span className={`block text-xs ${muted}`}>שווי משוער</span><span className={`block font-bold tabular-nums ${strong}`}>{s.value ? formatShort(s.value) : '—'}</span></span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${muted} ${open?'rotate-180':''}`}/>
                    </button>
                    {open && (
                      <div className={`px-5 pb-4 space-y-2 ${isDarkMode?'bg-slate-900/30':'bg-slate-50/60'}`}>
                        {(() => { const v = vendors.find(x => x.name===s.name); return v && (
                          <div className="pt-3 flex flex-wrap gap-2">
                            <button type="button" onClick={()=>openSupplierOrderSheet(v)} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">דף הזמנה לספק (אנגלית)</button>
                            <button type="button" onClick={()=>{ setVendor(s.name); setViewMode('suppliers'); }} className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${isDarkMode?'border-slate-600 text-slate-200':'border-slate-200 bg-white text-slate-700'}`}>עמוד הספק — לשנות כמויות</button>
                          </div>); })()}
                        {isNarrow ? (
                          <ul className={`mt-2 rounded-xl border divide-y ${isDarkMode?'border-slate-700 divide-slate-700 bg-slate-800':'border-slate-200 divide-slate-100 bg-white'}`}>
                            {sortRows('cal', s.joinItems).map(i => (
                              <li key={i.k} className="px-3 py-2.5">
                                <div className="flex items-start gap-2"><span className={`flex-1 min-w-0 text-sm font-semibold ${strong}`}>{i.n}</span><b className={`text-sm tabular-nums ${strong}`}>{i.qtyNext.toLocaleString()} יח׳</b></div>
                                <p className={`text-xs mt-0.5 ${muted}`}><SkuLink sku={i.k}/> · מלאי {i.stock?.toLocaleString() ?? '—'}{i.incoming ? ` · בדרך ${i.incoming.toLocaleString()}` : ''} · מספיק ל-{i.cover} · <span className={i.late?'text-red-500 font-bold':''}>{i.late ? 'להזמין עכשיו' : `עד ${isoToDisplay(i.orderAt)}`}</span></p>
                              </li>
                            ))}
                          </ul>
                        ) : (
                        <div className={`mt-2 overflow-x-auto rounded-xl border ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
                          <table className={`w-full text-sm text-right min-w-[860px] ${isDarkMode?'text-slate-300 bg-slate-800':'text-slate-600 bg-white'}`}>
                            <thead className={`text-[11px] font-semibold ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
                              <tr>
                                {sortTh('cal','k','מק"ט',{className:'px-3 py-2'})}{sortTh('cal','n','מוצר',{className:'px-3 py-2'})}
                                {sortTh('cal','stock','מלאי',{className:'px-3 py-2',firstDir:'desc'})}{sortTh('cal','incoming','בדרך',{className:'px-3 py-2',firstDir:'desc'})}
                                {sortTh('cal','avg','ממוצע לחודש',{className:'px-3 py-2',firstDir:'desc'})}{sortTh('cal','cover','מספיק ל (ימים)',{className:'px-3 py-2'})}
                                {sortTh('cal','orderAt','להזמין עד',{className:'px-3 py-2'})}{sortTh('cal','qtyNext','כמות',{className:'px-3 py-2',firstDir:'desc'})}
                                {sortTh('cal','value','שווי',{className:'px-3 py-2',firstDir:'desc'})}
                              </tr>
                            </thead>
                            <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                              {sortRows('cal', s.joinItems).map(i => (
                                <tr key={i.k} className={i.late ? (isDarkMode?'bg-red-500/5':'bg-red-50/40') : ''}>
                                  <td className={`px-3 py-1.5 text-xs font-mono whitespace-nowrap ${muted}`}><SkuLink sku={i.k}/></td>
                                  <td className={`px-3 py-1.5 ${strong}`}>{i.n}</td>
                                  <td className={`px-3 py-1.5 text-xs tabular-nums ${i.stock<=0?'text-red-500 font-bold':''}`}>{i.stock?.toLocaleString() ?? '—'}</td>
                                  <td className="px-3 py-1.5 text-xs tabular-nums">{i.incoming ? i.incoming.toLocaleString() : ''}</td>
                                  <td className="px-3 py-1.5 text-xs tabular-nums">{i.avg ? i.avg.toFixed(i.avg<10?1:0) : ''}</td>
                                  <td className="px-3 py-1.5 text-xs tabular-nums">{i.cover}</td>
                                  <td className={`px-3 py-1.5 text-xs whitespace-nowrap ${i.late?'text-red-500 font-bold':''}`}>{i.late ? 'עכשיו' : isoToDisplay(i.orderAt)}</td>
                                  <td className={`px-3 py-1.5 text-xs tabular-nums font-bold ${strong}`}>{i.qtyNext.toLocaleString()}{!i.qty && <span className={`font-normal text-[10px] ${muted}`}> (הבאה)</span>}</td>
                                  <td className="px-3 py-1.5 text-xs tabular-nums">{i.value ? formatShort(i.value) : ''}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        )}
                        <p className={`text-[11px] ${muted}`}>"מספיק ל" = מלאי + בדרך, בקצב המכירות. "(הבאה)" = עוד לא דחוף — כמות של {monthsToStock} חודשי מלאי יעד, כדי לצרף לאותה הזמנה.</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {makeN > 0 && <button type="button" onClick={()=>{ setVendor(OWN_MADE); setViewMode('suppliers'); }} className={`w-full text-right px-5 py-2.5 border-t text-xs ${isDarkMode?'border-slate-700 text-violet-300':'border-slate-100 text-violet-700'} hover:underline`}>ועוד {makeN} מוצרים לייצור עצמי — לרשימת הייצור ←</button>}
        </div>

        <details className={`${box} p-5 group`}>
          <summary className={`cursor-pointer list-none flex items-center gap-2 font-bold ${strong}`}><ChevronDown className={`w-4 h-4 transition-transform group-open:rotate-180 ${muted}`}/>כמה כסף ייצא לספקים — 6 חודשים קדימה <span className={`text-xs font-normal ${muted}`}>{formatShort(total)}</span></summary>
          <p className={`text-xs mt-0.5 mb-3 ${muted}`}>הזמנות פתוחות לפי תאריך האספקה, והזמנות מומלצות לפי מועד ההזמנה (חוזר כל {monthsToStock} חודשי מלאי יעד). בשקלים, לפי השערים בהגדרות. הערכה לתכנון. סה״כ: <b className={strong}>{formatShort(total)}</b></p>
          <div style={{ height: 240 }} dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={cash} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#e2e8f0'} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} reversed />
                <YAxis tick={{ fontSize: 10 }} width={52} tickFormatter={v => formatShort(v)} orientation="right" />
                <RechartsTooltip formatter={(v, n) => [formatCurrency(v), n === 'open' ? 'הזמנות פתוחות' : 'הזמנות מומלצות']} />
                <Bar dataKey="open" stackId="a" fill="#2563eb" isAnimationActive={false} />
                <Bar dataKey="planned" stackId="a" fill={isDarkMode ? '#64748b' : '#94a3b8'} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className={`text-[11px] mt-1 ${muted}`}><span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-600 align-middle" /> הזמנות פתוחות · <span className={`inline-block w-2.5 h-2.5 rounded-sm align-middle ${isDarkMode ? 'bg-slate-500' : 'bg-slate-400'}`} /> הזמנות מומלצות</p>
          {supsInCash.length > 0 && (
            <div className="overflow-x-auto mt-4">
              <table className={`w-full text-xs text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`font-semibold ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                  <tr><th className="px-2 py-1.5">ספק</th>{cash.map(m => <th key={m.m} className="px-2 py-1.5">{m.label}</th>)}<th className="px-2 py-1.5">סה״כ</th></tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {supsInCash.slice(0, 20).map(x => (
                    <tr key={x.name}>
                      <td className={`px-2 py-1.5 font-semibold ${strong}`}>{x.name}</td>
                      {calendar.months.map(m => <td key={m.m} className="px-2 py-1.5 tabular-nums">{m.bySup[x.name] ? formatShort(m.bySup[x.name]) : ''}</td>)}
                      <td className={`px-2 py-1.5 tabular-nums font-bold ${strong}`}>{formatShort(x.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {supsInCash.length > 20 && <p className={`text-[11px] mt-1 ${muted}`}>ועוד {supsInCash.length - 20} ספקים</p>}
            </div>
          )}
        </details>
      </div>
    );
  };
  // ── Price tracker: search a product, see every supplier invoice price, and whether the latest is right ──
  const [priceSku, setPriceSku] = useState(null);
  const [priceSearch, setPriceSearch] = useState('');
  const [priceFilter, setPriceFilter] = useState('issues'); // issues | high | all
  const [priceInIls, setPriceInIls] = useState(false);
  const priceChecks = useMemo(() => {
    const poPrice = {}, catalog = {};
    ordersEnriched.forEach(o => { if (o.unitPriceOriginal > 0) poPrice[o.productKey] = { p: o.unitPriceOriginal, cur: o.currency || 'ILS', po: o.poNumber || '' }; });
    Object.entries(costMap).forEach(([k, v]) => { if (v > 0) catalog[k] = { p: v, cur: currencyMap[k] || 'ILS' }; });
    const blocked = new Set(products.filter(p => p.orderBlocked).map(p => p.sku));
    const all = priceCheck(priceHist, { poPrice, catalog, names: nameMap });
    Object.keys(all).forEach(k => { if (blocked.has(k)) all[k].blocked = true; });
    return all;
  }, [priceHist, ordersEnriched, costMap, currencyMap, nameMap, products]);
  const priceTopRef = useRef(null);
  const openPrice = (k) => { setPriceSku(k); setPriceSearch(''); setTimeout(() => priceTopRef.current?.scrollIntoView({ behavior:'smooth', block:'start' }), 50); };
  const renderPriceTracker = () => {
    if (!purchaseLines.length) return null;
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const curOf = (c) => c==='ILS' ? null : c;
    const pctEl = (v, invert) => v==null ? <span className={muted}>—</span> : <span className={`font-bold tabular-nums ${(invert?-v:v)>=5?'text-red-500':(invert?-v:v)<=-5?'text-emerald-500':''}`} dir="ltr">{v>0?'+':''}{v.toFixed(1)}%</span>;
    const VERDICT = { high:{t:'מחיר גבוה', c: isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-700'}, check:{t:'לבדיקה', c: isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-800'}, ok:{t:'תקין', c: isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-700'} };
    const all = Object.values(priceChecks);
    const matches = priceSearch.trim().length >= 2 ? all.filter(x => smartMatch(x.name, priceSearch) || smartMatch(x.k, priceSearch)).sort((a,b) => b.spend12 - a.spend12).slice(0, 12) : [];
    const sel = priceSku ? priceChecks[priceSku] : null;
    const pts = sel ? (priceHist[sel.k] || []) : [];
    // chart: one line per supplier (and currency); ₪ when currencies differ or when asked
    const curs = [...new Set(pts.map(x => x.cur))];
    const useIls = priceInIls || curs.length > 1;
    const series = [...new Set(pts.map(x => useIls ? x.s : `${x.s}|${x.cur}`))];
    const chartData = pts.map(x => ({ d: x.d, [useIls ? x.s : `${x.s}|${x.cur}`]: Math.round((useIls ? x.ils : x.p) * 100) / 100, q: x.q, inv: x.inv }));
    const COLORS = ['#2563eb','#d97706','#059669','#db2777','#7c3aed','#0891b2'];
    const rows = sortRows('priceCheck', all.filter(x => priceFilter==='all' ? true : !x.blocked && (priceFilter==='high' ? x.verdict==='high' : x.verdict!=='ok'))
      .map(x => ({ ...x, lastD: x.last.d, s: x.last.s, reason: x.reasons.find(r => r.lvl!=='good')?.text || '' })), { verdict: x => ({high:0,check:1,ok:2})[x.verdict] });
    const histRows = [...pts].reverse().map((x, i, arr) => {
      const prevSame = arr.slice(i+1).find(y => y.s === x.s && y.cur === x.cur && y.inv !== x.inv);
      return { ...x, chg: prevSame ? (x.p / prevSame.p - 1) * 100 : null };
    });
    return (
      <div className="space-y-4" ref={priceTopRef}>
        <div className={`${box} p-5 space-y-4`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[220px]">
              <h3 className={`font-bold ${strong}`}>בדיקת מחיר למוצר</h3>
              <p className={`text-xs mt-0.5 ${muted}`}>כל המחירים מחשבוניות הספק ב-Priority — האם המחיר האחרון תקין, ממה הוא שונה ולמה</p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3 ${muted}`}/>
              <input type="search" value={priceSearch} onChange={e=>setPriceSearch(e.target.value)} placeholder="חיפוש מוצר — שם או מק״ט" aria-label="חיפוש מוצר לבדיקת מחיר"
                className={`w-full pr-9 pl-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
              {matches.length > 0 && (
                <ul className={`absolute z-20 mt-1 w-full max-h-80 overflow-y-auto rounded-xl border shadow-xl ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                  {matches.map(x => (
                    <li key={x.k}><button type="button" onClick={()=>openPrice(x.k)} className={`w-full text-right px-3 py-2 text-sm ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-50'}`}>
                      <span className={`block font-semibold truncate ${strong}`}>{x.name}</span>
                      <span className={`text-[11px] ${muted}`}><span className="font-mono"><SkuLink sku={x.k}/></span> · {x.last.s} · {formatUnitCost(x.last.p, curOf(x.last.cur))} · <span className={`px-1 rounded ${VERDICT[x.verdict].c}`}>{VERDICT[x.verdict].t}</span></span>
                    </button></li>
                  ))}
                </ul>
              )}
              {priceSearch.trim().length >= 2 && !matches.length && <p className={`absolute mt-1 text-xs ${muted}`}>לא נמצא מוצר עם חשבוניות ספק</p>}
            </div>
          </div>

          {sel && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex-1 min-w-[220px]">
                  <p className={`text-lg font-bold leading-snug ${strong}`}>{sel.name}</p>
                  <p className={`text-xs ${muted}`}><span className="font-mono"><SkuLink sku={sel.k}/></span> · {sel.nAll} חשבוניות ספק · ספק אחרון: {sel.last.s}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-bold ${VERDICT[sel.verdict].c}`}>{VERDICT[sel.verdict].t}</span>
                <button type="button" onClick={()=>setPriceSku(null)} aria-label="סגור בדיקת מחיר" className={`p-1.5 rounded-lg ${isDarkMode?'text-slate-400 hover:bg-slate-700':'text-slate-500 hover:bg-slate-100'}`}><X className="w-4 h-4"/></button>
              </div>
              {sel.reasons.length > 0 ? (
                <ul className="space-y-1">
                  {sel.reasons.map((x,i) => <li key={i} className={`text-sm flex gap-2 ${x.lvl==='high'?(isDarkMode?'text-red-300':'text-red-700'):x.lvl==='good'?(isDarkMode?'text-emerald-300':'text-emerald-700'):(isDarkMode?'text-orange-300':'text-orange-800')}`}><span aria-hidden="true">{x.lvl==='good'?'✓':'•'}</span>{x.text}</li>)}
                </ul>
              ) : <p className={`text-sm ${isDarkMode?'text-emerald-300':'text-emerald-700'}`}>✓ המחיר האחרון בטווח הרגיל — לא נמצא משהו חריג</p>}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  ['מחיר אחרון', formatUnitCost(sel.last.p, curOf(sel.last.cur)), `${isoToDisplay(sel.last.d)} · ${sel.last.q.toLocaleString()} יח׳${sel.last.cur!=='ILS'?` · ≈₪${sel.last.ils.toFixed(2)}`:''}`],
                  ['חשבונית קודמת', sel.prev ? formatUnitCost(sel.prev.p, curOf(sel.prev.cur)) : '—', sel.prev ? <>{isoToDisplay(sel.prev.d)} · {pctEl(sel.vsPrev)}</> : 'אין חשבונית קודמת מאותו ספק'],
                  ['מחיר רגיל (12 ח׳)', sel.med!=null ? formatUnitCost(sel.med, curOf(sel.last.cur)) : '—', sel.med!=null ? <>חציון · האחרון {pctEl(sel.vsMed)}</> : 'מעט מדי חשבוניות'],
                  ['טווח 12 ח׳', sel.n12 ? `${formatUnitCost(sel.min, curOf(sel.last.cur))} – ${formatUnitCost(sel.max, curOf(sel.last.cur))}` : '—', `${sel.n12} חשבוניות מהספק הזה`],
                  ['בהזמנה פתוחה', sel.poP ? formatUnitCost(sel.poP.p, curOf(sel.poP.cur)) : '—', sel.poP ? <>{sel.poP.po} · מול האחרון {pctEl(sel.poVsLast)}</> : 'אין הזמנה פתוחה'],
                  ['בכרטיס הפריט', sel.catP ? formatUnitCost(sel.catP.p, curOf(sel.catP.cur)) : '—', sel.catP ? <>מול האחרון {pctEl(sel.catVsLast)}</> : 'אין מחיר בכרטיס'],
                  ['קניות 12 ח׳', sel.qty12 ? `${Math.round(sel.qty12).toLocaleString()} יח׳` : '—', sel.spend12 ? `≈ ${formatShort(sel.spend12)}` : ''],
                  ['ספקים אחרים (12 ח׳)', sel.others.length ? sel.others.map(o => o.s.split(' - ')[0]).join(', ') : 'אין', sel.others.length ? sel.others.map(o => `${formatUnitCost(o.p, curOf(o.cur))}`).join(' · ') : 'רק הספק הזה'],
                ].map(([l, v, sub]) => (
                  <div key={l} className={`rounded-xl p-3 ${isDarkMode?'bg-slate-900/50':'bg-slate-50'}`}>
                    <p className={`text-[11px] ${muted}`}>{l}</p>
                    <p className={`text-sm sm:text-base font-bold tabular-nums break-words ${strong}`}>{v}</p>
                    <p className={`text-[11px] ${muted}`}>{sub}</p>
                  </div>
                ))}
              </div>

              {pts.length > 1 && (
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <p className={`text-sm font-bold ${strong}`}>מחיר לאורך זמן {useIls ? '(₪ ליחידה)' : `(${curs[0]==='ILS'?'₪':curs[0]} ליחידה)`}</p>
                    {curs.length===1 && curs[0]!=='ILS' && <label className={`text-xs inline-flex items-center gap-1.5 ${muted}`}><input type="checkbox" checked={priceInIls} onChange={e=>setPriceInIls(e.target.checked)}/>הצג בשקלים</label>}
                  </div>
                  <div style={{height:220}} dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={chartData} margin={{top:6,right:8,left:0,bottom:0}}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode?'#334155':'#e2e8f0'}/>
                        <XAxis dataKey="d" tick={{fontSize:10}} tickFormatter={d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4)}/>
                        <YAxis tick={{fontSize:10}} width={50} domain={['auto','auto']}/>
                        <RechartsTooltip formatter={(v, n) => [v, String(n).split('|')[0]]} labelFormatter={d => isoToDisplay(d)}/>
                        {series.length > 1 && <Legend formatter={n => String(n).split('|').join(' · ')} wrapperStyle={{fontSize:11}}/>}
                        {series.map((sname, i) => <Line key={sname} type="stepAfter" dataKey={sname} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={{r:3}} connectNulls isAnimationActive={false}/>)}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div>
                <p className={`text-sm font-bold mb-1.5 ${strong}`}>כל החשבוניות ({histRows.length})</p>
                <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-xl border border-inherit">
                  <table className={`w-full text-sm text-right min-w-[720px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                    <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                      <tr>{['תאריך','ספק','חשבונית','הזמנה','כמות','מחיר ליח׳','₪ ליח׳','שינוי מהקודם'].map(h => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
                    </thead>
                    <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                      {histRows.map((x, i) => (
                        <tr key={x.inv + i} className={i===0 ? (isDarkMode?'bg-blue-500/10':'bg-blue-50/60') : ''}>
                          <td className="px-3 py-2 text-xs whitespace-nowrap">{isoToDisplay(x.d)}</td>
                          <td className="px-3 py-2 text-xs">{x.s}</td>
                          <td className="px-3 py-2 text-xs font-mono">{x.inv}</td>
                          <td className="px-3 py-2 text-xs font-mono">{x.po || '—'}</td>
                          <td className="px-3 py-2 text-xs tabular-nums">{x.q.toLocaleString()}</td>
                          <td className={`px-3 py-2 text-xs tabular-nums font-bold ${strong}`}>{formatUnitCost(x.p, curOf(x.cur))}</td>
                          <td className="px-3 py-2 text-xs tabular-nums">{x.cur==='ILS' ? '—' : `₪${x.ils.toFixed(2)}`}{x.cur!=='ILS' && <span className={`text-[10px] ${muted}`}> (שער {Number(x.rate).toFixed(3)})</span>}</td>
                          <td className="px-3 py-2 text-xs">{pctEl(x.chg)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={`${box} overflow-hidden`}>
          <div className={`px-5 py-3 border-b flex flex-wrap items-center gap-3 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <div className="flex-1 min-w-[220px]">
              <h3 className={`font-bold text-sm ${strong}`}>מחירים לבדיקה</h3>
              <p className={`text-[11px] mt-0.5 ${muted}`}>המחיר האחרון מעל הרגיל, עלייה מהחשבונית הקודמת, ספק אחר זול יותר, הזמנה פתוחה במחיר גבוה, או כרטיס פריט לא מעודכן. לחיצה פותחת את כל ההיסטוריה.</p>
            </div>
            <div role="group" aria-label="סינון" className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
              {[['issues',`לבדיקה (${all.filter(x=>!x.blocked && x.verdict!=='ok').length})`],['high',`גבוה (${all.filter(x=>!x.blocked && x.verdict==='high').length})`],['all',`הכל (${all.length})`]].map(([k,l]) => (
                <button key={k} type="button" aria-pressed={priceFilter===k} onClick={()=>setPriceFilter(k)} className={`px-2.5 py-1 rounded-md font-semibold ${priceFilter===k?(isDarkMode?'bg-slate-600 text-white':'bg-white shadow text-slate-800'):(isDarkMode?'text-slate-300':'text-slate-500')}`}>{l}</button>
              ))}
            </div>
          </div>
          {rows.length===0 ? <p className={`px-5 py-8 text-center text-xs ${muted}`}>אין מחירים חריגים</p> : (
            <div className="overflow-x-auto max-h-[28rem] overflow-y-auto">
              <table className={`w-full text-sm text-right min-w-[860px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`text-[11px] font-semibold sticky top-0 z-[2] ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}><tr>
                  {sortTh('priceCheck','verdict','מצב',{className:'px-4 py-2.5'})}{sortTh('priceCheck','name','מוצר',{className:'px-4 py-2.5'})}{sortTh('priceCheck','s','ספק',{className:'px-4 py-2.5'})}
                  {sortTh('priceCheck','lastD','חשבונית אחרונה',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('priceCheck','vsPrev','מול קודם',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('priceCheck','vsMed','מול רגיל',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('priceCheck','spend12','קניות 12 ח׳',{className:'px-4 py-2.5',firstDir:'desc'})}
                  <th className="px-4 py-2.5">למה</th>
                </tr></thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {rows.slice(0, 300).map(x => (
                    <tr key={x.k} onClick={()=>openPrice(x.k)} className={`cursor-pointer ${priceSku===x.k?(isDarkMode?'bg-blue-500/10':'bg-blue-50'):''} ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                      <td className="px-4 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${VERDICT[x.verdict].c}`}>{VERDICT[x.verdict].t}</span></td>
                      <td className="px-4 py-2.5"><p className={`font-medium truncate max-w-[220px] ${strong}`} title={x.name}>{x.name}</p><p className={`text-[11px] font-mono ${muted}`}><SkuLink sku={x.k}/></p></td>
                      <td className="px-4 py-2.5 text-xs">{x.s}</td>
                      <td className="px-4 py-2.5 text-xs tabular-nums"><b className={strong}>{formatUnitCost(x.last.p, curOf(x.last.cur))}</b> <span className={muted}>{isoToDisplay(x.last.d)}</span></td>
                      <td className="px-4 py-2.5 text-xs">{pctEl(x.vsPrev)}</td>
                      <td className="px-4 py-2.5 text-xs">{pctEl(x.vsMed)}</td>
                      <td className="px-4 py-2.5 text-xs tabular-nums">{x.spend12 ? formatShort(x.spend12) : '—'}</td>
                      <td className={`px-4 py-2.5 text-xs max-w-[320px] ${muted}`}>{x.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };
  const renderInvoicePrices = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const head = `text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`;
    const pct = (v) => <span className={`font-bold tabular-nums ${v>0.05?'text-red-500':v<-0.05?'text-emerald-500':''}`}>{v>0?'+':''}{v.toFixed(1)}%</span>;
    const ups = sortRows('invUps', invoicePriceUps.map(x => ({ ...x, name: nameMap[x.k] || priceHist[x.k]?.[0]?.n || x.k })));
    const idx = sortRows('supIdx', supIndex);
    if (!purchaseLines.length) return null;
    return (
      <>
        <div className={box}>
          <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <h3 className={`font-bold text-sm ${strong}`}>מדד מחירים לפי ספק — 6 חודשים אחרונים מול שנה קודם</h3>
            <p className={`text-[11px] mt-0.5 ${muted}`}>אותם מוצרים, משוקלל לפי כמות. "מחיר הספק" = השינוי במטבע שלו; "שער" = כמה מהשינוי בשקלים בא מהמטבע. צריך קניות מאותו מוצר בשתי התקופות.</p>
          </div>
          {idx.length===0 ? <p className={`px-5 py-8 text-center text-xs ${muted}`}>עוד אין מספיק היסטוריה להשוואה שנתית</p> : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className={`w-full text-sm text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={head}><tr>
                  {sortTh('supIdx','name','ספק',{className:'px-4 py-2.5'})}{sortTh('supIdx','n','מוצרים בהשוואה',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('supIdx','curPct','מחיר הספק',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supIdx','fxPct','שער',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('supIdx','ilsPct','סה״כ בשקלים',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supIdx','spend','קניות (6 ח׳)',{className:'px-4 py-2.5',firstDir:'desc'})}
                </tr></thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {idx.map(x => (
                    <tr key={x.name} className={isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}>
                      <td className={`px-4 py-2.5 text-sm font-medium ${strong}`}>{x.name}</td>
                      <td className="px-4 py-2.5 text-xs tabular-nums">{x.n}</td>
                      <td className="px-4 py-2.5 text-xs">{pct(x.curPct)}</td>
                      <td className="px-4 py-2.5 text-xs">{pct(x.fxPct)}</td>
                      <td className="px-4 py-2.5 text-xs">{pct(x.ilsPct)}</td>
                      <td className="px-4 py-2.5 text-xs tabular-nums">{formatShort(x.spend)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  };

  // ── Open orders to look at: stuck lines, inactive items, what can wait and what can still be added ──
  const [poReviewOpen, setPoReviewOpen] = useState(null);
  const poReview = useMemo(() => {
    const stale = ordersEnriched.filter(o => o.stale).sort((a, b) => (b.ageDays || 0) - (a.ageDays || 0));
    const inactive = ordersEnriched.filter(o => o.inactiveItem && o.status !== 'received');
    const postponeBySup = {};
    products.filter(p => p.postponeQty > 0 && !p.orderBlocked).forEach(p => {
      const lines = ordersEnriched.filter(o => (o.productKey === p.sku || o.productName === p.name) && o.status !== 'received' && !o.excluded);
      const notShipped = lines.filter(o => !o.shipRef || (!o.shipRef.arrived && !o.shipRef.dep));
      const s = (postponeBySup[p.supplier || 'ספק לא ידוע'] ||= { name: p.supplier || 'ספק לא ידוע', items: [], value: 0 });
      const value = p.unitCost ? p.postponeQty * p.unitCost : 0;
      s.items.push({ p, qty: p.postponeQty, value, pos: [...new Set(lines.map(o => o.poNumber).filter(Boolean))], canChange: notShipped.length > 0 });
      s.value += value;
    });
    // suppliers with an order that has not left yet (not on a shipment, sent in the last 60 days): what else to add to it
    const addBySup = {};
    ordersEnriched.filter(o => o.status !== 'received' && !o.shipRef && o.ageDays != null && o.ageDays <= 60 && o.supplier).forEach(o => {
      const s = (addBySup[o.supplier] ||= { name: o.supplier, pos: new Set(), items: [] }); if (o.poNumber) s.pos.add(o.poNumber);
    });
    Object.values(addBySup).forEach(s => {
      s.items = products.filter(p => p.supplier === s.name && p.suggestedOrder > 0 && !p.orderBlocked && (p.status === 'now' || p.status === 'soon'))
        .sort((a, b) => a.statusRank - b.statusRank || (b.orderCost || 0) - (a.orderCost || 0));
      s.pos = [...s.pos];
    });
    return { stale, inactive, postpone: Object.values(postponeBySup).sort((a, b) => b.value - a.value),
      add: Object.values(addBySup).filter(s => s.items.length).sort((a, b) => b.items.length - a.items.length) };
  }, [ordersEnriched, products]);
  const renderPoReview = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const { stale, inactive, postpone, add } = poReview;
    const sections = [
      ['stale', `שורות פתוחות יותר מחצי שנה בלי משלוח (${stale.length})`, stale.length, stale.filter(o => !o.excluded).length ? 'watch' : 'muted'],
      ['inactive', `מוצר לא פעיל בפריוריטי בהזמנה פתוחה (${inactive.length})`, inactive.length, 'now'],
      ['postpone', `אפשר לדחות או לבטל (${postpone.reduce((a, s) => a + s.items.length, 0)} מוצרים · ${formatShort(postpone.reduce((a, s) => a + s.value, 0))})`, postpone.length, 'watch'],
      ['add', `אפשר להוסיף להזמנה שעוד לא יצאה (${add.length} ספקים)`, add.length, 'ok'],
    ].filter(x => x[2]);
    if (!sections.length) return null;
    const td = 'px-3 py-2';
    return (
      <div className={box}>
        <div className="px-5 pt-4 pb-2"><p className={`font-bold ${strong}`}>לבדיקה בהזמנות הפתוחות</p></div>
        <ul className={`divide-y ${isDarkMode?'divide-slate-700/60':'divide-slate-100'}`}>
          {sections.map(([id, title, , k]) => (
            <li key={id}>
              <button type="button" onClick={()=>setPoReviewOpen(poReviewOpen===id?null:id)} aria-expanded={poReviewOpen===id} className={`w-full text-right px-5 py-3 flex items-center gap-2 ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded ${procChipCls(k, isDarkMode)}`}>●</span>
                <span className={`flex-1 text-sm font-semibold ${strong}`}>{title}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${muted} ${poReviewOpen===id?'rotate-180':''}`}/>
              </button>
              {poReviewOpen===id && (
                <div className="px-5 pb-4 overflow-x-auto">
                  {id==='stale' && <>
                    <p className={`text-xs mb-2 ${muted}`}>הכמות שלהן עדיין נספרת כ"בדרך" ומקטינה את ההמלצה להזמין. אם הספק לא ישלח אותן — סמן "לא לספור", וההמלצה תתעדכן מיד. אפשר לבטל את הסימון בכל רגע. (בפריוריטי לא משתנה כלום.)</p>
                    <table className="w-full text-xs text-right min-w-[720px]"><thead className={muted}><tr><th className={td}>הזמנה</th><th className={td}>ספק</th><th className={td}>מוצר</th><th className={td}>כמות</th><th className={td}>פתוחה</th><th className={td}>נספרת כבדרך?</th></tr></thead>
                      <tbody>{stale.map(o => (
                        <tr key={o.id} className={o.excluded ? 'opacity-60' : ''}><td className={`${td} font-mono`}>{o.poNumber||'—'}</td><td className={td}>{o.supplier||'—'}</td><td className={td}>{o.productName}<span className={`block font-mono ${muted}`}>{o.productKey}</span></td>
                          <td className={`${td} tabular-nums`}>{o.orderedQty}</td><td className={td}>{o.ageDays} ימים</td>
                          <td className={td}><button type="button" onClick={()=>togglePoExclude(o.lineKey, !o.excluded)} className={`px-2.5 py-1 rounded-lg border font-semibold ${o.excluded?(isDarkMode?'border-slate-600 text-slate-300':'border-slate-300 text-slate-600'):'border-amber-400 text-amber-700 bg-amber-50'}`}>{o.excluded ? `לא נספרת (מ-${isoToDisplay(poExclude[o.lineKey]||'')}) · להחזיר` : 'נספרת · לא לספור'}</button></td></tr>
                      ))}</tbody></table>
                  </>}
                  {id==='inactive' && <>
                    <p className={`text-xs mb-2 ${muted}`}>המוצר מסומן "לא פעיל" בכרטיס הפריט בפריוריטי, אבל יש לו הזמנה פתוחה. כדאי לבדוק אם ההזמנה עדיין רלוונטית — או להחזיר את המוצר לפעיל.</p>
                    <table className="w-full text-xs text-right min-w-[560px]"><thead className={muted}><tr><th className={td}>הזמנה</th><th className={td}>ספק</th><th className={td}>מוצר</th><th className={td}>כמות</th></tr></thead>
                      <tbody>{inactive.map(o => <tr key={o.id}><td className={`${td} font-mono`}>{o.poNumber||'—'}</td><td className={td}>{o.supplier||'—'}</td><td className={td}>{o.productName}<span className={`block font-mono ${muted}`}>{o.productKey}</span></td><td className={`${td} tabular-nums`}>{o.orderedQty}</td></tr>)}</tbody></table>
                  </>}
                  {id==='postpone' && <>
                    <p className={`text-xs mb-2 ${muted}`}>המלאי + ההזמנות הפתוחות כבר מעל מה שהתכנון צריך (זמן אספקה + חודשי מלאי + מלאי ביטחון). "אפשר לדחות" = הכמות שמעל היעד, עד גובה מה שבהזמנה. "עוד לא יצא" = ההזמנה עוד לא על משלוח — אפשר לבקש מהספק לדחות או להוריד.</p>
                    {postpone.map(sp => (
                      <div key={sp.name} className="mb-3">
                        <p className={`text-xs font-bold ${strong}`}>{sp.name} · {formatShort(sp.value)}</p>
                        <table className="w-full text-xs text-right min-w-[720px]"><thead className={muted}><tr><th className={td}>מוצר</th><th className={td}>מלאי</th><th className={td}>בדרך</th><th className={td}>יעד התכנון</th><th className={td}>אפשר לדחות</th><th className={td}>שווי</th><th className={td}>הזמנות</th></tr></thead>
                          <tbody>{sp.items.sort((a,b)=>b.value-a.value).map(x => (
                            <tr key={x.p.key}><td className={td}><button type="button" onClick={()=>setDrawerKey(x.p.key)} className="underline text-right">{x.p.name}</button><span className={`block font-mono ${muted}`}>{x.p.sku}</span></td>
                              <td className={`${td} tabular-nums`}>{x.p.currentStock}</td><td className={`${td} tabular-nums`}>{x.p.incomingQty || ''}</td><td className={`${td} tabular-nums`}>{Math.round(x.p.planTarget)}</td>
                              <td className={`${td} tabular-nums font-bold`}>{x.qty}</td><td className={`${td} tabular-nums`}>{x.value ? formatShort(x.value) : ''}</td>
                              <td className={td}><span className="font-mono">{x.pos.join(', ')}</span>{x.canChange ? <span className="block text-emerald-600">עוד לא יצא</span> : <span className={`block ${muted}`}>כבר במשלוח</span>}</td></tr>
                          ))}</tbody></table>
                      </div>
                    ))}
                  </>}
                  {id==='add' && <>
                    <p className={`text-xs mb-2 ${muted}`}>לספקים האלה יש הזמנה מ-60 הימים האחרונים שעוד לא שויכה למשלוח — אולי אפשר לצרף אליה מוצרים שצריך להזמין בכל מקרה, ולחסוך משלוח נפרד.</p>
                    {add.map(sp => (
                      <div key={sp.name} className="mb-3">
                        <p className={`text-xs font-bold ${strong}`}>{sp.name} · הזמנות פתוחות: <span className="font-mono">{sp.pos.join(', ')}</span></p>
                        <table className="w-full text-xs text-right min-w-[560px]"><thead className={muted}><tr><th className={td}>מוצר</th><th className={td}>סטטוס</th><th className={td}>מלאי + בדרך</th><th className={td}>מומלץ להזמין</th><th className={td}>שווי</th></tr></thead>
                          <tbody>{sp.items.map(p => <tr key={p.key}><td className={td}><button type="button" onClick={()=>setDrawerKey(p.key)} className="underline text-right">{p.name}</button><span className={`block font-mono ${muted}`}>{p.sku}</span></td><td className={td}><span className={`px-1.5 py-0.5 rounded ${procChipCls(p.status, isDarkMode)}`}>{PROC_STATUS_LABEL[p.status]}</span></td><td className={`${td} tabular-nums`}>{p.effectiveStock}</td><td className={`${td} tabular-nums font-bold`}>{p.suggestedOrder}</td><td className={`${td} tabular-nums`}>{p.orderCost ? formatShort(p.orderCost) : ''}</td></tr>)}</tbody></table>
                      </div>
                    ))}
                  </>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };
  // who to sell the excess to: customers who bought it in the last 2 years and not in the last 60 days
  const excessWho = useMemo(() => { let pol = {}; try { pol = JSON.parse(localStorage.getItem('custPolicy') || '{}') || {}; } catch { /* none */ } const no = noCreditSet(pol); return excessBuyers(excessData, salesLines.filter(l => !no.has(String(l.cid))), { cards: customerCards }); }, [excessData, salesLines, customerCards]);
  const [excessTab, setExcessTab] = useState('products');
  const [excessOpenSku, setExcessOpenSku] = useState(null);
  const exportExcessCalls = () => {
    if (!window.XLSX) return;
    const aoa = [['לקוח','מס׳ לקוח','עיר','מוצר','מק"ט','הוא קנה (שנתיים)','קנה לאחרונה','עודף במלאי'],
      ...excessWho.byCustomer.flatMap(c => c.items.map(it => [c.name, c.cid, c.city, it.n, it.k, it.hisQ, it.hisLast, it.excessQty]))];
    const wb = window.XLSX.utils.book_new(); const ws = window.XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{wch:28},{wch:10},{wch:12},{wch:36},{wch:14},{wch:12},{wch:12},{wch:10}];
    if (!wb.Workbook) wb.Workbook = {}; wb.Workbook.Views = [{ RTL: true }];
    window.XLSX.utils.book_append_sheet(wb, ws, 'למי להציע'); window.XLSX.writeFile(wb, `מלאי_עודף_למי_להציע_${new Date().toISOString().slice(0,10)}.xlsx`);
  };
  // price lists to update (cost went up, selling price did not follow) — "רווחיות ומחירונים"
  const priceCheckRows = useMemo(() => priceListCheck(purchasePriceHistory(purchaseLines.filter(l => !inactiveSet.has(l.k))), salesLines, { names: nameMap, exclude: inactiveSet }), [purchaseLines, salesLines, nameMap, inactiveSet]);
  const [marginFilter, setMarginFilter] = useState('all');
  // the "מוצרים" page: one light row per item the site knows (incl. never sold / inactive), searchable by barcode and supplier codes
  useEffect(() => {
    if (!onCatalog) return;
    const supCodes = {};
    const belowSet = new Set(), belowMin = {};
    priceCheckRows.forEach(r => { if (r.belowCost) { belowSet.add(r.k); belowMin[r.k] = { price: r.priceNow, cost: r.costNow, q12: r.q12 }; } });
    Object.values(supInfo.supPart || {}).forEach(m => Object.entries(m || {}).forEach(([k, c]) => { if (c) (supCodes[k] ||= []).push(c); }));
    onCatalog(productsAll.map(p => ({ key: p.key, sku: p.sku || '', name: p.name || '', family: p.family || itemsExtra?.[p.sku]?.fam || '',
      stock: p.currentStock ?? null, incoming: p.incomingQty || 0, avg: p.avgMonthly || 0, lastSale: p.lastSalePriority || '',
      supplier: p.supplier || '', cost: p.unitCost || 0, unit: itemsExtra?.[p.sku]?.unit || '', belowCost: !!belowSet.has(p.sku), below: belowMin[p.sku] || null, inactive: !!p.inactive, noSales: !!p.noSales, isNew: !!p.isNew,
      barcode: itemsExtra?.[p.sku]?.barcode || '', supCodes: (supCodes[p.sku] || []).join(' ') })));
  }, [productsAll, onCatalog, itemsExtra, supInfo, priceCheckRows]);
  const renderMargin = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`;
    const rows = priceCheckRows.filter(r => marginFilter === 'all' || r.flag === marginFilter);
    const lost = priceCheckRows.reduce((a, r) => a + (r.lostYear || 0), 0);
    const pct = (v) => v == null ? '—' : <span dir="ltr">{v > 0 ? '+' : ''}{Math.round(v)}%</span>;
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} p-5`}>
          <p className={`font-bold ${strong}`}>מחירונים לעדכן — העלות עלתה, מחיר המכירה לא</p>
          <p className={`text-xs mt-1 ${muted}`}>לכל מוצר שנמכר ונקנה בשנה האחרונה: מחיר הקנייה בחשבונית הספק האחרונה מול זו שלפני חצי שנה לפחות (בשקלים, בשער של כל חשבונית), ומחיר המכירה הממוצע ליחידה ב-90 הימים שלפני כל אחת מהן (היום: 90 הימים האחרונים). <b>נשחק בשנה</b> = (עליית העלות פחות עליית המחיר, ליחידה) × הכמות שנמכרה ב-12 החודשים האחרונים. הרווח הוא גולמי מול מחיר הספק — בלי הובלה, מכס ושחרור.</p>
          <div className="flex flex-wrap gap-6 mt-3">
            <div><p className={`text-xs ${muted}`}>מוצרים שהמחיר שלהם לא עודכן</p><p className={`text-2xl font-bold ${strong}`}>{priceCheckRows.filter(r=>r.flag==='lag').length}</p></div>
            <div><p className={`text-xs ${muted}`}>נמכרים מתחת לעלות</p><p className="text-2xl font-bold text-red-500">{priceCheckRows.filter(r=>r.belowCost).length}</p></div>
            <div><p className={`text-xs ${muted}`}>נשחק בשנה (הערכה)</p><p className={`text-2xl font-bold ${strong}`}>{formatShort(lost)}</p></div>
          </div>
        </div>
        <div className={`${box} overflow-hidden`}>
          <div className="p-3 flex gap-1">
            {[['all','הכל'],['below','מתחת לעלות'],['lag','המחיר לא עודכן']].map(([k,l]) => <button key={k} type="button" aria-pressed={marginFilter===k} onClick={()=>setMarginFilter(k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${marginFilter===k?'bg-slate-900 text-white border-slate-900':(isDarkMode?'border-slate-600 text-slate-300':'border-slate-200 text-slate-600')}`}>{l}</button>)}
          </div>
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[980px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                <tr>{['מוצר','ספק','עלות אז → עכשיו','שינוי עלות','מחיר מכירה אז → עכשיו','שינוי מחיר','רווח גולמי אז → עכשיו','נמכר ב-12 ח׳','נשחק בשנה'].map(h => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {rows.map(r => (
                  <tr key={r.k} onClick={()=>{ const p = productsAll.find(x=>x.sku===r.k); if (p) setDrawerKey(p.key); }} className={`cursor-pointer ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                    <td className="px-3 py-2"><p className={`font-medium truncate max-w-[240px] ${strong}`}>{r.name}</p><p className={`text-[11px] font-mono ${muted}`}>{r.k}</p>{r.belowCost && <span className="text-[10px] font-bold text-red-500">נמכר מתחת לעלות</span>}</td>
                    <td className="px-3 py-2 text-xs">{r.sup || '—'}</td>
                    <td className="px-3 py-2 text-xs tabular-nums">{formatCurrency(r.costThen)} → <b>{formatCurrency(r.costNow)}</b><span className={`block text-[10px] ${muted}`}>{isoToDisplay(r.costThenD)} → {isoToDisplay(r.costNowD)}</span></td>
                    <td className="px-3 py-2 text-xs font-bold text-red-500">{pct(r.costPct)}</td>
                    <td className="px-3 py-2 text-xs tabular-nums">{r.priceThen!=null?formatCurrency(r.priceThen):'—'} → <b>{r.priceNow!=null?formatCurrency(r.priceNow):'—'}</b></td>
                    <td className="px-3 py-2 text-xs font-semibold">{pct(r.pricePct)}</td>
                    <td className="px-3 py-2 text-xs">{r.marginThen!=null?`${Math.round(r.marginThen)}%`:'—'} → <b className={r.marginNow!=null&&r.marginNow<r.marginThen-3?'text-red-500':''}>{r.marginNow!=null?`${Math.round(r.marginNow)}%`:'—'}</b></td>
                    <td className="px-3 py-2 text-xs tabular-nums">{r.q12.toLocaleString()}</td>
                    <td className={`px-3 py-2 tabular-nums font-bold ${strong}`}>{r.lostYear ? formatShort(r.lostYear) : ''}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={9} className={`px-4 py-12 text-center ${muted}`}>אין מוצרים כאלה</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };
  const renderExcess = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`;
    const rows = sortRows('excess', excessData, { excessValue: p => p.excessValue, poExcess: p => p.poExcess || null });
    const bar = (list) => {
      const max = Math.max(1, ...list.map(x => x.value));
      return list.map(x => (
        <div key={x.name} className="flex items-center gap-2 text-sm">
          <span className={`w-40 truncate ${strong}`} title={x.name}>{x.name}</span>
          <div className={`flex-1 h-2 rounded-full ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}><div className="h-2 rounded-full bg-orange-500" style={{width:`${Math.max(3, x.value/max*100)}%`}}/></div>
          <b className={`w-20 text-left tabular-nums ${strong}`}>{formatShort(x.value)}</b>
          <span className={`w-14 text-xs ${muted}`}>{x.n} פריטים</span>
        </div>
      ));
    };
    return (
      <div className="space-y-4 animate-in fade-in duration-300">
        <div className={`${box} p-5 flex flex-wrap items-center gap-6`}>
          <div className="flex-1 min-w-[260px]">
            <p className={`font-bold ${strong}`}>מלאי עודף — נמכר, אבל יש יותר מדי</p>
            <p className={`text-xs mt-0.5 ${muted}`}>מלאי + בדרך מעבר למה שהתכנון צריך (צפי מכירות לזמן האספקה + חודשי היעד, מלאי ביטחון) ועוד מרווח. השווי לפי עלות. פריטים שלא נמכרים בכלל נמצאים ב"מלאי תקוע".</p>
          </div>
          <label className={`flex items-center gap-2 text-xs ${muted}`}>מרווח:
            <select value={excessMarginMonths} onChange={e=>setExcessMarginMonths(Number(e.target.value))} style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
              className={`px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
              {[1,2,3,6,12].map(m => <option key={m} value={m}>{m} ח׳</option>)}
            </select>
          </label>
          <div className="flex gap-6">
            <div><p className={`text-xs ${muted}`}>כסף בעודף (במחסן)</p><p className={`text-2xl font-bold ${strong}`}>{formatShort(excessSummary.value)}</p></div>
            <div><p className={`text-xs ${muted}`}>הזמנות פתוחות מיותרות</p><p className={`text-2xl font-bold ${excessSummary.poCount?(isDarkMode?'text-orange-300':'text-orange-700'):strong}`}>{excessSummary.poCount} <span className="text-sm font-semibold">· {formatShort(excessSummary.poValue)}</span></p></div>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${box} p-5 space-y-2`}><p className={`text-sm font-bold mb-1 ${strong}`}>לפי ספק</p>{bar(excessSummary.bySup)}</div>
          <div className={`${box} p-5 space-y-2`}><p className={`text-sm font-bold mb-1 ${strong}`}>לפי משפחה</p>{bar(excessSummary.byFam)}</div>
        </div>
        <div className="flex gap-1">
          {[['products', `מוצרים בעודף (${rows.length})`], ['who', `למי להציע (${excessWho.byCustomer.length} לקוחות)`]].map(([k,l]) => (
            <button key={k} type="button" aria-pressed={excessTab===k} onClick={()=>setExcessTab(k)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${excessTab===k?'bg-slate-900 text-white':(isDarkMode?'text-slate-300 hover:bg-slate-700':'text-slate-600 hover:bg-slate-100')}`}>{l}</button>
          ))}
        </div>
        {excessTab === 'who' && (
          <div className={`${box} overflow-hidden`}>
            <div className="p-4 flex flex-wrap items-start gap-3">
              <p className={`text-xs flex-1 min-w-[260px] ${muted}`}>לקוחות שקנו מוצרים שיש מהם עודף — ב-24 החודשים האחרונים, ולא ב-60 הימים האחרונים. הם מכירים את המוצר ואולי צריכים שוב. ממוינים לפי <b>פוטנציאל</b>: מה שהם קונים בשנה מהמוצרים האלה (עד גובה העודף), במחיר הקנייה שלנו.</p>
              <button type="button" onClick={exportExcessCalls} disabled={!excessWho.byCustomer.length} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40">רשימת טלפונים — Excel</button>
            </div>
            <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
              <table className={`w-full text-sm text-right min-w-[760px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                  <tr>{['לקוח','עיר','מוצרים בעודף שקנה','קנה לאחרונה','פוטנציאל'].map(h => <th key={h} className="px-4 py-2.5">{h}</th>)}</tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {excessWho.byCustomer.slice(0, 200).map(c => (
                    <tr key={c.cid}>
                      <td className="px-4 py-2.5"><button type="button" onClick={()=>onOpenCustomer?.(c.cid)} className={`font-medium hover:underline text-right ${strong}`}>{c.name}</button><p className={`text-[11px] ${muted}`}>{c.cid}{c.city ? ` · ${c.city}` : ''}</p></td>
                      <td className="px-4 py-2.5 text-xs">{c.city || '—'}</td>
                      <td className="px-4 py-2.5 text-xs">{c.items.slice(0, 3).map(it => <span key={it.k} className="block truncate max-w-[320px]">{it.n} <span className={muted}>(קנה {it.hisQ})</span></span>)}{c.items.length > 3 && <span className={muted}>ועוד {c.items.length - 3}</span>}</td>
                      <td className="px-4 py-2.5 text-xs">{isoToDisplay(c.last)}</td>
                      <td className={`px-4 py-2.5 tabular-nums font-bold ${strong}`}>{c.value ? formatShort(c.value) : ''}</td>
                    </tr>
                  ))}
                  {!excessWho.byCustomer.length && <tr><td colSpan={5} className={`px-4 py-12 text-center ${muted}`}>אין לקוחות כאלה</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {excessTab === 'products' && <div className={`${box} overflow-hidden`}>
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[960px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={`text-[11px] font-semibold sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                <tr>
                  {sortTh('excess','name','מוצר',{className:'px-4 py-2.5'})}
                  {sortTh('excess','supplier','ספק',{className:'px-4 py-2.5'})}
                  {sortTh('excess','currentStock','מלאי',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','incomingQty','בדרך',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','avgMonthly','ממוצע לחודש',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','coverMonths','מספיק ל-',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','excessQty','עודף',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','excessValue','שווי עודף',{className:'px-4 py-2.5',firstDir:'desc'})}
                  {sortTh('excess','poExcess','הזמנה מיותרת',{className:'px-4 py-2.5',firstDir:'desc'})}
                  <th className="px-4 py-2.5">למי להציע</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {rows.map(p => (<React.Fragment key={p.key}>
                  <tr onClick={()=>setDrawerKey(p.key)} className={`cursor-pointer ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}`}>
                    <td className="px-4 py-2.5"><p className={`font-medium truncate max-w-[240px] ${strong}`} title={p.name}>{p.name}</p><p className={`text-[11px] font-mono ${muted}`}>{p.sku}</p></td>
                    <td className="px-4 py-2.5 text-xs">{p.supplier || '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.currentStock.toLocaleString()}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.incomingQty ? p.incomingQty.toLocaleString() : ''}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.avgMonthly.toFixed(p.avgMonthly<10?1:0)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{p.coverMonths >= 99 ? '99+' : Math.round(p.coverMonths)} ח׳</td>
                    <td className="px-4 py-2.5 tabular-nums font-semibold">{p.excessQty.toLocaleString()}</td>
                    <td className={`px-4 py-2.5 tabular-nums font-bold ${strong}`}>{p.excessValue!=null ? formatShort(p.excessValue) : '—'}</td>
                    <td className="px-4 py-2.5">{p.poExcess > 0 ? <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>{p.poExcess.toLocaleString()} יח׳ — לשקול לדחות/לבטל</span> : <span className={muted}>—</span>}</td>
                    <td className="px-4 py-2.5">{(excessWho.byProduct[p.sku]||[]).length ? <button type="button" onClick={e=>{ e.stopPropagation(); setExcessOpenSku(excessOpenSku===p.sku?null:p.sku); }} className={`text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{excessWho.byProduct[p.sku].length} לקוחות</button> : <span className={`text-xs ${muted}`}>—</span>}</td>
                  </tr>
                  {excessOpenSku===p.sku && <tr><td colSpan={10} className={`px-6 py-3 ${isDarkMode?'bg-slate-900/40':'bg-slate-50'}`}>
                    <p className={`text-xs mb-1 ${muted}`}>קנו את המוצר בשנתיים האחרונות ולא ב-60 הימים האחרונים:</p>
                    <div className="flex flex-wrap gap-2">{(excessWho.byProduct[p.sku]||[]).slice(0, 15).map(c => <button key={c.cid} type="button" onClick={()=>onOpenCustomer?.(c.cid)} className={`text-xs px-2 py-1 rounded-lg border ${isDarkMode?'border-slate-600 text-slate-200':'border-slate-200 text-slate-700 bg-white'} hover:underline`}>{c.name} · קנה {Math.round(c.q)} · אחרון {isoToDisplay(c.last)}</button>)}</div>
                  </td></tr>}
                </React.Fragment>
                ))}
                {!rows.length && <tr><td colSpan={10} className={`px-4 py-12 text-center ${muted}`}>אין מלאי עודף לפי ההגדרות</td></tr>}
              </tbody>
            </table>
          </div>
        </div>}
      </div>
    );
  };
  // Production list for the in-house items: printable (or PDF) and Excel.
  const openProductionList = (v) => {
    const today = new Date();
    const rows = v.items.filter(p => orderQtyFor(p) > 0)
      .sort((a,b) => (a.statusRank??4)-(b.statusRank??4) || (a.effectiveCoverDays??9999)-(b.effectiveCoverDays??9999))
      .map(p => {
        const cover = p.effectiveCoverDays != null ? Math.max(0, Math.round(p.effectiveCoverDays)) : null;
        const due = cover != null ? new Date(today.getTime() + cover*DAY_MS) : null;
        return { sku: p.sku, name: p.name, stock: p.currentStock ?? '', avg: Math.round(p.avgMonthly||0), cover, due: due ? due.toLocaleDateString('he-IL') : '', qty: orderQtyFor(p), urgent: p.status==='now' };
      });
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
    const html = `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>רשימת ייצור</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 14px;color:#475569;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #cbd5e1;padding:7px 8px;text-align:right}th{background:#f1f5f9}
td.n{text-align:center;font-variant-numeric:tabular-nums}tr.u td{background:#fef2f2}.ok{width:44px}@media print{body{margin:10mm}}</style></head><body>
<h1>רשימת ייצור — ${esc(today.toLocaleDateString('he-IL'))}</h1>
<p>${rows.length} מוצרים · שורות באדום = דחוף (המלאי ייגמר לפני הזמן שנקבע לייצור) · "נדרש עד" = התאריך שבו המלאי צפוי להיגמר</p>
<table><thead><tr><th>מק"ט</th><th>מוצר</th><th>מלאי</th><th>ממוצע לחודש</th><th>מספיק ל (ימים)</th><th>נדרש עד</th><th>כמות לייצור</th><th class="ok">בוצע</th></tr></thead><tbody>
${rows.map(x => `<tr${x.urgent?' class="u"':''}><td>${esc(x.sku)}</td><td>${esc(x.name)}</td><td class="n">${esc(x.stock)}</td><td class="n">${x.avg}</td><td class="n">${x.cover ?? '—'}</td><td class="n">${esc(x.due)||'—'}</td><td class="n"><b>${x.qty.toLocaleString()}</b></td><td></td></tr>`).join('')}
</tbody></table></body></html>`;
    const onExcel = () => {
      if (!window.XLSX) return;
      const aoa = [['מק"ט','מוצר','מלאי','ממוצע לחודש','מספיק ל (ימים)','נדרש עד','כמות לייצור','דחוף'], ...rows.map(x => [x.sku, x.name, x.stock, x.avg, x.cover ?? '', x.due, x.qty, x.urgent ? 'כן' : ''])];
      const wb = window.XLSX.utils.book_new(); const ws = window.XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{wch:14},{wch:40},{wch:8},{wch:12},{wch:12},{wch:12},{wch:12},{wch:6}];
      if (!wb.Workbook) wb.Workbook = {}; wb.Workbook.Views = [{ RTL: true }];
      window.XLSX.utils.book_append_sheet(wb, ws, 'רשימת ייצור');
      window.XLSX.writeFile(wb, `רשימת_ייצור_${today.toISOString().slice(0,10)}.xlsx`);
    };
    setDocPreview({ kind:'print', title:`רשימת ייצור (${rows.length})`, html, onExcel });
  };
  // Order sheet for a supplier (English, to send to the supplier yourself): the quantities from this page,
  // the supplier's own part numbers (from Priority, when they exist), packs and the last price. Nothing goes to Priority.
  const openSupplierOrderSheet = (v) => {
    const today = new Date();
    const supPart = supInfo.supPart?.[v.name] || {};
    const rows = v.items.filter(p => orderQtyFor(p) > 0).sort((a, b) => String(a.sku).localeCompare(String(b.sku)))
      .map(p => {
        const qty = orderQtyFor(p);
        const price = p.unitCostOriginal ?? null, cur = p.currency || 'ILS';
        return { sku: p.sku, sup: supPart[p.sku] || '', name: p.name, qty, pack: p.packSize > 1 ? p.packSize : null, packs: p.packSize > 1 ? Math.ceil(qty / p.packSize) : null, price, cur, total: price != null ? price * qty : null };
      });
    const totals = {}; rows.forEach(r => { if (r.total != null) totals[r.cur] = (totals[r.cur] || 0) + r.total; });
    const fmt = (n) => n == null ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
    const dateTxt = today.toLocaleDateString('en-GB');
    const html = `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><title>Purchase request</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 12px;color:#475569;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}
td.n{text-align:right;font-variant-numeric:tabular-nums}td.he{direction:rtl;text-align:right}tfoot td{font-weight:bold}@media print{body{margin:10mm}}</style></head><body>
<h1>Purchase request — ${esc(v.name)}</h1>
<p>Doron Gates · ${esc(dateTxt)} · ${rows.length} items · Please confirm quantities, prices and the shipping date.</p>
<table><thead><tr><th>#</th><th>Our code</th><th>Your code</th><th>Description</th><th>Qty</th><th>Packs</th><th>Unit price</th><th>Total</th></tr></thead><tbody>
${rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td>${esc(r.sku)}</td><td>${esc(r.sup)}</td><td class="he">${esc(r.name)}</td><td class="n"><b>${fmt(r.qty)}</b></td><td class="n">${r.packs ? `${r.packs} × ${r.pack}` : ''}</td><td class="n">${r.price != null ? `${fmt(r.price)} ${esc(r.cur)}` : ''}</td><td class="n">${r.total != null ? `${fmt(r.total)} ${esc(r.cur)}` : ''}</td></tr>`).join('')}
</tbody><tfoot><tr><td colspan="7" class="n">Total (last known prices)</td><td class="n">${Object.entries(totals).map(([c, a]) => `${fmt(a)} ${esc(c)}`).join(' + ')}</td></tr></tfoot></table>
<p style="margin-top:14px">Prices are the last prices we paid — for reference only.</p></body></html>`;
    const onExcel = () => {
      if (!window.XLSX) return;
      const aoa = [['#','Our code','Your code','Description','Qty','Pack size','Packs','Unit price','Currency','Total'], ...rows.map((r, i) => [i + 1, r.sku, r.sup, r.name, r.qty, r.pack || '', r.packs || '', r.price ?? '', r.cur, r.total ?? ''])];
      const wb = window.XLSX.utils.book_new(); const ws = window.XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [{wch:4},{wch:16},{wch:16},{wch:44},{wch:8},{wch:9},{wch:7},{wch:11},{wch:8},{wch:12}];
      window.XLSX.utils.book_append_sheet(wb, ws, 'Order');
      window.XLSX.writeFile(wb, `PO_request_${String(v.name).replace(/[^\w\u0590-\u05FF-]+/g,'_').slice(0,40)}_${today.toISOString().slice(0,10)}.xlsx`);
    };
    setDocPreview({ kind:'print', title:`דף הזמנה לספק — ${v.name} (${rows.length})`, html, onExcel });
  };
  const renderVendors = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const cardCls = `rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`;
    const headCls = `text-xs font-semibold ${isDarkMode?'bg-slate-900/60 text-slate-400':'bg-slate-50 text-slate-500'}`;
    if (!vendorObj) {
      const list = sortRows('vendors', vendors.filter(v => !vendorSearch || smartMatch(v.name, vendorSearch) || v.items.some(p => smartMatch(p.name, vendorSearch) || smartMatch(p.sku, vendorSearch))), {
        toOrder: v => v.toOrder.length || null,
        worst: v => ({ now:0, soon:1, watch:2, unknown:3, ok:4 }[v.worst] ?? 5),
        incoming: v => (v.ordersCount || 0) + v.ships.length || null,
        spend12: v => v.pb?.spend12 || null,
        lead: v => v.actualLeadDays ?? v.lead * 30,
      });
      const grid = { gridTemplateColumns:'var(--rz-cols, minmax(170px,1.6fr) 120px 130px 170px 110px 110px 130px 20px)' };
      const stickyBg = isDarkMode?'bg-slate-800':'bg-white';
      return (
        <div className={cardCls}>
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <h3 className={`text-base font-bold ${strong}`}>ספקים</h3>
            <span className={`text-sm ${muted}`}>{list.length} ספקים · מה שדורש פעולה למעלה · לחיצה על ספק פותחת את כל המוצרים שלו</span>
            <div className="flex-1"/>
            <input type="search" aria-label="חיפוש ספק או מוצר" placeholder="חיפוש ספק או מוצר" value={vendorSearch} onChange={e=>setVendorSearch(e.target.value)}
              className={`px-3 py-2 border rounded-xl text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[1080px]">
              <div data-rz-grid="vendors" className={`grid gap-4 px-5 py-2.5 ${headCls}`} style={grid}>
                <div className={`sticky right-0 z-[1] -mr-5 pr-5 ${isDarkMode?'bg-slate-900':'bg-slate-50'}`}>{sortHead('vendors','name','ספק')}</div>{sortHead('vendors','toOrder','להזמין',{firstDir:'desc'})}{sortHead('vendors','worst','מצב')}{sortHead('vendors','incoming','בדרך',{firstDir:'desc'})}{sortHead('vendors','lastPo','הזמנה אחרונה',{firstDir:'desc'})}{sortHead('vendors','spend12','קניות 12 ח׳',{firstDir:'desc'})}{sortHead('vendors','lead','זמן אספקה',{firstDir:'desc'})}<div/>
              </div>
              {list.map((v, vi) => {
                const st = v.worst;
                const firstPhasing = v.phasing && !(list[vi-1]?.phasing);
                return (
                  <React.Fragment key={v.name}>
                  {firstPhasing && <div className={`px-5 py-2 text-xs font-bold border-t ${isDarkMode?'bg-slate-900/60 text-slate-400 border-slate-700':'bg-slate-50 text-slate-500 border-slate-200'}`}>ספקים בהפסקה — לא נכללים בהמלצות ובהתראות</div>}
                  <button type="button" onClick={()=>{ setVendor(v.name); setDrawerKey(null);
                    // searched for a product (not the supplier's name) → keep that search inside the supplier
                    setVendorItemSearch(vendorSearch && !smartMatch(v.name, vendorSearch) ? vendorSearch : ''); }}
                    className={`cv-auto w-full text-right grid gap-4 items-center px-5 py-3.5 border-t transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${isDarkMode?'border-slate-700 hover:bg-slate-700/40':'border-slate-100 hover:bg-slate-50'}`} style={grid}>
                    <div className={`min-w-0 sticky right-0 z-[1] -mr-5 pr-5 py-1 ${stickyBg}`}>
                      <p className={`font-bold text-sm truncate flex items-center gap-1.5 ${strong}`} title={v.name}>{v.ownMade && <Factory className="w-4 h-4 shrink-0 text-violet-500" aria-hidden="true"/>}<span className={v.phasing?'opacity-60':''}>{v.name}</span>{v.phasing && <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${procStatusCls('stopped', isDarkMode)}`}>בהפסקה</span>}</p>
                      <p className={`text-xs ${muted}`}>{v.items.length} מוצרים{v.draftCount?` · ${v.draftCount} כמויות שקבעת`:''}</p>
                    </div>
                    <div>
                      {v.toOrder.length ? <>
                        <p className={`text-sm font-bold ${strong}`}>{v.toOrder.length} {v.ownMade?'לייצר':'מוצרים'}</p>
                        <p className={`text-xs ${muted}`}>{v.value>0?formatShort(v.value):''}</p>
                      </> : <span className={muted}>—</span>}
                    </div>
                    <div><span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${procStatusCls(st, isDarkMode)}`}><span className="w-2 h-2 rounded-full" style={{background:procDotColor[st]}}/>{PROC_STATUS_LABEL[st]}</span></div>
                    <div className="min-w-0">
                      {v.ordersCount || v.ships.length ? <>
                        <p className={`text-sm font-semibold ${strong}`}>{v.ordersCount?`${v.ordersCount} שורות הזמנה`:''}{v.ordersCount&&v.ships.length?' · ':''}{v.ships.length?`${v.ships.length} משלוח${v.ships.length>1?'ים':''}`:''}</p>
                        <p className={`text-xs ${v.shipDelayed||v.ordersLate?(isDarkMode?'text-red-300':'text-red-700'):muted}`}>
                          {v.nextShip ? `${v.shipDelayed?'נדחה · ':''}מגיע ${isoToDisplay(v.nextShip.arr)}` : v.ordersLate ? `${v.ordersLate} באיחור` : ''}
                        </p>
                      </> : <span className={muted}>—</span>}
                    </div>
                    <div className={`text-sm ${strong}`}>{v.lastPo ? isoToDisplay(v.lastPo) : '—'}</div>
                    <div className={`text-sm ${strong}`}>{v.pb?.spend12 ? formatShort(v.pb.spend12) : '—'}</div>
                    <div>
                      <p className={`text-sm ${strong}`}>{v.lead} ח׳ <span className={`text-xs font-normal ${muted}`}>{{manual:'ידני',computed:'מחושב','computed-few':'מחושב (1–2 משלוחים)','import-default':'ברירת מחדל ליבוא',global:'ברירת מחדל'}[v.leadInfo.source]}</span></p>
                      <p className={`text-xs ${v.leadInfo.source==='manual' && v.leadInfo.computedDays!=null && v.leadInfo.computedDays > v.lead*30*1.2+3 ?(isDarkMode?'text-orange-300':'text-orange-700'):muted}`}>{v.leadInfo.st ? `בפועל ~${v.leadInfo.st.median} יום (${v.leadInfo.st.n})` : 'אין נתון בפועל'}</p>
                    </div>
                    <ChevronLeft className={`w-4 h-4 ${muted}`}/>
                  </button>
                  </React.Fragment>
                );
              })}
              {!list.length && <p className={`px-5 py-10 text-center text-sm ${muted}`}>לא נמצאו ספקים</p>}
            </div>
          </div>
        </div>
      );
    }

    // ── Supplier page ──
    const v = vendorObj;
    const allRows = [...v.items].sort((a,b) => (a.statusRank??4)-(b.statusRank??4) || (b.avgMonthly||0)-(a.avgMonthly||0));
    const rows = vendorItemSearch ? allRows.filter(p => smartMatch(p.name, vendorItemSearch) || smartMatch(p.sku, vendorItemSearch) || smartMatch(p.family, vendorItemSearch)) : allRows;
    const months = allRows[0]?.trendSeries?.map(d=>d.month) || [];
    const toOrder = allRows.filter(p => orderQtyFor(p) > 0);
    const totalByCur = {};
    toOrder.forEach(p => { if (p.unitCostOriginal) { const c = p.currency||'ILS'; totalByCur[c] = (totalByCur[c]||0) + orderQtyFor(p)*p.unitCostOriginal; } });
    const grid = { gridTemplateColumns:`var(--rz-cols, minmax(220px,1.4fr) ${months.length*24}px 70px 76px 170px 80px 110px 150px)` };
    const markOpts = (p) => [['', p.mtoAuto ? 'אוטומטי — לפי הזמנה' : 'רגיל'], ['stop', 'לא להזמין יותר'], ['mto', 'לפי הזמנה'], ...((v.phasing || p.orderMark==='keep' || p.mtoAuto) ? [['keep', 'ממשיכים להזמין']] : [])];
    const needAlt = v.phasing ? allRows.filter(p => p.orderMark !== 'keep' && p.orderMark !== 'stop' && p.avgMonthly > 0)
      .sort((a, b) => (b.avgMonthly*(b.unitCost||1)) - (a.avgMonthly*(a.unitCost||1))) : [];
    const markedHere = allRows.filter(p => p.orderMark);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <button type="button" onClick={()=>{ setVendor(null); setVendorItemSearch(''); }} className={`inline-flex items-center gap-1 text-sm font-semibold ${isDarkMode?'text-blue-300':'text-blue-700'} hover:underline`}>
              <ChevronRight className="w-4 h-4"/> כל הספקים
            </button>
            <h3 className={`text-2xl font-bold flex items-center gap-2 ${strong}`}>{v.ownMade && <Factory className="w-6 h-6 text-violet-500" aria-hidden="true"/>}{v.name}
              {v.phasing && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${procStatusCls('stopped', isDarkMode)}`}>ספק בהפסקה</span>}</h3>
            {!v.ownMade && v.name !== 'ספק לא ידוע' && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className={`inline-flex items-center gap-2 font-semibold cursor-pointer ${strong}`}>
                  <input type="checkbox" checked={v.phasing} onChange={e=>{ if (!e.target.checked || window.confirm(`לסמן את "${v.name}" כספק בהפסקה?\nכל המוצרים שלו ייצאו מההמלצות ומההתראות, חוץ ממה שתסמן "ממשיכים להזמין".`)) setSupplierPhasing(v.name, e.target.checked); }} className="w-4 h-4 accent-slate-600"/>
                  ספק בהפסקה
                </label>
                <span className={muted}>{v.phasing ? 'המוצרים שלו לא מופיעים בהמלצות, בלוח ההזמנות ובהתראות — חוץ ממה שמסומן "ממשיכים להזמין".' : 'מסמנים כשמפסיקים לעבוד עם הספק.'}</span>
              </div>
            )}
            {v.ownMade && <p className={`text-sm ${muted}`}>מוצרים שמשפחת המוצר שלהם ב-Priority היא "ייצור עצמי" — כאן רואים כמה לייצר, לא להזמין מספק.</p>}
            <p className={`text-sm ${muted}`}>{v.items.length} מוצרים · {v.ownMade ? 'זמן ייצור' : 'זמן אספקה'} {v.lead} ח׳ ({{manual:'ידני',computed:'מחושב מההזמנות','computed-few':'מחושב מ-1–2 משלוחים — הערכה','import-default':'ברירת מחדל ליבוא — 3 ח׳',global:'ברירת מחדל'}[v.leadInfo.source]}){v.pb?.mainCur && v.pb.mainCur!=='ILS' ? ` · מטבע ${v.pb.mainCur}` : ''}</p>
          </div>
          <div className="flex-1"/>
          <div className={`flex flex-wrap gap-5 rounded-xl border px-4 py-2.5 text-sm ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
            {[
              ['קניות 12 ח׳', v.pb?.spend12 ? formatShort(v.pb.spend12) : '—'],
              ['הזמנה אחרונה', v.lastPo ? isoToDisplay(v.lastPo) : '—'],
              ['חשבונית אחרונה', v.pb?.lastInv ? isoToDisplay(v.pb.lastInv) : '—'],
              ['משליחה עד חשבונית', v.leadInfo.st ? `~${v.leadInfo.st.median} יום` : '—'],
              ['הגיעו בזמן', v.rel?.onTimePct!=null ? `${v.rel.onTimePct}%${v.rel.onTimeSource==='po' ? ` (${v.rel.onTimeBase} שורות)` : ' (הערכה)'}` : '—'],
            ].map(([l,val]) => <div key={l} className="flex flex-col"><span className={`text-xs ${muted}`}>{l}</span><b className={strong}>{val}</b></div>)}
          </div>
        </div>

        {renderLeadPanel(v)}
        {(() => {
          const sc = scoreRows.find(x => x.name === v.name);
          if (!sc || (sc.curPct == null && !sc.retProducts.length)) return null;
          const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-slate-100':'text-slate-800';
          const pct = (x) => x==null ? '—' : <b className={x>=3?'text-red-500':x<=-3?'text-emerald-500':strong} dir="ltr">{x>0?'+':''}{x.toFixed(1)}%</b>;
          return (
            <div className={`rounded-2xl border px-5 py-4 space-y-3 text-sm ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                <span><span className={muted}>מחיר הספק (6 ח׳ מול שנה קודם): </span>{pct(sc.curPct)}</span>
                <span><span className={muted}>השפעת שער: </span>{pct(sc.fxPct)}</span>
                <span><span className={muted}>בשקלים: </span>{pct(sc.ilsPct)}</span>
                <span><span className={muted}>החזרות לקוחות (12 ח׳): </span><b className={sc.retRate>=5?'text-red-500':strong}>{sc.retRate==null?'—':`${sc.retRate.toFixed(1)}%`}</b>{sc.retQ ? <span className={muted}> ({Math.round(sc.retQ)} יח׳ · {formatShort(sc.retV)})</span> : null}</span>
              </div>
              {sc.retProducts.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <p className={`text-xs font-semibold ${muted}`}>המוצרים שהכי מוחזרים (12 ח׳)</p>
                    <div className="flex gap-1 text-[11px]" role="group" aria-label="מיון">
                      {[['qty','לפי כמות'],['rate','לפי אחוז'],['value','לפי ₪']].map(([k,l]) => (
                        <button key={k} type="button" aria-pressed={retSort===k} onClick={()=>setRetSort(k)}
                          className={`px-2 py-0.5 rounded-full border ${retSort===k ? (isDarkMode?'bg-slate-600 border-slate-500 text-white':'bg-slate-800 border-slate-800 text-white') : (isDarkMode?'border-slate-600 text-slate-300':'border-slate-300 text-slate-600')}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                  <ul className="space-y-1.5">
                    {[...sc.retProducts].sort(retSort==='rate' ? (a,b)=>(b.rate??0)-(a.rate??0) || b.retQ-a.retQ : retSort==='value' ? (a,b)=>b.retV-a.retV : (a,b)=>b.retQ-a.retQ || (b.rate??0)-(a.rate??0)).slice(0, 5).map(x => (
                      <li key={x.k} className="flex items-center gap-x-2 gap-y-0.5 text-xs flex-wrap">
                        <span className={`font-mono w-28 shrink-0 ${muted}`}><SkuLink sku={x.k}/></span>
                        <span className={`flex-1 min-w-[10rem] truncate ${strong}`} title={x.n}>{x.n}</span>
                        <span className={`shrink-0 ${muted}`}>הוחזרו <b className={strong}>{Math.round(x.retQ)}</b> מתוך {Math.round(x.soldQ)} · {formatShort(x.retV)}</span>
                        <b className={`w-10 shrink-0 text-left ${x.rate>=5?'text-red-500':strong}`}>{x.rate==null?'—':`${x.rate.toFixed(0)}%`}</b>
                      </li>
                    ))}
                  </ul>
                  {sc.corrQ > 0 && <p className={`text-[11px] mt-1 ${muted}`}>לא נספרו {Math.round(sc.corrQ)} יח׳ שזוכו והוחשבנו מחדש לאותו לקוח (תיקון חשבונית, לא החזרה).</p>}
                </div>
              )}
            </div>
          );
        })()}
        {(v.ships.length>0 || v.ordersCount>0) && (
          <div className={`rounded-2xl border px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
            <b className={strong}>בדרך מהספק:</b>
            {v.ships.map(s => (
              <span key={s.id} className="flex items-center gap-2">
                <Truck className={`w-4 h-4 ${muted}`}/>
                <span className={strong}>{s.cont || (s.mode==='LCL'?'משלוח LCL':'משלוח')}</span>
                {s.file && <span className={`text-xs ${muted}`}>תיק <span className="font-mono">{s.file}</span></span>}
                <span className={muted}>{s.stage.label}{s.arr?` · הגעה ${isoToDisplay(s.arr)}`:''}</span>
                {s.delayDays>0 && <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>נדחה ב-{s.delayDays} ימים</span>}
              </span>
            ))}
            {v.ordersCount>0 && <button type="button" onClick={()=>setViewMode('orders')} className={`font-semibold ${isDarkMode?'text-blue-300':'text-blue-700'} hover:underline`}>{v.ordersCount} שורות בהזמנות פתוחות{v.ordersLate?` · ${v.ordersLate} באיחור`:''}</button>}
          </div>
        )}

        {!v.ownMade && (
          <div className={`rounded-2xl border px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
            <span className={`font-semibold ${strong}`}>סטטוס הזמנה למוצרים:</span>
            <span className={muted}>{markedHere.length ? `${markedHere.filter(p=>p.orderMark==='stop').length} "לא להזמין יותר" · ${markedHere.filter(p=>p.orderMark==='keep').length} "ממשיכים להזמין"` : 'אין סימונים'}</span>
            <div className="flex-1"/>
            <button type="button" onClick={()=>{ const ks = rows.filter(p=>!p.orderMark).map(p=>p.sku||p.key); if (ks.length && window.confirm(`לסמן ${ks.length} מוצרים "לא להזמין יותר"?`)) setProductMarks(ks, 'stop'); }} className={`px-2.5 py-1.5 rounded-lg border font-semibold ${isDarkMode?'border-slate-600 text-slate-200':'border-slate-300 text-slate-700'}`}>סמן את כל השאר "לא להזמין יותר"</button>
            {markedHere.length > 0 && <button type="button" onClick={()=>{ if (window.confirm(`לנקות ${markedHere.length} סימונים של מוצרים אצל "${v.name}"?`)) setProductMarks(markedHere.map(p=>p.sku||p.key), null); }} className={`px-2.5 py-1.5 rounded-lg border font-semibold ${isDarkMode?'border-slate-600 text-slate-200':'border-slate-300 text-slate-700'}`}>נקה סימונים</button>}
          </div>
        )}
        {v.phasing && needAlt.length > 0 && (
          <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-orange-500/30':'bg-white border-orange-200'}`}>
            <div className="px-5 py-3">
              <p className={`font-bold text-sm ${strong}`}>מוצרים שצריך להם ספק חלופי ({needAlt.length})</p>
              <p className={`text-xs mt-0.5 ${muted}`}>עדיין נמכרים, והספק בהפסקה. כשתעדכן ב-Priority ספק אחר בכרטיס הפריט — המוצר יעבור אליו בסנכרון הבא. אם עדיין מזמינים אותו מכאן, סמן "ממשיכים להזמין".</p>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className={`w-full text-sm text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-50 text-slate-500'}`}>
                  <tr>{['מק"ט','מוצר','נמכר בחודש','מלאי','בדרך','מספיק עד',''].map((h,i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {needAlt.map(p => {
                    const until = p.effectiveCoverDays != null ? new Date(Date.now() + p.effectiveCoverDays*DAY_MS) : null;
                    const soon = p.effectiveCoverDays != null && p.effectiveCoverDays < 60;
                    return (
                      <tr key={p.key}>
                        <td className={`px-3 py-2 text-xs font-mono ${muted}`}><SkuLink sku={p.sku}/></td>
                        <td className={`px-3 py-2 ${strong}`}>{p.name}</td>
                        <td className="px-3 py-2 text-xs tabular-nums">{p.avgMonthly.toFixed(p.avgMonthly<10?1:0)}</td>
                        <td className="px-3 py-2 text-xs tabular-nums">{p.currentStock ?? '—'}</td>
                        <td className="px-3 py-2 text-xs tabular-nums">{p.incomingQty || ''}</td>
                        <td className={`px-3 py-2 text-xs font-semibold ${soon?'text-red-500':''}`}>{until ? until.toLocaleDateString('he-IL') : '—'}</td>
                        <td className="px-3 py-2"><button type="button" onClick={()=>setProductMark(p.sku||p.key, 'keep')} className={`text-xs font-semibold underline ${isDarkMode?'text-emerald-300':'text-emerald-700'}`}>ממשיכים להזמין</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
          <div className={cardCls}>
            <div className={`flex flex-wrap items-center gap-3 px-4 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-200'}`}>
              <div className="relative">
                <Search className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${muted}`} aria-hidden="true"/>
                <input type="search" aria-label={`חיפוש מוצר אצל ${v.name}`} placeholder="חיפוש מוצר אצל הספק — שם או מק״ט" value={vendorItemSearch} onChange={e=>setVendorItemSearch(e.target.value)}
                  className={`pr-9 pl-3 py-2 border rounded-xl text-sm w-72 max-w-full focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
              </div>
              <span className={`text-sm ${muted}`}>{vendorItemSearch ? `מציג ${rows.length} מתוך ${allRows.length} מוצרים` : `${allRows.length} מוצרים`}</span>
              {vendorItemSearch && <button type="button" onClick={()=>setVendorItemSearch('')} className={`text-xs font-semibold underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>נקה חיפוש</button>}
            </div>
            {vendorItemSearch && !rows.length && <p className={`px-4 py-6 text-sm ${muted}`}>אין אצל הספק מוצר שמתאים ל"{vendorItemSearch}".</p>}
            <div className="overflow-x-auto">
              <div style={{minWidth: 220 + months.length*24 + 760}}>
                <div data-rz-grid="vendorItems" className={`grid gap-3 items-center px-4 py-2.5 ${headCls}`} style={grid}>
                  <div className={`sticky right-0 z-[1] -mr-4 pr-4 ${isDarkMode?'bg-slate-900':'bg-slate-50'}`}>{sortHead('vendorItems','name','מוצר')}</div>
                  <div className="flex gap-0.5" data-mlabel-text="מכירות לפי חודש" data-mfull="1">{months.map(m => <span key={m} className="text-[10px] text-center" style={{width:22}}>{m.split('-')[0]}</span>)}</div>
                  {sortHead('vendorItems','avgMonthly','ממוצע',{firstDir:'desc'})}{sortHead('vendorItems','currentStock','מלאי',{firstDir:'desc'})}{sortHead('vendorItems','incomingQty','בדרך · הגעה',{firstDir:'desc'})}{sortHead('vendorItems','suggestedOrder','מומלץ',{firstDir:'desc'})}{sortHead('vendorItems','qty','להזמין',{firstDir:'desc'})}<div>סטטוס הזמנה</div>
                </div>
                {sortRows('vendorItems', rows, { incomingQty: p => p.incomingQty || null, qty: p => orderQtyFor(p) || null, suggestedOrder: p => p.currentStock!=null && p.suggestedOrder>0 ? p.suggestedOrder : null }).map(p => {
                  const eta = etaFor(p);
                  const q = orderQtyFor(p);
                  const edited = draftQty[p.key] != null;
                  return (
                    <div key={p.key} className={`cv-auto grid gap-3 items-center px-4 py-2.5 border-t ${isDarkMode?'border-slate-700':'border-slate-100'} ${drawerKey===p.key?(isDarkMode?'bg-slate-700/50':'bg-blue-50/60'):''}`} style={grid}>
                      <button type="button" onClick={()=>setDrawerKey(p.key)} className={`text-right min-w-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded sticky right-0 z-[1] -mr-4 pr-4 py-1 ${drawerKey===p.key?(isDarkMode?'bg-slate-700':'bg-blue-50'):(isDarkMode?'bg-slate-800':'bg-white')}`}>
                        <p className={`text-sm font-semibold truncate group-hover:underline ${strong}`} title={p.name}>{p.name}</p>
                        <p className="flex items-center gap-1.5 min-w-0">
                          <span className={`text-xs font-mono ${muted}`}>{p.sku}</span>
                          {p.chip && <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded truncate ${procChipCls(p.chip.k, isDarkMode)}`}>{p.chip.t}</span>}
                        </p>
                      </button>
                      {renderSalesStrip(p.trendSeries||[], true)}
                      <div className={`text-sm font-semibold tabular-nums ${strong}`}>{p.avgMonthly>0?p.avgMonthly.toFixed(p.avgMonthly<10?1:0):'—'}</div>
                      <div className={`text-sm font-semibold tabular-nums ${p.currentStock!=null&&p.currentStock<=0?(isDarkMode?'text-red-300':'text-red-700'):strong}`}>{p.currentStock!=null?p.currentStock.toLocaleString():'—'}</div>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold ${strong}`}>{p.incomingQty>0?`${p.incomingQty.toLocaleString()} יח׳`:'—'}</p>
                        {p.incomingQty>0 && eta && <p className={`text-xs truncate ${eta.delayed?(isDarkMode?'text-red-300':'text-red-700'):muted}`} title={eta.src==='ship'?'לפי דוח המשלח — משלוח שמשויך להזמנה':eta.src==='shipGuess'?'לפי המשלוח הקרוב של הספק — לא משויך להזמנה מסוימת':'לפי תאריך האספקה בהזמנה'}>{eta.cont?`${eta.cont} · `:''}{isoToDisplay(eta.iso)}{eta.delayed?' · באיחור':''}</p>}
                      </div>
                      <div className={`text-sm tabular-nums ${muted}`}>{p.currentStock!=null && p.suggestedOrder>0 ? p.suggestedOrder.toLocaleString() : ''}{p.currentStock!=null && p.suggestedOrder>0 && p.packSize>1 && <span className="block text-[11px]">{packText(p, p.suggestedOrder)}</span>}</div>
                      <div className="flex items-center gap-1">
                        <label htmlFor={`dq-${p.key}`} className="sr-only">כמות להזמנה — {p.name}</label>
                        <input id={`dq-${p.key}`} type="number" min="0" inputMode="numeric" value={q||''} placeholder="0"
                          onChange={e=>setDraftFor(p, e.target.value)}
                          className={`w-20 px-2 py-1.5 rounded-lg border-2 text-center text-sm font-bold tabular-nums focus:outline-none focus:border-blue-500 ${edited?(isDarkMode?'border-blue-500 bg-blue-500/10 text-white':'border-blue-500 bg-blue-50 text-slate-900'):(isDarkMode?'border-slate-600 bg-slate-900 text-white':'border-slate-300 bg-white text-slate-900')}`}/>
                        {edited && <button type="button" onClick={()=>setDraftFor(p,'')} title="חזור לכמות המומלצת" aria-label="חזור לכמות המומלצת" className={`p-1 rounded ${muted} hover:text-blue-500`}><RefreshCw className="w-3.5 h-3.5"/></button>}
                      </div>
                      <div>
                        <label htmlFor={`om-${p.key}`} className="sr-only">סטטוס הזמנה — {p.name}</label>
                        <select id={`om-${p.key}`} value={p.orderMark||''} onChange={e=>setProductMark(p.sku||p.key, e.target.value||null)}
                          style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                          className={`w-full px-2 py-1.5 rounded-lg border text-xs font-semibold ${p.orderMark==='stop'?(isDarkMode?'border-slate-500 text-slate-300':'border-slate-400 text-slate-600 bg-slate-100'):p.orderMark==='keep'?(isDarkMode?'border-emerald-600 text-emerald-300':'border-emerald-400 text-emerald-700 bg-emerald-50'):(isDarkMode?'border-slate-600':'border-slate-300 bg-white')}`}>
                          {markOpts(p).map(([k,l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className={`px-4 py-2.5 border-t text-xs ${isDarkMode?'border-slate-700 text-slate-400':'border-slate-100 text-slate-500'}`}>
              משבצת = יחידות שנמכרו בחודש (כהה יותר = יותר) · "מומלץ" מחושב אוטומטית · "להזמין" = הכמות שאתה קובע (כחול = שינית). לחיצה על שם מוצר פותחת את כל הפרטים.
            </p>
          </div>

          <aside aria-label="רשימה להזמנה ב-Priority" className={`rounded-2xl border p-4 space-y-3 2xl:sticky 2xl:top-4 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
            <h4 className={`font-bold ${strong}`}>{v.ownMade ? 'רשימת ייצור' : 'רשימה להזמנה ב-Priority'}</h4>
            <p className={`text-xs leading-relaxed ${muted}`}>הכמויות מהטבלה. תקליד אותן בהזמנת הרכש ב-Priority — כשתטען שוב את קובץ ההזמנות הפתוחות, השורות יעברו אוטומטית ל"בדרך" והרשימה תתנקה.</p>
            <div className={`rounded-lg border divide-y text-sm max-h-80 overflow-y-auto ${isDarkMode?'border-slate-700 divide-slate-700':'border-slate-200 divide-slate-100'}`}>
              {toOrder.length ? toOrder.map(p => (
                <div key={p.key} className="flex items-center gap-2 px-3 py-2">
                  <span className={`font-mono text-xs shrink-0 ${muted}`}><SkuLink sku={p.sku}/></span>
                  <span className={`flex-1 truncate text-xs ${strong}`}>{p.name}</span>
                  <b className={`tabular-nums ${strong}`}>{orderQtyFor(p).toLocaleString()}</b>
                </div>
              )) : <p className={`px-3 py-3 text-xs ${muted}`}>{v.ownMade ? 'אין כרגע מה לייצר' : 'אין כמויות להזמנה מהספק הזה'}</p>}
            </div>
            {Object.keys(totalByCur).length>0 && (
              <div className="flex justify-between text-sm"><span className={muted}>סה״כ משוער</span><b className={strong}>{Object.entries(totalByCur).map(([c,a])=>formatUnitCost(Math.round(a), c==='ILS'?null:c)).join(' + ')}</b></div>
            )}
            {v.ownMade && (
              <button type="button" disabled={!toOrder.length} onClick={()=>openProductionList(v)}
                className="w-full py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold disabled:opacity-40 hover:bg-violet-700">רשימת ייצור — הדפסה / Excel</button>
            )}
            {!v.ownMade && (
              <button type="button" disabled={!toOrder.length} onClick={()=>openSupplierOrderSheet(v)}
                className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold disabled:opacity-40 hover:bg-blue-700">דף הזמנה לספק (אנגלית) — הדפסה / PDF / Excel</button>
            )}
            <button type="button" disabled={!toOrder.length} onClick={()=>copyVendorList(v)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-40 hover:bg-slate-800">
              {copiedVendor===v.name ? 'הועתק ✓' : copiedVendor==='error' ? 'ההעתקה נחסמה בדפדפן' : 'העתק רשימה (מק״ט · כמות · שם)'}
            </button>
            {v.draftCount>0 && <button type="button" onClick={()=>clearVendorDraft(v)} className={`w-full text-xs font-semibold ${isDarkMode?'text-slate-300':'text-slate-600'} hover:underline`}>אפס לכמויות המומלצות</button>}
          </aside>
        </div>
      </div>
    );
  };

  // ══ SHIPMENTS (forwarder report) ══
  const renderShipments = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const meta = filesMeta.shipments;
    const STAGES = ['בהכנה / ממתין', 'בדרך', 'בנמל', 'התקבל'];
    return (
      <div className="space-y-4">
        <div className={`rounded-2xl border px-5 py-4 flex flex-wrap items-center gap-4 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
          <Truck className="w-5 h-5 text-blue-500"/>
          <div className="flex-1 min-w-[240px]">
            <p className={`font-bold ${strong}`}>{meta ? `קובץ המשלח נטען ${new Date(meta.at).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}${meta.via==='mail' ? ' · אוטומטית מהמייל של המשלח' : ''}` : 'עוד לא נטען קובץ מהמשלח'}</p>
            {(() => { // what the mailbox script saw on its last run (it reports every 30 minutes)
              let c = null; try { c = JSON.parse(localStorage.getItem('shipMailCheck') || 'null'); } catch { /* none */ }
              if (!c?.at) return null;
              const ago = Date.now() - Date.parse(c.at);
              const when = new Date(c.at).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
              const bad = (c.files || []).filter(f => f.code !== 200 && f.code !== 0); // 0 = an email without an Excel (payment requests etc.) — normal
              return ago > 3*3600000
                ? <p className="text-sm font-semibold text-orange-600">הסקריפט במייל לא בדק מאז {when} — פותחים אותו ב-script.google.com ומריצים פעם אחת את install.</p>
                : <p className={`text-xs ${muted}`}>בדיקת מייל אחרונה: {when} · {c.found} מיילים מהמשלח ב-5 ימים{c.newMsgs ? ` · ${c.newMsgs} חדשים` : ''}{bad.length ? ` · ${bad.map(f => `${f.name}: ${f.note || f.code}`).join(' · ')}` : ''}</p>;
            })()}
            {meta && Date.now() - meta.at > 2*DAY_MS && <p className="text-sm font-semibold text-orange-600">לא הגיע קובץ חדש מהמשלח כבר {Math.floor((Date.now()-meta.at)/DAY_MS)} ימים — המידע כאן אולי לא עדכני.</p>}
            <p className={`text-sm ${muted}`}>{meta?.via==='mail' ? 'הקובץ היומי מהמשלח ("דוח הזמנות ללקוחות") נקלט אוטומטית מהמייל; אפשר גם להעלות אותו כאן ידנית.' : 'מעלים כל יום את האקסל שמגיע מהמשלח ("דוח הזמנות ללקוחות").'} שינוי בתאריך ההגעה מסומן. הקובץ לא מפרט מוצרים ולא מספר הזמנה — לכן בכל משלוח מסמנים איזו הזמנה בו (פעם אחת). אם המשלח או הספק רושמים את מספר ההזמנה בשדה האסמכתא, השיוך נעשה לבד.</p>
          </div>
          <label className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${meta?(isDarkMode?'border border-slate-600 text-slate-200 hover:bg-slate-700':'border border-slate-300 text-slate-700 bg-white hover:bg-slate-50'):'bg-blue-600 text-white hover:bg-blue-700'}`}>
            {fileBusy==='shipments'?<Loader2 className="w-4 h-4 animate-spin"/>:<Upload className="w-4 h-4"/>} {meta?'החלף בקובץ של היום':'העלה את קובץ המשלח'}
            <input type="file" accept=".xlsx,.xls" className="sr-only" onChange={e=>handleProcFile(e,'shipments')}/>
          </label>
          <button type="button" onClick={()=>setShipForm('new')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border ${isDarkMode?'border-blue-500/40 text-blue-300 hover:bg-blue-500/10':'border-blue-200 text-blue-700 bg-white hover:bg-blue-50'}`}>
            <Plus className="w-4 h-4"/>משלוח ידני (אווירי / שליחויות)
          </button>
          {shipmentsEnriched.length>1 && (
            <label className={`flex items-center gap-2 text-sm ${muted}`}>
              מיון
              <select value={sortState.ships ? `${sortState.ships.key}:${sortState.ships.dir}` : ''} onChange={e=>{ const [k,d] = e.target.value.split(':'); setSort('ships', k||null, d); }}
                style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                className={`px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
                <option value="">הגעה — הקרוב קודם</option>
                <option value="arr:desc">הגעה — הרחוק קודם</option>
                <option value="delayDays:desc">הכי נדחו קודם</option>
                <option value="sup:asc">ספק (א–ת)</option>
                <option value="stage:desc">שלב — מתקדם קודם</option>
                <option value="cont:asc">מספר מכולה</option>
              </select>
            </label>
          )}
          {fileMsg?.slot==='shipments' && <p className={`w-full text-xs font-semibold ${fileMsg.kind==='ok'?(isDarkMode?'text-emerald-300':'text-emerald-700'):(isDarkMode?'text-red-300':'text-red-700')}`}>{fileMsg.text}</p>}
        </div>
        {shipForm && <ManualShipmentForm key={shipForm} isDarkMode={isDarkMode} suppliers={knownSuppliers}
          initial={shipForm === 'new' ? null : shipManual.find(x => x.id === shipForm) || null}
          onSave={f => { upsertShipManual(f); setShipForm(null); }} onCancel={() => setShipForm(null)}/>}
        {(() => {
          const cnt = { open: shipmentsEnriched.filter(x => x.stage.idx<2).length, port: shipmentsEnriched.filter(x => x.stage.idx===2).length, done: shipmentsEnriched.filter(x => x.stage.idx===3).length, all: shipmentsEnriched.length };
          const chips = [['open','בדרך',cnt.open],['port','בנמל / הובלה',cnt.port],['done','התקבלו',cnt.done],['all','הכל',cnt.all]];
          return shipmentsEnriched.length > 0 && (
            <div role="group" aria-label="סינון משלוחים" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={shipFilter==='active'} onClick={()=>setShipFilter('active')}
                className={`px-3 py-2 rounded-xl text-sm font-semibold border ${shipFilter==='active'?(isDarkMode?'bg-slate-200 text-slate-900 border-slate-200':'bg-slate-900 text-white border-slate-900'):(isDarkMode?'border-slate-600 text-slate-300':'border-slate-300 text-slate-700 bg-white')}`}>
                בדרך + ממתין לאישור ({cnt.open+cnt.port})
              </button>
              {chips.map(([k,l,n]) => (
                <button key={k} type="button" aria-pressed={shipFilter===k} onClick={()=>setShipFilter(k)}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold border ${shipFilter===k?(isDarkMode?'bg-slate-200 text-slate-900 border-slate-200':'bg-slate-900 text-white border-slate-900'):(isDarkMode?'border-slate-600 text-slate-300':'border-slate-300 text-slate-700 bg-white')} ${k==='port'&&n>0&&shipFilter!==k?(isDarkMode?'!border-orange-400/60 !text-orange-300':'!border-orange-300 !text-orange-800'):''}`}>
                  {l} ({n})
                </button>
              ))}
            </div>
          );
        })()}
        {procFocus?.view==='shipments' && focusBanner(`מציג משלוח אחד${(() => { const f = shipmentsEnriched.find(x => x.id === procFocus.ship); return f ? ` — ${f.sups?.join(', ') || f.sup || ''} ${f.cont || f.file || ''}` : ' (לא נמצא — אולי כבר נסגר)'; })()}`)}
        {sortRows('ships', shipmentsEnriched.filter(x => procFocus?.view==='shipments' ? x.id === procFocus.ship : shipFilter==='all' ? true : shipFilter==='active' ? x.stage.idx<=2 : shipFilter==='open' ? x.stage.idx<2 : shipFilter==='port' ? x.stage.idx===2 : shipFilter==='done' ? x.stage.idx===3 : true), { stage: s => s.stage.idx, delayDays: s => s.delayDays || null }).map(s => {
          const orders = s.sups.length ? ordersEnriched.filter(o => s.sups.includes(o.supplier)) : [];
          const supPos = [...new Set(orders.map(o => o.poNumber).filter(Boolean))].sort();
          const linkedPos = shipLinks.byShip[s.id] || [];
          const how = shipLinks.howByShip[s.id];
          const shownOrders = linkedPos.length ? orders.filter(o => linkedPos.includes(o.poNumber)) : orders;
          return (
            <section key={s.id} className={`rounded-2xl border p-5 space-y-4 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'} ${s.stage.idx===3?'opacity-70':''}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className={`text-lg font-bold leading-tight ${strong}`}>{s.sups.length ? <SupNames names={s.sups}/> : (s.sup || (s.src === 'manual' ? <span className={muted}>{s.ref || 'ללא ספק'}</span> : <Missing/>))}</p>
                  {s.src === 'manual' ? (
                    <p className={`text-xs ${muted}`}>
                      <span className={`font-semibold px-1.5 py-0.5 rounded mr-0 ml-1 ${isDarkMode?'bg-blue-500/15 text-blue-200':'bg-blue-50 text-blue-800'}`}>ידני</span>
                      {SHIP_CARRIERS_MANUAL[s.carrier]?.label || 'חברה לא ידועה'} · מספר מעקב <span className="font-mono" dir="ltr">{s.track || <Missing/>}</span>
                    </p>
                  ) : (
                  <p className={`text-xs ${muted}`}>
                    {s.matched && s.matched !== s.sup ? <>אצל המשלח: {s.sup} · </> : null}
                    מכולה <span className="font-mono">{s.cont || <Missing/>}</span>{s.file && <> · תיק <span className="font-mono">{s.file}</span></>}
                  </p>
                  )}
                </div>
                {s.stage.idx===3 && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-800'}`}>✓ התקבל {isoToDisplay(s.received)}</span>}
                {s.stage.idx===2 && s.src !== 'manual' && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${(s.stage.sub==='booked' ? (isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-800') : procChipCls('watch',isDarkMode))}`}>{shipDeliveryText(s, s.stage)}</span>}
                {s.src === 'manual' && s.stage.idx < 3 && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-200':'bg-slate-100 text-slate-700'}`}>{s.stage.label}</span>}
                {s.late && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${isDarkMode?'bg-red-500/20 text-red-300':'bg-red-50 text-red-700'}`}>עבר מועד ההגעה ({Math.round(daysBetween(s.arr, todayIso))} ימים) — לסמן שהגיע או לעדכן תאריך</span>}
                {s.gone && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600'}`} title={`לא הופיע בקובץ המשלח מאז ${isoToDisplay(s.gone)}`}>לא מופיע יותר בדוח המשלח</span>}
                <span className={`text-sm ${muted}`}>{[s.mode, s.qty?`${s.qty} ${s.pkg||''}`.trim():'', s.from&&s.to?`מ-${s.from} ל-${s.to}`:''].filter(Boolean).join(' · ')}</span>
                {s.delayDays>0 && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${procChipCls('watch',isDarkMode)}`}>נדחה ב-{s.delayDays} ימים (היה {isoToDisplay(s.change.from)})</span>}
                {s.delayDays<0 && <span className={`text-xs font-semibold px-2 py-0.5 rounded ${isDarkMode?'bg-emerald-500/15 text-emerald-300':'bg-emerald-50 text-emerald-700'}`}>הוקדם ב-{-s.delayDays} ימים</span>}
                <div className="flex-1"/>
                <div className="text-left">
                  <p className={`text-xs ${muted}`}>{s.src === 'manual' ? 'הגעה משוערת' : 'הגעה לנמל'}</p>
                  <p className={`text-lg font-bold ${strong}`}>{s.arr ? isoToDisplay(s.arr) : <Missing/>}{s.daysToArrival!=null && s.daysToArrival>=0 && s.stage.idx<2 ? <span className={`text-xs font-normal mr-1 ${muted}`}>(עוד {s.daysToArrival} ימים)</span> : null}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={()=>{ markShipReceived(s.id, s.stage.idx!==3); if (s.src === 'manual') { const now = new Date().toISOString(), by = (myEmail || '').split('@')[0]; saveShipManual(shipManual.map(x => x.id === s.id ? { ...x, updated: now, history: [...(x.history || []), { at: now, by, what: s.stage.idx!==3 ? 'סומן שהגיע' : 'בוטל סימון "הגיע"' }].slice(-60) } : x)); } }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border ${s.stage.idx===3?(isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-300 text-slate-600 hover:bg-slate-50'):'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'}`}>
                  {s.stage.idx===3 ? <><RotateCcw className="w-4 h-4"/>בטל סימון "הגיע"</> : <><CheckCircle2 className="w-4 h-4"/>סמן שהגיע</>}
                </button>
                {s.src === 'manual' && (() => { const url = manualTrackUrl(s); return url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border ${isDarkMode?'border-blue-500/40 text-blue-300 hover:bg-blue-500/10':'border-blue-200 text-blue-700 hover:bg-blue-50'}`}>
                    <ExternalLink className="w-4 h-4"/>מעקב ב-{SHIP_CARRIERS_MANUAL[s.carrier]?.label}
                  </a>) : null; })()}
                {s.src === 'manual' && s.stage.idx < 3 && (
                  <label className={`inline-flex items-center gap-1.5 text-sm ${muted}`}>שלב
                    <select value={s.mstatus} onChange={e => setShipManualStatus(s.id, e.target.value)} aria-label="שלב המשלוח"
                      style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}} className={`px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
                      {MANUAL_SHIP_STEPS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  </label>
                )}
                {s.src === 'manual' && <>
                  <button type="button" onClick={() => setShipForm(s.id)} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border ${isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-300 text-slate-600 hover:bg-slate-50'}`}><Pencil className="w-4 h-4"/>עריכה / תאריך חדש</button>
                  <button type="button" onClick={() => { if (window.confirm(`למחוק את המשלוח ${s.track || ''} מהאתר?`)) deleteShipManual(s.id); }} aria-label="מחיקת המשלוח" className={`p-2 rounded-xl ${muted} hover:text-red-600`}><Trash2 className="w-4 h-4"/></button>
                </>}
                {s.src !== 'manual' && containerLinks(s.cont).map(l => (
                  <a key={l.n} href={l.url} target="_blank" rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border ${isDarkMode?'border-blue-500/40 text-blue-300 hover:bg-blue-500/10':'border-blue-200 text-blue-700 hover:bg-blue-50'}`}>
                    <ExternalLink className="w-4 h-4"/>מעקב {l.carrier ? `ב-${l.carrier}` : 'מכולה'}{containerLinks(s.cont).length>1 ? ` · ${l.n}` : ''}
                  </a>
                ))}
              </div>
              {s.stage.idx < 3 && s.src !== 'manual' && <ShipDeliveryPanel s={s} onChange={patch => setDelivery(s.id, patch)} isDarkMode={isDarkMode}/>}
              <div className="flex items-center" aria-label={`שלב: ${s.stage.label}`}>
                {(s.src === 'manual' ? ['ממתין לאיסוף', 'בדרך', 'בארץ / מכס', 'התקבל'] : STAGES).map((l,i) => (
                  <React.Fragment key={l}>
                    {i>0 && <div className={`flex-1 h-0.5 ${i<=s.stage.idx?'bg-blue-600':(isDarkMode?'bg-slate-700':'bg-slate-200')}`}/>}
                    <div className="flex flex-col items-center gap-1 px-2">
                      <span className={`w-3.5 h-3.5 rounded-full ${i<s.stage.idx?'bg-blue-600':i===s.stage.idx?'bg-blue-600 ring-4 ring-blue-500/25':(isDarkMode?'bg-slate-600':'bg-slate-300')}`}/>
                      <span className={`text-xs whitespace-nowrap ${i===s.stage.idx?`font-bold ${strong}`:muted}`}>{i===s.stage.idx?s.stage.label:l}</span>
                    </div>
                  </React.Fragment>
                ))}
              </div>
              <div className={`grid grid-cols-2 md:grid-cols-4 gap-3 text-sm`}>
                <div><p className={`text-xs ${muted}`}>{s.src === 'manual' ? 'יצא' : 'הפלגה'}</p><p className={strong}>{s.dep?isoToDisplay(s.dep):<Missing/>}</p></div>
                {s.src === 'manual' ? <>
                  <div><p className={`text-xs ${muted}`}>חבילות / משקל</p><p className={strong}>{[s.qty ? `${s.qty} חבילות` : '', s.kg ? `${s.kg} ק"ג` : ''].filter(Boolean).join(' · ') || <Missing/>}</p></div>
                  <div><p className={`text-xs ${muted}`}>הערה</p><p className={strong}>{s.ref||<Missing/>}</p></div>
                </> : <>
                <div><p className={`text-xs ${muted}`}>אירוע אחרון אצל המשלח</p><p className={strong}>{s.event||<Missing/>}</p></div>
                <div><p className={`text-xs ${muted}`}>אסמכתא</p><p className={strong}>{s.ref||<Missing/>}</p></div>
                </>}
                {s.src === 'manual' && !s.sup ? (
                <div><p className={`text-xs ${muted}`}>ספק</p><p className={muted}>ללא ספק — אפשר להוסיף בעריכת המשלוח</p></div>
                ) : <div>
                  <label htmlFor={`shipsup-${s.id}`} className={`text-xs ${muted}`}>ספק ב-Priority</label>
                  <select id={`shipsup-${s.id}`} value={s.manual ? (shipSupOverride[s.sup]||'') : '__auto'} onChange={e=>setShipSupplier(s.sup, e.target.value)}
                    style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                    className={`block w-full mt-0.5 px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
                    <option value="__auto">{matchShipSupplier(s.sup, knownSuppliers) ? `אוטומטי: ${matchShipSupplier(s.sup, knownSuppliers)}` : 'אוטומטי: לא זוהה'}</option>
                    <option value="">לא משויך</option>
                    {knownSuppliers.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>}
              </div>
              {(() => {
                const extra = shipExtraSups(s, shipExtraSup);
                const isOwn = shipExtraSup.byShip?.[s.id] !== undefined;
                const isDefault = !isOwn && (shipExtraSup.byFwd?.[s.sup] || []).length > 0;
                const options = knownSuppliers.filter(n => n !== s.matched && !extra.includes(n));
                return (
                  <div className="space-y-1.5">
                    <p className={`text-xs font-semibold ${muted}`}>ספקים נוספים באותה מכולה{isDefault ? ` (ברירת מחדל לכל המשלוחים של ${s.sup})` : ''}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {extra.map(n => (
                        <span key={n} className={`inline-flex items-center gap-1 pl-1 pr-2.5 py-1 rounded-lg text-xs font-semibold ${isDarkMode?'bg-blue-500/15 text-blue-200':'bg-blue-50 text-blue-800'}`}>
                          {n}
                          <button type="button" aria-label={`הסר את ${n}`} onClick={() => setShipExtraFor(s, extra.filter(x => x !== n))} className="px-1 rounded hover:bg-black/10"><X className="w-3 h-3"/></button>
                        </span>
                      ))}
                      <select aria-label="הוסף ספק למשלוח" value="" onChange={e => { if (e.target.value) setShipExtraFor(s, [...extra, e.target.value]); }}
                        style={isDarkMode?{background:'#0f172a',color:'#f1f5f9'}:{}}
                        className={`px-2 py-1.5 rounded-lg border text-sm ${isDarkMode?'border-slate-600':'border-slate-300 bg-white'}`}>
                        <option value="">+ הוסף ספק</option>
                        {options.map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                      {isOwn && extra.length > 0 && (
                        <button type="button" onClick={() => makeShipExtraDefault(s, extra)} className={`text-xs underline ${isDarkMode?'text-blue-300':'text-blue-700'}`}>
                          קבע כברירת מחדל לכל המשלוחים של {s.sup}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
              <div className="space-y-2">
                {s.sups.length > 0 && supPos.length > 0 && (
                  <div>
                    <p className={`text-xs font-semibold mb-1.5 ${muted}`}>
                      איזו הזמנה במשלוח הזה? {how==='manual'?'(שייכת ידנית)':how==='ref'?'(זוהה מהאסמכתא)':how==='only'?'(הזמנה פתוחה יחידה של הספק)':'(לא שויך — סמן את ההזמנות שבמשלוח)'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {supPos.map(po => {
                        const on = linkedPos.includes(po);
                        const elsewhere = !on && shipLinks.shipByPo[po] && shipLinks.shipByPo[po].id !== s.id;
                        return (
                          <button key={po} type="button" aria-pressed={on}
                            onClick={() => { const next = { ...shipPoManual }; const cur = new Set(linkedPos); if (on) cur.delete(po); else cur.add(po); next[s.id] = [...cur]; saveShipPo(next); }}
                            title={elsewhere ? `משויכת גם למשלוח ${shipLinks.shipByPo[po].cont || shipLinks.shipByPo[po].id}` : undefined}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border ${on ? 'bg-blue-600 border-blue-600 text-white' : (isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-300 text-slate-600 hover:bg-slate-50')}`}>
                            {on ? '✓ ' : ''}{po}{elsewhere ? ' ·' : ''}
                          </button>
                        );
                      })}
                      {how==='manual' && <button type="button" onClick={() => { const next = { ...shipPoManual }; delete next[s.id]; saveShipPo(next); }} className={`text-xs underline ${muted}`}>חזור לזיהוי אוטומטי</button>}
                    </div>
                  </div>
                )}
                <p className={`text-xs font-semibold mb-1.5 ${muted}`}>{!s.sups.length ? 'שייך ספק כדי לראות מה כנראה במשלוח' : linkedPos.length ? `במשלוח: ${shownOrders.length} שורות מ-${linkedPos.length} הזמנות` : `לא שויכה הזמנה — אלה כל השורות הפתוחות של ${s.sups.length > 1 ? `${s.sups.length} הספקים` : `"${s.sups[0]}"`} (${orders.length})`}</p>
                {shownOrders.length>0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {shownOrders.slice(0,24).map(o => (
                      <span key={o.id} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs ${isDarkMode?'bg-slate-900/60 text-slate-200':'bg-slate-50 text-slate-700'}`}>
                        <span className={`font-mono ${muted}`}>{o.productKey!==o.productName?o.productKey:''}</span>{o.productName}<b>{o.orderedQty.toLocaleString()}</b>{o.poNumber && <span className={muted}>{o.poNumber}</span>}
                      </span>
                    ))}
                    {shownOrders.length>24 && <span className={`text-xs ${muted}`}>ועוד {shownOrders.length-24}</span>}
                  </div>
                )}
              </div>
              {s.src === 'manual' && (s.history || []).length > 0 && (
                <details className="text-xs">
                  <summary className={`cursor-pointer ${muted}`}>היסטוריית עדכונים ({s.history.length})</summary>
                  <ul className={`mt-1.5 space-y-0.5 ${muted}`}>
                    {[...s.history].reverse().map((h, i) => <li key={i}>{new Date(h.at).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})} · {h.by || '—'} · {h.what}</li>)}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
        {!shipmentsEnriched.length && meta && <p className={`text-center py-10 text-sm ${muted}`}>אין משלוחים בקובץ</p>}
        {shipmentsEnriched.length>0 && shipFilter==='done' && !shipmentsEnriched.some(x=>x.stage.idx===3) && <p className={`text-center py-10 text-sm ${muted}`}>עוד לא סימנת משלוחים שהגיעו</p>}
      </div>
    );
  };

  if (!salesData.length) return (
    <div className="space-y-5 animate-in fade-in duration-500">
      <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
        <h3 className={`text-lg font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>כדי להתחיל, סנכרן מ-Priority</h3>
        <p className={`text-sm mt-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>לחץ "סנכרן עכשיו" — הסנכרון הראשון מושך 24 חודשים (אפשר לבחור עד 60) ולוקח כמה דקות. אפשר גם להעלות את דוח המשלוחים מהמשלח.</p>
      </div>
      {renderFilesPanel()}
    </div>
  );

  return (
    <>
    {viewPending && isVisible && createPortal(<div className="fixed top-0 inset-x-0 z-[70] h-1 bg-blue-500/80 animate-pulse" aria-hidden="true"/>, document.body)}
    {/* AI Insight Modal */}
    {aiInsightOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
        <div className={`rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden ${isDarkMode?'bg-slate-800 border border-slate-700':'bg-white'}`}>
          <div className={`p-5 border-b flex justify-between items-center ${isDarkMode?'border-slate-700 bg-slate-900/50':'border-slate-100 bg-gradient-to-l from-blue-50 to-white'}`}>
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl ${isDarkMode?'bg-blue-500/20':'bg-blue-100'}`}><Sparkles className="w-5 h-5 text-blue-500"/></div>
              <h2 className={`text-lg font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>תובנות רכש AI</h2>
            </div>
            <button onClick={()=>setAiInsightOpen(false)} className={`p-2 rounded-full ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-100'}`}><X className={`w-5 h-5 ${isDarkMode?'text-slate-400':'text-slate-500'}`}/></button>
          </div>
          <div className="p-6 overflow-y-auto flex-1 text-right" dir="rtl">
            {aiInsightLoading ? (
              <div className="flex flex-col items-center py-12 gap-4">
                <Loader2 className="w-10 h-10 text-blue-500 animate-spin"/>
                <p className={`font-medium animate-pulse ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מנתח מלאי ורכש...</p>
              </div>
            ) : <p className={`whitespace-pre-wrap leading-relaxed text-sm ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{aiInsightText}</p>}
          </div>
          <div className={`p-4 border-t flex justify-end ${isDarkMode?'border-slate-700 bg-slate-900/30':'border-slate-100 bg-slate-50'}`}>
            <button onClick={()=>setAiInsightOpen(false)} className={`px-6 py-2 rounded-xl text-sm font-medium border ${isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>סגור</button>
          </div>
        </div>
      </div>
    )}
    {renderProductDrawer()}
    {cardMissing && createPortal(
      <div role="status" className={`fixed bottom-6 right-1/2 translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-sm ${isDarkMode?'bg-slate-700 text-white':'bg-slate-900 text-white'}`} dir="rtl">
        המוצר <bdi className="font-mono">{cardMissing}</bdi> לא נמצא ברשימת המוצרים (אין לו מכירות או נתוני מלאי)
      </div>, document.body)}
    {renderDocPreview()}
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">


      {/* ── Head: four key numbers (each opens its place) + settings / AI on the side ── */}
      {(() => {
        const muted = isDarkMode?'text-slate-400':'text-slate-500', strong = isDarkMode?'text-white':'text-slate-900';
        const tile = `text-right px-4 py-3 rounded-2xl border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isDarkMode?'bg-slate-800 border-slate-700 hover:bg-slate-700/40':'bg-white border-slate-200/80 hover:bg-slate-50'}`;
        const wk = new Date(Date.now() + 7*DAY_MS).toISOString().slice(0,10);
        const arriving = shipmentsEnriched.filter(x => x.stage.idx<=2 && x.arr && x.arr >= todayIso && x.arr <= wk).length;
        const atPort = shipmentsEnriched.filter(x => x.stage.idx===2).length;
        const tiles = [
          { k:'order', t:'להזמין', v: actionKpis.orderCount, sub: `${actionKpis.urgentCount ? `${actionKpis.urgentCount} דחופים · ` : ''}${actionKpis.orderCost>0 ? `≈ ${formatShort(actionKpis.orderCost)}` : 'מוצרים'}`, dot: actionKpis.urgentCount ? procDotColor.now : null, go: () => setViewMode('schedule') },
          { k:'late', t:'הזמנות באיחור', v: overdueOrders.length, sub: actionKpis.lateValue>0 ? formatShort(actionKpis.lateValue) : 'אין איחורים', dot: overdueOrders.length ? procDotColor.soon : null, go: () => setViewMode('orders') },
          { k:'ship', t:'מגיעים השבוע', v: arriving, sub: atPort ? `${atPort} בנמל` : 'משלוחים', dot: null, go: () => setViewMode('shipments') },
          { k:'excess', t:'מלאי עודף ותקוע', v: formatShort((excessSummary.value||0) + (deadStockValue||0)), sub: `עודף ${formatShort(excessSummary.value||0)} · תקוע ${formatShort(deadStockValue||0)}`, dot: null, go: () => setViewMode('excess') },
        ];
        const at = Math.max(prioSync.at || 0, lastSyncJob?.finished_at && lastSyncJob.status==='done' ? new Date(lastSyncJob.finished_at).getTime() : 0) || null;
        const hrs = at ? (Date.now() - at) / 3600000 : null;
        const ago = hrs==null ? 'עוד לא סונכרן' : hrs < 1 ? 'סונכרן לפני פחות משעה' : hrs < 48 ? `סונכרן לפני ${Math.round(hrs)} שעות` : `סונכרן לפני ${Math.round(hrs/24)} ימים`;
        const noCost = completeness.total>0 ? completeness.total-completeness.withCost : 0;
        return (
          <section aria-label="ראש מסך הרכש" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className={`text-sm ${muted}`}>Priority · {ago}</p>
              {lastSyncJob?.status==='error' && !prioSync.busy && <button type="button" onClick={()=>onOpenSyncCenter?.()} title={lastSyncJob.error||''} className={`text-xs font-semibold px-2 py-1 rounded ${procChipCls('now', isDarkMode)}`}>הסנכרון האחרון נכשל</button>}
              {noCost>0 && <button type="button" title="הצג את הרשימה" onClick={()=>{ setNoCostOnly(true); setAbcFilter('all'); setRiskFilter('all'); setActionFilter('all'); setFamilyFilter(''); setSearchTerm(''); setViewMode('products'); }} className={`text-xs font-semibold px-2 py-1 rounded ${procChipCls('watch', isDarkMode)}`}>{noCost} מוצרים בלי מחיר קנייה</button>}
              <div className="flex-1"/>
              <button type="button" onClick={()=>setSettingsOpen(true)} title={`מלאי יעד ${monthsToStock} ח׳ · זמן אספקה ${leadTime} ח׳ · בסיס ממוצע ${avgWindowMonths===0?'כל הנתונים':`${avgWindowMonths} ח׳`}`}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-semibold ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'}`}>
                <SlidersHorizontal className="w-4 h-4"/> הגדרות וקבצים
              </button>
              <button type="button" onClick={generateProcurementInsight} title="תובנות רכש AI" aria-label="תובנות רכש AI"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-sm font-semibold ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'}`}>
                <Sparkles className="w-4 h-4"/><span className="max-sm:hidden">AI</span>
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {tiles.map(x => (
                <button key={x.k} type="button" onClick={x.go} className={tile}>
                  <span className={`flex items-center gap-1.5 text-xs font-semibold ${muted}`}>{x.dot && <span className="w-2 h-2 rounded-full" style={{background:x.dot}}/>}{x.t}</span>
                  <span className={`block text-2xl font-bold tabular-nums leading-tight mt-0.5 ${strong}`}>{typeof x.v === 'number' ? x.v.toLocaleString() : x.v}</span>
                  <span className={`block text-[11px] ${muted}`}>{x.sub}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })()}

      {/* ── Settings & files: a side panel (doesn't push the screen down) ── */}
        {settingsOpen && isVisible && createPortal(
          <div className="fixed inset-0 z-[60]" dir="rtl" role="dialog" aria-modal="true" aria-label="הגדרות וקבצים">
            <div className="absolute inset-0 bg-black/40" onClick={()=>setSettingsOpen(false)}/>
            <aside className={`absolute left-0 top-0 h-full w-full max-w-4xl overflow-y-auto shadow-2xl ${isDarkMode?'bg-slate-900 text-slate-200':'bg-slate-50'}`}>
              <div className={`sticky top-0 z-10 flex items-center gap-3 px-5 py-3 border-b ${isDarkMode?'bg-slate-900 border-slate-700':'bg-white border-slate-200'}`}>
                <SlidersHorizontal className={`w-4 h-4 ${isDarkMode?'text-slate-400':'text-slate-500'}`}/>
                <h2 className={`font-bold ${isDarkMode?'text-white':'text-slate-900'}`}>הגדרות וקבצים</h2>
                <span className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מלאי יעד {monthsToStock} ח׳ · זמן אספקה {leadTime} ח׳ · בסיס ממוצע {avgWindowMonths===0?'כל הנתונים':`${avgWindowMonths} ח׳`}</span>
                <button type="button" onClick={()=>setSettingsOpen(false)} aria-label="סגור" className={`mr-auto p-2 rounded-lg ${isDarkMode?'hover:bg-slate-800':'hover:bg-slate-100'}`}><X className="w-5 h-5"/></button>
              </div>
          <div className="p-4 space-y-4">
      {renderFilesPanel()}
      {/* Planning parameters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Planning config */}
        <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <h3 className={`font-bold text-sm mb-4 flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><SlidersHorizontal className="w-4 h-4 text-blue-500"/> פרמטרי תכנון</h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>מלאי יעד (חודשים)</span>
                <span className={`text-sm font-bold px-2.5 py-0.5 rounded-lg ${isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-50 text-blue-700'}`}>{monthsToStock}</span>
              </div>
              <input type="range" min={1} max={6} step={1} value={monthsToStock} onChange={e=>setMonthsToStock(+e.target.value)} className="w-full accent-blue-500"/>
              <div className="flex justify-between mt-0.5">{[1,2,3,4,5,6].map(n=><span key={n} className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-300'}`}>{n}</span>)}</div>
            </div>
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>זמן אספקה — ברירת מחדל לספקים בלי נתונים (חודשים)</span>
                <span className={`text-sm font-bold px-2.5 py-0.5 rounded-lg ${isDarkMode?'bg-emerald-500/20 text-emerald-300':'bg-emerald-50 text-emerald-700'}`}>{leadTime}</span>
              </div>
              <input type="range" min={0} max={4} step={1} value={leadTime} onChange={e=>setLeadTime(+e.target.value)} className="w-full accent-emerald-500"/>
              <div className="flex justify-between mt-0.5">{[0,1,2,3,4].map(n=><span key={n} className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-300'}`}>{n}</span>)}</div>
              <p className={`text-[10px] mt-1.5 ${isDarkMode?'text-slate-600':'text-slate-400'}`}>
                חל רק על ספקים שאין להם זמן אספקה מחושב מההזמנות ב-Priority ואין להם הגדרה ידנית (בכרטיס הספק).
              </p>
            </div>
            {/* Average window */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>בסיס ממוצע</span>
                <span className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                  {avgWindowMonths===0?'כל הנתונים':avgWindowMonths+' חודשים אחרונים'}
                </span>
              </div>
              <div className={`flex rounded-xl p-1 ${isDarkMode?'bg-slate-900':'bg-slate-100'}`}>
                {[[6,'6 ח׳'],[12,'12 ח׳'],[18,'18 ח׳'],[24,'24 ח׳'],[36,'36 ח׳'],[0,'הכל']].map(([v,label])=>(
                  <button key={v} onClick={()=>setAvgWindowMonths(v)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${avgWindowMonths===v
                      ?(isDarkMode?'bg-blue-600 text-white shadow-md':'bg-blue-600 text-white shadow-md')
                      :(isDarkMode?'text-slate-400 hover:text-slate-200':'text-slate-500 hover:text-slate-700')}`}>
                    {label}
                  </button>
                ))}
              </div>
              <p className={`text-[10px] mt-1.5 ${isDarkMode?'text-slate-600':'text-slate-400'}`}>
                {avgWindowMonths===0?'ממוצע על כל היסטוריית המכירות':'ממוצע על '+avgWindowMonths+' החודשים האחרונים בלבד'}
              </p>
            </div>
            <div className={`text-xs px-3 py-2.5 rounded-xl border ${isDarkMode?'bg-slate-700/50 border-slate-600 text-slate-300':'bg-slate-50 border-slate-200 text-slate-600'}`}>
              <span className="font-bold">נוסחה: </span>להזמין = ביקוש צפוי ל(זמן אספקה + חודשי מלאי) + מלאי בטחון − (מלאי קיים + בדרך), מעוגל ל-MOQ
              <p className={`mt-1 text-[10px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                ביקוש צפוי = ממוצע חודשי × מקדם העונתיות של כל חודש קרוב (כשיש 2+ שנות נתונים) · מלאי בטחון = הגבוה מבין החישוב הסטטיסטי (98% ל-A, 95% ל-B, 90% ל-C) לבין מינימום המלאי מ-Priority · זמן אספקה לפי ספק
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Free period comparison toggle */}
      <button onClick={()=>setShowProcCompare(p=>!p)} className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors ${showProcCompare?(isDarkMode?'bg-blue-500/20 border-blue-500/30 text-blue-300':'bg-blue-50 border-blue-200 text-blue-700'):(isDarkMode?'border-slate-700 text-slate-400 hover:text-white bg-slate-800':'border-slate-200 text-slate-500 hover:text-slate-700 bg-white')}`}>
        <Sliders className="w-3.5 h-3.5"/> השוואת תקופות לביקוש
      </button>

      {showProcCompare && procCompareStats && (
        <div className={`p-5 rounded-2xl border animate-in fade-in duration-300 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <h3 className={`font-bold flex items-center gap-2 mb-4 ${isDarkMode?'text-white':'text-slate-800'}`}><Sliders className="w-4 h-4 text-slate-400"/>השוואת תקופות — האם הביקוש השתנה?</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {[['א',procPeriodA,setProcPeriodA],['ב',procPeriodB,setProcPeriodB]].map(([label,period,setPeriod])=>(
              <div key={label} className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${isDarkMode?'bg-slate-900 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                <span className={`text-xs font-bold shrink-0 px-2 py-1 rounded-lg ${label==='א'?(isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-200 text-slate-600')}`}>תקופה {label}</span>
                <select value={period.start} onChange={e=>setPeriod(p=>({...p,start:e.target.value}))} style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}} className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded flex-1 ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                  {procAvailableMonths.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
                <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span>
                <select value={period.end} onChange={e=>setPeriod(p=>({...p,end:e.target.value}))} style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}} className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded flex-1 ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                  {procAvailableMonths.map(d=><option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {[['א',procCompareStats.a],['ב',procCompareStats.b]].map(([label,data])=>(
              <div key={label} className={`p-4 rounded-xl border ${isDarkMode?'bg-slate-900/50 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                <span className={`text-xs font-bold px-2 py-1 rounded-lg ${label==='א'?(isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-200 text-slate-600')}`}>תקופה {label}</span>
                <div className="flex items-center justify-between mt-3">
                  <div>
                    <p className={`text-xs mb-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>כמות שנמכרה</p>
                    <span className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{data.qty.toLocaleString()}</span>
                  </div>
                  <div className="text-left">
                    <p className={`text-xs mb-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>הכנסה</p>
                    <span className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{formatShort(data.revenue)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl mb-5 text-sm font-bold ${procCompareStats.qtyDelta>=0?(isDarkMode?'bg-emerald-500/10 text-emerald-300':'bg-emerald-50 text-emerald-700'):(isDarkMode?'bg-red-500/10 text-red-300':'bg-red-50 text-red-700')}`}>
            {procCompareStats.qtyDelta>=0?<ArrowUpRight className="w-4 h-4"/>:<ArrowDownRight className="w-4 h-4"/>}
            הביקוש (כמות) {procCompareStats.qtyDelta>=0?'עלה':'ירד'} ב-{Math.abs(procCompareStats.qtyDelta).toFixed(0)}% בתקופה א' לעומת ב'
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[['א',procCompareStats.a],['ב',procCompareStats.b]].map(([label,data])=>(
              <div key={label}>
                <p className={`text-xs font-bold mb-2 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מוצרים מובילים בכמות — תקופה {label}</p>
                {data.top.length===0 ? <p className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-400'}`}>אין נתונים</p> : (
                  <div className="space-y-1.5">
                    {data.top.map((t,i) => (
                      <div key={i} className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg ${isDarkMode?'bg-slate-700/30':'bg-slate-50'}`}>
                        <span className={`truncate ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{t.name}</span>
                        <span className={`font-bold shrink-0 ${isDarkMode?'text-blue-400':'text-blue-600'}`}>{t.qty.toLocaleString()} יח'</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Data Completeness Panel */}
      {products.length > 0 && (
        <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
          <div className={`px-5 py-3 border-b flex items-center justify-between ${isDarkMode?'border-slate-700 bg-slate-900/40':'border-slate-100 bg-slate-50'}`}>
            <div className="flex items-center gap-2">
              <Activity className={`w-4 h-4 ${isDarkMode?'text-slate-400':'text-slate-500'}`}/>
              <span className={`text-sm font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>שלמות נתונים</span>
              <span className={`text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>— {completeness.total} פריטים סה"כ</span>
            </div>
            {completeness.noData > 0 && (
              <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${isDarkMode?'bg-orange-500/15 text-orange-400':'bg-orange-50 text-orange-700'}`}>
                ⚠ {completeness.noData} פריטים ללא נתונים
              </span>
            )}
          </div>
          <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label:'מלאי נוכחי', count:completeness.withStock, total:completeness.total, pct:completeness.stockPct, tip:'הזן מלאי בטבלה או יבא מ-Priority', color:'blue' },
              { label:'מחיר קניה',  count:completeness.withCost,  total:completeness.total, pct:completeness.costPct,  tip:'הזן דרך קובץ LOGPART-2 מ-Priority', color:'emerald' },
              { label:'הכיסוי מלא', count:completeness.withAll,   total:completeness.total, pct:completeness.allPct,   tip:'מלאי + מחיר — נדרש לחישוב מלא', color:'violet' },
            ].map(({ label, count, total, pct, tip, color }) => (
              <div key={label} title={tip} className="space-y-1.5 cursor-help">
                <div className="flex justify-between items-center">
                  <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>{label}</span>
                  <span className={`text-xs font-bold ${
                    pct >= 80 ? (isDarkMode?'text-emerald-400':'text-emerald-600') :
                    pct >= 50 ? (isDarkMode?'text-orange-400':'text-orange-600') :
                                (isDarkMode?'text-red-400':'text-red-600')}`}>
                    {count}/{total} ({pct}%)
                  </span>
                </div>
                <div className={`h-2 rounded-full overflow-hidden ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: pct+'%',
                      background: pct >= 80
                        ? '#2E8B57'
                        : pct >= 50 ? '#D9822B' : '#C8322B'
                    }}/>
                </div>
                {pct < 100 && <p className={`text-[10px] ${isDarkMode?'text-slate-600':'text-slate-400'}`}>{tip}</p>}
              </div>
            ))}
          </div>
          {completeness.withOrders > 0 && (
            <div className={`px-5 py-2.5 border-t text-xs flex items-center gap-2 ${isDarkMode?'border-slate-700 bg-blue-500/5 text-blue-400':'border-slate-100 bg-blue-50 text-blue-700'}`}>
              <Package className="w-3.5 h-3.5 shrink-0"/>
              {completeness.withOrders} מוצרים עם הזמנות פתוחות בדרך — מחושבות אוטומטית בכיסוי
            </div>
          )}
        </div>
      )}

          </div>
            </aside>
          </div>, document.body
        )}

      {/* View tabs — five places, each with a small inner switch */}
      {(() => {
        const lateCount = overdueOrders.length;
        const priceUp = invoicePriceUps.length + poPriceDeviations.filter(o=>o.poPriceDiffPct>0).length;
        const urgentSched = scheduleData.filter(p=>p.urgency==='critical'||p.urgency==='urgent').length;
        const shipDelayedCount = shipmentsEnriched.filter(x=>x.stage.idx<2 && x.delayDays>0).length;
        const blockedN = Object.keys(orderBlock.suppliers).length+Object.values(orderBlock.products).filter(x=>x==='stop').length;
        const GROUPS = [
          { id:'order', label:'להזמין', badge: urgentSched ? { n: `${urgentSched} דחופים`, k:'now' } : null, subs: [['schedule','לפי ספק']] },
          { id:'transit', label:'בדרך', badge: lateCount ? { n:`${lateCount} באיחור`, k:'now' } : shipDelayedCount ? { n:`${shipDelayedCount} נדחו`, k:'watch' } : null,
            subs: [['orders','הזמנות פתוחות', lateCount ? `${lateCount} באיחור` : (openOrders.length || null)], ['shipments','משלוחים', shipDelayedCount ? `${shipDelayedCount} נדחו` : null]] },
          { id:'suppliers', label:'ספקים', badge: null, subs: [['suppliers','רשימה'], ['scorecard','ציון והשוואה'], ['blocked','לא מזמינים', blockedN || null]] },
          { id:'stock', label:'מלאי', badge: excessSummary.poCount ? { n:`${excessSummary.poCount} עודף עם הזמנה`, k:'watch' } : null,
            subs: [['products','כל המוצרים'], ['stockouts','חוסרים'], ['excess','עודף', excessData.length || null], ['dead','תקוע', deadStockData.length || null]] },
          { id:'analysis', label:'ניתוח', badge: priceUp ? { n:`${priceUp} עליות מחיר`, k:'watch' } : null,
            subs: [['prices','מחירי רכש', priceUp ? `${priceUp} עליות` : null], ['margin','מחירונים לעדכן', priceCheckRows.length || null], ['accuracy','דיוק התחזית'], ['whatif','תרחיש']] },
        ];
        const cur = GROUPS.find(g => g.subs.some(([m]) => m===viewMode)) || GROUPS[0];
        const go = (mode) => { setViewMode(mode); if (mode!=='products') startViewTransition(() => setActionFilter('all')); if (mode==='suppliers' && viewMode==='suppliers') setVendor(null); };
        const lastSub = (g) => { try { const v = JSON.parse(localStorage.getItem('procLastSub')||'{}')[g.id]; if (g.subs.some(([m]) => m===v)) return v; } catch { /* none */ } return g.subs[0][0]; };
        const remember = (gid, mode) => { try { const o = JSON.parse(localStorage.getItem('procLastSub')||'{}'); o[gid] = mode; localStorage.setItem('procLastSub', JSON.stringify(o)); } catch { /* best-effort */ } };
        return (
          <div className="space-y-2.5">
            <div role="tablist" aria-label="תצוגות רכש" className={`flex max-sm:w-full overflow-x-auto [scrollbar-width:none] md:inline-flex items-center gap-0.5 rounded-xl p-1 ${isDarkMode?'bg-slate-800':'bg-slate-200/70'}`}>
              {GROUPS.map(g => {
                const on = g.id===cur.id;
                return (
                  <button key={g.id} type="button" role="tab" aria-selected={on}
                    onClick={(e) => { if (!on) go(lastSub(g)); e.currentTarget.scrollIntoView?.({block:'nearest',inline:'center'}); }}
                    className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${on
                      ? (isDarkMode?'bg-slate-700 text-white shadow':'bg-white text-slate-900 shadow-sm')
                      : (isDarkMode?'text-slate-400 hover:text-slate-200':'text-slate-600 hover:text-slate-900')}`}>
                    {g.label}
                    {g.badge && <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${procChipCls(g.badge.k, isDarkMode)}`}>{g.badge.n}</span>}
                  </button>
                );
              })}
            </div>
            {cur.subs.length > 1 && (
              <div role="tablist" aria-label={`תצוגות ${cur.label}`} className="flex flex-wrap items-center gap-1">
                {cur.subs.map(([m, l, n]) => (
                  <button key={m} type="button" role="tab" aria-selected={viewMode===m} onClick={() => { go(m); remember(cur.id, m); }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${viewMode===m
                      ? 'bg-slate-900 text-white border-slate-900'
                      : (isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}`}>
                    {l}{n != null && n !== '' ? <span className="mr-1 opacity-70">{n}</span> : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Suppliers: list → supplier page */}
      {viewMode==='suppliers' && renderVendors()}

      {/* Shipments from the forwarder's daily file */}
      {viewMode==='shipments' && renderShipments()}

      {/* Product table — shown only in products mode */}
      {/* ══ OPEN ORDERS VIEW ══ */}
      {viewMode==='orders' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {procFocus?.view==='orders' && focusBanner(procFocus.po ? `מציג את הזמנה ${procFocus.po}${procFocus.k ? ` · מק״ט ${procFocus.k}` : ''} (${sortedOpenOrders.length} שורות)` : `מציג את ההזמנות הפתוחות של ${procFocus.sup} (${sortedOpenOrders.length} שורות)`)}

          {/* Header + Add button */}
          <div className={`p-5 rounded-2xl border flex items-center justify-between gap-3 flex-wrap ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${isDarkMode?'bg-blue-500/15':'bg-blue-50'}`}><ShoppingCart className="w-5 h-5 text-blue-500"/></div>
              <div>
                <p className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>הזמנות רכש פתוחות</p>
                <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מה שהוזמן ועוד לא הגיע — מחושב אוטומטית בהמלצות הרכש</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{openOrders.filter(o=>o.fromPriority).length} שורות מ-Priority · מתעדכן בכל סנכרון</span>
            </div>
          </div>

          {renderPoReview()}

          {/* Upload error */}
          {ordersUploadError && (
            <div className={`flex items-start gap-2 px-4 py-3 rounded-xl text-xs font-medium ${isDarkMode?'bg-red-500/10 text-red-300 border border-red-500/20':'bg-red-50 text-red-700 border border-red-200'}`}>
              <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5"/>
              <span className="flex-1">{ordersUploadError}</span>
              <button onClick={()=>setOrdersUploadError(null)} className="shrink-0 opacity-60 hover:opacity-100"><X className="w-3.5 h-3.5"/></button>
            </div>
          )}

          {/* Priority import banner */}
          {importBanner && (
            <div className={`flex items-center gap-3 px-5 py-3.5 rounded-2xl border animate-in fade-in duration-200 ${isDarkMode?'bg-emerald-500/10 border-emerald-500/20 text-emerald-300':'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
              <Check className="w-5 h-5 shrink-0"/>
              <div className="flex-1">
                <span className="font-medium text-sm">יובאו {importBanner.count} שורות הזמנה מ-Priority</span>
                {importBanner.skipped > 0 && <span className={`text-xs mr-2 ${isDarkMode?'text-emerald-500':'text-emerald-600'}`}>({importBanner.skipped} שורות דולגו — יתרה 0)</span>}
              </div>
              <span className={`text-xs ${isDarkMode?'text-emerald-500':'text-emerald-600'}`}>הזמנות קודמות מ-Priority הוחלפו</span>
              <button onClick={()=>setImportBanner(null)}><X className="w-4 h-4 opacity-50 hover:opacity-100"/></button>
            </div>
          )}


          {/* Orders list */}
          {openOrders.length === 0 ? (
            <div className={`flex flex-col items-center py-16 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
              <ShoppingCart className={`w-12 h-12 mb-3 ${isDarkMode?'text-slate-600':'text-slate-300'}`}/>
              <p className={`font-medium ${isDarkMode?'text-white':'text-slate-800'}`}>אין הזמנות פתוחות</p>
              <p className={`text-sm mt-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>הזמנות בסטטוס "נשלחה" או "אושרה" מסונכרנות אוטומטית מ-Priority</p>
            </div>
          ) : (
            <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
              {/* Summary bar */}
              <div className={`px-5 py-3 border-b flex flex-wrap items-center gap-4 ${isDarkMode?'border-slate-700 bg-slate-900/40':'border-slate-100 bg-slate-50'}`}>
                <span className={`text-xs font-medium ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{openOrders.length} הזמנות פתוחות</span>
                {overdueOrders.length>0 && (
                  <button onClick={()=>setShowOverdueOnly(v=>!v)}
                    title="הזמנות שתאריך האספקה הצפוי שלהן כבר עבר — לחץ להציג רק אותן"
                    className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg border transition-colors ${showOverdueOnly?'bg-red-600 text-white border-red-600':(isDarkMode?'bg-red-500/15 text-red-300 border-red-500/30':'bg-red-50 text-red-700 border-red-200')}`}>
                    {overdueOrders.length} באיחור{showOverdueOnly?' · מציג רק אותן':''}
                  </button>
                )}
                {[['ordered','הוזמן','#3b82f6'],['in_transit','בדרך','#10b981'],['delayed','מאחר','#ef4444']].map(([s,l,color])=>{
                  const n = openOrders.filter(o=>o.status===s).length;
                  return n>0 ? <span key={s} className="flex items-center gap-1 text-xs font-medium" style={{color}}><span className="w-2 h-2 rounded-full" style={{background:color}}/>{l}: {n}</span> : null;
                })}
                <div className="mr-auto flex items-center gap-4">
                  <span className={`text-xs font-bold ${isDarkMode?'text-blue-300':'text-blue-700'}`}>
                    {openOrders.reduce((a,o)=>a+(o.orderedQty||0),0).toLocaleString()} יח' בדרך
                  </span>
                  {ordersEnriched.some(o=>o.valueILS>0) && (
                    <span className={`text-xs font-bold ${isDarkMode?'text-emerald-400':'text-emerald-700'}`}>
                      {formatCurrency(ordersEnriched.reduce((a,o)=>a+(o.valueILS||0),0))} שווי
                    </span>
                  )}
                  {ordersBlockedCurrencies.length>0 && (
                    <span title={`הזמנות ב-${ordersBlockedCurrencies.join('/')} לא נכללות בסה"כ — הזן שער חליפין ב-⚙️ הגדרות, או קבע מטבע לספק בתצוגת "ספקים"`}
                      className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg ${isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-700'}`}>
                      <TriangleAlert className="w-3 h-3"/> חסר שער ל-{ordersBlockedCurrencies.join('/')}
                    </span>
                  )}
                </div>
              </div>
              {/* Cash flow forecast — expected payment load by month, from open orders */}
              <div className={`px-5 py-4 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <h4 className={`text-sm font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}>
                    <Wallet className="w-4 h-4 text-emerald-500"/>תחזית תזרים — הזמנות פתוחות לפי חודש
                  </h4>
                  <div className={`inline-flex rounded-lg border text-xs overflow-hidden ${isDarkMode?'border-slate-600':'border-slate-200'}`} role="group" aria-label="לפי מה לחשב">
                    {[['payment','לפי מועד תשלום'],['arrival','לפי מועד הגעה']].map(([m,l]) => (
                      <button key={m} type="button" aria-pressed={cfMode===m} onClick={()=>{ setCfMode(m); try { localStorage.setItem('procCfMode', m); } catch { /* */ } }}
                        className={`px-2.5 py-1 font-semibold ${cfMode===m?'bg-emerald-600 text-white':(isDarkMode?'text-slate-300 hover:bg-slate-700':'text-slate-600 hover:bg-slate-50')}`}>{l}</button>
                    ))}
                  </div>
                  <span className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                    סה"כ: <b className={isDarkMode?'text-emerald-400':'text-emerald-600'}>₪{cashFlowForecast.totalValue.toLocaleString()}</b>
                    {cashFlowForecast.lateCount>0 && <span className="mr-2 opacity-70">· {cashFlowForecast.lateCount} שורות שמועד ההגעה שלהן עבר ועוד לא נקלטו (₪{cashFlowForecast.lateValue.toLocaleString()}) נספרות בחודש הנוכחי</span>}
                    {cashFlowForecast.noDateCount>0 && <span className="mr-2 opacity-70">· {cashFlowForecast.noDateCount} הזמנות ללא תאריך הזמנה או אספקה (₪{cashFlowForecast.noDateValue.toLocaleString()}, לא מופיעות בגרף)</span>}
                  </span>
                </div>
                {cashFlowForecast.data.length > 0 ? (
                  <>
                    <div style={{width:'100%', height:180}}>
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={cashFlowForecast.data} margin={{top:5,right:5,bottom:0,left:-15}}>
                          <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode?'#334155':'#e2e8f0'} vertical={false}/>
                          <XAxis dataKey="month" tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false}/>
                          <YAxis tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false} width={50} tickFormatter={v=>formatShort(v)}/>
                          <RechartsTooltip
                            content={({active, payload, label}) => {
                              if (!active || !payload?.length) return null;
                              const row = payload[0]?.payload; if (!row) return null;
                              return (
                                <div style={{background:isDarkMode?'#1e293b':'#fff', border:`1px solid ${isDarkMode?'#334155':'#e2e8f0'}`, borderRadius:8, fontSize:12, padding:'8px 10px', direction:'rtl'}}>
                                  <p style={{color:isDarkMode?'#e2e8f0':'#1e293b', fontWeight:'bold', marginBottom:4}}>{label}</p>
                                  {row.actual>0 && <p style={{color:isDarkMode?'#93c5fd':'#1d4ed8'}}>בתאריך ידוע: {formatCurrency(row.actual)}</p>}
                                  {row.estimated>0 && <p style={{color:isDarkMode?'#fcd34d':'#b45309'}}>מוערך (הזמנה+זמן אספקה): {formatCurrency(row.estimated)}</p>}
                                  {row.deposit>0 && <p style={{color:isDarkMode?'#cbd5e1':'#334155'}}>מתוכם מקדמות: {formatCurrency(row.deposit)}</p>}
                                  <p style={{color:isDarkMode?'#cbd5e1':'#334155', marginTop:2}}>{row.count} הזמנות · סה"כ {formatCurrency(row.value)}</p>
                                  <p style={{color:isDarkMode?'#6ee7b7':'#059669', fontSize:11, marginTop:2}}>מצטבר: {formatCurrency(row.cumulative)}</p>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="actual" name="תאריך אספקה ידוע" stackId="cf" fill="#3b82f6" radius={[0,0,0,0]}/>
                          <Bar dataKey="estimated" name="מוערך (הזמנה + זמן אספקה)" stackId="cf" fill="#f59e0b" fillOpacity={0.6} radius={[4,4,0,0]}/>
                          <Line type="monotone" dataKey="cumulative" name="מצטבר" stroke="#10b981" strokeWidth={2} dot={{r:3}}/>
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                    <div className={`flex items-center gap-4 mt-1 text-[11px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                      <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm" style={{background:'#3b82f6'}}/>תאריך אספקה ידוע</span>
                      {cashFlowForecast.anyEstimated && <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm" style={{background:'#f59e0b', opacity:0.6}}/>מוערך: תאריך שליחה + זמן האספקה של הספק</span>}
                    </div>
                  </>
                ) : (
                  <p className={`text-xs py-4 text-center ${isDarkMode?'text-slate-500':'text-slate-400'}`}>
                    אין מספיק תאריכים (לא תאריך אספקה ולא תאריך הזמנה) כדי לבנות תחזית — מלא לפחות תאריך הזמנה בהזמנות הידניות, או ודא שהעמודה מזוהה בקובץ שמיובא מ-Priority.
                  </p>
                )}
                <p className={`text-[11px] mt-1.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>
                  {cfMode==='payment'
                    ? 'מועד התשלום = מועד ההגעה (מהמשלוח, מפריוריטי, או הערכה לפי זמן האספקה) + תנאי התשלום של הספק; מקדמה — ביום שליחת ההזמנה (מקדמה של הזמנה שכבר נשלחה נחשבת ששולמה). תשלום שמועדו עבר נספר בחודש הנוכחי.'
                    : 'כשאין תאריך אספקה צפוי בפועל, המשבצת מוערכת מתאריך ההזמנה + זמן האספקה (ספציפי לספק אם הוגדר, אחרת הסליידר הגלובלי); הזמנה ששויכה למשלוח לוקחת את תאריך ההגעה שלו'}
                </p>
                {cfMode==='payment' && <PayTermsEditor open={termsOpen} onToggle={()=>setTermsOpen(v=>!v)} suppliers={[...new Set(ordersEnriched.filter(o=>o.status!=='received').map(o=>o.supplier).filter(Boolean))]} payTerms={payTerms} supInfo={supInfo} onChange={setPayTerm} isDarkMode={isDarkMode}/>}
              </div>
              {isNarrow ? (
                <ul className={`divide-y ${isDarkMode?'divide-slate-700/60':'divide-slate-100'}`}>
                  {sortRows('orders', sortedOpenOrders).map(o => (
                    <li key={o.id} className={`px-4 py-3 space-y-1 ${o.isOverdue?(isDarkMode?'bg-red-900/10':'bg-red-50/50'):''}`}>
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <p className={`font-semibold text-sm leading-snug ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{o.productName}</p>
                          <p className={`text-[11px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}><span className="font-mono">{o.productKey!==o.productName?o.productKey:''}</span>{o.supplier?` · ${o.supplier}`:''}</p>
                        </div>
                        <b className={`shrink-0 text-sm tabular-nums ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{o.orderedQty.toLocaleString()} יח׳</b>
                      </div>
                      <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                        <span className="font-mono font-semibold">{o.poNumber||'—'}</span>{o.poStatus?` · ${o.poStatus}`:''} · הוזמן {o.orderDate||'—'} · אספקה <span className={o.isOverdue?'text-red-500 font-bold':''}>{o.expectedDate||(o.expectedEst?(o.expectedSrc==='ship'?`${o.expectedEst} (לפי משלוח)`:`~${o.expectedEst} (משוער)`):'—')}{o.stale?` · פתוחה ${o.ageDays} ימים${o.excluded?' (לא נספרת)':''}`:''}{o.inactiveItem?' · מוצר לא פעיל':''}{o.isOverdue?` (באיחור ${o.daysLate} ימים${o.overdueEstimated?' לפי ההערכה':''})`:''}</span>{o.valueILS!=null?` · ${formatCurrency(o.valueILS)}`:''}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
              <div className="overflow-x-auto">
                <table className={`w-full text-sm text-right min-w-[780px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                  <thead className={`text-[11px] font-semibold uppercase tracking-widest ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                    <tr>
                      {sortTh('orders','productName','מוצר',{className:'px-4 py-3 min-w-[160px]'})}
                      {sortTh('orders','productKey','מק"ט')}
                      {sortTh('orders','supplier','ספק')}
                      {sortTh('orders','poNumber','PO')}
                      {sortTh('orders','orderedQty','יתרה לאספקה',{firstDir:'desc'})}
                      {sortTh('orders','unitPriceOriginal',"מחיר יח'",{firstDir:'desc'})}
                      {sortTh('orders','valueILS','שווי ₪',{firstDir:'desc'})}
                      {sortTh('orders','orderDate','הוזמן')}
                      {sortTh('orders','expectedDate','אספקה צפויה')}
                      {sortTh('orders','status','סטטוס')}
                      <th className="px-2 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                    {sortRows('orders', sortedOpenOrders, { productKey: o => o.productKey!==o.productName ? o.productKey : null, status: o => ({ordered:'הוזמן',in_transit:'בדרך',delayed:'מאחר'}[o.status]||o.status) }).map(order => {
                      const statusStyle = {
                        ordered:    isDarkMode?'bg-blue-500/20 text-blue-300 border-blue-500/30':'bg-blue-50 text-blue-700 border-blue-200',
                        in_transit: isDarkMode?'bg-emerald-500/20 text-emerald-300 border-emerald-500/30':'bg-emerald-50 text-emerald-700 border-emerald-200',
                        delayed:    isDarkMode?'bg-red-500/20 text-red-300 border-red-500/30':'bg-red-50 text-red-700 border-red-200',
                      }[order.status] || '';
                      const statusLabel = {ordered:'הוזמן',in_transit:'בדרך',delayed:'מאחר'}[order.status]||order.status;
                      const isOverdue = order.isOverdue;
                      return (
                        <tr key={order.id} className={`transition-all ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'} ${isOverdue?(isDarkMode?'bg-red-900/10':'bg-red-50/40'):''}`}>
                          <td className="px-4 py-3.5">
                            <p className={`font-medium text-sm ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{order.productName}</p>
                            {order.notes && <p className={`text-xs mt-0.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{order.notes}</p>}
                          </td>
                          <td className={`px-4 py-3.5 text-xs font-mono ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{order.productKey!==order.productName?order.productKey:'—'}</td>
                          <td className={`px-4 py-3.5 text-sm ${isDarkMode?'text-slate-300':'text-slate-600'}`}>{order.supplier||'—'}</td>
                          <td className={`px-4 py-3.5 text-xs font-mono font-bold ${isDarkMode?'text-blue-400':'text-blue-700'}`}>{order.poNumber||'—'}</td>
                          <td className="px-4 py-3.5">
                            <span className={`font-bold text-sm tabular-nums ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{order.orderedQty.toLocaleString()}</span>
                            <span className={`text-xs mr-1 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>יח'</span>
                          </td>
                          <td className={`px-4 py-3.5 text-xs tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                            {order.unitPriceOriginal!=null ? formatUnitCost(order.unitPriceOriginal, order.currency) : '—'}
                            {order.poPriceDiffPct!=null && Math.abs(order.poPriceDiffPct)>=3 && (
                              <div title={`מחיר בכרטיס הפריט: ${formatUnitCost(order.catalogCost, order.currency)}`}
                                className={`text-[10px] font-bold ${order.poPriceDiffPct>0?'text-red-500':'text-emerald-500'}`}>
                                {order.poPriceDiffPct>0?'↑':'↓'}{Math.abs(order.poPriceDiffPct).toFixed(0)}% מהקטלוג
                              </div>
                            )}
                          </td>
                          <td className={`px-4 py-3.5 text-sm tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>
                            {order.valueILS!=null ? (
                              <span title={order.costConverted?`הומר מ-${order.currency} לפי השער שהוגדר בהגדרות`:undefined}>
                                {formatCurrency(order.valueILS)}{order.costConverted && <span className="text-[10px] font-normal opacity-60 mr-1">≈{currencySymbol(order.costConverted)}</span>}
                              </span>
                            ) : order.costCurrencyBlocked ? (
                              <span title="חסר שער חליפין בהגדרות" className={isDarkMode?'text-orange-400':'text-orange-600'}>⚠ {order.costCurrencyBlocked}</span>
                            ) : '—'}
                          </td>
                          <td className={`px-4 py-3.5 text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{order.orderDate||'—'}</td>
                          <td className={`px-4 py-3.5 text-xs ${isOverdue?'text-red-500 font-bold':(isDarkMode?'text-slate-400':'text-slate-500')}`}>
                            {order.expectedDate||(order.expectedEst?(order.expectedSrc==='ship'
                              ? <span title={`לפי תאריך ההגעה של המשלוח ${order.shipRef?.cont||''}`}>{order.expectedEst} <span className="text-[10px]">(לפי משלוח {order.shipRef?.cont||''})</span></span>
                              : <span title="אין תאריך אספקה בפריוריטי — תאריך השליחה + זמן האספקה של הספק">~{order.expectedEst} <span className="text-[10px]">(משוער)</span></span>):'—')}
                            {order.shipRef?.arrived && <div className={`text-[10px] ${isDarkMode?'text-emerald-300':'text-emerald-700'}`}>המשלוח הגיע — ממתין לקליטה בפריוריטי</div>}
                            {isOverdue && <div className="text-[10px]">באיחור {order.daysLate} ימים{order.overdueEstimated?' (לפי ההערכה)':''}</div>}
                            {order.stale && <div className={`text-[10px] ${isDarkMode?'text-amber-300':'text-amber-700'}`}>פתוחה {order.ageDays} ימים{order.excluded?' · לא נספרת כבדרך':''}</div>}
                            {order.inactiveItem && <div className="text-[10px] text-red-500 font-semibold">מוצר לא פעיל בפריוריטי</div>}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-block text-xs px-2 py-1 rounded-lg border font-medium ${statusStyle}`}>{order.poStatus||statusLabel}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              {!order.fromPriority && (
                              <button onClick={()=>{ if(window.confirm('למחוק הזמנה ידנית ישנה?')) deleteOrder(order.id); }}
                                className={`p-1.5 rounded-lg transition-colors text-red-400 hover:bg-red-500/10`} title="מחק הזמנה ידנית ישנה">
                                <Trash2 className="w-3.5 h-3.5"/>
                              </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
              <div className={`px-5 py-3 border-t text-xs flex items-center gap-2 ${isDarkMode?'border-slate-700 text-slate-500':'border-slate-100 text-slate-400'}`}>
                <Info className="w-3.5 h-3.5 shrink-0"/>
                הרשימה מתעדכנת מ-Priority בכל סנכרון (נשלחה / אושרה) — הזמנה שהתקבלה יוצאת מהרשימה לבד | כמויות בדרך מחושבות אוטומטית בהמלצות הרכש
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══ SCHEDULE VIEW ══ */}
      {viewMode==='schedule' && renderCalendar()}
      {viewMode==='scorecard' && renderScorecard()}
      {viewMode==='blocked' && renderBlocked()}

      {/* ══ WHAT-IF VIEW ══ */}
      {viewMode==='whatif' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Config */}
          <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className="flex items-center gap-3 mb-4">
              <div className={`p-2.5 rounded-xl ${isDarkMode?'bg-blue-500/15':'bg-blue-50'}`}><Activity className="w-5 h-5 text-blue-500"/></div>
              <div>
                <p className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>תרחיש ביקוש</p>
                <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מה יקרה להזמנות אם הביקוש ישתנה?</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex-1 min-w-[200px]">
                <div className="flex justify-between items-center mb-2">
                  <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>שינוי בביקוש</span>
                  <span className={`text-lg font-bold px-3 py-0.5 rounded-lg ${whatIfMultiplier>1?(isDarkMode?'bg-emerald-500/20 text-emerald-300':'bg-emerald-50 text-emerald-700'):(isDarkMode?'bg-red-500/20 text-red-300':'bg-red-50 text-red-700')}`}>
                    {whatIfMultiplier>1?'+':''}{Math.round((whatIfMultiplier-1)*100)}%
                  </span>
                </div>
                <input type="range" min={0.5} max={2.0} step={0.05} value={whatIfMultiplier}
                  onChange={e=>setWhatIfMultiplier(parseFloat(e.target.value))}
                  className="w-full accent-blue-500"/>
                <div className="flex justify-between text-xs mt-1">
                  {[-50,-25,0,'+25','+50','+100'].map((l,i)=>(
                    <span key={i} className={isDarkMode?'text-slate-600':'text-slate-400'}>{l}%</span>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                {[0.7,0.85,1.0,1.2,1.5,2.0].map(v=>(
                  <button key={v} onClick={()=>setWhatIfMultiplier(v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${whatIfMultiplier===v?(isDarkMode?'bg-blue-500/20 border-blue-500 text-blue-300':'bg-blue-50 border-blue-400 text-blue-700'):(isDarkMode?'border-slate-700 text-slate-400':'border-slate-200 text-slate-500')}`}>
                    {v>1?'+':''}{Math.round((v-1)*100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Impact summary */}
          {whatIfProducts.length > 0 && (() => {
            const totalBase = products.reduce((a,p)=>a+p.suggestedOrder,0);
            const totalAdj  = whatIfProducts.reduce((a,p)=>a+p.adjOrder,0);
            const totalCostBase = products.reduce((a,p)=>a+(p.orderCost||0),0);
            const totalCostAdj  = whatIfProducts.reduce((a,p)=>a+(p.adjOrder*(p.unitCost||0)),0);
            return (
              <div className={`grid grid-cols-2 sm:grid-cols-4 gap-4`}>
                {[
                  {label:'יחידות (בסיס)', val:totalBase.toLocaleString(), sub:'הזמנה רגילה'},
                  {label:'יחידות (תרחיש)', val:totalAdj.toLocaleString(), sub:`שינוי: ${totalAdj>totalBase?'+':''}${(totalAdj-totalBase).toLocaleString()}`, color: totalAdj>totalBase?'text-orange-500':'text-emerald-500'},
                  {label:'עלות (בסיס)', val:formatShort(totalCostBase), sub:''},
                  {label:'עלות (תרחיש)', val:formatShort(totalCostAdj), sub:`${totalCostAdj>totalCostBase?'+':''}${formatShort(totalCostAdj-totalCostBase)}`, color: totalCostAdj>totalCostBase?'text-orange-500':'text-emerald-500'},
                ].map(k=>(
                  <div key={k.label} className={`p-4 rounded-xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                    <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{k.label}</p>
                    <p className={`font-bold text-lg mt-1 ${k.color||''} ${isDarkMode&&!k.color?'text-white':'text-slate-800'}`}>{k.val}</p>
                    {k.sub && <p className={`text-xs mt-0.5 font-medium ${k.color||''}`}>{k.sub}</p>}
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Products table */}
          <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
              <h3 className={`font-bold text-sm ${isDarkMode?'text-white':'text-slate-800'}`}>השפעה לפי מוצר — תרחיש {whatIfMultiplier>1?'+':''}{Math.round((whatIfMultiplier-1)*100)}%</h3>
            </div>
            <div className="overflow-x-auto">
              <table className={`w-full text-sm text-right min-w-[600px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={`text-[11px] font-semibold uppercase tracking-widest ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                  <tr>
                    {sortTh('whatIf','name','מוצר',{className:'px-4 py-3'})}{sortTh('whatIf','abc','ABC',{className:'px-4 py-3'})}{sortTh('whatIf','avgMonthly','ממוצע בסיס',{className:'px-4 py-3',firstDir:'desc'})}{sortTh('whatIf','adjAvg','ממוצע תרחיש',{className:'px-4 py-3',firstDir:'desc'})}{sortTh('whatIf','adjCovDays','כיסוי (יום)',{className:'px-4 py-3'})}{sortTh('whatIf','suggestedOrder','הזמנה בסיס',{className:'px-4 py-3',firstDir:'desc'})}
                    {sortTh('whatIf','adjOrder','הזמנה תרחיש',{className:`px-4 py-3 font-bold ${isDarkMode?'text-blue-400':'text-blue-700'}`,firstDir:'desc'})}
                    {sortTh('whatIf','orderDelta','שינוי',{className:'px-4 py-3',firstDir:'desc'})}
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {sortRows('whatIf', whatIfProducts).slice(0,50).map(p=>(
                    <tr key={p.key} className={`${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'} ${p.orderDelta>0?(isDarkMode?'':'bg-orange-50/30'):''}`}>
                      <td className="px-4 py-3">
                        <p className={`font-medium text-sm truncate max-w-[180px] ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{p.name}</p>
                      </td>
                      <td className="px-4 py-3"><ABCBadge cls={p.abc} xyz={p.xyz} abcXyz={p.abcXyz}/></td>
                      <td className={`px-4 py-3 tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{p.avgMonthly.toFixed(1)}</td>
                      <td className={`px-4 py-3 tabular-nums font-medium ${isDarkMode?'text-white':'text-slate-800'}`}>{p.adjAvg.toFixed(1)}</td>
                      <td className={`px-4 py-3 tabular-nums text-xs ${p.adjCovDays!=null&&p.adjCovDays<30?(isDarkMode?'text-red-400':'text-red-600'):(isDarkMode?'text-slate-400':'text-slate-500')}`}>
                        {p.adjCovDays??'—'}
                      </td>
                      <td className={`px-4 py-3 tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{p.suggestedOrder || ''}</td>
                      <td className={`px-4 py-3 tabular-nums font-bold ${isDarkMode?'text-blue-300':'text-blue-700'}`}>{p.adjOrder}</td>
                      <td className="px-4 py-3">
                        {p.orderDelta !== 0 && (
                          <span className={`text-xs font-bold ${p.orderDelta>0?(isDarkMode?'text-orange-400':'text-orange-600'):(isDarkMode?'text-emerald-400':'text-emerald-600')}`}>
                            {p.orderDelta>0?'+':''}{p.orderDelta}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══ PURCHASE PRICES VIEW ══ */}
      {viewMode==='prices' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {renderPriceTracker()}
          {renderInvoicePrices()}
          <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${isDarkMode?'bg-emerald-500/15':'bg-emerald-50'}`}><DollarSign className="w-5 h-5 text-emerald-500"/></div>
              <div>
                <p className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>מחירי רכש והוצאות לספקים</p>
                {onOpenSupplierAnalytics && <button type="button" onClick={onOpenSupplierAnalytics} className={`text-xs font-semibold ${isDarkMode?'text-blue-300':'text-blue-700'} hover:underline`}>לניתוח ההוצאות המלא לפי חודשים ←</button>}
                <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>עליות מחיר בחשבוניות ספק, הזמנות שמחירן חורג מהקטלוג, ומגמת ההוצאה לכל ספק</p>
              </div>
            </div>
          </div>

          {/* 2) Open POs priced away from the catalog */}
          <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
              <h3 className={`font-bold text-sm ${isDarkMode?'text-white':'text-slate-800'}`}>הזמנות פתוחות במחיר שונה מהקטלוג ({poPriceDeviations.length})</h3>
              <p className={`text-[11px] mt-0.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>מחיר יחידה בהזמנה (שווי יתרה ÷ כמות) לעומת "מחיר קניה אחרון" בכרטיס הפריט · מוצגות סטיות של 3% ומעלה</p>
            </div>
            {poPriceDeviations.length===0 ? (
              <p className={`px-5 py-8 text-center text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין הזמנות פתוחות עם סטיית מחיר (או שחסר מחיר בהזמנות / בכרטיס הפריט)</p>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className={`w-full text-sm text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                  <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                    <tr>{sortTh('poDev','productName','מוצר',{className:'px-4 py-2.5'})}{sortTh('poDev','supplier','ספק',{className:'px-4 py-2.5'})}{sortTh('poDev','poNumber','PO',{className:'px-4 py-2.5'})}{sortTh('poDev','unitPriceOriginal','מחיר בהזמנה',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('poDev','catalogCost','מחיר בקטלוג',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('poDev','poPriceDiffPct','סטייה',{className:'px-4 py-2.5',firstDir:'desc'})}</tr>
                  </thead>
                  <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                    {sortRows('poDev', poPriceDeviations).map(o => (
                      <tr key={o.id} className={isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}>
                        <td className={`px-4 py-2.5 text-sm font-medium truncate max-w-[220px] ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{o.productName}</td>
                        <td className="px-4 py-2.5 text-xs">{o.supplier||'—'}</td>
                        <td className="px-4 py-2.5 text-xs font-mono">{o.poNumber||'—'}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums font-bold">{formatUnitCost(o.unitPriceOriginal, o.currency)}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums">{formatUnitCost(o.catalogCost, o.currency)}</td>
                        <td className={`px-4 py-2.5 text-xs font-bold tabular-nums ${o.poPriceDiffPct>0?'text-red-500':'text-emerald-500'}`}>{o.poPriceDiffPct>0?'+':''}{o.poPriceDiffPct.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 3) Supplier spend trend */}
          <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
              <h3 className={`font-bold text-sm ${isDarkMode?'text-white':'text-slate-800'}`}>מגמת הוצאה לספקים</h3>
              <p className={`text-[11px] mt-0.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>מחשבוניות הספק ב-Priority (₪, כולל זיכויים) · 3 החודשים האחרונים לעומת 3 שלפניהם</p>
            </div>
            {supplierSpend.length===0 ? (
              <p className={`px-5 py-8 text-center text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין עדיין חשבוניות ספק מ-Priority — לחץ "סנכרן" כדי לראות את מגמת ההוצאה</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className={`w-full text-sm text-right min-w-[640px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                  <thead className={`text-[11px] font-semibold sticky top-0 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                    <tr>{sortTh('supSpend','name','ספק',{className:'px-4 py-2.5'})}{sortTh('supSpend','last12','12 חודשים',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supSpend','last3','3 חודשים אחרונים',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supSpend','prev3','3 חודשים קודמים',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supSpend','changePct','שינוי',{className:'px-4 py-2.5',firstDir:'desc'})}{sortTh('supSpend','trend','מגמה',{className:'px-4 py-2.5',firstDir:'desc'})}</tr>
                  </thead>
                  <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                    {sortRows('supSpend', supplierSpend, { trend: x => x.changePct }).map(x => (
                      <tr key={x.name} className={isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'}>
                        <td className={`px-4 py-2.5 text-sm font-medium ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{x.name}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums font-bold">{formatShort(x.last12)}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums">{formatShort(x.last3)}</td>
                        <td className="px-4 py-2.5 text-xs tabular-nums">{formatShort(x.prev3)}</td>
                        <td className={`px-4 py-2.5 text-xs font-bold tabular-nums ${x.changePct==null?'':x.changePct>0?'text-red-500':'text-emerald-500'}`}>{x.changePct==null?'—':`${x.changePct>0?'+':''}${x.changePct.toFixed(0)}%`}</td>
                        <td className="px-4 py-2.5"><MiniSparkline data={x.sparkline}/></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dead Stock View */}
      {viewMode==='excess' && renderExcess()}
      {viewMode==='stockouts' && renderStockouts()}
      {viewMode==='accuracy' && renderAccuracy()}
      {viewMode==='margin' && renderMargin()}
      {viewMode==='dead' && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Config + KPIs */}
          <div className={`p-5 rounded-2xl border flex flex-wrap items-center gap-5 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${isDarkMode?'bg-red-500/15':'bg-red-50'}`}>
                <Trash2 className="w-5 h-5 text-red-500"/>
              </div>
              <div>
                <p className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>פריטים מתים / איטיים</p>
                <p className={`text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>פריטים עם מלאי שלא נמכרו בתקופה שנבחרה — כולל פריטים שיש במלאי ולא נמכרו אף פעם</p>
              </div>
            </div>
            <div className="flex items-center gap-3 mr-auto flex-wrap">
              <span className={`text-xs font-medium ${isDarkMode?'text-slate-300':'text-slate-600'}`}>לא נמכר מעל:</span>
              <div className={`flex rounded-lg p-1 ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                {[30,60,90,180].map(d=>(
                  <button key={d} onClick={()=>setDeadStockDays(d)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${deadStockDays===d?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-slate-800'):(isDarkMode?'text-slate-400':'text-slate-500')}`}>
                    {d} יום
                  </button>
                ))}
              </div>
              {deadStockValue > 0 && (
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm font-bold ${isDarkMode?'bg-red-500/10 border-red-500/20 text-red-300':'bg-red-50 border-red-200 text-red-700'}`}>
                  <DollarSign className="w-4 h-4"/>
                  {formatShort(deadStockValue)} מלאי תקוע
                </div>
              )}
            </div>
          </div>

          {deadStockData.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-20 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
              <Check className="w-12 h-12 text-emerald-500 mb-3 opacity-60"/>
              <p className={`font-medium ${isDarkMode?'text-white':'text-slate-800'}`}>אין פריטים מתים!</p>
              <p className={`text-sm mt-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>כל הפריטים עם מלאי נמכרו בתוך {deadStockDays} הימים האחרונים</p>
            </div>
          ) : (
            <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
              <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
                <div className="flex items-center gap-3">
                  <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}>
                    <Trash2 className="w-4 h-4 text-red-400"/> {deadStockData.length} פריטים לא זזים
                  </h3>
                  {inactiveStock.length > 0 && (
                    <span title="מוצרים שמסומנים בפריוריטי כלא פעילים ועדיין יש להם מלאי במחסן — מלאי למימוש" className={`text-[11px] font-medium px-2 py-1 rounded-lg ${isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600'}`}>
                      מתוכם {inactiveStock.length} לא פעילים עם מלאי{inactiveStock.some(x=>x.value) ? ` · ${formatShort(inactiveStock.reduce((a,x)=>a+(x.value||0),0))}` : ''}
                    </span>
                  )}
                  {deadStockData.some(p=>p.costCurrencyBlocked) && (
                    <span title="חלק מהפריטים בעלות במטבע זר בלי שער מוגדר — הערך שלהם לא נכלל בסה״כ" className={`flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg ${isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-700'}`}>
                      <TriangleAlert className="w-3 h-3"/> יש פריטים בערך לא ידוע (מטבע זר)
                    </span>
                  )}
                </div>
                <button onClick={() => {
                  setTimeout(() => {
                    try {
                      let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>פריטים מתים</x:Name><x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml></head><body>`;
                      html += `<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Calibri;font-size:11px;direction:rtl">`;
                      html += `<thead><tr style="background:#1e293b;color:#fff"><th>מוצר</th><th>מק"ט</th><th>ABC</th><th>ימים ללא מכירה</th><th>מלאי נוכחי</th><th>עלות יחידה ₪</th><th style="background:#dc2626">ערך מלאי תקוע ₪</th><th>ספק</th></tr></thead><tbody>`;
                      deadStockData.forEach(p => {
                        html += `<tr style="background:#fff7f7"><td>${p.name}</td><td>${p.sku||''}</td><td style="text-align:center;font-weight:bold">${p.abc}</td><td style="text-align:center;color:#dc2626;font-weight:bold">${p.neverSold?'לא נמכר כלל':(p.daysSince??'לא ידוע')}</td><td style="text-align:center">${p.currentStock??'לא ידוע'}</td><td style="text-align:center">${p.unitCost?'₪'+p.unitCost:''}</td><td style="text-align:center;font-weight:bold;color:#dc2626">${p.stockValue>0?'₪'+Math.round(p.stockValue).toLocaleString():''}</td><td>${p.supplier||''}</td></tr>`;
                      });
                      html += `<tr style="background:#fee2e2;font-weight:bold"><td colspan="6">סה"כ ערך מלאי תקוע</td><td style="text-align:center;color:#dc2626">₪${Math.round(deadStockValue).toLocaleString()}</td><td></td></tr>`;
                      html += `</tbody></table></body></html>`;
                      const blob = new Blob(['﻿'+html],{type:'application/vnd.ms-excel;charset=utf-8'});
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a'); a.style.display='none'; a.href=url;
                      a.setAttribute('download','פריטים_מתים_'+new Date().toLocaleDateString('he-IL').replace(/\//g,'-')+'.xls');
                      document.body.appendChild(a); a.click();
                      setTimeout(()=>{document.body.removeChild(a);URL.revokeObjectURL(url);},200);
                    } catch(e){console.error(e);}
                  },30);
                }} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border ${isDarkMode?'bg-red-900/20 border-red-800 text-red-400 hover:bg-red-900/40':'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'}`}>
                  <Download className="w-3.5 h-3.5"/> ייצוא לאקסל
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className={`w-full text-sm text-right min-w-[700px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                  <thead className={`text-[11px] font-semibold uppercase tracking-widest sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                    <tr>
                      {sortTh('dead','name','מוצר',{className:'px-4 py-3 min-w-[180px]'})}
                      {sortTh('dead','abc','ABC')}
                      {sortTh('dead','daysSince','ימים ללא מכירה',{className:'px-4 py-3 whitespace-nowrap',firstDir:'desc'})}
                      {sortTh('dead','currentStock','מלאי נוכחי',{className:'px-4 py-3 whitespace-nowrap',firstDir:'desc'})}
                      {sortTh('dead','unitCost','מחיר קניה',{className:'px-4 py-3 whitespace-nowrap',firstDir:'desc'})}
                      {sortTh('dead','stockValue','ערך תקוע',{className:`px-4 py-3 whitespace-nowrap font-bold ${isDarkMode?'text-red-400':'text-red-700'}`,firstDir:'desc'})}
                      {sortTh('dead','supplier','ספק')}
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                    {sortRows('dead', deadStockData, { daysSince: p => p.neverSold ? 1e9 : p.daysSince }).map(p => (
                      <tr key={p.key} onClick={()=>{ const hit = productsAll.find(x=>x.key===p.key || (p.sku && x.sku===p.sku)); if (hit) setDrawerKey(hit.key); }} title="לחיצה פותחת את כרטיס המוצר" className={`transition-all cursor-pointer ${isDarkMode?'hover:bg-red-900/10':'hover:bg-red-50/50'}`}>
                        <td className="px-4 py-3.5">
                          <p className={`font-medium text-sm truncate max-w-[200px] ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{p.name}</p>
                          {p.sku&&p.sku!==p.name&&<p className={`text-xs font-mono ${isDarkMode?'text-slate-600':'text-slate-400'}`}><SkuLink sku={p.sku}/>{p.inactive && <InactiveBadge isDarkMode={isDarkMode}/>}</p>}
                        </td>
                        <td className="px-4 py-3.5"><ABCBadge cls={p.abc} xyz={p.xyz} abcXyz={p.abcXyz}/></td>
                        <td className="px-4 py-3.5">
                          <span className={`font-bold tabular-nums px-2.5 py-1 rounded-lg text-sm
                            ${p.neverSold||(p.daysSince||0)>180?(isDarkMode?'bg-red-500/20 text-red-300':'bg-red-100 text-red-700')
                              :(p.daysSince||0)>90?(isDarkMode?'bg-orange-500/20 text-orange-300':'bg-orange-100 text-orange-700')
                              :(isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600')}`}>
                            {p.neverSold ? 'לא נמכר כלל' : `${p.daysSince??'—'} יום`}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`font-bold tabular-nums ${isDarkMode?'text-slate-200':'text-slate-700'}`}>{p.currentStock?.toLocaleString()??'—'}</span>
                          <span className={`text-xs mr-1 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>יח'</span>
                        </td>
                        <td className="px-4 py-3.5">
                          {p.unitCost ? <span className={`text-sm ${isDarkMode?'text-slate-300':'text-slate-600'}`}>₪{p.unitCost.toLocaleString()}</span> : <span className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-400'}`}>—</span>}
                        </td>
                        <td className="px-4 py-3.5">
                          {p.stockValue > 0
                            ? <span className={`font-bold text-sm ${isDarkMode?'text-red-400':'text-red-600'}`}>₪{Math.round(p.stockValue).toLocaleString()}</span>
                            : <span className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-400'}`}>אין מחיר</span>
                          }
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`text-xs truncate block max-w-[120px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{p.supplier||'—'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={`border-t-2 ${isDarkMode?'border-slate-600 bg-slate-900/50':'border-slate-200 bg-slate-50'}`}>
                      <td colSpan={5} className={`px-4 py-3 text-sm font-bold ${isDarkMode?'text-slate-300':'text-slate-700'}`}>
                        סה"כ ערך מלאי תקוע
                      </td>
                      <td className={`px-4 py-3 font-bold text-base tabular-nums ${isDarkMode?'text-red-400':'text-red-600'}`}>
                        {formatShort(deadStockValue)}
                      </td>
                      <td/>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {/* Footer tip */}
              <div className={`px-5 py-3 border-t text-xs flex items-center gap-2 ${isDarkMode?'border-slate-700 text-slate-500':'border-slate-100 text-slate-400'}`}>
                <Info className="w-3.5 h-3.5 shrink-0"/>
                פריטים ללא עלות יחידה לא יציגו ערך — העלה קובץ כרטיס פריטים מ-Priority כדי לחשב ערך מלאי מלא
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABC-XYZ Legend */}
      {showLegend && viewMode==='products' && (
        <div className={`rounded-2xl border p-5 animate-in fade-in slide-in-from-top-2 duration-300 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
          <h3 className={`font-bold text-sm mb-4 flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}>
            <Info className="w-4 h-4 text-blue-500"/> מקרא ניתוח ABC-XYZ
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ABC explanation */}
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider mb-3 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>ABC — לפי ערך כספי</p>
              <div className="space-y-2">
                {[
                  {cls:'A', xyz:'', color:'amber', text:'~80% מסה"כ ההכנסה — פריטי ליבה. רכש קפדני, מלאי גבוה, בקרה שוטפת'},
                  {cls:'B', xyz:'', color:'blue',  text:'~15% מסה"כ — חשוב אבל לא קריטי. רכש סדיר, מלאי סביר'},
                  {cls:'C', xyz:'', color:'gray',  text:'~5% בלבד — שקול הפחתת סוגים, הזמנה לפי דרישה בלבד'},
                ].map(r=>(
                  <div key={r.cls} className="flex items-start gap-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold border shrink-0 mt-0.5 ${r.cls==='A'?(isDarkMode?'bg-orange-500/20 text-orange-300 border-orange-500/30':'bg-orange-50 text-orange-700 border-orange-200'):r.cls==='B'?(isDarkMode?'bg-blue-500/20 text-blue-300 border-blue-500/30':'bg-blue-50 text-blue-700 border-blue-200'):(isDarkMode?'bg-slate-600/40 text-slate-400 border-slate-600':'bg-slate-100 text-slate-500 border-slate-200')}`}>{r.cls}</span>
                    <p className={`text-xs ${isDarkMode?'text-slate-300':'text-slate-600'}`}>{r.text}</p>
                  </div>
                ))}
              </div>
            </div>
            {/* XYZ explanation */}
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider mb-3 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>XYZ — לפי יציבות ביקוש</p>
              <div className="space-y-2">
                {[
                  {xyz:'X', color:'emerald', cv:'CV ≤ 0.5', text:'ביקוש קבוע וצפוי — ניתן להזמין אוטומטית'},
                  {xyz:'Y', color:'amber',   cv:'CV 0.5–1.0', text:'ביקוש משתנה — דרוש מלאי בטחון גבוה יותר'},
                  {xyz:'Z', color:'red',     cv:'CV > 1.0', text:'ביקוש אי-סדיר — הזמנה לפי דרישה, סיכון גבוה'},
                ].map(r=>(
                  <div key={r.xyz} className="flex items-start gap-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold border shrink-0 mt-0.5 ${r.xyz==='X'?(isDarkMode?'bg-emerald-500/20 text-emerald-300 border-emerald-500/30':'bg-emerald-50 text-emerald-700 border-emerald-200'):r.xyz==='Y'?(isDarkMode?'bg-orange-500/20 text-orange-300 border-orange-500/30':'bg-orange-50 text-orange-700 border-orange-200'):(isDarkMode?'bg-red-500/20 text-red-300 border-red-500/30':'bg-red-50 text-red-700 border-red-200')}`}>{r.xyz}</span>
                    <div>
                      <span className={`text-[10px] font-mono ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{r.cv} · </span>
                      <span className={`text-xs ${isDarkMode?'text-slate-300':'text-slate-600'}`}>{r.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Combined matrix */}
          <div className={`mt-4 pt-4 border-t ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <p className={`text-xs font-bold uppercase tracking-wider mb-3 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>השילובים הקריטיים</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {combo:'AX', bg:isDarkMode?'bg-emerald-900/30 border-emerald-700':'bg-emerald-50 border-emerald-200', text:isDarkMode?'text-emerald-300':'text-emerald-800', desc:'אידאלי — רכש אוטומטי בכמות קבועה'},
                {combo:'AZ', bg:isDarkMode?'bg-red-900/30 border-red-700':'bg-red-50 border-red-200', text:isDarkMode?'text-red-300':'text-red-800', desc:'דחוף — ערך גבוה + ביקוש לא צפוי = סיכון גדול'},
                {combo:'CZ', bg:isDarkMode?'bg-slate-700/50 border-slate-600':'bg-slate-100 border-slate-200', text:isDarkMode?'text-slate-400':'text-slate-600', desc:'שקול ביטול — ערך נמוך + ביקוש כאוטי'},
              ].map(r=>(
                <div key={r.combo} className={`p-3 rounded-xl border ${r.bg}`}>
                  <span className={`font-bold text-sm ${r.text}`}>{r.combo}</span>
                  <p className={`text-xs mt-1 ${r.text}`}>{r.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {viewMode==='products' && (
        <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
        {noCostOnly && (
          <div className={`px-4 py-2.5 border-b text-sm flex flex-wrap items-center gap-x-3 gap-y-1 ${isDarkMode?'bg-amber-500/10 border-amber-500/30 text-amber-100':'bg-amber-50 border-amber-200 text-amber-900'}`}>
            <b>מוצרים בלי מחיר קנייה ({filtered.length})</b>
            <span className="text-xs opacity-80">המחיר נלקח מחשבוניות ספק ומכרטיס הפריט בפריוריטי. בלי מחיר אין להם שווי מלאי, עלות הזמנה ורווחיות.</span>
            <button type="button" onClick={()=>setNoCostOnly(false)} className="mr-auto text-xs font-semibold underline">הצג את כל המוצרים</button>
          </div>
        )}
        <div className={`px-4 py-3 border-b flex flex-wrap justify-between items-center gap-2.5 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className={`text-[15px] font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}>
              {{all:'כל המוצרים', order:'מוצרים להזמנה', late:'מוצרים עם הזמנה באיחור'}[actionFilter]||'כל המוצרים'}
              <span className={`text-xs font-normal ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{filtered.length.toLocaleString()} מוצרים · לחיצה על שורה פותחת פרטים</span>
              {(riskFilter!=='all'||abcFilter!=='all'||actionFilter!=='all'||familyFilter) && (
                <button type="button" onClick={()=>{setRiskFilter('all');setAbcFilter('all');setActionFilter('all');setFamilyFilter('');}}
                  className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 font-normal ${isDarkMode?'bg-slate-700 text-slate-200 hover:bg-slate-600':'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                  <X className="w-3 h-3"/> נקה סינון
                </button>
              )}
            </h3>
            <div role="group" aria-label="סינון לפי סיווג ABC" className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
              {[['all','הכל'],['A','A'],['B','B'],['C','C']].map(([k,l])=>(
                <button type="button" key={k} onClick={()=>setAbcFilter(k)} aria-pressed={abcFilter===k} className={`px-2.5 py-1 rounded-md transition-all font-semibold ${abcFilter===k?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-slate-800'):(isDarkMode?'text-slate-400':'text-slate-500')}`}>{l}</button>
              ))}
            </div>
            {(() => {
              const extra = (familyFilter?1:0) + (outlierOnly?1:0) + (noCostOnly?1:0) + (subOnly?1:0);
              return (
                <div className="relative" data-more-filters>
                  <button type="button" onClick={()=>setProdMoreOpen(v=>!v)} aria-expanded={prodMoreOpen}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${extra ? (isDarkMode?'border-blue-500/50 text-blue-200 bg-blue-500/10':'border-blue-300 text-blue-800 bg-blue-50') : (isDarkMode?'border-slate-600 text-slate-200':'border-slate-200 bg-white text-slate-700')}`}>
                    <SlidersHorizontal className="w-3.5 h-3.5"/> סינון נוסף{extra ? ` (${extra})` : ''}{outlierPendingCount>0 && !outlierOnly ? <span className="w-1.5 h-1.5 rounded-full bg-orange-500" title={`${outlierPendingCount} עסקאות חריגות לבדיקה`}/> : null}
                  </button>
                  {prodMoreOpen && (
                    <>
                    <div className="fixed inset-0 z-40" onClick={()=>setProdMoreOpen(false)}/>
                    <div className={`absolute top-full mt-1.5 right-0 z-50 w-72 rounded-xl border shadow-xl p-3 space-y-3 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                      {familyOptions.length>1 && (
                        <label className="block text-xs font-semibold space-y-1">
                          <span className={isDarkMode?'text-slate-300':'text-slate-600'}>משפחת מוצר</span>
                          <select aria-label="סינון לפי משפחת מוצר" value={familyFilter} onChange={e=>setFamilyFilter(e.target.value)}
                            style={isDarkMode?{background:'#334155',color:'#f1f5f9'}:{}}
                            className={`w-full px-2.5 py-1.5 rounded-lg text-xs border ${isDarkMode?'border-slate-600':'bg-slate-50 border-slate-200 text-slate-700'}`}>
                            <option value="">כל המשפחות</option>
                            {familyOptions.map(([f,n]) => <option key={f} value={f}>{f} ({n})</option>)}
                          </select>
                        </label>
                      )}
                      {outlierPendingCount>0 && (
                        <label className={`flex items-center gap-2 text-xs font-semibold cursor-pointer ${isDarkMode?'text-slate-200':'text-slate-700'}`}>
                          <input type="checkbox" checked={outlierOnly} onChange={()=>setOutlierOnly(v=>!v)}/> רק מוצרים עם עסקאות חריגות לבדיקה ({outlierPendingCount})
                        </label>
                      )}
                      <label className={`flex items-center gap-2 text-xs font-semibold cursor-pointer ${isDarkMode?'text-slate-200':'text-slate-700'}`}>
                        <input type="checkbox" checked={noCostOnly} onChange={()=>setNoCostOnly(v=>!v)}/> רק מוצרים בלי מחיר קנייה
                      </label>
                      <label className={`flex items-center gap-2 text-xs font-semibold cursor-pointer ${isDarkMode?'text-slate-200':'text-slate-700'}`}>
                        <input type="checkbox" checked={subOnly} onChange={()=>setSubOnly(v=>!v)}/> רק מוצרים עם מוצר חלופי ({Object.keys(substitutes).length} קשרים)
                      </label>
                      <button type="button" onClick={()=>{ setShowLegend(p=>!p); setProdMoreOpen(false); }}
                        className={`flex items-center gap-1.5 text-xs font-semibold ${isDarkMode?'text-blue-300':'text-blue-700'}`}>
                        <Info className="w-3.5 h-3.5"/> {showLegend ? 'הסתר הסבר A/B/C' : 'מה זה A/B/C ו-X/Y/Z?'}
                      </button>
                      {extra>0 && <button type="button" onClick={()=>{ setFamilyFilter(''); setOutlierOnly(false); setNoCostOnly(false); setSubOnly(false); }} className={`text-xs underline ${isDarkMode?'text-slate-400':'text-slate-500'}`}>נקה סינון נוסף</button>}
                    </div>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {blockedCurrencies.length>0 && (
              <div title={`מוצרים בעלות ${blockedCurrencies.join('/')} לא נכללים בסכומים (עלות הזמנה, ערך מלאי) — הזן שער חליפין ב-⚙️ הגדרות כדי לכלול אותם`}
                className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg font-semibold ${procChipCls('watch', isDarkMode)}`}>
                חסר שער ל-{blockedCurrencies.join('/')}
              </div>
            )}
            <div className="relative">
              <Search className={`absolute right-3 top-2.5 w-3.5 h-3.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
              <input type="search" aria-label="חיפוש מוצר או מק״ט" placeholder="חיפוש מוצר או מק״ט (* = כל טקסט)" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}
                className={`pl-4 pr-9 py-2 border rounded-xl text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
            </div>
            <button
              disabled={exporting || !filtered.length}
              onClick={() => {
                if (exporting || !filtered.length) return;
                setExporting(true);
                setTimeout(() => {
                  try {
                    const riskColor = { critical:'#fee2e2', low:'#fef9c3', ok:'#f0fdf4', unknown:'#ffffff' };
                    const riskText  = { critical:'⛔ קריטי', low:'⚠ נמוך', ok:'✅ תקין', unknown:'—' };
                    const abcBg     = { A:'#fef3c7', B:'#dbeafe', C:'#f1f5f9' };
                    const abcFg     = { A:'#92400e', B:'#1e40af', C:'#475569' };

                    const cols = [
                      { label:'מק"ט',           key: p => p.sku||p.name },
                      { label:'תאור מוצר',      key: p => p.name },
                      { label:'ספק',            key: p => p.supplier||'' },
                      { label:'ABC',            key: p => p.abc, style: p => `background:${abcBg[p.abc]||'#fff'};color:${abcFg[p.abc]||'#000'};font-weight:bold;text-align:center` },
                      { label:'ממוצע/חודש',    key: p => p.avgMonthly.toFixed(1), style: p => 'text-align:center' },
                      { label:'מגמה %',         key: p => p.trend ? p.trend.toFixed(0)+'%' : '—', style: p => `color:${p.trend>5?'#16a34a':p.trend<-5?'#dc2626':'#64748b'};font-weight:${Math.abs(p.trend||0)>5?'bold':'normal'};text-align:center` },
                      { label:'מלאי נוכחי',     key: p => p.currentStock??'—', style: p => p.currentStock!==null&&p.currentStock<=0?'color:#dc2626;font-weight:bold;text-align:center':'text-align:center' },
                      { label:'מינימום',        key: p => p.minStock??'—', style: () => 'text-align:center' },
                      { label:'כיסוי', key: p => p.coverageDays!=null?`${p.coverageDays} יום (${p.coverageMonths?.toFixed(1)} ח')`:'—', style: () => 'text-align:center;white-space:nowrap' },
                      { label:'סטטוס',          key: p => riskText[p.risk]||'—', style: () => 'text-align:center' },
                      { label:"להזמין (יח')",   key: p => p.suggestedOrder||'✅', style: p => `font-weight:bold;font-size:13px;text-align:center;color:${p.risk==='critical'?'#dc2626':p.risk==='low'?'#d97706':p.suggestedOrder>0?'#1d4ed8':'#16a34a'};background:${p.suggestedOrder>0?(p.risk==='critical'?'#fecaca':p.risk==='low'?'#fef3c7':'#dbeafe'):'#dcfce7'}` },
                      { label:'עלות הזמנה ₪',  key: p => p.orderCost?'₪'+Math.round(p.orderCost).toLocaleString():'', style: () => 'text-align:center' },
                      { label:'מחיר קניה ₪',   key: p => p.unitCost?'₪'+p.unitCost:'', style: () => 'text-align:center' },
                      { label:'הכנסה ₪',       key: p => '₪'+Math.round(p.totalRev).toLocaleString(), style: () => 'text-align:center' },
                    ];

                    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8">
<xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>תכנון רכש</x:Name>
<x:WorksheetOptions><x:DisplayRightToLeft/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml>
</head><body>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Calibri,Arial;font-size:11px;direction:rtl">
<thead><tr style="background:#1e293b;color:#fff;font-weight:bold;font-size:12px">`;
                    cols.forEach(col => { html += `<th style="background:#1e293b;color:#fff;font-weight:bold;padding:8px 10px;border:1px solid #3b82f6;white-space:nowrap">${col.label}</th>`; });
                    html += '</tr></thead><tbody>';

                    filtered.forEach((p, i) => {
                      const bg = riskColor[p.risk] || (i%2===0?'#ffffff':'#f8fafc');
                      html += `<tr style="background:${bg}">`;
                      cols.forEach(col => {
                        const val = col.key(p);
                        const style = col.style ? col.style(p) : '';
                        html += `<td style="padding:6px 10px;border:1px solid #e2e8f0;${style}">${val}</td>`;
                      });
                      html += '</tr>';
                    });

                    html += `</tbody></table>
<br/><table border="1" cellpadding="5" cellspacing="0" style="border-collapse:collapse;font-family:Calibri;font-size:11px;direction:rtl">
<tr><th style="background:#1e293b;color:#fff;padding:6px 12px" colspan="2">מקרא</th></tr>
<tr><td style="background:#fee2e2;padding:6px 12px">⛔ אדום</td><td style="padding:6px 12px">מלאי קריטי — פחות מזמן האספקה / יתרה שלילית</td></tr>
<tr><td style="background:#fef9c3;padding:6px 12px">⚠ צהוב</td><td style="padding:6px 12px">מלאי נמוך — פחות ממלאי היעד</td></tr>
<tr><td style="background:#f0fdf4;padding:6px 12px">✅ ירוק</td><td style="padding:6px 12px">מלאי תקין — אין צורך בהזמנה</td></tr>
</table></body></html>`;

                    const blob = new Blob(['\ufeff'+html], { type:'application/vnd.ms-excel;charset=utf-8' });
                    const url  = URL.createObjectURL(blob);
                    const a    = document.createElement('a');
                    a.style.display = 'none';
                    a.href = url;
                    a.setAttribute('download', 'תכנון_רכש_'+new Date().toLocaleDateString('he-IL').replace(/\//g,'-')+'.xls');
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
                  } catch(e) {
                    console.error('Export failed:', e);
                  } finally {
                    setExporting(false);
                  }
                }, 30);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Download className="w-3.5 h-3.5"/>}
              {exporting ? 'מכין...' : 'Excel'}
            </button>
            <button onClick={generatePDFReport} disabled={pdfGenerating}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${isDarkMode?'border-slate-600 text-slate-200 hover:bg-slate-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
            >
              {pdfGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <FileText className="w-3.5 h-3.5"/>}
              {pdfGenerating ? 'מכין...' : 'PDF למנהל'}
            </button>
          </div>
        </div>

        {isNarrow ? renderProductCards() : (
        <div className="overflow-x-auto -mx-1 px-1">
          <table data-proctable className={`text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`} style={{tableLayout:'fixed', width: PROC_COL_KEYS.reduce((s,k)=>s+(colWidths[k]||PROC_COL_DEFAULTS[k]),0)}}>
            <colgroup>{PROC_COL_KEYS.map(k=><col key={k} data-colkey={k} style={{width: colWidths[k]||PROC_COL_DEFAULTS[k]}}/>)}</colgroup>
            <thead className={`text-xs uppercase tracking-wide sticky top-0 z-10 ${isDarkMode?'bg-slate-900/95 text-slate-400 backdrop-blur':'bg-slate-50/95 text-slate-500 backdrop-blur'}`}>
              {renderProcTableHeader(filtered)}
            </thead>
            <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
              {visibleProducts.map(renderProductRow)}
              {!filtered.length&&<tr><td colSpan={PROC_COL_KEYS.length} className={`px-4 py-16 text-center text-sm ${isDarkMode?'text-slate-600':'text-slate-400'}`}>לא נמצאו מוצרים</td></tr>}
              {visibleCount < filtered.length && (
                <tr ref={loadMoreSentinelRef}><td colSpan={PROC_COL_KEYS.length} className={`px-4 py-4 text-center text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>טוען עוד מוצרים…</td></tr>
              )}
            </tbody>
          </table>
        </div>
        )}
        {!isNarrow && visibleCount < filtered.length && (
          <div className={`px-5 py-2 text-xs text-center border-t ${isDarkMode?'border-slate-700 text-slate-500':'border-slate-100 text-slate-400'}`}>
            מציג {visibleCount.toLocaleString()} מתוך {filtered.length.toLocaleString()} מוצרים — גלול למטה לעוד
          </div>
        )}
        <div className={`px-5 py-3 border-t flex flex-wrap gap-4 text-xs ${isDarkMode?'border-slate-700 text-slate-500':'border-slate-100 text-slate-400'}`}>
          {[['now','המלאי ייגמר לפני שהזמנה חדשה תגיע'],['soon','צריך להזמין, אבל יש עוד זמן'],['watch','אין מה להזמין — לוודא שההזמנה שבדרך מגיעה'],['ok','מלאי מספיק']].map(([k,t]) => (
            <span key={k} className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{background:procDotColor[k]}}/><b className={isDarkMode?'text-slate-300':'text-slate-600'}>{PROC_STATUS_LABEL[k]}</b> {t}</span>
          ))}
          <span className="mr-auto">לחיצה על המלאי עורכת אותו · נשמר אוטומטית</span>
        </div>
      </div>
      )} {/* end viewMode === products */}
    </div>
    </>
  );
};


// ─── SETTINGS MODAL ────────────────────────────────────
const SettingsModal = ({ isOpen, onClose, apiKey, onSave, isDarkMode, exchangeRates, onSaveRates, legacyFiles }) => {
  const [localKey, setLocalKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);
  const [localRates, setLocalRates] = useState({ EUR:'', USD:'' });
  const [ratesSaved, setRatesSaved] = useState(false);
  const [trashItems, setTrashItems] = useState([]); // recoverable recently-deleted datasets

  useEffect(() => { setLocalKey(apiKey); }, [apiKey, isOpen]);
  useEffect(() => {
    if (isOpen) setLocalRates({ EUR: exchangeRates?.EUR ?? '', USD: exchangeRates?.USD ?? '' });
  }, [isOpen, exchangeRates]);

  const handleSaveRates = () => {
    const next = { ...(exchangeRates || {}) }; // other currencies (from the Bank of Israel) stay
    delete next.EUR; delete next.USD;
    const eur = parseFloat(localRates.EUR); if (!isNaN(eur) && eur > 0) next.EUR = eur;
    const usd = parseFloat(localRates.USD); if (!isNaN(usd) && usd > 0) next.USD = usd;
    try { localStorage.setItem('exchangeRates', JSON.stringify(next)); } catch { /* shown below via state anyway */ }
    onSaveRates(next);
    setRatesSaved(true);
    setTimeout(() => setRatesSaved(false), 1500);
  };

  // All localStorage keys this app writes to — kept as one explicit list so
  // backup/restore is a single, predictable operation instead of needing to
  // know which keys exist. (Deliberately excludes nothing — including the
  // Gemini key, since the person who can already open Settings already has it.)
  // localStorage-only keys. The four heaviest datasets (IDB_KEYS) live in
  // IndexedDB instead — see the IndexedDB section near the top of the file —
  // and are handled separately below in diagnostics/export/import.
  const BACKUP_KEYS = [
    'salesFileNames','suppliersFileNames',
    'procurementStock','procurementCost','procurementMinStock','procurementSupplier',
    'procurementMOQ','procurementCurrency','procurementLeadTime','procurementColWidths',
    'procurementInvSlots','procurementImportedFiles','inventoryFileName','openOrders','ordersFileName',
    'customerMonthlyFileName','customerProductFileName',
    'savedViews','excludeCurrentMonth','theme','geminiApiKey','exchangeRates','lastBackupDate',
  ];

  // Storage diagnostic — shows exactly what's eating into storage, split
  // between localStorage (small settings/maps) and IndexedDB (the heavy
  // datasets), since "it's full" is otherwise a black box with no way to
  // tell what to clear.
  const KEY_LABELS = {
    dashboardSalesData:'מכירות', dashboardSuppliersData:'ספקים (טבלת רכש)',
    salesFileNames:'שמות קובצי מכירות', suppliersFileNames:'שמות קובצי ספקים',
    procurementStock:'מלאי (רכש)', procurementCost:'עלות (רכש)', procurementMinStock:'מלאי מינ\' (רכש)',
    procurementSupplier:'ספק לכל מוצר (רכש)', procurementMOQ:'MOQ (רכש)', procurementCurrency:'מטבע (רכש)',
    procurementLeadTime:'זמן אספקה (רכש)', procurementColWidths:'רוחב עמודות (רכש)',
    procurementInvSlots:'קבצי מלאי שיובאו (רכש)', procurementImportedFiles:'(ישן — לא בשימוש)',
    inventoryFileName:'שם קובץ מלאי', openOrders:'הזמנות פתוחות', ordersFileName:'שם קובץ הזמנות פתוחות',
    customerMonthlyData:'מכירות ללקוח בחתך חודשי', customerProductData:'מכירות ללקוח לפי מוצר',
    customerMonthlyFileName:'שם קובץ לקוחות חודשי', customerProductFileName:'שם קובץ לקוחות-מוצר',
    savedViews:'תצוגות שמורות', excludeCurrentMonth:'הגדרת חודש נוכחי', theme:'ערכת נושא', geminiApiKey:'מפתח Gemini',
    exchangeRates:'שערי חליפין', lastBackupDate:'תאריך גיבוי אחרון',
  };
  const [showStorageDetail, setShowStorageDetail] = useState(false);
  const [idbUsage, setIdbUsage] = useState({ items: [], totalBytes: 0 });
  useEffect(() => {
    if (!isOpen) return;
    (async () => {
      const items = [];
      let totalBytes = 0;
      for (const key of IDB_KEYS) {
        try {
          const v = await idbGet(key);
          if (v !== null) {
            const bytes = JSON.stringify(v).length * 2;
            totalBytes += bytes;
            items.push({ key, label: KEY_LABELS[key]||key, bytes });
          }
        } catch {}
      }
      items.sort((a,b)=>b.bytes-a.bytes);
      setIdbUsage({ items, totalBytes });
    })();
  }, [isOpen]);
  const storageUsage = useMemo(() => {
    const items = [];
    let totalAppBytes = 0, totalAllBytes = 0;
    for (let i=0; i<localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k) || '';
      const bytes = (k.length + v.length) * 2; // rough UTF-16 estimate
      totalAllBytes += bytes;
      if (BACKUP_KEYS.includes(k)) { totalAppBytes += bytes; items.push({ key:k, label:KEY_LABELS[k]||k, bytes }); }
    }
    items.sort((a,b)=>b.bytes-a.bytes);
    return { items, totalAppBytes, totalAllBytes };
  }, [isOpen]);
  const formatBytes = (b) => b<1024 ? `${b}B` : b<1024*1024 ? `${(b/1024).toFixed(0)}KB` : `${(b/1024/1024).toFixed(2)}MB`;


  const handleSave = () => {
    const trimmed = localKey.trim();
    localStorage.setItem('geminiApiKey', trimmed);
    onSave(trimmed);
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 1000);
  };

  const handleClear = () => {
    setLocalKey('');
    localStorage.removeItem('geminiApiKey');
    onSave('');
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={e=>{ if (e.target===e.currentTarget) onClose(); }}>
      <div className={`rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)] ${isDarkMode?'bg-slate-800 border border-slate-700':'bg-white'}`}>
        {/* Header */}
        <div className={`shrink-0 px-6 py-4 border-b flex items-center justify-between ${isDarkMode?'border-slate-700 bg-slate-900/40':'border-slate-100 bg-slate-50'}`}>
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl ${isDarkMode?'bg-slate-700':'bg-white border border-slate-200'}`}>
              <Settings className="w-5 h-5 text-slate-500"/>
            </div>
            <h2 className={`font-bold text-lg ${isDarkMode?'text-white':'text-slate-800'}`}>הגדרות</h2>
          </div>
          <button onClick={onClose} aria-label="סגור" className={`p-2 rounded-full transition-colors ${isDarkMode?'hover:bg-slate-700 text-slate-400':'hover:bg-slate-100 text-slate-500'}`}>
            <X className="w-5 h-5"/>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* API Key section */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Bot className={`w-4 h-4 ${isDarkMode?'text-blue-400':'text-blue-600'}`}/>
              <label className={`text-sm font-medium ${isDarkMode?'text-slate-200':'text-slate-700'}`}>
                מפתח Gemini API
              </label>
              {apiKey && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${isDarkMode?'bg-emerald-500/20 text-emerald-400':'bg-emerald-100 text-emerald-700'}`}>
                  ✓ פעיל
                </span>
              )}
            </div>

            <div className={`flex gap-2 p-3 rounded-xl border ${isDarkMode?'bg-slate-900 border-slate-700':'bg-slate-50 border-slate-200'}`}>
              <input
                type={showKey ? 'text' : 'password'}
                value={localKey}
                onChange={e => setLocalKey(e.target.value)}
                placeholder="AIza..."
                dir="ltr"
                className={`flex-1 bg-transparent border-none focus:ring-0 text-sm font-mono outline-none ${isDarkMode?'text-white placeholder-slate-600':'text-slate-800 placeholder-slate-400'}`}
              />
              <button onClick={() => setShowKey(p => !p)}
                className={`p-1.5 rounded-lg transition-colors shrink-0 ${isDarkMode?'text-slate-500 hover:text-slate-300':'text-slate-400 hover:text-slate-700'}`}
                title={showKey ? 'הסתר' : 'הצג'}>
                {showKey ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
              </button>
            </div>

            <p className={`mt-2 text-xs leading-relaxed ${isDarkMode?'text-slate-500':'text-slate-400'}`}>
              המפתח נשמר רק בדפדפן שלך (localStorage) — לא עובר לשרת ולא נשלח לשום מקום חוץ מ-Google.
            </p>

            {/* How to get a key */}
            <div className={`mt-3 p-3 rounded-xl border text-xs leading-relaxed ${isDarkMode?'bg-blue-500/8 border-blue-500/20 text-blue-300':'bg-blue-50 border-blue-100 text-blue-700'}`}>
              <p className="font-medium mb-1">איך מקבלים מפתח?</p>
              <p>1. נכנסים ל-<span className="font-mono">aistudio.google.com</span></p>
              <p>2. לוחצים "Get API Key" → "Create API key"</p>
              <p>3. מעתיקים והודבקים כאן</p>
              <p className="mt-1 opacity-70">Gemini API חינמי עד מגבלה נדיבה מאוד לשימוש אישי.</p>
            </div>
          </div>

          {/* Exchange rates — unlocks margin for products whose cost is in EUR/USD */}
          <div className={`pt-5 border-t ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className={`w-4 h-4 ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}/>
              <label className={`text-sm font-medium ${isDarkMode?'text-slate-200':'text-slate-700'}`}>שערי חליפין (₪ ליחידת מטבע)</label>
            </div>
            <p className={`text-xs leading-relaxed mb-3 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>
              השערים מתעדכנים אוטומטית כל לילה מהשער היציג של בנק ישראל{(() => { try { const m = JSON.parse(localStorage.getItem('exchangeRatesMeta') || 'null'); return m?.date ? ` (עודכן לשער של ${m.date.split('-').reverse().join('/')})` : ''; } catch { return ''; } })()}. הם משמשים לשווי מלאי, הזמנות פתוחות ותזרים; קניות שכבר נעשו מחושבות לפי השער שנרשם בחשבונית. שינוי ידני כאן נשאר עד העדכון הבא בלילה.
            </p>
            <div className="flex gap-2 items-end">
              {[['EUR','€ יורו'],['USD','$ דולר']].map(([code,label]) => (
                <div key={code} className="flex-1">
                  <label className={`block text-[11px] font-medium mb-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{label}</label>
                  <input type="number" step="0.01" min="0" dir="ltr" placeholder="—"
                    value={localRates[code]}
                    onChange={e=>setLocalRates(p=>({...p,[code]:e.target.value}))}
                    style={isDarkMode?{background:'#0f172a',color:'#f1f5f9',borderColor:'#334155'}:{}}
                    className={`w-full px-3 py-2 rounded-xl border text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isDarkMode?'border-slate-700':'border-slate-200 bg-slate-50'}`}/>
                </div>
              ))}
              <button onClick={handleSaveRates}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${ratesSaved?'bg-emerald-500 text-white':(isDarkMode?'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30':'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200')}`}>
                {ratesSaved ? '✓' : 'שמור שערים'}
              </button>
            </div>
          </div>

          {legacyFiles}

          {/* Storage diagnostic */}
          <div className={`pt-5 border-t ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <button onClick={()=>setShowStorageDetail(p=>!p)} className="w-full flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className={`w-4 h-4 ${isDarkMode?'text-cyan-400':'text-cyan-600'}`}/>
                <span className={`text-sm font-medium ${isDarkMode?'text-slate-200':'text-slate-700'}`}>נפח אחסון</span>
              </div>
              <ChevronDown className={`w-4 h-4 transition-transform ${isDarkMode?'text-slate-500':'text-slate-400'} ${showStorageDetail?'rotate-180':''}`}/>
            </button>
            <p className={`text-xs mt-2 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>
              הגדרות (localStorage): <span className="font-bold">{formatBytes(storageUsage.totalAppBytes)}</span>
              {' · '}נתונים כבדים (IndexedDB): <span className="font-bold">{formatBytes(idbUsage.totalBytes)}</span>
            </p>
            <p className={`text-[11px] mt-1 ${isDarkMode?'text-slate-600':'text-slate-500'}`}>
              מכירות, ספקים, וקבצי לקוחות נשמרים ב-IndexedDB — אחסון בנפח גדול בהרבה (תלוי בדיסק הפנוי), שלא כפוף למגבלת ~5-10MB של localStorage.
            </p>
            {showStorageDetail && (
              <div className="mt-3 space-y-1.5">
                {idbUsage.items.map(it => (
                  <div key={it.key} className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg ${isDarkMode?'bg-cyan-500/5':'bg-cyan-50'}`}>
                    <span className={isDarkMode?'text-slate-300':'text-slate-600'}>{it.label} <span className={`text-[10px] ${isDarkMode?'text-cyan-500':'text-cyan-600'}`}>IndexedDB</span></span>
                    <span className={`font-bold tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{formatBytes(it.bytes)}</span>
                  </div>
                ))}
                {storageUsage.items.filter(it=>it.bytes>0).map(it => (
                  <div key={it.key} className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg ${isDarkMode?'bg-slate-700/30':'bg-slate-50'}`}>
                    <span className={isDarkMode?'text-slate-300':'text-slate-600'}>{it.label}</span>
                    <span className={`font-bold tabular-nums ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{formatBytes(it.bytes)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className={`shrink-0 px-6 py-4 border-t flex gap-3 ${isDarkMode?'border-slate-700 bg-slate-900/30':'border-slate-100 bg-slate-50'}`}>
          {apiKey && (
            <button onClick={handleClear}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${isDarkMode?'text-red-400 hover:bg-red-500/10':'text-red-600 hover:bg-red-50'}`}>
              מחק מפתח
            </button>
          )}
          <div className="flex gap-2 mr-auto">
            <button onClick={onClose}
              className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
              ביטול
            </button>
            <button onClick={handleSave} disabled={localKey.trim()===apiKey}
              className={`px-5 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-40 ${saved?'bg-emerald-500 text-white':'bg-blue-600 hover:bg-blue-700 text-white'}`}>
              {saved ? '✓ נשמר!' : 'שמור'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};


// ─── SHARED GEMINI HELPER ──────────────────────────────────────────
// Tries models in order — if one fails moves to the next automatically
const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];

const callGemini = async (prompt, apiKey) => {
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

// Kept mounted (hidden) after first use — re-render only when a non-function prop changes
// (the function props are App's setters and small wrappers around them).
const ProcurementPageMemo = React.memo(ProcurementPage, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { if (typeof a[k] === 'function' && typeof b[k] === 'function') continue; if (a[k] !== b[k]) return false; }
  return true;
});

// ─── AI assistant with tools: the model asks for data, the site computes it (src/core/aiTools.js) ───
let geminiToolModel = null; // the first model that answered — used for the rest of the session
const geminiGoneModels = new Set(); // models this key cannot use (not found / retired) — skipped from then on
const geminiError = (status, msg) => {
  if (status === 429 || /quota|rate limit|resource.?exhausted/i.test(msg)) return 'הגעת למגבלת הבקשות של Google ל-Gemini. נסה שוב בעוד דקה (במפתח חינמי יש מגבלה לדקה וליום).';
  if (/api key not valid|API_KEY_INVALID|permission|unauthori[sz]ed/i.test(msg) || status === 403) return 'מפתח ה-Gemini לא תקין או בלי הרשאה. בדוק אותו ב-⚙️ הגדרות.';
  return null;
};
const geminiChatWithTools = async ({ apiKey, system, history = [], question, tools, runTool, onStep, maxRounds = 6 }) => {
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
const AREA_TABS = { gadish: 'warehouses', stockcount: 'stockcount', clothing: 'clothing', yearcount: 'yearcount' };
const App = ({ access = { full: true, areas: [] } }) => {
  const full = access.full !== false;
  const allowedTabs = full ? null : (access.areas || []).map(a => AREA_TABS[a]).filter(Boolean);
  const [isDarkMode, setIsDarkMode] = useState(() => typeof window!=='undefined' && localStorage.getItem('theme')==='dark');
  const [apiKey, setApiKey] = useState(() => typeof window!=='undefined' ? (localStorage.getItem('geminiApiKey')||'') : '');
  // Manual exchange rates (₪ per 1 unit of foreign currency) — lets margin be
  // computed for products whose cost is in EUR/USD instead of blocking them.
  const [exchangeRates, setExchangeRates] = useState(() => { try { return JSON.parse(localStorage.getItem('exchangeRates')||'{}'); } catch { return {}; } });
  // Backup reminder — until cloud sync exists, the JSON export is the only
  // safety net, so the app nudges when it's been 7+ days since the last one.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // On a phone the sidebar is a slide-in drawer (opened from the header) — always show it with labels
  useEffect(() => {
    const checkMobile = () => {
      if (window.innerWidth < 768) { setIsSidebarCollapsed(false); }
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // These four heavy datasets live in IndexedDB (see IDB_KEYS above), not
  // localStorage — they're the ones that can realistically grow into the
  // megabytes on a real business (years of transactions, hundreds of
  // customers × products). They start empty and load asynchronously below;
  // a short loading screen covers that gap on first paint.
  const [salesFileData, setSalesData] = useState([]); // rows from uploaded monthly files only
  // Sales-invoice lines saved by the procurement page (Priority sync or uploaded lines file).
  const [procSalesLinesRaw, setProcSalesLines] = useState([]);
  // product names from the Priority item cards (invoice-line text can carry a note like "הוחזר" — kept as l.ln)
  const [cardNamesApp, setCardNamesApp] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementNames') || '{}') || {}; } catch { return {}; } });
  const isNarrowApp = useIsNarrow();
  const [custView, setCustView] = useState(null); // customers list asked for from the overview (phones)
  // "לקוחות" is one area with sections: the list, sales opportunities, debts & collection, marks & follow-up
  const [custSection, setCustSection] = useState('list');
  const openCustomers = useCallback((v) => { if (v === 'due' || v === 'stopped' || v === 'excess') { setCustSection('opps'); setCustView(v); } else if (v === 'debts' || v === 'marks') setCustSection(v); else setCustSection('list'); }, []);
  const [procView, setProcView] = useState(null); // a procurement view asked for from another screen (overview cards)
  useEffect(() => { idbGet('procSalesLines').then(v => { if (Array.isArray(v)) setProcSalesLines(v); }).catch(() => {}); }, []);
  // What every tab shows: months covered by the invoice lines come from them, older months from the files.
  // Customer cards pulled from Priority (city, agent, payment terms, customer since)
  const [priorityCustomers, setPriorityCustomers] = useState({});
  // Item-card extras (family, average cost) for the brands view in "מכירות"
  const [itemsExtraApp, setItemsExtraApp] = useState({});
  // Product card from anywhere: the procurement page stays mounted (hidden) once used, and opens its drawer on request
  const [procMounted, setProcMounted] = useState(false);
  const [cardReq, setCardReq] = useState(null);
  const [catalogRows, setCatalogRows] = useState([]); // the "מוצרים" page, filled by the procurement model
  const openProductCard = useCallback((sku) => { if (!sku) return; setProcMounted(true); setCardReq({ sku: String(sku), ts: Date.now() }); }, []);
  const reloadItemsExtra = () => { try { setCardNamesApp(JSON.parse(localStorage.getItem('procurementNames') || '{}') || {}); } catch { /* keep */ } return idbGet('procItemsExtra').then(v => { if (v && typeof v === 'object') setItemsExtraApp(v); }).catch(() => {}); };
  useEffect(() => { reloadItemsExtra(); }, []);
  // product names from the item cards; customer names from the customer cards (by number — walk-ins become one customer)
  const procSalesLines = useMemo(() => applyCustomerNames(applyCardNames(procSalesLinesRaw, cardNamesApp, itemsExtraApp), priorityCustomers), [procSalesLinesRaw, cardNamesApp, itemsExtraApp, priorityCustomers]);
  const salesData = useMemo(() => mergeLinesIntoMonthly(salesFileData, procSalesLines, { includeExtra: true }), [salesFileData, procSalesLines]);
  const salesLinesRange = useMemo(() => linesRange(procSalesLines), [procSalesLines]);
  // Inactive products (status on the Priority item card) — out of every product-level list and analysis;
  // money totals keep their past sales. They show up only when searched for.
  const inactiveSetApp = useMemo(() => inactiveSkusOf(itemsExtraApp), [itemsExtraApp]);
  const activeSalesLines = useMemo(() => inactiveSetApp.size ? procSalesLines.filter(l => !inactiveSetApp.has(l.k)) : procSalesLines, [procSalesLines, inactiveSetApp]);
  // customers taken off watch by the person (by customer number; back on watch once they buy again)
  const [custWatchOff, setCustWatchOffState] = useState(() => { try { return JSON.parse(localStorage.getItem('custWatchOff') || '{}') || {}; } catch { return {}; } });
  const custOffSet = useMemo(() => activeWatchOff(custWatchOff, procSalesLines), [custWatchOff, procSalesLines]);
  const toggleCustWatch = useCallback(async (list, off) => {
    let by = '';
    try { const { data } = await supabase.auth.getUser(); by = data?.user?.email || ''; } catch { /* anonymous */ }
    const today = new Date().toISOString().slice(0, 10);
    setCustWatchOffState(prev => {
      const next = { ...prev };
      list.forEach(({ id, name }) => { if (!id) return; if (off) next[id] = { at: today, by, name: name || '' }; else delete next[id]; });
      try { localStorage.setItem('custWatchOff', JSON.stringify(next)); } catch { /* kept in memory */ }
      return next;
    });
  }, []);
  // a product and its substitute count as one for "stopped buying" (moving to the new model isn't stopping)
  const [subAliasVer, setSubAliasVer] = useState(0);
  useEffect(() => { const f = () => setSubAliasVer(v => v + 1); window.addEventListener('bizdata:substitutes', f); window.addEventListener('storage', f); return () => { window.removeEventListener('bizdata:substitutes', f); window.removeEventListener('storage', f); }; }, []);
  const subAlias = useMemo(() => { let raw = {}; try { raw = JSON.parse(localStorage.getItem('procSubstitutes') || '{}') || {}; } catch { /* none */ } const a = {}; Object.entries(cleanSubstitutes(raw)).forEach(([k, r]) => { a[k] = r.to; }); return Object.keys(a).length ? a : null; }, [subAliasVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const stoppedPairs = useMemo(() => stoppedBuying(activeSalesLines, { alias: subAlias }).filter(p => !custOffSet.has(p.cid)), [activeSalesLines, custOffSet, subAlias]);
  const duePairs = useMemo(() => dueToReorder(activeSalesLines, { alias: subAlias }).filter(p => !custOffSet.has(p.cid)), [activeSalesLines, custOffSet, subAlias]);
  const [lastSyncAt, setLastSyncAt] = useState(() => { try { return Number(localStorage.getItem('prioritySyncAt')) || null; } catch { return null; } });
  // every Priority sync lives in the sync center (SyncCenter.jsx): the sidebar button opens it
  const [syncCenterOpen, setSyncCenterOpen] = useState(false);
  const prioritySync = usePrioritySync({ enabled: full, onDone: setLastSyncAt });
  const requestPrioritySync = () => { setSyncCenterOpen(true); setIsMobileMenuOpen(false); };
  useEffect(() => { idbGet('priorityCustomers').then(v => { if (v && typeof v === 'object') setPriorityCustomers(v); }).catch(() => {}); }, []);
  // the customer card (CustomerCard.jsx) — opens from anywhere
  const [custCardId, setCustCardIdRaw] = useState(null);
  const [custCardTab, setCustCardTab] = useState('summary');
  const setCustCardId = useCallback((id, tab = 'summary') => { setCustCardTab(typeof tab === 'string' ? tab : 'summary'); setCustCardIdRaw(id); }, []);
  const [procFocusReq, setProcFocusReq] = useState(null); // {view, ship?|sup?|po?,k?, ts} — open one thing in procurement
  const [backToOverview, setBackToOverview] = useState(false); // came here from the overview's task list
  // phone bottom bar: while a year count is open (counting / review) "ספירה" opens it; otherwise the daily warehouses screen (spot count stays under "עוד")
  const [yearCountLive, setYearCountLive] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  // phone bottom bar: the person picks which screens (up to 5, in order) — kept on this device only
  const [navPins, setNavPinsState] = useState(() => { try { const v = JSON.parse(localStorage.getItem('mobileNavPins') || 'null'); return Array.isArray(v) && v.length ? v : null; } catch { return null; } });
  const setNavPins = (v) => { setNavPinsState(v); try { if (v) localStorage.setItem('mobileNavPins', JSON.stringify(v)); else localStorage.removeItem('mobileNavPins'); } catch { /* best-effort */ } };
  const [navEditOpen, setNavEditOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    supabase.from('count_sessions').select('id').in('status', ['counting', 'review']).limit(1)
      .then(({ data }) => { if (alive) setYearCountLive(!!(data && data.length)); }, () => {});
    return () => { alive = false; };
  }, []);

  // customer policy / tags (set in the card) — re-read when the card closes, shown on the lists
  const [custMarksVer, setCustMarksVer] = useState(0);
  const custMarks = useMemo(() => { try { return { pol: JSON.parse(localStorage.getItem('custPolicy') || '{}') || {}, tags: JSON.parse(localStorage.getItem('custTagDefs') || 'null') }; } catch { return { pol: {}, tags: null }; } }, [custMarksVer]); // eslint-disable-line react-hooks/exhaustive-deps
  // customer debts (dataset custDebts, from the server) → a badge on the customers screen
  const [debtsById, setDebtsById] = useState({});
  useEffect(() => { idbGet('custDebts').then(v => { if (!v) return; const a = debtAging(v); setDebtsById(Object.fromEntries(a.customers.filter(c => c.bal > 0 || c.overdue > 0).map(c => [String(c.id), { overdue: c.overdue, maxLate: c.overdue > 0 ? c.maxLate : 0, bal: c.bal }]))); }).catch(() => {}); }, []);
  // Customer data — two independent, optional files (see parseCustomerMonthlyFile/
  // parseCustomerProductFile): one gives the time dimension, the other the product mix.
  const [customerMonthlyData, setCustomerMonthlyData] = useState([]);
  const [customerProductData, setCustomerProductData] = useState([]);
  const customerMonthlyEff = useMemo(() => customerMonthlyFromLines(customerMonthlyData, procSalesLines), [customerMonthlyData, procSalesLines]);
  const customerProductEff = useMemo(() => { const fromLines = customerProductsFromLines(activeSalesLines); return fromLines.length ? fromLines : customerProductData; }, [customerProductData, activeSalesLines]);
  const [customerMonthlyFileName, setCustomerMonthlyFileName] = useState(() => localStorage.getItem('customerMonthlyFileName')||'');
  const [customerProductFileName, setCustomerProductFileName] = useState(() => localStorage.getItem('customerProductFileName')||'');
  // Cost & currency per SKU — owned here (not inside ProcurementPage) so the
  // "מכירות" tab can compute margin/profit using the same data Procurement imports.
  const [costMap, setCostMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementCost')||'{}'); } catch { return {}; } });
  const [currencyMap, setCurrencyMap] = useState(() => { try { return JSON.parse(localStorage.getItem('procurementCurrency')||'{}'); } catch { return {}; } });
  const [suppliersData, setSuppliersData] = useState([]);
  const [salesFileNames, setSalesFileNames] = useState(() => { try { return JSON.parse(localStorage.getItem('salesFileNames')||'[]'); } catch { return []; } });
  const [suppliersFileNames, setSuppliersFileNames] = useState(() => { try { return JSON.parse(localStorage.getItem('suppliersFileNames')||'[]'); } catch { return []; } });
  const [idbReady, setIdbReady] = useState(false);
  const [idbLoadFailed, setIdbLoadFailed] = useState([]); // IDB_KEYS whose load threw — auto-save is blocked for these

  // Load the four heavy datasets from IndexedDB on mount. If they're not there
  // yet but a legacy copy exists in localStorage (from before this migration),
  // move it over once — this immediately frees up the localStorage quota that
  // was the actual cause of "browser storage full" errors, without the person
  // needing to re-upload anything.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const setters = { dashboardSalesData:setSalesData, dashboardSuppliersData:setSuppliersData, customerMonthlyData:setCustomerMonthlyData, customerProductData:setCustomerProductData };
      // Keys whose read from IndexedDB actually FAILED (threw) — as opposed to
      // simply having no data yet. A failed read must block the auto-save
      // effects below, or an in-memory empty [] would overwrite real persisted
      // data on the very next render. This is the data-loss vector the old
      // silent `catch {}` here used to leave open.
      const failedKeys = [];
      for (const key of IDB_KEYS) {
        try {
          let value = await idbGet(key);
          if (value === null) {
            const legacy = localStorage.getItem(key);
            if (legacy !== null) {
              try { value = JSON.parse(legacy); } catch { value = null; }
              if (value !== null) {
                try { await idbSet(key, value); localStorage.removeItem(key); } catch {}
              }
            }
          }
          if (!cancelled && value !== null) setters[key](value);
        } catch { failedKeys.push(key); }
      }
      // Purge expired trash (deleted-data safety copies older than 7 days)
      for (const key of IDB_KEYS) {
        try {
          const t = await idbGet('_trash_' + key);
          if (t?.deletedAt && Date.now() - t.deletedAt > 7*24*60*60*1000) await idbDelete('_trash_' + key);
        } catch { /* trash cleanup is best-effort only */ }
      }
      if (!cancelled) { setIdbLoadFailed(failedKeys); setIdbReady(true); }
    })();
    return () => { cancelled = true; };
  }, []);

  const [activeTab, setActiveTabRaw] = useState(() => (full ? 'overview' : (allowedTabs[0] || 'none')));
  const setActiveTab = useCallback((t) => setActiveTabRaw(prev => { const v = typeof t === 'function' ? t(prev) : t; return (full || allowedTabs.includes(v)) ? v : prev; }), [full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (activeTab === 'procurement' || activeTab === 'products' || activeTab === 'hygiene') setProcMounted(true); }, [activeTab]);
  // "חובות לקוחות" lives inside "לקוחות" now — old links / saved state land on that section
  useEffect(() => { if (activeTab === 'debts') { setCustSection('debts'); setActiveTabRaw('customers'); } }, [activeTab]);
  // health score per customer (0–100) — computed only when the customers area is open
  const custOpen = activeTab === 'customers';
  const healthById = useMemo(() => {
    if (!custOpen || !full || !procSalesLines?.length) return {};
    let payLog = {}; try { payLog = JSON.parse(localStorage.getItem('custPayLog') || '{}') || {}; } catch { /* none */ }
    const by = linesByCustomer(procSalesLines); const out = {};
    Object.entries(by).forEach(([id, lines]) => { const h = healthScore(lines, { payLog: payLog[id] || [], debt: debtsById[id] || null }); if (h) out[id] = { score: h.score, why: h.reasons.filter(r => !r.good).map(r => r.t).join(' · ') }; });
    return out;
  }, [custOpen, full, procSalesLines, debtsById]);
  // excess stock → customers who bought it (the snapshot the overview keeps), without no-credit customers
  const custExcessOffers = useMemo(() => {
    if (!custOpen || !full) return [];
    let snap = null, pol = {};
    try { snap = JSON.parse(localStorage.getItem('procExcessSnapshot') || 'null'); pol = JSON.parse(localStorage.getItem('custPolicy') || '{}') || {}; } catch { /* none */ }
    if (!snap?.items) return null;
    const rows = snap.items.map(x => ({ sku: x.k, name: x.name, onHandExcess: x.qty, unitCost: x.qty > 0 ? (x.value || 0) / x.qty : 0 }));
    const no = noCreditSet(pol);
    return excessBuyers(rows, procSalesLines.filter(l => !no.has(String(l.cid))), { cards: priorityCustomers }).byCustomer;
  }, [custOpen, full, procSalesLines, priorityCustomers, custMarksVer]);
  // what waits in the customers area: follow-up dates that arrived, marks whose date came
  const custAttention = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10); let notes = {}, pol = {};
    try { notes = JSON.parse(localStorage.getItem('custDebtNotes') || '{}') || {}; pol = JSON.parse(localStorage.getItem('custPolicy') || '{}') || {}; } catch { /* none */ }
    return {
      follow: Object.values(notes).filter(n => n?.follow && n.follow <= today).length,
      until: Object.values(pol).filter(p => p?.until && p.until <= today && ((p.policy && p.policy !== 'normal') || (p.tags || []).length)).length,
    };
  }, [custMarksVer, activeTab, custSection]); // eslint-disable-line react-hooks/exhaustive-deps
  // Get the procurement page ready in the background once the site is idle, so opening it is instant
  useEffect(() => {
    let idleId = null;
    if (!full) return undefined;
    const t = setTimeout(() => {
      const go = () => setProcMounted(true);
      idleId = window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 8000 }) : setTimeout(go, 0);
    }, 3500);
    return () => { clearTimeout(t); if (idleId != null && window.cancelIdleCallback) window.cancelIdleCallback(idleId); };
  }, []);
  // links from the emails: …/#sku=959008206 opens that card
  useEffect(() => {
    const h = () => { const m = window.location.hash.match(/(?:^#|&)sku=([^&]+)/); if (!m) return; openProductCard(decodeURIComponent(m[1])); try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* ignore */ } };
    h(); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h);
  }, [openProductCard]);
  const knownSkus = useMemo(() => {
    const set = new Set([...Object.keys(cardNamesApp || {}), ...Object.keys(itemsExtraApp || {})]);
    procSalesLines.forEach(l => { if (l.k) set.add(l.k); });
    return set;
  }, [cardNamesApp, itemsExtraApp, procSalesLines]);
  const openWarehouses = useCallback(() => setActiveTab('warehouses'), [setActiveTab]);
  // מחסנים: sales per day (for "bring from גדיש") and cost per unit (value of what is there) — full access only
  const gadishAvgDaily = useMemo(() => (full && activeTab === 'warehouses' && procSalesLines.length ? avgDailyBySku(procSalesLines) : null), [full, activeTab, procSalesLines]);
  const gadishCostOf = useCallback((k) => { const c = itemsExtraApp?.[k]?.avgCost; return c > 0 ? c : 0; }, [itemsExtraApp]);
  const cardCtx = useMemo(() => full ? ({ open: openProductCard, isSku: (t) => knownSkus.has(t) }) : null, [full, openProductCard, knownSkus]);

  const [loading, setLoading] = useState(false);
  const [xlsxLoaded, setXlsxLoaded] = useState(false);
  // One-time cleanup: 'procurementImportedFiles' was replaced by 'procurementInvSlots'
  // in an earlier update, but the old key was never actively removed — for anyone
  // who used the app before that change, it can still be sitting in localStorage
  // as a full duplicate of inventory data, quietly eating into the storage quota
  // that newer, larger uploads (like customer files) then run out of.
  useEffect(() => {
    if (localStorage.getItem('procurementImportedFiles') !== null) {
      localStorage.removeItem('procurementImportedFiles');
    }
  }, []);
  const [storageWarning, setStorageWarning] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key:'total', direction:'desc' });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;
  // One-shot handoff: lets the Sales tab send a product name to ProcurementPage's
  // own search box and jump there, so users can go straight from "what sold well"
  // to "what's its ABC/seasonality/reorder status" without retyping anything.
  const [procurementJumpTo, setProcurementJumpTo] = useState(null); // {term, ts}
  const jumpToProcurement = (name) => { setProcurementJumpTo({ term:name, ts:Date.now() }); setActiveTab('procurement'); };
  const jumpToVendor = (name) => { setProcurementJumpTo({ vendor:name, ts:Date.now() }); setActiveTab('procurement'); };
  const jumpToSales = (name) => { setActiveTab('sales'); setSalesViewMode('byProduct'); setSearchTerm(name); };

  // the global search lives in GlobalSearch.jsx (products, customers, suppliers, POs, shipments, invoices)

  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  // Cloud save state — shown as a dot on the ⋯ button on phones (the floating badge is hidden there).
  const [saveSt, setSaveSt] = useState({ state:'off' });
  useEffect(() => subscribeStatus(setSaveSt), []);
  const saveDot = saveSt.state==='saving' ? {color:'#D9822B',label:'שומר לשרת…'} : saveSt.state==='error' ? {color:'#C8322B',label:'שמירה נכשלה'} : saveSt.state==='saved' ? {color:'#2E8B57',label:'נשמר בשרת'} : {color:'#8A919E',label:'מחובר'};
  const [chatMessages, setChatMessages] = useState([]);
  const [chatThinking, setChatThinking] = useState(false);
  const [chatStatus, setChatStatus] = useState('');
  const aiDataRef = useRef(null);

  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  // Global setting: most customers are invoiced only at month-end/start of next
  // month, so the most recent calendar month is structurally incomplete at any
  // point before that invoicing run finishes. When on, this excludes the latest
  // month from average/trend/forecast/churn math everywhere — Sales, Procurement,
  // and Customers — while still showing it in tables/charts (just not letting it
  // skew calculations that assume a complete month).
  const [excludeCurrentMonth, setExcludeCurrentMonth] = useState(() => {
    const v = localStorage.getItem('excludeCurrentMonth');
    return v===null ? true : v==='true';
  });
  useEffect(() => { localStorage.setItem('excludeCurrentMonth', String(excludeCurrentMonth)); }, [excludeCurrentMonth]);
  const [notifications, setNotifications] = useState([]);
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({ date:true, sku:true, description:true, quantity:true, total:true });

  const [availableDates, setAvailableDates] = useState([]);
  // header: the date filter / "current month not final" only where they change the screen; "data as of" = last sales date
  const datesMatter = !['overview','products','hygiene','warehouses','stockcount','yearcount','clothing'].includes(activeTab);
  const dataAsOf = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10); let last = '';
    for (const l of procSalesLinesRaw) if (l.d && l.d <= today && l.d > last) last = l.d;
    const m = last.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : '';
  }, [procSalesLinesRaw]);
  const [dateFilter, setDateFilter] = useState({ start:'', end:'' });
  // Free period comparison — compare any two custom date ranges side by side,
  // independent of the YoY/quarterly views (which compare fixed calendar periods).
  const [showFreeCompare, setShowFreeCompare] = useState(false);
  const [periodA, setPeriodA] = useState({ start:'', end:'' });
  const [periodB, setPeriodB] = useState({ start:'', end:'' });
  useEffect(() => {
    if (!showFreeCompare || !availableDates.length || periodA.start) return;
    const end = availableDates[availableDates.length-1];
    const aStart = availableDates[Math.max(0, availableDates.length-3)];
    const bEnd = availableDates[Math.max(0, availableDates.length-4)] || availableDates[0];
    const bStart = availableDates[Math.max(0, availableDates.length-6)];
    setPeriodA({ start:aStart, end });
    setPeriodB({ start:bStart, end:bEnd });
  }, [showFreeCompare, availableDates]);
  const [drillDownMonth, setDrillDownMonth] = useState(null);
  const [showYoY, setShowYoY] = useState(false);
  const [chartMetricRight, setChartMetricRight] = useState('quantity'); // 'quantity' | 'margin' (sales only)
  const [chartGranularity, setChartGranularity] = useState('month'); // 'month' | 'quarter'

  const [selectedProduct, setSelectedProduct] = useState([]);
  const [selectedSku, setSelectedSku] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [pieMetric, setPieMetric] = useState('total');

  // Persist
  const save = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)); setStorageWarning(false); } catch { setStorageWarning(true); } };
  // dashboardSalesData/dashboardSuppliersData are IDB_KEYS (see IndexedDB section
  // above) — too large for localStorage on real datasets. The filename lists
  // stay tiny and stay in localStorage via save().
  useEffect(() => {
    if (!idbReady) return; // avoid overwriting IDB with the initial empty [] before the load effect has run
    if (idbLoadFailed.includes('dashboardSalesData')) return; // load failed — writing now would overwrite real data with the empty in-memory state
    idbSet('dashboardSalesData', salesFileData).then(()=>setStorageWarning(false)).catch(()=>setStorageWarning(true));
    save('salesFileNames', salesFileNames);
  }, [salesFileData, salesFileNames, idbReady, idbLoadFailed]);
  useEffect(() => {
    if (!idbReady) return;
    if (idbLoadFailed.includes('dashboardSuppliersData')) return;
    idbSet('dashboardSuppliersData', suppliersData).then(()=>setStorageWarning(false)).catch(()=>setStorageWarning(true));
    save('suppliersFileNames', suppliersFileNames);
  }, [suppliersData, suppliersFileNames, idbReady, idbLoadFailed]);


  // Toggle theme
  const toggleTheme = () => { const n=!isDarkMode; setIsDarkMode(n); localStorage.setItem('theme',n?'dark':'light'); };
  // Chart tooltips (and anything else styled from CSS) follow the theme
  useEffect(() => { try { document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light'; } catch { /* cosmetic */ } }, [isDarkMode]);
  useEffect(() => installResizableColumns(), []); // drag column edges in every table
  useEffect(() => installMobileTables(), []); // phones: wide tables become cards
  useEffect(() => installTapTips(), []); // phones: tap an explanation (title) to read it

  // Excel library is bundled (imported at the top) — nothing to load from outside
  useEffect(() => {
    if (window.XLSX) setXlsxLoaded(true);
  }, []);

  // Dates
  useEffect(() => {
    const dates = [...new Set([...salesData,...suppliersData].map(d=>d.date).filter(Boolean))].sort((a,b)=>getDateVal(a)-getDateVal(b));
    setAvailableDates(dates);
    if (dates.length>0 && (!dateFilter.start||!dateFilter.end)) setDateFilter({ start:dates[0], end:dates[dates.length-1] });
    setCurrentPage(1); setDrillDownMonth(null);
  }, [salesData, suppliersData]);

  const activeData = useMemo(() => activeTab==='sales'?salesData:activeTab==='suppliers'?suppliersData:[], [activeTab,salesData,suppliersData]);
  const activeFileNames = useMemo(() => activeTab==='sales'?salesFileNames:activeTab==='suppliers'?suppliersFileNames:[], [activeTab,salesFileNames,suppliersFileNames]);

  const readFile = (file) => new Promise(resolve => {
    if (file.name.match(/\.xlsx?$/) && window.XLSX) {
      const r = new FileReader();
      r.onload = (e) => {
        try {
          const wb = window.XLSX.read(e.target.result, {type:'binary'});
          const json = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {defval:''});
          const keys = Object.keys(json[0]||{});
          const type = keys.some(k=>k.includes('ספק')||k.includes('הוצאה')) ? 'suppliers' : 'sales';
          resolve({ data:json, type, fileName:file.name, isExcel:true });
        } catch { resolve({ data:[], type:'unknown', fileName:file.name, error:true }); }
      };
      r.readAsBinaryString(file);
    } else {
      const r = new FileReader();
      r.onload = (e) => { const {data,type}=parseCSV(e.target.result); resolve({data,type,fileName:file.name}); };
      r.readAsText(file);
    }
  });

  const handleFileUpload = useCallback(async (e) => {
    const files = Array.from(e.target.files); if (!files.length) return;
    setLoading(true);
    const results = await Promise.all(files.map(f=>readFile(f)));
    const newSales=[], newSup=[], newSF=[], newSupF=[];
    results.forEach(({data,type,fileName,error}) => {
      if (error||!data.length) return;
      const processed = data.map((row,i)=>processRow(row,i,fileName,type)).filter(item=>item.description||item.total!==0);
      if (type==='suppliers') { newSup.push(...processed); newSupF.push(fileName); }
      else { newSales.push(...processed); newSF.push(fileName); }
    });
    if (newSales.length) { setSalesData(p=>[...p,...newSales]); setSalesFileNames(p=>[...new Set([...p,...newSF])]); }
    if (newSup.length) { setSuppliersData(p=>[...p,...newSup]); setSuppliersFileNames(p=>[...new Set([...p,...newSupF])]); }
    setLoading(false); e.target.value='';
  }, [salesData, suppliersData, activeTab]);

  const [undoToast, setUndoToast] = useState(null); // {label, onUndo}
  const undoTimerRef = useRef(null);
  const showUndoToast = (label, onUndo) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoToast({ label, onUndo });
    undoTimerRef.current = setTimeout(() => setUndoToast(null), 10000);
  };

  const handleClearData = () => {
    const clearBoth = true; // the one remaining entry point (Settings → old history files) clears both file datasets
    const keys = clearBoth ? ['sales','suppliers'] : [activeTab];
    keys.forEach(k => {
      if (k==='sales') {
        trashSet('dashboardSalesData', salesFileData, { fileNames: salesFileNames });
        setSalesData([]); setSalesFileNames([]);
        idbDelete('dashboardSalesData').catch(()=>{}); localStorage.removeItem('dashboardSalesData'); localStorage.removeItem('salesFileNames');
      } else if (k==='suppliers') {
        trashSet('dashboardSuppliersData', suppliersData, { fileNames: suppliersFileNames });
        setSuppliersData([]); setSuppliersFileNames([]);
        idbDelete('dashboardSuppliersData').catch(()=>{}); localStorage.removeItem('dashboardSuppliersData'); localStorage.removeItem('suppliersFileNames');
      }
    });
    setAvailableDates([]); setDateFilter({start:'',end:''}); resetFilters(); setDrillDownMonth(null);
    showUndoToast(
      clearBoth ? 'הנתונים נמחקו' : (keys[0]==='sales' ? 'נתוני המכירות נמחקו' : 'נתוני הרכש נמחקו'),
      async () => {
        for (const k of keys) {
          const key = k==='sales' ? 'dashboardSalesData' : 'dashboardSuppliersData';
          const t = await trashGet(key);
          if (t?.value) {
            if (k==='sales') { setSalesData(t.value); setSalesFileNames(t.extra?.fileNames||[]); }
            else { setSuppliersData(t.value); setSuppliersFileNames(t.extra?.fileNames||[]); }
            await idbSet(key, t.value);
            await trashClear(key);
          }
        }
        setUndoToast(null);
      }
    );
  };

  const resetFilters = () => {
    if (availableDates.length>0) setDateFilter({start:availableDates[0],end:availableDates[availableDates.length-1]});
    setSearchTerm(''); setSelectedProduct([]); setSelectedSku(''); setSelectedSupplier(''); setDrillDownMonth(null);
  };

  // ─── Customer file uploads (independent, optional) ───
  const [customerUploadLoading, setCustomerUploadLoading] = useState({ monthly:false, product:false });
  const [customerUploadError, setCustomerUploadError] = useState(null); // {slot, text}
  const [customerUploadSuccess, setCustomerUploadSuccess] = useState(null); // slot key, auto-clears
  const readXlsxRows = (file) => new Promise((resolve, reject) => {
    if (!window.XLSX) { reject(new Error('XLSX not loaded')); return; }
    const r = new FileReader();
    r.onload = (e) => {
      try {
        const wb = window.XLSX.read(e.target.result, {type:'binary'});
        resolve(window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {defval:''}));
      } catch (err) { reject(err); }
    };
    r.onerror = reject;
    r.readAsBinaryString(file);
  });
  const handleCustomerMonthlyUpload = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setCustomerUploadLoading(p=>({...p, monthly:true}));
    setCustomerUploadError(null);
    try {
      const rows = await readXlsxRows(file);
      const parsed = parseCustomerMonthlyFile(rows);
      if (!parsed.length) {
        setCustomerUploadError({ slot:'monthly', text:'לא זוהו שורות בקובץ — ודא שזה הקובץ "מכירות ללקוח בחתך חודשי" ושיש בו עמודות שם לקוח, חודש והכנסה.' });
      } else {
        setCustomerMonthlyData(parsed);
        setCustomerMonthlyFileName(file.name);
        // Persisting can fail independently of parsing (most often the storage
        // quota being full) — that must NOT be silently swallowed, or the data
        // looks fine on screen right now but is actually gone on next
        // refresh/export, with no warning at all. This now goes to IndexedDB
        // (much larger quota than localStorage) rather than localStorage.
        try {
          await idbSet('customerMonthlyData', parsed);
          localStorage.setItem('customerMonthlyFileName', file.name);
          setCustomerUploadSuccess('monthly');
          setTimeout(() => setCustomerUploadSuccess(s => s==='monthly' ? null : s), 4000);
        } catch {
          setCustomerUploadError({ slot:'monthly', text:'הקובץ נטען למסך אבל לא נשמר בדפדפן — נסה שוב או נקה מקום בדיסק.' });
        }
      }
    } catch {
      setCustomerUploadError({ slot:'monthly', text:'לא הצלחתי לקרוא את הקובץ — ודא שזה קובץ Excel (.xlsx/.xls) תקין.' });
    }
    setCustomerUploadLoading(p=>({...p, monthly:false}));
    e.target.value = '';
  };
  const handleCustomerProductUpload = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    setCustomerUploadLoading(p=>({...p, product:true}));
    setCustomerUploadError(null);
    try {
      const rows = await readXlsxRows(file);
      const parsed = parseCustomerProductFile(rows);
      if (!parsed.length) {
        setCustomerUploadError({ slot:'product', text:'לא זוהו שורות בקובץ — ודא שזה הקובץ "מכירות ללקוח לפי מוצר" ושיש בו עמודות שם לקוח, מוצר וכמות/הכנסה.' });
      } else {
        setCustomerProductData(parsed);
        setCustomerProductFileName(file.name);
        try {
          await idbSet('customerProductData', parsed);
          localStorage.setItem('customerProductFileName', file.name);
          setCustomerUploadSuccess('product');
          setTimeout(() => setCustomerUploadSuccess(s => s==='product' ? null : s), 4000);
        } catch {
          setCustomerUploadError({ slot:'product', text:'הקובץ נטען למסך אבל לא נשמר בדפדפן — נסה שוב או נקה מקום בדיסק.' });
        }
      }
    } catch {
      setCustomerUploadError({ slot:'product', text:'לא הצלחתי לקרוא את הקובץ — ודא שזה קובץ Excel (.xlsx/.xls) תקין.' });
    }
    setCustomerUploadLoading(p=>({...p, product:false}));
    e.target.value = '';
  };
  const clearCustomerMonthly = () => {
    trashSet('customerMonthlyData', customerMonthlyData, { fileName: customerMonthlyFileName });
    setCustomerMonthlyData([]); setCustomerMonthlyFileName('');
    idbDelete('customerMonthlyData').catch(()=>{}); localStorage.removeItem('customerMonthlyData'); localStorage.removeItem('customerMonthlyFileName');
    showUndoToast('נתוני לקוחות (חודשי) נמחקו', async () => {
      const t = await trashGet('customerMonthlyData');
      if (t?.value) {
        setCustomerMonthlyData(t.value); setCustomerMonthlyFileName(t.extra?.fileName||'');
        await idbSet('customerMonthlyData', t.value);
        localStorage.setItem('customerMonthlyFileName', t.extra?.fileName||'');
        await trashClear('customerMonthlyData');
      }
      setUndoToast(null);
    });
  };
  const clearCustomerProduct = () => {
    trashSet('customerProductData', customerProductData, { fileName: customerProductFileName });
    setCustomerProductData([]); setCustomerProductFileName('');
    idbDelete('customerProductData').catch(()=>{}); localStorage.removeItem('customerProductData'); localStorage.removeItem('customerProductFileName');
    showUndoToast('נתוני לקוחות (מוצרים) נמחקו', async () => {
      const t = await trashGet('customerProductData');
      if (t?.value) {
        setCustomerProductData(t.value); setCustomerProductFileName(t.extra?.fileName||'');
        await idbSet('customerProductData', t.value);
        localStorage.setItem('customerProductFileName', t.extra?.fileName||'');
        await trashClear('customerProductData');
      }
      setUndoToast(null);
    });
  };

  // Remove the rows of ONE uploaded file (rows carry the file name at the end of their id).
  const removeDataFile = (kind, name) => {
    const isSales = kind === 'sales';
    const data = isSales ? salesFileData : suppliersData;
    const names = isSales ? salesFileNames : suppliersFileNames;
    const key = isSales ? 'dashboardSalesData' : 'dashboardSuppliersData';
    trashSet(key, data, { fileNames: names });
    const kept = data.filter(r => !String(r.id||'').endsWith('-' + name));
    const keptNames = names.filter(n => n !== name);
    if (isSales) { setSalesData(kept); setSalesFileNames(keptNames); } else { setSuppliersData(kept); setSuppliersFileNames(keptNames); }
    showUndoToast(`הקובץ ${name} נמחק`, async () => {
      const t = await trashGet(key);
      if (t?.value) {
        if (isSales) { setSalesData(t.value); setSalesFileNames(t.extra?.fileNames||[]); }
        else { setSuppliersData(t.value); setSuppliersFileNames(t.extra?.fileNames||[]); }
        await trashClear(key);
      }
      setUndoToast(null);
    });
  };
  const otherSources = useMemo(() => {
    const out = [];
    const count = (data, n) => data.reduce((c, r) => c + (String(r.id||'').endsWith('-' + n) ? 1 : 0), 0);
    salesFileNames.forEach(n => out.push({ id:'s:'+n, name:n, label:'מכירות חודשיות לפי מוצר', detail:`${count(salesFileData, n).toLocaleString()} שורות`, onDelete:() => removeDataFile('sales', n) }));
    suppliersFileNames.forEach(n => out.push({ id:'p:'+n, name:n, label:'הוצאות לפי ספק', detail:`${count(suppliersData, n).toLocaleString()} שורות`, onDelete:() => removeDataFile('suppliers', n) }));
    if (customerMonthlyFileName && customerMonthlyData.length) out.push({ id:'cm', name:customerMonthlyFileName, label:'מכירות ללקוח בחתך חודשי', detail:`${customerMonthlyData.length.toLocaleString()} שורות`, onDelete:clearCustomerMonthly });
    if (customerProductFileName && customerProductData.length) out.push({ id:'cp', name:customerProductFileName, label:'מכירות ללקוח לפי מוצר', detail:`${customerProductData.length.toLocaleString()} שורות`, onDelete:clearCustomerProduct });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salesFileNames, suppliersFileNames, salesFileData, suppliersData, customerMonthlyFileName, customerMonthlyData, customerProductFileName, customerProductData]);

  // Old-history files — everything that still comes from an uploaded file lives in one place (Settings).
  const renderLegacyFiles = () => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-200':'text-slate-700';
    const btn = `flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${isDarkMode?'bg-slate-700/50 border-slate-600 text-slate-200 hover:bg-slate-700':'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'}`;
    const uploads = [
      { key:'sales', label:'מכירות חודשיות לפי מוצר / הוצאות לפי ספק', accept:'.csv,.xlsx,.xls', multiple:true, onChange:handleFileUpload, busy:loading },
      { key:'cm', label:'מכירות ללקוח בחתך חודשי', accept:'.xlsx,.xls', onChange:handleCustomerMonthlyUpload, busy:customerUploadLoading.monthly },
      { key:'cp', label:'מכירות ללקוח לפי מוצר', accept:'.xlsx,.xls', onChange:handleCustomerProductUpload, busy:customerUploadLoading.product },
    ];
    return (
      <div className={`pt-5 border-t ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
        <div className="flex items-center gap-2 mb-1">
          <FileSpreadsheet className={`w-4 h-4 ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}/>
          <span className={`text-sm font-medium ${strong}`}>היסטוריה ישנה מקבצים</span>
        </div>
        <p className={`text-xs leading-relaxed mb-3 ${muted}`}>
          {salesLinesRange ? `Priority מכסה מ-${isoToDisplay(salesLinesRange.from)}. ` : ''}קבצים כאן נחוצים רק להיסטוריה מלפני זה. החודשים ש-Priority מכסה תמיד נלקחים מ-Priority.
        </p>
        <div className="grid grid-cols-1 gap-2">
          {uploads.map(u => (
            <label key={u.key} className={`${btn} ${u.busy?'opacity-60 cursor-wait':''}`}>
              {u.busy ? <Loader2 className="w-4 h-4 animate-spin"/> : <Upload className="w-4 h-4"/>} העלה: {u.label}
              <input type="file" accept={u.accept} multiple={!!u.multiple} onChange={u.onChange} className="hidden" disabled={u.busy}/>
            </label>
          ))}
        </div>
        {customerUploadError && <p className={`text-xs mt-2 font-medium ${isDarkMode?'text-red-400':'text-red-600'}`}>{customerUploadError.text}</p>}
        {customerUploadSuccess && !customerUploadError && <p className={`text-xs mt-2 font-medium ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>הקובץ נשמר ✓</p>}
        {otherSources.length > 0 && (
          <ul className={`mt-3 divide-y rounded-xl border ${isDarkMode?'divide-slate-700 border-slate-700':'divide-slate-100 border-slate-200'}`}>
            {otherSources.map(src => (
              <li key={src.id} className="flex items-center gap-2 px-3 py-2 text-xs">
                <div className="flex-1 min-w-0">
                  <p className={`font-semibold truncate ${strong}`} title={src.name}>{src.name}</p>
                  <p className={muted}>{src.label}{src.detail ? ` · ${src.detail}` : ''}</p>
                </div>
                <button type="button" onClick={() => { if (window.confirm(`למחוק את הקובץ "${src.name}"?`)) src.onDelete(); }} aria-label={`מחק את ${src.name}`}
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold ${isDarkMode?'text-red-300 hover:bg-red-500/10':'text-red-700 hover:bg-red-50'}`}>
                  <Trash2 className="w-3.5 h-3.5"/>מחק
                </button>
              </li>
            ))}
          </ul>
        )}
        {(salesData.length>0 || suppliersData.length>0) && (
          <button type="button" onClick={() => { if (window.confirm('למחוק את כל קבצי המכירות והספקים הישנים? (אפשר לבטל מיד אחרי)')) handleClearData(); }}
            className={`mt-2 text-xs font-semibold hover:underline ${isDarkMode?'text-red-300':'text-red-700'}`}>מחק את כל קבצי המכירות והספקים</button>
        )}
      </div>
    );
  };

  // ─── Saved views — remembers a filter combo (tab + date range + product/supplier) ───
  const [savedViews, setSavedViews] = useState(() => { try { return JSON.parse(localStorage.getItem('savedViews')||'[]'); } catch { return []; } });
  const [showSavedViews, setShowSavedViews] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const saveCurrentView = () => {
    const name = newViewName.trim();
    if (!name) return;
    const view = { id:Date.now(), name, activeTab, dateFilter, selectedProduct, selectedSku, selectedSupplier };
    const next = [...savedViews, view];
    setSavedViews(next);
    localStorage.setItem('savedViews', JSON.stringify(next));
    setNewViewName('');
  };
  const applySavedView = (view) => {
    setActiveTab(view.activeTab);
    setDateFilter(view.dateFilter||{start:'',end:''});
    setSelectedProduct(view.selectedProduct||[]);
    setSelectedSku(view.selectedSku||'');
    setSelectedSupplier(view.selectedSupplier||'');
    setDrillDownMonth(null);
    setShowSavedViews(false);
  };
  const deleteSavedView = (id) => {
    const next = savedViews.filter(v=>v.id!==id);
    setSavedViews(next);
    localStorage.setItem('savedViews', JSON.stringify(next));
  };
  useEffect(() => {
    if (!showSavedViews) return;
    const close = (e) => { if (!e.target.closest('[data-saved-views]')) setShowSavedViews(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [showSavedViews]);

  const setQuickDate = (n) => {
    if (!availableDates.length) return;
    const sorted = [...availableDates];
    const end = sorted[sorted.length-1];
    let start = sorted[0];
    if (n==='year') { const y=end.split('-')[1]; const f=sorted.find(d=>d.endsWith(y)); if(f) start=f; }
    else if (n) { start = sorted[Math.max(0,sorted.length-n)]; }
    setDateFilter({start,end});
  };

  const handleExport = () => {
    if (!window.XLSX) return;
    const data = activeTab==='summary'
      ? (summaryData?.chart||[]).map(m=>({'תאריך':m.name,'הכנסות':m.revenue,'הוצאות':m.expenses,'רווח':m.profit}))
      : filteredData.map(r => activeTab==='sales' ? {'תאריך':r.date,'מוצר':r.description,'מק"ט':r.sku,'כמות':r.quantity,'סכום':r.total} : {'תאריך':r.date,'ספק':r.supplier,'כמות':r.quantity,'סכום':r.total});
    if (!data.length) return;
    const ws=window.XLSX.utils.json_to_sheet(data);
    const wb=window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb,ws,'Data');
    window.XLSX.writeFile(wb,`${activeTab}_export.xlsx`);
  };

  const uniqueItems = useMemo(() => ({
    products: [...new Set(salesData.map(d=>d.description).filter(Boolean))].sort(),
    skus: [...new Set(salesData.map(d=>d.sku).filter(Boolean))].sort(),
    suppliers: [...new Set(suppliersData.map(d=>d.supplier).filter(Boolean))].sort()
  }), [salesData, suppliersData]);

  const filteredData = useMemo(() => {
    if (activeTab==='summary'||activeTab==='overview') return [];
    let data = activeData;
    if (drillDownMonth) {
      data = data.filter(d=>d.date===drillDownMonth);
    } else {
      const s=dateFilter.start?getDateVal(dateFilter.start):0, e=dateFilter.end?getDateVal(dateFilter.end):999999;
      data = data.filter(d=>{ const v=getDateVal(d.date); return v>=s&&v<=e; });
    }
    if (activeTab==='sales') {
      if (selectedProduct.length>0) data=data.filter(d=>selectedProduct.includes(d.description));
      if (selectedSku) data=data.filter(d=>d.sku===selectedSku);
    } else {
      if (selectedSupplier) data=data.filter(d=>d.supplier===selectedSupplier);
    }
    if (searchTerm) { data=data.filter(d=>smartMatch(d.description,searchTerm)||smartMatch(d.sku,searchTerm)||smartMatch(d.supplier,searchTerm)); }
    return data.sort((a,b)=>{
      let va=a[sortConfig.key], vb=b[sortConfig.key];
      if (sortConfig.key==='date') { va=getDateVal(a.date); vb=getDateVal(b.date); }
      else { va=sortKeyOf(va); vb=sortKeyOf(vb); if (va===null||vb===null) return va===vb?0:va===null?1:-1; }
      const c = compareSortKeys(va, vb);
      return sortConfig.direction==='asc' ? c : -c;
    });
  }, [activeData, searchTerm, sortConfig, dateFilter, selectedProduct, selectedSku, selectedSupplier, activeTab, drillDownMonth]);

  const summaryData = useMemo(() => {
    if (activeTab!=='summary') return null;
    const s=dateFilter.start?getDateVal(dateFilter.start):0, e=dateFilter.end?getDateVal(dateFilter.end):999999;
    const inR = d=>{ const v=getDateVal(d.date); return v>=s&&v<=e; };
    const fs=salesData.filter(inR), fsu=suppliersData.filter(inR);
    const map={};
    fs.forEach(d=>{ map[d.date]=map[d.date]||{revenue:0,expenses:0}; map[d.date].revenue+=d.total; });
    fsu.forEach(d=>{ map[d.date]=map[d.date]||{revenue:0,expenses:0}; map[d.date].expenses+=d.total; });
    const chart = Object.entries(map).map(([name,v])=>({name,...v,profit:v.revenue-v.expenses,order:getDateVal(name)})).sort((a,b)=>a.order-b.order);
    const totalIncome=fs.reduce((a,c)=>a+c.total,0), totalExpenses=fsu.reduce((a,c)=>a+c.total,0);
    const totalProfit=totalIncome-totalExpenses, profitMargin=totalIncome>0?(totalProfit/totalIncome)*100:0;
    return { chart, totalIncome, totalExpenses, totalProfit, profitMargin };
  }, [activeTab, salesData, suppliersData, dateFilter]);

  // Product-level views (the rows table, the pie, "by product"): inactive products only when searched for.
  // KPIs and the monthly chart keep using filteredData — past sales are real money.
  const showInactiveSales = !!(searchTerm || selectedProduct.length || selectedSku);
  const filteredDataProducts = useMemo(() => (activeTab!=='sales' || !inactiveSetApp.size || showInactiveSales) ? filteredData : filteredData.filter(d => !inactiveSetApp.has(d.sku)), [filteredData, activeTab, inactiveSetApp, showInactiveSales]);
  const hiddenInactiveCount = useMemo(() => activeTab==='sales' && !showInactiveSales && inactiveSetApp.size ? new Set(filteredData.filter(d => inactiveSetApp.has(d.sku)).map(d => d.sku)).size : 0, [filteredData, activeTab, inactiveSetApp, showInactiveSales]);
  const paginatedData = useMemo(() => filteredDataProducts.slice((currentPage-1)*itemsPerPage, currentPage*itemsPerPage), [filteredDataProducts, currentPage]);
  const totalPages = Math.ceil(filteredDataProducts.length / itemsPerPage);
  useEffect(() => setCurrentPage(1), [activeTab, searchTerm, dateFilter, selectedProduct, selectedSku, selectedSupplier, drillDownMonth]);

  const calcTrend = (data) => {
    let months=[...new Set(data.map(d=>d.date))].sort((a,b)=>getDateVal(a)-getDateVal(b));
    // Skip the latest month if it's flagged as not-yet-fully-invoiced — comparing
    // a partial month against a complete one would show a false decline.
    if (excludeCurrentMonth && months.length>2) months = months.slice(0,-1);
    if (months.length<2) return 0;
    const last=data.filter(d=>d.date===months[months.length-1]).reduce((a,c)=>a+c.total,0);
    const prev=data.filter(d=>d.date===months[months.length-2]).reduce((a,c)=>a+c.total,0);
    return prev===0?100:((last-prev)/prev)*100;
  };

  const stats = useMemo(() => {
    if (activeTab==='summary'||activeTab==='overview') return null;
    const totalAmount=filteredData.reduce((a,c)=>a+c.total,0);
    const totalQuantity=filteredData.reduce((a,c)=>a+c.quantity,0);
    const uniqueCount=new Set(filteredData.map(d=>activeTab==='sales'?d.sku:d.supplier)).size;
    const mc=monthsDiff(dateFilter.start||availableDates[0], dateFilter.end||availableDates[availableDates.length-1]);
    const trend=calcTrend(filteredData);
    const alerts=[];
    if (trend>20) alerts.push({id:1,type:'success',text:`עלייה של ${trend.toFixed(0)}% החודש!`});
    if (trend<-20) alerts.push({id:2,type:'warning',text:`ירידה של ${Math.abs(trend).toFixed(0)}% החודש`});
    return { totalAmount, totalQuantity, uniqueCount, avgAmount:mc>0?totalAmount/mc:0, avgQuantity:mc>0?totalQuantity/mc:0, monthsCount:mc, trend, alerts };
  }, [filteredData, dateFilter, availableDates, activeTab, excludeCurrentMonth]);

  useEffect(() => { if (stats?.alerts) setNotifications(stats.alerts); }, [stats]);

  const chartData = useMemo(() => {
    if (activeTab==='summary'||activeTab==='overview') return null;
    const mm={};
    filteredData.forEach(d=>{ if(!d.date)return; mm[d.date]=mm[d.date]||{total:0,quantity:0,costKnownRev:0,costKnownCost:0}; mm[d.date].total+=d.total; mm[d.date].quantity+=d.quantity;
      if(activeTab==='sales'&&selectedProduct.length>0){ mm[d.date][d.description]=(mm[d.date][d.description]||0)+d.total; mm[d.date][`${d.description}_q`]=(mm[d.date][`${d.description}_q`]||0)+d.quantity; }
      if(activeTab==='sales') {
        const unitCost = costMap[d.sku]??costMap[d.description]??null;
        const currency = currencyMap[d.sku]??currencyMap[d.description]??null;
        if (unitCost!=null && (!currency||currency==='ILS')) {
          mm[d.date].costKnownRev += d.total;
          mm[d.date].costKnownCost += (d.quantity||0)*unitCost;
        }
      }
    });
    const monthly = Object.entries(mm).map(([name,v])=>({
      name, ...v, order:getDateVal(name),
      marginPct: v.costKnownRev>0 ? ((v.costKnownRev-v.costKnownCost)/v.costKnownRev*100) : null,
      ...(selectedProduct.length>0?selectedProduct.reduce((a,p)=>({...a,[p]:v[p]||0,[`${p}_q`]:v[`${p}_q`]||0}),{}):{})
    })).sort((a,b)=>a.order-b.order);
    const avgTotal = monthly.length ? monthly.reduce((s,m)=>s+m.total,0)/monthly.length : 0;
    const em={};
    const kf=activeTab==='sales'?'description':'supplier';
    filteredDataProducts.forEach(d=>{ const n=d[kf]; em[n]=em[n]||{total:0,quantity:0}; em[n].total+=d.total; em[n].quantity+=d.quantity; });
    const vk=(activeTab==='suppliers'||pieMetric==='total')?'total':'quantity';
    let pie=Object.entries(em).map(([name,v])=>({name,...v,value:v[vk]})).sort((a,b)=>b.value-a.value);
    if(!selectedProduct.length&&!selectedSupplier) pie=pie.slice(0,5);
    return { monthly, pie, avgTotal };
  }, [filteredData, filteredDataProducts, activeTab, selectedProduct, selectedSupplier, pieMetric, costMap, currencyMap]);

  // Main trend chart can show monthly or quarterly grouping (selected products
  // breakdown only really makes sense monthly, so quarterly falls back to the
  // simple total/quantity/margin view).
  const chartDisplayData = useMemo(() => {
    if (!chartData) return null;
    if (chartGranularity==='month' || (activeTab==='sales'&&selectedProduct.length>0)) return chartData.monthly;
    const qMap = {};
    chartData.monthly.forEach(m => {
      const parts = m.name.split('-');
      if (parts.length<2) return;
      const mNum = HebrewMonthsReverse[parts[0]];
      const year = parseInt(parts[1]) + 2000;
      if (!mNum || isNaN(year)) return;
      const q = Math.ceil(mNum/3);
      const key = year+'-Q'+q;
      if (!qMap[key]) qMap[key] = { name:key, total:0, quantity:0, costKnownRev:0, costKnownCost:0, order:year*10+q };
      qMap[key].total += m.total||0;
      qMap[key].quantity += m.quantity||0;
      qMap[key].costKnownRev += m.costKnownRev||0;
      qMap[key].costKnownCost += m.costKnownCost||0;
    });
    return Object.values(qMap).sort((a,b)=>a.order-b.order).map(q=>({
      ...q, marginPct: q.costKnownRev>0 ? ((q.costKnownRev-q.costKnownCost)/q.costKnownRev*100) : null,
    }));
  }, [chartData, chartGranularity, activeTab, selectedProduct]);

  const generateAI = async () => {
    setAiModalOpen(true); setAiLoading(true); setAiReport('');
    const prompt = activeTab==='summary'
      ? `נתח: הכנסות ${formatCurrency(summaryData?.totalIncome)}, הוצאות ${formatCurrency(summaryData?.totalExpenses)}, רווח ${formatCurrency(summaryData?.totalProfit)} (${summaryData?.profitMargin.toFixed(1)}%). תן 3 תובנות קצרות בעברית.`
      : `נתח ${activeTab==='sales'?'מכירות':'ספקים'}: סה"כ ${formatCurrency(stats?.totalAmount)}, מגמה: ${chartData?.monthly.map(m=>`${m.name}:${formatCurrency(m.total||m.sales)}`).join(', ')}. תן תובנות קצרות בעברית.`;
    try {
      const text = await callGemini(prompt, apiKey);
      setAiReport(text);
    } catch(e) {
      setAiReport('❌ ' + e.message + '\n\nבדוק שהמפתח תקין (⚙️ הגדרות) ושיש גישה לאינטרנט.');
    } finally { setAiLoading(false); }
  };

  // The data the assistant's tools read — built once and kept for 5 minutes (or until the invoice lines change)
  const loadAiData = useCallback(async () => {
    const c = aiDataRef.current;
    if (c && c.lines === procSalesLines && Date.now() - c.at < 5 * 60000) return c.D;
    const sets = {};
    for (const k of ['procPurchaseLines','procShipments','stockHistory','procPoMeta','procItemsExtra','dashboardSalesData']) { try { sets[k] = await idbGet(k); } catch { sets[k] = null; } }
    const app = readAppState(OVERVIEW_APP_KEYS);
    let detail = { products: [], orders: [], shipments: [] };
    try { detail = buildDigest({ app, sets: { ...sets, procSalesLines } }, { withDetail: true }).detail || detail; } catch (e) { console.error('ai data', e); }
    const D = { sales: procSalesLines, purchases: applyCardNames(sets.procPurchaseLines || [], app.procurementNames || {}, sets.procItemsExtra || {}),
      products: detail.products, orders: detail.orders, shipments: detail.shipments, today: new Date().toISOString().slice(0, 10), fetchPrices: (sku) => fetchItemPrices(sku, { source: 'ai' }) };
    aiDataRef.current = { D, lines: procSalesLines, at: Date.now() };
    return D;
  }, [procSalesLines]);

  const sendChat = useCallback(async (text) => {
    setChatMessages(p=>[...p,{role:'user',content:text}]); setChatThinking(true); setChatStatus('אוסף נתונים…');
    try {
      if (!apiKey) { setChatMessages(p=>[...p,{role:'assistant',content:'⚠️ לא הוגדר API Key. פתח ⚙️ הגדרות והכנס מפתח Gemini.'}]); return; }
      const D = await loadAiData();
      const dates = D.sales.map(l => l.d).filter(Boolean);
      const range = dates.length ? `${dates.reduce((a, d) => d < a ? d : a)} עד ${dates.reduce((a, d) => d > a ? d : a)}` : 'אין עדיין שורות חשבוניות — סנכרן מפריוריטי';
      // the conversation so far (text only — the model asks the tools again when it needs numbers)
      const history = chatMessages.slice(-8).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: String(m.content).slice(0, 2000) }] }));
      while (history.length && history[0].role !== 'user') history.shift();
      setChatStatus('חושב…');
      const { text: reply, steps } = await geminiChatWithTools({ apiKey, system: AI_SYSTEM_PROMPT(D.today, range), history, question: text,
        tools: aiToolDeclarations(), runTool: (name, args) => runAiTool(D, name, args), onStep: (label) => setChatStatus(label + '…') });
      setChatMessages(p=>[...p,{role:'assistant',content:reply,sources:steps}]);
    } catch(e) { setChatMessages(p=>[...p,{role:'assistant',content:'❌ '+e.message}]); }
    finally { setChatThinking(false); setChatStatus(''); }
  }, [apiKey, chatMessages, loadAiData]);


  // YoY comparison data — works for both "מכירות" and "רכש וספקים"
  const yoyData = useMemo(() => {
    if (!showYoY || (activeTab !== 'sales' && activeTab !== 'suppliers')) return null;
    const startVal = dateFilter.start ? getDateVal(dateFilter.start) : 0;
    const endVal   = dateFilter.end   ? getDateVal(dateFilter.end)   : 999999;
    const inR = d => { const v = getDateVal(d.date); return v >= startVal && v <= endVal; };
    const data = activeData.filter(inR);
    const yearMap = {};
    data.forEach(item => {
      if (!item.date) return;
      const [month, ys] = item.date.split('-');
      const year = parseInt(ys) + 2000;
      if (!yearMap[year]) yearMap[year] = {};
      yearMap[year][month] = (yearMap[year][month] || 0) + item.total;
    });
    const years = Object.keys(yearMap).map(Number).sort((a,b)=>b-a).slice(0,2);
    if (years.length < 2 || years[0] === years[1]) return null;
    const [curY, prevY] = years;
    const monthOrder = ['ינו','פבר','מרץ','אפר','מאי','יונ','יול','אוג','ספט','אוק','נוב','דצמ'];
    const rows = monthOrder.map(m => ({
      name: m,
      [curY]:  yearMap[curY]?.[m]  || 0,
      [prevY]: yearMap[prevY]?.[m] || 0,
    })).filter(d => d[curY] > 0 || d[prevY] > 0);
    return { rows, curY, prevY };
  }, [showYoY, activeTab, activeData, dateFilter]);

  // ─── Free period comparison — any two custom date ranges, side by side ───
  const freeCompareStats = useMemo(() => {
    if (!showFreeCompare || !periodA.start || !periodB.start) return null;
    const calc = (period) => {
      const startVal = getDateVal(period.start), endVal = getDateVal(period.end||period.start);
      const rows = activeData.filter(d => { const v=getDateVal(d.date); return v>=startVal && v<=endVal; });
      const revenue = rows.reduce((a,c)=>a+c.total,0);
      const qty = rows.reduce((a,c)=>a+c.quantity,0);
      const byName = {};
      const nameKey = activeTab==='sales' ? 'description' : 'supplier';
      rows.forEach(r => { const n=r[nameKey]; if(!n) return; byName[n]=(byName[n]||0)+r.total; });
      const top = Object.entries(byName).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name,total])=>({name,total}));
      return { revenue, qty, top, count: rows.length };
    };
    const a = calc(periodA), b = calc(periodB);
    const revDelta = b.revenue>0 ? ((a.revenue-b.revenue)/b.revenue*100) : (a.revenue>0?100:0);
    const qtyDelta = b.qty>0 ? ((a.qty-b.qty)/b.qty*100) : (a.qty>0?100:0);
    return { a, b, revDelta, qtyDelta };
  }, [showFreeCompare, periodA, periodB, activeData, activeTab]);

  // Quarterly analysis
  const quarterlyData = useMemo(() => {
    if (activeTab !== 'sales') return null;
    const startVal = dateFilter.start ? getDateVal(dateFilter.start) : 0;
    const endVal   = dateFilter.end   ? getDateVal(dateFilter.end)   : 999999;
    const inR = d => { const v=getDateVal(d.date); return v>=startVal && v<=endVal; };
    const data = salesData.filter(inR);
    if (!data.length) return null;
    const qMap = {};
    data.forEach(item => {
      const parts = (item.date||'').split('-');
      if (parts.length < 2) return;
      const mNum = HebrewMonthsReverse[parts[0]];
      const year = parseInt(parts[1]) + 2000;
      if (!mNum || isNaN(year)) return;
      const q = Math.ceil(mNum / 3);
      const key = year + '-Q' + q;
      qMap[key] = (qMap[key]||0) + item.total;
    });
    const years = [...new Set(Object.keys(qMap).map(k=>parseInt(k.split('-')[0])))].sort((a,b)=>b-a).slice(0,2);
    if (!years.length) return null;
    const [curY, prevY] = years;
    const rows = [1,2,3,4].map(q => ({
      name: 'Q'+q,
      [curY]:  qMap[curY+'-Q'+q]  || 0,
      [prevY]: qMap[prevY+'-Q'+q] || 0,
    })).filter(r => r[curY] > 0 || r[prevY] > 0);
    if (!rows.length) return null;
    const totals = { [curY]: rows.reduce((a,r)=>a+r[curY],0), [prevY]: rows.reduce((a,r)=>a+r[prevY],0) };
    const growth = totals[prevY] > 0 ? ((totals[curY]-totals[prevY])/totals[prevY]*100) : 0;
    return { rows, curY, prevY, totals, growth };
  }, [activeTab, salesData, dateFilter]);

  // ─── Aggregated "by product" view for the Sales tab ─────────────
  // Same revenue-Pareto ABC + coefficient-of-variation XYZ methodology used in
  // ProcurementPage, computed independently here over the currently filtered
  // sales rows — so this works even without ever opening "תכנון רכש".
  const productAggregates = useMemo(() => {
    if (activeTab !== 'sales') return [];
    const map = {};
    filteredDataProducts.forEach(row => {
      const key = row.sku||row.description; if (!key) return;
      if (!map[key]) map[key] = { sku:row.sku||'', name:row.description||key, monthlyData:{}, totalQty:0, totalRev:0 };
      map[key].totalQty += row.quantity||0;
      map[key].totalRev += row.total||0;
      if (row.date) map[key].monthlyData[row.date] = (map[key].monthlyData[row.date]||0)+(row.total||0);
    });
    const list = Object.values(map);
    const totalRev = list.reduce((a,c)=>a+c.totalRev,0);
    const sorted = [...list].sort((a,b)=>b.totalRev-a.totalRev);
    let cumulative = 0;
    sorted.forEach(p => {
      const pct = totalRev>0 ? (p.totalRev/totalRev)*100 : 0;
      cumulative += pct;
      p.revPct = pct;
      p.abc = cumulative<=80 ? 'A' : cumulative<=95 ? 'B' : 'C';
      const vals = Object.values(p.monthlyData);
      const months = Object.keys(p.monthlyData).sort((a,b)=>getDateVal(a)-getDateVal(b));
      const mean = vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : 0;
      const variance = vals.length>1 ? vals.reduce((s,v)=>s+Math.pow(v-mean,2),0)/vals.length : 0;
      const cv = mean>0 ? Math.sqrt(variance)/mean : 0;
      p.xyz = cv<=0.5 ? 'X' : cv<=1.0 ? 'Y' : 'Z';
      const recent = months.slice(-3).reduce((s,m)=>s+p.monthlyData[m],0);
      const prev   = months.slice(-6,-3).reduce((s,m)=>s+p.monthlyData[m],0);
      p.trend = prev>0 ? ((recent-prev)/prev*100) : (recent>0 ? 100 : 0);
      p.avgMonthly = months.length ? p.totalRev/months.length : 0;
      // Margin — cost in ₪ (or unspecified currency) is used as-is. Cost in
      // EUR/USD is converted with the manual exchange rate from Settings when
      // one is set; without a rate the product stays flagged instead of
      // silently mixing currencies into one ₪ margin.
      const unitCostRaw = costMap[p.sku]??costMap[p.name]??null;
      const currency = currencyMap[p.sku]??currencyMap[p.name]??null;
      const isForeign = currency && currency!=='ILS';
      const rate = !isForeign ? 1 : (exchangeRates?.[currency]>0 ? exchangeRates[currency] : null);
      const costUsable = unitCostRaw!=null && rate!=null;
      p.unitCost = costUsable ? unitCostRaw*rate : null;
      p.costConverted = costUsable && isForeign ? currency : null; // margin computed via manual rate
      p.costCurrencyBlocked = unitCostRaw!=null && !costUsable ? currency : null;
      p.margin = costUsable ? p.totalRev - p.totalQty*p.unitCost : null;
      p.marginPct = (costUsable && p.totalRev>0) ? (p.margin/p.totalRev*100) : null;
    });
    return sorted;
  }, [activeTab, filteredDataProducts, costMap, currencyMap, exchangeRates]);

  const [salesViewMode, setSalesViewMode] = useState('overview'); // 'overview' | 'transactions' | 'byProduct' | 'returns' | 'brands'
  const [openBrand, setOpenBrand] = useState(null);
  // Last 12 months vs the 12 before — for returns and brands
  // The window for brands / returns: the date filter's months; untouched (full range) = the last 12 months.
  // The comparison is the same window one year earlier.
  const yearWindow = useMemo(() => {
    const iso = (ms) => new Date(ms).toISOString().slice(0,10), today = iso(Date.now());
    const back = (d) => `${Number(d.slice(0,4))-1}${d.slice(4)}`;
    const keyIso = (k, end) => { const [m, y] = String(k||'').split('-'); const mi = HebrewMonthsReverse[m]; if (!mi || !y) return null; const yy = 2000 + Number(y);
      return end ? new Date(Date.UTC(yy, mi, 0)).toISOString().slice(0,10) : `${yy}-${String(mi).padStart(2,'0')}-01`; };
    const untouched = !dateFilter.start || !dateFilter.end || (availableDates.length && dateFilter.start === availableDates[0] && dateFilter.end === availableDates[availableDates.length-1]);
    let from = untouched ? iso(Date.now() - 364*DAY_MS) : keyIso(dateFilter.start, false);
    let to = untouched ? today : keyIso(dateFilter.end, true);
    if (!from || !to) { from = iso(Date.now() - 364*DAY_MS); to = today; }
    if (to > today) to = today;
    if (from > to) from = to;
    return { from, to, prevFrom: back(from), prevTo: back(to), untouched };
  }, [dateFilter, availableDates]);
  // supplier invoice lines — for how costs moved between the two periods (brands margin)
  const [brandPurchLines, setBrandPurchLines] = useState(null);
  useEffect(() => { if (salesViewMode==='brands' && brandPurchLines===null) idbGet('procPurchaseLines').then(v => setBrandPurchLines(Array.isArray(v) ? v : [])).catch(() => setBrandPurchLines([])); }, [salesViewMode, brandPurchLines]);
  const returnsData = useMemo(() => salesViewMode==='returns' ? returnsAnalysis(procSalesLines, { fromIso: yearWindow.from, toIso: yearWindow.to, prevFromIso: yearWindow.prevFrom, prevToIso: yearWindow.prevTo }) : null, [salesViewMode, procSalesLines, yearWindow]);
  const brandsData = useMemo(() => {
    if (salesViewMode!=='brands') return null;
    let stock = {}; try { stock = JSON.parse(localStorage.getItem('procurementStock')||'{}'); } catch { /* none */ }
    return brandsAnalysis(procSalesLines, { itemsExtra: itemsExtraApp, stock, fromIso: yearWindow.from, toIso: yearWindow.to, prevFromIso: yearWindow.prevFrom, prevToIso: yearWindow.prevTo, purchaseLines: brandPurchLines || [] });
  }, [salesViewMode, procSalesLines, itemsExtraApp, yearWindow, brandPurchLines]);
  const [brandFlag, setBrandFlag] = useState('');
  const [productAbcFilter, setProductAbcFilter] = useState('all'); // 'all'|'A'|'B'|'C'
  const [productSortConfig, setProductSortConfig] = useState({ key:'totalRev', direction:'desc' });
  const sortedProductAggregates = useMemo(() => {
    const base = productAbcFilter==='all' ? productAggregates : productAggregates.filter(p=>p.abc===productAbcFilter);
    return [...base].sort((a,b)=>{
      const va=a[productSortConfig.key], vb=b[productSortConfig.key];
      const aEmpty = va===null||va===undefined; const bEmpty = vb===null||vb===undefined;
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      if (typeof va==='string'||typeof vb==='string') {
        const cmp = String(va).localeCompare(String(vb),'he');
        return productSortConfig.direction==='asc' ? cmp : -cmp;
      }
      return productSortConfig.direction==='asc' ? (va<vb?-1:va>vb?1:0) : (va>vb?-1:va<vb?1:0);
    });
  }, [productAggregates, productSortConfig, productAbcFilter]);
  const [productPage, setProductPage] = useState(1);
  useEffect(() => setProductPage(1), [productAggregates, productAbcFilter]);
  const productTotalPages = Math.ceil(sortedProductAggregates.length / itemsPerPage) || 1;
  const paginatedProducts = useMemo(() => sortedProductAggregates.slice((productPage-1)*itemsPerPage, productPage*itemsPerPage), [sortedProductAggregates, productPage]);
  const requestProductSort = (key) => setProductSortConfig(p=>({ key, direction:p.key===key&&p.direction==='asc'?'desc':'asc' }));
  // Trend chart popup for the "by product" sales view — built from full salesData
  // (not the currently filtered rows), so the chart always shows up to 12 months
  // of real history regardless of whatever date range is active in the table.
  const [salesTrendHover, setSalesTrendHover] = useState(null); // {key, rect}
  useEffect(() => {
    if (!salesTrendHover) return;
    const close = () => setSalesTrendHover(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [salesTrendHover]);
  const getProductMonthlyRevenue = useCallback((p) => {
    const rows = salesData.filter(d => (p.sku && d.sku===p.sku) || (!p.sku && d.description===p.name));
    const byMonth = {};
    rows.forEach(d => { if (!d.date) return; byMonth[d.date]=(byMonth[d.date]||0)+(d.total||0); });
    const months = Object.keys(byMonth).sort((a,b)=>getDateVal(a)-getDateVal(b)).slice(-12);
    return months.map(m=>({ month:m, total:byMonth[m] }));
  }, [salesData]);
  const SalesTrendButton = (p) => {
    const trendCls = !p.trend?(isDarkMode?'text-slate-500':'text-slate-400'):p.trend>0?'text-emerald-500':'text-red-500';
    const isOpen = salesTrendHover?.key===(p.sku||p.name);
    return (
      <span className="relative inline-block" style={{lineHeight:0}}>
        <button
          onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();const k=p.sku||p.name;setSalesTrendHover(prev=>prev?.key===k?null:{key:k,rect:r});}}
          className={`flex items-center gap-1 text-xs font-bold whitespace-nowrap rounded px-1 -mx-1 transition-opacity ${trendCls} ${isOpen?'opacity-100 underline':'hover:opacity-70'}`}
          title="לחץ לגרף מגמה">
          {p.trend>5?<ArrowUpRight className="w-3.5 h-3.5"/>:p.trend<-5?<ArrowDownRight className="w-3.5 h-3.5"/>:<Minus className="w-3.5 h-3.5"/>}
          {p.trend?`${Math.abs(p.trend).toFixed(0)}%`:'—'}
        </button>
        {isOpen && (() => {
          const series = getProductMonthlyRevenue(p);
          const avg = series.length ? series.reduce((s,d)=>s+d.total,0)/series.length : 0;
          return (
          <div className={`rounded-2xl border shadow-2xl text-right ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}
            onClick={e=>e.stopPropagation()}
            style={{
              position:'fixed', zIndex:9999, width: Math.min(440, window.innerWidth-16), padding:'16px', lineHeight:'normal',
              ...(salesTrendHover?.rect ? {
                ...(salesTrendHover.rect.top > 350
                  ? { bottom: window.innerHeight - salesTrendHover.rect.top + 8 }
                  : { top: salesTrendHover.rect.bottom + 8 }),
                ...(()=>{
                  const popupW = Math.min(440, window.innerWidth - 16);
                  const wantedRight = window.innerWidth - salesTrendHover.rect.right + 8;
                  const right = Math.max(8, Math.min(wantedRight, window.innerWidth - popupW - 8));
                  return { right };
                })(),
              } : { top:100, right:8 })
            }}>
            <div className="flex items-center justify-between mb-2 gap-3">
              <p className={`text-sm font-bold shrink-0 ${isDarkMode?'text-white':'text-slate-800'}`}>📈 גרף הכנסה — 12 חודשים</p>
              <button onClick={e=>{e.stopPropagation();setSalesTrendHover(null);}}
                className={`shrink-0 p-1 rounded-full transition-colors ${isDarkMode?'hover:bg-slate-700 text-slate-400 hover:text-white':'hover:bg-slate-100 text-slate-400 hover:text-slate-700'}`}>
                <X className="w-4 h-4"/>
              </button>
            </div>
            <p className={`text-xs truncate mb-3 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{p.name}</p>
            {!series.length ? (
              <p className={`text-xs py-8 text-center ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין מספיק נתונים להצגת גרף</p>
            ) : (
              <>
                <div style={{width: Math.min(408, window.innerWidth-48), height:200}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={series} margin={{top:5,right:5,bottom:0,left:-15}}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode?'#334155':'#e2e8f0'} vertical={false}/>
                      <XAxis dataKey="month" tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false}/>
                      <YAxis tick={{fontSize:10, fill:isDarkMode?'#94a3b8':'#64748b'}} axisLine={false} tickLine={false} width={32} tickFormatter={v=>`${(v/1000).toFixed(0)}k`}/>
                      <RechartsTooltip
                        content={({active, payload, label}) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload;
                          if (!row) return null;
                          const diff = avg>0 ? Math.round((row.total/avg - 1)*100) : null;
                          return (
                            <div style={{background:isDarkMode?'#1e293b':'#fff', border:`1px solid ${isDarkMode?'#334155':'#e2e8f0'}`, borderRadius:8, fontSize:12, padding:'8px 10px', direction:'rtl'}}>
                              <p style={{color:isDarkMode?'#e2e8f0':'#1e293b', fontWeight:'bold', marginBottom:4}}>{label}</p>
                              <p style={{color:isDarkMode?'#cbd5e1':'#334155'}}>{formatCurrency(row.total)}</p>
                              {diff!=null && <p style={{color: diff>=0?'#10b981':'#ef4444', fontSize:11, marginTop:2}}>{diff>=0?'+':''}{diff}% מהממוצע ({formatShort(avg)})</p>}
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="total" name="הכנסה" radius={[4,4,0,0]}>
                        {series.map((d,i)=>(
                          <Cell key={i} fill={d.total >= avg ? '#10b981' : (isDarkMode?'#475569':'#cbd5e1')}/>
                        ))}
                      </Bar>
                      {avg>0 && <Line type="monotone" dataKey={()=>avg} stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="4 3" dot={false} activeDot={false} name="ממוצע" isAnimationActive={false}/>}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className={`flex items-center justify-between mt-2 text-[11px] ${isDarkMode?'text-slate-400':'text-slate-500'}`}>
                  <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-sm" style={{background:'#10b981'}}/>מעל הממוצע</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-4 border-t border-dashed" style={{borderColor:'#3b82f6'}}/>ממוצע ({formatShort(avg)})</span>
                </div>
              </>
            )}
          </div>
          );
        })()}
      </span>
    );
  };
  const hasAnyMargin = productAggregates.some(p=>p.margin!=null);
  const productAbcCounts = useMemo(() => ({
    A: productAggregates.filter(p=>p.abc==='A').length,
    B: productAggregates.filter(p=>p.abc==='B').length,
    C: productAggregates.filter(p=>p.abc==='C').length,
  }), [productAggregates]);
  const hasBlockedCurrency = productAggregates.some(p=>p.costCurrencyBlocked);

  const requestSort = (key) => setSortConfig(p=>({ key, direction:p.key===key&&p.direction==='asc'?'desc':'asc' }));
  const appSort = useTableSort();

  // ══ Sales: returns & credits (last 12 months) ══
  const periodLabel = yearWindow.untouched ? '12 חודשים אחרונים' : `${isoToMonthKey(yearWindow.from)} – ${isoToMonthKey(yearWindow.to)}`;
  const renderReturns = (r) => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`;
    const head = `text-[11px] font-semibold sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`;
    const rowCls = isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50';
    const pctOf = (a, b) => b > 0 ? a / b * 100 : 0;
    const rate = pctOf(r.goods + r.money, r.sold), prevRate = pctOf(r.prevGoods + r.prevMoney, r.prevSold);
    const flagged = (p) => p.rate != null && p.rate >= 5 && p.retQ >= 3;
    const prods = appSort.sortRows('ret-prod', r.products);
    const custs = appSort.sortRows('ret-cust', r.customers);
    const invs = appSort.sortRows('ret-inv', r.invoices.slice(0, 300));
    const { sortTh } = appSort;
    const th = (id, k, l, d) => sortTh(id, k, l, { className:'px-4 py-2.5', firstDir: d||'asc' });
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['החזרות סחורה', formatShort(r.goods), `${pctOf(r.goods, r.sold).toFixed(1)}% מהמכירות`],
            ['זיכויים כספיים', formatShort(r.money), 'הנחות בדיעבד ותיקוני מחיר'],
            ['סה״כ זיכויים', `${rate.toFixed(1)}%`, r.prevSold ? `שנה קודמת: ${prevRate.toFixed(1)}%` : periodLabel],
            ['מוצרים עם אחוז החזרה גבוה', String(r.products.filter(flagged).length), '5% ומעלה, לפחות 3 יח׳'],
          ].map(([l, v, sub]) => (
            <div key={l} className={`${box} p-4`}><p className={`text-xs ${muted}`}>{l}</p><p className={`text-2xl font-bold mt-1 ${strong}`}>{v}</p><p className={`text-xs mt-0.5 ${muted}`}>{sub}</p></div>
          ))}
        </div>
        {r.months.length>1 && (
          <div className={`${box} p-5`}>
            <p className={`text-sm font-bold mb-3 ${strong}`}>זיכויים לפי חודש</p>
            <div style={{height:180}} dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={r.months.map(x => ({ ...x, label: isoToMonthKey(x.m + '-01') }))} margin={{top:4,right:8,left:0,bottom:0}}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#E2E8F0'}/>
                  <XAxis dataKey="label" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}} tickFormatter={v=>formatShort(v)}/>
                  <RechartsTooltip formatter={(v,n)=>[formatShort(v), n==='goods'?'החזרת סחורה':'זיכוי כספי']}/>
                  <Bar dataKey="goods" stackId="a" fill="#C8322B" isAnimationActive={false}/>
                  <Bar dataKey="money" stackId="a" fill="#D9822B" isAnimationActive={false}/>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
        <div className={box}>
          <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}><h3 className={`font-bold text-sm ${strong}`}>מוצרים שחוזרים</h3><p className={`text-[11px] mt-0.5 ${muted}`}>אדום = 5% ומעלה מהכמות חזרה (לפחות 3 יח׳) — כדאי לבדוק איכות</p></div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[760px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={head}><tr>{th('ret-prod','n','מוצר')}{th('ret-prod','soldQ','נמכרו','desc')}{th('ret-prod','retQ','חזרו','desc')}{th('ret-prod','rate','אחוז החזרה','desc')}{th('ret-prod','retV','שווי','desc')}{th('ret-prod','topCust','לקוח מחזיר עיקרי')}</tr></thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {prods.slice(0,300).map(p => (
                  <tr key={p.k} className={rowCls}>
                    <td className="px-4 py-2.5"><p className={`font-medium truncate max-w-[260px] ${strong}`} title={p.n}>{p.n}</p><p className={`text-[11px] font-mono ${muted}`}><SkuLink sku={p.k}/></p></td>
                    <td className="px-4 py-2.5 tabular-nums">{p.soldQ.toLocaleString()}</td>
                    <td className="px-4 py-2.5 tabular-nums font-semibold">{p.retQ.toLocaleString()}</td>
                    <td className={`px-4 py-2.5 tabular-nums font-bold ${flagged(p)?'text-red-500':''}`}>{p.rate!=null ? `${p.rate.toFixed(1)}%` : '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums">{formatShort(p.retV)}</td>
                    <td className="px-4 py-2.5 text-xs truncate max-w-[200px]" title={p.topCust}>{p.topCust}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className={box}>
            <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}><h3 className={`font-bold text-sm ${strong}`}>לקוחות</h3></div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={head}><tr>{th('ret-cust','c','לקוח')}{th('ret-cust','goodsV','החזרות','desc')}{th('ret-cust','moneyV','זיכוי כספי','desc')}{th('ret-cust','share','מהקניות','desc')}{th('ret-cust','n','חשבוניות','desc')}</tr></thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {custs.slice(0,200).map(c => (
                    <tr key={c.c} className={rowCls}>
                      <td className={`px-4 py-2.5 font-medium truncate max-w-[220px] ${strong}`} title={c.c}>{c.c}</td>
                      <td className="px-4 py-2.5 tabular-nums">{c.goodsV ? formatShort(c.goodsV) : ''}</td>
                      <td className="px-4 py-2.5 tabular-nums">{c.moneyV ? formatShort(c.moneyV) : ''}</td>
                      <td className="px-4 py-2.5 tabular-nums">{c.share!=null ? `${c.share.toFixed(1)}%` : '—'}</td>
                      <td className="px-4 py-2.5 tabular-nums">{c.n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className={box}>
            <div className={`px-5 py-3 border-b ${isDarkMode?'border-slate-700':'border-slate-100'}`}><h3 className={`font-bold text-sm ${strong}`}>חשבוניות זיכוי</h3></div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                <thead className={head}><tr>{th('ret-inv','d','תאריך','desc')}{th('ret-inv','c','לקוח')}{th('ret-inv','kind','סוג')}{th('ret-inv','total','סכום','desc')}</tr></thead>
                <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                  {invs.map(i => (
                    <tr key={i.inv} className={rowCls} title={i.items.map(x => `${x.q} × ${x.n}${lineNote(x) ? ` (${lineNote(x)})` : ''}`).join('\n')}>
                      <td className="px-4 py-2.5 text-xs tabular-nums whitespace-nowrap">{isoToDisplay(i.d)}<p className={`font-mono text-[10px] ${muted}`}>{i.inv}</p></td>
                      <td className={`px-4 py-2.5 text-xs truncate max-w-[180px] ${strong}`} title={i.c}>{i.c}</td>
                      <td className="px-4 py-2.5 text-xs">{{goods:`החזרה (${i.items.length} שורות)`, money:'זיכוי כספי', both:'החזרה + זיכוי'}[i.kind]}</td>
                      <td className="px-4 py-2.5 text-xs tabular-nums font-semibold">{formatShort(i.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <p className={`text-xs ${muted}`}>{periodLabel} ({isoToDisplay(yearWindow.from)}–{isoToDisplay(yearWindow.to)}) מול אותה תקופה שנה קודמת — לפי טווח התאריכים בסינון. מחשבוניות Priority. חשבוניות מבוטלות וחשבוניות הזיכוי שמבטלות אותן לא נכללות.</p>
      </div>
    );
  };

  // ══ Sales: brands (product families) ══
  const renderBrands = (list) => {
    const muted = isDarkMode?'text-slate-400':'text-slate-500';
    const strong = isDarkMode?'text-slate-100':'text-slate-800';
    const box = `rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200/80'}`;
    const head = `text-[11px] font-semibold sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`;
    const th = (k, l, d, title) => appSort.sortTh('brands', k, l, { className:'px-3 py-2.5', firstDir: d||'asc', title });
    const FLAGS = {
      excess: { label:'מלאי עודף', cls: isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-700', why:'מספיק ליותר מ-12 חודשים והמכירות יורדות — מועמד למבצע או לעצירת הזמנות' },
      margin: { label:'רווח נשחק', cls: isDarkMode?'bg-red-500/15 text-red-300':'bg-red-50 text-red-700', why:'הרווח הגולמי ירד ביותר מ-3 נקודות מול התקופה הקודמת — אולי הספק העלה מחיר והמחיר ללקוחות לא עודכן' },
      short: { label:'צומח, מלאי נמוך', cls: isDarkMode?'bg-blue-500/15 text-blue-300':'bg-blue-50 text-blue-700', why:'המכירות עלו ביותר מ-20% והמלאי מספיק לפחות מחודשיים — סיכון לחוסר' },
    };
    const flagCounts = Object.fromEntries(Object.keys(FLAGS).map(k => [k, list.filter(f => f.flags.includes(k)).length]));
    const okCount = list.filter(f => !f.flags.length).length;
    const shown = brandFlag==='ok' ? list.filter(f => !f.flags.length) : brandFlag ? list.filter(f => f.flags.includes(brandFlag)) : list;
    const rows = appSort.sortRows('brands', shown);
    const total = list.reduce((a,f) => a + f.v, 0), prevTotal = list.reduce((a,f) => a + f.prevV, 0);
    const prevOk = list.some(f => f.change != null || f.delta != null);
    const general = list.filter(f => /ללא משפחה|כללית/.test(f.name)).reduce((a,f) => a + f.v, 0);
    const pct = (v) => v==null ? <span className={muted}>—</span> : <span className={`font-semibold ${v>0?'text-emerald-500':v<0?'text-red-500':''}`} dir="ltr">{v>0?'+':''}{v.toFixed(0)}%</span>;
    const money = (v) => v==null ? <span className={muted}>—</span> : <span className={`font-semibold ${v>0?'text-emerald-500':v<0?'text-red-500':''}`} dir="ltr">{v>0?'+':v<0?'−':''}{formatShort(Math.abs(v))}</span>;
    const spark = (ms) => { const v = ms.map(x => x.v); if (v.length < 3) return null; const max = Math.max(...v) || 1, W = 64, H = 18;
      const pts = v.map((x, i) => `${(W - i / (v.length - 1) * W).toFixed(1)},${(H - 2 - x / max * (H - 4)).toFixed(1)}`).join(' ');
      return <svg width={W} height={H} aria-hidden="true"><polyline points={pts} fill="none" stroke="#2563eb" strokeWidth="1.5" strokeLinejoin="round"/></svg>; };
    const chipBtn = (k, label, n, cls) => (
      <button key={k||'all'} type="button" aria-pressed={brandFlag===k} onClick={()=>setBrandFlag(k)}
        className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${brandFlag===k ? 'bg-slate-900 text-white border-slate-900' : (isDarkMode?'border-slate-600 text-slate-300':'border-slate-200 text-slate-600 bg-white')}`}>
        {cls && <span className={`inline-block w-1.5 h-1.5 rounded-full ml-1.5 align-middle ${cls}`}/>}{label} <span className="opacity-70 tabular-nums">{n}</span>
      </button>
    );
    return (
      <div className="space-y-4">
        {!Object.keys(itemsExtraApp).length && <p className={`text-sm ${muted}`}>משפחות המוצר מגיעות מכרטיס הפריט ב-Priority — יופיעו אחרי הסנכרון הבא.</p>}
        <div className={box}>
          <div className={`px-4 py-3 border-b space-y-2 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className={`font-bold text-[15px] ${strong}`}>מותגים / משפחות מוצר</h3>
              <span className={`text-xs ${muted}`}>{periodLabel} מול {isoToMonthKey(yearWindow.prevFrom)} – {isoToMonthKey(yearWindow.prevTo)} · לפי טווח התאריכים בסינון</span>
              <span className={`text-xs mr-auto ${muted}`}>סה״כ <b className={strong}>{formatShort(total)}</b>{prevOk && prevTotal>0 ? <> · {pct((total/prevTotal-1)*100)} ({money(total-prevTotal)})</> : null}</span>
            </div>
            {!prevOk && list.length>0 && <p className={`text-xs ${isDarkMode?'text-amber-300':'text-amber-700'}`}>אין נתוני מכירות לכל התקופה הקודמת, אז ההשוואה לא מוצגת (כדי לא להציג אחוז מנופח).</p>}
            <div className="flex flex-wrap gap-1.5">
              {chipBtn('', 'הכל', list.length)}
              {Object.entries(FLAGS).filter(([k]) => flagCounts[k]).map(([k, f]) => chipBtn(k, f.label, flagCounts[k], k==='excess'?'bg-orange-500':k==='margin'?'bg-red-500':'bg-blue-500'))}
              {okCount < list.length && chipBtn('ok', 'תקין', okCount, 'bg-emerald-500')}
            </div>
          </div>
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className={`w-full text-sm text-right min-w-[1100px] ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
              <thead className={head}><tr>{th('name','משפחה')}<th className="px-3 py-2.5">מגמה</th>{th('v','מכירות','desc')}{th('delta','שינוי ב-₪','desc','כמה שקלים יותר / פחות מהתקופה המקבילה')}{th('change','שינוי %','desc')}{th('margin','רווח גולמי','desc')}{th('marginDelta','שינוי ברווח','asc','בנקודות אחוז מול התקופה הקודמת')}{th('skus','פריטים','desc')}{th('customers','לקוחות','desc')}{th('stockV','מלאי (עלות)','desc')}{th('coverMonths','מספיק ל-','desc')}<th className="px-3 py-2.5">שים לב</th></tr></thead>
              <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                {rows.map(f => (
                  <React.Fragment key={f.name}>
                    <tr onClick={()=>setOpenBrand(openBrand===f.name?null:f.name)} className={`cursor-pointer ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50'} ${openBrand===f.name?(isDarkMode?'bg-slate-700/40':'bg-blue-50/50'):''}`}>
                      <td className={`px-3 py-2.5 font-semibold ${strong}`}><ChevronDown className={`w-3.5 h-3.5 inline ml-1 transition-transform ${openBrand===f.name?'rotate-180':''}`}/>{f.name}</td>
                      <td className="px-3 py-2.5">{spark(f.months)}</td>
                      <td className="px-3 py-2.5 tabular-nums font-bold whitespace-nowrap cursor-help" title={`מכירות ${f.name} ב${periodLabel}, לפני מע״מ: ${formatCurrency(f.v)}${f.prevV ? ` · בתקופה המקבילה: ${formatCurrency(f.prevV)}` : ''}`}>{formatShort(f.v)} <span className={`text-xs font-normal ${muted}`}>{total?`${(f.v/total*100).toFixed(1)}%`:''}</span></td>
                      <td className="px-3 py-2.5 tabular-nums cursor-help" title={f.delta==null ? 'אין נתונים לתקופה הקודמת' : `${formatCurrency(f.v)} עכשיו מול ${formatCurrency(f.prevV)} בתקופה המקבילה`}>{money(f.delta)}</td>
                      <td className="px-3 py-2.5 tabular-nums">{pct(f.change)}</td>
                      <td className="px-3 py-2.5 tabular-nums" title={`מבוסס על ${Math.round(f.marginCoverage)}% מהמכירות שיש להן עלות ממוצעת`}>{f.margin!=null ? `${f.margin.toFixed(0)}%` : '—'}{f.margin!=null && f.marginCoverage<80 ? <span className={`text-[10px] ${muted}`}> ({Math.round(f.marginCoverage)}% עם עלות)</span> : null}</td>
                      <td className="px-3 py-2.5 tabular-nums" title={f.prevMargin!=null ? `בתקופה הקודמת: ${f.prevMargin.toFixed(1)}% (העלות אז מוערכת לפי שינוי מחיר הספק בחשבוניות)` : ''}>{f.marginDelta==null ? <span className={muted}>—</span> : <span className={`font-semibold ${f.marginDelta < -3 ? 'text-red-500' : f.marginDelta > 3 ? 'text-emerald-500' : ''}`} dir="ltr">{f.marginDelta>0?'+':''}{f.marginDelta.toFixed(1)} נק׳</span>}</td>
                      <td className="px-3 py-2.5 tabular-nums cursor-help" title="כמה מק״טים שונים של המותג נמכרו בתקופה">{f.skus}</td>
                      <td className="px-3 py-2.5 tabular-nums cursor-help" title="לכמה לקוחות שונים נמכר המותג בתקופה">{f.customers}</td>
                      <td className="px-3 py-2.5 tabular-nums cursor-help" title="שווי המלאי של המותג היום, לפי העלות הממוצעת בכרטיס הפריט">{f.stockV ? formatShort(f.stockV) : ''}</td>
                      <td className="px-3 py-2.5 tabular-nums cursor-help" title="לכמה חודשים המלאי הנוכחי מספיק, בקצב המכירות של התקופה שנבחרה">{f.coverMonths!=null ? `${f.coverMonths.toFixed(1)} ח׳` : '—'}</td>
                      <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">{f.flags.length ? f.flags.map(k => <span key={k} title={FLAGS[k].why} className={`text-[11px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${FLAGS[k].cls}`}>{FLAGS[k].label}</span>) : <span className={`text-[11px] ${isDarkMode?'text-emerald-300':'text-emerald-700'}`}>תקין</span>}</div></td>
                    </tr>
                    {openBrand===f.name && (
                      <tr><td colSpan={12} className={`px-4 py-4 ${isDarkMode?'bg-slate-900/40':'bg-slate-50'}`}>
                        {f.flags.length>0 && <ul className="mb-3 space-y-1">{f.flags.map(k => <li key={k} className="text-xs"><span className={`font-bold px-1.5 py-0.5 rounded ${FLAGS[k].cls}`}>{FLAGS[k].label}</span> <span className={muted}>{FLAGS[k].why}</span></li>)}</ul>}
                        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
                          <div className="xl:col-span-1" style={{height:160}} dir="ltr">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={f.months.map(x => ({ ...x, label: isoToMonthKey(x.m + '-01') }))} margin={{top:4,right:4,left:0,bottom:0}}>
                                <XAxis dataKey="label" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}} tickFormatter={v=>formatShort(v)}/>
                                <RechartsTooltip formatter={(v)=>[formatShort(v),'מכירות']}/>
                                <Bar dataKey="v" fill="#2563eb" isAnimationActive={false}/>
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                          <div>
                            <p className={`text-xs font-bold mb-1.5 ${strong}`}>מוצרים מובילים</p>
                            {f.topProducts.map(p => <div key={p.k} className="flex justify-between gap-2 text-xs py-0.5"><span className="truncate" title={`${p.n} · ${p.k}`}>{p.n}</span><b className="tabular-nums shrink-0 cursor-help" title={`מכירות המוצר ב${periodLabel}, לפני מע״מ: ${formatCurrency(p.v)} · ${Math.round(p.q).toLocaleString()} יח׳${p.q>0 ? ` · ממוצע ${formatCurrency(p.v/p.q)} ליח׳` : ''} · ${f.v ? (p.v/f.v*100).toFixed(0) : 0}% ממכירות ${f.name}`}>{formatShort(p.v)}</b></div>)}
                          </div>
                          <div>
                            <p className={`text-xs font-bold mb-1.5 ${strong}`}>לקוחות מובילים</p>
                            {f.topCustomers.map(c => <div key={c.c} className="flex justify-between gap-2 text-xs py-0.5"><span className="truncate" title={c.c}>{c.c}</span><b className="tabular-nums shrink-0 cursor-help" title={`${c.c} קנה מוצרי ${f.name} ב${periodLabel} ב-${formatCurrency(c.v)} לפני מע״מ · ${f.v ? (c.v/f.v*100).toFixed(0) : 0}% ממכירות המותג`}>{formatShort(c.v)}</b></div>)}
                          </div>
                          <div>
                            <p className={`text-xs font-bold mb-1.5 ${strong}`}>הפסיקו לקנות את המותג{f.stoppedCount ? ` (${f.stoppedCount})` : ''}</p>
                            <p className={`text-[11px] mb-1 ${muted}`}>קנו בתקופה הקודמת, לא קנו בתקופה הזו · הסכום = כמה קנו אז</p>
                            {!prevOk ? <p className={`text-xs ${muted}`}>אין נתונים לתקופה הקודמת.</p> : f.stoppedCustomers.length ? f.stoppedCustomers.map(c => <div key={c.c} className="flex justify-between gap-2 text-xs py-0.5"><span className="truncate" title={c.c}>{c.c}</span><b className="tabular-nums shrink-0 cursor-help" title={`${c.c} קנה מוצרי ${f.name} ב-${formatCurrency(c.v)} ב${isoToMonthKey(yearWindow.prevFrom)} – ${isoToMonthKey(yearWindow.prevTo)}, ובתקופה הנוכחית לא קנה מהמותג בכלל`}>{formatShort(c.v)}</b></div>) : <p className={`text-xs ${muted}`}>אין — כל הלקוחות ממשיכים לקנות 👍</p>}
                          </div>
                        </div>
                      </td></tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className={`text-xs ${muted}`}>{general>0 ? `${Math.round(general/total*100)}% מהמכירות במשפחות כלליות / ללא משפחה — שווה לסווג ב-Priority. ` : ''}רווח גולמי לפי העלות הממוצעת בכרטיס הפריט; העלות בתקופה הקודמת מוערכת לפי שינוי מחיר הספק בחשבוניות הרכש. "מספיק ל-" = שווי המלאי חלקי עלות המכירות החודשית בתקופה שנבחרה.</p>
      </div>
    );
  };

  const navItems = [
    { id:'overview', label:'סקירה כללית', icon:Home, color:'text-sky-400', group:'' },
    { id:'sales', label:'מכירות', icon:TrendingUp, color:'text-blue-400', group:'מכירות ולקוחות' },
    { id:'customers', label:'לקוחות', icon:User, color:'text-pink-400', group:'מכירות ולקוחות' },
    // "רכש וספקים" and "תכנון רכש" are one screen now; the old spend analytics stay reachable from "מחירי רכש".
    { id:'products', label:'מוצרים', icon:Package, color:'text-cyan-400', group:'רכש ומלאי' },
    { id:'hygiene', label:'ניקיון נתונים', icon:Sparkles, color:'text-amber-300', group:'רכש ומלאי' },
    { id:'procurement', label:'רכש', icon:ShoppingCart, color:'text-orange-400', group:'רכש ומלאי' },
    { id:'warehouses', label:'מחסנים', icon:Warehouse, color:'text-amber-400', group:'רכש ומלאי' },
    { id:'stockcount', label:'ספירת מלאי', icon:ClipboardList, color:'text-emerald-400', group:'רכש ומלאי' },
    { id:'yearcount', label:'ספירה שנתית', icon:ClipboardCheck, color:'text-emerald-500', group:'רכש ומלאי' },
    { id:'summary', label:'רווח והפסד', icon:BarChart3, color:'text-violet-400', group:'כספים ומפעל' },
    { id:'clothing', label:'ביגוד עובדים', icon:Shirt, color:'text-teal-400', group:'כספים ומפעל' },
  ].filter(n => full || allowedTabs.includes(n.id) || ((n.id === 'products' || n.id === 'hygiene') && allowedTabs.includes('procurement')));

  if (!idbReady) {
    return (
      <div className={`flex items-center justify-center min-h-screen ${isDarkMode?'bg-slate-950':'bg-slate-50'}`} dir="rtl">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className={`w-8 h-8 animate-spin ${isDarkMode?'text-blue-400':'text-blue-600'}`}/>
          <p className={`text-sm ${isDarkMode?'text-slate-400':'text-slate-500'}`}>טוען נתונים...</p>
        </div>
      </div>
    );
  }

  return (
    <ProductCardCtx.Provider value={cardCtx}>
    <div className={`flex min-h-screen font-sans transition-colors duration-300 ${isDarkMode?'bg-slate-950 text-slate-100':'bg-slate-50 text-slate-800'}`} dir="rtl">
      <SettingsModal isOpen={settingsOpen} onClose={()=>setSettingsOpen(false)} apiKey={apiKey} onSave={setApiKey} isDarkMode={isDarkMode} exchangeRates={exchangeRates} onSaveRates={setExchangeRates} legacyFiles={renderLegacyFiles()}/>
      <AIModal isOpen={aiModalOpen} onClose={()=>setAiModalOpen(false)} loading={aiLoading} report={aiReport} isDarkMode={isDarkMode}/>

      {/* Undo toast — appears after clearing a dataset, active for 10s */}
      {undoToast && (
        <div className={`fixed bottom-6 right-6 max-md:bottom-20 max-md:right-3 max-md:left-3 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border animate-in fade-in slide-in-from-bottom-2 duration-200 ${isDarkMode?'bg-slate-800 border-slate-700 text-slate-200':'bg-slate-900 border-slate-700 text-slate-100'}`}>
          <Trash2 className="w-4 h-4 text-red-400 shrink-0"/>
          <span className="text-sm">{undoToast.label}</span>
          <button onClick={undoToast.onUndo} className="text-sm font-bold text-blue-400 hover:text-blue-300 shrink-0">שחזר</button>
          <button onClick={()=>setUndoToast(null)} className="opacity-50 hover:opacity-100 shrink-0"><X className="w-3.5 h-3.5"/></button>
        </div>
      )}

      {/* FAB Chat */}
      <div className="fixed bottom-6 left-6 z-40">
        {full && !chatOpen && <button onClick={()=>setChatOpen(true)} aria-label="צ'אט AI" className="max-md:hidden bg-blue-600 hover:bg-blue-700 text-white p-4 rounded-full shadow-xl hover:scale-105 transition-all shadow-blue-500/30"><MessageSquare className="w-6 h-6"/></button>}
        <ChatWindow isOpen={chatOpen} onClose={()=>setChatOpen(false)} onSend={sendChat} messages={chatMessages} thinking={chatThinking} status={chatStatus} isDarkMode={isDarkMode}/>
      </div>

      {/* Phone search: the same global search, full width over the header */}
      {full && mobileSearchOpen && (
        <div className="md:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="חיפוש">
          <div className="absolute inset-0 bg-black/40" onClick={()=>setMobileSearchOpen(false)}/>
          <div className={`relative p-3 pt-[max(12px,env(safe-area-inset-top))] flex items-start gap-2 shadow-xl ${isDarkMode?'bg-slate-900':'bg-white'}`}>
            <div className="flex-1 min-w-0" data-global-search>
              <React.Suspense fallback={null}><GlobalSearch isDarkMode={isDarkMode} salesLines={procSalesLines} customers={priorityCustomers} idbGet={idbGet}
                onProduct={(sku)=>{ setMobileSearchOpen(false); openProductCard(sku); }} onCustomer={(id)=>{ setMobileSearchOpen(false); setCustCardId(id); }}
                onProc={(view, id)=>{ setMobileSearchOpen(false); if (view==='suppliers') jumpToVendor(id); else { setProcView(view); setActiveTab('procurement'); } }}/></React.Suspense>
            </div>
            <button type="button" onClick={()=>setMobileSearchOpen(false)} aria-label="סגור חיפוש" className={`p-2.5 rounded-xl ${isDarkMode?'text-slate-300 bg-slate-800':'text-slate-600 bg-slate-100'}`}><X className="w-4 h-4"/></button>
          </div>
        </div>
      )}

      {navEditOpen && <NavPinsEditor items={navItems} pins={navPins || (full ? ['overview','sales','customers','procurement', yearCountLive ? 'yearcount' : 'warehouses'] : navItems.slice(0,5).map(n=>n.id)).filter(id => navItems.some(n => n.id === id))}
        onSave={(v)=>{ setNavPins(v); setNavEditOpen(false); }} onReset={()=>{ setNavPins(null); setNavEditOpen(false); }} onClose={()=>setNavEditOpen(false)} isDarkMode={isDarkMode}/>}

      {/* Phone bottom navigation — the main screens one tap away; "עוד" opens the full menu */}
      <nav aria-label="ניווט ראשי" className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t flex items-stretch justify-around pb-[env(safe-area-inset-bottom)] ${isDarkMode?'bg-slate-900 border-slate-800':'bg-white border-slate-200'}`}>
        {(navPins ? navPins.filter(id => navItems.some(n => n.id === id)).map(id => [id, NAV_SHORT[id] || id]) : full ? [['overview','סקירה'],['sales','מכירות'],['customers','לקוחות'],['procurement','רכש'],yearCountLive ? ['yearcount','ספירה'] : ['warehouses','מחסנים']] : navItems.slice(0, 5).map(n => [n.id, NAV_SHORT[n.id] || n.label])).map(([id,short])=>{
          const item = navItems.find(n=>n.id===id); if (!item) return null; const on = activeTab===id;
          return (
            <button key={id} type="button" aria-current={on?'page':undefined} onClick={()=>{setActiveTab(id);resetFilters();setBackToOverview(false);}}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-semibold ${on?(isDarkMode?'text-white':'text-slate-900'):(isDarkMode?'text-slate-500':'text-slate-500')}`}>
              <item.icon className={`w-5 h-5 ${on?'text-blue-600':''}`}/>{short}
            </button>
          );
        })}
        <button type="button" onClick={()=>setIsMobileMenuOpen(true)} className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[11px] font-semibold ${activeTab==='summary'?(isDarkMode?'text-white':'text-slate-900'):'text-slate-500'}`}>
          <Menu className="w-5 h-5"/>עוד
        </button>
      </nav>

      {/* Mobile overlay */}
      {isMobileMenuOpen && <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={()=>setIsMobileMenuOpen(false)}/>}

      {/* Sidebar */}
      <div className={`flex-shrink-0 flex flex-col transition-all duration-300 border-l
        ${isSidebarCollapsed?'w-[68px]':'w-60'}
        ${isDarkMode?'bg-slate-900 border-slate-800':'bg-slate-900 border-slate-800'}
        max-md:fixed max-md:top-0 max-md:right-0 max-md:h-full max-md:z-40
        ${isMobileMenuOpen?'max-md:translate-x-0':'max-md:translate-x-full max-md:invisible'}
        max-md:!w-64 max-md:transition-transform`}>
        <div className="p-4 flex items-center justify-between border-b border-white/10 h-16">
          <div className={`flex items-center gap-2.5 ${isSidebarCollapsed?'justify-center w-full':''}`}>
            <div className="bg-blue-600 p-1.5 rounded-lg shrink-0"><LayoutDashboard className="w-4 h-4 text-white"/></div>
            {!isSidebarCollapsed && <span className="text-white font-bold tracking-tight text-lg">BizData <span className="text-blue-400 text-xs font-normal">PRO</span></span>}
          </div>
          {!isSidebarCollapsed && <button onClick={()=>setIsSidebarCollapsed(true)} className="max-md:hidden p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"><ChevronRight className="w-4 h-4"/></button>}
        </div>
        <nav className="flex-1 p-3 space-y-0.5 pt-4 overflow-y-auto">
          {isSidebarCollapsed && <button onClick={()=>setIsSidebarCollapsed(false)} className="w-full flex justify-center p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl mb-3"><ChevronLeft className="w-4 h-4"/></button>}
          {navItems.map((item, i)=>(
            <React.Fragment key={item.id}>
            {item.group && item.group !== navItems[i-1]?.group && (isSidebarCollapsed
              ? <div className="mx-3 my-2 border-t border-white/10" />
              : <p className="px-2.5 pt-4 pb-1 text-[10px] font-bold tracking-wider text-slate-500">{item.group}</p>)}
            <button onClick={()=>{setActiveTab(item.id);resetFilters();setIsMobileMenuOpen(false);setBackToOverview(false);}} aria-current={activeTab===item.id?'page':undefined} title={isSidebarCollapsed?item.label:undefined}
              className={`relative w-full flex items-center gap-3 px-2.5 py-2 rounded-lg transition-colors duration-150 ${isSidebarCollapsed?'justify-center':''} ${activeTab===item.id?'bg-white/10 text-white':'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
              {activeTab===item.id && <span className="absolute right-0 top-1.5 bottom-1.5 w-[3px] rounded-l bg-blue-400" />}
              <item.icon className={`w-[18px] h-[18px] shrink-0 ${activeTab===item.id?'text-blue-300':''}`}/>
              {!isSidebarCollapsed && <span className="text-sm font-medium">{item.label}</span>}
              {!isSidebarCollapsed && item.id==='customers' && full && (custAttention.follow+custAttention.until)>0 && <span title="ממתינים לטיפול: תאריכי חזרה וסימונים שהגיע זמנם" className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-white tabular-nums">{custAttention.follow+custAttention.until}</span>}
            </button>
            </React.Fragment>
          ))}
        </nav>
        <div className={`p-3 border-t border-white/10 space-y-2`}>
          <button type="button" onClick={()=>{ setNavEditOpen(true); setIsMobileMenuOpen(false); }}
            className="md:hidden w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/10 text-sm font-medium text-slate-300">
            <Settings className="w-5 h-5 text-slate-400 shrink-0"/>התאמת התפריט התחתון
          </button>
          {full && <button type="button" onClick={requestPrioritySync} title="סנכרון מ-Priority: סנכרון עכשיו או של חלק אחד, מצב, מכסת שורות והיסטוריה"
            className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-colors group hover:bg-white/10 ${isSidebarCollapsed?'justify-center':''}`}>
            {prioritySync.busy ? <Loader2 className="w-5 h-5 text-blue-400 shrink-0 animate-spin"/> : prioritySync.problem ? <AlertTriangle className="w-5 h-5 text-red-400 shrink-0"/> : <Activity className="w-5 h-5 text-emerald-400 shrink-0 group-hover:text-emerald-300"/>}
            {!isSidebarCollapsed && <span className="text-sm font-medium text-slate-300 group-hover:text-white text-right">מרכז הסנכרונים
              <span className={`block text-[11px] ${prioritySync.problem && !prioritySync.busy ? 'text-red-400' : 'text-slate-500'}`}>{prioritySync.busy ? 'מסנכרן…' : prioritySync.problem ? 'יש תקלה — לפרטים' : (prioritySync.lastOk || lastSyncAt) ? `לאחרונה ${new Date(prioritySync.lastOk || lastSyncAt).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}` : ''}</span></span>}
          </button>}
          {storageWarning && !isSidebarCollapsed && <div className="text-xs text-red-400 bg-red-400/10 px-3 py-2 rounded-lg flex items-center gap-2"><AlertTriangle className="w-3 h-3 shrink-0"/>אחסון מלא</div>}
          {!isSidebarCollapsed && typeof __BUILD_TIME__ !== 'undefined' && <p className="px-2.5 text-[10px] text-slate-600" title="אם התאריך כאן ישן — רענן את הדף (Ctrl+Shift+R)">גרסה {new Date(__BUILD_TIME__).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</p>}
        </div>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        {/* Header */}
        <header className={`px-3 sm:px-6 py-0 h-14 sm:h-16 flex items-center justify-between gap-2 border-b z-10 transition-colors ${isDarkMode?'bg-slate-900 border-slate-800':'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <button type="button" onClick={()=>setIsMobileMenuOpen(true)} aria-label="פתח תפריט"
              className={`md:hidden p-2 -mr-2 rounded-xl ${isDarkMode?'text-slate-200 hover:bg-slate-800':'text-slate-700 hover:bg-slate-100'}`}>
              <Menu className="w-6 h-6"/>
            </button>
            <div className="min-w-0 leading-tight">
              <h1 className={`text-lg font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>
                {navItems.find(n=>n.id===activeTab)?.label}
              </h1>
              {full && dataAsOf && !['yearcount','stockcount','clothing'].includes(activeTab) && (
                <p className={`text-[11px] ${isDarkMode?'text-slate-500':'text-slate-400'}`} title="החשבונית האחרונה שנמשכה מפריוריטי">נתונים עד {dataAsOf}</p>
              )}
            </div>
            {activeTab!=='overview'&&activeTab!=='summary'&&activeFileNames.length>0 && (
              <div className="flex items-center gap-1.5">
                {activeFileNames.slice(0,2).map((n,i)=>(
                  <span key={i} className={`px-2 py-0.5 rounded-md text-[10px] border flex items-center gap-1 ${isDarkMode?'bg-slate-800 border-slate-700 text-slate-400':'bg-slate-100 border-slate-200 text-slate-500'}`}>
                    <FileSpreadsheet className="w-2.5 h-2.5 text-emerald-500"/>{n.slice(0,12)}{n.length>12?'…':''}
                  </span>
                ))}
                {activeFileNames.length>2 && <span className={`text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}>+{activeFileNames.length-2}</span>}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* Global search — across products (sales) and suppliers */}
            {full && <div className="hidden md:block w-80 lg:w-96" data-global-search>
              <React.Suspense fallback={null}><GlobalSearch isDarkMode={isDarkMode} salesLines={procSalesLines} customers={priorityCustomers} idbGet={idbGet}
                onProduct={(sku)=>openProductCard(sku)} onCustomer={setCustCardId}
                onProc={(view, id)=>{ if (view==='suppliers') jumpToVendor(id); else { setProcView(view); setActiveTab('procurement'); } }}/></React.Suspense>
            </div>}
            {/* Phone: search opens over the header */}
            {full && <button type="button" onClick={()=>setMobileSearchOpen(true)} aria-label="חיפוש מוצר, לקוח או ספק"
              className={`md:hidden p-2.5 rounded-xl ${isDarkMode?'bg-slate-800 text-slate-300':'bg-slate-100 text-slate-600'}`}><Search className="w-4 h-4"/></button>}
            {/* Quick date filters — only on screens the dates change (the overview and the counts use their own periods) */}
            {full && availableDates.length>0 && datesMatter && (
              <div className={`hidden xl:flex items-center p-1 rounded-lg border gap-0.5 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-slate-100 border-slate-200'}`}>
                {[[3,'3 חודשים'],['year','השנה'],[null,'הכל']].map(([f,l])=>(
                  <button key={l} onClick={()=>setQuickDate(f)} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${isDarkMode?'text-slate-400 hover:bg-slate-700 hover:text-white':'text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm'}`}>{l}</button>
                ))}
              </div>
            )}
            {full && datesMatter && <button onClick={()=>setExcludeCurrentMonth(p=>!p)}
              title="חלק מהלקוחות מתחייבים רק בסוף/תחילת חודש, אז החודש הנוכחי בדרך כלל חסר. כשמופעל, האפליקציה מתעלמת מהחודש האחרון בחישובי ממוצע/מגמה/תחזית/נטישה (אבל עדיין מציגה אותו בטבלאות וגרפים)."
              className={`flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${excludeCurrentMonth?(isDarkMode?'bg-orange-500/10 border-orange-500/30 text-orange-300':'bg-orange-50 border-orange-200 text-orange-700'):(isDarkMode?'border-slate-700 text-slate-500 hover:text-slate-300':'border-slate-200 text-slate-400 hover:text-slate-600')}`}>
              <Calendar className="w-3.5 h-3.5 shrink-0"/>
              <span className="hidden sm:inline whitespace-nowrap">חודש נוכחי לא סופי</span>
              <div className={`relative w-7 h-4 rounded-full shrink-0 transition-colors ${excludeCurrentMonth?'bg-orange-500':(isDarkMode?'bg-slate-600':'bg-slate-300')}`}>
                <div className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${excludeCurrentMonth?'translate-x-0.5':'translate-x-3.5'}`}/>
              </div>
            </button>}
            {/* One menu for the rarely-used controls: theme, notifications, settings, backup */}
            <div className="relative">
              <button type="button" onClick={()=>setHeaderMenuOpen(p=>!p)} aria-expanded={headerMenuOpen} aria-label="עוד — מצב כהה, התראות, הגדרות"
                className={`relative p-2.5 rounded-xl transition-all ${isDarkMode?'bg-slate-800 text-slate-300 hover:bg-slate-700':'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                <MoreHorizontal className="w-4 h-4"/>
                {(notifications.length>0 || !apiKey) && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-orange-500 rounded-full"/>}
                <span className={`md:hidden absolute bottom-1 left-1 w-2 h-2 rounded-full ring-2 ${isDarkMode?'ring-slate-800':'ring-white'}`} style={{background:saveDot.color}} aria-hidden="true"/>
              </button>
              {headerMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={()=>setHeaderMenuOpen(false)}/>
                  <div role="menu" className={`absolute left-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl shadow-2xl border p-2 z-50 animate-in fade-in zoom-in duration-150 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                    <button role="menuitem" type="button" onClick={()=>{toggleTheme(); setHeaderMenuOpen(false);}}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-right ${isDarkMode?'text-slate-200 hover:bg-slate-700':'text-slate-700 hover:bg-slate-50'}`}>
                      {isDarkMode?<Sun className="w-4 h-4"/>:<Moon className="w-4 h-4"/>}{isDarkMode?'מצב בהיר':'מצב כהה'}
                    </button>
                    {full && <button role="menuitem" type="button" onClick={()=>{setSettingsOpen(true); setHeaderMenuOpen(false);}}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-right ${isDarkMode?'text-slate-200 hover:bg-slate-700':'text-slate-700 hover:bg-slate-50'}`}>
                      <Settings className="w-4 h-4"/>הגדרות ושערי מטבע
                      {!apiKey && <span className={`mr-auto whitespace-nowrap text-[11px] font-semibold px-1.5 py-0.5 rounded ${isDarkMode?'bg-orange-500/15 text-orange-300':'bg-orange-50 text-orange-800'}`}>חסר מפתח AI</span>}
                    </button>}
                    {full && <button role="menuitem" type="button" onClick={()=>{setChatOpen(true); setHeaderMenuOpen(false);}}
                      className={`md:hidden w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-right ${isDarkMode?'text-slate-200 hover:bg-slate-700':'text-slate-700 hover:bg-slate-50'}`}>
                      <MessageSquare className="w-4 h-4"/>צ'אט AI — שאל על הנתונים
                    </button>}
                    {full && <button role="menuitem" type="button" onClick={()=>{generateAI(); setHeaderMenuOpen(false);}}
                      className={`sm:hidden w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-right ${isDarkMode?'text-slate-200 hover:bg-slate-700':'text-slate-700 hover:bg-slate-50'}`}>
                      <Sparkles className="w-4 h-4"/>תובנות AI
                    </button>}
                    <button role="menuitem" type="button" onClick={()=>{window.dispatchEvent(new Event('bizdata:open-account')); setHeaderMenuOpen(false);}}
                      className={`md:hidden w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-right ${isDarkMode?'text-slate-200 hover:bg-slate-700':'text-slate-700 hover:bg-slate-50'}`}>
                      <span className="w-4 h-4 flex items-center justify-center"><span className="w-2.5 h-2.5 rounded-full" style={{background:saveDot.color}}/></span>{saveDot.label} · חשבון
                    </button>
                    <div className={`mt-1 pt-2 border-t px-3 ${isDarkMode?'border-slate-700':'border-slate-100'}`}>
                      <p className={`text-xs font-semibold mb-2 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>התראות</p>
                      {notifications.length>0 ? notifications.map(n=>(
                        <div key={n.id} className={`p-2 rounded-lg text-xs flex items-start gap-2 mb-1.5 ${n.type==='success'?(isDarkMode?'bg-emerald-500/10 text-emerald-300':'bg-emerald-50 text-emerald-800'):n.type==='warning'?(isDarkMode?'bg-orange-500/10 text-orange-300':'bg-orange-50 text-orange-800'):(isDarkMode?'bg-blue-500/10 text-blue-300':'bg-blue-50 text-blue-800')}`}>
                          {n.text}
                        </div>
                      )) : <p className={`text-xs pb-2 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין התראות</p>}
                    </div>
                  </div>
                </>
              )}
            </div>
            <button type="button" onClick={generateAI} className="hidden sm:flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors">
              <Sparkles className="w-4 h-4"/>
              <span className="hidden sm:inline">תובנות AI</span>
            </button>
          </div>
        </header>
        {full && <SyncBanner sync={prioritySync} isDarkMode={isDarkMode} onOpen={requestPrioritySync}/>}
        {full && <SyncCenter open={syncCenterOpen} onClose={()=>setSyncCenterOpen(false)} sync={prioritySync} isDarkMode={isDarkMode}/>}

        {/* Content */}
        <main className="relative flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-6 scroll-smooth max-md:pb-24">
          {/* IDB load failure — surfaced loudly instead of silently losing data */}
          {idbLoadFailed.length > 0 && (
            <div className={`flex items-start gap-3 px-5 py-4 rounded-2xl border-2 ${isDarkMode?'bg-red-500/10 border-red-500/40 text-red-300':'bg-red-50 border-red-300 text-red-800'}`}>
              <TriangleAlert className="w-5 h-5 shrink-0 mt-0.5"/>
              <div className="flex-1 text-sm">
                <p className="font-bold">חלק מהנתונים לא נטענו מהאחסון המקומי</p>
                <p className="text-xs mt-1 opacity-80">
                  קריאה מ-IndexedDB נכשלה עבור: {idbLoadFailed.map(k=>({dashboardSalesData:'מכירות',dashboardSuppliersData:'רכש וספקים',customerMonthlyData:'לקוחות (חודשי)',customerProductData:'לקוחות (מוצרים)'}[k]||k)).join(', ')}.
                  כדי להגן על הנתונים השמורים, שינויים בנתונים אלה <b>לא נשמרים</b> כרגע. רענן את הדף — ברוב המקרים זו תקלה חולפת. אם זה חוזר, ייצא גיבוי ממחשב אחר או בדוק שהדפדפן לא במצב פרטי.
                </p>
              </div>
              <button onClick={()=>window.location.reload()} className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold ${isDarkMode?'bg-red-500/20 hover:bg-red-500/30':'bg-red-100 hover:bg-red-200'}`}>רענן דף</button>
            </div>
          )}
          {/* Overview */}
          {backToOverview && activeTab!=='overview' && (
            <button type="button" onClick={()=>{ setBackToOverview(false); setActiveTab('overview'); }}
              className={`mb-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border shadow-sm ${isDarkMode?'bg-slate-800 border-slate-600 text-blue-200 hover:bg-slate-700':'bg-white border-slate-200 text-blue-700 hover:bg-slate-50'}`}>
              → חזרה ל"היום שלי"
            </button>
          )}
          {activeTab==='overview' && (
            <OverviewPage isDarkMode={isDarkMode} setActiveTab={setActiveTab} onOpenCustomers={(v)=>{ openCustomers(v); setActiveTab('customers'); }} onOpenProc={(v)=>{ setProcView(v); setActiveTab('procurement'); }} onOpenCustomer={setCustCardId} salesLines={procSalesLines} stoppedCount={stoppedPairs.length} dueCount={duePairs.length}
              onGo={(go, view) => {
                // the overview's task list: open the exact thing the row is about
                if (go.to === 'cust') { setCustCardId(String(go.id), go.tab); return; }
                if (go.to === 'sku') { openProductCard(go.k); return; }
                setBackToOverview(true);
                if (go.to === 'vendor') { jumpToVendor(go.name); return; }
                if (go.to === 'ship') { setProcFocusReq({ view: 'shipments', ship: go.id, ts: Date.now() }); setActiveTab('procurement'); return; }
                if (go.to === 'orders') { setProcFocusReq({ view: 'orders', sup: go.sup || null, po: go.po || null, k: go.k || null, ts: Date.now() }); setActiveTab('procurement'); return; }
                if (view) { setProcView(view); setActiveTab('procurement'); }
              }}/>
          )}

          {/* Customers — one area, four sections */}
          {activeTab==='customers' && (
            <div role="tablist" aria-label="לקוחות" className={`flex md:inline-flex gap-0.5 p-0.5 rounded-lg mb-4 overflow-x-auto max-w-full ${isDarkMode?'bg-slate-800':'bg-slate-200/70'}`}>
              {[['list','כל הלקוחות',null],['opps','הזדמנויות מכירה',duePairs.length||null],...(full?[['debts','חובות וגבייה',custAttention.follow||null],['marks','סימונים ומעקב',(custAttention.follow+custAttention.until)||null]]:[])].map(([id,label,n]) => (
                <button key={id} type="button" role="tab" aria-selected={custSection===id} onClick={()=>setCustSection(id)}
                  className={`shrink-0 flex-1 md:flex-none min-h-[36px] px-4 rounded-md text-sm font-semibold whitespace-nowrap ${custSection===id?(isDarkMode?'bg-slate-700 text-white shadow':'bg-white text-slate-900 shadow'):(isDarkMode?'text-slate-400 hover:text-slate-200':'text-slate-600 hover:text-slate-900')}`}>
                  {label}{n ? <span className={`mr-1.5 text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${custSection===id?(isDarkMode?'bg-slate-600':'bg-slate-100'):(isDarkMode?'bg-slate-700':'bg-white/70')}`}>{n}</span> : null}
                </button>
              ))}
            </div>
          )}
          {activeTab==='customers' && full && custSection==='debts' && <React.Suspense fallback={<div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin inline"/></div>}><DebtsPage isDarkMode={isDarkMode} idbGet={idbGet} onOpenCustomer={setCustCardId} custMarks={custMarks}/></React.Suspense>}
          {activeTab==='customers' && full && custSection==='marks' && <React.Suspense fallback={<div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin inline"/></div>}><CustMarksPage isDarkMode={isDarkMode} idbGet={idbGet} customers={priorityCustomers} onOpenCustomer={setCustCardId} onChanged={()=>setCustMarksVer(v=>v+1)}/></React.Suspense>}
          {activeTab==='customers' && (custSection==='list' || custSection==='opps' || !full) && (
            <CustomersPage key={custSection==='opps'?'opps':'list'} section={custSection==='opps'?'opps':'list'} healthById={healthById} excessOffers={custExcessOffers} requestedTab={custView} onRequestedTabHandled={()=>setCustView(null)}
              monthlyData={customerMonthlyEff}
              productData={customerProductEff}
              priorityRange={salesLinesRange}
              customerCards={priorityCustomers}
              debtsById={debtsById} custMarks={custMarks} onOpenDebts={full?()=>setCustSection('debts'):null} onOpenCustomer={setCustCardId}
              stoppedPairs={stoppedPairs}
              duePairs={duePairs}
              watchOff={custWatchOff} offSet={custOffSet} onToggleWatch={toggleCustWatch}
              onSyncPriority={requestPrioritySync}
              lastSyncAt={lastSyncAt}
              fileCounts={{ monthly: customerMonthlyData.length, product: customerProductData.length }}
              isDarkMode={isDarkMode}
              fileNames={{ monthly:customerMonthlyFileName, product:customerProductFileName }}
              excludeCurrentMonth={excludeCurrentMonth}
            />
          )}

          {activeTab==='hygiene' && <React.Suspense fallback={null}><DataHygienePage rows={catalogRows} isDarkMode={isDarkMode} onOpen={openProductCard} loading={!catalogRows.length}/></React.Suspense>}
          {activeTab==='products' && <React.Suspense fallback={null}><CatalogPage rows={catalogRows} isDarkMode={isDarkMode} onOpen={openProductCard} loading={!catalogRows.length}/></React.Suspense>}

          {/* Procurement Planning */}
          {(activeTab==='procurement' || procMounted) && (
            <div style={activeTab==='procurement' ? undefined : { display:'none' }}>
            <ProcurementPageMemo onCatalog={setCatalogRows} onOpenCustomer={setCustCardId} customerCards={priorityCustomers} onOpenWarehouses={openWarehouses} sharedSalesLines={procSalesLinesRaw} cardRequest={cardReq} isVisible={activeTab==='procurement'} onShowPage={()=>setActiveTab('procurement')} requestedView={procView} onRequestedViewHandled={()=>setProcView(null)} requestedFocus={procFocusReq} onOpenSyncCenter={requestPrioritySync} onSalesLinesChange={setProcSalesLines} onCustomersChange={setPriorityCustomers} salesData={salesFileData} suppliersData={suppliersData} onOpenSupplierAnalytics={()=>setActiveTab('suppliers')} isDarkMode={isDarkMode} apiKey={apiKey} costMap={costMap} setCostMap={setCostMap} currencyMap={currencyMap} setCurrencyMap={setCurrencyMap} exchangeRates={exchangeRates} jumpTo={procurementJumpTo} onJumpToSales={jumpToSales} excludeCurrentMonth={excludeCurrentMonth} otherSources={otherSources} />
            </div>
          )}

          {/* Summary */}
          {activeTab==='stockcount' && <StockCountPage isDarkMode={isDarkMode}/>}
          {activeTab==='yearcount' && <React.Suspense fallback={<div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin inline"/></div>}><YearCountPage isDarkMode={isDarkMode} full={full} idbGet={idbGet}/></React.Suspense>}
          {custCardId && full && <React.Suspense fallback={null}><CustomerCard key={`${custCardId}|${custCardTab}`} initialTab={custCardTab} id={custCardId} onClose={()=>{ setCustCardId(null); setCustMarksVer(v=>v+1); }} isDarkMode={isDarkMode} salesLines={procSalesLines} customers={priorityCustomers} stoppedPairs={stoppedPairs} idbGet={idbGet}
            onOpenProduct={(sku)=>{ setCustCardId(null); openProductCard(sku); }} onOpenDebts={()=>{ setCustCardId(null); setCustSection('debts'); setActiveTab('customers'); }}/></React.Suspense>}
          {activeTab==='clothing' && <ClothingPage isDarkMode={isDarkMode}/>}
          {activeTab==='warehouses' && <GadishPage isDarkMode={isDarkMode} full={full} salesAvgDaily={gadishAvgDaily} costOf={full ? gadishCostOf : null} onOpenCard={full ? openProductCard : null}/>}

          {activeTab==='summary' && (
            summaryData ? (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <KPICard title="הכנסות" formatted={formatShort(summaryData.totalIncome)} icon={DollarSign} color="blue" isDarkMode={isDarkMode}/>
                  <KPICard title="הוצאות" formatted={formatShort(summaryData.totalExpenses)} icon={Wallet} color="red" isDarkMode={isDarkMode}/>
                  <KPICard title="רווח נקי" formatted={formatShort(summaryData.totalProfit)} icon={Activity} color={summaryData.totalProfit>=0?'green':'red'} subtext={`${summaryData.profitMargin.toFixed(1)}% מרווח`} isDarkMode={isDarkMode}/>
                </div>
                <div className={`p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                  <div className="flex justify-between items-center mb-5">
                    <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><BarChart3 className="w-5 h-5 text-indigo-500"/>ניתוח רווח והפסד</h3>
                    <button onClick={handleExport} className={`p-2 rounded-lg ${isDarkMode?'hover:bg-slate-700 text-slate-400':'hover:bg-slate-100 text-slate-500'}`}><Download className="w-4 h-4"/></button>
                  </div>
                  <ResponsiveContainer width="100%" height={380}>
                    <ComposedChart data={summaryData.chart} margin={{top:10,right:20,left:0,bottom:5}}>
                      <defs>
                        <linearGradient id="gradP" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.12}/>
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#f1f5f9'}/>
                      <XAxis dataKey="name" stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickMargin={8}/>
                      <YAxis stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₪${v/1000}k`}/>
                      <RechartsTooltip formatter={v=>formatCurrency(v)} contentStyle={{backgroundColor:isDarkMode?'#1e293b':'#fff',borderColor:isDarkMode?'#334155':'#e2e8f0',borderRadius:'12px',color:isDarkMode?'#fff':'#0f172a'}}/>
                      <Legend iconType="circle" wrapperStyle={{paddingTop:'16px',fontSize:'12px'}}/>
                      <Bar dataKey="income" name="הכנסות" fill="#3b82f6" radius={[4,4,0,0]} barSize={24}/>
                      <Bar dataKey="expenses" name="הוצאות" fill="#ef4444" radius={[4,4,0,0]} barSize={24}/>
                      <Area type="monotone" dataKey="profit" name="רווח נקי" stroke="#10b981" fill="url(#gradP)" strokeWidth={2.5} dot={false}/>
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-96 text-center animate-in fade-in zoom-in duration-500">
                <div className="relative mb-4">
                  <div className={`absolute inset-0 rounded-full blur-2xl opacity-40 ${isDarkMode?'bg-blue-600':'bg-blue-300'}`}/>
                  <div className={`relative p-6 rounded-full ${isDarkMode?'bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700':'bg-gradient-to-br from-slate-50 to-white border border-slate-100'}`}><BarChart3 className={`w-12 h-12 ${isDarkMode?'text-slate-500':'text-slate-300'}`}/></div>
                </div>
                <h3 className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>אין נתונים לסיכום</h3>
                <p className={`mt-2 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>טען קבצי מכירות וספקים כדי לראות סיכום פיננסי.</p>
              </div>
            )
          )}

          {/* Sales / Suppliers */}
          {(activeTab==='sales'||activeTab==='suppliers') && (
            activeData.length===0 ? <EmptyState isDarkMode={isDarkMode} activeTab={activeTab} onSync={requestPrioritySync} onOpenFiles={()=>setSettingsOpen(true)}/> : (
              <div className="space-y-4 animate-in fade-in duration-400">
                {activeTab==='sales' && (
                  <UIPageHeader dark={isDarkMode} hint="מחשבוניות המכירה ב-Priority — סקירה, מוצרים, מותגים, החזרות ופירוט עסקאות">
                    <UISegmented dark={isDarkMode} size="md" label="תצוגת מכירות" value={salesViewMode} onChange={setSalesViewMode}
                      options={[['overview','סקירה'],['byProduct','לפי מוצר'],...(procSalesLines.length>0?[['brands','מותגים'],['returns','החזרות']]:[]),['transactions','עסקאות']]}/>
                  </UIPageHeader>
                )}
                {activeTab==='sales' && <PrioritySyncBar isDarkMode={isDarkMode} range={salesLinesRange} lastSyncAt={lastSyncAt} onSync={requestPrioritySync} what="נתוני המכירות"/>}
                {/* Filters Bar */}
                <div className={`px-3 py-2.5 rounded-2xl border flex flex-wrap gap-2.5 items-center ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200/80'}`}>
                  <Filter className={`w-4 h-4 mx-1 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                  {activeTab==='sales' ? (
                    <>
                      <div className="w-full sm:w-64"><Autocomplete options={uniqueItems.products} value={selectedProduct} onChange={v=>{setSelectedProduct(v);setSelectedSku('');}} placeholder="בחר מוצרים..." icon={Box} multiple maxSelections={5} isDarkMode={isDarkMode}/></div>
                      <div className="w-full sm:w-44"><Autocomplete options={uniqueItems.skus} value={selectedSku} onChange={v=>{setSelectedSku(v);setSelectedProduct([]);}} placeholder="מק״ט..." icon={Tag} isDarkMode={isDarkMode}/></div>
                    </>
                  ) : (
                    <div className="w-72"><Autocomplete options={uniqueItems.suppliers} value={selectedSupplier} onChange={setSelectedSupplier} placeholder="בחר ספק..." icon={Truck} isDarkMode={isDarkMode}/></div>
                  )}
                  {/* Date range */}
                  <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm ${isDarkMode?'bg-slate-900 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                    <Calendar className={`w-4 h-4 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                    <select value={dateFilter.start} onChange={e=>setDateFilter(p=>({...p,start:e.target.value}))}
                      style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}}
                      className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                      {availableDates.map(d=><option key={d} value={d} style={isDarkMode?{background:'#1e293b',color:'#f8fafc'}:{}}>{d}</option>)}
                    </select>
                    <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span>
                    <select value={dateFilter.end} onChange={e=>setDateFilter(p=>({...p,end:e.target.value}))}
                      style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}}
                      className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                      {availableDates.map(d=><option key={d} value={d} style={isDarkMode?{background:'#1e293b',color:'#f8fafc'}:{}}>{d}</option>)}
                    </select>
                  </div>
                  {(selectedProduct.length>0||selectedSku||selectedSupplier||searchTerm||drillDownMonth) && (
                    <button onClick={resetFilters} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${isDarkMode?'bg-red-500/10 text-red-400 hover:bg-red-500/20':'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                      <X className="w-3.5 h-3.5"/> נקה
                    </button>
                  )}
                  {/* Saved views */}
                  <div className="relative" data-saved-views>
                    <button onClick={()=>setShowSavedViews(p=>!p)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${isDarkMode?'border-slate-600 text-slate-300 hover:bg-slate-700':'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                      <Star className="w-3.5 h-3.5 fill-current"/> תצוגות שמורות {savedViews.length>0?`(${savedViews.length})`:''}
                    </button>
                    {showSavedViews && (
                      <div className={`absolute left-0 top-full mt-1.5 w-72 rounded-xl shadow-2xl border p-3 z-50 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                        <div className="flex items-center gap-2 mb-3">
                          <input type="text" value={newViewName} onChange={e=>setNewViewName(e.target.value)} placeholder="שם לתצוגה הנוכחית..."
                            onKeyDown={e=>{if(e.key==='Enter') saveCurrentView();}}
                            className={`flex-1 px-2.5 py-1.5 border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
                          <button onClick={saveCurrentView} disabled={!newViewName.trim()} className={`px-2.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40 ${isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-50 text-blue-700'}`}>שמור</button>
                        </div>
                        {savedViews.length===0 ? (
                          <p className={`text-xs text-center py-2 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>אין תצוגות שמורות עדיין</p>
                        ) : (
                          <div className="space-y-1 max-h-56 overflow-y-auto">
                            {savedViews.map(v => (
                              <div key={v.id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs group ${isDarkMode?'hover:bg-slate-700/50':'hover:bg-slate-50'}`}>
                                <button onClick={()=>applySavedView(v)} className={`flex-1 text-right truncate ${isDarkMode?'text-slate-200':'text-slate-700'}`}>
                                  ⭐ {v.name}
                                  <span className={`mr-1 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>· {v.activeTab==='sales'?'מכירות':'ספקים'}</span>
                                </button>
                                <button onClick={()=>deleteSavedView(v.id)} className={`p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity ${isDarkMode?'text-red-400 hover:bg-red-500/10':'text-red-500 hover:bg-red-50'}`}>
                                  <Trash2 className="w-3 h-3"/>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* KPIs */}
                {stats && (activeTab!=='sales' || salesViewMode==='overview') && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <KPICard title={activeTab==='sales'?'הכנסות':'הוצאות'} formatted={formatShort(stats.totalAmount)} icon={activeTab==='sales'?DollarSign:Wallet} color={activeTab==='sales'?'blue':'red'} trend={stats.trend} isDarkMode={isDarkMode}/>
                    <KPICard title="ממוצע חודשי" formatted={formatShort(stats.avgAmount)} icon={Activity} color="amber" subtext={`${stats.monthsCount} חודשים`} isDarkMode={isDarkMode}/>
                    <KPICard title="כמות" formatted={stats.totalQuantity.toLocaleString()} icon={Package} color="green" isDarkMode={isDarkMode}/>
                    <KPICard title={activeTab==='sales'?'מוצרים':'ספקים'} formatted={stats.uniqueCount.toLocaleString()} icon={activeTab==='sales'?Box:Truck} color="purple" isDarkMode={isDarkMode}/>
                  </div>
                )}

                {/* Charts */}
                {chartData && (activeTab!=='sales' || salesViewMode==='overview') && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Trend Chart */}
                    <div className={`lg:col-span-2 p-5 rounded-2xl border ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                      <div className="flex justify-between items-center mb-5 flex-wrap gap-2">
                        <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><Calendar className="w-4 h-4 text-slate-400"/>{activeTab==='sales'?'מגמות מכירות':'מגמות הוצאות'}</h3>
                        <div className="flex items-center gap-2 flex-wrap">
                          {!showYoY && !(activeTab==='sales'&&selectedProduct.length>0) && (
                            <div className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                              {[['month','חודשי'],['quarter','רבעוני']].map(([k,l])=>(
                                <button key={k} onClick={()=>setChartGranularity(k)} className={`px-2.5 py-1 rounded-md transition-all ${chartGranularity===k?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-blue-700'):'text-slate-500'}`}>{l}</button>
                              ))}
                            </div>
                          )}
                          {activeTab==='sales' && hasAnyMargin && !showYoY && (
                            <div className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                              {[['quantity','כמות'],['margin','רווח %']].map(([k,l])=>(
                                <button key={k} onClick={()=>setChartMetricRight(k)} className={`px-2.5 py-1 rounded-md transition-all ${chartMetricRight===k?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-blue-700'):'text-slate-500'}`}>{l}</button>
                              ))}
                            </div>
                          )}
                          {(activeTab==='sales'||activeTab==='suppliers') && (
                            <button onClick={()=>setShowYoY(p=>!p)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${showYoY?(isDarkMode?'bg-blue-500/20 border-blue-500/30 text-blue-300':'bg-blue-50 border-blue-200 text-blue-700'):(isDarkMode?'border-slate-700 text-slate-400 hover:text-white':'border-slate-200 text-slate-500 hover:text-slate-700')}`}>
                              <BarChart3 className="w-3.5 h-3.5"/> שנה/שנה
                            </button>
                          )}
                          {(activeTab==='sales'||activeTab==='suppliers') && (
                            <button onClick={()=>setShowFreeCompare(p=>!p)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${showFreeCompare?(isDarkMode?'bg-purple-500/20 border-purple-500/30 text-purple-300':'bg-purple-50 border-purple-200 text-purple-700'):(isDarkMode?'border-slate-700 text-slate-400 hover:text-white':'border-slate-200 text-slate-500 hover:text-slate-700')}`}>
                              <Sliders className="w-3.5 h-3.5"/> השוואת תקופות
                            </button>
                          )}
                          {drillDownMonth && !showYoY && <button onClick={()=>setDrillDownMonth(null)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-50 text-blue-700'}`}><MousePointerClick className="w-3 h-3"/>{drillDownMonth}<X className="w-3 h-3 ml-1"/></button>}
                        </div>
                      </div>
                      <ResponsiveContainer width="100%" height={300}>
                        {showYoY && yoyData ? (
                          <ComposedChart data={yoyData.rows} margin={{top:5,right:5,left:0,bottom:5}}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#f1f5f9'}/>
                            <XAxis dataKey="name" stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickMargin={8}/>
                            <YAxis stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₪${v/1000}k`}/>
                            <RechartsTooltip formatter={v=>formatCurrency(v)} contentStyle={{backgroundColor:isDarkMode?'#1e293b':'#fff',borderColor:isDarkMode?'#334155':'#e2e8f0',borderRadius:'12px',color:isDarkMode?'#fff':'#0f172a'}}/>
                            <Legend iconType="circle" wrapperStyle={{paddingTop:'12px',fontSize:'12px'}}/>
                            <Bar dataKey={yoyData.curY} name={`${yoyData.curY}`} fill="#3b82f6" radius={[4,4,0,0]} barSize={18}/>
                            {yoyData.prevY && <Bar dataKey={yoyData.prevY} name={`${yoyData.prevY}`} fill={isDarkMode?'#475569':'#cbd5e1'} radius={[4,4,0,0]} barSize={18}/>}
                          </ComposedChart>
                        ) : (
                        <ComposedChart data={chartDisplayData} onClick={d=>{ if(d?.activeLabel && chartGranularity==='month') setDrillDownMonth(p=>p===d.activeLabel?null:d.activeLabel); }} style={{cursor: chartGranularity==='month'?'pointer':'default'}}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#f1f5f9'}/>
                          <XAxis dataKey="name" stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickMargin={8}/>
                          <YAxis yAxisId="left" stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₪${v/1000}k`}/>
                          {activeTab==='sales' && <YAxis yAxisId="right" orientation="right" stroke={chartMetricRight==='margin'?'#a855f7':'#10b981'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickFormatter={chartMetricRight==='margin'?(v=>`${v}%`):undefined}/>}
                          <RechartsTooltip cursor={{fill:isDarkMode?'#334155':'#f8fafc',opacity:0.5}} formatter={(v,n)=>n.includes('כמות')?v.toLocaleString():n==='רווח %'?(v!=null?`${v.toFixed(1)}%`:'—'):n==='ממוצע'?formatCurrency(v):formatCurrency(v)} contentStyle={{backgroundColor:isDarkMode?'#1e293b':'#fff',borderColor:isDarkMode?'#334155':'#e2e8f0',borderRadius:'12px',color:isDarkMode?'#fff':'#0f172a'}}/>
                          <Legend iconType="circle" wrapperStyle={{paddingTop:'12px',fontSize:'12px'}}/>
                          {activeTab==='sales'&&selectedProduct.length>0 ? selectedProduct.map((p,i)=>(
                            <React.Fragment key={p}>
                              <Bar yAxisId="left" dataKey={p} name={p} stackId="a" fill={COLORS[i%COLORS.length]} radius={i===selectedProduct.length-1?[3,3,0,0]:[0,0,0,0]}/>
                              <Line yAxisId="right" type="monotone" dataKey={`${p}_q`} name={`${p} כמות`} stroke={COLORS[i%COLORS.length]} strokeDasharray="4 2" strokeWidth={2} dot={false}/>
                            </React.Fragment>
                          )) : activeTab==='sales' ? (
                            <>
                              <Bar yAxisId="left" dataKey="total" name="סכום" fill="#3b82f6" radius={[4,4,0,0]} barSize={28}/>
                              {chartMetricRight==='margin' && hasAnyMargin
                                ? <Line yAxisId="right" type="monotone" dataKey="marginPct" name="רווח %" stroke="#a855f7" strokeWidth={2.5} dot={false} activeDot={{r:5}} connectNulls/>
                                : <Line yAxisId="right" type="monotone" dataKey="quantity" name="כמות" stroke="#10b981" strokeWidth={2.5} dot={false} activeDot={{r:5}}/>}
                            </>
                          ) : (
                            <Bar yAxisId="left" dataKey="total" name="סכום" fill="#ef4444" radius={[4,4,0,0]} barSize={28}/>
                          )}
                        </ComposedChart>
                        )}
                      </ResponsiveContainer>
                    </div>

                    {/* Pie Chart */}
                    <div className={`p-5 rounded-2xl border flex flex-col ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><PieChartIcon className="w-4 h-4 text-slate-400"/>{activeTab==='sales'?'מובילים':'ספקים'}</h3>
                        {activeTab==='sales' && (
                          <div className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                            {[['total','₪'],['quantity','כמות']].map(([k,l])=>(
                              <button key={k} onClick={()=>setPieMetric(k)} className={`px-2.5 py-1 rounded-md transition-all ${pieMetric===k?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-blue-700'):'text-slate-500'}`}>{l}</button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-h-[250px]">
                        {chartData.pie.length>0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <defs>
                                {COLORS.map((c,i) => (
                                  <linearGradient key={i} id={`pieGrad${i}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={c} stopOpacity={1}/>
                                    <stop offset="100%" stopColor={c} stopOpacity={0.65}/>
                                  </linearGradient>
                                ))}
                              </defs>
                              <Pie data={chartData.pie} cx="50%" cy="45%" innerRadius={60} outerRadius={90} paddingAngle={3} dataKey="value" stroke="none" style={{cursor:'pointer'}}
                                onClick={(d)=>{
                                  if (!d?.name) return;
                                  if (activeTab==='sales') setSelectedProduct(prev => prev.length===1&&prev[0]===d.name ? [] : [d.name]);
                                  else setSelectedSupplier(prev => prev===d.name ? '' : d.name);
                                }}>
                                {chartData.pie.map((_,i)=><Cell key={i} fill={`url(#pieGrad${i%COLORS.length})`}/>)}
                              </Pie>
                              <RechartsTooltip
                                formatter={(v,n,p)=>[p.payload.total?formatCurrency(p.payload.total):'', p.payload.name]}
                                contentStyle={{backgroundColor:isDarkMode?'#1e293b':'#fff',borderColor:isDarkMode?'#334155':'#e2e8f0',borderRadius:'12px',color:isDarkMode?'#f1f5f9':'#0f172a'}}
                                itemStyle={{color:isDarkMode?'#94a3b8':'#64748b'}}
                                labelStyle={{color:isDarkMode?'#f1f5f9':'#0f172a',fontWeight:500}}
                              />
                              {!isNarrowApp && <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{fontSize:'11px',paddingTop:'12px',cursor:'pointer'}} onClick={(d)=>{
                                if (!d?.value) return;
                                if (activeTab==='sales') setSelectedProduct(prev => prev.length===1&&prev[0]===d.value ? [] : [d.value]);
                                else setSelectedSupplier(prev => prev===d.value ? '' : d.value);
                              }}/>}
                            </PieChart>
                          </ResponsiveContainer>
                        ) : <div className="flex items-center justify-center h-full text-slate-400"><PieChartIcon className="w-10 h-10 opacity-20"/></div>}
                      </div>
                      {isNarrowApp && chartData.pie.length>0 && (
                        <ul className="mt-1 space-y-1">
                          {chartData.pie.map((d,i) => (
                            <li key={d.name}>
                              <button type="button" onClick={()=>{ if (activeTab==='sales') setSelectedProduct(prev => prev.length===1&&prev[0]===d.name ? [] : [d.name]); else setSelectedSupplier(prev => prev===d.name ? '' : d.name); }}
                                className={`w-full flex items-start gap-2 text-right text-sm py-1.5 ${isDarkMode?'text-slate-300':'text-slate-700'}`}>
                                <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{background:COLORS[i%COLORS.length]}}/>
                                <span className="flex-1 min-w-0 leading-snug">{d.name}</span>
                                {d.total ? <b className="shrink-0 tabular-nums">{formatShort(d.total)}</b> : null}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className={`text-[11px] text-center mt-2 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>לחיצה על פרוסה מסננת את הטבלה</p>
                    </div>
                  </div>
                )}

                {/* Free period comparison */}
                {showFreeCompare && freeCompareStats && (
                  <div className={`p-5 rounded-2xl border animate-in fade-in duration-300 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                    <h3 className={`font-bold flex items-center gap-2 mb-4 ${isDarkMode?'text-white':'text-slate-800'}`}><Sliders className="w-4 h-4 text-slate-400"/>השוואת תקופות חופשית</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                      {[['א',periodA,setPeriodA,'blue'],['ב',periodB,setPeriodB,'slate']].map(([label,period,setPeriod,color])=>(
                        <div key={label} className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${isDarkMode?'bg-slate-900 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                          <span className={`text-xs font-bold shrink-0 px-2 py-1 rounded-lg ${color==='blue'?(isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-200 text-slate-600')}`}>תקופה {label}</span>
                          <select value={period.start} onChange={e=>setPeriod(p=>({...p,start:e.target.value}))} style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}} className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded flex-1 ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                            {availableDates.map(d=><option key={d} value={d}>{d}</option>)}
                          </select>
                          <span className={isDarkMode?'text-slate-600':'text-slate-300'}>—</span>
                          <select value={period.end} onChange={e=>setPeriod(p=>({...p,end:e.target.value}))} style={isDarkMode?{background:'#0f172a',color:'#f8fafc'}:{}} className={`text-xs font-medium border-none focus:ring-0 p-0 cursor-pointer rounded flex-1 ${isDarkMode?'text-white':'text-slate-700 bg-transparent'}`}>
                            {availableDates.map(d=><option key={d} value={d}>{d}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                      {[
                        { label:'א', data:freeCompareStats.a, otherData:freeCompareStats.b, color:'blue' },
                        { label:'ב', data:freeCompareStats.b, otherData:freeCompareStats.a, color:'slate' },
                      ].map(({label,data,otherData,color}) => {
                        const revDelta = otherData.revenue>0 ? ((data.revenue-otherData.revenue)/otherData.revenue*100) : (data.revenue>0?100:0);
                        const qtyDelta = otherData.qty>0 ? ((data.qty-otherData.qty)/otherData.qty*100) : (data.qty>0?100:0);
                        return (
                          <div key={label} className={`p-4 rounded-xl border ${isDarkMode?'bg-slate-900/50 border-slate-700':'bg-slate-50 border-slate-200'}`}>
                            <span className={`text-xs font-bold px-2 py-1 rounded-lg ${color==='blue'?(isDarkMode?'bg-blue-500/20 text-blue-300':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-200 text-slate-600')}`}>תקופה {label}</span>
                            <div className="flex items-center justify-between mt-3">
                              <div>
                                <p className={`text-xs mb-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{activeTab==='sales'?'הכנסה':'הוצאה'}</p>
                                <span className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{formatShort(data.revenue)}</span>
                                <span className={`text-xs font-bold flex items-center gap-1 mt-0.5 ${revDelta>=0?'text-emerald-500':'text-red-500'}`}>
                                  {revDelta>=0?<ArrowUpRight className="w-3 h-3"/>:<ArrowDownRight className="w-3 h-3"/>}
                                  {Math.abs(revDelta).toFixed(0)}%
                                </span>
                              </div>
                              <div className="text-left">
                                <p className={`text-xs mb-1 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>כמות</p>
                                <span className={`text-xl font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{data.qty.toLocaleString()}</span>
                                <span className={`text-xs font-bold flex items-center gap-1 mt-0.5 justify-end ${qtyDelta>=0?'text-emerald-500':'text-red-500'}`}>
                                  {qtyDelta>=0?<ArrowUpRight className="w-3 h-3"/>:<ArrowDownRight className="w-3 h-3"/>}
                                  {Math.abs(qtyDelta).toFixed(0)}%
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {[['א',freeCompareStats.a],['ב',freeCompareStats.b]].map(([label,data])=>(
                        <div key={label}>
                          <p className={`text-xs font-bold mb-2 ${isDarkMode?'text-slate-400':'text-slate-500'}`}>מובילים — תקופה {label}</p>
                          {data.top.length===0 ? <p className={`text-xs ${isDarkMode?'text-slate-600':'text-slate-400'}`}>אין נתונים</p> : (
                            <div className="space-y-1.5">
                              {data.top.map((t,i) => (
                                <div key={i} className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg ${isDarkMode?'bg-slate-700/30':'bg-slate-50'}`}>
                                  <span className={`truncate ${isDarkMode?'text-slate-300':'text-slate-700'}`}>{t.name}</span>
                                  <span className={`font-bold shrink-0 ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatShort(t.total)}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quarterly Analysis */}
                {activeTab==='sales' && salesViewMode==='overview' && quarterlyData && (
                  <div className={`p-5 rounded-2xl border animate-in fade-in duration-400 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                    <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                      <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}>
                        <Activity className="w-4 h-4 text-slate-400"/> ניתוח רבעוני
                      </h3>
                      <div className="flex items-center gap-4 text-sm">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block"/>
                          <span className={isDarkMode?'text-slate-400':'text-slate-500'}>{quarterlyData.curY}</span>
                          <span className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{formatShort(quarterlyData.totals[quarterlyData.curY])}</span>
                        </div>
                        {quarterlyData.prevY && <div className="flex items-center gap-2">
                          <span className={`w-3 h-3 rounded-sm inline-block ${isDarkMode?'bg-slate-600':'bg-slate-300'}`}/>
                          <span className={isDarkMode?'text-slate-400':'text-slate-500'}>{quarterlyData.prevY}</span>
                          <span className={`font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{formatShort(quarterlyData.totals[quarterlyData.prevY])}</span>
                        </div>}
                        {quarterlyData.growth !== 0 && (
                          <span className={`flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${quarterlyData.growth>=0?(isDarkMode?'bg-emerald-500/10 text-emerald-400':'bg-emerald-50 text-emerald-700'):(isDarkMode?'bg-red-500/10 text-red-400':'bg-red-50 text-red-700')}`}>
                            {quarterlyData.growth>=0?<ArrowUpRight className="w-3 h-3"/>:<ArrowDownRight className="w-3 h-3"/>}
                            {Math.abs(quarterlyData.growth).toFixed(1)}% YoY
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                      {quarterlyData.rows.map(r => {
                        const diff = quarterlyData.prevY && r[quarterlyData.prevY]>0 ? ((r[quarterlyData.curY]-r[quarterlyData.prevY])/r[quarterlyData.prevY]*100) : null;
                        return (
                          <div key={r.name} className={`p-4 rounded-xl border ${isDarkMode?'bg-slate-700/50 border-slate-600':'bg-slate-50 border-slate-200'}`}>
                            <div className="flex items-center justify-between mb-2">
                              <span className={`text-xs font-bold ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{r.name}</span>
                              {diff !== null && <span className={`text-xs font-bold ${diff>=0?'text-emerald-500':'text-red-500'}`}>{diff>=0?'+':''}{diff.toFixed(0)}%</span>}
                            </div>
                            <div className={`text-lg font-bold ${isDarkMode?'text-white':'text-slate-800'}`}>{formatShort(r[quarterlyData.curY])}</div>
                            {quarterlyData.prevY && <div className={`text-xs mt-0.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}>{quarterlyData.prevY}: {formatShort(r[quarterlyData.prevY])}</div>}
                            <div className={`mt-3 h-1.5 rounded-full overflow-hidden ${isDarkMode?'bg-slate-600':'bg-slate-200'}`}>
                              <div className="h-full bg-blue-500 rounded-full" style={{width: quarterlyData.totals[quarterlyData.curY]>0 ? `${(r[quarterlyData.curY]/quarterlyData.totals[quarterlyData.curY]*100).toFixed(0)}%` : '0%'}}/>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <ResponsiveContainer width="100%" height={180}>
                      <ComposedChart data={quarterlyData.rows} margin={{top:5,right:5,left:0,bottom:5}}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode?'#334155':'#f1f5f9'}/>
                        <XAxis dataKey="name" stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:12}} axisLine={false} tickLine={false}/>
                        <YAxis stroke={isDarkMode?'#94a3b8':'#94a3b8'} tick={{fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₪${v/1000}k`}/>
                        <RechartsTooltip formatter={v=>formatCurrency(v)} contentStyle={{backgroundColor:isDarkMode?'#1e293b':'#fff',borderColor:isDarkMode?'#334155':'#e2e8f0',borderRadius:'12px',color:isDarkMode?'#fff':'#0f172a'}}/>
                        <Legend iconType="circle" wrapperStyle={{fontSize:'12px',paddingTop:'8px'}}/>
                        <Bar dataKey={quarterlyData.curY} name={`${quarterlyData.curY}`} fill="#3b82f6" radius={[4,4,0,0]} barSize={32}/>
                        {quarterlyData.prevY && <Bar dataKey={quarterlyData.prevY} name={`${quarterlyData.prevY}`} fill={isDarkMode?'#475569':'#cbd5e1'} radius={[4,4,0,0]} barSize={32}/>}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {activeTab==='sales' && salesViewMode==='returns' && returnsData && renderReturns(returnsData)}
                {activeTab==='sales' && salesViewMode==='brands' && brandsData && renderBrands(brandsData)}

                {/* Table — raw transactions */}
                {!(activeTab==='sales' && salesViewMode!=='transactions') && (
                <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                  <div className={`px-5 py-4 border-b flex flex-wrap justify-between items-center gap-3 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                    <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><FileText className="w-4 h-4 text-slate-400"/> פירוט עסקאות <span className={`text-xs font-normal px-2 py-0.5 rounded-full ${isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500'}`}>{filteredData.length.toLocaleString()}</span></h3>
                    <div className="flex items-center gap-2">
                      {/* Column visibility */}
                      <div className="relative">
                        <button onClick={()=>setShowColumnMenu(p=>!p)} className={`p-2 rounded-xl ${isDarkMode?'bg-slate-700 text-slate-300 hover:bg-slate-600':'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}><Settings className="w-4 h-4"/></button>
                        {showColumnMenu && (
                          <div className={`absolute left-0 top-full mt-1.5 w-44 rounded-xl shadow-xl border p-2 z-50 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-200'}`}>
                            {Object.entries({date:'תאריך',sku:'מק״ט',description:'תיאור',quantity:'כמות',total:'סכום'}).map(([k,l])=>(
                              <button key={k} onClick={()=>setVisibleColumns(p=>({...p,[k]:!p[k]}))} className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors ${isDarkMode?'hover:bg-slate-700 text-slate-300':'hover:bg-slate-50 text-slate-700'}`}>
                                {l}{visibleColumns[k]?<Eye className="w-3.5 h-3.5 text-blue-500"/>:<EyeOff className="w-3.5 h-3.5 text-slate-400"/>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <button onClick={handleExport} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${isDarkMode?'bg-emerald-900/20 border-emerald-800 text-emerald-400 hover:bg-emerald-900/40':'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'}`}>
                        <Download className="w-3.5 h-3.5"/><span className="hidden sm:inline">ייצוא</span>
                      </button>
                      <div className="relative">
                        <Search className={`absolute right-3 top-2.5 w-3.5 h-3.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                        <input type="text" placeholder="חיפוש... (השתמש ב * להשלמה, למשל: מנוע*1000)" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}
                          className={`pl-4 pr-9 py-2 border rounded-xl text-xs w-40 focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
                      </div>
                    </div>
                  </div>
                  <div className="overflow-x-auto max-h-[460px]">
                    <table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                      <thead className={`text-[11px] font-semibold uppercase tracking-widest sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                        <tr>
                          {visibleColumns.date && <th className={`px-5 py-3.5 cursor-pointer select-none hover:text-blue-500 transition-colors`} onClick={()=>requestSort('date')}>תאריך<SortIcon colKey="date" sortConfig={sortConfig}/></th>}
                          {visibleColumns.sku && activeTab==='sales' && <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestSort('sku')}>מק״ט<SortIcon colKey="sku" sortConfig={sortConfig}/></th>}
                          {visibleColumns.description && <th className={`px-5 py-3.5 cursor-pointer select-none hover:text-blue-500`} onClick={()=>requestSort(activeTab==='sales'?'description':'supplier')}>{activeTab==='sales'?'מוצר':'ספק'}<SortIcon colKey={activeTab==='sales'?'description':'supplier'} sortConfig={sortConfig}/></th>}
                          {visibleColumns.quantity && <th className={`px-5 py-3.5 cursor-pointer select-none hover:text-blue-500`} onClick={()=>requestSort('quantity')}>כמות<SortIcon colKey="quantity" sortConfig={sortConfig}/></th>}
                          {visibleColumns.total && <th className={`px-5 py-3.5 cursor-pointer select-none hover:text-blue-500`} onClick={()=>requestSort('total')}>סכום<SortIcon colKey="total" sortConfig={sortConfig}/></th>}
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                        {paginatedData.length>0 ? paginatedData.map(row=>(
                          <tr key={row.id} className={`transition-colors ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50/80'}`}>
                            {visibleColumns.date && <td className={`px-5 py-3.5 text-xs ${isDarkMode?'text-slate-400':'text-slate-500'}`}>{row.date}</td>}
                            {visibleColumns.sku && activeTab==='sales' && <td className={`px-5 py-3.5 font-mono text-xs ${isDarkMode?'text-slate-500':'text-slate-400'}`}><SkuLink sku={row.sku}/></td>}
                            {visibleColumns.description && <td className={`px-5 py-3.5 font-medium ${isDarkMode?'text-slate-100':'text-slate-800'}`}>{activeTab==='sales'?row.description:row.supplier}{activeTab==='sales' && inactiveSetApp.has(row.sku) && <InactiveBadge isDarkMode={isDarkMode}/>}</td>}
                            {visibleColumns.quantity && <td className="px-5 py-3.5"><span className={`px-2 py-0.5 rounded-md text-xs font-medium ${isDarkMode?'bg-slate-700 text-slate-300':'bg-slate-100 text-slate-600'}`}>{row.quantity}</span></td>}
                            {visibleColumns.total && <td className={`px-5 py-3.5 font-bold tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatCurrency(row.total)}</td>}
                          </tr>
                        )) : <tr><td colSpan={5} className={`px-5 py-16 text-center text-sm ${isDarkMode?'text-slate-600':'text-slate-400'}`}>לא נמצאו נתונים</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className={`px-5 py-3.5 border-t flex justify-between items-center text-xs ${isDarkMode?'bg-slate-900/30 border-slate-700 text-slate-500':'bg-slate-50 border-slate-100 text-slate-500'}`}>
                    <span>מציג {filteredDataProducts.length>0?(currentPage-1)*itemsPerPage+1:0}–{Math.min(currentPage*itemsPerPage,filteredDataProducts.length)} מתוך {filteredDataProducts.length.toLocaleString()}{hiddenInactiveCount>0 && <> · {hiddenInactiveCount} מוצרים לא פעילים מוסתרים (חיפוש מציג אותם)</>}</span>
                    <div className="flex items-center gap-2">
                      <button onClick={()=>setCurrentPage(p=>Math.max(1,p-1))} disabled={currentPage===1} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronRight className="w-3.5 h-3.5"/></button>
                      <span className="font-mono px-2">{currentPage}/{totalPages||1}</span>
                      <button onClick={()=>setCurrentPage(p=>Math.min(totalPages,p+1))} disabled={currentPage===totalPages||!totalPages} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronLeft className="w-3.5 h-3.5"/></button>
                    </div>
                  </div>
                </div>
                )}

                {/* Table — aggregated by product (ABC-XYZ, trend, margin) */}
                {activeTab==='sales' && salesViewMode==='byProduct' && (
                <div className={`rounded-2xl border overflow-hidden ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                  <div className={`px-5 py-4 border-b flex flex-wrap justify-between items-center gap-3 ${isDarkMode?'bg-slate-800 border-slate-700':'bg-white border-slate-100'}`}>
                    <h3 className={`font-bold flex items-center gap-2 ${isDarkMode?'text-white':'text-slate-800'}`}><Box className="w-4 h-4 text-slate-400"/> מוצרים <span className={`text-xs font-normal px-2 py-0.5 rounded-full ${isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500'}`}>{sortedProductAggregates.length.toLocaleString()}</span></h3>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className={`flex rounded-lg p-1 text-xs ${isDarkMode?'bg-slate-700':'bg-slate-100'}`}>
                        {[['all','הכל',null],['A','A',productAbcCounts.A],['B','B',productAbcCounts.B],['C','C',productAbcCounts.C]].map(([k,l,count])=>(
                          <button key={k} onClick={()=>setProductAbcFilter(k)} className={`px-2.5 py-1 rounded-md transition-all ${productAbcFilter===k?(isDarkMode?'bg-slate-600 text-white shadow':'bg-white shadow text-blue-700'):'text-slate-500'}`}>{l}{count!=null?` (${count})`:''}</button>
                        ))}
                      </div>
                      <div className="relative">
                        <Search className={`absolute right-3 top-2.5 w-3.5 h-3.5 ${isDarkMode?'text-slate-500':'text-slate-400'}`}/>
                        <input type="text" placeholder="חיפוש מוצר..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}
                          className={`pl-4 pr-9 py-2 border rounded-xl text-xs w-40 focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDarkMode?'bg-slate-900 border-slate-700 text-white placeholder-slate-500':'bg-slate-50 border-slate-200'}`}/>
                      </div>
                    </div>
                  </div>
                  {hasBlockedCurrency && (
                    <div className={`px-5 py-2 text-xs flex items-center gap-2 ${isDarkMode?'bg-orange-500/10 text-orange-400':'bg-orange-50 text-orange-700'}`}>
                      <TriangleAlert className="w-3.5 h-3.5"/> חלק מהמוצרים מיובאים בעלות במטבע שאינו ₪ — הרווח לא חושב להם. הזן שער חליפין ב-⚙️ הגדרות והרווח יחושב גם להם
                    </div>
                  )}
                  {/* Legend — explains ABC/XYZ, margin, and the time scope behind the numbers */}
                  <div className={`px-5 py-2.5 border-b flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] ${isDarkMode?'border-slate-700 text-slate-500':'border-slate-100 text-slate-400'}`}>
                    <span><span className="font-bold text-orange-500">A</span>=80% מההכנסה · <span className="font-bold text-blue-500">B</span>=עד 95% · <span className="font-bold text-slate-400">C</span>=שאר 5%</span>
                    <span>X/Y/Z = יציבות ביקוש (יציב→לא צפוי)</span>
                    {hasAnyMargin && <span>רווח = הכנסה − (כמות × עלות) · תיאורטי, לא כולל הוצאות תפעול · ≈€/≈$ = עלות שהומרה לפי שער מההגדרות</span>}
                    <span>כמות והכנסה: לפי טווח התאריכים שנבחר מעל הטבלה · גרף המגמה (בלחיצה על %) מציג תמיד 12 חודשים אחרונים בפועל</span>
                  </div>
                  <div className="overflow-x-auto max-h-[460px]">
                    <table className={`w-full text-sm text-right ${isDarkMode?'text-slate-300':'text-slate-600'}`}>
                      <thead className={`text-[11px] font-semibold uppercase tracking-widest sticky top-0 z-10 ${isDarkMode?'bg-slate-900 text-slate-400':'bg-slate-100 text-slate-500'}`}>
                        <tr>
                          <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('name')}>מוצר<SortIcon colKey="name" sortConfig={productSortConfig}/></th>
                          <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('abc')}>ABC<SortIcon colKey="abc" sortConfig={productSortConfig}/></th>
                          <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('totalQty')}>כמות<SortIcon colKey="totalQty" sortConfig={productSortConfig}/></th>
                          <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('totalRev')}>הכנסה<SortIcon colKey="totalRev" sortConfig={productSortConfig}/></th>
                          <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('trend')}>מגמה<SortIcon colKey="trend" sortConfig={productSortConfig}/></th>
                          {hasAnyMargin && <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('margin')}>רווח גולמי<SortIcon colKey="margin" sortConfig={productSortConfig}/></th>}
                          {hasAnyMargin && <th className="px-5 py-3.5 cursor-pointer select-none hover:text-blue-500" onClick={()=>requestProductSort('marginPct')}>% רווח<SortIcon colKey="marginPct" sortConfig={productSortConfig}/></th>}
                          <th className="px-5 py-3.5"></th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDarkMode?'divide-slate-700/50':'divide-slate-100'}`}>
                        {paginatedProducts.length>0 ? paginatedProducts.map(p=>(
                          <tr key={p.sku||p.name} className={`transition-colors ${isDarkMode?'hover:bg-slate-700/30':'hover:bg-slate-50/80'}`}>
                            <td className={`px-5 py-3.5 font-medium ${isDarkMode?'text-slate-100':'text-slate-800'}`}>
                              {p.name}
                              {p.sku && <span className={`ml-2 text-xs font-mono ${isDarkMode?'text-slate-500':'text-slate-400'}`}><SkuLink sku={p.sku}/></span>}
                              {inactiveSetApp.has(p.sku) && <InactiveBadge isDarkMode={isDarkMode}/>}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className={`inline-flex items-center justify-center px-1.5 h-6 rounded-lg text-xs font-bold ${p.abc==='A'?(isDarkMode?'bg-orange-500/20 text-orange-400':'bg-orange-100 text-orange-700'):p.abc==='B'?(isDarkMode?'bg-blue-500/20 text-blue-400':'bg-blue-100 text-blue-700'):(isDarkMode?'bg-slate-700 text-slate-400':'bg-slate-100 text-slate-500')}`} title={`${p.revPct.toFixed(1)}% מההכנסות · ${p.xyz==='X'?'ביקוש יציב':p.xyz==='Y'?'ביקוש משתנה':'ביקוש לא צפוי'} (CV)`}>{p.abc}{p.xyz}</span>
                            </td>
                            <td className="px-5 py-3.5">{p.totalQty.toLocaleString()}</td>
                            <td className={`px-5 py-3.5 font-bold tabular-nums ${isDarkMode?'text-emerald-400':'text-emerald-600'}`}>{formatCurrency(p.totalRev)}</td>
                            <td className="px-5 py-3.5">
                              {SalesTrendButton(p)}
                            </td>
                            {hasAnyMargin && <td className={`px-5 py-3.5 font-bold tabular-nums ${p.margin==null?(isDarkMode?'text-slate-600':'text-slate-300'):p.margin>=0?(isDarkMode?'text-emerald-400':'text-emerald-600'):'text-red-500'}`} title={p.costConverted?`עלות ב-${p.costConverted} — הומרה לפי השער שהוגדר בהגדרות`:undefined}>{p.margin!=null?<>{formatCurrency(p.margin)}{p.costConverted && <span className="text-[10px] font-normal opacity-60 mr-1">≈{currencySymbol(p.costConverted)}</span>}</>:(p.costCurrencyBlocked?`⚠ ${p.costCurrencyBlocked}`:'—')}</td>}
                            {hasAnyMargin && <td className={`px-5 py-3.5 text-xs font-medium ${p.marginPct==null?(isDarkMode?'text-slate-600':'text-slate-300'):p.marginPct>=0?'text-emerald-500':'text-red-500'}`}>{p.marginPct!=null?`${p.marginPct.toFixed(1)}%`:'—'}</td>}
                            <td className="px-5 py-3.5">
                              <button onClick={()=>jumpToProcurement(p.name)} title="עבור לתכנון רכש למוצר הזה — מלאי, כיסוי, תחזית ועונתיות"
                                className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors ${isDarkMode?'text-orange-400 hover:bg-orange-500/10':'text-orange-600 hover:bg-orange-50'}`}>
                                <ShoppingCart className="w-3.5 h-3.5"/> רכש
                              </button>
                            </td>
                          </tr>
                        )) : <tr><td colSpan={hasAnyMargin?8:6} className={`px-5 py-16 text-center text-sm ${isDarkMode?'text-slate-600':'text-slate-400'}`}>לא נמצאו נתונים</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className={`px-5 py-3.5 border-t flex justify-between items-center text-xs ${isDarkMode?'bg-slate-900/30 border-slate-700 text-slate-500':'bg-slate-50 border-slate-100 text-slate-500'}`}>
                    <span>מציג {sortedProductAggregates.length>0?(productPage-1)*itemsPerPage+1:0}–{Math.min(productPage*itemsPerPage,sortedProductAggregates.length)} מתוך {sortedProductAggregates.length.toLocaleString()}</span>
                    <div className="flex items-center gap-2">
                      <button onClick={()=>setProductPage(p=>Math.max(1,p-1))} disabled={productPage===1} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronRight className="w-3.5 h-3.5"/></button>
                      <span className="font-mono px-2">{productPage}/{productTotalPages||1}</span>
                      <button onClick={()=>setProductPage(p=>Math.min(productTotalPages,p+1))} disabled={productPage===productTotalPages||!productTotalPages} className={`p-1.5 rounded-lg disabled:opacity-30 ${isDarkMode?'hover:bg-slate-700':'hover:bg-slate-200'}`}><ChevronLeft className="w-3.5 h-3.5"/></button>
                    </div>
                  </div>
                </div>
                )}
              </div>
            )
          )}
        </main>
      </div>
    </div>
    </ProductCardCtx.Provider>
  );
};

export default App;
