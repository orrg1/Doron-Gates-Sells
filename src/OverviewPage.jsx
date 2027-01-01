// OverviewPage (split out of App.jsx — no behaviour change).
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
import { OVERVIEW_APP_KEYS, SkuLink, formatCurrency, formatShort, idbGet, readAppState } from './appShared.jsx';

export const OverviewPage = ({ isDarkMode, setActiveTab, onOpenCustomers = null, onOpenProc, onOpenCustomer = null, onGo = null, salesLines = [], stoppedCount = 0, dueCount = 0 }) => {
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
  const vsLY = (cur, prev, early = false) => {
    if (!sales.hasLastYear) return null;
    if (early) return <span className={`text-xs font-semibold ${muted}`}>מוקדם להשוות</span>;
    if (!prev) return null;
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
    ['החודש עד היום', formatShort(sales.mtd), vsLY(sales.mtd, sales.mtdLY, sales.mtdEarly), !sales.hasLastYear ? '' : sales.mtdEarly ? (sales.mtdWork ? `רק ${sales.mtdWork} ימי עבודה` : 'עוד אין ימי עבודה החודש') : `אשתקד ב-${sales.mtdWork} ימי עבודה ${formatShort(sales.mtdLY)}`],
    ['מתחילת השנה', formatShort(sales.ytd), vsLY(sales.ytd, sales.ytdLY, sales.ytdEarly), !sales.hasLastYear ? '' : sales.ytdEarly ? (sales.ytdWork ? `רק ${sales.ytdWork} ימי עבודה` : 'עוד אין ימי עבודה השנה') : `אשתקד ב-${sales.ytdWork} ימי עבודה ${formatShort(sales.ytdLY)}`],
    ['7 הימים האחרונים', formatShort(sales.week), vsLY(sales.week, sales.weekLY), sales.hasLastYear ? `אותם ימים לפני שנה ${formatShort(sales.weekLY)}` : ''],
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
