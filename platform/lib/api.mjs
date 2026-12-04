import { ZONES, ZONE_IDS } from './zones.mjs';
import { SKILLS, LANGS, VERIFY_STEPS, BLOCKS, DAYS, DAY_LABELS, cleanSlots, hoursOf, isVerified, rankCaregivers, planClient, optimiseAll, weekConflicts, committed } from './match.mjs';
import { hashPassword, verifyPassword, signSession, readSession, newId, hashKey, parseCookies } from './auth.mjs';

const SKILL_IDS = new Set(SKILLS.map((s) => s.id));
const ACTIVE = ['proposed', 'accepted', 'confirmed'];
const COOKIE = 'mz_session';
const DAYS14 = 14 * 24 * 3600 * 1000;

const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const num = (v, lo, hi, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
const pickList = (a, allowed) => [...new Set((Array.isArray(a) ? a : []).filter((x) => allowed.has ? allowed.has(x) : allowed.includes(x)))];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,200}\.[^\s@]{2,}$/;
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const zoneName = (id) => ZONES.find((z) => z.id === id)?.name || '';

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (m) => new HttpError(400, m);

export function cleanClient(b, base = {}) {
  return { ...base, name: str(b.name, 80), phone: str(b.phone, 30), recipientName: str(b.recipientName, 60), recipientAge: num(b.recipientAge, 50, 110, 0), zone: ZONE_IDS.has(b.zone) ? b.zone : '', address: str(b.address, 160),
    needs: pickList(b.needs, SKILL_IDS), languages: pickList(b.languages, LANGS), genderPref: ['any', 'female', 'male'].includes(b.genderPref) ? b.genderPref : 'any', genderRequired: !!b.genderRequired,
    slots: cleanSlots(b.slots), startDate: str(b.startDate, 10), mobility: ['independent', 'some_help', 'limited'].includes(b.mobility) ? b.mobility : 'independent', notes: str(b.notes, 400), consent: !!b.consent || !!base.consent };
}
export function cleanCaregiver(b, base = {}) {
  return { ...base, name: str(b.name, 80), phone: str(b.phone, 30), zones: pickList(b.zones, ZONE_IDS), transport: ['walk', 'bus', 'car'].includes(b.transport) ? b.transport : 'bus', skills: pickList(b.skills, SKILL_IDS), languages: pickList(b.languages, LANGS),
    experienceYears: num(b.experienceYears, 0, 50, 0), gender: ['female', 'male', 'other'].includes(b.gender) ? b.gender : 'other', slots: cleanSlots(b.slots), maxHours: num(b.maxHours, 0, 80, 40), certifications: str(b.certifications, 300), bio: str(b.bio, 500), consent: !!b.consent || !!base.consent };
}
const clientComplete = (p) => !!(p.name && (p.phone || p.email) && p.zone && p.needs?.length && p.slots?.length);
const caregiverComplete = (p) => !!(p.name && p.phone && p.zones?.length && p.skills?.length && p.slots?.length);

