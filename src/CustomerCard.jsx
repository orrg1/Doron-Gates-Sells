// ─── Customer card: everything about one customer, from anywhere on the site ───
// Sales (24 months), what he buys / stopped buying, gross margin (vs the purchase cost), debt and how he pays,
// follow-up notes and credit limit (saved on the site only), and what to offer him: products he bought before
// that we now have too much of. Read only from what the site already has — no extra Priority reads.
import React, { useEffect, useMemo, useState } from 'react';
import { X, TrendingDown, Package, AlertTriangle } from 'lucide-react';
import { debtAging, payDelaysOf } from './core/debts.js';

const ils = (v) => '₪' + Math.round(v || 0).toLocaleString('he-IL');
const short = (v) => { const a = Math.abs(v || 0); return a >= 1e6 ? `₪${(v / 1e6).toFixed(2)}M` : a >= 1e3 ? `₪${Math.round(v / 1e3)}K` : ils(v); };
const dmy = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—';
const readLS = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fb; } catch { return fb; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* best-effort */ } };
const MON = ['ינו', 'פבר', 'מרץ', 'אפר', 'מאי', 'יונ', 'יול', 'אוג', 'ספט', 'אוק', 'נוב', 'דצמ'];

// unit cost in ₪ for gross margin: the item's purchase cost × today's rate of its currency
const costIlsOf = () => {
  const cost = readLS('procurementCost', {}), cur = readLS('procurementCurrency', {}), rates = readLS('exchangeRates', {});
  return (k) => { const c = Number(cost[k]); if (!(c > 0)) return null; const code = String(cur[k] || 'ILS').toUpperCase(); const r = code === 'ILS' || code === 'NIS' ? 1 : Number(rates[code]); return r > 0 ? c * r : null; };
};

