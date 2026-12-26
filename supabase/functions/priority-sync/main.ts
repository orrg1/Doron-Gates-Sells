// The whole server. index.ts (the deployed entry) imports this file from GitHub at a pinned commit, so a deploy
// only sends a one-line file; ./core.js resolves to the same commit.
// ─── Priority → server sync (runs without the website open) ─────────────
// A sync is a job (table public.sync_jobs) made of small steps: items, customers,
// open POs, and one step per form per month of invoices. Each invocation ("tick")
// claims the job, runs steps for ~80 seconds, saves what it pulled to storage,
// and stops — the next tick continues. So a full 24-month sync is split over a
// few runs and never hits the 150-second limit. The last step merges everything
// into the same stored data the website reads (app_state + datasets).
//
// Who calls it:
//   • the website (signed-in, allowed user, the sync center): { action:'start', parts:{…}, label, force? } and { action:'tick' }
//     parts = { stock, items, customers, newCustomers:days, poOpen, sales:days|'full', purch:days|'full', cancelled } (core SYNC_PARTS);
//     { action:'rates' } — refresh the Bank of Israel exchange rates now (also done every night).
//     { action:'debts', full? } — customer debts now (balances + open invoices of customers whose balance moved; also every night).
//     { action:'bom' } — read kits' bill of materials + supplier terms / minimum quantities now (also every weekly sync).
//     { action:'forecast-snapshot' } — save this month's forecast now (also done by the morning run, once a month).
//     { action:'count-docs' } / { action:'count-doc', docno } — the year-end count reads Priority's count documents (read only).
//     { action:'quota-clear' } — the person added quota in Priority: let the syncs run again this month.
//   • pg_cron with the shared secret: { action:'tick' } every minute while a job is open,
//     { action:'nightly' } at 19:00 and 20:00 UTC — it only starts a job when it is 22:00 in Israel:
//     a light sync every night (NIGHTLY_PARTS), the weekly one on Saturday night (WEEKLY_PARTS; the first Saturday
//     of the month MONTHLY_PARTS — also drops sales invoices cancelled in Priority after they were pulled),
//     { action:'weekly' } Sundays at 04:00 and 05:00 UTC — sends the summary email when it is 07:00 in Israel.
//   • the website: { action:'digest', send?:true } — preview the weekly email (or send it now).
//   • the website: { action:'alerts' } — check for new alerts now (a finished sync checks them in one extra tick).
//     Instant alerts are for delayed shipments; products to order go in the morning reminder:
//   • pg_cron daily at 04:30 and 05:30 UTC: { action:'morning' } — at 07:30 Israel time, every A/B product that is still
//     "order now" (until a PO is opened / stock comes in / the person snoozed it on the site). The website can send it now (force).
//   • a Google Apps Script in the mailbox (header x-ingest-token): { action:'shipments-file', name, data(base64 xlsx), from, date }
//     — the forwarder's daily Excel, straight from the email, so nobody has to upload it;
//     and { action:'shipments-ping', found, files, version } after every check — so a script that stopped running is noticed.
// Priority is only ever read (GET).
//
// Priority's monthly API quota counts the ROWS it returns. Every step counts its rows (public.priority_usage,
// shown in the sync center); a "limit exceeded" answer stops the job at once (no retries) and pauses the
// syncs until the 1st; a failed / missing sync, and 80% of the quota, are emailed once.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { SYNC_FORMS, syncMonthsOf, describeFromMetadata, planParts, partOfStep, NIGHTLY_PARTS, WEEKLY_PARTS, MONTHLY_PARTS, runStep, finalizeSync, MissingFieldError, OVERLAP_DAYS, buildDigest, renderDigestHtml, pickAlerts, renderAlertsHtml, pickMorningAlerts, renderMorningHtml, parseShipments, mergeShipmentFile, debtChanges, paidSince } from './core.js'; // the same commit as this file (index.ts pins it)

const ROOT = (Deno.env.get('PRIORITY_ROOT') || 'https://p.priority-connect.online/odata/Priority/tabA974E.ini/gate').replace(/\/+$/, '');
const PAT = Deno.env.get('PRIORITY_PAT') || '';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const sb = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const STEP_BUDGET_MS = 80_000;   // stop starting new steps after this
const PARALLEL = 4;              // steps in flight at once
const LEASE_S = 140;
const MAX_ATTEMPTS = 3;
const SCHEMA_TTL = 7 * 86400000;
const BY = 'Priority (סנכרון שרת)';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

// ── Priority (read only) ──
const auth = () => 'Basic ' + btoa(`${PAT}:PAT`);
// ── Breaker: when Priority refuses the login (expired / locked / 401), stop asking at once —
// every failed login counts towards Priority locking the user. Paused until the person resumes
// (sync center) or AUTH_PAUSE_H hours pass; then one try decides again.
const AUTH_PAUSE_H = 12;
const AUTH_HARD = /\b401\b|unauthori[sz]ed|authentication failed|account locked|too many failed login|password (has )?expired|user (is )?(locked|disabled|expired)/i;
class AuthError extends Error {}
let authBlockCache: any = undefined; // read once per run
async function authBlocked() {
  if (authBlockCache === undefined) {
    const { data } = await sb.from('app_state').select('value').eq('key', 'priorityAuthBlocked').maybeSingle();
    let v: any = null; try { v = data?.value ? JSON.parse(data.value) : null; } catch { v = null; }
    authBlockCache = v?.until && Date.parse(v.until) > Date.now() ? v : null;
  }
  return authBlockCache;
}
async function tripAuthBreaker(msg: string, where: string) {
  const v = { at: new Date().toISOString(), until: new Date(Date.now() + AUTH_PAUSE_H * 3600_000).toISOString(), msg: String(msg).slice(0, 200), where };
  authBlockCache = v;
  await writeState({ priorityAuthBlocked: v }).catch(() => {});
  // tell someone right away — the next run would only be skipped quietly
  try {
    const until = new Date(v.until).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' });
    await sendMail('פריוריטי סירב להתחברות — הסנכרונים הושהו',
      `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">
      <h2 style="color:#C8322B;margin:0 0 8px">פריוריטי סירב להתחברות של משתמש ה-API</h2>
      <p>ההודעה מפריוריטי: <b>${String(v.msg).replace(/[<>&]/g, '')}</b></p>
      <p>כדי שהמשתמש לא יינעל מניסיונות חוזרים, האתר לא פונה לפריוריטי עד ${until}.</p>
      <p>מה לעשות: לבדוק בפריוריטי שהמשתמש בתוקף ולא נעול (או להאריך תוקף / לשחרר נעילה), ואז במרכז הסנכרון באתר ללחוץ "המשתמש תקין — חדש פניות לפריוריטי".</p>
      <p><a href="${SITE_URL}">פתח את האתר</a></p></div>`);
  } catch { /* best-effort */ }
}
async function priorityGet(path: string) {
  const blk = await authBlocked();
  if (blk) throw new AuthError(`מושהה: פריוריטי סירב להתחברות (${blk.msg}) — לא פונים אליו עד ${new Date(blk.until).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })} או עד חידוש במרכז הסנכרון`);
  const res = await fetch(`${ROOT}/${path}`, { method: 'GET', headers: { Authorization: auth(), Accept: 'application/json' } });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* xml */ }
  if (!res.ok) {
    const msg = data?.error?.message || data?.FORM?.InterfaceErrors?.text || text.slice(0, 300) || `HTTP ${res.status}`;
    if (res.status === 401 || AUTH_HARD.test(msg)) { await tripAuthBreaker(res.status === 401 && !AUTH_HARD.test(msg) ? `HTTP 401 ${msg}`.slice(0, 200) : msg, 'sync'); throw new AuthError(msg); }
    throw new Error(msg);
  }
  return { data, text };
}
// ctr (optional) collects the rows Priority returned — what its quota counts (sub-form rows included)
const rowsOf = (page: any[]) => page.reduce((n, r) => n + 1 + Object.values(r || {}).reduce((m: number, v: any) => m + (Array.isArray(v) ? v.length : 0), 0), 0);
async function query(form: string, opts: Record<string, string>, ctr?: { rows: number; calls: number }) {
  const params: Record<string, string> = {};
  for (const k of ['select', 'filter', 'expand', 'orderby']) if (opts[k]) params['$' + k] = opts[k];
  const out: any[] = []; let skip = 0;
  for (let guard = 0; guard < 400; guard++) {
    const qs = new URLSearchParams({ ...params, $top: '500', $skip: String(skip) });
    if (ctr) ctr.calls++;
    const r = await priorityGet(`${form}?${qs.toString().replace(/\+/g, '%20')}`);
    const page = Array.isArray(r.data?.value) ? r.data.value : [];
    if (ctr) ctr.rows += rowsOf(page);
    out.push(...page); skip += page.length;
    if (page.length < 500) break;
  }
  return out;
}
const QUOTA_ERR = /limit exceeded|transactions limit/i;
const AUTH_ERR = /\b401\b|unauthori[sz]ed|authentication failed|account locked|too many failed login|מושהה: פריוריטי סירב/i;
const israelDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d);
const firstOfNextMonth = () => { const d = new Date(israelDay() + 'T00:00:00Z'); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10); };
async function addUsage(source: string, part: string, rows: number, calls: number) {
  if (!rows && !calls) return;
  await sb.rpc('add_priority_usage', { p_source: source, p_part: part, p_rows: rows, p_calls: calls });
}
async function monthUsage() { const { data } = await sb.rpc('priority_usage_month'); return Number(data) || 0; }
async function quotaInfo() {
  const st = await readState(['priorityQuota', 'priorityQuotaBlocked']);
  const limit = Number(st.priorityQuota?.limit) || 1_000_000, warnPct = Number(st.priorityQuota?.warnPct) || 80;
  const blocked = st.priorityQuotaBlocked?.until && st.priorityQuotaBlocked.until > israelDay() ? st.priorityQuotaBlocked : null;
  const used = await monthUsage();
  return { limit, warnPct, used, pct: used / limit * 100, blocked };
}

