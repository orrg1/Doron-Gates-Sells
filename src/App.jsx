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
import { applyCardNames, applyCustomerNames, WALKIN_NAME, activeWatchOff, lineNote, productReturns, inactiveSkusOf, inactiveWithStock, salesOverview, dueToReorder, supplierReturns, orderCalendar, priceCheck, stoppedBuying, linkShipmentsToPOs, productStartDates, supplierOnTime, returnsAnalysis, brandsAnalysis, purchasePriceHistory, priceIncreases, supplierPriceIndex, stockTimelines, stockoutSummary, detectOutliers, saleLineId, supplierLeadTimes, applyInventory, applyOpenOrders, mergeLinesSince, HebrewMonthsMap, HebrewMonthsReverse, excelDateToJS, normalizeDate, getDateVal, dropPartialMonth, monthsDiff, parsePriorityOrders, parseInventoryFile, parseCustomerMonthlyFile, parseCustomerProductFile, MONTH_FULL_LABELS, MONTH_ABBR_LABELS_SHORT, parseFlexDate, DAY_MS, startOfToday, SERVICE_LEVEL, calcOrderPlan, normHeader, findHeaderRow, colIndex, toIsoDate, isoToDisplay, isoToMonthKey, daysBetween, num, normCurrency, isJunkSku, linesCoverage, linesRange, NON_PRODUCT_LABEL, mergeLinesIntoMonthly, customerMonthlyFromLines, customerProductsFromLines, PROC_FILE_SIGNATURES, detectProcFileType, parseSalesLines, parsePurchaseLines, parseShipments, shipmentStage, SHIP_NAME_STOP, matchShipSupplier, withShipMarks, shipDeliveryText, SHIP_TRUCK_TYPES, mergeShipmentFile, withShipSups, shipExtraSups, MANUAL_SHIP_STEPS, SHIP_CARRIERS_MANUAL, guessCarrier, manualTrackUrl, manualToShipments, manualLate } from './core/data.js';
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
import { AIModal, AREA_TABS, Autocomplete, COLORS, CatalogPage, ChatWindow, CustMarksPage, CustomerCard, DataHygienePage, DebtsPage, EmptyState, GlobalSearch, IDB_KEYS, InactiveBadge, KPICard, NAV_SHORT, NavPinsEditor, OVERVIEW_APP_KEYS, PrioritySyncBar, ProductCardCtx, SkuLink, SortIcon, StockCountPage, YearCountPage, callGemini, compareSortKeys, currencySymbol, formatCurrency, formatShort, geminiChatWithTools, idbDelete, idbGet, idbSet, parseCSV, processRow, readAppState, smartMatch, sortKeyOf, trashClear, trashGet, trashSet, useIsNarrow, useTableSort } from './appShared.jsx';
import { ProcurementPage } from './ProcurementPage.jsx';
import { CustomersPage } from './CustomersPage.jsx';
import { OverviewPage } from './OverviewPage.jsx';
import { SettingsModal } from './SettingsModal.jsx';

// Kept mounted (hidden) after first use — re-render only when a non-function prop changes
// (the function props are App's setters and small wrappers around them).
const ProcurementPageMemo = React.memo(ProcurementPage, (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { if (typeof a[k] === 'function' && typeof b[k] === 'function') continue; if (a[k] !== b[k]) return false; }
  return true;
});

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
    months = dropPartialMonth(months, excludeCurrentMonth, 2);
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
