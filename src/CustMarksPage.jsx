// ─── Customers → "סימונים ומעקב": everything the person marked on customers, in one place ───
// Reads what the customer card saves (policy, tags, watch, follow-up dates) plus the debts dataset and the learned
// payments for the suggested marks. Saved on the site only — nothing is sent to Priority.
import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarClock, Sparkles, Tag, Check, X } from 'lucide-react';
import { supabase } from './cloud.js';
import { debtAging, payDelaysOf } from './core/debts.js';
import { CREDIT_POLICIES, DEFAULT_TAGS, markSuggestions } from './core/customers.js';

const readLS = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fb; } catch { return fb; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* best-effort */ } };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—';
const short = (v) => { const a = Math.abs(v || 0); return a >= 1e6 ? `₪${(v / 1e6).toFixed(2)}M` : a >= 1e3 ? `₪${Math.round(v / 1e3)}K` : '₪' + Math.round(v || 0).toLocaleString('he-IL'); };
const POL_CLS = { now: 'bg-red-600 text-white', watch: 'bg-amber-100 text-amber-900', muted: 'bg-slate-200 text-slate-700' };
const me = async () => { try { const { data } = await supabase.auth.getUser(); return (data?.user?.email || '').split('@')[0]; } catch { return ''; } };
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);