// ── stored state (same format the website writes) ──
const gzip = async (str: string) => new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const gunzip = async (blob: Blob) => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
async function readDataset(key: string) {
  const { data: row } = await sb.from('datasets').select('path').eq('key', key).maybeSingle();
  if (!row) return null;
  const { data: blob, error } = await sb.storage.from('datasets').download(row.path);
  if (error || !blob) return null;
  const text = row.path.endsWith('.gz') ? await gunzip(blob) : await blob.text();
  return JSON.parse(text);
}
async function writeDataset(key: string, value: unknown) {
  const body = await gzip(JSON.stringify(value));
  const path = `${key}.json.gz`;
  const up = await sb.storage.from('datasets').upload(path, body, { upsert: true, contentType: 'application/gzip', cacheControl: '0' });
  if (up.error) throw up.error;
  const { error } = await sb.from('datasets').upsert({ key, path, bytes: body.length, rows: Array.isArray(value) ? value.length : null, updated_at: new Date().toISOString(), updated_by: BY });
  if (error) throw error;
}
// app_state values are what localStorage holds: plain strings stay strings, the rest JSON.
const STRING_KEYS = new Set(['inventoryFileName', 'ordersFileName']);
async function readState(keys: string[]) {
  const { data } = await sb.from('app_state').select('key,value').in('key', keys);
  const out: Record<string, any> = {};
  (data || []).forEach((r: any) => { try { out[r.key] = STRING_KEYS.has(r.key) ? r.value : JSON.parse(r.value); } catch { out[r.key] = r.value; } });
  return out;
}
async function writeState(obj: Record<string, unknown>) {
  const now = new Date().toISOString();
  const rows = Object.entries(obj).map(([key, v]) => ({ key, value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: now, updated_by: BY }));
  if (rows.length) { const { error } = await sb.from('app_state').upsert(rows); if (error) throw error; }
}
// ── exchange rates: the Bank of Israel representative rates, refreshed every night ──
// Used for what money is worth today (stock value, open orders, the cash-flow forecast).
// Past purchases keep the rate Priority recorded on the invoice line.
const BOI_RATES_URL = 'https://www.boi.org.il/PublicApi/GetExchangeRates';
async function refreshRates() {
  const res = await fetch(BOI_RATES_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`בנק ישראל: ${res.status}`);
  const j = await res.json();
  const list = j?.exchangeRates || [];
  const prev = (await readState(['exchangeRates'])).exchangeRates || {};
  const rates: Record<string, number> = { ...prev };
  let date = '';
  for (const x of list) {
    const k = String(x.key || '').toUpperCase(), unit = Number(x.unit) || 1, v = Number(x.currentExchangeRate);
    if (!/^[A-Z]{3}$/.test(k) || !(v > 0)) continue;
    rates[k] = Math.round((v / unit) * 10000) / 10000;
    if (x.lastUpdate && String(x.lastUpdate) > date) date = String(x.lastUpdate);
  }
  if (!(rates.USD > 0) || !(rates.EUR > 0)) throw new Error('בנק ישראל: לא התקבלו שערי דולר ואירו');
  await writeState({ exchangeRates: rates, exchangeRatesMeta: { at: new Date().toISOString(), date: date.slice(0, 10), source: 'בנק ישראל' } });
  return { rates: { USD: rates.USD, EUR: rates.EUR }, date };
}
const stagePath = (jobId: number, stepId: string) => `sync-staging/${jobId}/${stepId.replace(/[^\w.-]/g, '_')}.json.gz`;
async function putStage(jobId: number, stepId: string, payload: unknown) {
  const up = await sb.storage.from('datasets').upload(stagePath(jobId, stepId), await gzip(JSON.stringify(payload)), { upsert: true, contentType: 'application/gzip' });
  if (up.error) throw up.error;
}
async function getStage(jobId: number, stepId: string) {
  const { data, error } = await sb.storage.from('datasets').download(stagePath(jobId, stepId));
  if (error || !data) throw new Error(`staged data missing for ${stepId}`);
  return JSON.parse(await gunzip(data));
}
async function clearStage(jobId: number, stepIds: string[]) {
  const paths = stepIds.map(id => stagePath(jobId, id));
  for (let i = 0; i < paths.length; i += 100) await sb.storage.from('datasets').remove(paths.slice(i, i + 100));
}

// ── field lists (cached 7 days in app_state, shared with the website) ──
async function loadSchema(force = false) {
  if (!force) {
    const s = (await readState(['prioritySchema'])).prioritySchema;
    const ok = s && s.forms && Date.now() - s.at < SCHEMA_TTL && SYNC_FORMS.every((f: string) => s.forms[f])
      && s.forms.PORDERS?.subforms && Object.keys(s.forms.PORDERS.subforms).some((n: string) => n.startsWith('DOCTODOLISTLOG'));
    if (ok) return s.forms;
  }
  const { text } = await priorityGet('$metadata');
  const forms: Record<string, unknown> = {};
  for (const f of SYNC_FORMS) forms[f] = describeFromMetadata(text, f) || { error: `form ${f} is not open for API (not in $metadata)` };
  await writeState({ prioritySchema: { at: Date.now(), forms } });
  return forms;
}

// ── jobs ──
const pool = async <T,>(items: T[], limit: number, fn: (x: T) => Promise<void>) => {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
};
const addLog = (job: any, line: string) => { job.log = [...(job.log || []), `${new Date().toLocaleTimeString('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', second: '2-digit' })} ${line}`].slice(-200); };
async function saveJob(job: any, extra: Record<string, unknown> = {}) {
  const { error } = await sb.from('sync_jobs').update({ steps: job.steps, log: job.log, plan: job.plan, updated_at: new Date().toISOString(), ...extra }).eq('id', job.id);
  if (error) throw error;
}

// what each trigger reads (core SYNC_PARTS); `parts` from the sync center override it
const LEGACY: Record<string, Record<string, unknown>> = {
  incremental: { items: true, customers: true, poOpen: true, sales: OVERLAP_DAYS, purch: OVERLAP_DAYS },
  full: { items: true, customers: true, poOpen: true, sales: 'full', purch: 'full' },
};
const WEEKLY_LABEL = 'סנכרון שבועי';
const PART_KEYS = ['stock', 'items', 'customers', 'newCustomers', 'poOpen', 'sales', 'purch', 'cancelled'];
const cleanParts = (p: any) => {
  const out: Record<string, unknown> = {};
  for (const k of PART_KEYS) {
    const v = p?.[k]; if (!v) continue;
    if (k === 'sales' || k === 'purch' || k === 'newCustomers') out[k] = v === 'full' ? 'full' : Math.min(Math.max(1, Math.round(Number(v)) || 3), 400);
    else out[k] = true;
  }
  return out;
};
const HEAVY = (p: Record<string, unknown>) => !!(p.items || p.customers || p.sales === 'full' || p.purch === 'full' || Number(p.sales) > 60 || Number(p.purch) > 60);

async function createJob({ parts, label, trigger, by, months: wantMonths }: { parts: Record<string, unknown>; label: string; trigger: string; by: string; months?: number }) {
  const { data: open } = await sb.from('sync_jobs').select('*').in('status', ['queued', 'running']).order('id').limit(1);
  if (open && open.length) return { job: open[0], existing: true };
  const st = await readState(['prioritySyncThrough', 'procPoDues', 'prioritySyncMonths', 'prioritySyncMonthsDone']);
  // how far back: the person's choice (24–60 months). More history than is stored → those invoices are read in full once.
  const months = syncMonthsOf(wantMonths ?? st.prioritySyncMonths);
  parts = { ...parts };
  if (months > syncMonthsOf(st.prioritySyncMonthsDone)) { if (parts.sales) parts.sales = 'full'; if (parts.purch) parts.purch = 'full'; }
  const { data: sets } = await sb.from('datasets').select('key,rows').in('key', ['procSalesLines', 'procPurchaseLines', 'procPoMeta']);
  const has: Record<string, boolean> = {};
  (sets || []).forEach((x: any) => { has[x.key] = (x.rows ?? 1) > 0; });
  const poFull = !!parts.purch && (!st.procPoDues || !has.procPoMeta);
  const { steps, since, sSince, pSince, gaps } = planParts({ parts, through: st.prioritySyncThrough || {}, has, months, poFull });
  if (!steps.length) throw new Error('לא נבחר מה לסנכרן');
  const full = (parts.sales && !since.salesLines) || (parts.purch && !since.purchaseLines);
  const job: any = { kind: full ? 'full' : 'incremental', trigger, requested_by: by, steps: steps.map((x: any) => ({ ...x, done: false, attempts: 0 })),
    plan: { since, sSince, pSince, months, parts, label, weekly: label === WEEKLY_LABEL }, log: [] };
  const sl = parts.sales ? (since.salesLines ? ` · חשבוניות מ-${since.salesLines}` : ` · חשבוניות מ-${sSince} (מלא)`) : '';
  addLog(job, `${label} — ${steps.length} חלקים${sl}`);
  if (gaps.salesLines || gaps.purchaseLines) addLog(job, `משלים ימים שלא סונכרנו — מ-${gaps.salesLines || gaps.purchaseLines}`);
  const { data, error } = await sb.from('sync_jobs').insert(job).select('*').single();
  if (error) throw error;
  return { job: data, existing: false };
}

