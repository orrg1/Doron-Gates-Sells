// ─── Priority read-only proxy ────────────────────────────────────────
// The browser never sees the Priority token. It calls this function with its
// Supabase session; the function checks the user is in allowed_users and then
// talks to Priority with GET requests ONLY — nothing here can create, change
// or delete data in Priority, whatever the browser sends.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   PRIORITY_PAT   the token from "אסימוני אימות לממשקי REST"   (required)
//   PRIORITY_ROOT  service root, defaults to the value below      (optional)
//
// Body (JSON, POST from the app):
//   { action: 'query', form, select?, filter?, expand?, orderby?, maxRows? }
//   { action: 'describe', form }   → field + subform names of a form
//   { action: 'describe', forms:[] } → the same for several forms, one $metadata download
//   { action: 'ping' }             → checks the token works
//   query extras: source ('itemcard' | 'ai' | …) for the usage counter; cacheHours → the same
//   question within that many hours is answered from the shared cache (no rows read from Priority).
//
// Priority's monthly API quota counts the ROWS it returns (sub-form rows too), so every answer
// is counted in public.priority_usage, and when the quota ran out nothing is sent to Priority.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const DEFAULT_ROOT = 'https://p.priority-connect.online/odata/Priority/tabA974E.ini/gate';
const ROOT = (Deno.env.get('PRIORITY_ROOT') || DEFAULT_ROOT).replace(/\/+$/, '');
const PAT = Deno.env.get('PRIORITY_PAT') || '';

// Only these forms can be read through the proxy.
const ALLOWED_FORMS = new Set([
  'LOGPART', 'PARTBAL', 'ACCBAL', 'ACCBALSON', 'WARHSBAL',
  'PORDERS', 'DOCUMENTS_P',
  'AINVOICES', 'CINVOICES', 'EINVOICES', 'YINVOICES',
  'ORDERS', 'CUSTOMERS', 'SUPPLIERS', 'FAMILY_LOG',
]);
const PAGE = 500;               // rows per Priority request (MAXAPILINES default is 2000)
const HARD_MAX = 60000;         // never pull more than this in one call
const TIME_BUDGET_MS = 110_000; // stop paging well before the 150s platform limit; the app continues from nextSkip

// $metadata describes the whole Priority system (several MB, ~30s to download).
// Keep the last copy for an hour in this warm instance instead of re-downloading per form.
let metaCache: { text: string; at: number } | null = null;
async function getMetadata(): Promise<{ ok: boolean; text: string; err?: string; status?: number }> {
  if (metaCache && Date.now() - metaCache.at < 3600_000) return { ok: true, text: metaCache.text };
  const r = await priorityGet('$metadata');
  if (!r.ok) return { ok: false, text: '', err: priorityError(r), status: r.status };
  metaCache = { text: r.text, at: Date.now() };
  return { ok: true, text: r.text };
}
const ODATA_OPT = /^[\w\s,.;'()\-:/$=<>!*"א-ת]*$/; // plain OData option text only

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

const authHeader = () => 'Basic ' + btoa(`${PAT}:PAT`);

// ── Breaker (shared with the sync server): Priority refused the login → stop asking at once.
// Every failed login counts towards Priority locking the user.
const AUTH_PAUSE_H = 12;
const AUTH_HARD = /\b401\b|unauthori[sz]ed|authentication failed|account locked|too many failed login|password (has )?expired|user (is )?(locked|disabled|expired)/i;
const authMsg = 'פריוריטי סירב להתחברות של האתר (פג תוקף / נעול) — הפניות לפריוריטי מושהות. אפשר לחדש במרכז הסנכרון אחרי שהמשתמש תקין.';
const breakerSb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
async function readAuthBlock() {
  const { data } = await breakerSb.from('app_state').select('value').eq('key', 'priorityAuthBlocked').maybeSingle();
  let v: any = null; try { v = data?.value ? JSON.parse(data.value) : null; } catch { v = null; }
  return v?.until && Date.parse(v.until) > Date.now() ? v : null;
}
let authTripped = false;
async function priorityGet(path: string): Promise<{ ok: boolean; status: number; data: any; text: string }> {
  if (authTripped) return { ok: false, status: 503, data: { error: { message: authMsg } }, text: authMsg };
  const res = await fetch(`${ROOT}/${path}`, { method: 'GET', headers: { Authorization: authHeader(), Accept: 'application/json' } });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* XML ($metadata) or empty */ }
  if (!res.ok) {
    const msg = data?.error?.message || data?.FORM?.InterfaceErrors?.text || text.slice(0, 300) || `HTTP ${res.status}`;
    if (res.status === 401 || AUTH_HARD.test(msg)) {
      authTripped = true;
      const value = JSON.stringify({ at: new Date().toISOString(), until: new Date(Date.now() + AUTH_PAUSE_H * 3600_000).toISOString(), msg: (res.status === 401 && !AUTH_HARD.test(msg) ? `HTTP 401 ${msg}` : msg).slice(0, 200), where: 'site' });
      await breakerSb.from('app_state').upsert({ key: 'priorityAuthBlocked', value, updated_at: new Date().toISOString(), updated_by: 'Priority (סנכרון שרת)' });
      return { ok: false, status: 503, data: { error: { message: authMsg } }, text: authMsg };
    }
  }
  return { ok: res.ok, status: res.status, data, text };
}

