// ─── Sync center: every Priority sync and everything about them, in one place ─────────────
// Opened from the "סנכרן מ-Priority" button. The syncs run on the server (Edge Function
// "priority-sync"); this screen starts them (all of it, or one part), follows a running job,
// and shows: health, the monthly row quota (Priority counts the rows it returns), what runs by
// itself and when, the history, and the quota settings.
import { useState, useEffect, useCallback, useRef } from 'react';
import { X, Activity, Loader2, AlertTriangle, CheckCircle2, ChevronDown, Clock, Gauge, History, Settings2, Zap, RefreshCw } from 'lucide-react';
import { supabase, flushAll } from './cloud.js';
import { SYNC_PARTS, QUICK_PARTS, NIGHTLY_PARTS, WEEKLY_PARTS, SYNC_MONTH_OPTIONS, OVERLAP_DAYS } from './core/priorityPull.js';

const STATE_KEYS = ['prioritySyncStatus', 'prioritySyncAlert', 'priorityQuota', 'priorityQuotaBlocked', 'priorityAuthBlocked', 'prioritySyncThrough', 'prioritySyncMonths', 'prioritySyncMonthsDone', 'shipMailCheck', 'shipMailLast', 'alertsEnabled', 'prioritySyncAt', 'priorityApiExpiry', 'backupLast'];
const SOURCE_LABEL = { nightly: 'סנכרון לילי', weekly: 'סנכרון שבועי', manual: 'סנכרון ידני', itemcard: 'כרטיס פריט (מחירים)', ai: 'עוזר AI', site: 'אחר באתר' };
const PART_LABEL = { ...Object.fromEntries(Object.entries(SYNC_PARTS).map(([k, v]) => [k, v.label])), newCustomers: 'לקוחות חדשים', LOGPART: 'מחירי פריט', CUSTOMERS: 'מחירונים', other: 'אחר' };
const WINDOWS = [[3, '3 ימים'], [7, 'שבוע'], [30, 'חודש'], [OVERLAP_DAYS, `${OVERLAP_DAYS} יום`], [90, '3 חודשים'], [365, 'שנה'], ['full', 'הכל (לפי ההגדרה)']];
const DEFAULT_LIMIT = 1_000_000;

const parseVal = (v) => { try { return JSON.parse(v); } catch { return v; } };
const fmtN = (n) => Math.round(Number(n) || 0).toLocaleString('he-IL');
const fmtT = (iso) => iso ? new Date(iso).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const ago = (iso) => {
  if (!iso) return 'עוד לא';
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  return m < 2 ? 'עכשיו' : m < 60 ? `לפני ${Math.round(m)} דק׳` : m < 48 * 60 ? `לפני ${Math.round(m / 60)} שע׳` : `לפני ${Math.round(m / 1440)} ימים`;
};
const israelToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
const invokeErr = async (error) => { let msg = error.message; try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* generic */ } return msg; };
const jobRows = (job) => (job?.steps || []).reduce((n, s) => n + (s.rows || 0), 0);
const jobLabel = (job) => job?.plan?.label || (job?.trigger === 'nightly' ? 'סנכרון לילי' : job?.kind === 'full' ? 'סנכרון מלא' : 'סנכרון ידני');

// Rough row estimate for a set of parts: the last measured run of each part, else the defaults.
export const estimateRows = (parts, status, { months = 24 } = {}) => {
  const st = status?.parts || {};
  let n = 0;
  for (const [p, v] of Object.entries(parts || {})) {
    if (!v) continue;
    if (p === 'newCustomers') { n += 20; continue; }
    const def = SYNC_PARTS[p]; if (!def) continue;
    if (def.windowed) {
      const days = v === 'full' ? months * 30.5 : Number(v) || 3;
      const m = st[p];
      const perDay = m?.rows && Number(m.window) > 0 ? m.rows / Number(m.window) : def.perDay;
      n += perDay * days;
    } else if (p === 'stock' && parts.items) continue;
    else n += st[p]?.rows || def.est;
  }
  return Math.round(n);
};