// per part: when it last came in fully and how many rows it read (the sync center shows both)
async function updateStatus(job: any) {
  const st = (await readState(['prioritySyncStatus'])).prioritySyncStatus || {};
  const parts = { ...(st.parts || {}) };
  const by: Record<string, { ok: boolean; rows: number; failed: string }> = {};
  for (const x of job.steps) {
    const p = x.id === 'customers-new' ? 'newCustomers' : partOfStep(x.id);
    const cur = by[p] ||= { ok: true, rows: 0, failed: '' };
    cur.rows += x.rows || 0;
    if (!x.done) { cur.ok = false; cur.failed = cur.failed || x.failed || x.lastError || 'לא הושלם'; }
  }
  const now = new Date().toISOString();
  const pp = job.plan?.parts || {};
  const windowOf = (p: string) => p === 'sales' ? pp.sales : p === 'purch' ? pp.purch : p === 'newCustomers' ? pp.newCustomers : null;
  for (const [p, v] of Object.entries(by)) {
    parts[p] = { ...(parts[p] || {}), lastTry: now, lastRows: v.rows, ...(v.ok ? { at: now, rows: v.rows, window: windowOf(p) ?? null, error: null } : { error: v.failed }) };
    if (p === 'items' && v.ok) parts.stock = { ...(parts.stock || {}), at: now, error: null, viaItems: true };
  }
  const failedSteps = job.steps.filter((x: any) => !x.done);
  const rows = job.steps.reduce((n: number, x: any) => n + (x.rows || 0), 0);
  const out = { ...st, parts, lastJob: { id: job.id, at: now, label: job.plan?.label || '', ok: !failedSteps.length, failed: failedSteps.length, rows, trigger: job.trigger },
    ...(failedSteps.length ? {} : { lastOk: now }) };
  await writeState({ prioritySyncStatus: out });
  return out;
}

// ── problems are emailed: once when they start, once when they are fixed ──
const reasonOf = (msg: string) => QUOTA_ERR.test(msg) ? { kind: 'quota', text: 'נגמרה מכסת שורות הקריאה החודשית בפריוריטי.' }
  : AUTH_ERR.test(msg) ? { kind: 'auth', text: 'פריוריטי לא מקבל את הטוקן של האתר (ייתכן שפג תוקפו או שבוטל).' }
  : { kind: 'error', text: `שגיאה מפריוריטי: ${msg}` };
const heTime = (iso: string) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
async function syncProblemMail(subject: string, body: string) {
  const st = await readState(['alertsEnabled']);
  if (st.alertsEnabled === false) return null;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:14px;line-height:1.7">${body}<br><br><a href="${SITE_URL}">פתח את האתר ← "סנכרן מ-Priority" (מרכז הסנכרונים)</a></div>`;
  return await sendMail(subject, html).catch(() => null);
}
async function checkSyncHealth(job: any) {
  const cur = (await readState(['prioritySyncAlert'])).prioritySyncAlert || { open: false };
  const failed = job.steps.filter((x: any) => !x.done);
  if (failed.length) {
    const r = reasonOf(String(failed[0].failed || failed[0].lastError || ''));
    if (cur.open && cur.kind === r.kind) return; // already told
    let extra = `${failed.length} מתוך ${job.steps.length} חלקים נכשלו. מה שהצליח נשמר; מה שנכשל יושלם אוטומטית בסנכרון הבא שיצליח.`;
    if (r.kind === 'quota') {
      const q = await quotaInfo();
      extra = `לפי המונה באתר נקראו החודש ${q.used.toLocaleString()} שורות מתוך ${q.limit.toLocaleString()} (המונה סופר רק את מה שהאתר קורא — משתמשי API אחרים צורכים מאותה מכסה). הסנכרונים מושהים עד ${q.blocked?.until || 'תחילת החודש'}; אם הגדלתם את המכסה — "המשך סנכרונים" במרכז הסנכרונים.`;
    }
    await syncProblemMail('תקלה בסנכרון מ-Priority — הנתונים לא עודכנו', `<b>${r.text}</b><br>${extra}`);
    await writeState({ prioritySyncAlert: { open: true, kind: r.kind, text: r.text, since: cur.open ? cur.since : new Date().toISOString(), sentAt: new Date().toISOString() } });
  } else if (cur.open) {
    await syncProblemMail('הסנכרון מ-Priority חזר לעבוד', `הסנכרון האחרון (${job.plan?.label || ''}) הצליח — הנתונים מעודכנים. התקלה התחילה ב-${heTime(cur.since)}.`);
    await writeState({ prioritySyncAlert: { open: false, closedAt: new Date().toISOString(), last: { kind: cur.kind, text: cur.text, since: cur.since } } });
  }
}
// no good sync for 26 hours (the nightly job did not run / did not finish) — checked every morning
async function checkStale() {
  const st = await readState(['prioritySyncStatus', 'prioritySyncAlert']);
  const lastOk = st.prioritySyncStatus?.lastOk;
  if (!lastOk || Date.now() - Date.parse(lastOk) < 26 * 3600_000) return null;
  if (st.prioritySyncAlert?.open) return null;
  const hrs = Math.round((Date.now() - Date.parse(lastOk)) / 3600_000);
  const q = await quotaInfo();
  const why = q.blocked ? 'הסנכרונים מושהים כי נגמרה מכסת השורות החודשית בפריוריטי.' : 'הסנכרון הלילי לא רץ או לא הסתיים.';
  await syncProblemMail(`הנתונים מ-Priority לא עודכנו ${hrs} שעות`, `<b>${why}</b><br>הסנכרון התקין האחרון: ${heTime(lastOk)}.`);
  await writeState({ prioritySyncAlert: { open: true, kind: q.blocked ? 'quota' : 'stale', text: why, since: lastOk, sentAt: new Date().toISOString() } });
  return { stale: hrs };
}
// 80% of the month's quota: one email a month
async function checkQuotaWarn() {
  const q = await quotaInfo();
  if (q.pct < q.warnPct) return;
  const month = israelDay().slice(0, 7);
  if ((await readState(['priorityQuotaWarned'])).priorityQuotaWarned === month) return;
  await syncProblemMail(`נוצלו ${Math.round(q.pct)}% ממכסת השורות בפריוריטי החודש`,
    `נקראו החודש ${q.used.toLocaleString()} שורות מתוך ${q.limit.toLocaleString()}. מעל 95% האתר יבקש אישור לפני סנכרונים כבדים (סנכרון מלא, כרטיסי פריטים, לקוחות); הסנכרון הלילי ממשיך.`);
  await writeState({ priorityQuotaWarned: month });
}