const priorityError = (r: { status: number; data: any; text: string }) =>
  r.data?.error?.message || r.data?.FORM?.InterfaceErrors?.text || r.text.slice(0, 300) || `HTTP ${r.status}`;

// $metadata is XML: pull the fields of one entity type, and of each of its
// subforms (navigation properties such as PORDERITEMS_SUBFORM).
function entityFields(xml: string, type: string) {
  const m = xml.match(new RegExp(`<EntityType Name="${type}"[^>]*>([\\s\\S]*?)</EntityType>`));
  if (!m) return null;
  const body = m[1];
  const fields = [...body.matchAll(/<Property Name="([^"]+)" Type="([^"]+)"/g)].map(x => x[1]);
  const nav = [...body.matchAll(/<NavigationProperty Name="([^"]+)" Type="([^"]+)"/g)]
    .map(x => ({ name: x[1], type: x[2].replace(/^Collection\(/, '').replace(/\)$/, '').split('.').pop() || '' }));
  return { fields, nav };
}
function describeFromMetadata(xml: string, form: string) {
  const top = entityFields(xml, form);
  if (!top) return null;
  const subforms: Record<string, string[]> = {};
  for (const n of top.nav) subforms[n.name] = entityFields(xml, n.type)?.fields || [];
  return { fields: top.fields, subforms };
}