export async function handle(req, { env = process.env, store, ip = '' } = {}) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/(\.netlify\/functions\/)?api\/?/, '').replace(/\/+$/, '');
  const method = req.method;
  const secure = url.protocol === 'https:';
  const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
  const secret = env.SESSION_SECRET;
  const setCookie = (val, maxAge) => `${COOKIE}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  try {
    if (method === 'GET' && path === 'config') return json(200, { zones: ZONES.map(({ id, name }) => ({ id, name })), skills: SKILLS, languages: LANGS, days: DAYS.map((d) => ({ id: d, label: DAY_LABELS[d] })), blocks: BLOCKS, configured: !!(secret && secret.length >= 24) });
    if (!secret || secret.length < 24) throw new HttpError(503, 'Platforma nuk është konfiguruar ende (SESSION_SECRET).');
    if (method !== 'GET' && req.headers.get('x-requested-with') !== 'mozana') throw new HttpError(403, 'Kërkesë e pavlefshme.');
    const body = ['POST', 'PUT', 'DELETE'].includes(method) && (req.headers.get('content-type') || '').includes('json') ? await req.json().catch(() => ({})) : {};
    const sess = readSession(parseCookies(req.headers.get('cookie'))[COOKIE], secret);

    // ---------- auth ----------
    if (method === 'POST' && path === 'register') {
      const role = body.role; if (!['client', 'caregiver'].includes(role)) throw bad('Roli i pavlefshëm.');
      const email = str(body.email, 200).toLowerCase(); const pw = String(body.password || '');
      if (!EMAIL.test(email)) throw bad('Shkruani një email të vlefshëm.');
      if (pw.length < 10) throw bad('Fjalëkalimi duhet të ketë të paktën 10 shkronja.');
      if (!body.consent) throw bad('Duhet të pranoni përpunimin e të dhënave.');
      if (!str(body.name, 80)) throw bad('Shkruani emrin.');
      if (await store.get('users', email)) throw new HttpError(409, 'Ky email është i regjistruar tashmë. Provoni të hyni.');
      const id = newId();
      await store.set('users', email, { id, email, role, pass: await hashPassword(pw), createdAt: Date.now() });
      const base = { id, email, role, name: str(body.name, 80), createdAt: Date.now(), consent: true, consentAt: Date.now() };
      await store.set('profiles', id, role === 'client' ? cleanClient({ name: body.name }, { ...base, needs: [], slots: [], languages: ['sq'] }) : cleanCaregiver({ name: body.name }, { ...base, verification: Object.fromEntries(VERIFY_STEPS.map((k) => [k, false])) }));
      return json(201, { ok: true, role }, { 'set-cookie': setCookie(signSession({ uid: id, role, exp: Date.now() + DAYS14 }, secret), DAYS14 / 1000) });
    }
    if (method === 'POST' && path === 'login') {
      const email = str(body.email, 200).toLowerCase(); const pw = String(body.password || '');
      const rk = hashKey(email + '|' + ip); const rl = (await store.get('rl', rk)) || { n: 0, t: Date.now() };
      if (Date.now() - rl.t > 15 * 60000) { rl.n = 0; rl.t = Date.now(); }
      if (rl.n >= 8) throw new HttpError(429, 'Shumë përpjekje. Provoni pas 15 minutash.');
      let user = await store.get('users', email);
      if (!user && env.ADMIN_EMAIL && env.ADMIN_PASSWORD && email === env.ADMIN_EMAIL.toLowerCase() && pw === env.ADMIN_PASSWORD) { // bootstrap of the agency account
        const id = newId(); user = { id, email, role: 'agency', pass: await hashPassword(pw), createdAt: Date.now() };
        await store.set('users', email, user); await store.set('profiles', id, { id, email, role: 'agency', name: 'Mozana (agjencia)' });
      }
      if (!user || !(await verifyPassword(pw, user.pass))) { rl.n++; await store.set('rl', rk, rl); throw new HttpError(401, 'Email ose fjalëkalim i gabuar.'); }
      await store.del('rl', rk);
      return json(200, { ok: true, role: user.role }, { 'set-cookie': setCookie(signSession({ uid: user.id, role: user.role, exp: Date.now() + DAYS14 }, secret), DAYS14 / 1000) });
    }
    if (method === 'POST' && path === 'logout') return json(200, { ok: true }, { 'set-cookie': setCookie('', 0) });
    if (!sess) throw new HttpError(401, 'Duhet të hyni.');
    const me = await store.get('profiles', sess.uid); if (!me) throw new HttpError(401, 'Llogaria nuk ekziston.');
    const isAdmin = me.role === 'agency';

    const allProfiles = async (role) => (await Promise.all((await store.list('profiles')).map((k) => store.get('profiles', k)))).filter((p) => p && p.role === role);
    const allAssign = async () => (await Promise.all((await store.list('assignments')).map((k) => store.get('assignments', k)))).filter(Boolean);

    if (method === 'GET' && path === 'me') {
      const out = { profile: me, complete: me.role === 'client' ? clientComplete(me) : me.role === 'caregiver' ? caregiverComplete(me) : true };
      if (me.role === 'client') {
        const as = (await allAssign()).filter((a) => a.clientId === me.id); const cgs = await allProfiles('caregiver');
        out.assignments = as.map((a) => { const c = cgs.find((x) => x.id === a.caregiverId); return { id: a.id, status: a.status, slots: a.slots, caregiver: c ? { firstName: firstName(c.name), experienceYears: c.experienceYears, languages: c.languages, skills: c.skills, verified: isVerified(c) } : null }; });
      }
      if (me.role === 'caregiver') {
        const as = (await allAssign()).filter((a) => a.caregiverId === me.id); const cls = await allProfiles('client');
        out.verified = isVerified(me);
        out.assignments = as.map((a) => { const c = cls.find((x) => x.id === a.clientId); return { id: a.id, status: a.status, slots: a.slots, hours: hoursOf(a.slots), client: c ? { firstName: firstName(c.recipientName || c.name), zone: zoneName(c.zone), needs: c.needs, age: c.recipientAge, address: a.status === 'confirmed' ? c.address : '', phone: a.status === 'confirmed' ? c.phone : '' } : null }; });
      }
      return json(200, out);
    }
    if (method === 'PUT' && path === 'profile') {
      if (me.role === 'client') { const p = cleanClient(body, me); await store.set('profiles', me.id, p); return json(200, { ok: true, complete: clientComplete(p) }); }
      if (me.role === 'caregiver') { const p = cleanCaregiver(body, me); await store.set('profiles', me.id, p); return json(200, { ok: true, complete: caregiverComplete(p) }); }
      throw new HttpError(403, 'Jo e lejuar.');
    }
    if (method === 'GET' && path === 'export') { const as = (await allAssign()).filter((a) => a.clientId === me.id || a.caregiverId === me.id); return json(200, { profile: me, assignments: as }); }
    if (method === 'DELETE' && path === 'account') {
      if (isAdmin) throw new HttpError(403, 'Llogaria e agjencisë nuk fshihet këtu.');
      for (const a of await allAssign()) if (a.clientId === me.id || a.caregiverId === me.id) await store.del('assignments', a.id);
      await store.del('profiles', me.id); await store.del('users', me.email);
      return json(200, { ok: true }, { 'set-cookie': setCookie('', 0) });
    }
    let m;
    if (method === 'POST' && (m = path.match(/^assignment\/([\w-]+)\/respond$/))) {
      if (me.role !== 'caregiver') throw new HttpError(403, 'Jo e lejuar.');
      const a = await store.get('assignments', m[1]); if (!a || a.caregiverId !== me.id) throw new HttpError(404, 'Nuk u gjet.');
      if (a.status !== 'proposed') throw bad('Kjo ndarje nuk pret përgjigje.');
      a.status = body.accept ? 'accepted' : 'declined'; a.respondedAt = Date.now(); await store.set('assignments', a.id, a);
      return json(200, { ok: true, status: a.status });
    }

    // ---------- agency (Mozana) ----------
    if (!path.startsWith('admin/')) throw new HttpError(404, 'Nuk u gjet.');
    if (!isAdmin) throw new HttpError(403, 'Vetëm për agjencinë.');
    const sub = path.slice(6);
    const clients = await allProfiles('client'), caregivers = await allProfiles('caregiver'), assigns = await allAssign();
    const cById = Object.fromEntries(clients.map((c) => [c.id, c]));
    const view = (a) => ({ ...a, clientName: cById[a.clientId]?.recipientName || cById[a.clientId]?.name, caregiverName: caregivers.find((c) => c.id === a.caregiverId)?.name });

    if (method === 'GET' && sub === 'overview') {
      const act = assigns.filter((a) => ACTIVE.includes(a.status));
      return json(200, {
        counts: { clients: clients.length, caregivers: caregivers.length, verified: caregivers.filter(isVerified).length, proposed: assigns.filter((a) => a.status === 'proposed').length, accepted: assigns.filter((a) => a.status === 'accepted').length, confirmed: assigns.filter((a) => a.status === 'confirmed').length },
        clients: clients.map((c) => { const done = new Set(act.filter((a) => a.clientId === c.id).flatMap((a) => a.slots)); const need = cleanSlots(c.slots); return { id: c.id, name: c.name, recipientName: c.recipientName, zone: zoneName(c.zone), complete: clientComplete(c), needSlots: need.length, coveredSlots: need.filter((s) => done.has(s)).length, needs: c.needs, phone: c.phone, email: c.email }; }),
        caregivers: caregivers.map((c) => ({ id: c.id, name: c.name, zones: (c.zones || []).map(zoneName), complete: caregiverComplete(c), verified: isVerified(c), verification: c.verification, skills: c.skills, languages: c.languages, experienceYears: c.experienceYears, maxHours: c.maxHours, bookedHours: hoursOf([...committed(assigns, c.id)]), phone: c.phone, email: c.email })),
        assignments: assigns.map(view) });
    }
    if (method === 'GET' && (m = sub.match(/^profile\/([\w-]+)$/))) { const p = await store.get('profiles', m[1]); if (!p) throw new HttpError(404, 'Nuk u gjet.'); return json(200, p); }
    if (method === 'PUT' && (m = sub.match(/^caregiver\/([\w-]+)\/verification$/))) {
      const p = await store.get('profiles', m[1]); if (!p || p.role !== 'caregiver') throw new HttpError(404, 'Nuk u gjet.');
      p.verification = Object.fromEntries(VERIFY_STEPS.map((k) => [k, !!body.verification?.[k]])); p.verifiedAt = isVerified(p) ? Date.now() : null; await store.set('profiles', p.id, p);
      return json(200, { ok: true, verified: isVerified(p) });
    }
    if (method === 'GET' && (m = sub.match(/^match\/([\w-]+)$/))) {
      const c = cById[m[1]]; if (!c) throw new HttpError(404, 'Nuk u gjet.');
      const active = assigns.filter((a) => a.clientId === c.id && ACTIVE.includes(a.status)); const done = new Set(active.flatMap((a) => a.slots));
      const rest = { ...c, slots: cleanSlots(c.slots).filter((s) => !done.has(s)) };
      return json(200, { client: { id: c.id, name: c.recipientName || c.name, slots: c.slots, remaining: rest.slots }, ranking: rankCaregivers(rest, caregivers, assigns).slice(0, 15), plan: planClient(rest, caregivers, assigns) });
    }
    if (method === 'GET' && sub === 'optimise') return json(200, { proposals: optimiseAll(clients.filter(clientComplete), caregivers, assigns) });
    const createAssignment = async (clientId, caregiverId, slots, note) => {
      const c = cById[clientId], cg = caregivers.find((x) => x.id === caregiverId); if (!c || !cg) throw new HttpError(404, 'Klienti ose kujdestari nuk u gjet.');
      const s = cleanSlots(slots).filter((x) => cleanSlots(c.slots).includes(x)); if (!s.length) throw bad('Zgjidhni orare që i kërkon klienti.');
      if (!isVerified(cg)) throw bad('Kujdestari nuk është verifikuar plotësisht.');
      const taken = committed(assigns, caregiverId); const clash = s.filter((x) => taken.has(x));
      if (clash.length) throw new HttpError(409, 'Kujdestari është i zënë në: ' + clash.join(', '));
      const a = { id: newId(), clientId, caregiverId, slots: s, status: 'proposed', note: str(note, 300), createdAt: Date.now() };
      await store.set('assignments', a.id, a); assigns.push(a); return a;
    };
    if (method === 'POST' && sub === 'assign') return json(201, view(await createAssignment(body.clientId, body.caregiverId, body.slots, body.note)));
    if (method === 'POST' && sub === 'assign-bulk') { const out = []; for (const it of Array.isArray(body.items) ? body.items.slice(0, 100) : []) { try { out.push(view(await createAssignment(it.clientId, it.caregiverId, it.slots, 'Propozim automatik'))); } catch (e) { out.push({ error: e.message, clientId: it.clientId }); } } return json(200, { results: out }); }
    if (method === 'POST' && (m = sub.match(/^assignment\/([\w-]+)$/))) {
      const a = await store.get('assignments', m[1]); if (!a) throw new HttpError(404, 'Nuk u gjet.');
      if (!['confirmed', 'ended', 'proposed'].includes(body.status)) throw bad('Status i pavlefshëm.');
      if (body.status === 'confirmed' && a.status !== 'accepted') throw bad('Konfirmohet vetëm pasi kujdestari ta pranojë.');
      a.status = body.status; await store.set('assignments', a.id, a); return json(200, view(a));
    }
    if (method === 'DELETE' && (m = sub.match(/^assignment\/([\w-]+)$/))) { await store.del('assignments', m[1]); return json(200, { ok: true }); }
    if (method === 'GET' && sub === 'schedule') {
      const act = assigns.filter((a) => ACTIVE.includes(a.status));
      return json(200, { caregivers: caregivers.filter(isVerified).map((c) => ({ id: c.id, name: c.name, maxHours: c.maxHours, bookedHours: hoursOf([...committed(assigns, c.id)]), available: cleanSlots(c.slots), booked: act.filter((a) => a.caregiverId === c.id).map((a) => ({ id: a.id, status: a.status, slots: a.slots, client: cById[a.clientId]?.recipientName || cById[a.clientId]?.name })) })), conflicts: weekConflicts(act, cById) });
    }
    if (method === 'GET' && sub === 'export.csv') {
      const rows = [['id', 'klienti', 'kujdestari', 'orare', 'ore_javore', 'statusi', 'krijuar']];
      for (const a of assigns) rows.push([a.id, cById[a.clientId]?.recipientName || '', caregivers.find((c) => c.id === a.caregiverId)?.name || '', a.slots.join(' '), hoursOf(a.slots), a.status, new Date(a.createdAt).toISOString()]);
      const esc = (v) => '"' + String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
      return new Response(rows.map((r) => r.map(esc).join(',')).join('\n'), { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="mozana-ndarjet.csv"', 'cache-control': 'no-store' } });
    }
    throw new HttpError(404, 'Nuk u gjet.');
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error('api error', e?.message);
    return json(500, { error: 'Gabim i brendshëm.' });
  }
}