export default function CustMarksPage({ isDarkMode, idbGet, customers = {}, onOpenCustomer, onChanged }) {
  const dark = isDarkMode;
  const today = new Date().toISOString().slice(0, 10);
  const [pol, setPol] = useState(() => readLS('custPolicy', {}));
  const [notes, setNotes] = useState(() => readLS('custDebtNotes', {}));
  const [watch] = useState(() => readLS('custWatch', {}));
  const [skip, setSkip] = useState(() => readLS('custSuggestSkip', {}));
  const tagDefs = readLS('custTagDefs', null) || DEFAULT_TAGS;
  const [debts, setDebts] = useState(null);
  const [filter, setFilter] = useState('');
  useEffect(() => { let off = false; idbGet?.('custDebts').then(v => { if (!off) setDebts(v || null); }).catch(() => {}); return () => { off = true; }; }, [idbGet]);
  // re-read when the card (opened from here) saved something
  useEffect(() => { const f = () => { setPol(readLS('custPolicy', {})); setNotes(readLS('custDebtNotes', {})); }; window.addEventListener('focus', f); const t = setInterval(f, 4000); return () => { window.removeEventListener('focus', f); clearInterval(t); }; }, []);

  const nameOf = (id) => customers[id]?.name || debts?.customers?.[id]?.n || id;
  const aging = useMemo(() => {
    if (!debts?.customers) return {};
    const a = debtAging(debts, { today });
    return Object.fromEntries(a.customers.map(c => [String(c.id), c]));
  }, [debts, today]);
  const pays = useMemo(() => payDelaysOf(readLS('custPayLog', {})).byCust, []);

  // ── needs attention: follow-up dates that arrived, marks whose date is near/past ──
  const attention = useMemo(() => {
    const out = [];
    Object.entries(notes).forEach(([id, n]) => { if (n?.follow && n.follow <= today) out.push({ id, kind: 'follow', d: n.follow, t: n.text || 'לחזור אליו' }); });
    Object.entries(pol).forEach(([id, p]) => { if (p?.until && (p.policy && p.policy !== 'normal' || (p.tags || []).length) && p.until <= addDays(today, 7)) out.push({ id, kind: 'until', d: p.until, t: `${CREDIT_POLICIES.find(x => x.id === (p.policy || 'normal'))?.label || ''}${p.note ? ' — ' + p.note : ''}` }); });
    return out.sort((a, b) => a.d.localeCompare(b.d));
  }, [notes, pol, today]);

  // ── suggestions over every customer we know about ──
  const suggestions = useMemo(() => {
    const ids = new Set([...Object.keys(aging), ...Object.keys(pays)]);
    const out = [];
    ids.forEach(id => {
      const d = aging[id];
      markSuggestions({ debt: d ? { maxLate: d.maxLate, overdue: d.overdue } : null, pay: pays[id] || null, pol: pol[id] || {} })
        .forEach(s => { const key = `${id}|${s.kind}|${s.p || s.t}`; if (!skip[key]) out.push({ ...s, id, key, overdue: d?.overdue || 0 }); });
    });
    return out.sort((a, b) => b.overdue - a.overdue);
  }, [aging, pays, pol, skip]);

  const savePol = async (id, patch, what) => {
    const by = await me();
    const all = readLS('custPolicy', {}); const cur = all[id] || {};
    all[id] = { ...cur, ...patch, hist: [...(cur.hist || []), { at: new Date().toISOString(), by, what }].slice(-40) };
    writeLS('custPolicy', all); setPol(all); onChanged?.();
  };
  const approve = (s) => s.kind === 'policy'
    ? savePol(s.id, { policy: s.p }, `מדיניות: ${CREDIT_POLICIES.find(x => x.id === s.p)?.label} (מהצעה)`)
    : savePol(s.id, { tags: [...new Set([...((pol[s.id] || {}).tags || []), s.t])] }, `נוסף סימון: ${tagDefs.find(t => t.id === s.t)?.label || s.t} (מהצעה)`);
  const dismiss = (s) => { const n = { ...skip, [s.key]: today }; setSkip(n); writeLS('custSuggestSkip', n); };
  const clearFollow = (id) => { const all = readLS('custDebtNotes', {}); if (!all[id]) return; all[id] = { ...all[id], follow: '', at: new Date().toISOString() }; if (!all[id].text) delete all[id]; writeLS('custDebtNotes', all); setNotes(all); };

  // ── marked customers ──
  const marked = useMemo(() => Object.entries(pol)
    .filter(([, p]) => (p.policy && p.policy !== 'normal') || (p.tags || []).length || p.note)
    .map(([id, p]) => ({ id, ...p, policy: p.policy || 'normal', last: (p.hist || []).slice(-1)[0] || null, debt: aging[id] || null }))
    .sort((a, b) => (b.last?.at || '').localeCompare(a.last?.at || '')), [pol, aging]);
  const counts = useMemo(() => {
    const c = {}; marked.forEach(m => { if (m.policy !== 'normal') c['p:' + m.policy] = (c['p:' + m.policy] || 0) + 1; (m.tags || []).forEach(t => { c['t:' + t] = (c['t:' + t] || 0) + 1; }); }); return c;
  }, [marked]);
  const shown = filter ? marked.filter(m => { const [k, v] = filter.split(':'); return k === 'p' ? m.policy === v : (m.tags || []).includes(v); }) : marked;
  const watchRows = Object.entries(watch).map(([id, w]) => ({ id, ...w })).sort((a, b) => (b.since || '').localeCompare(a.since || ''));
  const upcoming = Object.entries(notes).filter(([, n]) => n?.follow && n.follow > today).map(([id, n]) => ({ id, ...n })).sort((a, b) => a.follow.localeCompare(b.follow));

  const box = `rounded-2xl border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-100'}`;
  const muted = dark ? 'text-slate-400' : 'text-slate-500', strong = dark ? 'text-slate-100' : 'text-slate-800';
  const th = `px-4 py-2.5 text-[11px] font-semibold ${dark ? 'bg-slate-900 text-slate-400' : 'bg-slate-50 text-slate-500'}`;
  const nameBtn = (id) => <button type="button" onClick={() => onOpenCustomer?.(id)} className={`font-semibold hover:underline text-right ${strong}`}>{nameOf(id)}</button>;
  const polChip = (p) => { const d = CREDIT_POLICIES.find(x => x.id === p); return d && p !== 'normal' ? <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${POL_CLS[d.tone]}`}>{d.label}</span> : null; };
  const tagChip = (t) => { const d = tagDefs.find(x => x.id === t); return <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded text-white" style={{ background: d?.color || '#64748b' }}>{d?.label || t}</span>; };
  const empty = (t) => <p className={`text-sm px-5 py-6 text-center ${muted}`}>{t}</p>;

  return (
    <div className="space-y-4 animate-in fade-in duration-400">
      <div className={box}>
        <div className="px-5 pt-4 pb-2 flex items-center gap-2"><Bell className="w-4 h-4 text-amber-500" /><h3 className={`font-bold ${strong}`}>דורש טיפול</h3><span className={`text-xs ${muted}`}>תאריכי "לחזור אליו" שהגיעו, וסימונים שהתאריך שלהם הגיע או מגיע השבוע</span></div>
        {attention.length ? <ul className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>{attention.map(a => (
          <li key={a.kind + a.id} className="px-5 py-2.5 flex flex-wrap items-center gap-3 text-sm">
            {nameBtn(a.id)}
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${a.kind === 'follow' ? (dark ? 'bg-blue-500/20 text-blue-200' : 'bg-blue-50 text-blue-800') : (dark ? 'bg-amber-500/20 text-amber-200' : 'bg-amber-50 text-amber-800')}`}>{a.kind === 'follow' ? 'לחזור אליו' : 'סימון עד'} {dmy(a.d)}</span>
            <span className={`flex-1 min-w-0 truncate ${muted}`}>{a.t}</span>
            {a.kind === 'follow' && <button type="button" onClick={() => clearFollow(a.id)} className={`text-xs px-2 py-1 rounded-lg border ${dark ? 'border-slate-600' : 'border-slate-200'}`}>טופל</button>}
          </li>))}</ul> : empty('אין כרגע דבר שממתין.')}
      </div>

      {suggestions.length > 0 && (
        <div className={box}>
          <div className="px-5 pt-4 pb-2 flex items-center gap-2"><Sparkles className="w-4 h-4 text-blue-500" /><h3 className={`font-bold ${strong}`}>הצעות לסימון</h3><span className={`text-xs ${muted}`}>מהחובות ומהתשלומים שנלמדו — אתה מאשר</span></div>
          <ul className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>{suggestions.slice(0, 60).map(s => (
            <li key={s.key} className="px-5 py-2.5 flex flex-wrap items-center gap-3 text-sm">
              {nameBtn(s.id)}
              {s.kind === 'policy' ? polChip(s.p) : tagChip(s.t)}
              <span className={`flex-1 min-w-0 ${muted}`}>{s.why}</span>
              <button type="button" onClick={() => approve(s)} className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white"><Check className="w-3.5 h-3.5" />אשר</button>
              <button type="button" onClick={() => dismiss(s)} className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border ${dark ? 'border-slate-600' : 'border-slate-200'}`}><X className="w-3.5 h-3.5" />לא רלוונטי</button>
            </li>))}</ul>
          {suggestions.length > 60 && <p className={`px-5 pb-3 text-xs ${muted}`}>מוצגות 60 מתוך {suggestions.length}.</p>}
        </div>
      )}

      <div className={`${box} overflow-hidden`}>
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-center gap-2">
          <Tag className="w-4 h-4 text-pink-500" /><h3 className={`font-bold ${strong}`}>לקוחות מסומנים</h3><span className={`text-xs ${muted}`}>{marked.length}</span>
          <div className="flex flex-wrap gap-1.5 mr-auto">
            <button type="button" onClick={() => setFilter('')} className={`text-xs px-2.5 py-1 rounded-full border ${!filter ? 'bg-slate-900 text-white border-slate-900' : (dark ? 'border-slate-600 text-slate-300' : 'border-slate-200')}`}>הכל</button>
            {CREDIT_POLICIES.filter(p => counts['p:' + p.id]).map(p => <button key={p.id} type="button" onClick={() => setFilter('p:' + p.id)} className={`text-xs px-2.5 py-1 rounded-full border ${filter === 'p:' + p.id ? 'bg-slate-900 text-white border-slate-900' : (dark ? 'border-slate-600 text-slate-300' : 'border-slate-200')}`}>{p.label} ({counts['p:' + p.id]})</button>)}
            {tagDefs.filter(t => counts['t:' + t.id]).map(t => <button key={t.id} type="button" onClick={() => setFilter('t:' + t.id)} className={`text-xs px-2.5 py-1 rounded-full border ${filter === 't:' + t.id ? 'bg-slate-900 text-white border-slate-900' : (dark ? 'border-slate-600 text-slate-300' : 'border-slate-200')}`}>{t.label} ({counts['t:' + t.id]})</button>)}
          </div>
        </div>
        {shown.length ? <div className="overflow-x-auto"><table className={`w-full text-sm text-right min-w-[720px] ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
          <thead><tr>{['לקוח', 'מדיניות', 'סימונים', 'הערה', 'עד', 'חוב באיחור', 'שינוי אחרון'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>{shown.map(m => (
            <tr key={m.id}>
              <td className="px-4 py-2.5">{nameBtn(m.id)}</td>
              <td className="px-4 py-2.5">{polChip(m.policy) || <span className={muted}>—</span>}</td>
              <td className="px-4 py-2.5"><div className="flex flex-wrap gap-1">{(m.tags || []).map(tagChip)}</div></td>
              <td className="px-4 py-2.5 text-xs max-w-[220px] truncate" title={m.note || ''}>{m.note || '—'}</td>
              <td className={`px-4 py-2.5 text-xs tabular-nums ${m.until && m.until <= today ? 'text-red-500 font-bold' : ''}`}>{m.until ? dmy(m.until) : '—'}</td>
              <td className={`px-4 py-2.5 tabular-nums ${m.debt?.overdue ? 'text-red-500 font-semibold' : ''}`}>{m.debt?.overdue ? short(m.debt.overdue) : '—'}</td>
              <td className={`px-4 py-2.5 text-xs ${muted}`}>{m.last ? `${dmy(m.last.at.slice(0, 10))}${m.last.by ? ' · ' + m.last.by : ''}` : '—'}</td>
            </tr>))}</tbody>
        </table></div> : empty('עוד לא סימנת לקוחות. מסמנים מתוך כרטיס הלקוח, בלשונית "סימונים ומעקב".')}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className={box}>
          <div className="px-5 pt-4 pb-2 flex items-center gap-2"><Bell className="w-4 h-4 text-violet-500" /><h3 className={`font-bold ${strong}`}>במעקב "תודיע לי"</h3></div>
          {watchRows.length ? <ul className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>{watchRows.map(w => (
            <li key={w.id} className="px-5 py-2.5 flex flex-wrap items-center gap-2 text-sm">
              {nameBtn(w.id)}
              <span className={`text-xs ${muted}`}>{[w.buy && 'כשקונה', w.pay && 'כשמשלם', w.limit && 'כשעובר מסגרת'].filter(Boolean).join(' · ')}</span>
              {w.since && <span className={`text-[11px] mr-auto ${muted}`}>מאז {dmy(w.since)}</span>}
            </li>))}</ul> : empty('אין לקוחות במעקב.')}
        </div>
        <div className={box}>
          <div className="px-5 pt-4 pb-2 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-blue-500" /><h3 className={`font-bold ${strong}`}>לחזור אליהם — בהמשך</h3></div>
          {upcoming.length ? <ul className={`divide-y ${dark ? 'divide-slate-700/50' : 'divide-slate-100'}`}>{upcoming.map(n => (
            <li key={n.id} className="px-5 py-2.5 flex flex-wrap items-center gap-2 text-sm">
              {nameBtn(n.id)}<span className={`text-xs tabular-nums font-semibold`}>{dmy(n.follow)}</span>
              {n.text && <span className={`flex-1 min-w-0 truncate text-xs ${muted}`}>{n.text}</span>}
            </li>))}</ul> : empty('אין תאריכים עתידיים.')}
        </div>
      </div>
    </div>
  );
}
