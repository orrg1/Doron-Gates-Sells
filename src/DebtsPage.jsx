// ─── Customer debts (read only from Priority's "אובליגו לקוחות") ───
// The server reads the balances every night and the open invoices of customers whose balance moved
// (the dataset custDebts). Here: aging by due date, the customers to chase, collection by month,
// and the person's own follow-up notes / credit limits (saved on the server, never sent to Priority).
import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, RefreshCw, Search, ChevronDown, AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from './cloud.js';
import { debtAging, DEBT_BUCKETS } from './core/debts.js';
import { CREDIT_POLICIES, skipDebtSet } from './core/customers.js';

const ils = (v) => '₪' + Math.round(v || 0).toLocaleString('he-IL');
const ilsShort = (v) => { const a = Math.abs(v || 0); return a >= 1e6 ? `₪${(v / 1e6).toFixed(2)}M` : a >= 1e3 ? `₪${Math.round(v / 1e3)}K` : ils(v); };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—';
const readLS = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fb; } catch { return fb; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* best-effort */ } };
const BUCKET_COLOR = { notDue: '#94a3b8', d30: '#f59e0b', d60: '#f97316', d90: '#ef4444', over90: '#991b1b' };
const MONTHS_HE = ['ינו', 'פבר', 'מרץ', 'אפר', 'מאי', 'יונ', 'יול', 'אוג', 'ספט', 'אוק', 'נוב', 'דצמ'];

const gunzipJson = async (blob, gz) => {
  const text = gz ? await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await blob.text();
  return JSON.parse(text);
};
async function fetchDebtsFromServer() {
  const { data: row, error } = await supabase.from('datasets').select('path').eq('key', 'custDebts').maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const { data: blob, error: e2 } = await supabase.storage.from('datasets').download(row.path);
  if (e2) throw e2;
  return gunzipJson(blob, row.path.endsWith('.gz'));
}

