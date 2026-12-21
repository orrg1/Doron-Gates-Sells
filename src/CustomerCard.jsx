// ─── Customer card: everything about one customer, from anywhere on the site ───
// From what the site already holds (sales lines, debts, learned payments, excess stock, the person's notes) plus,
// on demand when the card opens, the contact people from Priority (a few rows, kept 30 days on this device).
// Policy, tags, call log, watch and credit limit are saved on the site only — nothing is sent to Priority.
import React, { useEffect, useMemo, useState } from 'react';
import { X, TrendingDown, Package, AlertTriangle, Phone, Mail, MessageCircle, Bell, BellOff, Printer, FileSpreadsheet, Plus, Users, Activity } from 'lucide-react';
import { supabase } from './cloud.js';
import { debtAging, payDelaysOf } from './core/debts.js';
import { CREDIT_POLICIES, DEFAULT_TAGS, linesByCustomer, healthScore, priceIndex, customerPrices, customerCredits, creditShareAll, dueProducts, similarBuys, payTrend } from './core/customers.js';

const ils = (v) => '₪' + Math.round(v || 0).toLocaleString('he-IL');
const ils2 = (v) => '₪' + (Math.round((v || 0) * 100) / 100).toLocaleString('he-IL', { minimumFractionDigits: Math.abs(v) < 100 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 });
const short = (v) => { const a = Math.abs(v || 0); return a >= 1e6 ? `₪${(v / 1e6).toFixed(2)}M` : a >= 1e3 ? `₪${Math.round(v / 1e3)}K` : ils(v); };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—';
const readLS = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fb; } catch { return fb; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* best-effort */ } };
const MON = ['ינו', 'פבר', 'מרץ', 'אפר', 'מאי', 'יונ', 'יול', 'אוג', 'ספט', 'אוק', 'נוב', 'דצמ'];
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const telHref = (p) => 'tel:' + String(p).replace(/[^\d+]/g, '');
const waHref = (p) => { let d = String(p).replace(/\D/g, ''); if (d.startsWith('0')) d = '972' + d.slice(1); return `https://wa.me/${d}`; };
const isMobile = (p) => /^0?5\d/.test(String(p).replace(/\D/g, ''));
const POL_CLS = { now: 'bg-red-600 text-white', watch: 'bg-amber-100 text-amber-900', muted: 'bg-slate-200 text-slate-700' };

// unit cost in ₪: the item's purchase cost × today's rate of its currency
const costIlsOf = () => {
  const cost = readLS('procurementCost', {}), cur = readLS('procurementCurrency', {}), rates = readLS('exchangeRates', {});
  return (k) => { const c = Number(cost[k]); if (!(c > 0)) return null; const code = String(cur[k] || 'ILS').toUpperCase(); const r = code === 'ILS' || code === 'NIS' ? 1 : Number(rates[code]); return r > 0 ? c * r : null; };
};
const me = async () => { try { const { data } = await supabase.auth.getUser(); return (data?.user?.email || '').split('@')[0]; } catch { return ''; } };