async function tick() {
  const started = Date.now();
  const { data: claimed, error } = await sb.rpc('claim_sync_job', { p_lease: LEASE_S });
  if (error) throw error;
  const job: any = claimed && claimed[0];
  if (!job) return { idle: true };
  try {
    // Last step of a job, in its own run: status, health mail and the alerts check (the digest needs a fresh CPU
    // budget — the merge run already used much of it). The job stays 'running' for this one extra tick.
    if (job.plan?.merged) {
      // counted BEFORE the check: a run killed by the CPU limit can't record anything — after 2 tries, close the job
      const tries = (job.plan.alertTries || 0) + 1;
      job.plan = { ...job.plan, alertTries: tries };
      await saveJob(job);
      try { await updateStatus(job); } catch (e) { addLog(job, `סטטוס: ${(e as Error).message}`); }
      try { await checkSyncHealth(job); await checkQuotaWarn(); } catch { /* best-effort */ }
      // a light sync during the day doesn't need the shipment-alert check (it reads every stored dataset)
      const pp = job.plan?.parts || {};
      const wantAlerts = job.trigger === 'nightly' || pp.poOpen || pp.purch;
      let alerts: unknown = null;
      if (tries > 2) alerts = { error: 'בדיקת ההתראות לא הסתיימה פעמיים — דולגה' };
      else if (wantAlerts) { try { alerts = await runAlerts(`sync ${job.trigger}`); } catch (e) { alerts = { error: String((e as Error).message || e) }; } }
      if (job.trigger === 'nightly') { try { await staleShipmentsAlert(); } catch { /* best-effort */ } }
      const a: any = alerts;
      if (wantAlerts) addLog(job, a?.error ? `בדיקת התראות נכשלה: ${a.error}` : a?.sent ? `נשלחה התראה (${a.sent})` : 'אין התראות חדשות');
      await saveJob(job, { status: 'done', finished_at: new Date().toISOString(), lease_until: null, error: job.plan.hadFailures ? 'partial' : null });
      return { done: true, id: job.id, alerts };
    }
    let forms: any = null;
    let schemaRefreshed = false;
    let quotaHit = '';
    let authHit = '';
    const pending = job.steps.filter((s: any) => !s.done && !s.failed);
    const usage: Record<string, { rows: number; calls: number }> = {};
    if (pending.length) {
      forms = await loadSchema();
      await pool(pending, PARALLEL, async (step: any) => {
        if (Date.now() - started > STEP_BUDGET_MS || quotaHit || authHit) return;
        const ctr = { rows: 0, calls: 0 };
        const q = (form: string, opts: Record<string, string>) => query(form, opts, ctr);
        try {
          let payload;
          try { payload = await runStep(step, { forms, query: q }); }
          catch (e) {
            if (!(e instanceof MissingFieldError) || schemaRefreshed) throw e;
            schemaRefreshed = true; forms = await loadSchema(true);
            payload = await runStep(step, { forms, query: q });
          }
          await putStage(job.id, step.id, payload);
          step.done = true;
          if (payload?.skipped && !job.log.some((l: string) => l.includes(payload.skipped))) addLog(job, payload.skipped);
        } catch (e) {
          const msg = String((e as Error).message || e).slice(0, 300);
          step.attempts = (step.attempts || 0) + 1;
          step.lastError = msg;
          // the quota ran out: no retries (each would be refused) — the whole job stops
          if (QUOTA_ERR.test(msg)) { quotaHit = msg; step.failed = msg; }
          // Priority refused the login: no retries (each one counts towards locking the user) — the whole job stops
          else if (e instanceof AuthError) { authHit = msg; step.failed = msg; }
          else if (step.attempts >= MAX_ATTEMPTS) { step.failed = msg; addLog(job, `${step.id}: נכשל — ${msg}`); }
        } finally {
          step.rows = (step.rows || 0) + ctr.rows;
          const part = partOfStep(step.id);
          const u = usage[part] ||= { rows: 0, calls: 0 };
          u.rows += ctr.rows; u.calls += ctr.calls;
        }
      });
      const src = job.trigger === 'nightly' ? (job.plan?.weekly ? 'weekly' : 'nightly') : 'manual';
      for (const [part, u] of Object.entries(usage)) await addUsage(src, part, u.rows, u.calls).catch(() => {});
      if (authHit) {
        job.steps.forEach((s: any) => { if (!s.done && !s.failed) s.failed = authHit; });
        addLog(job, `פריוריטי סירב להתחברות (${authHit}) — הסנכרון נעצר בלי ניסיונות חוזרים, וכל הפניות לפריוריטי מושהות עד ${AUTH_PAUSE_H} שעות או עד חידוש במרכז הסנכרון. מה שכבר נקרא נשמר.`);
      }
      if (quotaHit) {
        job.steps.forEach((s: any) => { if (!s.done && !s.failed) s.failed = quotaHit; });
        addLog(job, 'נגמרה מכסת שורות הקריאה החודשית בפריוריטי — הסנכרון נעצר (בלי ניסיונות חוזרים). מה שכבר נקרא נשמר.');
        await writeState({ priorityQuotaBlocked: { at: new Date().toISOString(), until: firstOfNextMonth(), msg: quotaHit, jobId: job.id } });
      }
      const done = job.steps.filter((s: any) => s.done).length;
      const rowsNow = job.steps.reduce((n: number, s: any) => n + (s.rows || 0), 0);
      addLog(job, `התקדמות: ${done}/${job.steps.length} חלקים · ${rowsNow.toLocaleString()} שורות נקראו`);
      await saveJob(job);
    }
    const left = job.steps.filter((s: any) => !s.done && !s.failed).length;
    // Merge only with enough time left in this run; otherwise the next run does it.
    if (!left && Date.now() - started < 60_000) {
      addLog(job, 'ממזג את הנתונים…');
      const doneSteps = job.steps.filter((s: any) => s.done);
      const payloads: Record<string, unknown> = {};
      await pool(doneSteps, 8, async (s: any) => { payloads[s.id] = await getStage(job.id, s.id); });
      const failed: Record<string, string> = {};
      job.steps.filter((s: any) => s.failed).forEach((s: any) => { failed[s.id] = s.failed; });
      const ids: string[] = doneSteps.map((s: any) => s.id);
      const has = (pre: string) => ids.some(id => id === pre || id.startsWith(pre));
      const prevState = await readState(['procurementStock', 'procurementCost', 'procurementMinStock', 'procurementSupplier', 'procurementMOQ', 'procurementCurrency',
        'procurementNames', 'procurementCostHistory', 'procurementInvSlots', 'openOrders', 'procurementReceiptLog', 'procurementDraftQty', 'procFilesMeta', 'prioritySyncThrough']);
      // only the stored data this job changes is read back (a light job stays light)
      const prevSets: Record<string, unknown> = {};
      const setsNeeded = [...(has('sales:') || has('cancelled') ? ['procSalesLines'] : []), ...(has('purch:') ? ['procPurchaseLines'] : []),
        ...(has('po') ? ['procPoMeta'] : []), ...(has('items') || has('stock') ? ['stockHistory'] : []), ...(has('customers-new') ? ['priorityCustomers'] : [])];
      for (const k of setsNeeded) prevSets[k] = await readDataset(k);
      const res = finalizeSync({ prev: { appState: prevState, datasets: prevSets }, payloads, failed, since: job.plan.since, sSince: job.plan.sSince, pSince: job.plan.pSince, months: job.plan.months });
      if (!has('po')) delete res.datasets.procPoMeta; // PO dates are rewritten only when PO data came in
      for (const [k, v] of Object.entries(res.datasets)) await writeDataset(k, v);
      await writeState(res.appState);
      res.log.forEach((l: string) => addLog(job, l));
      const hadFailures = Object.keys(failed).length > 0;
      const rowsAll = job.steps.reduce((n: number, s: any) => n + (s.rows || 0), 0);
      addLog(job, hadFailures ? `הסתיים עם ${Object.keys(failed).length} חלקים שנכשלו — מה שנכשל לא עודכן` : `הסתיים בהצלחה (${Math.round((Date.now() - new Date(job.started_at).getTime()) / 1000)} שנ׳ · ${rowsAll.toLocaleString()} שורות)`);
      if (!hadFailures && (await readState(['priorityQuotaBlocked'])).priorityQuotaBlocked) await writeState({ priorityQuotaBlocked: null });
      await clearStage(job.id, job.steps.map((s: any) => s.id)).catch(() => {});
      // the data is saved; status / health mail / alerts run in the next tick (see the top of tick())
      job.plan = { ...(job.plan || {}), merged: true, hadFailures };
      await saveJob(job, { lease_until: null });
      return { merged: true, id: job.id };
    }
    await saveJob(job, { lease_until: null });
    return { progress: true, id: job.id, left };
  } catch (e) {
    addLog(job, `שגיאה: ${(e as Error).message || e}`);
    // a job that keeps failing as a whole is closed so it does not block the next one
    const fails = (job.plan?.tickFailures || 0) + 1;
    job.plan = { ...(job.plan || {}), tickFailures: fails };
    await saveJob(job, fails >= 5 ? { status: 'error', error: String((e as Error).message || e), finished_at: new Date().toISOString(), lease_until: null } : { lease_until: null }).catch(() => {});
    throw e;
  }
}

