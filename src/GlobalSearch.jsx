// ─── One search for everything: product, customer, supplier, purchase order, container / tracking number, invoice ───
// Searches what the site already holds (nothing is read from Priority). Enter / click opens the right card or screen.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Package, User, Truck, FileText, ShoppingCart, Building2 } from 'lucide-react';

const norm = (s) => String(s || '').toLowerCase().replace(/[\s"'״׳\-_./]/g, '');
const KIND = {
  product: { label: 'מוצר', icon: Package }, customer: { label: 'לקוח', icon: User }, supplier: { label: 'ספק', icon: Building2 },
  po: { label: 'הזמנת רכש', icon: ShoppingCart }, ship: { label: 'משלוח', icon: Truck }, invoice: { label: 'חשבונית', icon: FileText },
};

export default function GlobalSearch({ isDarkMode, salesLines = [], customers = {}, idbGet, onProduct, onCustomer, onProc }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const [ships, setShips] = useState([]);
  const ref = useRef(null);
  useEffect(() => { if (!open || ships.length) return; idbGet?.('procShipments').then(v => setShips(Array.isArray(v) ? v : [])).catch(() => {}); }, [open, ships.length, idbGet]);
  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus(); setOpen(true); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  // the index is built once per data change: products and invoices from the sales lines, the rest from the stored state
  const index = useMemo(() => {
    if (!open) return null;
    const prod = {}, inv = {};
    salesLines.forEach(l => { if (l.k && !prod[l.k]) prod[l.k] = l.n || l.k; if (l.inv && !inv[l.inv]) inv[l.inv] = { cid: l.cid, c: l.c, d: l.d }; });
    let names = {}; try { names = JSON.parse(localStorage.getItem('procurementNames') || '{}') || {}; } catch { /* none */ }
    Object.entries(names).forEach(([k, n]) => { prod[k] = n || prod[k] || k; });
    let sup = {}; try { sup = JSON.parse(localStorage.getItem('procurementSupplier') || '{}') || {}; } catch { /* none */ }
    let orders = []; try { orders = JSON.parse(localStorage.getItem('openOrders') || '[]') || []; } catch { /* none */ }
    let manual = []; try { manual = JSON.parse(localStorage.getItem('procShipManual') || '[]') || []; } catch { /* none */ }
    const pos = {}; orders.forEach(o => { if (o.poNumber) { const p = (pos[o.poNumber] ||= { sup: o.supplier, n: 0 }); p.n++; } });
    return {
      products: Object.entries(prod).map(([k, n]) => ({ kind: 'product', id: k, title: n, sub: k, hay: norm(k + ' ' + n) })),
      customers: Object.entries(customers).map(([id, c]) => ({ kind: 'customer', id, title: c.name || id, sub: [id, c.city, c.agent].filter(Boolean).join(' · '), hay: norm(id + ' ' + (c.name || '') + ' ' + (c.city || '')) })),
      suppliers: [...new Set(Object.values(sup).filter(Boolean))].map(s => ({ kind: 'supplier', id: s, title: s, sub: '', hay: norm(s) })),
      pos: Object.entries(pos).map(([po, p]) => ({ kind: 'po', id: po, title: po, sub: `${p.sup || ''} · ${p.n} שורות פתוחות`, hay: norm(po + ' ' + (p.sup || '')) })),
      ships: [...ships.filter(s => !s.gone).map(s => ({ kind: 'ship', id: s.id, title: s.cont || s.file || s.id, sub: `${s.sup || ''}${s.arr ? ` · הגעה ${s.arr.slice(8, 10)}/${s.arr.slice(5, 7)}` : ''}`, hay: norm([s.cont, s.file, s.ref, s.job, s.sup].join(' ')) })),
        ...manual.filter(m => !m.deleted).map(m => ({ kind: 'ship', id: m.id, title: m.track || m.id, sub: `${m.sup || ''} · ידני`, hay: norm([m.track, m.sup, m.note].join(' ')) }))],
      invoices: Object.entries(inv).map(([iv, x]) => ({ kind: 'invoice', id: iv, cust: x.cid, title: iv, sub: `${x.c || ''} · ${x.d ? `${x.d.slice(8, 10)}/${x.d.slice(5, 7)}/${x.d.slice(2, 4)}` : ''}`, hay: norm(iv) })),
    };
  }, [open, salesLines, customers, ships]);

  const results = useMemo(() => {
    const t = norm(q); if (!index || t.length < 2) return [];
    const pick = (list, n) => { const starts = [], has = []; for (const x of list) { const i = x.hay.indexOf(t); if (i === 0) starts.push(x); else if (i > 0) has.push(x); if (starts.length >= n) break; } return [...starts, ...has].slice(0, n); };
    const looksNumber = /^[a-z]{0,3}\d{4,}$/i.test(t);
    return [...pick(index.customers, 5), ...pick(index.products, 6), ...pick(index.suppliers, 3), ...pick(index.pos, 3), ...pick(index.ships, 3), ...(looksNumber ? pick(index.invoices, 3) : [])];
  }, [q, index]);

  const go = (r) => {
    setOpen(false); setQ('');
    if (r.kind === 'product') onProduct?.(r.id);
    else if (r.kind === 'customer') onCustomer?.(r.id);
    else if (r.kind === 'invoice') { if (r.cust) onCustomer?.(String(r.cust)); }
    else if (r.kind === 'supplier') onProc?.('suppliers', r.id);
    else if (r.kind === 'po') onProc?.('orders', r.id);
    else if (r.kind === 'ship') onProc?.('shipments', r.id);
  };
  const dark = isDarkMode;
  return (
    <div className="relative w-full max-w-sm" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setTimeout(() => setOpen(false), 120); }}>
      <Search className={`absolute right-3 top-2.5 w-4 h-4 ${dark ? 'text-slate-500' : 'text-slate-400'}`} />
      <input ref={ref} value={q} onFocus={() => setOpen(true)} onChange={e => { setQ(e.target.value); setOpen(true); setSel(0); }}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(results.length - 1, s + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); } else if (e.key === 'Enter' && results[sel]) go(results[sel]); else if (e.key === 'Escape') { setOpen(false); e.currentTarget.blur(); } }}
        placeholder="חיפוש: מוצר, לקוח, ספק, הזמנה, מכולה, חשבונית (Ctrl+K)" aria-label="חיפוש בכל האתר" role="combobox" aria-expanded={open && results.length > 0}
        className={`w-full pr-9 pl-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${dark ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200 placeholder-slate-400'}`} />
      {open && q.length >= 2 && (
        <div role="listbox" className={`absolute z-50 mt-1 w-full max-h-[70vh] overflow-y-auto rounded-xl border shadow-xl ${dark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'}`}>
          {!results.length ? <p className={`px-4 py-3 text-sm ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{index ? 'לא נמצא' : 'טוען…'}</p> : results.map((r, i) => {
            const K = KIND[r.kind]; const Icon = K.icon;
            return (
              <button key={r.kind + r.id} type="button" role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => go(r)}
                className={`w-full text-right px-3 py-2 flex items-center gap-2.5 ${i === sel ? (dark ? 'bg-slate-700' : 'bg-blue-50') : ''}`}>
                <Icon className={`w-4 h-4 shrink-0 ${dark ? 'text-slate-400' : 'text-slate-500'}`} />
                <span className="flex-1 min-w-0">
                  <span className={`block text-sm truncate ${dark ? 'text-slate-100' : 'text-slate-800'}`}>{r.title}</span>
                  <span className={`block text-[11px] truncate ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{K.label}{r.sub ? ` · ${r.sub}` : ''}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