// rows Priority counts for a page: the rows + their expanded sub-form rows
const rowsOf = (page: any[]) => page.reduce((n, r) => n + 1 + Object.values(r || {}).reduce((m: number, v: any) => m + (Array.isArray(v) ? v.length : 0), 0), 0);
const QUOTA_ERR = /limit exceeded|transactions limit/i;
const quotaMsg = 'נגמרה מכסת שורות הקריאה החודשית בפריוריטי — הנתונים יחזרו בתחילת החודש (או אחרי הגדלת המכסה)';
async function readStateKey(admin: any, key: string) {
  const { data } = await admin.from('app_state').select('value').eq('key', key).maybeSingle();
  try { return data ? JSON.parse(data.value) : null; } catch { return null; }
}
const firstOfNextMonth = () => {
  const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()) + 'T00:00:00Z');
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
};
async function markQuotaBlocked(admin: any, msg: string) {
  const value = JSON.stringify({ at: new Date().toISOString(), until: firstOfNextMonth(), msg: String(msg).slice(0, 200), by: 'proxy' });
  await admin.from('app_state').upsert({ key: 'priorityQuotaBlocked', value, updated_at: new Date().toISOString(), updated_by: 'Priority (סנכרון שרת)' });
}
async function sha(text: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  // ── who is calling ──
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: u, error: ue } = await admin.auth.getUser(jwt);
  const email = (u?.user?.email || '').toLowerCase();
  if (ue || !email) return json({ error: 'not signed in' }, 401);
  const { data: allowed } = await admin.from('allowed_users').select('email,role,areas').eq('email', email).maybeSingle();
  if (!allowed) return json({ error: 'user not allowed' }, 403);
  // users with access to some screens only (areas) never read Priority directly
  if (allowed.role !== 'admin' && Array.isArray(allowed.areas) && allowed.areas.length) return json({ error: 'no access' }, 403);

  if (!PAT) return json({ error: 'PRIORITY_PAT secret is not set on the server' }, 500);

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: 'bad JSON body' }, 400); }
  const action = body.action || 'query';

  // Priority refused the login recently → don't try again (it would count towards locking the user)
  if (action === 'ping' || action === 'describe') { if (await readAuthBlock()) return json({ error: authMsg, auth: true }, 503); }
  if (action === 'ping') {
    const r = await priorityGet('CUSTOMERS?$top=1&$select=CUSTNAME');
    return json({ ok: r.ok, status: r.status, error: r.ok ? null : priorityError(r) }, r.ok ? 200 : 502);
  }

  if (action === 'describe' && Array.isArray(body.forms)) {
    const forms = body.forms.map(String).filter((f: string) => ALLOWED_FORMS.has(f));
    const m = await getMetadata();
    if (!m.ok) return json({ error: m.err, status: m.status }, 502);
    const out: Record<string, unknown> = {};
    for (const f of forms) out[f] = describeFromMetadata(m.text, f) || { error: `form ${f} is not open for API (not in $metadata)` };
    return json({ forms: out });
  }

  const form = String(body.form || '');
  if (!ALLOWED_FORMS.has(form)) return json({ error: `form ${form || '(none)'} is not on the allowed list` }, 400);

  if (action === 'describe') {
    const m = await getMetadata();
    if (!m.ok) return json({ error: m.err, status: m.status }, 502);
    const d = describeFromMetadata(m.text, form);
    if (!d) return json({ error: `form ${form} is not open for API (not in $metadata)` }, 404);
    return json({ form, ...d });
  }

  if (action !== 'query') return json({ error: 'unknown action' }, 400);

  const opts: Record<string, string> = {};
  for (const k of ['select', 'filter', 'expand', 'orderby'] as const) {
    if (body[k] == null || body[k] === '') continue;
    const v = String(body[k]);
    if (v.length > 2000 || !ODATA_OPT.test(v)) return json({ error: `invalid ${k}` }, 400);
    opts['$' + k] = v;
  }
  const maxRows = Math.min(Math.max(1, Number(body.maxRows) || HARD_MAX), HARD_MAX);
  const startSkip = Math.max(0, Number(body.skip) || 0);
  const source = String(body.source || 'site').replace(/[^\w-]/g, '').slice(0, 20) || 'site';
  const cacheHours = Math.min(Math.max(0, Number(body.cacheHours) || 0), 24 * 14);
  const cacheKey = 'q:' + await sha(JSON.stringify({ form, opts, maxRows, startSkip }));
  if (cacheHours) {
    const { data: hit } = await admin.from('priority_cache').select('at,value').eq('key', cacheKey).maybeSingle();
    if (hit && Date.now() - new Date(hit.at).getTime() < cacheHours * 3600_000) return json({ ...hit.value, cachedAt: hit.at });
  }
  if (await readAuthBlock()) return json({ error: authMsg, auth: true }, 503);
  // the monthly quota ran out → don't ask Priority (the answer would be an error anyway, and it may count)
  const blocked = await readStateKey(admin, 'priorityQuotaBlocked');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  if (blocked?.until && blocked.until > today && !body.force) return json({ error: quotaMsg, quota: true }, 429);
  const started = Date.now();

  const rows: any[] = [];
  let counted = 0, calls = 0;
  let skip = startSkip;
  let nextSkip: number | null = null;
  while (rows.length < maxRows) {
    const top = Math.min(PAGE, maxRows - rows.length);
    const qs = new URLSearchParams({ ...opts, $top: String(top), $skip: String(skip) });
    const r = await priorityGet(`${form}?${qs.toString().replace(/\+/g, '%20')}`);
    calls++;
    if (!r.ok) {
      const err = priorityError(r);
      await admin.rpc('add_priority_usage', { p_source: source, p_part: form, p_rows: counted, p_calls: calls });
      if (QUOTA_ERR.test(err)) { await markQuotaBlocked(admin, err); return json({ error: quotaMsg, quota: true }, 429); }
      return json({ error: err, status: r.status, form, fetched: rows.length }, 502);
    }
    const page = Array.isArray(r.data?.value) ? r.data.value : [];
    counted += rowsOf(page);
    rows.push(...page);
    skip += page.length;
    if (page.length < top) break;
    // Running out of time: hand back what we have and where to continue.
    if (Date.now() - started > TIME_BUDGET_MS) { nextSkip = skip; break; }
  }
  await admin.rpc('add_priority_usage', { p_source: source, p_part: form, p_rows: counted, p_calls: calls });
  const out = { form, count: rows.length, value: rows, nextSkip, rowsRead: counted };
  if (cacheHours) await admin.from('priority_cache').upsert({ key: cacheKey, at: new Date().toISOString(), value: out });
  return json(out);
});