// ── weekly summary email (Resend) ──
const SITE_URL = 'https://orrg1.github.io/Doron-Gates-Sells/';
async function digestData() {
  const app = await readState(['procurementStock', 'procurementSupplier', 'procurementCost', 'procurementCurrency', 'exchangeRates', 'openOrders', 'procShipSupplierMap',
    'procOutlierDecisions', 'procurementLeadTime', 'procLeadAddTransit', 'excludeCurrentMonth', 'procSkipStockoutMonths', 'procurementMinStock', 'procurementCostHistory',
    'procurementMOQ', 'procurementNames', 'prioritySyncAt', 'procAvgWindow', 'procMonthsToStock', 'procDefaultLeadTime', 'procOrderBlock', 'procShipPoLinks', 'procShipReceived', 'procShipDelivery', 'procShipExtraSups', 'procUsageMarks', 'procSubstitutes', 'procAlertSnooze', 'procOwnMadeAlertDays', 'procPackSize', 'whGadish', 'whGadishDays', 'procShipManual', 'procPoExclude', 'procBom', 'procSupInfo', 'procPayTerms', 'custCreditLimits', 'custDebtNotes', 'custPayLog', 'custPolicy', 'custWatch']);
  const sets: Record<string, unknown> = {};
  for (const k of ['procSalesLines', 'procPurchaseLines', 'procShipments', 'stockHistory', 'procPoMeta', 'procItemsExtra', 'dashboardSalesData', 'custDebts']) sets[k] = await readDataset(k);
  // The email looks back at most ~2 years (12-month averages, a year-ago week, the trend year) — older invoice
  // lines only cost CPU here (the server has a hard CPU budget per run).
  const cut = new Date(Date.now() - 800 * 86400000).toISOString().slice(0, 10);
  if (Array.isArray(sets.procSalesLines)) sets.procSalesLines = (sets.procSalesLines as any[]).filter((l: any) => l.d >= cut);
  return buildDigest({ app, sets });
}
async function sendMail(subject: string, html: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) throw new Error('RESEND_API_KEY secret is not set on the server');
  const to = (Deno.env.get('DIGEST_TO') || 'or@doron-gates.com').split(',').map(x => x.trim()).filter(Boolean);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: Deno.env.get('DIGEST_FROM') || 'BizData <onboarding@resend.dev>', to, subject, html }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out?.message || `Resend HTTP ${res.status}`);
  return { id: out?.id || null, to };
}
async function sendDigest(by: string) {
  const d = await digestData();
  const html = renderDigestHtml(d, { siteUrl: SITE_URL });
  const subject = `סיכום שבועי — ${d.toOrderNow} מוצרים להזמין${d.latePOLines ? ` · ${d.latePOLines} שורות באיחור` : ''}`;
  const m = await sendMail(subject, html);
  await writeState({ digestSentAt: { at: new Date().toISOString(), by, id: m.id, to: m.to } });
  return { sent: true, id: m.id, to: m.to };
}
// ── kits and supplier terms (read only, weekly): Priority's bill of materials for kits (TYPE P items) and,
// per supplier, the payment terms, the minimum quantity per item and the supplier's own part number ──
async function pullBomAndSuppliers(source = 'weekly') {
  const ctr = { rows: 0, calls: 0 };
  try {
    const kitsRaw = await query('LOGPART', { select: 'PARTNAME,PARTDES,STATDES', filter: "TYPE eq 'P'", expand: 'PARTARC_SUBFORM($select=SONNAME,SONDES,SONQUANT,COEF,SCRAP,INFOONLY)' }, ctr);
    const kits: Record<string, unknown[]> = {};
    for (const k of kitsRaw) {
      const parts = (k.PARTARC_SUBFORM || []).filter((c: any) => c.SONNAME && c.INFOONLY !== 'Y')
        .map((c: any) => ({ k: String(c.SONNAME).trim(), n: c.SONDES || '', q: Number(c.COEF) > 0 ? Number(c.COEF) : Number(c.SONQUANT) || 0, scrap: Number(c.SCRAP) || 0 }))
        .filter((c: any) => c.q > 0);
      if (parts.length) kits[String(k.PARTNAME).trim()] = parts;
    }
    const sups = await query('SUPPLIERS', { select: 'SUPNAME,SUPDES,PAYDES,MINPURQUANT', expand: 'SUPPART_SUBFORM($select=PARTNAME,SUPPARTNAME,MINQUANT,NOTVALID)' }, ctr);
    const bySup: Record<string, unknown> = {}, moq: Record<string, number> = {}, supPart: Record<string, Record<string, string>> = {};
    for (const x of sups) {
      const name = String(x.SUPDES || x.SUPNAME || '').trim(); if (!name) continue;
      if (x.PAYDES || x.MINPURQUANT) bySup[name] = { code: x.SUPNAME, pay: x.PAYDES || '', minPur: Number(x.MINPURQUANT) || 0 };
      for (const l of (x.SUPPART_SUBFORM || [])) {
        if (l.NOTVALID === 'Y' || !l.PARTNAME) continue;
        const k = String(l.PARTNAME).trim();
        if (Number(l.MINQUANT) > 0) moq[k] = Math.max(moq[k] || 0, Number(l.MINQUANT));
        if (l.SUPPARTNAME && String(l.SUPPARTNAME).trim() !== k) (supPart[name] ||= {})[k] = String(l.SUPPARTNAME).trim();
      }
    }
    const at = new Date().toISOString();
    await writeState({ procBom: { at, kits }, procSupInfo: { at, bySup, moq, supPart } });
    return { kits: Object.keys(kits).length, suppliers: Object.keys(bySup).length, moq: Object.keys(moq).length, supParts: Object.values(supPart).reduce((n, m) => n + Object.keys(m).length, 0), rows: ctr.rows };
  } finally { await addUsage(source, 'bom', ctr.rows, ctr.calls).catch(() => {}); }
}

// ── customer debts (read only): Priority's "אובליגו לקוחות" (OBLIGO) ──
// Every night only the balances are read (one row per customer that owes something); the open invoices are read
// again only for customers whose balance moved. A customer who is gone from the list paid up — dropped, no read.
// The weekly sync (and "full") reads everything, to catch anything missed.
const DEBT_ITEMS = 'OBLIGO_FNCITEMS_SUBFORM($select=IVNUM,BALDATE,FNCDATE,SUM1,DETAILS)';
const DEBT_SUM = 'CUSTNAME,CUSTDES,ACC_DEBIT,ORD_DEBIT,DOC_DEBIT'; // + open orders / delivery notes not invoiced yet (same rows)
const sumOf = (x: any) => ({ n: x.CUSTDES || '', bal: Number(x.ACC_DEBIT) || 0, ord: Number(x.ORD_DEBIT) || 0, doc: Number(x.DOC_DEBIT) || 0 });
const debtItemsOf = (x: any) => (x.OBLIGO_FNCITEMS_SUBFORM || []).map((it: any) => ({ iv: it.IVNUM || '', d: String(it.BALDATE || '').slice(0, 10), due: String(it.FNCDATE || '').slice(0, 10), s: Number(it.SUM1) || 0, t: it.DETAILS || '' }));
async function pullDebts({ full = false, source = 'nightly' }: { full?: boolean; source?: string } = {}) {
  const ctr = { rows: 0, calls: 0 };
  try {
    const prev = (await readDataset('custDebts')) || null;
    const prevCust: Record<string, any> = prev?.customers || {};
    const doFull = full || !prev;
    const customers: Record<string, any> = {};
    const refreshedIds: string[] = [];
    let read = 0;
    if (doFull) {
      const rows = await query('OBLIGO', { select: DEBT_SUM, filter: 'ACC_DEBIT ne 0', expand: DEBT_ITEMS }, ctr);
      for (const x of rows) { const id = String(x.CUSTNAME).trim(); customers[id] = { ...sumOf(x), items: debtItemsOf(x) }; refreshedIds.push(id); }
      read = rows.length;
    } else {
      const sum = await query('OBLIGO', { select: DEBT_SUM, filter: 'ACC_DEBIT ne 0' }, ctr);
      const summary = sum.map((x: any) => ({ id: String(x.CUSTNAME).trim(), ...sumOf(x) }));
      const { changed } = debtChanges(prevCust, summary);
      const fresh: Record<string, any[]> = {};
      for (let i = 0; i < changed.length; i += 15) {
        const ids = changed.slice(i, i + 15);
        const filter = ids.map(id => `CUSTNAME eq '${id.replace(/'/g, "''")}'`).join(' or ');
        const rows = await query('OBLIGO', { select: 'CUSTNAME', filter, expand: DEBT_ITEMS }, ctr);
        for (const x of rows) { const id = String(x.CUSTNAME).trim(); fresh[id] = debtItemsOf(x); refreshedIds.push(id); }
      }
      for (const c of summary) { const { id, ...rest } = c; customers[id] = { ...rest, items: fresh[id] ?? prevCust[id]?.items ?? [] }; }
      read = changed.length;
    }
    // learning how each customer pays: invoices open last time and gone now were paid today
    // (customers who paid up completely are gone from the list — all their open invoices count as paid)
    if (prev) {
      const today = israelDay();
      const log = (await readState(['custPayLog'])).custPayLog || {};
      let added = 0;
      const learn = (id: string, nowItems: any[]) => { const p = paidSince(prevCust[id]?.items || [], nowItems, today); if (p.length) { log[id] = [...(log[id] || []), ...p].slice(-24); added += p.length; } };
      refreshedIds.forEach(id => { if (prevCust[id]) learn(id, customers[id]?.items || []); });
      Object.keys(prevCust).filter(id => !customers[id]).forEach(id => learn(id, []));
      if (added) await writeState({ custPayLog: log });
    }
    const at = new Date().toISOString();
    const out = { at, fullAt: doFull ? at : (prev?.fullAt || null), customers };
    await writeDataset('custDebts', out);
    // a daily total, for the trend on the debts page
    const hist = ((await readState(['custDebtsHistory'])).custDebtsHistory || []).filter((h: any) => h.d !== israelDay());
    const total = Object.values(customers).reduce((a: number, c: any) => a + (Number(c.bal) || 0), 0);
    await writeState({ custDebtsHistory: [...hist, { d: israelDay(), total: Math.round(total), n: Object.keys(customers).length }].slice(-400) });
    return { full: doFull, customers: Object.keys(customers).length, refreshed: read, rows: ctr.rows };
  } finally { await addUsage(source, 'debts', ctr.rows, ctr.calls).catch(() => {}); }
}

