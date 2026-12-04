// Explainable matching + scheduling for home care. Rule-based (no black box): a coordinator always decides.
// Design follows the home-care scheduling literature: strict constraints first, then weighted soft preferences,
// continuity of care (as few different caregivers per client as possible), capacity limits, and travel feasibility.
import { distanceKm, travelMinutes } from './zones.mjs';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const BLOCKS = [
  { id: 'morning', label: 'Mëngjes 07–12', hours: 5 },
  { id: 'afternoon', label: 'Pasdite 12–17', hours: 5 },
  { id: 'evening', label: 'Mbrëmje 17–22', hours: 5 },
  { id: 'night', label: 'Natë 22–07', hours: 9 },
];
export const DAY_LABELS = { mon: 'E hënë', tue: 'E martë', wed: 'E mërkurë', thu: 'E enjte', fri: 'E premte', sat: 'E shtunë', sun: 'E diel' };
export const ALL_SLOTS = DAYS.flatMap((d) => BLOCKS.map((b) => `${d}-${b.id}`));
const SLOT_SET = new Set(ALL_SLOTS);
const BLOCK_HOURS = Object.fromEntries(BLOCKS.map((b) => [b.id, b.hours]));
export const slotHours = (s) => BLOCK_HOURS[s.split('-')[1]] || 0;
export const hoursOf = (slots) => slots.reduce((t, s) => t + slotHours(s), 0);
export const cleanSlots = (a) => [...new Set((Array.isArray(a) ? a : []).filter((s) => SLOT_SET.has(s)))];

export const SKILLS = [
  { id: 'companionship', label: 'Shoqërim dhe bisedë', critical: false },
  { id: 'personal_care', label: 'Higjienë personale dhe veshje', critical: false },
  { id: 'mobility_transfers', label: 'Lëvizje dhe transferime të sigurta', critical: true },
  { id: 'dementia_support', label: 'Mbështetje për harresë/demencë (sociale)', critical: true },
  { id: 'post_hospital', label: 'Mbështetje pas spitalit', critical: true },
  { id: 'meal_prep', label: 'Përgatitje ushqimi', critical: false },
  { id: 'escort_errands', label: 'Shoqërim te mjeku, farmacia, pazari', critical: false },
  { id: 'light_housework', label: 'Punë e lehtë shtëpiake', critical: false },
  { id: 'night_care', label: 'Kujdes natën', critical: true },
  { id: 'first_aid', label: 'Ndihma e parë (e certifikuar)', critical: false },
];
const SKILL_INFO = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const LANGS = ['sq', 'en', 'it', 'el', 'de'];
export const VERIFY_STEPS = ['penal', 'references', 'interview', 'practical', 'training40', 'idChecked'];
export const isVerified = (c) => !!c.verification && VERIFY_STEPS.every((k) => c.verification[k] === true);

const WEIGHTS = { availability: 35, skills: 25, location: 15, language: 10, experience: 5, load: 5, preference: 5 };

/** Hours already committed to a caregiver in active assignments (optionally excluding some). */
export function committed(assignments, caregiverId, extraBooked = []) {
  const taken = new Set();
  for (const a of assignments) if (a.caregiverId === caregiverId && ['proposed', 'accepted', 'confirmed'].includes(a.status)) a.slots.forEach((s) => taken.add(s));
  extraBooked.filter((b) => b.caregiverId === caregiverId).forEach((b) => b.slots.forEach((s) => taken.add(s)));
  return taken;
}

