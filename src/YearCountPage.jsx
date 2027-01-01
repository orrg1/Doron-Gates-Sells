import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Excel library: loaded only when a file is exported/read (keeps the counting screen light on phones)
const loadXLSX = () => import('xlsx');
import { ClipboardCheck, Search, ScanLine, Plus, Trash2, RotateCcw, Check, Users, Lock, Unlock, Eye, EyeOff, Upload, Download, Copy,
  BookOpen, AlertTriangle, X, MapPin, Play, Flag, RefreshCw, ListChecks, Loader2 } from 'lucide-react';
import { supabase } from './cloud.js';
import { countRows, needsRecount, rowsFromText, detectColumns, docLinesFrom, pasteColumn, verifyAgainst, itemMatcher, movementsSince, num, priorityCountFile, unitInfo, parseQty } from './core/yearCount.js';
import { SECOND_WH } from './core/warehouse.js';

// ─── Year-end stock count ───
// Several people count at once from their phones; the manager follows the progress, sends differences to
// a second count, approves, and then pastes the counted column into Priority's count form (ספירות מלאי).
// Nothing is sent to Priority — the form comes in as a file and goes back as a column to paste.
// Everything lives in the server tables count_* (row-level security: full users + the 'yearcount' area).

const readJson = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
// \u200E keeps a minus sign on the left of the number inside the right-to-left page
const fmt = (n) => n == null ? '—' : `\u200E${(Math.round(n * 1000) / 1000).toLocaleString('he-IL')}`;
const ils = (n) => n == null ? '—' : `\u200E${n < 0 ? '-' : ''}₪${Math.abs(Math.round(n)).toLocaleString('he-IL')}`;
const when = (iso) => iso ? new Date(iso).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
const STATUS = { setup: 'בהכנה', counting: 'בספירה', review: 'בבדיקה', closed: 'סגורה' };
const ZONE_KEY = 'yearCountZone', SESSION_KEY = 'yearCountSession', QUEUE_KEY = 'yearCountQueue', HELP_KEY = 'yearCountHelpSeen';
// ── counts typed where there is no reception: kept on the phone, sent when the connection is back ──
// every entry carries its own id (cid), so sending it twice never counts it twice.
const readQueue = () => readJson(QUEUE_KEY, []);
const writeQueue = (q) => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch { /* full — the entry stays in memory */ } };
const newCid = () => (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

async function fetchAll(table, sessionId, cols = '*') {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(cols).eq('session_id', sessionId).range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// ── camera barcode scanner (BarcodeDetector where the browser has it, else ZXing) ──
const Scanner = ({ onCode, onClose, dark }) => {
  const video = useRef(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let stop = () => {}, alive = true;
    (async () => {
      try {
        if ('BarcodeDetector' in window) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (!alive) { stream.getTracks().forEach(t => t.stop()); return; }
          video.current.srcObject = stream; await video.current.play();
          const det = new window.BarcodeDetector();
          let raf = 0;
          const tick = async () => {
            try { const c = await det.detect(video.current); if (c[0]?.rawValue) { onCode(c[0].rawValue); return; } } catch { /* next frame */ }
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
          stop = () => { cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); };
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const reader = new BrowserMultiFormatReader();
          const ctl = await reader.decodeFromVideoDevice(undefined, video.current, (res) => { if (res) onCode(res.getText()); });
          stop = () => ctl.stop();
          if (!alive) stop();
        }
      } catch (e) { setErr(e?.name === 'NotAllowedError' ? 'אין הרשאה למצלמה — אשרו גישה למצלמה בדפדפן' : 'לא ניתן לפתוח את המצלמה'); }
    })();
    return () => { alive = false; stop(); };
  }, [onCode]);
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center p-4" role="dialog" aria-label="סריקת ברקוד">
      <video ref={video} className="w-full max-w-md rounded-xl bg-black" playsInline muted />
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      <p className="mt-3 text-sm text-white/80">כוונו את המצלמה לברקוד</p>
      <button type="button" onClick={onClose} className={`mt-4 px-5 py-2.5 rounded-xl font-semibold ${dark ? 'bg-slate-700 text-white' : 'bg-white text-slate-800'}`}>סגור</button>
    </div>
  );
};