// ── forecast accuracy: once a month, what the plan expects each product to sell this month ──
// Compared later with what was really sold (the procurement page shows the accuracy).
async function snapshotForecast(d: any) {
  const month = israelDay().slice(0, 7);
  const st = await readState(['procForecastLog']);
  const log = st.procForecastLog || {};
  if (log[month]) return null;
  const items: Record<string, number[]> = {};
  for (const p of (d.forecastSource || [])) items[p.k] = [p.plan, p.fc];
  if (!Object.keys(items).length) return null;
  const keep = Object.keys(log).sort().slice(-14);
  const next: Record<string, unknown> = {}; keep.forEach(k => { next[k] = log[k]; });
  next[month] = { at: new Date().toISOString(), items };
  await writeState({ procForecastLog: next });
  return { month, items: Object.keys(items).length };
}

// ── the forwarder's daily file, sent by the mailbox script ──
const SHIP_SENDER = /@united-il\.com\b/i;
async function ingestShipments(body: any) {
  if (!SHIP_SENDER.test(String(body.from || ''))) return { status: 403, out: { error: 'sender not allowed' } };
  if (!body.data) return { status: 400, out: { error: 'no file' } };
  const bytes = Uint8Array.from(atob(String(body.data)), c => c.charCodeAt(0));
  const mod: any = await import('npm:xlsx@0.18.5'); // loaded only here — keeps every other call light
  const XLSX = mod.read ? mod : mod.default;
  const wb = XLSX.read(bytes, { type: 'array', cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
  const parsed = parseShipments(rows);
  if (!parsed) return { status: 422, out: { error: 'not a shipments file (no Supplier Name / Arrival Date columns)', skip: true } };
  const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10); // Israel's date (close enough for a daily file)
  const prev = (await readDataset('procShipments')) || [];
  const m = mergeShipmentFile(Array.isArray(prev) ? prev : [], parsed, today);
  await writeDataset('procShipments', m.merged);
  const st = await readState(['procFilesMeta']);
  const meta = { ...(st.procFilesMeta || {}) };
  meta.shipments = { name: String(body.name || 'קובץ משלוחים מהמייל'), rows: m.merged.length, at: Date.now(), via: 'mail', mailDate: body.date || null };
  await writeState({ procFilesMeta: meta, shipMailLast: { at: new Date().toISOString(), name: body.name || '', fresh: m.fresh, changed: m.changed, kept: m.kept } });
  let alerts: unknown = null;
  if (m.delayed) { try { alerts = await runAlerts('shipments mail'); } catch (e) { alerts = { error: String((e as Error).message || e) }; } }
  return { status: 200, out: { ok: true, fresh: m.fresh, changed: m.changed, kept: m.kept, alerts } };
}
// Every run of the mailbox script reports what it saw (even when there was nothing new).
async function mailCheckPing(body: any) {
  const files = Array.isArray(body.files) ? body.files.slice(0, 20).map((f: any) => ({ name: String(f.name || '').slice(0, 120), date: f.date || null, code: Number(f.code) || 0, note: String(f.note || '').slice(0, 160) })) : [];
  const check = { at: new Date().toISOString(), found: Number(body.found) || 0, newMsgs: Number(body.newMsgs) || 0, files, version: String(body.version || '') };
  await writeState({ shipMailCheck: check });
  return { ok: true };
}
// Once a day (after the nightly sync): tell the person what is wrong with the forwarder file, specifically.
async function staleShipmentsAlert() {
  const st = await readState(['shipMailLast', 'shipMailCheck', 'shipStaleAlertAt']);
  if (!st.shipMailLast?.at && !st.shipMailCheck?.at) return null; // the mailbox script was never set up
  if (st.shipStaleAlertAt && Date.now() - Date.parse(st.shipStaleAlertAt) < 22 * 3600_000) return null;
  const fmt = (iso: string) => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fileAge = st.shipMailLast?.at ? Date.now() - Date.parse(st.shipMailLast.at) : Infinity;
  const check = st.shipMailCheck;
  let subject = '', text = '';
  if (check?.at && Date.now() - Date.parse(check.at) > 3 * 3600_000) {
    subject = 'התראה: הסקריפט במייל הפסיק לבדוק את קבצי המשלח';
    text = `הבדיקה האחרונה של תיבת המייל הייתה ב-${fmt(check.at)}. כנראה שהטריגר בסקריפט נמחק או שההרשאה של Google בוטלה — פותחים את הסקריפט ב-script.google.com ומריצים פעם אחת את install.`;
  } else if (!check?.at && fileAge > 2 * 86400000) {
    subject = 'התראה: הסקריפט במייל לא מדווח';
    text = 'הסקריפט שבתיבת המייל לא מדווח שהוא רץ. פותחים אותו ב-script.google.com, מדביקים את הגרסה העדכנית ומריצים פעם אחת את install.';
  } else if (fileAge > 2 * 86400000) {
    const days = Math.floor(fileAge / 86400000);
    const bad = (check?.files || []).filter((f: any) => f.code !== 200);
    subject = `התראה: לא נקלט קובץ משלוחים חדש ${days} ימים`;
    text = check?.found
      ? `הסקריפט רץ (בדיקה אחרונה ${fmt(check.at)}) ומצא ${check.found} מיילים מהמשלח, אבל לא נקלט קובץ חדש. ${bad.length ? 'מה קרה עם הקבצים: ' + bad.map((f: any) => `${f.name} — ${f.note || f.code}`).join(' · ') : 'במיילים האחרונים לא היה קובץ Excel מצורף.'}`
      : `הסקריפט רץ (בדיקה אחרונה ${fmt(check.at)}) ולא מצא מיילים מ-info@united-il.com ב-5 הימים האחרונים. אם המשלח שולח מכתובת אחרת — צריך לעדכן את הסקריפט.`;
  } else return null;
  await sendMail(subject, `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">${text}<br><br>אפשר תמיד להעלות את הקובץ ידנית באתר: <a href="${SITE_URL}">${SITE_URL}</a></div>`);
  await writeState({ shipStaleAlertAt: new Date().toISOString() });
  return { subject };
}

// Morning reminder: all A/B products still to order, every morning until handled.
async function sendMorning(by: string, force = false) {
  const st = await readState(['alertsEnabled', 'alertsMorning', 'procOwnMadeAlertDays']);
  if (st.alertsEnabled === false && !force) return { skipped: 'alerts are off' };
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  if (!force && st.alertsMorning?.lastSent === today) return { skipped: 'already sent today' };
  const d: any = await digestData();
  try { await snapshotForecast(d); } catch { /* best-effort */ }
  const snooze = ((await readState(['procAlertSnooze'])).procAlertSnooze) || {};
  const todayDone = ((await readState(['todayDone'])).todayDone) || {};
  const m = pickMorningAlerts(d, st.alertsMorning || {}, snooze, { ownMadeDays: Number(st.procOwnMadeAlertDays) || 14, todayDone });
  let sent: unknown = null;
  // second warehouse: what to bring from גדיש (also kept for people who see only the warehouses screen)
  const gadish: any[] = d.gadishBring || [];
  await writeState({ whGadishBring: { at: new Date().toISOString(), items: gadish } });
  const late: any[] = m.lateShips || [];
  const tasks: any[] = m.tasks || [];
  const status = await systemStatus();
  const holdN = tasks.filter((t: any) => t.kind === 'hold').length, collectN = tasks.filter((t: any) => t.kind === 'collect').length;
  if (m.current.length || m.resolved.length || gadish.length || late.length || tasks.length) {
    const newCount = m.current.filter((x: any) => x.isNew).length;
    const parts = [m.buy.length ? `${m.buy.length} מוצרים להזמין מ-${m.bySupplier.length} ספקים` : '', m.make.length ? `${m.make.length} לייצור` : '', gadish.length ? `${gadish.length} להביא מגדיש` : '', late.length ? `${late.length} משלוחים שעבר מועדם` : '', holdN ? `${holdN} לבדוק לפני משלוח` : '', collectN ? `${collectN} לגבות` : ''].filter(Boolean);
    const subject = m.current.length || gadish.length || late.length || tasks.length
      ? `תזכורת בוקר: ${parts.join(' · ') || `${tasks.length} משימות להיום`}${newCount ? ` (${newCount} חדשים)` : ''}`
      : `תזכורת בוקר: כל המוצרים טופלו (${m.resolved.length})`;
    sent = await sendMail(subject, renderMorningHtml(m, [], { siteUrl: SITE_URL, gadish, status }));
  } else if (status.warn.length) {
    sent = await sendMail(`מצב המערכת: ${status.warn[0]}`, renderMorningHtml(m, [], { siteUrl: SITE_URL, gadish, status }));
  }
  await writeState({ alertsMorning: { ...m.nextState, lastSent: today, lastAt: new Date().toISOString(), by, count: m.current.length } });
  return { sent: !!sent, current: m.current.length, buy: m.buy.length, suppliers: m.bySupplier.length, make: m.make.length, resolved: m.resolved.length, snoozed: m.snoozedCount };
}

// one line about the system's health for the morning email (+ warnings that are worth an email on their own)
async function systemStatus() {
  const st = await readState(['prioritySyncStatus', 'priorityApiExpiry', 'priorityAuthBlocked']);
  const lastOk = st.prioritySyncStatus?.lastOk || null;
  let quotaPct: number | null = null; try { quotaPct = (await quotaInfo()).pct; } catch { /* leave empty */ }
  let expiryDays: number | null = null;
  const exp = st.priorityApiExpiry?.date;
  if (exp && /^\d{4}-\d{2}-\d{2}$/.test(exp)) expiryDays = Math.round((Date.parse(exp + 'T00:00:00Z') - Date.parse(israelDay() + 'T00:00:00Z')) / 86400000);
  const warn: string[] = [];
  if (st.priorityAuthBlocked?.until && Date.parse(st.priorityAuthBlocked.until) > Date.now()) warn.push('פריוריטי סירב להתחברות — הסנכרונים מושהים. לבדוק את משתמש ה-API ולחדש במרכז הסנכרון.');
  if (expiryDays != null && expiryDays <= 14) warn.push(expiryDays < 0 ? `תוקף משתמש ה-API בפריוריטי פג לפני ${-expiryDays} ימים` : `תוקף משתמש ה-API בפריוריטי נגמר בעוד ${expiryDays} ימים — להאריך בפריוריטי ולעדכן את התאריך במרכז הסנכרון`);
  if (lastOk && Date.now() - Date.parse(lastOk) > 36 * 3600_000) warn.push('לא היה סנכרון מוצלח יותר מיום וחצי');
  if (quotaPct != null && quotaPct >= 80) warn.push(`נוצלו ${Math.round(quotaPct)}% ממכסת פריוריטי החודשית`);
  return { lastOk, quotaPct, expiryDays, warn };
}

// nightly copy of what people typed by hand (settings, notes, the year count) — kept 30 days in storage
const BACKUP_TABLES = ['app_state', 'count_sessions', 'count_items', 'count_book', 'count_entries', 'allowed_users'];
async function backupManual() {
  const out: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(t).select('*').range(from, from + 999);
      if (error) throw new Error(`${t}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  const day = israelDay();
  const body = await gzip(JSON.stringify({ at: new Date().toISOString(), tables: out }));
  const { error } = await sb.storage.from('datasets').upload(`backups/${day}.json.gz`, body, { upsert: true, contentType: 'application/gzip' });
  if (error) throw new Error(error.message);
  const { data: list } = await sb.storage.from('datasets').list('backups', { limit: 200 });
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const old = (list || []).map((f: any) => f.name).filter((n: string) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n) && n.slice(0, 10) < cutoff);
  if (old.length) await sb.storage.from('datasets').remove(old.map((n: string) => `backups/${n}`));
  const counts = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]));
  await writeState({ backupLast: { at: new Date().toISOString(), day, bytes: body.length, counts, removed: old.length } });
  return { day, bytes: body.length, counts, removed: old.length };
}

// Instant alerts: only what is NEW since the last check is emailed. The very first run only records
// what is already known (otherwise the first email would list every item that is short today).
async function runAlerts(by: string) {
  const st = await readState(['alertsEnabled', 'alertsSent', 'alertsBaselineAt']);
  if (st.alertsEnabled === false) return { skipped: 'alerts are off' };
  const d = await digestData();
  const nowIso = new Date().toISOString();
  const sent: Record<string, string> = st.alertsSent || {};
  // products to order are in the morning reminder now (every day until handled) — instant alerts: delayed shipments
  const all = pickAlerts(d, sent);
  const a = { stock: [] as any[], ships: all.ships, keys: all.keys.filter((k: string) => k.startsWith('ship:')) };
  const keep: Record<string, string> = {};
  Object.entries(sent).forEach(([k, v]) => { if (Date.now() - Date.parse(v) < 60 * 86400000) keep[k] = v; });
  a.keys.forEach((k: string) => { keep[k] = nowIso; });
  if (!st.alertsBaselineAt) {
    await writeState({ alertsSent: keep, alertsBaselineAt: nowIso, alertsLast: { at: nowIso, by, baseline: a.keys.length } });
    return { baseline: true, known: a.keys.length };
  }
  if (!a.keys.length) { await writeState({ alertsLast: { at: nowIso, by, sent: 0 } }); return { sent: 0 }; }
  const parts = [a.stock.length ? `${a.stock.length} מוצרים עומדים להיגמר` : '', a.ships.length ? `${a.ships.length} משלוחים נדחו` : ''].filter(Boolean);
  const m = await sendMail(`התראה: ${parts.join(' · ')}`, renderAlertsHtml(a, { siteUrl: SITE_URL }));
  await writeState({ alertsSent: keep, alertsLast: { at: nowIso, by, sent: a.keys.length, stock: a.stock.length, ships: a.ships.length, id: m.id } });
  return { sent: a.keys.length, stock: a.stock.length, ships: a.ships.length, to: m.to };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
  const action = body.action || 'tick';

  // caller: scheduler (secret) or a signed-in allowed user
  let caller = '';
  const secret = req.headers.get('x-sync-secret');
  const ingest = req.headers.get('x-ingest-token');
  if (ingest) {
    const want = Deno.env.get('SHIP_INGEST_TOKEN') || '';
    if (!want || ingest !== want || (action !== 'shipments-file' && action !== 'shipments-ping')) return json({ error: 'bad token' }, 403);
    try {
      if (action === 'shipments-ping') return json(await mailCheckPing(body));
      const r = await ingestShipments(body); return json(r.out, r.status);
    }
    catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
  }
  if (secret) {
    const { data: s } = await sb.rpc('get_sync_secret');
    if (!s || s !== secret) return json({ error: 'bad secret' }, 403);
    caller = 'scheduler';
  } else {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    const email = (u?.user?.email || '').toLowerCase();
    if (!email) return json({ error: 'not signed in' }, 401);
    const { data: allowed } = await sb.from('allowed_users').select('email,role,areas').eq('email', email).maybeSingle();
    if (!allowed) return json({ error: 'user not allowed' }, 403);
    if (allowed.role !== 'admin' && Array.isArray(allowed.areas) && allowed.areas.length) return json({ error: 'no access' }, 403); // limited users: their screens only
    caller = email;
  }
  if (!PAT) return json({ error: 'PRIORITY_PAT secret is not set on the server' }, 500);

  try {
    if (action === 'start') {
      if (caller === 'scheduler') return json({ error: 'not allowed' }, 403);
      const parts = body.parts ? cleanParts(body.parts) : LEGACY[body.kind === 'full' ? 'full' : 'incremental'];
      if (!Object.keys(parts).length) return json({ error: 'לא נבחר מה לסנכרן' }, 400);
      // the quota: paused (ran out) or nearly used up → the sync center asks the person first (force)
      const ab = await authBlocked();
      if (ab && !body.force) return json({ needForce: 'auth', authBlocked: ab });
      if (ab && body.force) { await writeState({ priorityAuthBlocked: null }); authBlockCache = null; }
      if (!body.force) {
        const q = await quotaInfo();
        if (q.blocked) return json({ needForce: 'blocked', ...q });
        if (q.pct >= 95 && HEAVY(parts)) return json({ needForce: 'near', ...q });
      }
      const label = String(body.label || (body.kind === 'full' ? 'סנכרון מלא' : 'סנכרון ידני')).slice(0, 60);
      const r = await createJob({ parts, label, trigger: 'manual', by: caller, months: body.months != null ? Number(body.months) : undefined });
      return json({ id: r.job.id, existing: r.existing });
    }
    // read-only lookup: which forms are open to the API (names only) — for finding a form by its name
    if (action === 'meta-search') {
      const { text } = await priorityGet('$metadata');
      const all = [...text.matchAll(/<EntitySet\s+Name="([^"]+)"/g)].map(m => m[1]);
      let re: RegExp; try { re = new RegExp(String(body.q || '.'), 'i'); } catch { return json({ error: 'bad pattern' }, 400); }
      return json({ total: all.length, match: all.filter(n => re.test(n)) });
    }
    if (action === 'auth-clear') {
      if (caller === 'scheduler') return json({ error: 'not allowed' }, 403);
      await writeState({ priorityAuthBlocked: null });
      return json({ ok: true });
    }
    if (action === 'quota-clear') {
      if (caller === 'scheduler') return json({ error: 'not allowed' }, 403);
      await writeState({ priorityQuotaBlocked: null });
      return json({ ok: true });
    }
    if (action === 'backup') return json(await backupManual());
    if (action === 'set-api-expiry') {
      if (caller === 'scheduler') return json({ error: 'not allowed' }, 403);
      const d = body.date ? String(body.date) : '';
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return json({ error: 'bad date' }, 400);
      await writeState({ priorityApiExpiry: d ? { date: d, by: caller, at: new Date().toISOString() } : null });
      return json({ ok: true });
    }
    if (action === 'nightly') {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false }).format(new Date()));
      if (hour !== 22 && !body.force) return json({ skipped: `not 22:00 in Israel (now ${hour}:00)` });
      const { data: recent } = await sb.from('sync_jobs').select('id').eq('trigger', 'nightly').gte('created_at', new Date(Date.now() - 3 * 3600_000).toISOString()).limit(1);
      if (recent && recent.length) return json({ skipped: 'nightly job already created' });
      // today's Bank of Israel rates (best-effort; the last good rates stay if it fails)
      try { await refreshRates(); } catch { /* keeps the previous rates */ }
      try { await backupManual(); } catch (e) { await writeState({ backupLast: { at: new Date().toISOString(), error: String((e as Error)?.message || e).slice(0, 200) } }).catch(() => {}); }
      if (await authBlocked()) { try { await checkStale(); } catch { /* best-effort */ } return json({ skipped: 'Priority login refused — paused (breaker)' }); }
      const q = await quotaInfo();
      // quota ran out this month: nothing is read until the 1st (or until the person resumes in the sync center)
      if (q.blocked) { try { await checkStale(); } catch { /* best-effort */ } return json({ skipped: `quota paused until ${q.blocked.until}` }); }
      // Saturday night (מוצאי שבת): the weekly sync — unless the quota is nearly used up
      const wd = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', weekday: 'short' }).format(new Date());
      const weekly = (wd === 'Sat' || body.weekly) && q.pct < 95;
      // the first weekly sync of the month also drops invoices cancelled after they were pulled
      const dom = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: 'numeric' }).format(new Date()));
      const monthly = weekly && dom <= 7;
      if (weekly) { try { await pullBomAndSuppliers('weekly'); } catch { /* best-effort; the last copy stays */ } }
      try { await pullDebts({ full: weekly, source: weekly ? 'weekly' : 'nightly' }); } catch { /* best-effort; the last copy stays */ }
      const r = await createJob({ parts: monthly ? MONTHLY_PARTS : weekly ? WEEKLY_PARTS : NIGHTLY_PARTS, label: weekly ? WEEKLY_LABEL : 'סנכרון לילי', trigger: 'nightly', by: 'scheduler' });
      return json({ id: r.job.id, existing: r.existing, tick: await tick() });
    }
    if (action === 'tick') return json(await tick());
    if (action === 'rates') return json(await refreshRates());
    if (action === 'debts') {
      if (!body.force) { const q = await quotaInfo(); if (q.blocked) return json({ error: 'מכסת השורות בפריוריטי נגמרה החודש — הסנכרונים מושהים' }, 409); }
      return json(await pullDebts({ full: !!body.full, source: caller === 'scheduler' ? 'nightly' : 'manual' }));
    }
    // the customer card, on demand (read only, a few rows): contact people; files attached to an invoice
    if (action === 'cust-contacts') {
      const cid = String(body.cid || ''); if (!/^[\w-]{1,20}$/.test(cid)) return json({ error: 'bad customer' }, 400);
      const ctr = { rows: 0, calls: 0 };
      try {
        const rows = await query('CUSTOMERS', { select: 'CUSTNAME,PHONE,EMAIL,FAX,ADDRESS,STATEA', filter: `CUSTNAME eq '${cid}'`, expand: 'CUSTPERSONNEL_SUBFORM' }, ctr);
        const r: any = rows[0]; if (!r) return json({ error: 'not found' }, 404);
        const pick = (o: any, ks: string[]) => { for (const k of ks) if (o[k]) return String(o[k]); return ''; };
        const people = (r.CUSTPERSONNEL_SUBFORM || []).filter((p: any) => p.INACTIVE !== 'Y' && p.INACTIVEFLAG !== 'Y')
          .map((p: any) => ({ name: pick(p, ['NAME', 'FIRSTNAME']), last: pick(p, ['LASTNAME']), role: pick(p, ['POSITIONDES', 'POSITION', 'TITLE']), phone: pick(p, ['PHONENUM', 'PHONE']), cell: pick(p, ['CELLPHONE', 'MOBILEPHONE']), email: pick(p, ['EMAIL']) }))
          .filter((p: any) => p.name || p.phone || p.cell || p.email);
        return json({ at: new Date().toISOString(), phone: r.PHONE || '', email: r.EMAIL || '', fax: r.FAX || '', address: [r.ADDRESS, r.STATEA].filter(Boolean).join(', '), people });
      } finally { await addUsage('manual', 'card', ctr.rows, ctr.calls).catch(() => {}); }
    }
    if (action === 'invoice-files') {
      const iv = String(body.iv || ''); if (!/^[\w-]{1,30}$/.test(iv)) return json({ error: 'bad invoice' }, 400);
      const ctr = { rows: 0, calls: 0 };
      try {
        for (const form of ['AINVOICES', 'CINVOICES', 'EINVOICES']) {
          let rows: any[] = [];
          try { rows = await query(form, { select: 'IVNUM', filter: `IVNUM eq '${iv}'`, expand: 'EXTFILES_SUBFORM' }, ctr); } catch { continue; }
          if (rows[0]) return json({ form, files: (rows[0].EXTFILES_SUBFORM || []).map((f: any) => ({ name: f.EXTFILEDES || '', path: f.EXTFILENAME || '', date: String(f.CURDATE || '').slice(0, 10) })) });
        }
        return json({ form: null, files: [] });
      } finally { await addUsage('manual', 'card', ctr.rows, ctr.calls).catch(() => {}); }
    }
    if (action === 'bom') return json(await pullBomAndSuppliers(caller === 'scheduler' ? 'weekly' : 'manual'));
    if (action === 'forecast-snapshot') { const d: any = await digestData(); return json((await snapshotForecast(d)) || { skipped: 'already saved this month' }); }
    // the year-end count: Priority's count documents (ספירות מלאי, DOCUMENTS_C) — read only
    if (action === 'count-docs' || action === 'count-doc') {
      if (caller === 'scheduler') return json({ error: 'not allowed' }, 403);
      const ctr = { rows: 0, calls: 0 };
      try {
        if (action === 'count-docs') {
          const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
          const docs = await query('DOCUMENTS_C', { select: 'DOCNO,CURDATE,TOWARHSNAME,STATDES,NUMLINES,DETAILS', filter: `CURDATE ge ${since}T00:00:00Z`, orderby: 'CURDATE desc' }, ctr);
          return json({ docs: docs.map((d: any) => ({ docno: d.DOCNO, date: String(d.CURDATE || '').slice(0, 10), wh: d.TOWARHSNAME || '', status: d.STATDES || '', lines: d.NUMLINES ?? null, details: d.DETAILS || '' })) });
        }
        const docno = String(body.docno || '');
        if (!/^[\w-]{1,30}$/.test(docno)) return json({ error: 'bad document number' }, 400);
        const rows = await query('DOCUMENTS_C', { select: 'DOCNO,CURDATE,TOWARHSNAME,STATDES,NUMLINES', filter: `DOCNO eq '${docno}'`,
          expand: 'TRANSORDER_C_SUBFORM($select=KLINE,PARTNAME,PARTDES,PQUANT,CQUANT,UNITNAME,BARCODE,TOWARHSNAME,TOLOCNAME)' }, ctr);
        const d: any = rows[0];
        if (!d) return json({ error: `מסמך ${docno} לא נמצא` }, 404);
        const lines = (d.TRANSORDER_C_SUBFORM || []).slice().sort((a: any, b: any) => (a.KLINE ?? 0) - (b.KLINE ?? 0))
          .map((l: any, i: number) => ({ i: i + 1, kline: l.KLINE ?? null, k: String(l.PARTNAME || '').trim(), n: l.PARTDES || '', book: l.PQUANT ?? null, counted: l.CQUANT ?? null, unit: l.UNITNAME || '', bc: l.BARCODE || '', wh: l.TOWARHSNAME || '', loc: l.TOLOCNAME || '' }));
        return json({ docno: d.DOCNO, date: String(d.CURDATE || '').slice(0, 10), wh: d.TOWARHSNAME || '', status: d.STATDES || '', lines });
      } finally { await addUsage('manual', 'count', ctr.rows, ctr.calls).catch(() => {}); }
    }
    if (action === 'alerts') return json(await runAlerts(caller));
    if (action === 'morning') {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false }).format(new Date()));
      const force = !!body.force;
      if (hour !== 7 && !force) return json({ skipped: `not 07:xx in Israel (now ${hour}:00)` });
      if (!force) { try { await checkStale(); } catch { /* best-effort */ } }
      return json(await sendMorning(caller, force));
    }
    if (action === 'digest') {
      if (body.send) return json(await sendDigest(caller));
      const d = await digestData();
      return json({ html: renderDigestHtml(d, { siteUrl: SITE_URL }) });
    }
    if (action === 'weekly') {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', hour12: false }).formatToParts(new Date());
      const wd = parts.find(p => p.type === 'weekday')?.value, hour = Number(parts.find(p => p.type === 'hour')?.value);
      if ((wd !== 'Sun' || hour !== 7) && !body.force) return json({ skipped: `not Sunday 07:00 in Israel (${wd} ${hour}:00)` });
      const last = (await readState(['digestSentAt'])).digestSentAt;
      if (last?.at && Date.now() - new Date(last.at).getTime() < 20 * 3600_000 && !body.force) return json({ skipped: 'already sent' });
      return json(await sendDigest('scheduler'));
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