/** Score one caregiver for one client. `taken` = set of slots the caregiver is already booked for. */
export function scorePair(client, cg, taken = new Set()) {
  const need = cleanSlots(client.slots);
  const free = new Set(cleanSlots(cg.slots).filter((s) => !taken.has(s)));
  const covered = need.filter((s) => free.has(s));
  const reasons = [], flags = [];
  // --- strict constraints ---
  let eligible = true;
  if (!isVerified(cg)) { eligible = false; flags.push('Kujdestari nuk është verifikuar plotësisht'); }
  if (client.genderRequired && client.genderPref && client.genderPref !== 'any' && cg.gender !== client.genderPref) { eligible = false; flags.push('Gjinia e kërkuar nuk përputhet'); }
  if (!need.length) { eligible = false; flags.push('Klienti nuk ka zgjedhur orare'); }
  // --- availability (35) ---
  const cov = need.length ? covered.length / need.length : 0;
  if (cov < 0.3) flags.push('Mbulon më pak se 30% të orareve të kërkuara');
  else reasons.push(`Mbulon ${Math.round(cov * 100)}% të orareve`);
  // --- skills (25), critical skills count double ---
  const needs = Array.isArray(client.needs) ? client.needs.filter((n) => SKILL_INFO[n]) : [];
  const have = new Set(cg.skills || []);
  let tw = 0, hw = 0; const missingCritical = [];
  for (const n of needs) { const w = SKILL_INFO[n].critical ? 2 : 1; tw += w; if (have.has(n)) hw += w; else if (SKILL_INFO[n].critical) missingCritical.push(SKILL_INFO[n].label); }
  const sk = tw ? hw / tw : 1;
  if (missingCritical.length) flags.push('Mungon aftësia kyçe: ' + missingCritical.join(', '));
  else if (needs.length) reasons.push('Ka aftësitë e kërkuara');
  // --- location (15) ---
  const czs = (cg.zones && cg.zones.length ? cg.zones : []);
  const d = czs.length ? Math.min(...czs.map((z) => distanceKm(client.zone, z))) : 12;
  let loc = d <= 2 ? 1 : d <= 5 ? 0.8 : d <= 8 ? 0.55 : d <= 12 ? 0.3 : 0.05;
  if (cg.transport === 'car') loc = Math.min(1, loc + 0.1); else if (cg.transport === 'walk' && d > 3) loc = Math.max(0, loc - 0.2);
  if (d <= 5) reasons.push(`Afër (≈${d.toFixed(1)} km)`); else flags.push(`Larg (≈${d.toFixed(1)} km)`);
  // --- language (10) ---
  const cl = Array.isArray(client.languages) && client.languages.length ? client.languages : ['sq'];
  const cgl = new Set(cg.languages || []);
  const lang = cgl.has(cl[0]) ? 1 : cl.some((l) => cgl.has(l)) ? 0.6 : 0;
  if (lang === 1) reasons.push('Flet gjuhën e preferuar'); else if (lang === 0) flags.push('Nuk flet gjuhën e preferuar');
  // --- experience (5) ---
  const exp = Math.min(Number(cg.experienceYears) || 0, 5) / 5;
  // --- load/capacity (5) ---
  const bookedHours = hoursOf([...taken]);
  const cap = Math.max(0, (Number(cg.maxHours) || 40) - bookedHours);
  const needH = hoursOf(covered) || 1;
  const load = Math.min(1, cap / needH);
  if (cap < hoursOf(covered)) flags.push(`Kapaciteti: vetëm ${cap} orë të lira në javë`);
  // --- soft preference (5) ---
  const pref = !client.genderPref || client.genderPref === 'any' || cg.gender === client.genderPref ? 1 : 0;
  const parts = { availability: cov, skills: sk, location: loc, language: lang, experience: exp, load, preference: pref };
  let score = 0; for (const k of Object.keys(WEIGHTS)) score += WEIGHTS[k] * parts[k];
  if (missingCritical.length) score *= 0.7; // critical skill gap is penalised hard
  return { caregiverId: cg.id, name: cg.name, score: Math.round(score), eligible, coveredSlots: covered, coverage: cov, capacityHours: cap, distanceKm: Math.round(d * 10) / 10, reasons, flags, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 100)])) };
}

export function rankCaregivers(client, caregivers, assignments, extraBooked = []) {
  return caregivers.map((cg) => scorePair(client, cg, committed(assignments, cg.id, extraBooked)))
    .sort((a, b) => (b.eligible - a.eligible) || (b.score - a.score));
}

