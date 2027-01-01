// CustomersPage (split out of App.jsx — no behaviour change).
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
import { CustMarkChips, KPICard, PrioritySyncBar, SkuLink, SortIcon, compareSortKeys, formatCurrency, formatShort, smartMatch, sortKeyOf, useIsNarrow, useTableSort } from './appShared.jsx';

export const CustomersPage = ({ requestedTab = null, onRequestedTabHandled = null, monthlyData, productData, isDarkMode, fileNames, excludeCurrentMonth, priorityRange = null, fileCounts = {}, customerCards = {}, debtsById = {}, custMarks = { pol: {} }, onOpenDebts = null, onOpenCustomer = null, onSyncPriority = null, lastSyncAt = null, stoppedPairs = [], duePairs = [], watchOff = {}, offSet = new Set(), onToggleWatch = null, section = 'list', healthById = {}, excessOffers = [] }) => {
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
