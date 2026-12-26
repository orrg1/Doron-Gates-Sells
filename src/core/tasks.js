// ─── "היום שלי": one task list from the whole system ───
// Built from the digest (buildDigest) — the same numbers the site and the morning email show. Each task has a
// stable key, so the person can mark it done or put it off ({ key: { until: 'YYYY-MM-DD' } } in app_state todayDone),
// and a money value (₪) so the list is ordered by what is at stake.

const shortIls = (v) => { const a = Math.abs(v || 0); return a >= 1e6 ? `₪${(v / 1e6).toFixed(1)}M` : a >= 1e3 ? `₪${Math.round(v / 1e3)}K` : `₪${Math.round(v || 0)}`; };

export const TASK_KINDS = {
  policy: { label: 'מדיניות לקוח', tone: 'now' },
  hold: { label: 'לבדוק לפני שמשחררים סחורה', tone: 'now' },
  collect: { label: 'לגבות', tone: 'now' },
  order: { label: 'להזמין', tone: 'now' },
  make: { label: 'לייצר', tone: 'soon' },
  receive: { label: 'לקבל', tone: 'ok' },
  late: { label: 'הזמנה באיחור', tone: 'soon' },
  check: { label: 'לבדוק', tone: 'soon' },
  watch: { label: 'מעקב לקוח', tone: 'ok' },
  vip: { label: 'לקוח VIP', tone: 'soon' },
};