const YearCountPage = ({ isDarkMode: dark, full = true, idbGet = null }) => {
  const [me, setMe] = useState('');
  const [sessions, setSessions] = useState([]);
  const [sid, setSid] = useState(() => Number(localStorage.getItem(SESSION_KEY)) || null);
  const [items, setItems] = useState([]);
  const [book, setBook] = useState({});
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [view, setView] = useState('count'); // count | manage | priority | guide
  const session = sessions.find(s => s.id === sid) || null;

  // the session is read from the phone (works without reception), not asked from the server
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setMe((data?.session?.user?.email || '').toLowerCase())).catch(() => {}); }, []);
  const loadSessions = useCallback(async () => {
    const { data, error } = await supabase.from('count_sessions').select('*').order('id', { ascending: false });
    if (error) {
      const cached = readJson('yearCountSessionsCache', null);
      if (cached) { setSessions(cached); setErr('אין קליטה — מוצגים הנתונים מהכניסה האחרונה. ספירות שנרשמות עכשיו יישלחו כשהקליטה תחזור.'); return cached; }
      setErr(error.message); return [];
    }
    setSessions(data || []);
    try { localStorage.setItem('yearCountSessionsCache', JSON.stringify(data || [])); } catch { /* full */ }
    return data || [];
  }, []);
  useEffect(() => { loadSessions().then(list => { if (!list.find(s => s.id === sid)) { const open = list.find(s => s.status !== 'closed') || list[0]; setSid(open ? open.id : null); } setLoading(false); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sid) localStorage.setItem(SESSION_KEY, String(sid)); }, [sid]);

  const loadSession = useCallback(async (id) => {
    if (!id) { setItems([]); setBook({}); setEntries([]); return; }
    try {
      const [its, ens] = await Promise.all([fetchAll('count_items', id), fetchAll('count_entries', id)]);
      setItems(its);
      const waiting = readQueue().filter(r => r.session_id === id && !ens.some(e => e.cid === r.cid)).map(r => ({ ...r, id: `local-${r.cid}`, pending: true }));
      setEntries([...ens, ...waiting]);
      const { data: bk } = await supabase.from('count_book').select('k,book,cost,gadish').eq('session_id', id).limit(20000);
      setBook(Object.fromEntries((bk || []).map(b => [b.k, b])));
      // kept on the phone for a reload without reception
      try { localStorage.setItem(`yearCountCache:${id}`, JSON.stringify({ items: its, entries: ens, book: bk || [], at: Date.now() })); } catch { /* full — fine */ }
    } catch (e) {
      const c = readJson(`yearCountCache:${id}`, null);
      if (c) {
        setItems(c.items || []); setBook(Object.fromEntries((c.book || []).map(b => [b.k, b])));
        const waiting = readQueue().filter(r => r.session_id === id && !(c.entries || []).some(x => x.cid === r.cid)).map(r => ({ ...r, id: `local-${r.cid}`, pending: true }));
        setEntries([...(c.entries || []), ...waiting]);
        setErr('אין קליטה — מוצגים הנתונים מהכניסה האחרונה. ספירות שנרשמות עכשיו יישלחו כשהקליטה תחזור.');
      } else setErr(e.message || String(e));
    }
  }, []);
  useEffect(() => { loadSession(sid); }, [sid, loadSession]);
  // connection back → refresh everything (other counters' entries, recounts, approvals)
  useEffect(() => { const on = () => { loadSessions(); loadSession(sid); }; window.addEventListener('online', on); return () => window.removeEventListener('online', on); }, [sid, loadSession, loadSessions]);

  // live: every counter's entries, item changes (recount / approve) and the session itself
  useEffect(() => {
    if (!sid) return;
    const ch = supabase.channel(`count-${sid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'count_entries', filter: `session_id=eq.${sid}` }, (p) => {
        setEntries(prev => { const row = p.new; if (!row?.id) return prev; const i = prev.findIndex(e => e.id === row.id); if (i < 0) return [...prev, row]; const n = prev.slice(); n[i] = row; return n; });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'count_items', filter: `session_id=eq.${sid}` }, (p) => {
        if (p.eventType === 'DELETE') { setItems(prev => prev.filter(x => !(x.k === p.old?.k))); return; }
        const row = p.new; setItems(prev => { const i = prev.findIndex(x => x.k === row.k); if (i < 0) return [...prev, row]; const n = prev.slice(); n[i] = row; return n; });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'count_sessions', filter: `id=eq.${sid}` }, (p) => {
        setSessions(prev => prev.map(s => s.id === p.new.id ? p.new : s));
        // blind switched off/on → the book quantities may now be readable (or not)
        supabase.from('count_book').select('k,book,cost,gadish').eq('session_id', sid).limit(20000).then(({ data }) => setBook(Object.fromEntries((data || []).map(b => [b.k, b]))));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [sid]);

  // local updates right away (realtime brings the same rows again — merged by id / item)
  const putEntry = useCallback((row) => setEntries(prev => {
    // a sent entry replaces its waiting copy (same cid)
    let base = row.cid && !String(row.id).startsWith('local-') ? prev.filter(e => e.id !== `local-${row.cid}`) : prev;
    if (row.cid && !String(row.id).startsWith('local-') && base.some(e => e.cid === row.cid && e.id !== row.id && !String(e.id).startsWith('local-'))) return base;
    const i = base.findIndex(e => e.id === row.id); if (i < 0) return [...base, row]; const n = base.slice(); n[i] = { ...n[i], ...row }; return n;
  }), []);
  const [queue, setQueue] = useState(readQueue);
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const flushing = useRef(false);
  const flush = useCallback(async () => {
    if (flushing.current) return;
    const q = readQueue(); if (!q.length) { setQueue([]); return; }
    flushing.current = true;
    try {
      for (const row of q) {
        const { data, error } = await supabase.from('count_entries').upsert(row, { onConflict: 'cid', ignoreDuplicates: true }).select('*');
        if (error) {
          // no connection → try again later; a real refusal (permission, closed count) → drop it and say so
          if (/fetch|network|Failed|timeout|offline/i.test(error.message || '') || navigator.onLine === false) break;
          setErr(`רישום לא נשמר (${row.k}): ${error.message}`);
        } else if (data?.[0]) putEntry(data[0]);
        else setEntries(prev => prev.map(e => e.id === `local-${row.cid}` ? { ...e, pending: false } : e)); // already there
        const left = readQueue().filter(x => x.cid !== row.cid); writeQueue(left); setQueue(left);
      }
    } catch (e) { console.warn('count queue', e); /* offline — next round */ }
    flushing.current = false;
  }, [putEntry]);
  const enqueue = useCallback((row) => {
    const full = { ...row, cid: newCid() };
    const q = [...readQueue(), full]; writeQueue(q); setQueue(q);
    putEntry({ ...full, id: `local-${full.cid}`, at: new Date().toISOString(), pending: true });
    flush();
  }, [flush, putEntry]);
  useEffect(() => {
    const on = () => { setOnline(true); flush(); }, off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => { if (readQueue().length) flush(); }, 15000);
    flush();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, [flush]);
  const putItems = useCallback((list) => setItems(prev => { const n = prev.slice(); list.forEach(row => { const i = n.findIndex(x => x.k === row.k); if (i < 0) n.push(row); else n[i] = { ...n[i], ...row }; }); return n; }), []);
  const rows = useMemo(() => countRows({ items, book, entries }), [items, book, entries]);
  const card = `rounded-2xl border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-100'}`;
  const muted = dark ? 'text-slate-400' : 'text-slate-500', strong = dark ? 'text-slate-100' : 'text-slate-800';
  const btn = `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border ${dark ? 'border-slate-600 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'}`;
  const primary = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50';
  const input = `px-3 py-2 rounded-xl border text-sm ${dark ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;
  // computer, open session: items without a cost (added later, e.g. from the Priority document) get one, once per load
  const costFillRef = useRef('');
  useEffect(() => {
    if (!full || !session || session.status === 'closed' || !navigator.onLine) return;
    const missing = Object.values(book).filter(b => b.cost == null);
    const tag = `${session.id}:${missing.length}`;
    if (!missing.length || costFillRef.current === tag) return;
    costFillRef.current = tag;
    fillMissingCosts(session.id, missing, idbGet).then(n => { if (n) loadSession(session.id); }).catch(e => console.warn('count costs', e));
  }, [full, session, book, idbGet, loadSession]);
  const ctx = { dark, card, muted, strong, btn, primary, input, me, full, session, rows, items, book, entries, setErr, loadSession, loadSessions, setSid, idbGet, putEntry, putItems, enqueue, queue, online, flush };

  const tabs = [['count', 'ספירה', ClipboardCheck], ...(full ? [['manage', 'ניהול ובקרה', ListChecks], ['priority', 'פריוריטי', Upload]] : []), ['guide', 'הדרכה', BookOpen]];
  return (
    <div className="space-y-4" dir="rtl">
      <div className={`${card} p-4 flex flex-wrap items-center gap-3`}>
        <ClipboardCheck className="w-5 h-5 text-emerald-500" />
        <h2 className={`font-bold text-lg ${strong}`}>ספירת מלאי שנתית</h2>
        {sessions.length > 0 && (
          <select aria-label="בחירת ספירה" value={sid || ''} onChange={e => setSid(Number(e.target.value) || null)} className={input} style={dark ? { background: '#0f172a', color: '#f1f5f9' } : {}}>
            {sessions.map(s => <option key={s.id} value={s.id}>{s.name} · {STATUS[s.status]}</option>)}
          </select>
        )}
        {session && <span className={`text-xs font-bold px-2 py-1 rounded-full ${session.status === 'counting' ? 'bg-emerald-100 text-emerald-800' : session.status === 'closed' ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-800'}`}>{STATUS[session.status]}</span>}
        {session && <span className={`text-xs ${muted}`}>{session.blind ? 'ספירה עיוורת' : 'הסופרים רואים את הכמות במערכת'}</span>}
        <div role="tablist" aria-label="מסכי הספירה" className={`flex gap-0.5 mr-auto flex-wrap p-0.5 rounded-lg ${dark ? 'bg-slate-900' : 'bg-slate-100'}`}>
          {tabs.map(([id, l, Icon]) => (
            <button key={id} type="button" role="tab" onClick={() => setView(id)} aria-selected={view === id}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold ${view === id ? (dark ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : (dark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800')}`}>
              <Icon className="w-4 h-4" />{l}
            </button>
          ))}
        </div>
      </div>
      {err && <div className="p-3 rounded-xl bg-red-50 text-red-800 text-sm flex items-center gap-2" role="alert"><AlertTriangle className="w-4 h-4" />{err}<button type="button" className="mr-auto" onClick={() => setErr('')} aria-label="סגור"><X className="w-4 h-4" /></button></div>}
      {loading ? <div className={`${card} p-8 flex justify-center`}><Loader2 className="w-6 h-6 animate-spin text-emerald-500" /></div>
        : view === 'guide' ? <Guide {...ctx} />
        : !session ? (full ? <NewSession {...ctx} /> : <div className={`${card} p-6 text-sm ${muted}`}>עדיין לא נפתחה ספירה. המנהל יפתח אותה, ואז היא תופיע כאן.</div>)
        : view === 'manage' && full ? <Manage {...ctx} />
        : view === 'priority' && full ? <PriorityLink {...ctx} />
        : <Counter {...ctx} />}
    </div>
  );
};

// ── creating a count: the list of items to count, with what Priority says and the cost (hidden from blind counters) ──
// Cost per unit in ₪ for the count's money columns: last purchase price (in its currency, at today's rate),
// otherwise the item card's average cost. Same source as when the session was created.
const makeCostLookup = async (idbGet) => {
  const cost = readJson('procurementCost', {}), cur = readJson('procurementCurrency', {}), rates = readJson('exchangeRates', {});
  const extra = (idbGet ? await idbGet('procItemsExtra').catch(() => null) : null) || {};
  const toILS = (c0, c1) => { const c = Number(c0); if (!(c > 0)) return null; const cc = c1 || 'ILS'; if (cc === 'ILS' || cc === '₪' || cc === 'ש"ח') return c; const r = Number(rates[cc]); return r > 0 ? c * r : null; };
  return (k) => toILS(cost[k], cur[k]) ?? toILS(extra[k]?.cost, extra[k]?.cur) ?? (Number(extra[k]?.avgCost) > 0 ? Number(extra[k].avgCost) : null);
};
// fills the money column for items that came in without a cost (e.g. lines added from the Priority count document)
const fillMissingCosts = async (sessionId, rowsNoCost, idbGet) => {
  if (!rowsNoCost.length) return 0;
  const look = await makeCostLookup(idbGet);
  const ups = rowsNoCost.map(r => ({ session_id: sessionId, k: r.k, book: r.book ?? 0, cost: look(r.k) })).filter(r => r.cost != null);
  for (let i = 0; i < ups.length; i += 500) { const r = await supabase.from('count_book').upsert(ups.slice(i, i + 500), { onConflict: 'session_id,k' }); if (r.error) throw r.error; }
  return ups.length;
};

// ─── Who counted what: every entry of the session, newest first (read only) ───
const EntryLog = ({ entries, rows, zones, dark, card, muted, strong, input, btn }) => {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState('');
  const [zone, setZone] = useState('');
  const [day, setDay] = useState('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(200);
  const nameOf = useMemo(() => Object.fromEntries(rows.map(r => [r.k, r.n])), [rows]);
  const unitOf = useMemo(() => Object.fromEntries(rows.map(r => [r.k, unitInfo(r.unit).short])), [rows]);
  const zoneName = (id) => zones.find(z => z.id === id)?.name || id || '—';
  const short = (e) => String(e || '').split('@')[0];
  const dayOf = (iso) => { try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); } catch { return String(iso).slice(0, 10); } };
  const time = (iso) => { try { return new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return iso; } };
  const people = useMemo(() => [...new Set(entries.map(e => e.by).filter(Boolean))].sort(), [entries]);
  const days = useMemo(() => [...new Set(entries.map(e => dayOf(e.at)))].sort().reverse(), [entries]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return entries.filter(e => (!who || e.by === who) && (!zone || e.zone === zone) && (!day || dayOf(e.at) === day)
      && (!t || String(e.k).toLowerCase().includes(t) || String(nameOf[e.k] || '').toLowerCase().includes(t)))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }, [entries, who, zone, day, q, nameOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = `${input} text-xs py-1.5`;
  return (
    <div className={`${card} overflow-hidden`}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className={`w-full p-4 flex items-center gap-2 text-right ${strong}`}>
        <b>יומן רישומים — מי ספר מה</b><span className={`text-xs ${muted}`}>({entries.filter(e => !e.deleted).length} רישומים{entries.some(e => e.deleted) ? `, ${entries.filter(e => e.deleted).length} נמחקו` : ''})</span>
        <span className={`mr-auto text-xs ${muted}`}>{open ? 'סגור ▲' : 'פתח ▼'}</span>
      </button>
      {open && (<>
        <div className={`px-4 pb-3 flex flex-wrap gap-2 items-center border-b ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
          <select value={who} onChange={e => setWho(e.target.value)} aria-label="סופר" className={sel}><option value="">כל הסופרים</option>{people.map(p => <option key={p} value={p}>{short(p)}</option>)}</select>
          <select value={zone} onChange={e => setZone(e.target.value)} aria-label="מחסן" className={sel}><option value="">כל המחסנים</option>{zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}</select>
          <select value={day} onChange={e => setDay(e.target.value)} aria-label="יום" className={sel}><option value="">כל הימים</option>{days.map(d => <option key={d} value={d}>{d.split('-').reverse().join('/')}</option>)}</select>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder='מק"ט או שם' aria-label="חיפוש ביומן" className={`${input} text-xs w-40`} />
          <span className={`text-xs mr-auto ${muted}`}>{list.length.toLocaleString()} רישומים</span>
        </div>
        <div className="overflow-x-auto max-h-[520px]">
          <table className={`w-full text-sm text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
            <thead className={`text-[11px] font-semibold sticky top-0 ${dark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
              <tr><th className="px-3 py-2">מתי</th><th className="px-3 py-2">סופר</th><th className="px-3 py-2">פריט</th><th className="px-3 py-2">מחסן</th><th className="px-3 py-2">כמות</th><th className="px-3 py-2">ספירה</th><th className="px-3 py-2">הערה</th></tr>
            </thead>
            <tbody>
              {list.slice(0, limit).map(e => (
                <tr key={e.id || e.cid} className={`border-t ${dark ? 'border-slate-700' : 'border-slate-100'} ${e.deleted ? 'opacity-50 line-through' : ''}`}>
                  <td className="px-3 py-1.5 text-xs whitespace-nowrap">{time(e.at)}</td>
                  <td className="px-3 py-1.5 text-xs">{short(e.by)}</td>
                  <td className="px-3 py-1.5"><button type="button" className={`text-right hover:underline ${strong}`} onClick={() => setQ(String(e.k))} title="כל הרישומים של הפריט הזה">{nameOf[e.k] || e.k}</button><span className={`block text-[11px] no-underline ${muted}`}>{e.k}</span></td>
                  <td className="px-3 py-1.5 text-xs">{zoneName(e.zone)}</td>
                  <td className={`px-3 py-1.5 font-bold tabular-nums ${strong}`}>{`\u200E${Number(e.qty).toLocaleString('he-IL')}`}{unitOf[e.k] ? <span className="mr-1 text-[11px] text-amber-600">{unitOf[e.k]}</span> : null}</td>
                  <td className="px-3 py-1.5 text-xs">{e.round === 2 ? 'חוזרת' : 'ראשונה'}</td>
                  <td className="px-3 py-1.5 text-xs">{e.deleted ? `נמחק${e.deleted_by ? ` ע"י ${short(e.deleted_by)}` : ''}` : (e.note || '')}{String(e.id || '').startsWith('local-') ? ' · ממתין לשליחה' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.length > limit && <div className="p-3 text-center"><button type="button" className={btn} onClick={() => setLimit(l => l + 500)}>הצג עוד ({(list.length - limit).toLocaleString()})</button></div>}
      </>)}
    </div>
  );
};

const NewSession = ({ card, strong, muted, input, primary, btn, setErr, loadSessions, setSid, idbGet, me }) => {
  const [name, setName] = useState(`ספירה שנתית ${new Date().getFullYear()}`);
  const [blind, setBlind] = useState(true);
  const [withZero, setWithZero] = useState(false);
  const [busy, setBusy] = useState('');
  const create = async () => {
    setBusy('מכין את רשימת הפריטים…'); setErr('');
    try {
      const stock = readJson('procurementStock', {}), names = readJson('procurementNames', {}), cost = readJson('procurementCost', {});
      const cur = readJson('procurementCurrency', {}), rates = readJson('exchangeRates', {}), gadish = readJson('whGadish', {});
      const extra = (idbGet ? await idbGet('procItemsExtra').catch(() => null) : null) || {};
      const costILS = (k, c0, c1) => { const c = Number(c0); if (!(c > 0)) return null; const cc = c1 || 'ILS'; if (cc === 'ILS' || cc === '₪' || cc === 'ש"ח') return c; const r = Number(rates[cc]); return r > 0 ? c * r : null; };
      const list = [];
      for (const [k, q] of Object.entries(stock)) {
        const qty = Number(q) || 0;
        if (!withZero && qty === 0 && !(Number(gadish[k]) > 0)) continue;
        const x = extra[k] || {};
        list.push({ k, n: names[k] || x.name || '', unit: x.unit || '', barcode: x.barcode || '', pack: x.conv || null,
          flags: [...(qty < 0 ? ['neg'] : []), ...(Number(gadish[k]) > 0 ? ['gadish'] : [])], book: qty,
          cost: costILS(k, cost[k], cur[k]) ?? (Number(x.avgCost) > 0 ? Number(x.avgCost) : null), gadish: Number(gadish[k]) || null });
      }
      // inactive items that still hold stock (Priority keeps them out of the stock list)
      for (const [k, x] of Object.entries(extra)) {
        if (!x?.inactive || !(Number(x.bal) > 0) || stock[k] != null) continue;
        list.push({ k, n: x.name || '', unit: '', barcode: '', pack: null, flags: ['inactive'], book: Number(x.bal), cost: costILS(k, x.cost, x.cur), gadish: null });
      }
      if (!list.length) throw new Error('אין נתוני מלאי באתר — סנכרנו מלאי מפריוריטי קודם');
      const { data: s, error } = await supabase.from('count_sessions').insert({ name: name.trim() || 'ספירה', blind,
        zones: [{ id: 'main', name: 'מחסן ראשי', who: [] }, { id: 'gadish', name: SECOND_WH, who: [] }], settings: { minUnits: 1, minValue: 300, minPct: 5 } }).select('*').single();
      if (error) throw error;
      for (let i = 0; i < list.length; i += 500) {
        setBusy(`שומר פריטים ${Math.min(i + 500, list.length)}/${list.length}…`);
        const part = list.slice(i, i + 500);
        const a = await supabase.from('count_items').insert(part.map(({ k, n, unit, barcode, pack, flags }) => ({ session_id: s.id, k, n, unit, barcode, pack, flags, added_by: me || null })));
        if (a.error) throw a.error;
        const b = await supabase.from('count_book').insert(part.map(({ k, book, cost, gadish }) => ({ session_id: s.id, k, book, cost, gadish })));
        if (b.error) throw b.error;
      }
      await loadSessions(); setSid(s.id);
    } catch (e) { setErr(e.message || String(e)); }
    setBusy('');
  };
  return (
    <div className={`${card} p-5 space-y-4 max-w-xl`}>
      <h3 className={`font-bold ${strong}`}>פתיחת ספירה חדשה</h3>
      <p className={`text-sm ${muted}`}>רשימת הפריטים לספירה נבנית מהמלאי שבאתר (כל פריט עם יתרה, כולל פריטים במינוס, בגדיש, ולא-פעילים שיש להם מלאי). כדאי לסנכרן מלאי מפריוריטי ממש לפני. אחר כך אפשר לטעון את טופס הספירה של פריוריטי — והרשימה תתעדכן לפיו.</p>
      <label className="block text-sm font-semibold">שם הספירה<input value={name} onChange={e => setName(e.target.value)} className={`${input} w-full mt-1`} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={blind} onChange={e => setBlind(e.target.checked)} />ספירה עיוורת — הסופרים לא רואים כמה יש לפי המערכת (אפשר לשנות בכל רגע)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={withZero} onChange={e => setWithZero(e.target.checked)} />לכלול גם פריטים פעילים שהיתרה שלהם 0</label>
      <button type="button" disabled={!!busy} onClick={create} className={primary}>{busy ? <><Loader2 className="w-4 h-4 animate-spin" />{busy}</> : <><Plus className="w-4 h-4" />פתח ספירה</>}</button>
    </div>
  );
};

// ── the counter's screen (phone first) ──
const Counter = ({ dark, card, muted, strong, btn, primary, input, me, full, session, rows, entries, setErr, putEntry, putItems, enqueue, queue = [], online = true, flush }) => {
  const [helpSeen, setHelpSeen] = useState(() => !!localStorage.getItem(HELP_KEY));
  const zones = session.zones || [];
  const [zone, setZone] = useState(() => localStorage.getItem(ZONE_KEY) || '');
  useEffect(() => {
    if (zone && zones.some(z => z.id === zone)) return;
    const mine = zones.find(z => (z.who || []).map(w => w.toLowerCase()).includes(me));
    setZone(mine?.id || zones[0]?.id || '');
  }, [me, zones.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (zone) localStorage.setItem(ZONE_KEY, zone); }, [zone]);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState(null);
  const [scan, setScan] = useState(false);
  const [adding, setAdding] = useState(false);
  const counting = session.status === 'counting';
  const blindForMe = session.blind && !full;
  const recounts = rows.filter(r => r.recount && !r.approved);
  // items inactive in Priority aren't in its count form — counters see them only when typing the exact SKU
  const found = useMemo(() => {
    const t = q.trim(); if (!t) return [];
    const m = itemMatcher(q), exact = t.toLowerCase();
    return rows.filter(r => m(r) && (!(r.flags || []).includes('inactive') || String(r.k).toLowerCase() === exact)).slice(0, 40);
  }, [q, rows]);
  // items the site knows but that aren't in this count's list (opened after the count started) — tap adds them
  const siteNames = useMemo(() => readJson('procurementNames', {}), []);
  const siteFound = useMemo(() => {
    const t = q.trim(); if (!t || t.length < 2 || !counting) return [];
    const inList = new Set(rows.map(r => r.k)), m = itemMatcher(q);
    return Object.entries(siteNames).filter(([k, n]) => !inList.has(k) && m({ k, n })).slice(0, 8).map(([k, n]) => ({ k, n }));
  }, [q, rows, siteNames, counting]);
  const addFromSite = async (x) => {
    const row = { session_id: session.id, k: x.k, n: x.n || '', flags: ['added'], added_by: me };
    const { error } = await supabase.from('count_items').insert(row);
    if (error && !/duplicate/i.test(error.message)) { setErr(error.message); return; }
    putItems([row]); setPick({ ...row, counted: null }); setQ('');
  };
  const mine = useMemo(() => entries.filter(e => e.by === me && !e.deleted).sort((a, b) => b.at.localeCompare(a.at)), [entries, me]);
  const zoneName = (id) => zones.find(z => z.id === id)?.name || id || '—';
  const onCode = useCallback((code) => {
    setScan(false);
    const c = String(code).trim();
    const hit = rows.find(r => r.barcode && r.barcode === c) || rows.find(r => r.k === c);
    if (hit) { setPick(hit); setQ(''); } else { setQ(c); }
  }, [rows]);
  const zoneDone = zones.find(z => z.id === zone)?.done;
  return (
    <div className="space-y-4">
      {/* first visit: three lines on how to count */}
      {!helpSeen && (
        <div className={`${card} p-4 text-sm space-y-1.5 ${dark ? 'text-slate-200' : 'text-slate-700'}`}>
          <div className="flex items-start gap-2"><b className={`flex-1 ${strong}`}>איך סופרים</b><button type="button" aria-label="סגור הסבר" onClick={() => { setHelpSeen(true); try { localStorage.setItem(HELP_KEY, '1'); } catch { /* ok */ } }} className={`p-1 rounded ${dark ? 'hover:bg-slate-700' : 'hover:bg-slate-100'}`}><X className="w-4 h-4" /></button></div>
          <p>1. <b>מחפשים</b> מוצר לפי שם או מק״ט, או <b>סורקים</b> ברקוד (במוצרי בנינקה הברקוד הוא המק״ט).</p>
          <p>2. <b>מקלידים כמה יש</b> ולוחצים שמור. אותו מוצר בשני מקומות? רושמים כל מקום בנפרד — זה מתחבר לבד.</p>
          <p>3. <b>סופרים בגדיש?</b> בוחרים "גדיש" למעלה (פעם אחת). אין קליטה? ממשיכים לרשום — זה נשלח לבד כשהקליטה חוזרת.</p>
        </div>
      )}
      {/* entries waiting on this phone for a connection */}
      {(queue.length > 0 || !online) && (
        <div role="status" className={`p-3 rounded-xl border text-sm flex items-center gap-2 ${queue.length ? (dark ? 'bg-amber-500/10 border-amber-500/40 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-900') : (dark ? 'bg-slate-800 border-slate-600 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600')}`}>
          <Loader2 className={`w-4 h-4 shrink-0 ${queue.length && online ? 'animate-spin' : ''}`} />
          <span className="flex-1">{!online ? 'אין קליטה — ממשיכים לרשום, הכל נשמר בטלפון.' : ''} {queue.length ? `ממתינים לשליחה: ${queue.length}` : ''}</span>
          {queue.length > 0 && online && <button type="button" onClick={flush} className="text-xs font-bold underline">שלח עכשיו</button>}
        </div>
      )}
      {!counting && <div className={`${card} p-4 text-sm flex items-center gap-2 ${dark ? 'text-amber-300' : 'text-amber-800'}`}><Lock className="w-4 h-4" />{session.status === 'setup' ? 'הספירה עוד לא התחילה — המנהל יפתח אותה.' : 'הספירה הסתיימה — אי אפשר להוסיף ספירות.'}</div>}
      <div className={`${card} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-500" />
          <span className="text-sm font-semibold">אני סופר/ת ב:</span>
          <select aria-label="אזור" value={zone} onChange={e => setZone(e.target.value)} className={input} style={dark ? { background: '#0f172a', color: '#f1f5f9' } : {}}>
            {zones.map(z => <option key={z.id} value={z.id}>{z.name}{z.done ? ' ✓' : ''}</option>)}
          </select>
          {zoneDone && <span className="text-xs font-bold text-emerald-600">האזור סומן כגמור</span>}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className={`absolute right-3 top-3 w-4 h-4 ${muted}`} />
            <input type="search" value={q} onChange={e => { setQ(e.target.value); setPick(null); }} placeholder='מק"ט, תיאור או ברקוד (אפשר עם *)' aria-label="חיפוש פריט"
              className={`${input} w-full pr-9 py-3 text-base`} />
          </div>
          <button type="button" onClick={() => setScan(true)} className={`${btn} px-4`} aria-label="סריקת ברקוד"><ScanLine className="w-5 h-5" /></button>
        </div>
        {found.length > 0 && !pick && (
          <ul className={`divide-y rounded-xl border ${dark ? 'divide-slate-700 border-slate-700' : 'divide-slate-100 border-slate-200'}`}>
            {found.map(r => (
              <li key={r.k}><button type="button" onClick={() => setPick(r)} className={`w-full text-right px-3 py-3 ${dark ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`}>
                <p className={`font-semibold ${strong}`}>{r.n || r.k}{(r.flags || []).includes('inactive') && <span className="mr-2 text-[11px] font-semibold rounded px-1.5 py-0.5 bg-slate-200 text-slate-600">לא פעיל בפריוריטי</span>}{unitInfo(r.unit).kind !== 'unit' && <span className="mr-2 text-[11px] font-bold rounded px-1.5 py-0.5 bg-amber-100 text-amber-800">{unitInfo(r.unit).label}</span>}</p>
                <p className={`text-xs ${muted}`}>{r.k}{r.counted != null ? ` · נספרו ${fmt(r.counted)}` : ' · עוד לא נספר'}{r.recount && !r.approved ? ' · לספירה חוזרת' : ''}</p>
              </button></li>
            ))}
          </ul>
        )}
        {siteFound.length > 0 && !pick && (
          <div className="space-y-1">
            <p className={`text-xs font-semibold ${muted}`}>באתר, אבל לא ברשימת הספירה — לחיצה מוסיפה וסופרים:</p>
            <ul className={`divide-y rounded-xl border border-dashed ${dark ? 'divide-slate-700 border-slate-600' : 'divide-slate-100 border-slate-300'}`}>
              {siteFound.map(x => (
                <li key={x.k}><button type="button" onClick={() => addFromSite(x)} className={`w-full text-right px-3 py-3 ${dark ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`}>
                  <p className={`font-semibold ${strong}`}>{x.n || x.k}<span className="mr-2 text-[11px] font-semibold rounded px-1.5 py-0.5 bg-blue-100 text-blue-700">להוסיף לספירה</span></p>
                  <p className={`text-xs ${muted}`}>{x.k}</p>
                </button></li>
              ))}
            </ul>
          </div>
        )}
        {q.trim() && !found.length && !siteFound.length && !pick && (
          <div className={`text-sm ${muted} space-y-2`}>
            <p>לא נמצא פריט כזה ברשימת הספירה.</p>
            {counting && <button type="button" className={btn} onClick={() => setAdding(true)}><Plus className="w-4 h-4" />הוספת פריט שלא ברשימה</button>}
          </div>
        )}
        {pick && <EntryForm key={pick.k} item={pick} zone={zone} zoneName={zoneName} {...{ dark, muted, strong, btn, primary, input, counting, blindForMe, entries, me, setErr, putEntry, enqueue }}
          onDone={() => { setPick(null); setQ(''); }} onCancel={() => setPick(null)} />}
        {adding && <AddItem {...{ dark, muted, btn, primary, input, session, me, setErr }} initial={q} onDone={(it) => { setAdding(false); if (it) { putItems([it]); setPick({ ...it, counted: null }); } }} />}
      </div>

      {recounts.length > 0 && (
        <div className={`${card} p-4`}>
          <h3 className={`font-bold mb-2 flex items-center gap-2 ${strong}`}><RotateCcw className="w-4 h-4 text-amber-500" />לספירה חוזרת ({recounts.length})</h3>
          <p className={`text-xs mb-2 ${muted}`}>המנהל ביקש לספור שוב את הפריטים האלה. ספירה חוזרת מחליפה את הספירה הראשונה — סופרים מאפס את כל מה שיש בכל המקומות.</p>
          <ul className="flex flex-wrap gap-2">
            {recounts.slice(0, 60).map(r => <li key={r.k}><button type="button" className={btn} onClick={() => { setPick(r); setQ(''); }}>{r.n || r.k}{r.round === 2 ? ' ✓' : ''}</button></li>)}
          </ul>
        </div>
      )}

      <div className={`${card} p-4`}>
        <h3 className={`font-bold mb-2 ${strong}`}>הספירות שלי ({mine.length})</h3>
        {!mine.length ? <p className={`text-sm ${muted}`}>עוד לא נרשמה ספירה.</p> : (
          <ul className={`divide-y ${dark ? 'divide-slate-700' : 'divide-slate-100'}`}>
            {mine.slice(0, 40).map(e => {
              const r = rows.find(x => x.k === e.k);
              return (
                <li key={e.id} className="py-2 flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0"><b className={strong}>{fmt(e.qty)}{unitInfo(r?.unit).short ? ` ${unitInfo(r?.unit).short}` : ''}</b> · {r?.n || e.k} <span className={`text-xs ${muted}`}>{e.k} · {zoneName(e.zone)} · {when(e.at)}{e.round === 2 ? ' · חוזרת' : ''}{e.note ? ` · ${e.note}` : ''}{e.pending ? <b className="text-amber-600"> · ממתין לשליחה</b> : null}</span></span>
                  {counting && <button type="button" aria-label="מחיקת הספירה" title="מחיקה (נשמר בהיסטוריה)" onClick={async () => { if (!window.confirm?.('למחוק את הספירה הזו?')) return; if (e.pending) { const left = readQueue().filter(x => x.cid !== e.cid); writeQueue(left); putEntry({ ...e, deleted: true }); return; } const { error } = await supabase.from('count_entries').update({ deleted: true }).eq('id', e.id); if (error) setErr(error.message); else putEntry({ ...e, deleted: true }); }} className={`p-2 rounded-lg ${muted} hover:text-red-600`}><Trash2 className="w-4 h-4" /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {scan && <Scanner onCode={onCode} onClose={() => setScan(false)} dark={dark} />}
    </div>
  );
};

const EntryForm = ({ item, zone, zoneName, dark, muted, strong, btn, primary, input, counting, blindForMe, entries, me, setErr, putEntry, enqueue, onDone, onCancel }) => {
  const [qty, setQty] = useState('');
  const [packs, setPacks] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const round = item.recount && !item.approved ? 2 : 1;
  const here = entries.filter(e => e.k === item.k && !e.deleted && (e.round || 1) === round);
  const ui = unitInfo(item.unit);
  const qn = qty === '' ? 0 : parseQty(qty); // "6+6+3.5" is added up
  const total = (qn ?? NaN) + (Number(packs) || 0) * (Number(item.pack) || 0);
  const ok = counting && (qty !== '' || packs !== '') && Number.isFinite(total) && total >= 0 && zone;
  const save = async (ev) => {
    ev.preventDefault(); if (!ok || busy) return;
    // saved on the phone first, then sent (works without reception)
    enqueue({ session_id: item.session_id, k: item.k, zone, qty: total, round, by: me, note: note.trim() || null });
    onDone();
  };
  return (
    <form onSubmit={save} className={`p-4 rounded-xl border space-y-3 ${dark ? 'border-emerald-700 bg-slate-900/60' : 'border-emerald-200 bg-emerald-50/50'}`}>
      <div>
        <p className={`font-bold text-base ${strong}`}>{item.n || item.k}</p>
        <p className={`text-xs ${muted}`}>{item.k}{item.barcode ? ` · ברקוד ${item.barcode}` : ''}</p>
        {ui.kind !== 'unit' && <p className="mt-2 rounded-lg px-3 py-2 text-sm font-semibold bg-amber-100 text-amber-900 border border-amber-300">⚠ {ui.hint}</p>}
        {!blindForMe && item.book != null && <p className={`text-xs mt-1 ${muted}`}>לפי המערכת: {fmt(item.book)}</p>}
        {round === 2 && <p className="text-xs mt-1 font-bold text-amber-600">ספירה חוזרת — סופרים מחדש את כל הכמות</p>}
        {here.length > 0 && <p className={`text-xs mt-1 ${muted}`}>כבר נרשם{round === 2 ? ' בספירה החוזרת' : ''}: {here.map(e => `${fmt(e.qty)} ב${zoneName(e.zone)} (${(e.by || '').split('@')[0]})`).join(' · ')} — מה שתרשמו עכשיו <b>יתווסף</b>.</p>}
      </div>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm font-semibold">{ui.ask}
          <span className="flex items-center gap-2 mt-1">
            <input ref={ref} type="text" inputMode="decimal" autoComplete="off" value={qty} onChange={e => setQty(e.target.value)} aria-invalid={qty !== '' && qn == null}
              className={`${input} block w-36 text-xl py-3 ${qty !== '' && qn == null ? 'border-red-500' : ''}`} />
            <span className={`text-lg font-bold ${ui.kind !== 'unit' ? 'text-amber-600' : muted}`}>{ui.label}</span>
            {(ui.kind === 'meter' || ui.kind === 'kg') && <button type="button" onClick={() => { setQty(v => v && !v.endsWith('+') ? `${v}+` : v); ref.current?.focus(); }} className={`${btn} px-3`} aria-label="חתיכה נוספת (פלוס)">+</button>}
          </span>
          {qty !== '' && qn == null && <span className="block text-xs text-red-600 mt-1">רק מספר (אפשר עם נקודה, ואפשר לחבר עם +)</span>}
          {qn != null && /\+/.test(qty) && <span className={`block text-xs mt-1 ${muted}`}>= {fmt(qn)} {ui.label}</span>}
        </label>
        {Number(item.pack) > 1 && (
          <label className="text-sm font-semibold">+ אריזות סגורות של {fmt(item.pack)}
            <input type="number" inputMode="numeric" min="0" step="1" value={packs} onChange={e => setPacks(e.target.value)} className={`${input} block w-28 mt-1 text-xl py-3`} />
          </label>
        )}
        {packs !== '' && <p className={`text-sm ${strong}`}>סה״כ: <b>{fmt(total)}</b></p>}
      </div>
      <input type="text" value={note} onChange={e => setNote(e.target.value)} placeholder="הערה (פגום, מיקום, לא בטוח…) — לא חובה" aria-label="הערה" className={`${input} w-full`} />
      <div className="flex gap-2">
        <button type="submit" disabled={!ok || busy} className={primary}><Check className="w-4 h-4" />שמור {zone ? `ב${zoneName(zone)}` : ''}</button>
        <button type="button" onClick={onCancel} className={btn}>ביטול</button>
      </div>
    </form>
  );
};

const AddItem = ({ dark, muted, btn, primary, input, session, me, setErr, initial = '', onDone }) => {
  const known = useMemo(() => readJson('procurementNames', {}), []);
  const [k, setK] = useState(/^\S+$/.test(initial) ? initial : '');
  const [n, setN] = useState('');
  useEffect(() => { if (known[k.trim()] && !n) setN(known[k.trim()]); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async (e) => {
    e.preventDefault();
    const kk = k.trim(); if (!kk) return;
    const row = { session_id: session.id, k: kk, n: n.trim() || known[kk] || '', flags: ['added'], added_by: me };
    const { error } = await supabase.from('count_items').insert(row);
    if (error && !/duplicate/i.test(error.message)) { setErr(error.message); return; }
    onDone(row);
  };
  return (
    <form onSubmit={add} className={`p-4 rounded-xl border space-y-2 ${dark ? 'border-slate-600' : 'border-slate-200'}`}>
      <p className="text-sm font-semibold">פריט שלא ברשימת הספירה</p>
      <p className={`text-xs ${muted}`}>רשמו את המק״ט מהמדבקה ותיאור קצר. המנהל יראה שהפריט נוסף בספירה.</p>
      <input value={k} onChange={e => setK(e.target.value)} placeholder='מק"ט' aria-label='מק"ט' className={`${input} w-full`} />
      <input value={n} onChange={e => setN(e.target.value)} placeholder="תיאור" aria-label="תיאור" className={`${input} w-full`} />
      <div className="flex gap-2"><button type="submit" className={primary}><Plus className="w-4 h-4" />הוסף וספור</button><button type="button" className={btn} onClick={() => onDone(null)}>ביטול</button></div>
    </form>
  );
};

// ── manager: progress, differences, recounts, approval ──
const Manage = ({ dark, card, muted, strong, btn, primary, input, me, session, rows, entries, setErr, loadSessions, idbGet, putItems }) => {
  const st = session.settings || {};
  const [filter, setFilter] = useState('diff');
  const [q, setQ] = useState('');
  const [moves, setMoves] = useState({});
  const [zoneName, setZoneName] = useState('');
  useEffect(() => {
    if (!session.freeze_at || !idbGet) return;
    Promise.all([idbGet('procSalesLines').catch(() => []), idbGet('procPurchaseLines').catch(() => [])])
      .then(([s, p]) => setMoves(movementsSince(session.freeze_at, Array.isArray(s) ? s : [], Array.isArray(p) ? p : [])));
  }, [session.freeze_at, idbGet]);
  const upd = async (patch) => { const { error } = await supabase.from('count_sessions').update(patch).eq('id', session.id); if (error) setErr(error.message); else loadSessions(); };
  const updItems = async (ks, patch) => {
    for (let i = 0; i < ks.length; i += 200) {
      const { error } = await supabase.from('count_items').update(patch).eq('session_id', session.id).in('k', ks.slice(i, i + 200));
      if (error) { setErr(error.message); return; }
    }
    putItems(ks.map(k => ({ k, ...patch })));
  };
  const counted = rows.filter(r => r.counted != null);
  const withDiff = counted.filter(r => r.diff);
  const suggest = rows.filter(r => !r.recount && needsRecount(r, st));
  // items that were below zero in the system: their difference fixes a recording gap, not a real gain — shown apart
  const isNeg = (r) => (r.book != null && r.book < 0) || (r.flags || []).includes('neg');
  const real = withDiff.filter(r => !isNeg(r)), negDiff = withDiff.filter(isNeg);
  const plus = real.reduce((a, r) => a + (r.value > 0 ? r.value : 0), 0), minus = real.reduce((a, r) => a + (r.value < 0 ? r.value : 0), 0);
  const negFix = negDiff.reduce((a, r) => a + (r.value || 0), 0), negAll = rows.filter(isNeg).length;
  const zones = session.zones || [];
  const live = entries.filter(e => !e.deleted);
  const byZone = {}, byWho = {};
  live.forEach(e => { byZone[e.zone] = (byZone[e.zone] || 0) + 1; byWho[e.by] = (byWho[e.by] || 0) + 1; });
  const lastAt = live.reduce((a, e) => e.at > a ? e.at : a, '');
  const lastAtOf = useMemo(() => { const m = {}; entries.forEach(e => { if (!e.deleted && (!m[e.k] || e.at > m[e.k])) m[e.k] = e.at; }); return m; }, [entries]);
  const shown = useMemo(() => {
    let list = rows;
    if (filter === 'diff') list = list.filter(r => r.diff);
    else if (filter === 'neg') list = list.filter(isNeg);
    else if (filter === 'inactive') list = list.filter(r => (r.flags || []).includes('inactive'));
    else if (filter === 'uncounted') list = list.filter(r => r.counted == null);
    else if (filter === 'counted') list = list.filter(r => r.counted != null);
    else if (filter === 'gadishCounted') list = list.filter(r => r.byZone?.gadish != null);
    else if (filter === 'recount') list = list.filter(r => r.recount && !r.approved);
    else if (filter === 'suggest') list = list.filter(r => !r.recount && needsRecount(r, st));
    else if (filter === 'added') list = list.filter(r => (r.flags || []).includes('added'));
    else if (filter === 'approved') list = list.filter(r => r.approved);
    if (q.trim()) { const m = itemMatcher(q); list = list.filter(m); }
    // what was counted: latest first (to follow the counters); otherwise the biggest money gaps first
    if (filter === 'counted' || filter === 'gadishCounted') return [...list].sort((a, b) => String(lastAtOf[b.k] || '').localeCompare(String(lastAtOf[a.k] || '')));
    return [...list].sort((a, b) => Math.abs(b.value || 0) - Math.abs(a.value || 0) || Math.abs(b.diff || 0) - Math.abs(a.diff || 0));
  }, [rows, filter, q, st, lastAtOf]);
  const exportReport = async () => {
    const XLSX = await loadXLSX();
    const aoa = [['מק"ט', 'תיאור', 'לפי המערכת', 'נספר', 'הפרש', 'שווי הפרש ₪', 'עלות ליחידה ₪', 'ספירה', 'מאושר', 'סופרים', 'סימונים']];
    rows.forEach(r => aoa.push([r.k, r.n, r.book, r.counted, r.diff, r.value, r.cost, r.round === 2 ? 'חוזרת' : r.round ? 'ראשונה' : '', r.approved ? 'כן' : '', (r.by || []).join(', '), (r.flags || []).join(',')]));
    const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, 'ספירה');
    // every entry: who counted what, where and when (deleted ones marked)
    const nameOf = Object.fromEntries(rows.map(r => [r.k, r.n])), zn = (id) => zones.find(z => z.id === id)?.name || id || '';
    const log = [['מתי', 'סופר', 'מק"ט', 'תיאור', 'מחסן', 'כמות', 'ספירה', 'הערה', 'נמחק']];
    [...entries].sort((a, b) => String(b.at).localeCompare(String(a.at))).forEach(e => log.push([
      (() => { try { return new Date(e.at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }); } catch { return e.at; } })(),
      e.by || '', e.k, nameOf[e.k] || '', zn(e.zone), Number(e.qty), e.round === 2 ? 'חוזרת' : 'ראשונה', e.note || '', e.deleted ? `כן${e.deleted_by ? ` (${e.deleted_by})` : ''}` : '']));
    const wl = XLSX.utils.aoa_to_sheet(log); wl['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, wl, 'רישומים');
    // items inactive in Priority but with stock there: not in Priority's count form — to decide in Priority
    const inact = rows.filter(r => (r.flags || []).includes('inactive'));
    if (inact.length) {
      const wi = XLSX.utils.aoa_to_sheet([['מק"ט', 'תיאור', 'מלאי לפי פריוריטי', 'עלות ליח׳', 'שווי', 'נספר'],
        ...inact.map(r => [r.k, r.n || '', r.book ?? '', r.cost ?? '', r.book != null && r.cost != null ? Math.round(r.book * r.cost) : '', r.counted ?? ''])]);
      wi['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, wi, 'לא פעילים עם מלאי');
    }
    XLSX.writeFile(wb, `${session.name}.xlsx`);
  };
  const gadishZone = zones.find(z => z.id === 'gadish');
  const pushGadish = () => {
    if (!gadishZone) return;
    const g = {}; rows.forEach(r => { const v = r.byZone?.gadish; if (v) g[r.k] = v; });
    if (!window.confirm?.(`לעדכן באתר את הכמויות ב${SECOND_WH} לפי הספירה (${Object.keys(g).length} פריטים)? פריוריטי לא משתנה.`)) return;
    localStorage.setItem('whGadish', JSON.stringify(g));
    const log = readJson('whGadishLog', []);
    localStorage.setItem('whGadishLog', JSON.stringify([{ at: Date.now(), by: me, k: '*', n: `ספירה שנתית: ${session.name}`, kind: 'set', d: Object.keys(g).length }, ...log].slice(0, 500)));
  };
  const statusBtns = {
    setup: <button type="button" className={primary} onClick={() => { if (window.confirm?.('להתחיל לספור? מרגע זה הסופרים יכולים לרשום, וכל תנועה באתר מהיום תוצג ליד הפריט.')) upd({ status: 'counting', freeze_at: new Date().toISOString() }); }}><Play className="w-4 h-4" />מתחילים לספור</button>,
    counting: <button type="button" className={btn} onClick={() => upd({ status: 'review' })}><Flag className="w-4 h-4" />סיום ספירה — מעבר לבדיקה</button>,
    review: <><button type="button" className={btn} onClick={() => upd({ status: 'counting' })}><Unlock className="w-4 h-4" />פתח שוב לספירה</button>
      <button type="button" className={primary} onClick={() => { if (window.confirm?.('לסגור את הספירה? אחרי זה אי אפשר לרשום יותר.')) upd({ status: 'closed', closed_at: new Date().toISOString() }); }}><Lock className="w-4 h-4" />סגור ספירה</button></>,
    closed: <button type="button" className={btn} onClick={() => upd({ status: 'review', closed_at: null })}><Unlock className="w-4 h-4" />פתח מחדש</button>,
  };
  const gadishCounted = rows.filter(r => r.byZone?.gadish != null).length;
  const inactiveN = rows.filter(r => (r.flags || []).includes('inactive')).length;
  const F = [['counted', `נספרו (${counted.length})`], ...(gadishZone && gadishCounted ? [['gadishCounted', `נספרו ב${SECOND_WH} (${gadishCounted})`]] : []), ['diff', `עם הפרש (${withDiff.length})`], ['suggest', `מומלץ לספור שוב (${suggest.length})`], ['recount', `בספירה חוזרת (${rows.filter(r => r.recount && !r.approved).length})`],
    ['neg', `היו במינוס (${negAll})`], ['uncounted', `לא נספרו (${rows.length - counted.length})`], ['added', `נוספו בספירה (${rows.filter(r => (r.flags || []).includes('added')).length})`], ['approved', `מאושרים (${rows.filter(r => r.approved).length})`], ['all', `הכל (${rows.length})`], ...(inactiveN ? [['inactive', `לא פעילים עם מלאי (${inactiveN})`]] : [])];
  return (
    <div className="space-y-4">
      <div className={`${card} p-4 flex flex-wrap gap-3 items-center`}>
        {statusBtns[session.status]}
        <button type="button" className={btn} onClick={() => upd({ blind: !session.blind })}>{session.blind ? <><Eye className="w-4 h-4" />להציג לסופרים את הכמות במערכת</> : <><EyeOff className="w-4 h-4" />ספירה עיוורת</>}</button>
        <button type="button" className={btn} onClick={exportReport}><Download className="w-4 h-4" />דוח ספירה ל-Excel</button>
        {gadishZone && session.status !== 'setup' && <button type="button" className={btn} onClick={pushGadish} title={`מעדכן באתר את מה שיש ב${SECOND_WH} לפי מה שנספר שם`}><RefreshCw className="w-4 h-4" />עדכן {SECOND_WH} באתר</button>}
        {session.freeze_at && <span className={`text-xs ${muted}`}>התחלת ספירה: {when(session.freeze_at)}</span>}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[['נספרו', `${counted.length.toLocaleString()} / ${rows.length.toLocaleString()}`, `${rows.length ? Math.round(counted.length / rows.length * 100) : 0}%`],
          ['עם הפרש', withDiff.length.toLocaleString(), `${suggest.length} מומלצים לספירה חוזרת`],
          ['עודף שנמצא', ils(plus), 'לפי עלות · בלי פריטים שהיו במינוס'], ['חוסר שנמצא', ils(minus), 'לפי עלות · בלי פריטים שהיו במינוס'],
          ['תיקוני מינוס', ils(negFix), `${negDiff.length} מתוך ${negAll} פריטים שהיו במינוס במערכת`],
          ['רישומים', live.length.toLocaleString(), lastAt ? `אחרון ${when(lastAt)}` : '']].map(([t, v, s]) => (
          <div key={t} className={`${card} p-4`}><p className={`text-xs ${muted}`}>{t}</p><p className={`text-xl font-bold ${strong}`}>{v}</p><p className={`text-[11px] ${muted}`}>{s}</p></div>
        ))}
      </div>

      <div className={`${card} p-4 space-y-3`}>
        <h3 className={`font-bold flex items-center gap-2 ${strong}`}><Users className="w-4 h-4" />אזורים וסופרים</h3>
        <p className={`text-xs ${muted}`}>חלקו את המחסן לאזורים (מדף, שורה, חדר). כל סופר בוחר אזור; אפשר לשייך מראש סופרים לאזור (מייל). סופרים חדשים מוסיפים בניהול המשתמשים עם הרשאה "ספירה שנתית".</p>
        <ul className="space-y-2">
          {zones.map((z, i) => (
            <li key={z.id} className="flex flex-wrap items-center gap-2 text-sm">
              <b className={`w-32 ${strong}`}>{z.name}</b>
              <span className={`text-xs ${muted}`}>{byZone[z.id] || 0} רישומים</span>
              <input defaultValue={(z.who || []).join(', ')} placeholder="מיילים של הסופרים (לא חובה)" aria-label={`סופרים ב${z.name}`} className={`${input} flex-1 min-w-[12rem] text-xs`}
                onBlur={e => { const who = e.target.value.split(/[,\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean); if (who.join() !== (z.who || []).join()) upd({ zones: zones.map((y, j) => j === i ? { ...y, who } : y) }); }} />
              <button type="button" className={btn} onClick={() => upd({ zones: zones.map((y, j) => j === i ? { ...y, done: !y.done } : y) })}>{z.done ? '✓ גמור' : 'סמן כגמור'}</button>
              {!byZone[z.id] && z.id !== 'main' && z.id !== 'gadish' && <button type="button" aria-label="הסר אזור" className={`p-2 ${muted} hover:text-red-600`} onClick={() => upd({ zones: zones.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4" /></button>}
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); const n = zoneName.trim(); if (!n) return; upd({ zones: [...zones, { id: `z${Date.now().toString(36)}`, name: n, who: [] }] }); setZoneName(''); }}>
          <input value={zoneName} onChange={e => setZoneName(e.target.value)} placeholder="אזור חדש (למשל: מדפים A1–A5)" aria-label="אזור חדש" className={`${input} flex-1`} />
          <button type="submit" className={btn}><Plus className="w-4 h-4" />הוסף אזור</button>
        </form>
        {Object.keys(byWho).length > 0 && <p className={`text-xs ${muted}`}>לפי סופר: {Object.entries(byWho).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w.split('@')[0]} ${n}`).join(' · ')}</p>}
      </div>

      <EntryLog {...{ entries, rows, zones, dark, card, muted, strong, input, btn }} />

      <div className={`${card} overflow-hidden`}>
        <div className={`p-4 flex flex-wrap gap-2 items-center border-b ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
          {F.map(([id, l]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${filter === id ? 'bg-emerald-600 text-white' : dark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{l}</button>)}
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="חיפוש" aria-label="חיפוש בטבלה" className={`${input} text-xs mr-auto w-40`} />
        </div>
        <div className={`px-4 py-2 flex flex-wrap gap-2 items-center text-xs ${muted}`}>
          <span>ספירה חוזרת מומלצת כשההפרש לפחות</span>
          <input type="number" defaultValue={st.minUnits ?? 1} aria-label="יחידות" className={`${input} w-16 text-xs py-1`} onBlur={e => upd({ settings: { ...st, minUnits: num(e.target.value) ?? 1 } })} /> יחידות,
          <input type="number" defaultValue={st.minPct ?? 5} aria-label="אחוז" className={`${input} w-16 text-xs py-1`} onBlur={e => upd({ settings: { ...st, minPct: num(e.target.value) ?? 5 } })} />% ו-
          <input type="number" defaultValue={st.minValue ?? 300} aria-label="שקלים" className={`${input} w-20 text-xs py-1`} onBlur={e => upd({ settings: { ...st, minValue: num(e.target.value) ?? 300 } })} /> ₪
          {suggest.length > 0 && <button type="button" className={btn} onClick={() => updItems(suggest.map(r => r.k), { recount: true, recount_by: me, recount_at: new Date().toISOString() })}><RotateCcw className="w-4 h-4" />שלח {suggest.length} לספירה חוזרת</button>}
          {counted.some(r => !r.diff && !r.approved) && <button type="button" className={btn} onClick={() => updItems(counted.filter(r => !r.diff && !r.approved).map(r => r.k), { approved: true, approved_by: me, approved_at: new Date().toISOString() })}><Check className="w-4 h-4" />אשר את כל מה שבלי הפרש</button>}
        </div>
        <div className="overflow-x-auto max-h-[560px]">
          <table className={`w-full text-sm text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
            <thead className={`text-[11px] font-semibold sticky top-0 ${dark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
              <tr><th className="px-3 py-2">פריט</th><th className="px-3 py-2">במערכת</th><th className="px-3 py-2">נספר</th><th className="px-3 py-2">הפרש</th><th className="px-3 py-2">₪</th><th className="px-3 py-2">פירוט</th><th className="px-3 py-2">פעולות</th></tr>
            </thead>
            <tbody className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>
              {shown.slice(0, 400).map(r => {
                const mv = moves[r.k];
                return (
                  <tr key={r.k} className={r.approved ? 'opacity-70' : ''}>
                    <td className="px-3 py-2"><p className={`font-semibold ${strong}`}>{r.n || r.k}</p><p className={`text-[11px] ${muted}`}>{r.k}{(r.flags || []).includes('neg') ? ' · היה במינוס' : ''}{(r.flags || []).includes('inactive') ? ' · לא פעיל' : ''}{(r.flags || []).includes('added') ? ' · נוסף בספירה' : ''}</p></td>
                    <td className="px-3 py-2 tabular-nums">{fmt(r.book)}</td>
                    <td className="px-3 py-2 tabular-nums">
                      <input type="number" step="any" defaultValue={r.counted ?? ''} key={`${r.k}-${r.counted}`} aria-label={`כמות סופית ל-${r.k}`} title="אפשר לתקן ידנית — התיקון גובר על הספירות"
                        className={`${input} w-24 py-1 text-xs ${r.override ? 'border-amber-500' : ''}`}
                        onBlur={e => { const v = e.target.value === '' ? null : num(e.target.value); if (v !== (r.override ? r.counted : null)) updItems([r.k], { final_qty: v }); }} />
                      {unitInfo(r.unit).short && <span className="mr-1 text-[11px] font-semibold text-amber-600">{unitInfo(r.unit).short}</span>}
                    </td>
                    <td className={`px-3 py-2 tabular-nums font-semibold ${r.diff > 0 ? 'text-emerald-600' : r.diff < 0 ? 'text-red-600' : ''}`}>{r.diff ? (r.diff > 0 ? '+' : '') + fmt(r.diff) : r.counted != null ? '0' : ''}</td>
                    <td className="px-3 py-2 tabular-nums text-xs">{r.value != null && r.diff ? ils(r.value) : ''}</td>
                    <td className={`px-3 py-2 text-[11px] ${muted}`}>
                      {Object.entries(r.byZone || {}).map(([z, v]) => `${zones.find(x => x.id === z)?.name || z}: ${fmt(v)}`).join(' · ')}
                      {r.round === 2 && r.first != null ? ` · ספירה ראשונה ${fmt(r.first)}` : ''}
                      {r.override ? ' · תוקן ידנית' : ''}
                      {mv && (mv.out || mv.in) ? ` · מאז תחילת הספירה: יצאו ${fmt(mv.out)}, נכנסו ${fmt(mv.in)}` : ''}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {!r.recount ? <button type="button" className={`${btn} py-1 text-xs`} onClick={() => updItems([r.k], { recount: true, recount_by: me, recount_at: new Date().toISOString(), approved: false })}><RotateCcw className="w-3.5 h-3.5" />ספירה חוזרת</button>
                        : !r.approved && <span className="text-[11px] font-bold text-amber-600 ml-2">{r.round === 2 ? 'נספר שוב' : 'ממתין לספירה חוזרת'}</span>}
                      {r.counted != null && <button type="button" className={`${btn} py-1 text-xs mr-1`} onClick={() => updItems([r.k], r.approved ? { approved: false, approved_by: null, approved_at: null } : { approved: true, approved_by: me, approved_at: new Date().toISOString() })}>{r.approved ? 'בטל אישור' : <><Check className="w-3.5 h-3.5" />אשר</>}</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length > 400 && <p className={`p-3 text-xs ${muted}`}>מוצגות 400 השורות הראשונות — צמצמו בחיפוש או בסינון.</p>}
        </div>
      </div>
    </div>
  );
};

// ── Priority: load the count form (file / paste), then the column to paste back, then a check ──
const callSync = async (body) => {
  const { data, error } = await supabase.functions.invoke('priority-sync', { body });
  if (error) { let m = error.message; try { m = (await error.context?.json())?.error || m; } catch { /* keep */ } throw new Error(m); }
  if (data?.error) throw new Error(data.error);
  return data;
};
const readTable = async (file) => {
  if (/\.(csv|txt|tsv)$/i.test(file.name)) return rowsFromText(await file.text());
  const XLSX = await loadXLSX();
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }).map(r => r.map(c => String(c ?? '').trim()));
};
const TableIn = ({ title, hint, dark, muted, btn, input, known, onRows }) => {
  const [text, setText] = useState('');
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{title}</p>
      {hint && <p className={`text-xs ${muted}`}>{hint}</p>}
      <div className="flex flex-wrap gap-2 items-center">
        <label className={`${btn} cursor-pointer`}><Upload className="w-4 h-4" />קובץ Excel / CSV<input type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onRows(await readTable(f)); }} /></label>
        <span className={`text-xs ${muted}`}>או הדביקו כאן את השורות שהעתקתם מהמסך:</span>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="הדבקה מפריוריטי (Ctrl+V)" aria-label="הדבקת טבלה" className={`${input} w-full font-mono text-xs`} />
      {text.trim() && <button type="button" className={btn} onClick={() => { onRows(rowsFromText(text)); setText(''); }}>קרא את מה שהודבק</button>}
      {known && null}
    </div>
  );
};
const ColumnPicker = ({ rows, cols, setCols, dark, muted, input, fields }) => {
  const width = Math.max(0, ...rows.slice(0, 20).map(r => r.length));
  const headRow = cols.header >= 0 ? rows[cols.header] : null;
  const label = (i) => `${i + 1}${headRow?.[i] ? ` · ${headRow[i]}` : ''}`;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3 text-xs">
        {fields.map(([f, l]) => (
          <label key={f} className="flex items-center gap-1">{l}:
            <select value={cols[f]} onChange={e => setCols({ ...cols, [f]: Number(e.target.value) })} className={`${input} text-xs py-1`} style={dark ? { background: '#0f172a', color: '#f1f5f9' } : {}}>
              <option value={-1}>—</option>
              {Array.from({ length: width }, (_, i) => <option key={i} value={i}>עמודה {label(i)}</option>)}
            </select>
          </label>
        ))}
        <label className="flex items-center gap-1">שורת כותרת:
          <input type="number" min="0" value={cols.header + 1} onChange={e => setCols({ ...cols, header: Math.max(-1, (Number(e.target.value) || 0) - 1) })} className={`${input} text-xs py-1 w-16`} />
        </label>
      </div>
      <div className="overflow-x-auto"><table className={`text-[11px] ${muted}`}><tbody>
        {rows.slice(0, 6).map((r, i) => <tr key={i} className={i === cols.header ? 'font-bold' : ''}>{r.slice(0, 10).map((c, j) => <td key={j} className={`px-2 py-0.5 border ${dark ? 'border-slate-700' : 'border-slate-200'} ${j === cols.k ? 'bg-emerald-500/10' : ''}`}>{c}</td>)}</tr>)}
      </tbody></table></div>
    </div>
  );
};

const PriorityLink = ({ dark, card, muted, strong, btn, primary, input, me, session, rows, items, setErr, loadSessions, loadSession, idbGet }) => {
  const known = useMemo(() => new Set(items.map(i => i.k)), [items]);
  const [raw, setRaw] = useState(null), [cols, setCols] = useState(null);
  const [vraw, setVraw] = useState(null), [vcols, setVcols] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState('');
  const [docs, setDocs] = useState(null);
  const listDocs = async () => { setBusy('מושך את רשימת מסמכי הספירה…'); try { setDocs((await callSync({ action: 'count-docs' })).docs || []); } catch (e) { setErr(e.message); } setBusy(''); };
  const saveLines = async (lines, meta) => {
    const missing = [...new Set(lines.map(l => l.k))].filter(k => k && !known.has(k));
    for (let i = 0; i < missing.length; i += 500) {
      const part = missing.slice(i, i + 500).map(k => lines.find(l => l.k === k));
      const a = await supabase.from('count_items').insert(part.map(l => ({ session_id: session.id, k: l.k, n: l.n || '', unit: l.unit || '', barcode: l.bc || '', flags: ['priority'], added_by: me })));
      if (a.error) throw a.error;
    }
    // the form's own balance is what Priority compares against — it wins over the site's snapshot
    const byK = {}; lines.filter(l => l.book != null).forEach(l => { byK[l.k] = (byK[l.k] || 0) + Number(l.book); });
    const ups = Object.entries(byK).map(([k, b]) => ({ session_id: session.id, k, book: b }));
    for (let i = 0; i < ups.length; i += 500) { const r = await supabase.from('count_book').upsert(ups.slice(i, i + 500), { onConflict: 'session_id,k' }); if (r.error) throw r.error; }
    // items already in the list with no unit get the document's unit (so a meter / kg item is asked by its unit)
    { const noUnit = lines.filter(l => l.unit && items.some(i => i.k === l.k && !String(i.unit || '').trim()));
      for (const l of noUnit) await supabase.from('count_items').update({ unit: l.unit }).eq('session_id', session.id).eq('k', l.k); }
    { const { data: nc } = await supabase.from('count_book').select('k,book').eq('session_id', session.id).is('cost', null).limit(20000);
      await fillMissingCosts(session.id, nc || [], idbGet).catch(e => console.warn('count costs', e)); }
    const { error } = await supabase.from('count_sessions').update({ doc: { ...meta, at: new Date().toISOString(), by: me, lines: lines.map(({ i, k, n, book, kline }) => ({ i, k, n, book, kline: kline ?? null })) } }).eq('id', session.id);
    if (error) throw error;
    await loadSessions(); await loadSession(session.id);
  };
  const pullDoc = async (docno) => {
    setBusy(`מושך את ${docno}…`);
    try { const d = await callSync({ action: 'count-doc', docno }); if (!d.lines?.length) throw new Error(`במסמך ${docno} אין שורות עדיין — הכינו את שורות הספירה בפריוריטי ונסו שוב`); await saveLines(d.lines, { docno: d.docno, date: d.date, wh: d.wh, source: 'api' }); setDocs(null); }
    catch (e) { setErr(e.message); }
    setBusy('');
  };
  const verifyApi = async () => {
    setBusy('קורא את המסמך מפריוריטי ובודק…');
    try {
      const d = await callSync({ action: 'count-doc', docno: session.doc.docno });
      const res = verifyAgainst(d.lines, paste.lines);
      const { error } = await supabase.from('count_sessions').update({ verify: { at: new Date().toISOString(), by: me, source: 'api', ...res, issues: res.issues.slice(0, 300) } }).eq('id', session.id);
      if (error) throw error;
      await loadSessions();
    } catch (e) { setErr(e.message); }
    setBusy('');
  };
  const doc = session.doc;
  // always in the form's line order (the "שורה" column) — the pasted column must line up row for row
  const paste = useMemo(() => doc?.lines ? pasteColumn(doc.lines.slice().sort((a, b) => Number(a.i) - Number(b.i)), rows) : null, [doc, rows]);
  const staleDoc = doc && rows.some(r => r.counted != null && r.counted !== 0 && !doc.lines.some(l => l.k === r.k));
  const saveDoc = async () => {
    const lines = docLinesFrom(raw, cols);
    if (!lines.length) { setErr('לא נמצאו שורות עם מק"ט — בדקו את בחירת העמודות'); return; }
    setBusy('שומר את הטופס…');
    try { await saveLines(lines, { source: 'file' }); setRaw(null); setCols(null); } catch (e) { setErr(e.message || String(e)); }
    setBusy('');
  };
  const copyCol = async () => {
    const txt = paste.lines.map(l => l.qty == null ? '' : String(l.qty)).join('\n');
    try { await navigator.clipboard.writeText(txt); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setErr('ההעתקה נחסמה בדפדפן — השתמשו בקובץ ה-Excel'); }
  };
  // the Excel in Priority's own layout (3 title rows, 33 columns, the form's line order) — only the counted columns filled
  const [origFile, setOrigFile] = useState(null); // { name, rows } — the file exported from Priority, if loaded
  const loadOrig = async (file) => {
    try {
      const XLSX = await loadXLSX();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true });
      const test = priorityCountFile({ lines: paste.lines, doc, items, orig: rows });
      if (test.error) { setErr(test.error); return; }
      setOrigFile({ name: file.name, rows, issues: test.issues.length });
    } catch (e) { setErr(`לא הצלחתי לקרוא את הקובץ: ${e.message || e}`); }
  };
  const download = async () => {
    const XLSX = await loadXLSX();
    const res = priorityCountFile({ lines: paste.lines, doc, items, orig: origFile?.rows || null });
    if (res.error) { setErr(res.error); return; }
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(res.aoa); ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, 'DataSheet');
    if (res.issues.length) {
      const w = XLSX.utils.aoa_to_sheet([['שורה', 'מק"ט', 'בעיה'], ...res.issues.map(x => [x.line, x.k, x.msg])]); w['!views'] = [{ RTL: true }];
      XLSX.utils.book_append_sheet(wb, w, 'לא תואם — לבדוק');
    }
    const unc = paste.lines.filter(l => l.status === 'uncounted');
    if (unc.length) {
      const w = XLSX.utils.aoa_to_sheet([['שורה', 'מק"ט', 'תיאור', 'כמות מחושבת'], ...unc.map(l => [l.i, l.k, l.name, l.book])]); w['!views'] = [{ RTL: true }];
      XLSX.utils.book_append_sheet(wb, w, 'לא נספרו');
    }
    if (paste.notInDoc.length) {
      const w = XLSX.utils.aoa_to_sheet([['מק"ט', 'תיאור', 'נספר', 'לפי האתר'], ...paste.notInDoc.map(r => [r.k, r.n, r.counted, r.book])]); w['!views'] = [{ RTL: true }];
      XLSX.utils.book_append_sheet(wb, w, 'נספרו ולא בטופס');
    }
    if (res.unitKept.length) {
      const w = XLSX.utils.aoa_to_sheet([['שורה', 'מק"ט', "יח' (מפעל)", "יח' קניה/מכירה"], ...res.unitKept.map(x => [x.line, x.k, x.u1, x.u2])]); w['!views'] = [{ RTL: true }];
      XLSX.utils.book_append_sheet(wb, w, 'יחידה שונה — קנ-מכ לא מולא');
    }
    XLSX.writeFile(wb, `${doc?.docno || session.name} - ספירה בפורמט פריוריטי.xlsx`);
  };
  const runVerify = async () => {
    const got = docLinesFrom(vraw, vcols);
    const res = verifyAgainst(got, paste.lines);
    const { error } = await supabase.from('count_sessions').update({ verify: { at: new Date().toISOString(), by: me, ...res, issues: res.issues.slice(0, 300) } }).eq('id', session.id);
    if (error) setErr(error.message);
    setVraw(null); setVcols(null); loadSessions();
  };
  const v = session.verify;
  return (
    <div className="space-y-4">
      <div className={`${card} p-5 space-y-3`}>
        <h3 className={`font-bold ${strong}`}>1. טופס הספירה מפריוריטי</h3>
        {doc ? <p className="text-sm">נטען טופס עם <b>{doc.lines.length.toLocaleString()}</b> שורות ({when(doc.at)}). אם הוספתם או שיניתם שורות בפריוריטי — טענו אותו שוב.</p>
          : <p className={`text-sm ${muted}`}>עוד לא נטען טופס. אפשר לספור גם בלעדיו — הוא נדרש רק כדי להפיק את העמודה להדבקה באותו סדר.</p>}
        {doc?.docno && <p className={`text-xs ${muted}`}>מסמך {doc.docno}{doc.wh ? ` · מחסן ${doc.wh}` : ''}{doc.date ? ` · ${doc.date.split('-').reverse().join('/')}` : ''} · נמשך ישירות מפריוריטי</p>}
        {staleDoc && <p className="text-xs font-semibold text-amber-600">יש פריטים שנספרו ולא מופיעים בטופס — ראו בשלב 2.</p>}
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" className={primary} disabled={!!busy} onClick={listDocs}>{busy && !raw ? <><Loader2 className="w-4 h-4 animate-spin" />{busy}</> : <><RefreshCw className="w-4 h-4" />{doc?.docno ? 'משיכה מחדש מפריוריטי' : 'משיכת מסמך ספירה מפריוריטי'}</>}</button>
          {doc?.docno && <button type="button" className={btn} disabled={!!busy} onClick={() => pullDoc(doc.docno)}><RefreshCw className="w-4 h-4" />רענן את {doc.docno}</button>}
        </div>
        {docs && (
          <div className={`rounded-xl border ${dark ? 'border-slate-700' : 'border-slate-200'}`}>
            {!docs.length ? <p className={`p-3 text-sm ${muted}`}>לא נמצאו מסמכי ספירה בשנה האחרונה.</p> : (
              <ul className={`divide-y max-h-72 overflow-y-auto ${dark ? 'divide-slate-700' : 'divide-slate-100'}`}>
                {docs.map(d => <li key={d.docno}><button type="button" onClick={() => pullDoc(d.docno)} className={`w-full text-right px-3 py-2 text-sm ${dark ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`}>
                  <b>{d.docno}</b> · {d.date.split('-').reverse().join('/')} · {d.wh} · {d.status} · {d.lines ?? '?'} שורות{d.details ? ` · ${d.details}` : ''}</button></li>)}
              </ul>
            )}
            <p className={`px-3 py-2 text-[11px] ${muted}`}>מסמך עם שורה אחת = ספירה נקודתית. לספירה השנתית פותחים מסמך חדש בפריוריטי ומכינים בו את כל השורות, ואז הוא יופיע כאן.</p>
          </div>
        )}
        <details><summary className={`text-xs cursor-pointer ${muted}`}>או טעינה מקובץ / הדבקה (גיבוי)</summary><div className="pt-2">
        {!raw ? <TableIn title={doc ? 'טעינה מחדש' : 'טעינת הטופס'} hint='בפריוריטי: פותחים את מסמך הספירה, עוברים לשורות, ומייצאים ל-Excel (או מסמנים את כל השורות ומעתיקים). העמודות שצריך: מק"ט, ואם יש — הכמות במלאי.' {...{ dark, muted, btn, input }}
          onRows={r => { setRaw(r); setCols(detectColumns(r, known)); }} />
          : (<div className="space-y-3">
            <ColumnPicker rows={raw} cols={cols} setCols={setCols} dark={dark} muted={muted} input={input} fields={[['k', 'מק"ט'], ['n', 'תיאור'], ['book', 'כמות במלאי']]} />
            <p className={`text-xs ${muted}`}>{docLinesFrom(raw, cols).length.toLocaleString()} שורות · {cols.matched} מק"טים זוהו מרשימת הספירה</p>
            <div className="flex gap-2"><button type="button" disabled={!!busy || cols.k < 0} className={primary} onClick={saveDoc}>{busy || 'שמור את הטופס'}</button><button type="button" className={btn} onClick={() => { setRaw(null); setCols(null); }}>ביטול</button></div>
          </div>)}
        </div></details>
      </div>

      {paste && (
        <div className={`${card} p-5 space-y-3`}>
          <h3 className={`font-bold ${strong}`}>2. העמודה להדבקה בפריוריטי</h3>
          <ul className="text-sm space-y-1">
            <li>{paste.lines.length.toLocaleString()} שורות, באותו סדר כמו בטופס.</li>
            {paste.uncounted > 0 && <li className="text-amber-600 font-semibold">{paste.uncounted} שורות עוד לא נספרו — בהדבקה הן יישארו ריקות. אם באמת אין מהן — רשמו 0 בניהול.</li>}
            {paste.dups > 0 && <li className="text-amber-600">{paste.dups} פריטים מופיעים בטופס יותר מפעם אחת — כל הכמות בשורה הראשונה, 0 בשאר.</li>}
            {paste.notInDoc.length > 0 && <li className="text-red-600 font-semibold">{paste.notInDoc.length} פריטים נספרו ולא נמצאים בטופס: {paste.notInDoc.slice(0, 12).map(r => r.k).join(', ')}{paste.notInDoc.length > 12 ? '…' : ''} — הוסיפו להם שורות בטופס בפריוריטי, טענו אותו שוב, ורק אז הדביקו.</li>}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={copyCol}><Copy className="w-4 h-4" />{copied ? 'הועתק ✓' : 'העתק את עמודת הכמויות'}</button>
            <button type="button" className={btn} onClick={download}><Download className="w-4 h-4" />Excel בפורמט פריוריטי</button>
            <label className={`${btn} cursor-pointer`} title="הקובץ שייצאתם מפריוריטי ממסך שורות הספירה — יחזור באותו מבנה בדיוק, רק עם הכמויות">
              <Upload className="w-4 h-4" />{origFile ? `נטען: ${origFile.name}` : 'טען את הקובץ שייצאתם מפריוריטי (רשות)'}
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) loadOrig(f); e.target.value = ''; }} />
            </label>
            {origFile && <button type="button" className={`${btn} text-xs`} onClick={() => setOrigFile(null)}>בלי הקובץ</button>}
          </div>
          {origFile && <p className={`text-xs ${origFile.issues ? 'text-red-600 font-semibold' : 'text-emerald-600'}`}>{origFile.issues ? `${origFile.issues} שורות בקובץ לא תואמות לאתר (מספר שורה / מק"ט) — הן לא ימולאו, ומפורטות בדף "לא תואם" בקובץ. כדאי למשוך את המסמך מחדש.` : '✓ כל השורות בקובץ תואמות לאתר לפי מספר שורה ומק"ט'}</p>}
          <p className={`text-xs ${muted}`}>ה-Excel זהה לקובץ שפריוריטי מייצא: אותן שורות כותרת, אותן 33 עמודות, אותו סדר לפי "שורה". מולאו רק "כמות שנספרה" ו"הפרש ספירה". שורות שלא נספרו נשארות כמו בפריוריטי, ומפורטות בדף נפרד.</p>
          <p className={`text-xs ${muted}`}>בפריוריטי: עומדים על השורה הראשונה בעמודת הכמות שנספרה, ומדביקים (Ctrl+V). הכמויות נכנסות לפי הסדר.</p>
        </div>
      )}

      {paste && (
        <div className={`${card} p-5 space-y-3`}>
          <h3 className={`font-bold ${strong}`}>3. בדיקה אחרי ההדבקה</h3>
          {doc?.docno ? (<>
            <p className={`text-sm ${muted}`}>אחרי שהדבקתם ושמרתם בפריוריטי — האתר קורא את {doc.docno} ומשווה כל שורה.</p>
            <button type="button" className={primary} disabled={!!busy} onClick={verifyApi}>{busy ? <><Loader2 className="w-4 h-4 animate-spin" />{busy}</> : <><ListChecks className="w-4 h-4" />בדוק מול פריוריטי</>}</button>
          </>) : <p className={`text-sm ${muted}`}>מייצאים שוב את שורות הטופס מפריוריטי (עכשיו עם הכמויות שהודבקו) וטוענים כאן — האתר משווה שורה-שורה.</p>}
          {v && <div className={`text-sm p-3 rounded-xl ${v.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
            {v.ok ? `✓ כל ${v.lines.toLocaleString()} השורות תואמות (${when(v.at)})` : `${v.issues.length} שורות לא תואמות (${when(v.at)}):`}
            {!v.ok && <ul className="mt-1 text-xs space-y-0.5">{v.issues.slice(0, 30).map((x, i) => <li key={i}>שורה {x.i} · {x.k}: {x.kind === 'order' ? `בטופס יש כאן ${x.k}, ציפינו ל-${x.wantK} (הסדר השתנה — טענו את הטופס מחדש)` : x.kind === 'missing' ? 'חסרה בטופס' : x.kind === 'extra' ? 'שורה נוספת בטופס' : `בטופס ${fmt(x.got)}, נספר ${fmt(x.want)}`}</li>)}</ul>}
          </div>}
          {doc?.docno ? null : !vraw ? <TableIn title="טעינת הטופס אחרי ההדבקה" {...{ dark, muted, btn, input }} onRows={r => { setVraw(r); setVcols(detectColumns(r, known)); }} />
            : (<div className="space-y-3">
              <ColumnPicker rows={vraw} cols={vcols} setCols={setVcols} dark={dark} muted={muted} input={input} fields={[['k', 'מק"ט'], ['counted', 'כמות שנספרה']]} />
              <div className="flex gap-2"><button type="button" disabled={vcols.k < 0 || vcols.counted < 0} className={primary} onClick={runVerify}>בדוק</button><button type="button" className={btn} onClick={() => { setVraw(null); setVcols(null); }}>ביטול</button></div>
            </div>)}
        </div>
      )}
    </div>
  );
};

// ── guides ──
const GuideTitle = ({ strong, children }) => <h3 className={`font-bold text-base mt-2 ${strong}`}>{children}</h3>;
const Guide = ({ card, strong, muted, full }) => {
  const H = GuideTitle;
  return (
    <div className={`${card} p-5 space-y-3 text-sm leading-relaxed max-w-3xl`}>
      <H strong={strong}>לסופרים — איך סופרים</H>
      <ol className="list-decimal pr-5 space-y-1.5">
        <li>בוחרים למעלה את <b>האזור</b> שבו אתם סופרים. כל מה שתרשמו נשמר על האזור הזה.</li>
        <li>מוצאים את הפריט: <b>סריקת ברקוד</b> (כפתור המצלמה), או חיפוש לפי מק"ט / תיאור. כוכבית (*) מחליפה כל רצף — למשל <span dir="ltr">WOLF*24V</span>.</li>
        <li>סופרים <b>הכל</b> מאותו פריט שנמצא באזור שלכם, ורושמים כמה <b>יחידות</b>. אם יש אריזות סגורות — רושמים אותן בשדה האריזות, והאתר מכפיל.</li>
        <li>אותו פריט בכמה מקומות באזור? אפשר לרשום כמה פעמים — הכמויות <b>מתחברות</b>. אל תחברו בראש; רשמו כל מקום בנפרד.</li>
        <li>טעיתם? ב"הספירות שלי" מוחקים את הרישום ורושמים מחדש (המחיקה נשמרת בהיסטוריה).</li>
        <li>פריט שלא מופיע ברשימה — "הוספת פריט שלא ברשימה", עם המק"ט מהמדבקה.</li>
        <li>פריט פגום, פתוח או לא בטוח — רושמים את הכמות וכותבים הערה.</li>
        <li><b>לא מזיזים סחורה</b> בזמן הספירה, ולא סופרים סחורה שכבר נמכרה וממתינה למשלוח (שימו אותה בצד עם שלט).</li>
        <li>"לספירה חוזרת" — המנהל ביקש לספור שוב. סופרים מחדש את <b>כל</b> הכמות של הפריט (בכל האזור), כי הספירה החוזרת מחליפה את הראשונה.</li>
      </ol>
      {full && (<>
        <H strong={strong}>למנהל — סדר העבודה</H>
        <ol className="list-decimal pr-5 space-y-1.5">
          <li><b>כמה ימים לפני:</b> מוסיפים את הסופרים בניהול המשתמשים (כפתור השמירה ← משתמשים) עם הרשאה <b>"ספירה שנתית"</b> בלבד. מחלקים את המחסן לאזורים בלשונית "ניהול ובקרה", ומדביקים מדבקות אזור במחסן.</li>
          <li><b>ביום הספירה, לפני שמתחילים:</b> מקלידים בפריוריטי את כל המסמכים של היום (חשבוניות, תעודות משלוח, קליטות, העברות). מסנכרנים באתר את המלאי (מרכז הסנכרונים ← מלאי).</li>
          <li><b>פותחים בפריוריטי מסמך ספירה</b> במסך <b>"ספירות מלאי"</b> למחסן Main, וממלאים בו את שורות כל הפריטים (בפעולה של המסך שמכינה את שורות הספירה). הכמות במלאי בשורות (במסמכים הנקודתיים שלכם היא מופיעה בשורה ליד "כמות שנספרה") היא מה שפריוריטי ישווה אליו — לכן פותחים את המסמך רק אחרי שכל התנועות הוקלדו.</li>
          <li><b>באתר:</b> פותחים ספירה חדשה, ובלשונית "פריוריטי" לוחצים <b>"משיכת מסמך ספירה מפריוריטי"</b> ובוחרים את המסמך (האתר קורא את השורות בסדר שלהן, עם הכמות במלאי). בוחרים אם הספירה עיוורת, ולוחצים <b>"מתחילים לספור"</b>.</li>
          <li><b>בזמן הספירה:</b> עוקבים בלשונית "ניהול ובקרה" — מה נספר, לפי אזור וסופר. לא מוציאים ולא מקבלים סחורה. אם בכל זאת יצאה — האתר מציג ליד הפריט מה יצא ונכנס מאז ההתחלה (אחרי סנכרון).</li>
          <li><b>בדיקה:</b> "סיום ספירה". עוברים על "עם הפרש" ו"מומלץ לספור שוב" — שולחים לספירה חוזרת (סופר אחר, אם אפשר). מאשרים שורות, ומתקנים ידנית רק כשברור מה הנכון.</li>
          <li><b>מה שלא נספר:</b> בודקים ברשימת "לא נספרו". פריט שבאמת אין ממנו — רושמים 0 בעמודת "נספר".</li>
          <li><b>מעבירים לפריוריטי:</b> בלשונית "פריוריטי" ← "העתק את עמודת הכמויות", ובמסמך הספירה בפריוריטי מדביקים בעמודת הכמות שנספרה, מהשורה הראשונה.</li>
          <li><b>בודקים:</b> שומרים את המסמך בפריוריטי, ובאתר לוחצים <b>"בדוק מול פריוריטי"</b> — האתר קורא את המסמך ומראה כל שורה שלא תואמת.</li>
          <li><b>עדכון המלאי בפריוריטי</b> (הפעולה שהופכת את הספירה לסופית ומעדכנת את היתרות) — עושים בפריוריטי בעצמכם, אחרי שהבדיקה עברה. מומלץ לתאם את העיתוי עם רואה החשבון (תאריך המסמך = תאריך הספירה).</li>
          <li><b>אחרי:</b> "סגור ספירה", ושומרים את "דוח ספירה ל-Excel" לרואה החשבון. אם ספרתם את {SECOND_WH} — "עדכן {SECOND_WH} באתר".</li>
        </ol>
        <p className={`text-xs ${muted}`}>שמות הפעולות בתפריטי פריוריטי עשויים להיות מעט שונים אצלכם (תלוי גרסה והגדרות). אם משהו לא מסתדר — שלחו לי צילום מסך של מסמך הספירה, ואעדכן את ההדרכה בדיוק לפי המסך שלכם.</p>
      </>)}
    </div>
  );
};

export default YearCountPage;
