import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { scorePair, planClient, rankCaregivers, optimiseAll, isVerified, VERIFY_STEPS, ALL_SLOTS } from '../lib/match.mjs';
import { handle } from '../lib/api.mjs';
import { makeStore } from '../lib/store.mjs';

const ver = (v = true) => Object.fromEntries(VERIFY_STEPS.map((k) => [k, v]));
const cg = (o) => ({ id: 'c' + Math.random(), name: 'Elira Kola', zones: ['blloku'], skills: ['personal_care', 'companionship', 'mobility_transfers'], languages: ['sq'], experienceYears: 3, gender: 'female', slots: ['mon-morning', 'tue-morning', 'wed-morning'], maxHours: 40, transport: 'bus', verification: ver(), ...o });
const client = (o) => ({ id: 'k1', name: 'Arben', recipientName: 'Drita', zone: 'qendra', needs: ['personal_care', 'mobility_transfers'], languages: ['sq'], slots: ['mon-morning', 'tue-morning'], genderPref: 'any', ...o });

test('verified, nearby, skilled caregiver scores high and is eligible', () => {
  const r = scorePair(client(), cg());
  assert.equal(r.eligible, true); assert.ok(r.score >= 85, 'score ' + r.score); assert.equal(r.coverage, 1);
});
test('unverified caregiver is never eligible', () => {
  const r = scorePair(client(), cg({ verification: ver(false) }));
  assert.equal(r.eligible, false); assert.ok(r.flags.some((f) => /verifikuar/.test(f)));
});
test('missing critical skill is flagged and penalised', () => {
  const good = scorePair(client(), cg()); const weak = scorePair(client(), cg({ skills: ['companionship'] }));
  assert.ok(weak.score < good.score - 15); assert.ok(weak.flags.some((f) => /kyçe/.test(f)));
});
test('required gender is a hard constraint, preferred gender is soft', () => {
  assert.equal(scorePair(client({ genderPref: 'male', genderRequired: true }), cg()).eligible, false);
  assert.equal(scorePair(client({ genderPref: 'male', genderRequired: false }), cg()).eligible, true);
});
test('already booked slots are not available again', () => {
  const r = scorePair(client(), cg(), new Set(['mon-morning']));
  assert.equal(r.coverage, 0.5);
});
test('capacity limit is reported', () => {
  const r = scorePair(client(), cg({ maxHours: 5 }), new Set());
  assert.ok(r.flags.some((f) => /Kapaciteti/.test(f)));
});
test('closer caregiver ranks above a far one with equal fit', () => {
  const near = cg({ id: 'near', zones: ['qendra'] }), far = cg({ id: 'far', zones: ['durres'] });
  const ranked = rankCaregivers(client(), [far, near], []);
  assert.equal(ranked[0].caregiverId, 'near');
});
test('continuity: one caregiver covering all slots beats splitting', () => {
  const all = cg({ id: 'all', slots: ['mon-morning', 'tue-morning'] });
  const a = cg({ id: 'a', slots: ['mon-morning'] }), b = cg({ id: 'b', slots: ['tue-morning'] });
  const p = planClient(client(), [a, b, all], []);
  assert.equal(p.caregivers, 1); assert.equal(p.plan[0].caregiverId, 'all'); assert.ok(p.complete);
});
test('complementary caregivers are combined and uncovered slots are reported', () => {
  const a = cg({ id: 'a', slots: ['mon-morning'] }), b = cg({ id: 'b', slots: ['tue-morning'] });
  assert.equal(planClient(client(), [a, b], []).caregivers, 2);
  const p = planClient(client({ slots: ['mon-morning', 'fri-night'] }), [a], []);
  assert.deepEqual(p.uncovered, ['fri-night']); assert.equal(p.complete, false);
});
test('optimiser does not double-book a caregiver across clients', () => {
  const only = cg({ id: 'only', slots: ['mon-morning', 'tue-morning'], maxHours: 40 });
  const c1 = client({ id: 'k1', slots: ['mon-morning'] }), c2 = client({ id: 'k2', slots: ['mon-morning'] });
  const props = optimiseAll([c1, c2], [only], []);
  const booked = props.flatMap((p) => p.plan.flatMap((x) => x.slots));
  assert.equal(booked.length, new Set(booked).size, 'a slot was assigned twice');
  assert.equal(props.filter((p) => p.complete).length, 1);
});
test('isVerified requires every step', () => {
  assert.equal(isVerified(cg()), true); assert.equal(isVerified(cg({ verification: { ...ver(), practical: false } })), false);
});