export const buildTasks = (d, { done = {}, today = new Date().toISOString().slice(0, 10), notes = {} } = {}) => {
  if (!d) return { tasks: [], hidden: 0 };
  const out = [];
  // customer tasks open the customer card on the tab that fits the task
  const CUST_TAB = { hold: 'debt', collect: 'debt', policy: 'debt', watch: 'marks', vip: 'summary' };
  const add = (t) => out.push(t.cust && !t.go ? { ...t, go: { to: 'cust', id: t.cust, tab: CUST_TAB[t.kind] || 'summary' }, hint: t.hint || `פותח את כרטיס הלקוח${CUST_TAB[t.kind] === 'debt' ? ' — חוב וגבייה' : CUST_TAB[t.kind] === 'marks' ? ' — סימונים ומעקב' : ''}` } : t);
  // a customer on "stop credit" / "cash first" got goods; what watched customers did
  (d.custEvents || []).forEach(e => {
    if (e.kind === 'policy') add({ key: `pol:${e.cid}:${e.inv}`, kind: 'policy', value: e.v, cust: e.cid, title: e.name,
      sub: `${e.policyLabel} — יצאה חשבונית ${e.inv} (${shortIls(e.v)})${e.policy === 'cash' ? ' · לוודא שהתקבל תשלום' : ' · לבדוק למה'}` });
    else add({ key: `watch:${e.kind}:${e.cid}:${e.inv || e.d}`, kind: 'watch', value: 0, cust: e.cid, title: e.name,
      sub: e.kind === 'buy' ? `קנה — חשבונית ${e.inv} (${shortIls(e.v)})` : e.kind === 'paid' ? `שילם חשבונית ${e.inv} (${shortIls(e.v)})` : `עבר את תקרת האשראי ב-${shortIls(e.v)}` });
  });
  (d.vipIssues || []).forEach(c => add({ key: `vip:${c.cid}:${c.score}`, kind: 'vip', value: 0, cust: c.cid, title: c.name, sub: `ציון בריאות ${c.score} · ${c.why}` }));
  // customers with old debt and an open order / delivery note not yet invoiced: check before more goods go out
  (d.debts?.holds || []).forEach(c => add({ key: `hold:${c.id}`, kind: 'hold', value: c.overdue + c.ord + c.doc, cust: c.id,
    title: c.name, sub: `חוב באיחור ${shortIls(c.overdue)} (${c.maxLate} ימים) · ${[c.ord ? `הזמנה פתוחה ${shortIls(c.ord)}` : '', c.doc ? `תעודות משלוח שלא חויבו ${shortIls(c.doc)}` : ''].filter(Boolean).join(' · ')}` }));
  // follow-ups the person set for today (or earlier)
  (d.debts?.followDue || []).forEach(c => add({ key: `collect:${c.id}`, kind: 'collect', value: c.overdue || c.bal, cust: c.id,
    title: c.name, sub: `${c.follow < today ? `היה אמור לחזור ${c.follow.slice(8, 10)}/${c.follow.slice(5, 7)} · ` : 'לחזור היום · '}${c.note || `חוב ${shortIls(c.bal)}`}` }));
  // the biggest overdue debts with no follow-up set yet
  (d.debts?.chase || []).forEach(c => add({ key: `collect:${c.id}`, kind: 'collect', value: c.overdue, cust: c.id,
    title: c.name, sub: `באיחור ${shortIls(c.overdue)} · ${c.maxLate} ימים · אין תאריך מעקב` }));
  // to order, per supplier
  (d.toOrder || []).forEach(s => add({ key: `order:${s.name}`, kind: 'order', value: s.value || 0, view: 'schedule', go: { to: 'vendor', name: s.name }, hint: `פותח את עמוד הספק ${s.name} — כמויות להזמנה ודף הזמנה`,
    title: s.name, sub: `${s.n} מוצרים${s.now ? ` · ${s.now} דחופים` : ''}${s.value ? ` · ≈ ${shortIls(s.value)}` : ''}` }));
  if (d.toMakeUrgent || d.toMakeNow) add({ key: 'make', kind: 'make', value: 0, view: 'suppliers', go: { to: 'vendor', name: 'ייצור עצמי' }, hint: 'פותח את רשימת הייצור העצמי',
    title: 'ייצור עצמי', sub: `${d.toMakeUrgent ?? d.toMakeNow} מוצרים דחופים מתוך ${d.toMake}` });
  // arriving this week / at the port with no trucking booked
  (d.overview?.inTransit || []).filter(x => x.stageIdx === 2 && !x.delivery?.booked).forEach(x => add({ key: `book:${x.id}`, kind: 'receive', value: 0, view: 'shipments', go: { to: 'ship', id: x.id }, hint: 'פותח את המשלוח הזה',
    title: `לתאם הובלה — ${x.sup || ''}`, sub: `${x.cont || x.file || ''} בנמל` }));
  (d.overview?.inTransit || []).filter(x => x.stageIdx < 2 && x.days != null && x.days <= 7).forEach(x => add({ key: `arr:${x.id}`, kind: 'receive', value: 0, view: 'shipments', go: { to: 'ship', id: x.id }, hint: 'פותח את המשלוח הזה',
    title: `מגיע השבוע — ${x.sup || ''}`, sub: `${x.cont || x.file || ''} · ${x.days <= 0 ? 'היום' : `בעוד ${x.days} ימים`}` }));
  (d.lateShips || []).forEach(x => add({ key: `mship:${x.id}`, kind: 'receive', value: 0, view: 'shipments', go: { to: 'ship', id: x.id }, hint: 'פותח את המשלוח הזה',
    title: `משלוח ידני שעבר מועדו — ${x.sup || ''}`, sub: `${x.carrier || ''} ${x.track || ''} · היה אמור להגיע לפני ${x.days} ימים` }));
  // late purchase orders, per supplier
  (d.latePOs || []).forEach(s => add({ key: `late:${s.name}`, kind: 'late', value: s.value || 0, view: 'orders', go: { to: 'orders', sup: s.name, late: true }, hint: `פותח את ההזמנות הפתוחות של ${s.name}`,
    title: s.name, sub: `${s.lines} שורות באיחור · עד ${s.maxDays} ימים${s.est ? ' (משוער)' : ''}` }));
  // things to check / fix
  (d.poIssues?.inactive || []).forEach(x => add({ key: `inact:${x.po}|${x.k}`, kind: 'check', value: 0, view: 'orders', go: { to: 'orders', po: x.po, k: x.k }, hint: `פותח את הזמנה ${x.po}`,
    title: `מוצר לא פעיל בהזמנה ${x.po}`, sub: `${x.name || x.k} · ${x.sup || ''}` }));
  (d.poIssues?.stale || []).forEach(x => add({ key: `stale:${x.po}|${x.k}`, kind: 'check', value: 0, view: 'orders', go: { to: 'orders', po: x.po, k: x.k }, hint: `פותח את הזמנה ${x.po}`,
    title: `הזמנה תקועה ${x.po}`, sub: `${x.name || x.k} · פתוחה ${x.days} ימים בלי משלוח` }));
  if (d.debts?.ancient?.n) add({ key: `ancient:${d.debts.ancient.n}`, kind: 'check', value: 0,
    title: 'חובות בני יותר משנה', sub: `${d.debts.ancient.n} לקוחות · ${shortIls(d.debts.ancient.value)} — חוב אבוד או חשבונית שלא נסגרה בפריוריטי?`, tab: 'debts', hint: 'פותח את החובות והגבייה' });
  (d.priceUps || []).slice(0, 5).forEach(x => add({ key: `price:${x.k}:${x.d}`, kind: 'check', value: 0, view: 'prices', go: { to: 'sku', k: x.k }, hint: 'פותח את כרטיס המוצר — היסטוריית מחירים',
    title: `התייקרות — ${x.name}`, sub: `${x.s || ''} · ${x.pct != null ? `+${Math.round(x.pct)}%` : ''}` }));

  // one task per key (a customer can be both a follow-up and a big debt)
  const seen = new Set(); const uniq = out.filter(t => !seen.has(t.key) && seen.add(t.key));
  const isOff = (t) => { const x = done[t.key]; return !!x && (!x.until || x.until > today); };
  const rank = { policy: 0, hold: 0, collect: 1, order: 1, vip: 2, late: 2, make: 2, watch: 3, receive: 3, check: 4 };
  const tasks = uniq.filter(t => !isOff(t)).sort((a, b) => (b.value || 0) - (a.value || 0) || rank[a.kind] - rank[b.kind]);
  // keep money-less tasks visible: they go by kind after the money ones but never below 20 places
  return { tasks, hidden: uniq.length - tasks.length };
};
