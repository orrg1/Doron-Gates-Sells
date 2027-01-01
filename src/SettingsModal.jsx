// SettingsModal (split out of App.jsx — no behaviour change).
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
import { IDB_KEYS, idbGet } from './appShared.jsx';

// ─── SETTINGS MODAL ────────────────────────────────────
export const SettingsModal = ({ isOpen, onClose, apiKey, onSave, isDarkMode, exchangeRates, onSaveRates, legacyFiles }) => {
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