// ── the hook: status (small, always loaded for full users), the running job, starting syncs ──
export function usePrioritySync({ enabled = true, onDone } = {}) {
  const [state, setState] = useState({});
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState(null);       // the job being followed
  const [msg, setMsg] = useState('');
  const following = useRef(false);

  const loadState = useCallback(async () => {
    const { data } = await supabase.from('app_state').select('key,value,updated_at').in('key', STATE_KEYS);
    const out = {};
    (data || []).forEach(r => { out[r.key] = parseVal(r.value); });
    setState(out);
    return out;
  }, []);

  const follow = useCallback(async (id) => {
    if (following.current) return;
    following.current = true; setBusy(true);
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const t0 = Date.now();
    try {
      for (;;) {
        const { data: j, error } = await supabase.from('sync_jobs').select('id,kind,trigger,status,log,steps,plan,lease_until,error,created_at,finished_at').eq('id', id).maybeSingle();
        if (error || !j) throw new Error(error?.message || 'הסנכרון לא נמצא בשרת');
        setJob(j);
        if (j.status === 'done' || j.status === 'error') {
          if (j.status === 'error') { setMsg(`הסנכרון נכשל: ${j.error || ''}`); await loadState(); return; }
          setMsg('טוען את הנתונים החדשים…');
          onDone?.(new Date(j.finished_at || Date.now()).getTime());
          await flushAll();
          window.location.reload();
          return;
        }
        // drive the job while the page is open (the scheduler also does, once a minute)
        const leased = j.lease_until && new Date(j.lease_until) > new Date();
        if (!leased) {
          const { error: e2 } = await supabase.functions.invoke('priority-sync', { body: { action: 'tick' } });
          if (e2 && Date.now() - t0 > 20 * 60000) throw new Error(e2.message);
        } else await sleep(3000);
      }
    } catch (e) {
      setMsg(`הסנכרון נכשל: ${e.message || e}`);
    } finally { following.current = false; setBusy(false); }
  }, [loadState, onDone]);

  // on load: the status (for the red banner) and a job that is already running (nightly, another computer)
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        await loadState();
        const { data } = await supabase.from('sync_jobs').select('id').in('status', ['queued', 'running']).order('id', { ascending: false }).limit(1);
        if (!cancelled && data?.length) follow(data[0].id);
      } catch { /* not signed in / offline */ }
    })();
    return () => { cancelled = true; };
  }, [enabled, loadState, follow]);

  // start: { parts, label, months?, force? } → { started } | { needForce:'blocked'|'near', used, limit, pct }
  const start = useCallback(async ({ parts, label, months, force = false }) => {
    if (busy) return { error: 'סנכרון כבר רץ' };
    setMsg('');
    const { data: sess } = await supabase.auth.getSession();
    if (!sess?.session) return { error: 'הסנכרון מ-Priority דורש התחברות.' };
    await flushAll(); // settings typed a moment ago (months back, quota) reach the server first
    const { data, error } = await supabase.functions.invoke('priority-sync', { body: { action: 'start', parts, label, months, force } });
    if (error) return { error: await invokeErr(error) };
    if (data?.needForce) return data;
    setJob({ id: data.id, status: 'queued', log: [`${label} — מתחיל…`], steps: [], plan: { label, parts } });
    follow(data.id);
    return { started: data.id, existing: data.existing };
  }, [busy, follow]);

  const clearQuota = useCallback(async () => {
    const { error } = await supabase.functions.invoke('priority-sync', { body: { action: 'quota-clear' } });
    if (error) throw new Error(await invokeErr(error));
    await loadState();
  }, [loadState]);

  const clearAuth = useCallback(async () => {
    const { error } = await supabase.functions.invoke('priority-sync', { body: { action: 'auth-clear' } });
    if (error) throw new Error(await invokeErr(error));
    await loadState();
  }, [loadState]);
  // the breaker: Priority refused the site's login (expired / locked) — every Priority call is paused
  const authBlocked = state.priorityAuthBlocked?.until && Date.parse(state.priorityAuthBlocked.until) > Date.now() ? state.priorityAuthBlocked : null;
  // something to show in red: an open problem, or no good sync for 30 hours
  const lastOk = state.prioritySyncStatus?.lastOk || null;
  const blocked = state.priorityQuotaBlocked?.until && state.priorityQuotaBlocked.until > israelToday() ? state.priorityQuotaBlocked : null;
  const problem = authBlocked ? 'פריוריטי סירב להתחברות של האתר (פג תוקף או נעול) — הפניות לפריוריטי מושהות'
    : state.prioritySyncAlert?.open ? state.prioritySyncAlert.text
    : blocked ? 'נגמרה מכסת שורות הקריאה החודשית בפריוריטי — הסנכרונים מושהים'
    : (lastOk && Date.now() - Date.parse(lastOk) > 30 * 3600_000) ? 'הסנכרון האחרון שהצליח היה לפני יותר מיום' : null;
  return { state, busy, job, msg, start, follow, loadState, clearQuota, clearAuth, authBlocked, problem, lastOk, blocked };
}