/** Continuity-first plan for ONE client: greedy set cover so the family sees as few different caregivers as possible. */
export function planClient(client, caregivers, assignments, extraBooked = []) {
  const need = cleanSlots(client.slots);
  const ranked = rankCaregivers(client, caregivers, assignments, extraBooked).filter((r) => r.eligible && r.coveredSlots.length);
  const remaining = new Set(need), plan = [], used = new Map();
  const capLeft = new Map(ranked.map((r) => [r.caregiverId, r.capacityHours]));
  while (remaining.size) {
    let best = null;
    for (const r of ranked) {
      if (used.has(r.caregiverId)) continue;
      let cap = capLeft.get(r.caregiverId); const take = [];
      for (const s of r.coveredSlots) if (remaining.has(s) && cap >= slotHours(s)) { take.push(s); cap -= slotHours(s); }
      if (!take.length) continue;
      const value = take.length * 1000 + r.score; // coverage first, then fit
      if (!best || value > best.value) best = { r, take, value };
    }
    if (!best) break;
    used.set(best.r.caregiverId, true);
    best.take.forEach((s) => remaining.delete(s));
    capLeft.set(best.r.caregiverId, capLeft.get(best.r.caregiverId) - hoursOf(best.take));
    plan.push({ caregiverId: best.r.caregiverId, name: best.r.name, slots: best.take, score: best.r.score });
  }
  return { clientId: client.id, plan, uncovered: [...remaining], caregivers: plan.length, complete: remaining.size === 0 };
}

/** Plans every client that still has uncovered slots; most constrained clients first so scarce caregivers are not wasted. */
export function optimiseAll(clients, caregivers, assignments) {
  const open = clients.map((c) => {
    const active = assignments.filter((a) => a.clientId === c.id && ['proposed', 'accepted', 'confirmed'].includes(a.status));
    const done = new Set(active.flatMap((a) => a.slots));
    const rest = cleanSlots(c.slots).filter((s) => !done.has(s));
    return { client: { ...c, slots: rest }, rest };
  }).filter((x) => x.rest.length);
  const eligibleCount = (c) => rankCaregivers(c, caregivers, assignments).filter((r) => r.eligible && r.coveredSlots.length).length;
  open.sort((a, b) => eligibleCount(a.client) - eligibleCount(b.client) || hoursOf(b.rest) - hoursOf(a.rest));
  const booked = [], proposals = [];
  for (const { client } of open) {
    const p = planClient(client, caregivers, assignments, booked);
    p.plan.forEach((x) => booked.push({ caregiverId: x.caregiverId, slots: x.slots }));
    proposals.push({ ...p, clientName: client.name, recipientName: client.recipientName });
  }
  return proposals;
}

/** Conflicts in a caregiver's week: double-booking and tight travel between adjacent blocks in different areas. */
export function weekConflicts(assignments, clientsById) {
  const byCg = new Map();
  for (const a of assignments.filter((x) => ['proposed', 'accepted', 'confirmed'].includes(x.status))) {
    if (!byCg.has(a.caregiverId)) byCg.set(a.caregiverId, new Map());
    const m = byCg.get(a.caregiverId);
    for (const s of a.slots) { if (!m.has(s)) m.set(s, []); m.get(s).push(a.clientId); }
  }
  const out = [];
  for (const [cgId, m] of byCg) {
    for (const [slot, cs] of m) if (cs.length > 1) out.push({ caregiverId: cgId, type: 'double', slot });
    for (const d of DAYS) for (let i = 0; i < BLOCKS.length - 1; i++) {
      const a = m.get(`${d}-${BLOCKS[i].id}`), b = m.get(`${d}-${BLOCKS[i + 1].id}`);
      if (!a || !b) continue;
      const za = clientsById[a[0]]?.zone, zb = clientsById[b[0]]?.zone;
      if (za && zb && a[0] !== b[0] && travelMinutes(za, zb) > 25) out.push({ caregiverId: cgId, type: 'travel', slot: `${d}-${BLOCKS[i + 1].id}`, minutes: travelMinutes(za, zb) });
    }
  }
  return out;
}