// ---------------- API flow ----------------
async function world() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mz-'));
  const env = { MOZANA_DATA_DIR: dir, SESSION_SECRET: 'x'.repeat(40), ADMIN_EMAIL: 'admin@mozana.test', ADMIN_PASSWORD: 'Admin-pass-123456' };
  const store = await makeStore(env);
  const jar = {};
  const call = async (who, method, p, body, headers = {}) => {
    const h = { 'x-requested-with': 'mozana', 'content-type': 'application/json', ...headers };
    if (jar[who]) h.cookie = jar[who];
    const res = await handle(new Request('https://t.test/api/' + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined }), { env, store, ip: '1.1.1.1' });
    const sc = res.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0];
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : await res.text() };
  };
  return { call };
}
const SL = ['mon-morning', 'tue-morning'];
test('full flow: register → profile → verify → match → propose → accept → confirm', async () => {
  const { call } = await world();
  assert.equal((await call('x', 'GET', 'me')).status, 401);
  assert.equal((await call('c', 'POST', 'register', { role: 'client', email: 'fam@test.al', password: 'short', name: 'Arben', consent: true })).status, 400);
  assert.equal((await call('c', 'POST', 'register', { role: 'client', email: 'fam@test.al', password: 'long-enough-pass', name: 'Arben', consent: true })).status, 201);
  assert.equal((await call('c', 'POST', 'register', { role: 'client', email: 'fam@test.al', password: 'long-enough-pass', name: 'Arben', consent: true })).status, 409);
  assert.equal((await call('g', 'POST', 'register', { role: 'caregiver', email: 'elira@test.al', password: 'long-enough-pass', name: 'Elira Kola', consent: true })).status, 201);
  assert.equal((await call('c', 'PUT', 'profile', { name: 'Arben Hoxha', phone: '0691234567', recipientName: 'Drita', recipientAge: 82, zone: 'qendra', needs: ['personal_care', 'mobility_transfers'], languages: ['sq'], slots: SL, consent: true })).data.complete, true);
  assert.equal((await call('g', 'PUT', 'profile', { name: 'Elira Kola', phone: '0687654321', zones: ['blloku'], skills: ['personal_care', 'mobility_transfers', 'companionship'], languages: ['sq', 'en'], experienceYears: 4, gender: 'female', slots: ['mon-morning', 'tue-morning', 'wed-morning'], maxHours: 30, transport: 'bus' })).data.complete, true);
  // roles are enforced
  assert.equal((await call('c', 'GET', 'admin/overview')).status, 403);
  assert.equal((await call('c', 'POST', 'login', { email: 'admin@mozana.test', password: 'wrong' })).status, 401);
  assert.equal((await call('a', 'POST', 'login', { email: 'admin@mozana.test', password: 'Admin-pass-123456' })).status, 200);
  const ov = (await call('a', 'GET', 'admin/overview')).data; const cid = ov.clients[0].id, gid = ov.caregivers[0].id;
  // unverified caregiver cannot be assigned
  assert.equal((await call('a', 'POST', 'admin/assign', { clientId: cid, caregiverId: gid, slots: SL })).status, 400);
  assert.equal((await call('a', 'PUT', `admin/caregiver/${gid}/verification`, { verification: ver() })).data.verified, true);
  const match = (await call('a', 'GET', `admin/match/${cid}`)).data;
  assert.equal(match.ranking[0].caregiverId, gid); assert.ok(match.plan.complete);
  const asg = await call('a', 'POST', 'admin/assign', { clientId: cid, caregiverId: gid, slots: SL });
  assert.equal(asg.status, 201); assert.equal(asg.data.status, 'proposed');
  assert.equal((await call('a', 'POST', 'admin/assign', { clientId: cid, caregiverId: gid, slots: SL })).status, 409, 'double booking must be refused');
  assert.equal((await call('a', 'POST', `admin/assignment/${asg.data.id}`, { status: 'confirmed' })).status, 400, 'cannot confirm before the caregiver accepts');
  const gme = (await call('g', 'GET', 'me')).data; assert.equal(gme.assignments[0].client.address, '', 'address hidden until confirmed');
  assert.equal((await call('g', 'POST', `assignment/${asg.data.id}/respond`, { accept: true })).data.status, 'accepted');
  assert.equal((await call('a', 'POST', `admin/assignment/${asg.data.id}`, { status: 'confirmed' })).data.status, 'confirmed');
  const cme = (await call('c', 'GET', 'me')).data; assert.equal(cme.assignments[0].status, 'confirmed'); assert.equal(cme.assignments[0].caregiver.firstName, 'Elira'); assert.equal(cme.assignments[0].caregiver.phone, undefined);
  const sch = (await call('a', 'GET', 'admin/schedule')).data; assert.equal(sch.caregivers[0].bookedHours, 10);
  const csv = await call('a', 'GET', 'admin/export.csv'); assert.match(csv.data, /Drita/);
});
test('CSRF header is required for writes; login is rate limited; account deletion works', async () => {
  const { call } = await world();
  assert.equal((await call('c', 'POST', 'register', { role: 'client', email: 'a@b.al', password: 'long-enough-pass', name: 'A', consent: true }, { 'x-requested-with': 'evil' })).status, 403);
  await call('c', 'POST', 'register', { role: 'client', email: 'a@b.al', password: 'long-enough-pass', name: 'A', consent: true });
  for (let i = 0; i < 8; i++) await call('z', 'POST', 'login', { email: 'a@b.al', password: 'nope-nope-nope' });
  assert.equal((await call('z', 'POST', 'login', { email: 'a@b.al', password: 'long-enough-pass' })).status, 429);
  assert.equal((await call('c', 'DELETE', 'account', {})).status, 200);
  assert.notEqual((await call('c2', 'POST', 'login', { email: 'a@b.al', password: 'long-enough-pass' })).status, 200, 'deleted account must not log in');
});
test('platform refuses to run without a strong SESSION_SECRET', async () => {
  const res = await handle(new Request('https://t.test/api/me'), { env: {}, store: await makeStore({ MOZANA_DATA_DIR: os.tmpdir() }) });
  assert.equal(res.status, 503);
});
test('ALL_SLOTS has 28 entries', () => assert.equal(ALL_SLOTS.length, 28));