// ── the red line at the top of the site ──
export const SyncBanner = ({ sync, isDarkMode, onOpen }) => {
  if (!sync.problem || sync.busy) return null;
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm border-b ${isDarkMode ? 'bg-red-500/15 border-red-500/30 text-red-200' : 'bg-red-50 border-red-200 text-red-800'}`}>
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span className="font-semibold">{sync.problem}</span>
      <span className="opacity-80">{sync.lastOk ? `הנתונים מעודכנים ל-${fmtT(sync.lastOk)}` : ''}</span>
      <button type="button" onClick={onOpen} className="font-bold underline">למרכז הסנכרונים</button>
    </div>
  );
};

// ── pieces of the screen (module level: never define components inside components) ──
const Section = ({ icon: Icon, title, children, isDarkMode, right = null }) => (
  <section className={`rounded-2xl border p-4 ${isDarkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-white border-slate-200'}`}>
    <div className="flex items-center gap-2 mb-3">
      <Icon className="w-4 h-4 text-blue-500 shrink-0" />
      <h3 className={`font-bold text-sm flex-1 ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{title}</h3>
      {right}
    </div>
    {children}
  </section>
);

const Bar = ({ pct, isDarkMode, tone }) => (
  <div className={`h-2.5 rounded-full overflow-hidden ${isDarkMode ? 'bg-slate-700' : 'bg-slate-100'}`}>
    <div className={`h-full rounded-full ${tone || (pct >= 95 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500')}`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 1 : 0, pct))}%` }} />
  </div>
);

export default function SyncCenter({ open, onClose, sync, isDarkMode }) {
  const [usage, setUsage] = useState(null);   // rows of priority_usage, this month
  const [jobs, setJobs] = useState(null);
  const [openJob, setOpenJob] = useState(null);
  const [win, setWin] = useState({ sales: 3, purch: 3 });
  const [months, setMonths] = useState(() => { try { return Number(localStorage.getItem('prioritySyncMonths')) || 24; } catch { return 24; } });
  const [quotaForm, setQuotaForm] = useState(null);
  const [note, setNote] = useState('');
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const strong = isDarkMode ? 'text-slate-100' : 'text-slate-800';
  const card = isDarkMode ? 'border-slate-700 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60';
  const btn = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold';
  const btnSec = `${btn} border ${isDarkMode ? 'border-slate-600 text-slate-200 hover:bg-slate-700' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`;

  const loadAll = useCallback(async () => {
    sync.loadState().catch(() => {});
    const first = israelToday().slice(0, 8) + '01';
    const [u, j] = await Promise.all([
      supabase.from('priority_usage').select('day,source,part,rows,calls').gte('day', first),
      supabase.from('sync_jobs').select('id,kind,trigger,status,created_at,finished_at,error,plan,steps,log,requested_by').order('id', { ascending: false }).limit(20),
    ]);
    setUsage(u.data || []);
    setJobs(j.data || []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (open) loadAll(); }, [open, loadAll]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;

  const st = sync.state || {};
  const status = st.prioritySyncStatus || {};
  const limit = Number(st.priorityQuota?.limit) || DEFAULT_LIMIT;
  const warnPct = Number(st.priorityQuota?.warnPct) || 80;
  const used = (usage || []).reduce((n, r) => n + Number(r.rows || 0), 0);
  const pct = used / limit * 100;
  const today = israelToday();
  const dayOfMonth = Number(today.slice(8, 10));
  const daysInMonth = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
  const projected = dayOfMonth >= 3 ? used / dayOfMonth * daysInMonth : null;
  const bySource = {}, byPart = {}, byDay = {};
  (usage || []).forEach(r => {
    const n = Number(r.rows || 0);
    bySource[r.source] = (bySource[r.source] || 0) + n;
    byPart[r.part] = (byPart[r.part] || 0) + n;
    byDay[r.day] = (byDay[r.day] || 0) + n;
  });
  const maxDay = Math.max(1, ...Object.values(byDay));
  const doneMonths = Number(st.prioritySyncMonthsDone) || 24;

  const run = async (parts, label, { confirmText = null } = {}) => {
    setNote('');
    const est = estimateRows(parts, status, { months });
    if (confirmText && !window.confirm(`${confirmText}\n\nצפוי לקרוא כ-${fmtN(est)} שורות (${(est / limit * 100).toFixed(1)}% מהמכסה החודשית). להמשיך?`)) return;
    let r = await sync.start({ parts, label, months });
    if (r?.needForce === 'auth') {
      if (!window.confirm(`פריוריטי סירב להתחברות של האתר (${r.authBlocked?.msg || ''}), ולכן הפניות לפריוריטי מושהות.\n\nלהמשיך רק אם המשתמש כבר תקין (התוקף הוארך / הנעילה שוחררה) — כל ניסיון כושל מקרב נעילה.\n\nלחדש ולהריץ?`)) return;
      r = await sync.start({ parts, label, months, force: true });
    }
    if (r?.needForce) {
      const why = r.needForce === 'blocked'
        ? `הסנכרונים מושהים כי נגמרה מכסת השורות החודשית בפריוריטי (עד ${r.blocked?.until || 'תחילת החודש'}).\nאם הגדלתם את המכסה — אפשר להמשיך.`
        : `נוצלו כבר ${Math.round(r.pct)}% מהמכסה החודשית (${fmtN(r.used)} מתוך ${fmtN(r.limit)}).`;
      if (!window.confirm(`${why}\n\n${label} צפוי לקרוא כ-${fmtN(est)} שורות. להמשיך בכל זאת?`)) return;
      r = await sync.start({ parts, label, months, force: true });
    }
    if (r?.error) setNote(`לא הצליח: ${r.error}`);
    else if (r?.existing) setNote('כבר רץ סנכרון — מציג אותו');
  };

  const quickJob = status.lastJob?.ok && status.lastJob?.label === 'סנכרון מהיר' && Date.now() - Date.parse(status.lastJob.at) < 3600_000 ? status.lastJob : null;
  const partCard = (id) => {
    const def = SYNC_PARTS[id];
    const s = status.parts?.[id] || {};
    const windowed = def.windowed;
    const parts = windowed ? { [id]: win[id] } : { [id]: true };
    const est = estimateRows(parts, status, { months });
    const winLabel = (v) => (WINDOWS.find(w => w[0] === v) || [])[1] || `${v} ימים`;
    return (
      <div key={id} className={`rounded-xl border p-3 flex flex-col gap-2 ${card}`}>
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className={`font-bold text-sm ${strong}`}>{def.label}</p>
            <p className={`text-xs ${muted}`}>{def.desc}</p>
          </div>
          {s.error ? <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" aria-label="נכשל בפעם האחרונה" /> : s.at ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-label="תקין" /> : null}
        </div>
        <p className={`text-xs ${muted}`}>
          עודכן: <b className={strong}>{ago(s.at)}</b>{s.at ? ` (${fmtT(s.at)})` : ''}
          {s.rows != null && <> · {fmtN(s.rows)} שורות{windowed && s.window ? ` (${winLabel(s.window)})` : ''}</>}
          {s.viaItems && !s.rows && <> · דרך כרטיסי פריטים</>}
        </p>
        {s.error && <p className={`text-xs ${isDarkMode ? 'text-red-300' : 'text-red-700'}`}>בפעם האחרונה נכשל: {String(s.error).slice(0, 140)}</p>}
        <div className="flex flex-wrap items-center gap-2 mt-auto">
          {windowed && (
            <label className={`text-xs ${muted} inline-flex items-center gap-1`}>תקופה:
              <select value={win[id]} onChange={e => setWin(w => ({ ...w, [id]: e.target.value === 'full' ? 'full' : Number(e.target.value) }))} disabled={sync.busy}
                className={`px-1.5 py-1 rounded border text-xs ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-200' : 'bg-white border-slate-300'}`}>
                {WINDOWS.map(([v, l]) => <option key={v} value={v}>{l === 'הכל (לפי ההגדרה)' ? `הכל (${months} חודשים)` : `${l} אחורה`}</option>)}
              </select>
            </label>
          )}
          <span className={`text-[11px] ${muted}`}>~{fmtN(est)} שורות</span>
          <div className="flex-1" />
          <button type="button" disabled={sync.busy} onClick={() => run(parts, `סנכרון ${def.label}`, { confirmText: est > 20000 ? `סנכרון ${def.label}${windowed ? ` — ${winLabel(win[id])}` : ''}` : null })}
            className={`${btnSec} ${sync.busy ? 'opacity-50 cursor-not-allowed' : ''}`}><RefreshCw className="w-3.5 h-3.5" />סנכרן</button>
        </div>
      </div>
    );
  };

  const job = sync.job;
  const jobDone = (job?.steps || []).filter(s => s.done).length, jobTotal = (job?.steps || []).length;
  const alert = st.prioritySyncAlert;
  const blocked = sync.blocked;
  const saveQuota = () => {
    const l = Math.round(Number(quotaForm.limit)), w = Math.round(Number(quotaForm.warnPct));
    if (!(l >= 1000) || !(w >= 10 && w <= 99)) { setNote('מכסה: מספר שורות (לפחות 1,000) ואחוז אזהרה בין 10 ל-99'); return; }
    try { localStorage.setItem('priorityQuota', JSON.stringify({ limit: l, warnPct: w })); } catch { /* sent below */ }
    flushAll().then(() => sync.loadState()).catch(() => {});
    setQuotaForm(null); setNote('נשמר');
  };
  const setMonthsSaved = (m) => { setMonths(m); try { localStorage.setItem('prioritySyncMonths', String(m)); } catch { /* sent with the sync */ } };
  const alertsOn = st.alertsEnabled !== false;
  const mail = st.shipMailCheck;

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center sm:p-4 bg-black/60" role="dialog" aria-modal="true" aria-label="מרכז הסנכרונים"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div dir="rtl" className={`w-full sm:max-w-4xl h-[100dvh] sm:h-[calc(100dvh-2rem)] flex flex-col sm:rounded-2xl overflow-hidden shadow-2xl ${isDarkMode ? 'bg-slate-900' : 'bg-slate-50'}`}>
        <div className={`shrink-0 flex items-center gap-3 px-4 py-3 border-b ${isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
          <Activity className="w-5 h-5 text-emerald-500" />
          <div className="flex-1 min-w-0">
            <h2 className={`font-bold ${strong}`}>מרכז הסנכרונים — Priority</h2>
            <p className={`text-xs ${muted}`}>קריאה בלבד — שום דבר לא נשלח לפריוריטי</p>
          </div>
          <button type="button" onClick={loadAll} className={`p-2 rounded-full ${isDarkMode ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-500 hover:bg-slate-100'}`} aria-label="רענן"><RefreshCw className="w-4 h-4" /></button>
          <button type="button" onClick={onClose} autoFocus className={`p-2 rounded-full ${isDarkMode ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-500 hover:bg-slate-100'}`} aria-label="סגור"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-3">
          {/* 0. the breaker */}
          {sync.authBlocked && (
            <div role="alert" className={`rounded-2xl border p-4 ${isDarkMode ? 'bg-red-500/10 border-red-500/40 text-red-100' : 'bg-red-50 border-red-200 text-red-900'}`}>
              <p className="font-bold flex items-center gap-2"><AlertTriangle className="w-5 h-5" />פריוריטי סירב להתחברות של האתר — כל הפניות לפריוריטי מושהות</p>
              <p className="text-sm mt-1">הסיבה מפריוריטי: <b dir="ltr">{sync.authBlocked.msg}</b> ({fmtT(sync.authBlocked.at)}).</p>
              <p className="text-sm mt-1">כדי לא לגרום לנעילת המשתמש (כל ניסיון כושל נספר), האתר לא פונה לפריוריטי עד {fmtT(sync.authBlocked.until)}, או עד שתחדש כאן. בדוק בפריוריטי שמשתמש ה-API בתוקף ולא נעול, ואז לחץ "חדש".</p>
              <button type="button" className={`${btn} mt-2 text-white bg-red-600 hover:bg-red-700`}
                onClick={async () => { if (window.confirm('לחדש את הפניות לפריוריטי? כדאי רק אחרי שהמשתמש תוקן — אם עדיין לא, הניסיון הבא יקרב נעילה.')) { try { await sync.clearAuth(); setNote('הפניות לפריוריטי חודשו — הסנכרון הבא יבדוק'); } catch (e) { setNote(`לא הצליח: ${e.message}`); } } }}>
                המשתמש תקין — חדש פניות לפריוריטי</button>
            </div>
          )}
          {/* 1. health */}
          {(alert?.open || blocked) && !sync.busy ? (
            <div role="alert" className={`rounded-2xl border p-4 ${isDarkMode ? 'bg-red-500/10 border-red-500/40 text-red-100' : 'bg-red-50 border-red-200 text-red-900'}`}>
              <p className="font-bold flex items-center gap-2"><AlertTriangle className="w-5 h-5" />{alert?.open ? alert.text : 'נגמרה מכסת שורות הקריאה החודשית בפריוריטי'}</p>
              <p className="text-sm mt-1">
                {sync.lastOk ? `הנתונים מעודכנים ל-${fmtT(sync.lastOk)} (${ago(sync.lastOk)}). ` : ''}
                {alert?.open && alert.since ? `התקלה מאז ${fmtT(alert.since)}. ` : ''}
                {blocked ? `הסנכרונים מושהים עד ${blocked.until.split('-').reverse().join('/')} — אז המכסה מתחדשת.` : 'מה שנכשל יושלם אוטומטית בסנכרון הבא שיצליח.'}
              </p>
              {blocked && <button type="button" className={`${btn} mt-2 text-white bg-red-600 hover:bg-red-700`}
                onClick={async () => { if (window.confirm('להמשיך את הסנכרונים כבר עכשיו? כדאי רק אם המכסה בפריוריטי הוגדלה.')) { try { await sync.clearQuota(); setNote('הסנכרונים יפעלו שוב'); } catch (e) { setNote(`לא הצליח: ${e.message}`); } } }}>
                המשך סנכרונים (הגדלנו את המכסה)</button>}
            </div>
          ) : (
            <div className={`rounded-2xl border p-4 flex items-center gap-3 ${isDarkMode ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'}`}>
              <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
              <div className="flex-1">
                <p className={`font-bold ${strong}`}>{sync.busy ? 'סנכרון רץ עכשיו' : 'הסנכרון תקין'}</p>
                <p className={`text-sm ${muted}`}>סנכרון אחרון שהצליח: {sync.lastOk ? `${fmtT(sync.lastOk)} (${ago(sync.lastOk)})` : 'עוד לא נרשם'}{status.lastJob?.label ? ` · ${status.lastJob.label}` : ''}</p>
              </div>
            </div>
          )}

          {/* running job */}
          {(sync.busy || sync.msg) && (
            <div className={`rounded-2xl border p-4 space-y-2 ${isDarkMode ? 'bg-blue-500/10 border-blue-500/30' : 'bg-blue-50 border-blue-200'}`} role="status" aria-live="polite">
              <p className={`font-bold text-sm flex items-center gap-2 ${strong}`}>{sync.busy && <Loader2 className="w-4 h-4 animate-spin" />}{jobLabel(job)}{jobTotal ? ` · ${jobDone}/${jobTotal} חלקים` : ''}{job ? ` · ${fmtN(jobRows(job))} שורות` : ''}</p>
              {jobTotal > 0 && <Bar pct={jobDone / jobTotal * 100} isDarkMode={isDarkMode} tone="bg-blue-600" />}
              <ul className={`text-xs space-y-0.5 ${muted}`}>{(job?.log || []).slice(-6).map((t, i) => <li key={i}>• {t}</li>)}</ul>
              {sync.msg && <p className={`text-sm font-semibold ${strong}`}>{sync.msg}</p>}
            </div>
          )}

          {/* API user validity + nightly backup */}
          {(() => {
            const exp = sync.state.priorityApiExpiry?.date || '';
            const days = exp ? Math.round((Date.parse(exp + 'T00:00:00Z') - Date.parse(israelToday() + 'T00:00:00Z')) / 86400000) : null;
            const bk = sync.state.backupLast;
            const tone = days == null ? muted : days < 0 ? 'text-red-600 font-bold' : days <= 14 ? 'text-amber-600 font-bold' : muted;
            return (
              <div className={`rounded-xl border p-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs ${card}`}>
                <label className={`flex items-center gap-2 ${muted}`}>תוקף משתמש ה-API בפריוריטי עד
                  <input type="date" defaultValue={exp} key={exp}
                    onChange={async (e) => {
                      const v = e.target.value;
                      const { error } = await supabase.functions.invoke('priority-sync', { body: { action: 'set-api-expiry', date: v } });
                      if (error) setNote(`לא נשמר: ${await invokeErr(error)}`); else { setNote(v ? 'התאריך נשמר — תזכורת במייל הבוקר שבועיים לפני' : 'התאריך נמחק'); sync.loadState(); }
                    }}
                    className={`px-2 py-1 rounded border text-xs ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-white border-slate-300'}`} /></label>
                <span className={tone}>{days == null ? 'לא הוזן — כדאי להזין כדי לקבל תזכורת לפני שפג' : days < 0 ? `פג לפני ${-days} ימים` : `עוד ${days} ימים${days <= 14 ? ' — להאריך בפריוריטי' : ''}`}</span>
                <span className={`ms-auto ${muted}`} title="כל לילה נשמר עותק של מה שהוזן ידנית באתר (הגדרות, הערות, ספירת מלאי, הרשאות) — 30 יום אחורה">
                  גיבוי לילי: {bk?.error ? <b className="text-red-600">נכשל ({bk.error})</b> : bk?.at ? new Date(bk.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'עוד לא רץ'}
                </span>
              </div>
            );
          })()}

          {/* 2. quota */}
          <Section icon={Gauge} title="מכסת שורות קריאה — החודש" isDarkMode={isDarkMode}
            right={<button type="button" className={`text-xs underline ${muted}`} onClick={() => setQuotaForm({ limit, warnPct })}>הגדרות מכסה</button>}>
            {usage == null ? <p className={`text-sm ${muted}`}><Loader2 className="w-4 h-4 inline animate-spin" /> טוען…</p> : <>
              <div className="flex flex-wrap items-baseline gap-x-3 mb-2">
                <span className={`text-2xl font-bold ${strong}`}>{fmtN(used)}</span>
                <span className={`text-sm ${muted}`}>מתוך {fmtN(limit)} שורות · {pct.toFixed(1)}%</span>
                {projected != null && <span className={`text-xs ${muted}`}>· בקצב הזה עד סוף החודש: ~{fmtN(projected)} ({(projected / limit * 100).toFixed(0)}%)</span>}
              </div>
              <Bar pct={pct} isDarkMode={isDarkMode} />
              <p className={`text-[11px] mt-1 ${muted}`}>אזהרה במייל ב-{warnPct}% · מעל 95% האתר מבקש אישור לפני סנכרונים כבדים · המונה סופר רק את מה שהאתר קורא (משתמשי API אחרים צורכים מאותה מכסה)</p>
              {quotaForm && (
                <div className={`mt-3 rounded-xl border p-3 flex flex-wrap items-end gap-3 ${card}`}>
                  <label className={`text-xs ${muted} flex flex-col gap-1`}>מכסה חודשית (שורות)
                    <input type="number" min="1000" step="1000" value={quotaForm.limit} onChange={e => setQuotaForm(f => ({ ...f, limit: e.target.value }))}
                      className={`w-36 px-2 py-1.5 rounded border text-sm ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-white border-slate-300'}`} /></label>
                  <label className={`text-xs ${muted} flex flex-col gap-1`}>אזהרה במייל ב-%
                    <input type="number" min="10" max="99" value={quotaForm.warnPct} onChange={e => setQuotaForm(f => ({ ...f, warnPct: e.target.value }))}
                      className={`w-20 px-2 py-1.5 rounded border text-sm ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-100' : 'bg-white border-slate-300'}`} /></label>
                  <button type="button" onClick={saveQuota} className={`${btn} text-white bg-blue-600 hover:bg-blue-700`}>שמור</button>
                  <button type="button" onClick={() => setQuotaForm(null)} className={btnSec}>ביטול</button>
                </div>
              )}
              {used > 0 && (
                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  <div>
                    <p className={`text-xs font-bold mb-1.5 ${strong}`}>לפי מקור</p>
                    {Object.entries(bySource).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                      <div key={k} className="mb-1.5">
                        <div className={`flex justify-between text-xs ${muted}`}><span>{SOURCE_LABEL[k] || k}</span><span>{fmtN(n)} · {(n / used * 100).toFixed(0)}%</span></div>
                        <Bar pct={n / used * 100} isDarkMode={isDarkMode} tone="bg-blue-500" />
                      </div>
                    ))}
                    <p className={`text-xs font-bold mt-3 mb-1.5 ${strong}`}>לפי סוג נתונים</p>
                    {Object.entries(byPart).sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                      <div key={k} className={`flex justify-between text-xs ${muted}`}><span>{PART_LABEL[k] || k}</span><span>{fmtN(n)}</span></div>
                    ))}
                  </div>
                  <div>
                    <p className={`text-xs font-bold mb-1.5 ${strong}`}>לפי יום</p>
                    <div className="flex items-end gap-[3px] h-28" role="img" aria-label="שורות שנקראו בכל יום החודש">
                      {Array.from({ length: daysInMonth }, (_, i) => {
                        const d = `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
                        const n = byDay[d] || 0;
                        return <div key={d} title={`${i + 1}/${today.slice(5, 7)} — ${fmtN(n)} שורות`} className={`flex-1 rounded-t ${d === today ? 'bg-blue-600' : n ? 'bg-blue-400' : isDarkMode ? 'bg-slate-700' : 'bg-slate-200'}`}
                          style={{ height: `${n ? Math.max(4, n / maxDay * 100) : 3}%` }} />;
                      })}
                    </div>
                    <div className={`flex justify-between text-[10px] mt-1 ${muted}`}><span>1</span><span>{daysInMonth}</span></div>
                  </div>
                </div>
              )}
              {used === 0 && <p className={`text-xs mt-2 ${muted}`}>עוד לא נספרו שורות החודש.</p>}
            </>}
          </Section>

          {/* 3. sync now */}
          <Section icon={Zap} title="סנכרון עכשיו" isDarkMode={isDarkMode}>
            <div className={`rounded-xl border p-3 flex flex-wrap items-center gap-3 ${isDarkMode ? 'border-blue-500/40 bg-blue-500/5' : 'border-blue-200 bg-blue-50/60'}`}>
              <div className="flex-1 min-w-[200px]">
                <p className={`font-bold text-sm ${strong}`}>סנכרון מהיר</p>
                <p className={`text-xs ${muted}`}>מלאי, הזמנות רכש פתוחות וחשבוניות של הימים האחרונים (ומה שלא סונכרן מאז הפעם הקודמת) · ~{fmtN(estimateRows(QUICK_PARTS, status))} שורות</p>
                {quickJob && <p className={`text-xs mt-0.5 ${isDarkMode ? 'text-emerald-300' : 'text-emerald-700'}`}>כבר מעודכן — סנכרון מהיר רץ {ago(quickJob.at)}</p>}
              </div>
              <button type="button" disabled={sync.busy} onClick={() => run(QUICK_PARTS, 'סנכרון מהיר')}
                className={`${btn} ${quickJob ? btnSec : 'text-white bg-blue-600 hover:bg-blue-700'} ${sync.busy ? 'opacity-50 cursor-not-allowed' : ''}`}>
                {sync.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}{quickJob ? 'סנכרן בכל זאת' : 'סנכרן עכשיו'}
              </button>
            </div>
            {note && <p role="status" className={`text-sm mt-2 font-semibold ${strong}`}>{note}</p>}
            <p className={`text-xs font-bold mt-4 mb-2 ${strong}`}>סנכרון של חלק אחד</p>
            <div className="grid sm:grid-cols-2 gap-3">{Object.keys(SYNC_PARTS).map(partCard)}</div>

            <details className={`mt-4 rounded-xl border ${card}`}>
              <summary className={`cursor-pointer select-none px-3 py-2 text-sm font-semibold flex items-center gap-2 ${strong}`}><ChevronDown className="w-4 h-4" />מתקדם — סנכרון מלא</summary>
              <div className="px-3 pb-3 space-y-2">
                <p className={`text-xs ${muted}`}>קורא מחדש את כל הנתונים: כל כרטיסי הפריטים והלקוחות, וכל החשבוניות {months} חודשים אחורה. בדרך כלל לא צריך — ההיסטוריה כבר שמורה, והסנכרונים האוטומטיים משלימים כל מה שהשתנה. כדאי רק אם משהו נראה לא נכון בנתונים הישנים.</p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className={`text-xs ${muted} inline-flex items-center gap-1`}>כמה זמן אחורה:
                    <select value={months} onChange={e => setMonthsSaved(Number(e.target.value))} disabled={sync.busy}
                      className={`px-1.5 py-1 rounded border text-xs ${isDarkMode ? 'bg-slate-900 border-slate-600 text-slate-200' : 'bg-white border-slate-300'}`}>
                      {SYNC_MONTH_OPTIONS.map(m => <option key={m} value={m}>{m} חודשים</option>)}
                    </select>
                  </label>
                  <span className={`text-xs ${muted}`}>~{fmtN(estimateRows({ items: true, customers: true, poOpen: true, sales: 'full', purch: 'full' }, status, { months }))} שורות</span>
                  <button type="button" disabled={sync.busy} className={`${btnSec} ${sync.busy ? 'opacity-50 cursor-not-allowed' : ''}`}
                    onClick={() => run({ items: true, customers: true, poOpen: true, sales: 'full', purch: 'full' }, 'סנכרון מלא', { confirmText: `סנכרון מלא — ${months} חודשים` })}>סנכרון מלא</button>
                </div>
                {months > doneMonths && <p className={`text-xs ${isDarkMode ? 'text-amber-300' : 'text-amber-700'}`}>שמורים היום {doneMonths} חודשים — הסנכרון הבא של חשבוניות ימשוך את כל {months} החודשים פעם אחת.</p>}
              </div>
            </details>
          </Section>

          {/* 4. what runs by itself */}
          <Section icon={Clock} title="מה רץ אוטומטית" isDarkMode={isDarkMode}>
            <ul className={`text-sm space-y-2 ${muted}`}>
              <li><b className={strong}>כל לילה ב-22:00 — סנכרון לילי:</b> מלאי, הזמנות רכש פתוחות, חשבוניות מכירה וספק של 3 הימים האחרונים (ומה שלא סונכרן מאז הסנכרון התקין האחרון), לקוחות חדשים · ~{fmtN(estimateRows(NIGHTLY_PARTS, status))} שורות</li>
              <li><b className={strong}>מוצאי שבת ב-22:00 — סנכרון שבועי:</b> כרטיסי פריטים, כל הלקוחות והמחירונים, הזמנות פתוחות, וחשבוניות {OVERLAP_DAYS} יום אחורה (זיכויים, ביטולים ותיקונים מאוחרים) · ~{fmtN(estimateRows(WEEKLY_PARTS, status))} שורות</li>
              <li><b className={strong}>מוצאי השבת הראשונה בחודש — בנוסף:</b> בדיקת חשבוניות מכירה שבוטלו בשנה האחרונה והורדתן מהאתר · ~{fmtN(estimateRows({ cancelled: true }, status))} שורות</li>
              <li><b className={strong}>כל בוקר ב-07:30</b> — תזכורת במייל: מוצרים להזמין ומה להביא מגדיש{alertsOn ? '' : ' (כבויה)'}; ואם הנתונים לא עודכנו יותר מיום — מייל על כך.</li>
              <li><b className={strong}>יום ראשון ב-07:00</b> — סיכום שבועי במייל.</li>
              <li><b className={strong}>דוח המשלוחים מהמשלח</b> — נקלט מהמייל אוטומטית{mail?.at ? ` · בדיקה אחרונה ${ago(mail.at)}` : ''}{st.shipMailLast?.at ? ` · קובץ אחרון נקלט ${ago(st.shipMailLast.at)}` : ''}.</li>
              <li><b className={strong}>תקלה בסנכרון</b> — מייל מיד (פעם אחת לכל תקלה), ועוד מייל כשהיא נפתרת. אזהרה במייל כשנוצלו {warnPct}% מהמכסה.</li>
            </ul>
          </Section>

          {/* 5. history */}
          <Section icon={History} title="סנכרונים אחרונים" isDarkMode={isDarkMode}>
            {jobs == null ? <p className={`text-sm ${muted}`}><Loader2 className="w-4 h-4 inline animate-spin" /> טוען…</p> : (
              <ul className="divide-y divide-slate-500/20">
                {jobs.map(j => {
                  const failed = (j.steps || []).filter(s => !s.done).length;
                  const ok = j.status === 'done' && !failed;
                  const running = j.status === 'queued' || j.status === 'running';
                  const secs = j.finished_at ? Math.round((new Date(j.finished_at) - new Date(j.created_at)) / 1000) : null;
                  return (
                    <li key={j.id}>
                      <button type="button" onClick={() => setOpenJob(openJob === j.id ? null : j.id)} aria-expanded={openJob === j.id}
                        className="w-full flex items-center gap-2 py-2 text-right">
                        {running ? <Loader2 className="w-4 h-4 animate-spin text-blue-500 shrink-0" /> : ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />}
                        <span className={`text-sm font-semibold ${strong}`}>{jobLabel(j)}</span>
                        <span className={`text-xs ${muted}`}>{fmtT(j.created_at)}</span>
                        <span className="flex-1" />
                        <span className={`text-xs ${muted}`}>{fmtN(jobRows(j))} שורות{secs != null ? ` · ${secs < 90 ? `${secs} שנ׳` : `${Math.round(secs / 60)} דק׳`}` : ''}{failed && !running ? ` · ${failed} נכשלו` : ''}</span>
                        <ChevronDown className={`w-4 h-4 ${muted} transition-transform ${openJob === j.id ? 'rotate-180' : ''}`} />
                      </button>
                      {openJob === j.id && (
                        <div className={`mb-2 rounded-lg p-2 text-xs ${isDarkMode ? 'bg-slate-900/60' : 'bg-slate-50'}`}>
                          <p className={muted}>{j.trigger === 'nightly' ? 'הופעל אוטומטית' : `הופעל ידנית${j.requested_by && j.requested_by !== 'scheduler' ? ` ע״י ${j.requested_by}` : ''}`}</p>
                          <ul className={`mt-1 space-y-0.5 ${muted}`}>{(j.log || []).map((t, i) => <li key={i}>{t}</li>)}</ul>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section icon={Settings2} title="הערות" isDarkMode={isDarkMode}>
            <ul className={`text-xs space-y-1 ${muted}`}>
              <li>• פריוריטי סופר כל שורה שהוא מחזיר (כולל שורות בתוך מסמך, כמו שורות חשבונית). לכן קוראים כל יום רק מה שחדש, ואת השאר פעם בשבוע.</li>
              <li>• סנכרון חלקי לעולם לא מוחק נתונים ישנים — חשבוניות של 3 ימים מחליפות רק את 3 הימים האלה.</li>
              <li>• מחירים בכרטיס פריט נשמרים בשרת ליום שלם לכל המשתמשים, כך שפתיחה חוזרת לא קוראת שוב מפריוריטי.</li>
              <li>• התראות המייל נשלחות לכתובת שהוגדרה לסיכום השבועי. כיבוי/הדלקה: רכש ← קבצים והגדרות תכנון.</li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