export default function DebtsPage({ isDarkMode, idbGet, onOpenCustomer = null, custMarks = { pol: {} } }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState(() => readLS('custCreditLimits', {}));
  const [notes, setNotes] = useState(() => readLS('custDebtNotes', {}));
  const history = useMemo(() => readLS('custDebtsHistory', []), []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('overdue');
  const [sort, setSort] = useState('overdue');
  const [open, setOpen] = useState(null);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

  useEffect(() => {
    let off = false;
    (async () => {
      try { const v = await idbGet('custDebts'); if (!off && v) setData(v); } catch { /* not downloaded yet */ }
      if (!off) setLoading(false);
    })();
    return () => { off = true; };
  }, [idbGet]);

  const skip = useMemo(() => skipDebtSet(custMarks.pol || {}), [custMarks]);
  const a = useMemo(() => data ? debtAging(data, { today, limits, skip }) : null, [data, today, limits, skip]);

  const refresh = async (full = false) => {
    setBusy(true); setMsg(full ? 'קורא את כל החובות מפריוריטי…' : 'קורא יתרות ומעדכן את מי שהשתנה…');
    try {
      const { data: r, error } = await supabase.functions.invoke('priority-sync', { body: { action: 'debts', full } });
      if (error) { let m = error.message; try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch { /* generic */ } throw new Error(m); }
      const fresh = await fetchDebtsFromServer();
      if (fresh) setData(fresh);
      setMsg(`עודכן: ${r.customers} לקוחות עם יתרה · ${r.full ? 'נקרא הכל' : `חשבוניות נקראו מחדש ל-${r.refreshed} לקוחות שהיתרה שלהם השתנתה`} · ${r.rows.toLocaleString()} שורות מהמכסה`);
    } catch (e) { setMsg(`לא הצליח: ${e.message || e}`); }
    setBusy(false);
  };
  const setLimit = (id, v) => setLimits(prev => { const n = { ...prev }; const x = Math.round(Number(v)); if (x > 0) n[id] = x; else delete n[id]; writeLS('custCreditLimits', n); return n; });
  const setNote = (id, patch) => setNotes(prev => { const n = { ...prev, [id]: { ...(prev[id] || {}), ...patch, at: new Date().toISOString() } }; if (!n[id].text && !n[id].follow) delete n[id]; writeLS('custDebtNotes', n); return n; });

  const dark = isDarkMode;
  const muted = dark ? 'text-slate-400' : 'text-slate-500', strong = dark ? 'text-slate-100' : 'text-slate-800';
  const box = `rounded-2xl border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-100'}`;
  const inp = `px-2 py-1 rounded-lg border text-sm ${dark ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;

  if (loading) return <div className="flex justify-center py-20"><Loader2 className={`w-7 h-7 animate-spin ${muted}`} /></div>;

  const header = (
    <div className={`${box} p-5 flex flex-wrap items-start gap-4`}>
      <div className="flex items-center gap-3 flex-1 min-w-[240px]">
        <div className={`p-2.5 rounded-xl ${dark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}><Wallet className="w-5 h-5" /></div>
        <div>
          <h2 className={`text-lg font-bold ${strong}`}>חובות לקוחות</h2>
          <p className={`text-xs ${muted}`}>מפריוריטי (אובליגו לקוחות, קריאה בלבד). מתעדכן כל לילה: היתרות של כולם, והחשבוניות הפתוחות רק של מי שהיתרה שלו השתנתה; בסנכרון השבועי — הכל.
            {a?.at ? ` · עודכן ${new Date(a.at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={() => refresh(false)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />רענן עכשיו
        </button>
        <button type="button" disabled={busy} onClick={() => { if (window.confirm('לקרוא את כל החובות מחדש? (כ-1,700 שורות מהמכסה)')) refresh(true); }} className={`px-3 py-2 rounded-xl text-sm font-semibold border disabled:opacity-50 ${dark ? 'border-slate-600 text-slate-300' : 'border-slate-300 text-slate-600'}`}>קריאה מלאה</button>
      </div>
      {msg && <p className={`w-full text-xs ${muted}`} role="status">{msg}</p>}
    </div>
  );
  if (!a) return <div className="space-y-4">{header}<div className={`${box} p-8 text-center text-sm ${muted}`}>עוד לא נקראו חובות. לחץ "רענן עכשיו" — הקריאה הראשונה קוראת הכל.</div></div>;

  const t = a.totals;
  const overdueBy = (c) => filter === 'skipped' ? !!c.skipped : !c.skipped && ({ all: true, overdue: c.overdue > 0, d60: c.maxLate > 60 && c.overdue > 0, d90: c.maxLate > 90 && c.overdue > 0, limit: c.overLimit > 0,
    follow: !!notes[c.id]?.follow && notes[c.id].follow <= today, credit: c.bal < 0 })[filter];
  const rows = a.customers.filter(c => overdueBy(c) && (!q || c.name.includes(q) || c.id.includes(q)))
    .sort((x, y) => sort === 'bal' ? y.bal - x.bal : sort === 'late' ? y.maxLate - x.maxLate : sort === 'name' ? x.name.localeCompare(y.name, 'he') : y.overdue - x.overdue || y.bal - x.bal);
  const followDue = a.customers.filter(c => notes[c.id]?.follow && notes[c.id].follow <= today).length;
  const bTotal = DEBT_BUCKETS.reduce((s, b) => s + Math.max(0, t.buckets[b.id] || 0), 0) || 1;
  const maxMonth = Math.max(1, ...a.months.slice(0, 8).map(m => m.value));
  const hist = history.slice(-90);
  const histMax = Math.max(1, ...hist.map(h => h.total)), histMin = Math.min(...hist.map(h => h.total), histMax);

  return (
    <div className="space-y-4 animate-in fade-in duration-300" dir="rtl">
      {header}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['סך החוב', ilsShort(t.bal), `${a.customers.filter(c => c.bal > 0).length} לקוחות`],
          ['עבר מועד התשלום', ilsShort(t.overdue), t.bal > 0 ? `${Math.round(t.overdue / t.bal * 100)}% מהחוב` : '', 'text-red-500'],
          ['באיחור מעל 90 יום', ilsShort(t.buckets.over90), `${a.customers.filter(c => c.maxLate > 90 && c.overdue > 0).length} לקוחות`],
          ['לחזור אליהם היום', followDue, `${t.overLimit} לקוחות מעל תקרת האשראי${t.skipped.n ? ` · ${ilsShort(t.skipped.bal)} בתביעה / אבוד (לא נספר)` : ''}`],
        ].map(([title, v, sub, cls]) => (
          <div key={title} className={`${box} p-4`}>
            <p className={`text-xs ${muted}`}>{title}</p>
            <p className={`text-2xl font-bold tabular-nums ${cls || strong}`}>{v}</p>
            <p className={`text-xs ${muted}`}>{sub}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className={`${box} p-5 lg:col-span-2`}>
          <p className={`font-bold text-sm ${strong}`}>גיול חובות — לפי כמה זמן עבר מתאריך הפירעון</p>
          <div className="flex h-7 rounded-lg overflow-hidden mt-3" role="img" aria-label="התפלגות החוב לפי ימי איחור">
            {DEBT_BUCKETS.map(b => { const v = Math.max(0, t.buckets[b.id] || 0); return v > 0 ? <div key={b.id} style={{ width: `${v / bTotal * 100}%`, background: BUCKET_COLOR[b.id] }} title={`${b.label}: ${ils(v)}`} /> : null; })}
          </div>
          <div className="grid grid-cols-5 gap-2 mt-3">
            {DEBT_BUCKETS.map(b => (
              <div key={b.id} className="text-xs">
                <p className={`flex items-center gap-1 ${muted}`}><span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: BUCKET_COLOR[b.id] }} />{b.label}</p>
                <p className={`font-bold tabular-nums ${strong}`}>{ilsShort(t.buckets[b.id] || 0)}</p>
              </div>
            ))}
          </div>
          <p className={`text-[11px] mt-3 ${muted}`}>לפי החשבוניות הפתוחות בפריוריטי. זיכויים ותשלומים שלא הותאמו לחשבונית מקוזזים מהחשבוניות הוותיקות ביותר של אותו לקוח (כמו בכרטסת), כך שהגיול מראה מה באמת עוד חייבים.</p>
        </div>
        <div className={`${box} p-5`}>
          <p className={`font-bold text-sm ${strong}`}>צפי גבייה לפי חודש</p>
          <p className={`text-[11px] ${muted}`}>לפי תאריכי הפירעון; מה שכבר עבר מועדו — בחודש הנוכחי</p>
          <div className="space-y-1.5 mt-3">
            {a.months.slice(0, 8).map(m => (
              <div key={m.m} className="flex items-center gap-2 text-xs">
                <span className={`w-14 shrink-0 ${muted}`}>{MONTHS_HE[Number(m.m.slice(5)) - 1]}-{m.m.slice(2, 4)}</span>
                <div className={`flex-1 h-4 rounded ${dark ? 'bg-slate-700' : 'bg-slate-100'}`}><div className="h-4 rounded bg-emerald-500" style={{ width: `${m.value / maxMonth * 100}%` }} /></div>
                <span className={`w-16 text-left tabular-nums ${strong}`}>{ilsShort(m.value)}</span>
              </div>
            ))}
          </div>
          {hist.length > 1 && (
            <div className="mt-4">
              <p className={`text-[11px] ${muted}`}>סך החוב — {hist.length} ימים אחרונים</p>
              <svg viewBox="0 0 200 40" className="w-full h-10" preserveAspectRatio="none" role="img" aria-label="מגמת סך החוב">
                <polyline fill="none" stroke="#10b981" strokeWidth="1.5" points={hist.map((h, i) => `${i / (hist.length - 1) * 200},${38 - (h.total - histMin) / ((histMax - histMin) || 1) * 34}`).join(' ')} />
              </svg>
            </div>
          )}
        </div>
      </div>

      <div className={`${box} overflow-hidden`}>
        <div className="p-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className={`w-4 h-4 absolute right-2.5 top-2.5 ${muted}`} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="חיפוש לקוח / מספר" aria-label="חיפוש לקוח" className={`${inp} pr-8 py-2 w-56`} />
          </div>
          {[['overdue', 'באיחור'], ['d60', 'מעל 60 יום'], ['d90', 'מעל 90 יום'], ['follow', `לחזור היום (${followDue})`], ['limit', 'מעל התקרה'], ['credit', 'יתרת זכות'], ['all', 'כולם'], ...(t.skipped.n ? [['skipped', `בתביעה / חוב אבוד (${t.skipped.n})`]] : [])].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${filter === k ? 'bg-slate-900 text-white border-slate-900' : (dark ? 'border-slate-600 text-slate-300' : 'border-slate-200 text-slate-600')}`}>{l}</button>
          ))}
          <div className="flex-1" />
          <label className={`text-xs ${muted}`}>מיון{' '}
            <select value={sort} onChange={e => setSort(e.target.value)} className={inp} style={dark ? { background: '#0f172a', color: '#f1f5f9' } : {}}>
              <option value="overdue">סכום באיחור</option><option value="bal">חוב</option><option value="late">ימי איחור</option><option value="name">שם</option>
            </select>
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className={`w-full text-sm text-right min-w-[860px] ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
            <thead className={`text-[11px] ${dark ? 'bg-slate-900 text-slate-400' : 'bg-slate-50 text-slate-500'}`}>
              <tr>{['לקוח', 'חוב', 'באיחור', 'האיחור הגדול', 'ממוצע איחור', 'חשבוניות', 'תקרה', 'מעקב', ''].map((h, i) => <th key={i} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>
              {rows.slice(0, 300).map(c => {
                const n = notes[c.id] || {}; const isOpen = open === c.id;
                return (
                  <React.Fragment key={c.id}>
                    <tr className={`cursor-pointer ${dark ? 'hover:bg-slate-700/30' : 'hover:bg-slate-50'}`} onClick={() => setOpen(isOpen ? null : c.id)}>
                      <td className={`px-3 py-2.5 font-medium ${strong}`}>{onOpenCustomer ? <button type="button" onClick={e => { e.stopPropagation(); onOpenCustomer(c.id); }} className="hover:underline text-right" title="כרטיס לקוח">{c.name}</button> : c.name}{(() => { const pm = custMarks.pol?.[c.id]; const pd = pm?.policy && pm.policy !== 'normal' ? CREDIT_POLICIES.find(x => x.id === pm.policy) : null; return pd ? <span className={`mr-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${pd.tone === 'now' ? 'bg-red-600 text-white' : pd.tone === 'watch' ? 'bg-amber-100 text-amber-900' : 'bg-slate-200 text-slate-700'}`}>{pd.label}</span> : null; })()}<span className={`block text-[11px] font-mono ${muted}`}>{c.id}</span></td>
                      <td className="px-3 py-2.5 tabular-nums font-semibold">{ils(c.bal)}</td>
                      <td className={`px-3 py-2.5 tabular-nums font-bold ${c.overdue > 0 ? 'text-red-500' : muted}`}>{c.overdue > 0 ? ils(c.overdue) : '—'}</td>
                      <td className="px-3 py-2.5 text-xs">{c.maxLate > 0 ? <><span className="font-bold" style={{ color: BUCKET_COLOR[c.maxLate > 90 ? 'over90' : c.maxLate > 60 ? 'd90' : c.maxLate > 30 ? 'd60' : 'd30'] }}>{c.maxLate} ימים</span><span className={`block ${muted}`}>מ-{dmy(c.oldestDue)}</span></> : <span className={muted}>—</span>}</td>
                      <td className="px-3 py-2.5 text-xs tabular-nums">{c.avgLate ? `${c.avgLate} ימים` : '—'}</td>
                      <td className="px-3 py-2.5 text-xs tabular-nums">{c.items.length}</td>
                      <td className="px-3 py-2.5 text-xs">{c.limit ? <>{ilsShort(c.limit)}{c.overLimit ? <span className="block text-red-500 font-semibold">חריגה {ilsShort(c.overLimit)}</span> : null}</> : <span className={muted}>—</span>}</td>
                      <td className="px-3 py-2.5 text-xs max-w-[220px]">{n.follow && <span className={`font-semibold ${n.follow <= today ? 'text-orange-600' : muted}`}>לחזור {dmy(n.follow)} · </span>}<span className={muted}>{n.text || ''}</span></td>
                      <td className="px-3 py-2.5"><ChevronDown className={`w-4 h-4 transition-transform ${muted} ${isOpen ? 'rotate-180' : ''}`} /></td>
                    </tr>
                    {isOpen && (
                      <tr><td colSpan={9} className={`px-4 py-4 ${dark ? 'bg-slate-900/40' : 'bg-slate-50/70'}`}>
                        <div className="grid lg:grid-cols-3 gap-4">
                          <div className="lg:col-span-2 overflow-x-auto">
                            <p className={`text-xs font-bold mb-2 ${strong}`}>חשבוניות פתוחות ({c.items.length})</p>
                            <table className="w-full text-xs text-right min-w-[480px]">
                              <thead className={muted}><tr><th className="px-2 py-1">מסמך</th><th className="px-2 py-1">סוג</th><th className="px-2 py-1">תאריך</th><th className="px-2 py-1">לפירעון</th><th className="px-2 py-1">סכום</th><th className="px-2 py-1">איחור</th></tr></thead>
                              <tbody>{c.items.map((it, i) => (
                                <tr key={i} className={`border-t ${dark ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <td className="px-2 py-1 font-mono">{it.iv || '—'}</td><td className="px-2 py-1">{it.t || ''}</td><td className="px-2 py-1">{dmy(it.d)}</td><td className="px-2 py-1">{dmy(it.due)}</td>
                                  <td className={`px-2 py-1 tabular-nums ${it.s < 0 ? (dark ? 'text-emerald-300' : 'text-emerald-700') : ''}`}>{ils(it.s)}{it.s > 0 && it.open < it.s ? <span className={`block text-[10px] ${muted}`}>נשאר {ils(it.open)} אחרי קיזוז</span> : null}</td>
                                  <td className="px-2 py-1">{it.late > 0 && it.open > 0 ? <span className="font-semibold" style={{ color: BUCKET_COLOR[it.late > 90 ? 'over90' : it.late > 60 ? 'd90' : it.late > 30 ? 'd60' : 'd30'] }}>{it.late} ימים</span> : <span className={muted}>{it.late < 0 ? `בעוד ${-it.late} ימים` : '—'}</span>}</td>
                                </tr>
                              ))}</tbody>
                            </table>
                            {!c.items.length && <p className={`text-xs ${muted}`}>אין חשבוניות פתוחות (יתרה בכרטסת בלבד).</p>}
                          </div>
                          <div className="space-y-3" onClick={e => e.stopPropagation()}>
                            <label className={`block text-xs font-semibold ${muted}`}>הערת גבייה
                              <textarea defaultValue={n.text || ''} onBlur={e => setNote(c.id, { text: e.target.value.trim() })} rows={3} placeholder="דיברתי איתו, הבטיח לשלם ב-15…" className={`${inp} w-full mt-1`} />
                            </label>
                            <label className={`block text-xs font-semibold ${muted}`}>לחזור אליו בתאריך
                              <input type="date" value={n.follow || ''} onChange={e => setNote(c.id, { follow: e.target.value })} className={`${inp} w-full mt-1`} />
                            </label>
                            <label className={`block text-xs font-semibold ${muted}`}>תקרת אשראי (₪)
                              <input type="number" min="0" defaultValue={c.limit || ''} onBlur={e => setLimit(c.id, e.target.value)} placeholder="ללא" className={`${inp} w-full mt-1`} />
                            </label>
                            {n.at && <p className={`text-[11px] ${muted}`}>עודכן {new Date(n.at).toLocaleDateString('he-IL')}</p>}
                            <p className={`text-[11px] ${muted}`}>נשמר באתר בלבד — לא נשלח לפריוריטי.</p>
                          </div>
                        </div>
                      </td></tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p className={`text-center py-8 text-sm ${muted}`}>אין לקוחות בסינון הזה</p>}
          {rows.length > 300 && <p className={`text-center py-3 text-xs ${muted}`}>מוצגים 300 מתוך {rows.length} — אפשר לחפש לפי שם</p>}
        </div>
      </div>
      {t.overLimit > 0 && <p className={`text-xs flex items-center gap-1 ${muted}`}><AlertTriangle className="w-3.5 h-3.5 text-orange-500" />{t.overLimit} לקוחות מעל תקרת האשראי שהגדרת.</p>}
    </div>
  );
}