function Sparkline({ points, height = 36, color = '#3b82f6', ref2 = null }) {
  if (points.length < 2) return null;
  const vals = points.map(p => p.y).concat(ref2 != null ? [ref2] : []);
  const min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
  const yOf = (y) => height - 3 - (y - min) / span * (height - 6);
  return (
    <svg viewBox={`0 0 200 ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" aria-hidden="true">
      {ref2 != null && <line x1="0" x2="200" y1={yOf(ref2)} y2={yOf(ref2)} stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1" />}
      <polyline fill="none" stroke={color} strokeWidth="1.8" points={points.map((p, i) => `${(i / (points.length - 1)) * 200},${yOf(p.y)}`).join(' ')} />
    </svg>
  );
}

export default function CustomerCard({ id, onClose, isDarkMode, salesLines = [], customers = {}, stoppedPairs = [], idbGet, onOpenProduct, onOpenDebts }) {
  const [debts, setDebts] = useState(null);
  const [notes, setNotes] = useState(() => readLS('custDebtNotes', {}));
  const [limits, setLimits] = useState(() => readLS('custCreditLimits', {}));
  const [policies, setPolicies] = useState(() => readLS('custPolicy', {}));
  const [tagDefs, setTagDefs] = useState(() => readLS('custTagDefs', null) || DEFAULT_TAGS);
  const [watch, setWatch] = useState(() => readLS('custWatch', {}));
  const [calls, setCalls] = useState(() => readLS('custCallLog', {}));
  const [contacts, setContacts] = useState(() => { const c = readLS('custContactsCache', {})[id]; return c && Array.isArray(c.people) && Date.now() - Date.parse(c.at) < 30 * 864e5 ? c : null; });
  const [contactsMsg, setContactsMsg] = useState('');
  const [tab, setTab] = useState('summary');
  const [openSku, setOpenSku] = useState(null);
  const [openInv, setOpenInv] = useState(null);
  const [newCall, setNewCall] = useState('');
  const [newTag, setNewTag] = useState('');
  const [prodQ, setProdQ] = useState('');
  useEffect(() => { let off = false; idbGet?.('custDebts').then(v => { if (!off) setDebts(v || null); }).catch(() => {}); return () => { off = true; }; }, [idbGet]);
  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape') { if (openInv) setOpenInv(null); else onClose(); } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose, openInv]);
  // contact people: read from Priority when the card opens (a few rows), kept 30 days
  useEffect(() => {
    if (contacts) return; let off = false;
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke('priority-sync', { body: { action: 'cust-contacts', cid: id } });
        if (error || !Array.isArray(data?.people)) throw error || new Error('no data'); if (off) return;
        setContacts(data); const cache = readLS('custContactsCache', {}); cache[id] = data; writeLS('custContactsCache', cache);
      } catch { if (!off) setContactsMsg('אנשי הקשר לא נטענו (אין חיבור לפריוריטי כרגע)'); }
    })();
    return () => { off = true; };
  }, [id, contacts]);

  const card = customers[id] || {};
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const byCust = useMemo(() => linesByCustomer(salesLines), [salesLines]);
  const pIdx = useMemo(() => priceIndex(salesLines, { today }), [salesLines, today]);
  const creditAvg = useMemo(() => creditShareAll(salesLines, { today }), [salesLines, today]);
  const payLog = useMemo(() => readLS('custPayLog', {})[id] || [], [id]);

  const data = useMemo(() => {
    const lines = (byCust[String(id)] || []).slice().sort((a, b) => a.d.localeCompare(b.d));
    const name = card.name || lines[lines.length - 1]?.c || id;
    const costOf = costIlsOf();
    const d12 = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), d24 = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
    const byMonth = {}; let rev12 = 0, revPrev12 = 0, cost12 = 0, rev12WithCost = 0, last = '';
    lines.forEach(l => {
      const m = l.d.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + (l.v || 0);
      if ((l.v || 0) > 0 && l.d > last) last = l.d;
      if (l.d >= d12) { rev12 += l.v || 0; const c = costOf(l.k); if (c != null && l.q) { cost12 += c * l.q; rev12WithCost += l.v || 0; } }
      else if (l.d >= d24) revPrev12 += l.v || 0;
    });
    const months = []; const now = new Date();
    for (let i = 23; i >= 0; i--) { const dt = new Date(now.getFullYear(), now.getMonth() - i, 1); const m = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; months.push({ m, v: byMonth[m] || 0 }); }
    const marginPct = rev12WithCost > 0 ? Math.round((rev12WithCost - cost12) / rev12WithCost * 100) : null;
    const marginIls = rev12WithCost > 0 ? rev12WithCost - cost12 : null;
    const prices = customerPrices(lines, pIdx, { costOf, today });
    const credits = customerCredits(lines, { today });
    const due = dueProducts(lines, { today });
    const stopped = stoppedPairs.filter(p => String(p.cid) === String(id));
    const excess = readLS('procExcessSnapshot', null)?.items || [];
    const bought = {}; lines.filter(l => l.d >= d24 && (l.q || 0) > 0).forEach(l => { const b = (bought[l.k] ||= { q: 0, last: '' }); b.q += l.q; if (l.d > b.last) b.last = l.d; });
    const offer = excess.filter(x => bought[x.k]).map(x => ({ ...x, hisQ: Math.round(bought[x.k].q), hisLast: bought[x.k].last })).sort((a, b) => b.value - a.value).slice(0, 20);
    const invs = {}; lines.forEach(l => { const x = (invs[l.inv] ||= { inv: l.inv, d: l.d, v: 0, lines: [] }); x.v += l.v || 0; x.lines.push(l); });
    const invoices = Object.values(invs).sort((a, b) => b.d.localeCompare(a.d) || String(b.inv).localeCompare(String(a.inv)));
    return { lines, name, months, rev12, revPrev12, marginPct, marginIls, prices, credits, due, stopped, offer, last, invoices };
  }, [byCust, id, card.name, stoppedPairs, pIdx, today]);
  const nameIdx = useMemo(() => { const m = {}; salesLines.forEach(l => { if (l.k && l.n) m[l.k] = l.n; }); return m; }, [salesLines]);
  const similar = useMemo(() => tab === 'offer' ? similarBuys(String(id), byCust, { today, names: nameIdx }) : null, [tab, id, byCust, today, nameIdx]);

  const debt = useMemo(() => {
    if (!debts?.customers?.[id]) return null;
    const a = debtAging({ customers: { [id]: debts.customers[id] }, at: debts.at }, { today, limits });
    return { ...a.customers[0], pay: payDelaysOf({ [id]: payLog }).byCust[id] || null, at: debts.at };
  }, [debts, id, today, limits, payLog]);
  const health = useMemo(() => healthScore(data.lines, { today, payLog, debt }), [data.lines, today, payLog, debt]);
  const trend = useMemo(() => payTrend(payLog), [payLog]);

  // ── saving (site only) ──
  const pol = policies[id] || {};
  const curPolicy = pol.policy || 'normal';
  const savePol = async (patch, what) => {
    const by = await me();
    setPolicies(prev => {
      const cur = prev[id] || {};
      const n = { ...prev, [id]: { ...cur, ...patch, hist: [...(cur.hist || []), { at: new Date().toISOString(), by, what }].slice(-40) } };
      writeLS('custPolicy', n); return n;
    });
  };
  const setPolicy = (p) => savePol({ policy: p }, `מדיניות: ${CREDIT_POLICIES.find(x => x.id === p)?.label}`);
  const toggleTag = (t, defs = tagDefs) => { const has = (pol.tags || []).includes(t); savePol({ tags: has ? (pol.tags || []).filter(x => x !== t) : [...(pol.tags || []), t] }, `${has ? 'הוסר' : 'נוסף'} סימון: ${defs.find(x => x.id === t)?.label || t}`); };
  const addTagDef = () => {
    const label = newTag.trim(); if (!label) return;
    const idT = 't' + Date.now().toString(36); const colors = ['#0ea5e9', '#ec4899', '#84cc16', '#f97316', '#8b5cf6', '#14b8a6'];
    const defs = [...tagDefs, { id: idT, label, color: colors[tagDefs.length % colors.length] }];
    setTagDefs(defs); writeLS('custTagDefs', defs); setNewTag(''); toggleTag(idT, defs);
  };
  const setNote = (patch) => setNotes(prev => { const n = { ...prev, [id]: { ...(prev[id] || {}), ...patch, at: new Date().toISOString() } }; if (!n[id].text && !n[id].follow) delete n[id]; writeLS('custDebtNotes', n); return n; });
  const setLimit = (v) => setLimits(prev => { const n = { ...prev }; const x = Math.round(Number(v)); if (x > 0) n[id] = x; else delete n[id]; writeLS('custCreditLimits', n); return n; });
  const toggleWatch = (k) => setWatch(prev => { const cur = prev[id] || {}; const nx = { ...cur, [k]: !cur[k], since: cur.since || today }; const n = { ...prev, [id]: nx }; if (!nx.buy && !nx.pay && !nx.limit) delete n[id]; writeLS('custWatch', n); return n; });
  const addCall = async () => {
    const text = newCall.trim(); if (!text) return; const by = await me();
    setCalls(prev => { const n = { ...prev, [id]: [{ at: new Date().toISOString(), by, text }, ...(prev[id] || [])].slice(0, 200) }; writeLS('custCallLog', n); return n; });
    setNewCall('');
  };
  const removeCall = (at) => setCalls(prev => { const n = { ...prev, [id]: (prev[id] || []).filter(c => c.at !== at) }; if (!n[id].length) delete n[id]; writeLS('custCallLog', n); return n; });
  const myCalls = calls[id] || [];
  const w = watch[id] || {};
  const note = notes[id] || {};

  // suggested marks — the person approves
  const suggestions = [];
  if (debt?.pay && debt.pay.n >= 3 && debt.pay.median > 30 && curPolicy === 'normal') suggestions.push({ kind: 'policy', p: 'cash', why: `משלם בממוצע ${debt.pay.median} ימים אחרי הפירעון` });
  if (debt && debt.maxLate > 365 && debt.overdue > 0 && !['legal', 'lost'].includes(curPolicy)) suggestions.push({ kind: 'policy', p: 'lost', why: `חוב בן ${debt.maxLate} ימים` });
  if (debt?.pay && debt.pay.n >= 4 && debt.pay.median <= 3 && !(pol.tags || []).includes('ontime')) suggestions.push({ kind: 'tag', t: 'ontime', why: `משלם בזמן (${debt.pay.n} חשבוניות)` });

  // ── printable pages ──
  const printPage = (title, body) => {
    const wnd = window.open('', '_blank'); if (!wnd) return;
    wnd.document.write(`<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;margin:28px;color:#0f172a}h1{font-size:20px;margin:0 0 4px}p{color:#475569;font-size:13px;margin:0 0 12px}table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:right}th{background:#f1f5f9}td.n{font-variant-numeric:tabular-nums}tfoot td{font-weight:bold}@media print{body{margin:12mm}}</style></head><body>${body}<script>setTimeout(()=>print(),300)</script></body></html>`);
    wnd.document.close();
  };
  const printStatement = () => {
    if (!debt) return;
    const open = debt.items.filter(it => it.s > 0 && it.open > 0);
    printPage(`מצב חשבון — ${data.name}`, `<h1>מצב חשבון — ${esc(data.name)}</h1><p>דורון שערים · ${dmy(today)} · לקוח מס׳ ${esc(id)}</p>
      <p>לכבוד ${esc(data.name)}, להלן החשבוניות הפתוחות בחשבונכם נכון להיום. נודה להסדרת התשלום.</p>
      <table><thead><tr><th>מסמך</th><th>תאריך</th><th>לתשלום עד</th><th>סכום פתוח</th><th>ימי איחור</th></tr></thead><tbody>
      ${open.map(it => `<tr><td>${esc(it.iv)}</td><td>${dmy(it.d)}</td><td>${dmy(it.due)}</td><td class="n">${ils2(it.open)}</td><td class="n">${it.late > 0 ? it.late : ''}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="3">סה״כ פתוח</td><td class="n">${ils2(open.reduce((a, it) => a + it.open, 0))}</td><td></td></tr><tr><td colspan="3">מזה לאחר מועד התשלום</td><td class="n">${ils2(debt.overdue)}</td><td></td></tr></tfoot></table>
      <p style="margin-top:16px">יתרת החשבון בספרים: ${ils2(debt.bal)}. אם התשלום כבר בוצע — נא להתעלם ולעדכן אותנו. לבירורים: info@doron-gates.com</p>`);
  };
  const printInvoice = (x) => printPage(`מסמך ${x.inv}`, `<h1>${(x.v < 0 ? 'זיכוי' : 'חשבונית')} ${esc(x.inv)}</h1><p>${esc(data.name)} (${esc(id)}) · ${dmy(x.d)} · מתוך הנתונים באתר (לא המסמך המקורי)</p>
    <table><thead><tr><th>מק״ט</th><th>תיאור</th><th>כמות</th><th>מחיר ליח׳</th><th>סה״כ</th></tr></thead><tbody>${x.lines.map(l => `<tr><td>${esc(l.k)}</td><td>${esc(l.n)}</td><td class="n">${l.q}</td><td class="n">${l.q ? ils2(l.v / l.q) : ''}</td><td class="n">${ils2(l.v)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4">סה״כ (לפני מע״מ)</td><td class="n">${ils2(x.v)}</td></tr></tfoot></table>`);
  const exportLines = () => {
    if (!window.XLSX) return;
    const aoa = [['תאריך', 'חשבונית', 'מק"ט', 'תיאור', 'כמות', 'מחיר ליחידה', 'סה"כ'], ...data.lines.slice().reverse().map(l => [l.d, l.inv, l.k, l.n, l.q, l.q ? Math.round(l.v / l.q * 100) / 100 : '', Math.round((l.v || 0) * 100) / 100])];
    const wb = window.XLSX.utils.book_new(); const ws = window.XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 40 }, { wch: 8 }, { wch: 11 }, { wch: 11 }];
    if (!wb.Workbook) wb.Workbook = {}; wb.Workbook.Views = [{ RTL: true }];
    window.XLSX.utils.book_append_sheet(wb, ws, 'רכישות'); window.XLSX.writeFile(wb, `רכישות_${String(data.name).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40)}.xlsx`);
  };

  // ── timeline ──
  const timeline = useMemo(() => {
    const ev = [];
    data.invoices.slice(0, 120).forEach(x => ev.push({ d: x.d, kind: x.v < 0 ? 'credit' : 'inv', t: `${x.v < 0 ? 'זיכוי' : 'חשבונית'} ${x.inv}`, sub: `${ils(Math.abs(x.v))} · ${x.lines.length} שורות`, inv: x }));
    payLog.forEach(p => ev.push({ d: p.paid, kind: 'paid', t: `שולמה חשבונית ${p.iv}`, sub: `${ils(p.s)}${p.due ? ` · ${Math.round((Date.parse(p.paid) - Date.parse(p.due)) / 864e5)} ימים אחרי הפירעון` : ''}` }));
    myCalls.forEach(c => ev.push({ d: c.at.slice(0, 10), kind: 'call', t: c.text, sub: c.by || '' }));
    (pol.hist || []).forEach(h => ev.push({ d: h.at.slice(0, 10), kind: 'policy', t: h.what, sub: h.by || '' }));
    data.stopped.forEach(s => ev.push({ d: s.last, kind: 'stop', t: `קנה לאחרונה: ${s.n || s.k}`, sub: `מאז הפסיק (קנה בערך כל ${s.everyDays} ימים)` }));
    if (note.follow) ev.push({ d: note.follow, kind: 'follow', t: 'לחזור ללקוח', sub: note.text || '' });
    return ev.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 200);
  }, [data, payLog, myCalls, pol.hist, note]);

  const dark = isDarkMode;
  const muted = dark ? 'text-slate-400' : 'text-slate-500', strong = dark ? 'text-slate-100' : 'text-slate-800';
  const box = `rounded-xl border p-3 ${dark ? 'border-slate-700 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60'}`;
  const inp = `px-2 py-1.5 rounded-lg border text-sm w-full ${dark ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;
  const tbl = `w-full text-sm text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`;
  const rowB = `border-t ${dark ? 'border-slate-700' : 'border-slate-100'}`;
  const yoy = data.revPrev12 > 0 ? Math.round((data.rev12 / data.revPrev12 - 1) * 100) : null;
  const maxM = Math.max(1, ...data.months.map(m => Math.abs(m.v)));
  const risk = debt && debt.maxLate > 60 && debt.overdue > 0;
  const polDef = CREDIT_POLICIES.find(p => p.id === curPolicy);
  const hColor = !health ? '#94a3b8' : health.level === 'good' ? '#10b981' : health.level === 'watch' ? '#f59e0b' : '#ef4444';
  const phones = [contacts?.phone || card.phone].filter(Boolean), email = contacts?.email || card.email || '';
  const prodRows = data.prices.rows.filter(r => !prodQ || (r.n || '').includes(prodQ) || r.k.includes(prodQ));
  const chipBtn = `inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border ${dark ? 'border-slate-600 text-slate-200' : 'border-slate-200 bg-white text-slate-700'}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="dialog" aria-modal="true" aria-label={`כרטיס לקוח ${data.name}`} onClick={e => { if (e.target === e.currentTarget) onClose(); }} dir="rtl">
      <div className={`w-full max-w-4xl h-full overflow-y-auto shadow-2xl ${dark ? 'bg-slate-800' : 'bg-white'}`}>
        <div className={`sticky top-0 z-10 px-5 py-3 border-b ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-lg font-bold truncate ${strong}`}>{data.name}</h2>
                {curPolicy !== 'normal' && <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${POL_CLS[polDef.tone]}`}>{polDef.label}{pol.until ? ` עד ${dmy(pol.until)}` : ''}</span>}
                {(pol.tags || []).map(t => { const def = tagDefs.find(x => x.id === t); return def ? <span key={t} className="text-[11px] font-bold px-2 py-0.5 rounded text-white" style={{ background: def.color }}>{def.label}</span> : null; })}
                {health && <span className="text-[11px] font-bold px-2 py-0.5 rounded text-white" style={{ background: hColor }} title="ציון בריאות">בריאות {health.score}</span>}
              </div>
              <p className={`text-xs ${muted}`}>מס׳ {id}{card.city ? ` · ${card.city}` : ''}{card.pay ? ` · תנאי תשלום: ${card.pay}` : ''}{card.type ? ` · ${card.type}` : ''}{card.status && card.status !== 'פעיל' ? ` · ${card.status}` : ''}</p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {phones.map(p => <React.Fragment key={p}>
                  <a href={telHref(p)} className={chipBtn}><Phone className="w-3 h-3" />{p}</a>
                  {isMobile(p) && <a href={waHref(p)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-emerald-300 text-emerald-700"><MessageCircle className="w-3 h-3" />וואטסאפ</a>}
                </React.Fragment>)}
                {email && <a href={`mailto:${email}`} className={chipBtn}><Mail className="w-3 h-3" />{email}</a>}
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="סגור" autoFocus className={`p-2 rounded-full ${dark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-100 text-slate-500'}`}><X className="w-5 h-5" /></button>
          </div>
          <div className="flex gap-1 flex-wrap mt-2" role="tablist">
            {[['summary', 'סקירה'], ['products', `מוצרים ומחירים (${data.prices.rows.length})`], ['offer', 'מה להציע'], ['invoices', `חשבוניות (${data.invoices.length})`], ['debt', 'חוב וגבייה'], ['timeline', 'ציר זמן'], ['contacts', 'אנשי קשר'], ['marks', 'סימונים ומעקב']].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${tab === k ? 'bg-slate-900 text-white' : (dark ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100')}`}>{l}</button>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-4">
          {(risk || ['stop', 'cash', 'legal'].includes(curPolicy)) && (
            <div className={`rounded-xl px-4 py-3 text-sm flex gap-2 ${dark ? 'bg-red-500/15 text-red-200' : 'bg-red-50 text-red-800'}`}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{curPolicy !== 'normal' ? <b>{polDef.label}{pol.note ? ` — ${pol.note}` : ''}. </b> : null}
                {risk ? <>חוב של {ils(debt.overdue)} עבר את מועד התשלום (עד {debt.maxLate} ימים){debt.doc ? ` · תעודות משלוח שלא חויבו ${short(debt.doc)}` : ''}{data.last >= new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10) ? ' — ועדיין קונה.' : '.'}</> : null}</span>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className={`rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center gap-2 ${dark ? 'bg-blue-500/10 text-blue-200' : 'bg-blue-50 text-blue-900'}`}>
              <b>הצעה לסימון:</b>
              {suggestions.map((s, i) => (
                <button key={i} type="button" onClick={() => s.kind === 'policy' ? setPolicy(s.p) : toggleTag(s.t)} className={`px-2 py-1 rounded-lg border font-semibold ${dark ? 'border-blue-400/40' : 'border-blue-300 bg-white'}`}>
                  {s.kind === 'policy' ? CREDIT_POLICIES.find(p => p.id === s.p)?.label : tagDefs.find(t => t.id === s.t)?.label} — {s.why} · אשר
                </button>
              ))}
            </div>
          )}

          {tab === 'summary' && <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                ['מכירות 12 חודשים', short(data.rev12), yoy != null ? <span className={yoy >= 0 ? 'text-emerald-500' : 'text-red-500'} dir="ltr">{yoy >= 0 ? '▲' : '▼'} {Math.abs(yoy)}% מול שנה קודמת</span> : <span>{data.invoices.length} מסמכים</span>],
                ['רווח גולמי', data.marginIls != null ? short(data.marginIls) : '—', <span>{data.marginPct != null ? `${data.marginPct}% · ` : ''}מול מחיר הקנייה (בלי הובלה ומכס)</span>],
                ['חוב', debt ? short(debt.bal) : '—', debt ? <span className={debt.overdue > 0 ? 'text-red-500' : ''}>{debt.overdue > 0 ? `${short(debt.overdue)} באיחור` : 'אין איחור'}</span> : <span>אין יתרה פתוחה</span>],
                ['משלם', debt?.pay ? `${debt.pay.median > 0 ? `+${debt.pay.median}` : debt.pay.median} ימים` : '—', <span>{debt?.pay ? `אחרי מועד הפירעון (${debt.pay.n} חשבוניות)` : 'נלמד מהחשבוניות שנסגרות'}</span>],
              ].map(([t, v, sub]) => (
                <div key={t} className={box}><p className={`text-[11px] ${muted}`}>{t}</p><p className={`text-xl font-bold tabular-nums ${strong}`}>{v}</p><p className={`text-[11px] ${muted}`}>{sub}</p></div>
              ))}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className={box}>
                <p className={`text-xs font-semibold mb-1 flex items-center gap-1 ${muted}`}><Activity className="w-3.5 h-3.5" />ציון בריאות</p>
                {health ? <>
                  <div className="flex items-center gap-3"><span className="text-3xl font-bold tabular-nums" style={{ color: hColor }}>{health.score}</span>
                    <div className={`flex-1 h-2 rounded ${dark ? 'bg-slate-700' : 'bg-slate-200'}`}><div className="h-2 rounded" style={{ width: `${health.score}%`, background: hColor }} /></div></div>
                  <ul className="mt-2 space-y-0.5 text-xs">{health.reasons.length ? health.reasons.map((r, i) => <li key={i} className={r.good ? 'text-emerald-600' : (dark ? 'text-slate-300' : 'text-slate-700')}>{r.good ? '▲' : '▼'} {r.t}{r.pts ? <span className={muted}> (<span dir="ltr">−{r.pts}</span>)</span> : null}</li>) : <li className={muted}>הכל תקין — קונה כרגיל ומשלם כרגיל</li>}</ul>
                </> : <p className={`text-xs ${muted}`}>אין מספיק קניות לחישוב (צריך 4 חשבוניות בשנתיים)</p>}
              </div>
              <div className={box}>
                <p className={`text-xs font-semibold mb-1 ${muted}`}>זיכויים והחזרות — 12 חודשים</p>
                <p className={`text-xl font-bold tabular-nums ${strong}`}>{short(data.credits.value)} <span className={`text-sm font-normal ${data.credits.pct > creditAvg * 1.5 && data.credits.pct > 2 ? 'text-red-500' : muted}`}>({data.credits.pct.toFixed(1)}% מהמכירות · הממוצע {creditAvg.toFixed(1)}%)</span></p>
                <p className={`text-[11px] ${muted}`}>{data.credits.docs} מסמכים{data.credits.products[0] ? ` · הכי הרבה: ${data.credits.products[0].n || data.credits.products[0].k} (${short(data.credits.products[0].v)})` : ''}</p>
                {data.prices.avgDisc != null && <p className={`text-xs mt-2 ${strong}`}>מחירים: משלם בממוצע <b className={data.prices.avgDisc > 10 ? 'text-orange-600' : ''}>{data.prices.avgDisc > 0 ? `${data.prices.avgDisc}% פחות` : `${-data.prices.avgDisc}% יותר`}</b> משאר הלקוחות{data.prices.below ? <span className="text-red-500"> · {data.prices.below} מוצרים מתחת לעלות</span> : null}</p>}
              </div>
            </div>
            <div className={box}>
              <p className={`text-xs font-semibold mb-2 ${muted}`}>מכירות לפי חודש — 24 חודשים</p>
              <div className="flex items-end gap-0.5 h-20" role="img" aria-label="מכירות לפי חודש">
                {data.months.map(m => <div key={m.m} className={`flex-1 rounded-t ${m.v > 0 ? 'bg-blue-500' : m.v < 0 ? 'bg-red-400' : (dark ? 'bg-slate-700' : 'bg-slate-200')}`} style={{ height: `${Math.max(3, Math.abs(m.v) / maxM * 100)}%` }} title={`${MON[Number(m.m.slice(5)) - 1]}-${m.m.slice(2, 4)}: ${ils(m.v)}`} />)}
              </div>
              <div className={`flex justify-between text-[10px] mt-1 ${muted}`}><span>{MON[Number(data.months[0].m.slice(5)) - 1]}-{data.months[0].m.slice(2, 4)}</span><span>קנה לאחרונה: {dmy(data.last)}</span><span>{MON[Number(data.months[23].m.slice(5)) - 1]}-{data.months[23].m.slice(2, 4)}</span></div>
            </div>
            {data.due.length > 0 && (
              <div className={box}>
                <p className={`text-xs font-semibold mb-1 ${muted}`}>הגיע זמנו להזמין ({data.due.length})</p>
                <div className="flex flex-wrap gap-1.5">{data.due.slice(0, 12).map(p => <button key={p.k} type="button" onClick={() => onOpenProduct?.(p.k)} className={chipBtn} title={`קונה בערך כל ${p.gap} ימים, בדרך כלל ${p.usualQ} יח׳`}>{p.n || p.k} · {p.since} ימים (רגיל {p.gap})</button>)}</div>
              </div>
            )}
          </>}

          {tab === 'products' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <input value={prodQ} onChange={e => setProdQ(e.target.value)} placeholder="חיפוש מוצר" aria-label="חיפוש מוצר" className={`${inp} max-w-xs`} />
                <span className={`text-xs ${muted}`}>{data.prices.avgDisc != null ? `בממוצע ${data.prices.avgDisc > 0 ? `${data.prices.avgDisc}% מתחת` : `${-data.prices.avgDisc}% מעל`} למחיר ששאר הלקוחות שילמו (12 חודשים, משוקלל לפי סכום). לחיצה על מוצר — כל המחירים ששילם.` : 'לחיצה על מוצר — כל המחירים ששילם.'}</span>
              </div>
              <div className="overflow-x-auto">
                <table className={`${tbl} min-w-[720px]`}>
                  <thead className={`text-[11px] ${muted}`}><tr><th className="py-1.5">מוצר</th><th>קנה לאחרונה</th><th>מחיר אחרון</th><th>שאר הלקוחות</th><th>הנחה</th><th>עלות</th><th>רווח גולמי</th><th>12 ח׳</th></tr></thead>
                  <tbody>{prodRows.slice(0, 150).map(r => (
                    <React.Fragment key={r.k}>
                      <tr className={`${rowB} cursor-pointer ${dark ? 'hover:bg-slate-700/30' : 'hover:bg-slate-50'}`} onClick={() => setOpenSku(openSku === r.k ? null : r.k)}>
                        <td className="py-1.5"><span className={`font-medium ${strong}`}>{r.n || r.k}</span>{r.belowCost && <span className="mr-1 text-[10px] font-bold text-red-500">מתחת לעלות</span>}<span className={`block text-[11px] font-mono ${muted}`}>{r.k} · {r.hist.length} רכישות</span></td>
                        <td className="text-xs">{dmy(r.last?.d)}</td>
                        <td className="tabular-nums">{r.last ? ils2(r.last.p) : '—'}</td>
                        <td className="tabular-nums text-xs">{r.others != null ? ils2(r.others) : '—'}</td>
                        <td className={`text-xs font-semibold ${r.disc > 15 ? 'text-orange-600' : r.disc < -5 ? 'text-emerald-600' : ''}`} dir="ltr">{r.disc != null ? `${r.disc > 0 ? '-' : '+'}${Math.abs(Math.round(r.disc))}%` : '—'}</td>
                        <td className="tabular-nums text-xs">{r.cost != null ? ils2(r.cost) : '—'}</td>
                        <td className={`text-xs ${r.margin != null && r.margin < 10 ? 'text-red-500 font-semibold' : ''}`}>{r.margin != null ? `${Math.round(r.margin)}%` : '—'}</td>
                        <td className="tabular-nums text-xs">{r.v12 ? short(r.v12) : '—'}</td>
                      </tr>
                      {openSku === r.k && (
                        <tr><td colSpan={8} className={`px-3 py-3 ${dark ? 'bg-slate-900/40' : 'bg-slate-50'}`}>
                          <div className="flex items-center gap-3 mb-2"><p className={`text-xs font-semibold ${strong}`}>כל המחירים ששילם ({r.hist.length})</p>
                            <button type="button" onClick={() => onOpenProduct?.(r.k)} className={`text-xs underline ${dark ? 'text-blue-300' : 'text-blue-700'}`}>כרטיס מוצר</button>
                            {r.others != null && <span className={`text-[11px] ${muted}`}>קו מקווקו: הממוצע של שאר הלקוחות ({ils2(r.others)})</span>}</div>
                          <div className="max-w-md"><Sparkline points={r.hist.map(h => ({ y: h.p }))} ref2={r.others} height={44} /></div>
                          <div className="max-h-56 overflow-y-auto mt-2"><table className="w-full text-xs text-right"><thead className={muted}><tr><th className="py-1">תאריך</th><th>חשבונית</th><th>כמות</th><th>מחיר ליח׳</th></tr></thead>
                            <tbody>{r.hist.slice().reverse().map((h, i) => <tr key={i} className={rowB}><td className="py-1">{dmy(h.d)}</td><td className="font-mono"><button type="button" className="underline" onClick={() => setOpenInv(data.invoices.find(x => x.inv === h.inv) || null)}>{h.inv}</button></td><td className="tabular-nums">{h.q}</td><td className="tabular-nums">{ils2(h.p)}</td></tr>)}</tbody></table></div>
                        </td></tr>
                      )}
                    </React.Fragment>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'offer' && (
            <div className="space-y-5">
              <section>
                <p className={`text-sm font-bold flex items-center gap-1.5 ${strong}`}><Package className="w-4 h-4 text-emerald-500" />מלאי עודף שהוא קנה בעבר ({data.offer.length})</p>
                {data.offer.length ? (
                  <table className={`${tbl} mt-1`}><thead className={`text-[11px] ${muted}`}><tr><th className="py-1">מוצר</th><th>הוא קנה (שנתיים)</th><th>קנה לאחרונה</th><th>עודף במלאי</th></tr></thead>
                    <tbody>{data.offer.map(x => <tr key={x.k} className={rowB}><td className="py-1.5"><button type="button" onClick={() => onOpenProduct?.(x.k)} className="underline text-right">{x.name}</button></td><td className="tabular-nums">{x.hisQ}</td><td className="text-xs">{dmy(x.hisLast)}</td><td className="tabular-nums">{x.qty} יח׳ · {short(x.value)}</td></tr>)}</tbody></table>
                ) : <p className={`text-xs ${muted}`}>{readLS('procExcessSnapshot', null) ? 'אין.' : 'רשימת העודף מתעדכנת כשנכנסים למסך הסקירה.'}</p>}
              </section>
              <section>
                <p className={`text-sm font-bold flex items-center gap-1.5 ${strong}`}><Users className="w-4 h-4 text-blue-500" />לקוחות עם סל דומה קונים גם ({similar?.items.length || 0})</p>
                <p className={`text-xs mb-1 ${muted}`}>{similar?.neighbours ? `לפי ${similar.neighbours} הלקוחות שקונים הכי דומה לו (שנתיים) — מוצרים שרבים מהם קונים, והוא לא.` : 'אין מספיק לקוחות דומים.'}</p>
                {similar?.items.map(x => <div key={x.k} className={`text-sm py-1 ${rowB}`}><button type="button" onClick={() => onOpenProduct?.(x.k)} className="underline">{x.n}</button><span className={`text-xs ${muted}`}> — {x.buyers} מתוך {similar.neighbours} לקוחות דומים קונים</span></div>)}
              </section>
              <section>
                <p className={`text-sm font-bold flex items-center gap-1.5 ${strong}`}><TrendingDown className="w-4 h-4 text-orange-500" />הפסיק לקנות ({data.stopped.length})</p>
                {data.stopped.map(p => <div key={p.k} className={`text-sm py-1 ${rowB}`}><button type="button" onClick={() => onOpenProduct?.(p.k)} className="underline">{p.n || p.k}</button><span className={`text-xs ${muted}`}> — קנה בערך כל {p.everyDays} ימים, האחרון ב-{dmy(p.last)} ({p.silence} ימים)</span></div>)}
                {!data.stopped.length && <p className={`text-xs ${muted}`}>אין.</p>}
              </section>
            </div>
          )}

          {tab === 'invoices' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" onClick={exportLines} className={chipBtn}><FileSpreadsheet className="w-3.5 h-3.5" />כל הרכישות — Excel</button>
                <span className={`text-xs ${muted}`}>לחיצה על מסמך פותחת אותו (עם הדפסה / PDF). זה דף מהנתונים באתר — לחשבוניות בפריוריטי אין קבצים מצורפים, אז את המסמך המקורי אי אפשר לקבל דרך ה-API.</span>
              </div>
              <div className={box}>
                <p className={`text-xs font-semibold ${muted}`}>זיכויים — 12 חודשים: {short(data.credits.value)} ({data.credits.pct.toFixed(1)}% מהמכירות, הממוצע אצל כל הלקוחות {creditAvg.toFixed(1)}%)</p>
                {data.credits.products.slice(0, 5).map(p => <p key={p.k || p.n} className="text-xs">{p.n || p.k}: {Math.round(p.q)} יח׳ · {short(p.v)}</p>)}
              </div>
              <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
                <table className={tbl}><thead className={`text-[11px] sticky top-0 ${dark ? 'bg-slate-800' : 'bg-white'} ${muted}`}><tr><th className="py-1.5">מסמך</th><th>תאריך</th><th>שורות</th><th>סה״כ (לפני מע״מ)</th></tr></thead>
                  <tbody>{data.invoices.map(x => (
                    <tr key={x.inv} className={`${rowB} cursor-pointer ${dark ? 'hover:bg-slate-700/30' : 'hover:bg-slate-50'}`} onClick={() => setOpenInv(x)}>
                      <td className="py-1.5 font-mono">{x.inv}{x.v < 0 && <span className="mr-1 text-[10px] font-bold text-red-500 font-sans">זיכוי</span>}</td><td className="text-xs">{dmy(x.d)}</td><td className="tabular-nums text-xs">{x.lines.length}</td><td className={`tabular-nums ${x.v < 0 ? 'text-red-500' : ''}`}>{ils2(x.v)}</td>
                    </tr>
                  ))}</tbody></table>
              </div>
            </div>
          )}

          {tab === 'debt' && (
            <div className="grid sm:grid-cols-5 gap-4">
              <div className="sm:col-span-3 space-y-3">
                {debt ? (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`text-xs flex-1 ${muted}`}>יתרה {ils(debt.bal)}{debt.doc ? ` · תעודות משלוח שלא חויבו ${ils(debt.doc)}` : ''}{debt.at ? ` · מעודכן ${new Date(debt.at).toLocaleDateString('he-IL')}` : ''}</p>
                      <button type="button" onClick={printStatement} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700"><Printer className="w-3.5 h-3.5" />דף חוב ללקוח</button>
                    </div>
                    <table className={`${tbl} text-xs`}>
                      <thead className={muted}><tr><th className="py-1">מסמך</th><th>תאריך</th><th>לפירעון</th><th>פתוח</th><th>איחור</th></tr></thead>
                      <tbody>{debt.items.map((it, i) => (
                        <tr key={i} className={rowB}><td className="py-1 font-mono">{it.iv}</td><td>{dmy(it.d)}</td><td>{dmy(it.due)}</td><td className="tabular-nums">{ils(it.s > 0 ? it.open : it.s)}</td>
                          <td>{it.late > 0 && it.open > 0 ? <b className="text-red-500">{it.late} ימים</b> : <span className={muted}>{it.late < 0 ? `בעוד ${-it.late}` : '—'}</span>}</td></tr>
                      ))}</tbody>
                    </table>
                    <button type="button" onClick={onOpenDebts} className={`text-xs underline ${dark ? 'text-blue-300' : 'text-blue-700'}`}>לכל חובות הלקוחות</button>
                  </>
                ) : <p className={`text-sm ${muted}`}>אין ללקוח יתרה פתוחה בפריוריטי{debts ? '' : ' (או שהחובות עוד לא נטענו)'}.</p>}
                <div className={box}>
                  <p className={`text-xs font-semibold ${muted}`}>כמה ימים אחרי הפירעון הוא משלם — לפי חודש</p>
                  {trend.length >= 2 ? <>
                    <Sparkline points={trend.map(t => ({ y: t.late }))} ref2={0} color="#f97316" height={40} />
                    <div className={`flex justify-between text-[10px] ${muted}`}>{trend.map(t => <span key={t.m}>{MON[Number(t.m.slice(5)) - 1]}: {t.late}</span>)}</div>
                  </> : <p className={`text-xs ${muted}`}>{trend.length ? `${trend[0].late} ימים (${trend[0].n} חשבוניות) — הגרף יתמלא עם הזמן` : 'נלמד מהחשבוניות שנסגרות מלילה ללילה — עוד אין מספיק'}</p>}
                </div>
              </div>
              <div className="sm:col-span-2 space-y-3">
                <div>
                  <p className={`text-xs font-semibold mb-1 ${muted}`}>יומן שיחות</p>
                  <div className="flex gap-1">
                    <input value={newCall} onChange={e => setNewCall(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addCall(); }} placeholder="דיברתי איתו, הבטיח לשלם ב-15…" aria-label="רישום שיחה" className={inp} />
                    <button type="button" onClick={addCall} aria-label="הוסף" className="px-2.5 rounded-lg bg-slate-900 text-white"><Plus className="w-4 h-4" /></button>
                  </div>
                  <ul className="mt-2 space-y-1.5 max-h-60 overflow-y-auto">
                    {myCalls.map(c => <li key={c.at} className={`text-xs rounded-lg px-2 py-1.5 ${dark ? 'bg-slate-900/50' : 'bg-slate-50'}`}>
                      <span className={muted}>{new Date(c.at).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}{c.by ? ` · ${c.by}` : ''}</span>
                      <button type="button" onClick={() => removeCall(c.at)} className={`float-left text-[10px] ${muted} hover:text-red-500`} aria-label="מחק">✕</button>
                      <span className={`block ${strong}`}>{c.text}</span></li>)}
                    {note.text && <li className={`text-xs ${muted}`}>הערה קודמת: {note.text}</li>}
                  </ul>
                </div>
                <label className={`block text-xs font-semibold ${muted}`}>לחזור אליו בתאריך
                  <input type="date" value={note.follow || ''} onChange={e => setNote({ follow: e.target.value })} className={`${inp} mt-1`} />
                </label>
                <label className={`block text-xs font-semibold ${muted}`}>תקרת אשראי (₪)
                  <input type="number" min="0" defaultValue={limits[id] || ''} onBlur={e => setLimit(e.target.value)} placeholder="ללא" className={`${inp} mt-1`} />
                </label>
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <ol className="relative border-r-2 pr-4 space-y-2" style={{ borderColor: dark ? '#334155' : '#e2e8f0' }}>
              {timeline.map((e, i) => {
                const C = { inv: '#3b82f6', credit: '#ef4444', paid: '#10b981', call: '#8b5cf6', policy: '#f59e0b', stop: '#f97316', follow: '#0ea5e9' }[e.kind];
                return (
                  <li key={i} className="relative">
                    <span className="absolute -right-[23px] top-1.5 w-3 h-3 rounded-full border-2 border-white" style={{ background: C }} />
                    <p className={`text-[11px] ${muted}`}>{dmy(e.d)}</p>
                    {e.inv ? <button type="button" onClick={() => setOpenInv(e.inv)} className={`text-sm font-medium underline text-right ${strong}`}>{e.t}</button> : <p className={`text-sm font-medium ${strong}`}>{e.t}</p>}
                    {e.sub && <p className={`text-xs ${muted}`}>{e.sub}</p>}
                  </li>
                );
              })}
              {!timeline.length && <li className={`text-sm ${muted}`}>אין אירועים.</li>}
            </ol>
          )}

          {tab === 'contacts' && (
            <div className="space-y-3">
              {contacts ? <>
                <p className={`text-xs ${muted}`}>מכרטיס הלקוח בפריוריטי · נקרא {new Date(contacts.at).toLocaleDateString('he-IL')}{contacts.address ? ` · ${contacts.address}` : ''}{contacts.fax ? ` · פקס ${contacts.fax}` : ''}
                  <button type="button" onClick={() => { const c = readLS('custContactsCache', {}); delete c[id]; writeLS('custContactsCache', c); setContacts(null); }} className={`mr-2 underline ${dark ? 'text-blue-300' : 'text-blue-700'}`}>רענן</button></p>
                {contacts.people.length ? contacts.people.map((p, i) => (
                  <div key={i} className={`${box} flex flex-wrap items-center gap-2`}>
                    <span className={`font-semibold text-sm flex-1 min-w-[140px] ${strong}`}>{[p.name, p.last].filter(Boolean).join(' ')}{p.role ? <span className={`text-xs font-normal ${muted}`}> · {p.role}</span> : null}</span>
                    {[p.cell, p.phone].filter(Boolean).map(n => <React.Fragment key={n}><a href={telHref(n)} className={chipBtn}><Phone className="w-3 h-3" />{n}</a>{isMobile(n) && <a href={waHref(n)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border border-emerald-300 text-emerald-700"><MessageCircle className="w-3 h-3" />וואטסאפ</a>}</React.Fragment>)}
                    {p.email && <a href={`mailto:${p.email}`} className={chipBtn}><Mail className="w-3 h-3" />{p.email}</a>}
                  </div>
                )) : <p className={`text-sm ${muted}`}>אין אנשי קשר בכרטיס הלקוח בפריוריטי.</p>}
              </> : <p className={`text-sm ${muted}`}>{contactsMsg || 'טוען מפריוריטי…'}</p>}
            </div>
          )}

          {tab === 'marks' && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <p className={`text-xs font-semibold mb-1 ${muted}`}>מדיניות אשראי</p>
                  <div className="flex flex-wrap gap-1">{CREDIT_POLICIES.map(p => <button key={p.id} type="button" aria-pressed={curPolicy === p.id} onClick={() => setPolicy(p.id)} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${curPolicy === p.id ? `${POL_CLS[p.tone]} border-transparent` : (dark ? 'border-slate-600 text-slate-300' : 'border-slate-200 text-slate-600')}`}>{p.label}</button>)}</div>
                  <p className={`text-[11px] mt-1 ${muted}`}>עצירת אשראי / מזומן מראש — התראה בבוקר כשיוצאת אליו חשבונית, ויוצא מ"למי להציע מלאי עודף". בתביעה / חוב אבוד — יוצא ממשימות הגבייה ונספר בנפרד בחובות.</p>
                </div>
                <label className={`block text-xs font-semibold ${muted}`}>הערה לסימון<input defaultValue={pol.note || ''} onBlur={e => { if ((pol.note || '') !== e.target.value.trim()) savePol({ note: e.target.value.trim() }, 'עודכנה הערת סימון'); }} className={`${inp} mt-1`} placeholder="למשל: עד שיסדיר את החוב מ-2024" /></label>
                <label className={`block text-xs font-semibold ${muted}`}>בתוקף עד (תזכורת לבדוק)<input type="date" value={pol.until || ''} onChange={e => savePol({ until: e.target.value }, e.target.value ? `תוקף הסימון עד ${dmy(e.target.value)}` : 'בוטל תוקף')} className={`${inp} mt-1`} /></label>
                <div>
                  <p className={`text-xs font-semibold mb-1 ${muted}`}>תגיות</p>
                  <div className="flex flex-wrap gap-1">{tagDefs.map(t => { const on = (pol.tags || []).includes(t.id); return <button key={t.id} type="button" aria-pressed={on} onClick={() => toggleTag(t.id)} className="px-2.5 py-1 rounded-lg text-xs font-bold border" style={on ? { background: t.color, color: '#fff', borderColor: t.color } : { borderColor: t.color, color: t.color }}>{t.label}</button>; })}</div>
                  <div className="flex gap-1 mt-2"><input value={newTag} onChange={e => setNewTag(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addTagDef(); }} placeholder="תגית חדשה" aria-label="תגית חדשה" className={`${inp} max-w-[180px]`} /><button type="button" onClick={addTagDef} className="px-2.5 rounded-lg bg-slate-900 text-white text-xs">הוסף</button></div>
                  <p className={`text-[11px] mt-1 ${muted}`}>VIP / אסטרטגי — קופץ ב"היום שלי" כשציון הבריאות שלו יורד מתחת ל-60.</p>
                </div>
              </div>
              <div className="space-y-3">
                <div className={box}>
                  <p className={`text-xs font-semibold mb-2 flex items-center gap-1 ${muted}`}>{w.buy || w.pay || w.limit ? <Bell className="w-3.5 h-3.5 text-blue-500" /> : <BellOff className="w-3.5 h-3.5" />}תודיע לי (ב"היום שלי" ובמייל הבוקר) כש…</p>
                  {[['buy', 'הוא קונה (יוצאת אליו חשבונית)'], ['pay', 'הוא משלם (חשבונית שלו נסגרה)'], ['limit', 'הוא עובר את תקרת האשראי']].map(([k, l]) => (
                    <label key={k} className={`flex items-center gap-2 text-sm py-0.5 ${strong}`}><input type="checkbox" checked={!!w[k]} onChange={() => toggleWatch(k)} />{l}</label>
                  ))}
                  {w.limit && !limits[id] && <p className="text-[11px] text-orange-600">לא הוגדרה תקרת אשראי (בלשונית חוב וגבייה)</p>}
                </div>
                <div>
                  <p className={`text-xs font-semibold mb-1 ${muted}`}>היסטוריית סימונים</p>
                  <ul className="space-y-0.5 text-xs max-h-48 overflow-y-auto">{(pol.hist || []).slice().reverse().map((h, i) => <li key={i}><span className={muted}>{new Date(h.at).toLocaleDateString('he-IL')}{h.by ? ` · ${h.by}` : ''} · </span>{h.what}</li>)}{!(pol.hist || []).length && <li className={muted}>אין.</li>}</ul>
                </div>
                <p className={`text-[11px] ${muted}`}>נשמר באתר בלבד — לא נשלח לפריוריטי.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {openInv && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={e => { if (e.target === e.currentTarget) setOpenInv(null); }} role="dialog" aria-modal="true" aria-label={`מסמך ${openInv.inv}`}>
          <div className={`w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-5 ${dark ? 'bg-slate-800' : 'bg-white'}`}>
            <div className="flex items-start gap-2">
              <div className="flex-1"><p className={`text-lg font-bold ${strong}`}>{openInv.v < 0 ? 'זיכוי' : 'חשבונית'} <span className="font-mono">{openInv.inv}</span></p><p className={`text-xs ${muted}`}>{data.name} · {dmy(openInv.d)} · {openInv.lines.length} שורות</p></div>
              <button type="button" onClick={() => printInvoice(openInv)} className={chipBtn}><Printer className="w-3.5 h-3.5" />הדפסה / PDF</button>
              <button type="button" onClick={() => setOpenInv(null)} aria-label="סגור" className="p-1.5 rounded-full"><X className="w-5 h-5" /></button>
            </div>
            <table className={`${tbl} mt-3`}><thead className={`text-[11px] ${muted}`}><tr><th className="py-1">מוצר</th><th>כמות</th><th>מחיר ליח׳</th><th>סה״כ</th></tr></thead>
              <tbody>{openInv.lines.map((l, i) => <tr key={i} className={rowB}><td className="py-1.5"><button type="button" onClick={() => { setOpenInv(null); onOpenProduct?.(l.k); }} className="underline text-right">{l.n || l.k}</button><span className={`block text-[11px] font-mono ${muted}`}>{l.k}</span></td><td className="tabular-nums">{l.q}</td><td className="tabular-nums">{l.q ? ils2(l.v / l.q) : '—'}</td><td className="tabular-nums">{ils2(l.v)}</td></tr>)}</tbody>
              <tfoot><tr className={rowB}><td colSpan={3} className="py-1.5 font-bold">סה״כ לפני מע״מ</td><td className="tabular-nums font-bold">{ils2(openInv.v)}</td></tr></tfoot></table>
          </div>
        </div>
      )}
    </div>
  );
}