export default function CustomerCard({ id, onClose, isDarkMode, salesLines = [], customers = {}, stoppedPairs = [], idbGet, onOpenProduct, onOpenDebts }) {
  const [debts, setDebts] = useState(null);
  const [notes, setNotes] = useState(() => readLS('custDebtNotes', {}));
  const [limits, setLimits] = useState(() => readLS('custCreditLimits', {}));
  const [tab, setTab] = useState('summary');
  useEffect(() => { let off = false; idbGet?.('custDebts').then(v => { if (!off) setDebts(v || null); }).catch(() => {}); return () => { off = true; }; }, [idbGet]);
  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose]);

  const card = customers[id] || {};
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const data = useMemo(() => {
    const lines = salesLines.filter(l => String(l.cid) === String(id) && !l.x);
    const name = card.name || lines[lines.length - 1]?.c || id;
    const byMonth = {}, byProd = {};
    const costOf = costIlsOf();
    let rev12 = 0, revPrev12 = 0, cost12 = 0, rev12WithCost = 0, last = '';
    const d12 = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), d24 = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10);
    lines.forEach(l => {
      const m = l.d.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + (l.v || 0);
      if (l.d > last) last = l.d;
      if (l.d >= d12) {
        rev12 += l.v || 0;
        const c = costOf(l.k); if (c != null && l.q) { cost12 += c * l.q; rev12WithCost += l.v || 0; }
        const p = (byProd[l.k] ||= { k: l.k, n: l.n, q: 0, v: 0, last: '' }); p.q += l.q || 0; p.v += l.v || 0; if (l.d > p.last) p.last = l.d; if (l.n) p.n = l.n;
      } else if (l.d >= d24) revPrev12 += l.v || 0;
    });
    const months = []; const now = new Date();
    for (let i = 23; i >= 0; i--) { const dt = new Date(now.getFullYear(), now.getMonth() - i, 1); const m = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; months.push({ m, v: byMonth[m] || 0 }); }
    const products = Object.values(byProd).sort((a, b) => b.v - a.v);
    const margin = rev12WithCost > 0 ? Math.round((rev12WithCost - cost12) / rev12WithCost * 100) : null;
    const stopped = stoppedPairs.filter(p => String(p.cid) === String(id));
    // what to offer: products he bought in the last 2 years that are now in excess
    const excess = readLS('procExcessSnapshot', null)?.items || [];
    const boughtEver = {};
    lines.filter(l => l.d >= d24).forEach(l => { const b = (boughtEver[l.k] ||= { q: 0, last: '' }); b.q += l.q || 0; if (l.d > b.last) b.last = l.d; });
    const offer = excess.filter(x => boughtEver[x.k]).map(x => ({ ...x, hisQ: Math.round(boughtEver[x.k].q), hisLast: boughtEver[x.k].last })).sort((a, b) => b.value - a.value).slice(0, 20);
    return { lines, name, months, rev12, revPrev12, margin, products, stopped, offer, last, invoices: new Set(lines.filter(l => l.d >= d12).map(l => l.inv)).size };
  }, [salesLines, id, card.name, stoppedPairs]);

  const debt = useMemo(() => {
    if (!debts?.customers?.[id]) return null;
    const a = debtAging({ customers: { [id]: debts.customers[id] }, at: debts.at }, { today, limits });
    const delays = payDelaysOf(readLS('custPayLog', {}));
    return { ...a.customers[0], pay: delays.byCust[id] || null, at: debts.at };
  }, [debts, id, today, limits]);
  const note = notes[id] || {};
  const setNote = (patch) => setNotes(prev => { const n = { ...prev, [id]: { ...(prev[id] || {}), ...patch, at: new Date().toISOString() } }; if (!n[id].text && !n[id].follow) delete n[id]; writeLS('custDebtNotes', n); return n; });
  const setLimit = (v) => setLimits(prev => { const n = { ...prev }; const x = Math.round(Number(v)); if (x > 0) n[id] = x; else delete n[id]; writeLS('custCreditLimits', n); return n; });

  const dark = isDarkMode;
  const muted = dark ? 'text-slate-400' : 'text-slate-500', strong = dark ? 'text-slate-100' : 'text-slate-800';
  const box = `rounded-xl border p-3 ${dark ? 'border-slate-700 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60'}`;
  const inp = `px-2 py-1.5 rounded-lg border text-sm w-full ${dark ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300'}`;
  const trend = data.revPrev12 > 0 ? Math.round((data.rev12 / data.revPrev12 - 1) * 100) : null;
  const maxM = Math.max(1, ...data.months.map(m => m.v));
  // a customer who pays late and still buys: the thing to notice first
  const risk = debt && debt.maxLate > 60 && debt.overdue > 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" role="dialog" aria-modal="true" aria-label={`כרטיס לקוח ${data.name}`} onClick={e => { if (e.target === e.currentTarget) onClose(); }} dir="rtl">
      <div className={`w-full max-w-3xl h-full overflow-y-auto shadow-2xl ${dark ? 'bg-slate-800' : 'bg-white'}`}>
        <div className={`sticky top-0 z-10 px-5 py-4 border-b flex items-start gap-3 ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
          <div className="flex-1 min-w-0">
            <h2 className={`text-lg font-bold truncate ${strong}`}>{data.name}</h2>
            <p className={`text-xs ${muted}`}>מס׳ {id}{card.city ? ` · ${card.city}` : ''}{card.agent ? ` · סוכן: ${card.agent}` : ''}{card.pay ? ` · תנאי תשלום: ${card.pay}` : ''}{card.type ? ` · ${card.type}` : ''}{card.status && card.status !== 'פעיל' ? ` · ${card.status}` : ''}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="סגור" autoFocus className={`p-2 rounded-full ${dark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-100 text-slate-500'}`}><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          {risk && (
            <div className={`rounded-xl px-4 py-3 text-sm flex gap-2 ${dark ? 'bg-red-500/15 text-red-200' : 'bg-red-50 text-red-800'}`}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>חוב של {ils(debt.overdue)} עבר את מועד התשלום (עד {debt.maxLate} ימים){debt.ord || debt.doc ? ` — ויש לו ${[debt.ord ? `הזמנה פתוחה ${short(debt.ord)}` : '', debt.doc ? `תעודות משלוח שלא חויבו ${short(debt.doc)}` : ''].filter(Boolean).join(' ו')}. כדאי לבדוק לפני שמשחררים סחורה.` : data.last >= new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10) ? ' — ועדיין קונה.' : '.'}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['מכירות 12 חודשים', short(data.rev12), trend != null ? <span className={trend >= 0 ? 'text-emerald-500' : 'text-red-500'} dir="ltr">{trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}% מול שנה קודמת</span> : <span>{data.invoices} חשבוניות</span>],
              ['רווח גולמי', data.margin != null ? `${data.margin}%` : '—', <span>מול מחיר הקנייה (בלי הובלה ומכס)</span>],
              ['חוב', debt ? short(debt.bal) : '—', debt ? <span className={debt.overdue > 0 ? 'text-red-500' : ''}>{debt.overdue > 0 ? `${short(debt.overdue)} באיחור` : 'אין איחור'}</span> : <span>אין יתרה פתוחה</span>],
              ['משלם', debt?.pay ? `${debt.pay.median > 0 ? `+${debt.pay.median}` : debt.pay.median} ימים` : '—', <span>{debt?.pay ? `אחרי מועד הפירעון (${debt.pay.n} חשבוניות)` : 'נלמד מהחשבוניות שנסגרות'}</span>],
            ].map(([t, v, sub]) => (
              <div key={t} className={box}><p className={`text-[11px] ${muted}`}>{t}</p><p className={`text-xl font-bold tabular-nums ${strong}`}>{v}</p><p className={`text-[11px] ${muted}`}>{sub}</p></div>
            ))}
          </div>

          <div className={box}>
            <p className={`text-xs font-semibold mb-2 ${muted}`}>מכירות לפי חודש — 24 חודשים</p>
            <div className="flex items-end gap-0.5 h-20" role="img" aria-label="מכירות לפי חודש">
              {data.months.map(m => <div key={m.m} className={`flex-1 rounded-t ${m.v ? 'bg-blue-500' : (dark ? 'bg-slate-700' : 'bg-slate-200')}`} style={{ height: `${Math.max(3, m.v / maxM * 100)}%` }} title={`${MON[Number(m.m.slice(5)) - 1]}-${m.m.slice(2, 4)}: ${ils(m.v)}`} />)}
            </div>
            <div className={`flex justify-between text-[10px] mt-1 ${muted}`}><span>{MON[Number(data.months[0].m.slice(5)) - 1]}-{data.months[0].m.slice(2, 4)}</span><span>קנה לאחרונה: {dmy(data.last)}</span><span>{MON[Number(data.months[23].m.slice(5)) - 1]}-{data.months[23].m.slice(2, 4)}</span></div>
          </div>

          <div className="flex gap-1 flex-wrap" role="tablist">
            {[['summary', `מה הוא קונה (${data.products.length})`], ['offer', `מה להציע לו (${data.offer.length + data.stopped.length})`], ['debt', `חוב וגבייה${debt?.items?.length ? ` (${debt.items.length})` : ''}`]].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${tab === k ? 'bg-slate-900 text-white' : (dark ? 'text-slate-300 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100')}`}>{l}</button>
            ))}
          </div>

          {tab === 'summary' && (
            <div className="overflow-x-auto">
              <table className={`w-full text-sm text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                <thead className={`text-[11px] ${muted}`}><tr><th className="py-1.5">מוצר</th><th>כמות (12 ח׳)</th><th>סכום</th><th>קנה לאחרונה</th></tr></thead>
                <tbody>{data.products.slice(0, 40).map(p => (
                  <tr key={p.k} className={`border-t ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
                    <td className="py-1.5"><button type="button" onClick={() => onOpenProduct?.(p.k)} className="underline text-right">{p.n || p.k}</button><span className={`block text-[11px] font-mono ${muted}`}>{p.k}</span></td>
                    <td className="tabular-nums">{Math.round(p.q).toLocaleString()}</td><td className="tabular-nums">{short(p.v)}</td><td className="text-xs">{dmy(p.last)}</td>
                  </tr>
                ))}</tbody>
              </table>
              {!data.products.length && <p className={`text-sm ${muted}`}>לא קנה ב-12 החודשים האחרונים.</p>}
            </div>
          )}

          {tab === 'offer' && (
            <div className="space-y-4">
              <div>
                <p className={`text-sm font-bold flex items-center gap-1.5 ${strong}`}><Package className="w-4 h-4 text-emerald-500" />מלאי עודף שהוא קנה בעבר ({data.offer.length})</p>
                <p className={`text-xs mb-2 ${muted}`}>מוצרים שיש מהם יותר מדי במלאי, והלקוח הזה קנה אותם בשנתיים האחרונות — כדאי להציע לו.</p>
                {data.offer.length ? (
                  <table className={`w-full text-sm text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                    <thead className={`text-[11px] ${muted}`}><tr><th className="py-1">מוצר</th><th>הוא קנה (שנתיים)</th><th>קנה לאחרונה</th><th>עודף במלאי</th></tr></thead>
                    <tbody>{data.offer.map(x => (
                      <tr key={x.k} className={`border-t ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
                        <td className="py-1.5"><button type="button" onClick={() => onOpenProduct?.(x.k)} className="underline text-right">{x.name}</button></td>
                        <td className="tabular-nums">{x.hisQ}</td><td className="text-xs">{dmy(x.hisLast)}</td><td className="tabular-nums">{x.qty} יח׳ · {short(x.value)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                ) : <p className={`text-xs ${muted}`}>{readLS('procExcessSnapshot', null) ? 'אין.' : 'רשימת העודף מתעדכנת כשנכנסים למסך הסקירה.'}</p>}
              </div>
              <div>
                <p className={`text-sm font-bold flex items-center gap-1.5 ${strong}`}><TrendingDown className="w-4 h-4 text-orange-500" />הפסיק לקנות ({data.stopped.length})</p>
                <p className={`text-xs mb-2 ${muted}`}>מוצרים שהוא קנה באופן קבוע, ועבר הרבה יותר מהזמן הרגיל שלו.</p>
                {data.stopped.map(p => (
                  <div key={p.k} className={`text-sm py-1 border-t ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
                    <button type="button" onClick={() => onOpenProduct?.(p.k)} className="underline">{p.n || p.k}</button>
                    <span className={`text-xs ${muted}`}> — קנה בערך כל {p.everyDays} ימים, האחרון ב-{dmy(p.last)} ({p.silence} ימים)</span>
                  </div>
                ))}
                {!data.stopped.length && <p className={`text-xs ${muted}`}>אין.</p>}
              </div>
            </div>
          )}

          {tab === 'debt' && (
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 overflow-x-auto">
                {debt ? (
                  <>
                    <p className={`text-xs mb-2 ${muted}`}>יתרה בכרטסת {ils(debt.bal)}{debt.ord ? ` · הזמנות פתוחות ${ils(debt.ord)}` : ''}{debt.doc ? ` · תעודות משלוח שלא חויבו ${ils(debt.doc)}` : ''}{debt.at ? ` · מעודכן ${new Date(debt.at).toLocaleDateString('he-IL')}` : ''}</p>
                    <table className={`w-full text-xs text-right ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
                      <thead className={muted}><tr><th className="py-1">מסמך</th><th>תאריך</th><th>לפירעון</th><th>פתוח</th><th>איחור</th></tr></thead>
                      <tbody>{debt.items.map((it, i) => (
                        <tr key={i} className={`border-t ${dark ? 'border-slate-700' : 'border-slate-100'}`}>
                          <td className="py-1 font-mono">{it.iv}</td><td>{dmy(it.d)}</td><td>{dmy(it.due)}</td><td className="tabular-nums">{ils(it.s > 0 ? it.open : it.s)}</td>
                          <td>{it.late > 0 && it.open > 0 ? <b className="text-red-500">{it.late} ימים</b> : <span className={muted}>{it.late < 0 ? `בעוד ${-it.late}` : '—'}</span>}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                    <button type="button" onClick={onOpenDebts} className={`mt-2 text-xs underline ${dark ? 'text-blue-300' : 'text-blue-700'}`}>לכל חובות הלקוחות</button>
                  </>
                ) : <p className={`text-sm ${muted}`}>אין ללקוח יתרה פתוחה בפריוריטי{debts ? '' : ' (או שהחובות עוד לא נטענו)'}.</p>}
              </div>
              <div className="space-y-3">
                <label className={`block text-xs font-semibold ${muted}`}>הערת גבייה
                  <textarea defaultValue={note.text || ''} onBlur={e => setNote({ text: e.target.value.trim() })} rows={3} className={`${inp} mt-1`} placeholder="מה סוכם איתו…" />
                </label>
                <label className={`block text-xs font-semibold ${muted}`}>לחזור אליו בתאריך
                  <input type="date" value={note.follow || ''} onChange={e => setNote({ follow: e.target.value })} className={`${inp} mt-1`} />
                </label>
                <label className={`block text-xs font-semibold ${muted}`}>תקרת אשראי (₪)
                  <input type="number" min="0" defaultValue={limits[id] || ''} onBlur={e => setLimit(e.target.value)} placeholder="ללא" className={`${inp} mt-1`} />
                </label>
                <p className={`text-[11px] ${muted}`}>נשמר באתר בלבד — לא נשלח לפריוריטי.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
