/* Mozana platform: family, caregiver and agency (Mozana) workspaces. Vanilla JS, CSP-safe (no inline code, no innerHTML with data). */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var CFG = null, ME = null;
  var STATUS = { proposed: 'Propozuar', accepted: 'Pranuar nga kujdestari', confirmed: 'Konfirmuar', declined: 'Refuzuar', ended: 'Përfunduar' };
  var VERIFY = [['penal', 'Certifikatë penaliteti e vlefshme'], ['references', 'Dy referenca të verifikuara me telefon'], ['interview', 'Intervistë me vlera'], ['practical', 'Provë praktike'], ['training40', '40 orë trajnim'], ['idChecked', 'Dokumenti i identitetit u kontrollua']];

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v === false || v == null) return;
      if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(el, x); }); else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function api(method, path, body) {
    var opt = { method: method, headers: { 'X-Requested-With': 'mozana' }, credentials: 'same-origin' };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch('/api/' + path, opt).then(function (r) {
      var ct = r.headers.get('content-type') || '';
      return (ct.indexOf('json') > -1 ? r.json() : r.text()).then(function (d) { if (!r.ok) { var e = new Error((d && d.error) || 'Gabim'); e.status = r.status; throw e; } return d; });
    });
  }
  function note(msg, kind) { var n = $('#pf-note'); if (!n) return; n.textContent = msg; n.className = 'pf-note ' + (kind || 'ok'); n.setAttribute('role', kind === 'err' ? 'alert' : 'status'); if (kind !== 'err') setTimeout(function () { n.textContent = ''; n.className = 'pf-note'; }, 4000); }
  function $(s, c) { return (c || document).querySelector(s); }
  var slotLabel = function (s) { var p = s.split('-'); var d = CFG.days.filter(function (x) { return x.id === p[0]; })[0], b = CFG.blocks.filter(function (x) { return x.id === p[1]; })[0]; return (d ? d.label : p[0]) + ' · ' + (b ? b.label : p[1]); };
  var zoneLabel = function (id) { var z = CFG.zones.filter(function (x) { return x.id === id; })[0]; return z ? z.name : id; };
  var skillLabel = function (id) { var z = CFG.skills.filter(function (x) { return x.id === id; })[0]; return z ? z.label : id; };

  /* ---------- form widgets ---------- */
  function field(label, input, hint) { var id = 'f' + Math.random().toString(36).slice(2, 8); input.id = id; return h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint ? h('span', { class: 'hint', text: hint }) : null); }
  function checkGroup(legend, options, selected, name) {
    var box = h('div', { class: 'checks-grid' });
    options.forEach(function (o) { var inp = h('input', { type: 'checkbox', name: name, value: o.id }); inp.checked = (selected || []).indexOf(o.id) > -1; box.appendChild(h('label', { class: 'check' }, inp, o.label)); });
    return h('fieldset', { class: 'field' }, h('legend', { text: legend }), box);
  }
  function values(root, name) { return Array.prototype.slice.call(root.querySelectorAll('input[name="' + name + '"]:checked')).map(function (i) { return i.value; }); }
  function slotGrid(selected, name) {
    var sel = selected || [];
    var table = h('table', { class: 'pf-slots' }, h('caption', { class: 'sr-only', text: 'Orari javor' }));
    var head = h('tr', null, h('th', { scope: 'col' }, h('span', { class: 'sr-only', text: 'Pjesa e ditës' })));
    CFG.days.forEach(function (d) { head.appendChild(h('th', { scope: 'col', text: d.label.replace('E ', '') })); });
    table.appendChild(h('thead', null, head));
    var tb = h('tbody');
    CFG.blocks.forEach(function (b) {
      var tr = h('tr', null, h('th', { scope: 'row', text: b.label }));
      CFG.days.forEach(function (d) { var id = d.id + '-' + b.id; var inp = h('input', { type: 'checkbox', name: name, value: id, 'aria-label': d.label + ' ' + b.label }); inp.checked = sel.indexOf(id) > -1; tr.appendChild(h('td', null, inp)); });
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    return h('fieldset', { class: 'field' }, h('legend', { text: name === 'slots' ? 'Orari javor' : 'Orari' }), h('div', { class: 'pf-scroll', role: 'region', 'aria-label': 'Tabela e orarit', tabindex: '0' }, table));
  }
  function langs(sel, name) { var map = { sq: 'Shqip', en: 'Anglisht', it: 'Italisht', el: 'Greqisht', de: 'Gjermanisht' }; return checkGroup('Gjuhët', CFG.languages.map(function (l) { return { id: l, label: map[l] || l }; }), sel, name); }
  function sel(options, value) { var s = h('select'); options.forEach(function (o) { var op = h('option', { value: o[0], text: o[1] }); if (o[0] === value) op.selected = true; s.appendChild(op); }); return s; }

  /* ---------- views ---------- */
  function shell(title, lead, body) {
    clear(app);
    app.appendChild(h('div', { class: 'pf-head' }, h('div', null, h('span', { class: 'eyebrow', text: 'Platforma Mozana' }), h('h1', { class: 'h-lg', text: title }), lead ? h('p', { class: 'lead', text: lead }) : null),
      ME ? h('div', { class: 'pf-user' }, h('span', { text: ME.profile.email || ME.profile.name }), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Dilni', onclick: logout })) : null));
    app.appendChild(h('div', { id: 'pf-note', class: 'pf-note', 'aria-live': 'polite' }));
    add(app, body);
    var hd = $('h1', app); if (hd) { hd.setAttribute('tabindex', '-1'); }
  }
  function landing() {
    ME = null;
    shell('Kujdesi i duhur, i përputhur me kujdes.', 'Familjet, kujdestarët dhe koordinatorët e Mozana-s në një vend: profile të qarta, përputhje e shpjegueshme dhe orare pa konflikte.', [
      h('div', { class: 'pf-cards' },
        card('Jam familjar', 'Krijoni profilin e prindit tuaj: nevojat, zona dhe orari. Mozana ju gjen kujdestarin më të përshtatshëm dhe ju informon çdo hap.', 'Regjistrohuni si familje', '#/regjistrohu/client'),
        card('Jam kujdestar/e', 'Krijoni profilin tuaj: aftësitë, zonat ku punoni dhe orari. Merrni propozime që përputhen me ju.', 'Regjistrohuni si kujdestar/e', '#/regjistrohu/caregiver'),
        card('Agjencia Mozana', 'Për koordinatorët: verifikimi i kujdestarëve, përputhja, orari javor dhe ndarjet.', 'Hyrje për agjencinë', '#/hyr')),
      h('p', { class: 'pf-small' }, 'Keni llogari? ', h('a', { href: '#/hyr', text: 'Hyni këtu' }), '.'),
      h('div', { class: 'callout' }, h('strong', { text: 'Si përputhen? ' }), 'Algoritmi është i shpjegueshëm, jo “kuti e zezë”: kontrollon verifikimin dhe kufizimet e forta, pastaj peshon orarin (35%), aftësitë (25%), afërsinë (15%), gjuhën (10%), përvojën (5%), kapacitetin (5%) dhe preferencat (5%). Një koordinator njerëzor vendos gjithmonë. Platforma nuk mbledh të dhëna shëndetësore dhe nuk zëvendëson kujdesin mjekësor; në urgjencë telefononi 112.')]);
  }
  function card(t, p, cta, href) { return h('div', { class: 'pf-card' }, h('h2', { text: t }), h('p', { text: p }), h('a', { class: 'btn btn-primary', href: href, text: cta })); }

  function authForm(mode, role) {
    var reg = mode === 'register';
    var email = h('input', { type: 'email', autocomplete: 'email', required: true }), pw = h('input', { type: 'password', autocomplete: reg ? 'new-password' : 'current-password', required: true, minlength: reg ? '10' : null });
    var name = h('input', { type: 'text', autocomplete: 'name' }), consent = h('input', { type: 'checkbox', id: 'pf-consent' });
    var form = h('form', { class: 'pf-form', novalidate: true, onsubmit: function (e) {
      e.preventDefault(); var body = { email: email.value, password: pw.value };
      if (reg) { body.role = role; body.name = name.value; body.consent = consent.checked; }
      api('POST', reg ? 'register' : 'login', body).then(boot).catch(function (err) { note(err.message, 'err'); });
    } },
      reg ? field('Emri dhe mbiemri', name) : null, field('Email', email), field(reg ? 'Fjalëkalimi (të paktën 10 shkronja)' : 'Fjalëkalimi', pw),
      reg ? h('div', { class: 'consent' }, consent, h('label', { for: 'pf-consent' }, 'Pranoj që Mozana t’i përpunojë të dhënat e mia për të krijuar profilin dhe për përputhjen me kujdestarë ose familje. Shihni ', h('a', { href: '/privatesia/', text: 'Politikën e privatësisë' }), '.')) : null,
      h('button', { class: 'btn btn-primary', type: 'submit', text: reg ? 'Krijo llogarinë' : 'Hyni' }));
    var title = reg ? (role === 'client' ? 'Regjistrohuni si familje' : 'Regjistrohuni si kujdestar/e') : 'Hyni në platformë';
    shell(title, reg ? 'Do të plotësoni profilin në hapin tjetër.' : null, h('div', { class: 'form-card pf-narrow' }, form, h('p', { class: 'pf-small' }, reg ? ['Keni llogari? ', h('a', { href: '#/hyr', text: 'Hyni' })] : ['Nuk keni llogari? ', h('a', { href: '#/regjistrohu/client', text: 'Familje' }), ' · ', h('a', { href: '#/regjistrohu/caregiver', text: 'Kujdestar/e' })])));
  }
  function logout() { api('POST', 'logout', {}).then(function () { ME = null; location.hash = '#/'; landing(); }); }

  function assignmentsList(list, forRole) {
    if (!list || !list.length) return h('p', { class: 'pf-small', text: forRole === 'client' ? 'Ende nuk ka propozime. Koordinatori ynë do t’ju kontaktojë sapo të gjejë përputhjen më të mirë.' : 'Ende nuk ka propozime për ju.' });
    return h('ul', { class: 'pf-list', role: 'list' }, list.map(function (a) {
      var who = forRole === 'client' ? (a.caregiver ? a.caregiver.firstName + (a.caregiver.verified ? ' ✔ i verifikuar' : '') + (a.caregiver.experienceYears > 0 ? ' · ' + a.caregiver.experienceYears + ' vjet përvojë' : '') : 'Kujdestar') : (a.client ? a.client.firstName + ' · ' + a.client.zone : 'Klient');
      var li = h('li', { class: 'pf-item' }, h('div', null, h('strong', { text: who }), h('span', { class: 'badge b-' + a.status, text: STATUS[a.status] || a.status }), h('p', { class: 'pf-small', text: a.slots.map(slotLabel).join(' · ') }),
        forRole === 'caregiver' && a.client && a.status === 'confirmed' ? h('p', { class: 'pf-small', text: 'Adresa: ' + (a.client.address || '—') + ' · Tel: ' + (a.client.phone || '—') }) : null));
      if (forRole === 'caregiver' && a.status === 'proposed') li.appendChild(h('div', { class: 'pf-actions' },
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Pranoj', onclick: function () { respond(a.id, true); } }), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Refuzoj', onclick: function () { respond(a.id, false); } })));
      return li;
    }));
  }
  function respond(id, ok) { api('POST', 'assignment/' + id + '/respond', { accept: ok }).then(function () { return boot(); }).then(function () { note(ok ? 'Faleminderit, e pranuat.' : 'U regjistrua refuzimi.'); }).catch(function (e) { note(e.message, 'err'); }); }

  function clientHome() {
    var p = ME.profile;
    var f = {
      name: h('input', { type: 'text', value: p.name || '' }), phone: h('input', { type: 'tel', value: p.phone || '' }), recipientName: h('input', { type: 'text', value: p.recipientName || '' }),
      recipientAge: h('input', { type: 'number', min: '50', max: '110', value: p.recipientAge || '' }),
      zone: sel([['', 'Zgjidhni…']].concat(CFG.zones.map(function (z) { return [z.id, z.name]; })), p.zone), address: h('input', { type: 'text', value: p.address || '', autocomplete: 'street-address' }),
      mobility: sel([['independent', 'Lëviz vetë'], ['some_help', 'Ka nevojë për pak ndihmë'], ['limited', 'Lëvizje shumë e kufizuar']], p.mobility),
      genderPref: sel([['any', 'Pa preferencë'], ['female', 'Kujdestare grua'], ['male', 'Kujdestar burrë']], p.genderPref), startDate: h('input', { type: 'date', value: p.startDate || '' }), notes: h('textarea', { rows: '3', maxlength: '400' }), genderRequired: h('input', { type: 'checkbox' })
    };
    f.notes.value = p.notes || ''; f.genderRequired.checked = !!p.genderRequired;
    var needs = checkGroup('Çfarë ndihme duhet?', CFG.skills, p.needs, 'needs'), lg = langs(p.languages && p.languages.length ? p.languages : ['sq'], 'languages'), grid = slotGrid(p.slots, 'slots');
    var form = h('form', { class: 'pf-form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var body = { name: f.name.value, phone: f.phone.value, recipientName: f.recipientName.value, recipientAge: f.recipientAge.value, zone: f.zone.value, address: f.address.value, mobility: f.mobility.value, genderPref: f.genderPref.value, genderRequired: f.genderRequired.checked, startDate: f.startDate.value, notes: f.notes.value, needs: values(form, 'needs'), languages: values(form, 'languages'), slots: values(form, 'slots') };
      api('PUT', 'profile', body).then(function (r) { return boot().then(function () { note(r.complete ? 'Profili u ruajt. Koordinatori do t’ju kontaktojë.' : 'U ruajt. Plotësoni emrin, kontaktin, zonën, nevojat dhe orarin për përputhje.'); }); }).catch(function (er) { note(er.message, 'err'); });
    } },
      h('div', { class: 'row-2' }, field('Emri juaj', f.name), field('Telefon', f.phone)),
      h('div', { class: 'row-2' }, field('Emri i personit që do kujdesemi', f.recipientName), field('Mosha e tij/saj', f.recipientAge)),
      h('div', { class: 'row-2' }, field('Zona e shtëpisë', f.zone), field('Adresa (e dukshme vetëm për kujdestarin e konfirmuar)', f.address)),
      field('Lëvizja', f.mobility, 'Vetëpërshkrim, jo vlerësim mjekësor.'), needs, grid, lg,
      h('div', { class: 'row-2' }, field('Preferenca për gjininë', f.genderPref), field('Data e fillimit', f.startDate)),
      h('label', { class: 'check' }, f.genderRequired, 'Gjinia e zgjedhur është e domosdoshme'),
      field('Shënime (mos shkruani të dhëna shëndetësore të detajuara)', f.notes), h('button', { class: 'btn btn-primary', type: 'submit', text: 'Ruaj profilin' }));
    shell('Profili i familjes', 'Sa më të qarta nevojat dhe orari, aq më mirë përputhja.', [
      h('section', { class: 'form-card' }, h('h2', { text: 'Propozimet për prindin tuaj' }), assignmentsList(ME.assignments, 'client')),
      h('section', { class: 'form-card' }, h('h2', { text: 'Profili' }), form), accountBox()]);
  }
  function caregiverHome() {
    var p = ME.profile;
    var f = { name: h('input', { type: 'text', value: p.name || '' }), phone: h('input', { type: 'tel', value: p.phone || '' }), exp: h('input', { type: 'number', min: '0', max: '50', value: p.experienceYears || 0 }), max: h('input', { type: 'number', min: '0', max: '80', value: p.maxHours == null ? 40 : p.maxHours }),
      gender: sel([['female', 'Grua'], ['male', 'Burrë'], ['other', 'Tjetër / pa e deklaruar']], p.gender), transport: sel([['bus', 'Transport publik'], ['car', 'Makinë'], ['walk', 'Në këmbë']], p.transport), cert: h('input', { type: 'text', value: p.certifications || '' }), bio: h('textarea', { rows: '3', maxlength: '500' }) };
    f.bio.value = p.bio || '';
    var zones = checkGroup('Zonat ku mund të punoni', CFG.zones.map(function (z) { return { id: z.id, label: z.name }; }), p.zones, 'zones'), skills = checkGroup('Aftësitë tuaja', CFG.skills, p.skills, 'skills'), lg = langs(p.languages, 'languages'), grid = slotGrid(p.slots, 'slots');
    var form = h('form', { class: 'pf-form', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var body = { name: f.name.value, phone: f.phone.value, experienceYears: f.exp.value, maxHours: f.max.value, gender: f.gender.value, transport: f.transport.value, certifications: f.cert.value, bio: f.bio.value, zones: values(form, 'zones'), skills: values(form, 'skills'), languages: values(form, 'languages'), slots: values(form, 'slots') };
      api('PUT', 'profile', body).then(function (r) { return boot().then(function () { note(r.complete ? 'Profili u ruajt.' : 'U ruajt. Plotësoni emrin, telefonin, zonat, aftësitë dhe orarin.'); }); }).catch(function (er) { note(er.message, 'err'); });
    } },
      h('div', { class: 'row-2' }, field('Emri dhe mbiemri', f.name), field('Telefon / WhatsApp', f.phone)),
      h('div', { class: 'row-2' }, field('Vite përvojë në kujdes', f.exp), field('Maksimumi i orëve në javë', f.max)),
      h('div', { class: 'row-2' }, field('Gjinia', f.gender), field('Si lëvizni', f.transport)), zones, skills, lg, grid,
      field('Çertifikata ose trajnime (opsionale)', f.cert), field('Pak për ju (opsionale)', f.bio), h('button', { class: 'btn btn-primary', type: 'submit', text: 'Ruaj profilin' }));
    shell('Profili i kujdestarit', null, [
      h('section', { class: 'form-card' }, h('h2', { text: 'Statusi i verifikimit' }), h('p', null, ME.verified ? h('span', { class: 'badge b-confirmed', text: 'Verifikuar plotësisht ✔' }) : h('span', { class: 'badge b-proposed', text: 'Në pritje të verifikimit' })), h('p', { class: 'pf-small', text: 'Verifikimi bëhet nga Mozana (certifikatë penaliteti, referenca, intervistë, provë praktike, 40 orë trajnim, dokument identiteti). Vetëm kujdestarët e verifikuar marrin propozime.' })),
      h('section', { class: 'form-card' }, h('h2', { text: 'Propozimet dhe orari juaj' }), assignmentsList(ME.assignments, 'caregiver')),
      h('section', { class: 'form-card' }, h('h2', { text: 'Profili' }), form), accountBox()]);
  }
  function accountBox() {
    return h('section', { class: 'form-card' }, h('h2', { text: 'Të dhënat tuaja' }), h('p', { class: 'pf-small', text: 'Mund t’i shkarkoni ose t’i fshini të dhënat tuaja në çdo kohë.' }), h('div', { class: 'pf-actions' },
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Shkarko të dhënat (JSON)', onclick: function () { api('GET', 'export').then(function (d) { var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })), download: 'mozana-te-dhenat.json' }); document.body.appendChild(a); a.click(); document.body.removeChild(a); }); } }),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Fshij llogarinë', onclick: function () { if (confirm('Të fshihet llogaria dhe të gjitha të dhënat? Kjo nuk kthehet.')) api('DELETE', 'account', {}).then(function () { ME = null; location.hash = '#/'; landing(); }); } })));
  }

  /* ---------- agency ---------- */
  var tab = 'overview';
  function agencyHome() {
    return api('GET', 'admin/overview').then(function (ov) {
      var tabs = [['overview', 'Përmbledhje'], ['clients', 'Familjet'], ['caregivers', 'Kujdestarët'], ['match', 'Përputhja'], ['optimise', 'Optimizimi'], ['schedule', 'Orari'], ['assignments', 'Ndarjet']];
      var nav = h('div', { class: 'pf-tabs', role: 'tablist' }, tabs.map(function (t) { return h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === t[0]), class: 'pf-tab', text: t[1], onclick: function () { tab = t[0]; agencyHome(); } }); }));
      var body = h('div', { class: 'pf-panel', role: 'tabpanel' });
      shell('Paneli i agjencisë', 'Verifikoni kujdestarët, përputhni familjet dhe ndiqni orarin.', [nav, body]);
      ({ overview: tOverview, clients: tClients, caregivers: tCaregivers, match: tMatch, optimise: tOptimise, schedule: tSchedule, assignments: tAssignments }[tab])(body, ov);
    }).catch(function (e) { note(e.message, 'err'); });
  }
  function table(cols, rows) { return h('div', { class: 'pf-scroll', role: 'region', tabindex: '0', 'aria-label': 'Tabelë' }, h('table', { class: 'pf-table' }, h('thead', null, h('tr', null, cols.map(function (c) { return h('th', { scope: 'col', text: c }); }))), h('tbody', null, rows.map(function (r) { return h('tr', null, r.map(function (c) { return h('td', null, c); })); })))); }
  function tOverview(b, ov) {
    var c = ov.counts;
    b.appendChild(h('div', { class: 'pf-stats' }, [['Familje', c.clients], ['Kujdestarë', c.caregivers], ['Të verifikuar', c.verified], ['Propozuar', c.proposed], ['Pranuar', c.accepted], ['Konfirmuar', c.confirmed]].map(function (s) { return h('div', { class: 'pf-stat' }, h('strong', { text: String(s[1]) }), h('span', { text: s[0] })); })));
    b.appendChild(h('p', { class: 'pf-small', text: 'Rrjedha: kujdestari verifikohet → përputhja → propozim → kujdestari pranon → ju konfirmoni → familja e sheh.' }));
    b.appendChild(h('a', { class: 'btn btn-ghost btn-sm', href: '/api/admin/export.csv', text: 'Shkarko ndarjet (CSV)' }));
  }
  function tClients(b, ov) { b.appendChild(table(['Familja', 'Personi', 'Zona', 'Profili', 'Orare të mbuluara', 'Kontakt'], ov.clients.map(function (c) { return [c.name, c.recipientName || '—', c.zone || '—', c.complete ? 'Kompletuar' : 'I paplotë', c.coveredSlots + ' / ' + c.needSlots, (c.phone || '') + ' ' + (c.email || '')]; }))); }
  function tCaregivers(b, ov) {
    ov.caregivers.forEach(function (c) {
      var boxes = VERIFY.map(function (v) { var i = h('input', { type: 'checkbox', name: 'v-' + c.id, value: v[0] }); i.checked = !!(c.verification && c.verification[v[0]]); return h('label', { class: 'check' }, i, v[1]); });
      b.appendChild(h('section', { class: 'form-card pf-cg' }, h('h2', { text: c.name || '(pa emër)' }), h('p', { class: 'pf-small', text: [c.zones.join(', ') || '—', c.experienceYears + ' vjet', 'Orë: ' + c.bookedHours + '/' + c.maxHours, c.phone || '', c.email || ''].join(' · ') }),
        h('p', { class: 'pf-small', text: 'Aftësi: ' + (c.skills.map(skillLabel).join(', ') || '—') }), h('div', { class: 'checks-grid' }, boxes),
        h('div', { class: 'pf-actions' }, h('span', { class: 'badge ' + (c.verified ? 'b-confirmed' : 'b-proposed'), text: c.verified ? 'Verifikuar ✔' : 'Në pritje' }),
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Ruaj verifikimin', onclick: function (e) { var v = {}; VERIFY.forEach(function (x, i) { v[x[0]] = boxes[i].querySelector('input').checked; }); api('PUT', 'admin/caregiver/' + c.id + '/verification', { verification: v }).then(agencyHome).then(function () { note('U ruajt.'); }).catch(function (er) { note(er.message, 'err'); }); } }))));
    });
    if (!ov.caregivers.length) b.appendChild(h('p', { text: 'Ende nuk ka kujdestarë të regjistruar.' }));
  }
  function matchResult(box, cid, d) {
    clear(box);
    box.appendChild(h('h3', { text: 'Plani me më pak kujdestarë të ndryshëm për ' + d.client.name }));
    if (!d.plan.plan.length) box.appendChild(h('p', { text: 'Asnjë kujdestar i verifikuar nuk mbulon orare.' }));
    d.plan.plan.forEach(function (x) {
      box.appendChild(h('div', { class: 'pf-item' }, h('div', null, h('strong', { text: x.name + ' · ' + x.score + '/100' }), h('p', { class: 'pf-small', text: x.slots.map(slotLabel).join(' · ') })),
        h('div', { class: 'pf-actions' }, h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Propozo', onclick: function () { api('POST', 'admin/assign', { clientId: cid, caregiverId: x.caregiverId, slots: x.slots }).then(agencyHome).then(function () { note('Propozimi u dërgua te kujdestari.'); }).catch(function (e) { note(e.message, 'err'); }); } }))));
    });
    if (d.plan.uncovered.length) box.appendChild(h('p', { class: 'pf-warn', text: 'Pa mbulim: ' + d.plan.uncovered.map(slotLabel).join(' · ') }));
    box.appendChild(h('h3', { text: 'Renditja e kujdestarëve' }));
    box.appendChild(table(['Kujdestari', 'Pikë', 'Mbulim', 'Distanca', 'Pse', 'Kujdes'], d.ranking.map(function (r) { return [r.name + (r.eligible ? '' : ' (jo i pranueshëm)'), String(r.score), Math.round(r.coverage * 100) + '%', r.distanceKm + ' km', r.reasons.join('; '), r.flags.join('; ')]; })));
  }
  function tMatch(b, ov) {
    var s = sel([['', 'Zgjidhni familjen…']].concat(ov.clients.filter(function (c) { return c.complete; }).map(function (c) { return [c.id, (c.recipientName || c.name) + ' · ' + (c.zone || '')]; })), '');
    var out = h('div', { class: 'pf-result', 'aria-live': 'polite' });
    s.addEventListener('change', function () { if (!s.value) { clear(out); return; } api('GET', 'admin/match/' + s.value).then(function (d) { matchResult(out, s.value, d); }).catch(function (e) { note(e.message, 'err'); }); });
    b.appendChild(field('Familja', s)); b.appendChild(out);
  }
  function tOptimise(b) {
    var out = h('div', { class: 'pf-result', 'aria-live': 'polite' });
    b.appendChild(h('p', { text: 'Llogarit propozime për të gjitha familjet me orare të pambuluara: familjet më të vështira së pari, pa dyfishuar kujdestarë dhe me kapacitet të respektuar.' }));
    b.appendChild(h('button', { class: 'btn btn-primary', type: 'button', text: 'Llogarit propozimet', onclick: function () {
      api('GET', 'admin/optimise').then(function (d) {
        clear(out); if (!d.proposals.length) { out.appendChild(h('p', { text: 'Të gjitha orarët janë të mbuluara.' })); return; }
        var items = [];
        d.proposals.forEach(function (p) {
          out.appendChild(h('div', { class: 'pf-item' }, h('div', null, h('strong', { text: (p.recipientName || p.clientName) + ' → ' + (p.plan.map(function (x) { return x.name; }).join(' + ') || 'asnjë kujdestar') }), h('p', { class: 'pf-small', text: p.plan.map(function (x) { return x.name + ': ' + x.slots.map(slotLabel).join(', '); }).join(' | ') }), p.uncovered.length ? h('p', { class: 'pf-warn', text: 'Pa mbulim: ' + p.uncovered.map(slotLabel).join(', ') }) : null)));
          p.plan.forEach(function (x) { items.push({ clientId: p.clientId, caregiverId: x.caregiverId, slots: x.slots }); });
        });
        if (items.length) out.appendChild(h('button', { class: 'btn btn-primary', type: 'button', text: 'Dërgo të gjitha propozimet (' + items.length + ')', onclick: function () { api('POST', 'admin/assign-bulk', { items: items }).then(function (r) { var e = r.results.filter(function (x) { return x.error; }).length; return agencyHome().then(function () { note('U dërguan ' + (r.results.length - e) + ' propozime' + (e ? ', ' + e + ' me gabim.' : '.'), e ? 'err' : 'ok'); }); }); } }));
      }).catch(function (e) { note(e.message, 'err'); });
    } }));
    b.appendChild(out);
  }
  function tSchedule(b) {
    api('GET', 'admin/schedule').then(function (d) {
      if (!d.caregivers.length) { b.appendChild(h('p', { text: 'Ende nuk ka kujdestarë të verifikuar.' })); return; }
      if (d.conflicts.length) b.appendChild(h('div', { class: 'pf-warn', role: 'alert' }, h('strong', { text: 'Konflikte: ' }), d.conflicts.map(function (c) { var n = (d.caregivers.filter(function (x) { return x.id === c.caregiverId; })[0] || {}).name; return n + ' · ' + slotLabel(c.slot) + (c.type === 'double' ? ' (dyfishim)' : ' (udhëtim ≈' + c.minutes + ' min)'); }).join('; ')));
      d.caregivers.forEach(function (c) {
        var by = {}; c.booked.forEach(function (a) { a.slots.forEach(function (s) { by[s] = a; }); });
        var tb = h('tbody'); CFG.blocks.forEach(function (bl) { var tr = h('tr', null, h('th', { scope: 'row', text: bl.label })); CFG.days.forEach(function (dy) { var id = dy.id + '-' + bl.id, a = by[id]; tr.appendChild(h('td', { class: a ? 'cell-' + a.status : (c.available.indexOf(id) > -1 ? 'cell-free' : 'cell-off'), text: a ? (a.client || '').split(' ')[0] : (c.available.indexOf(id) > -1 ? 'lirë' : '') })); }); tb.appendChild(tr); });
        b.appendChild(h('section', { class: 'form-card' }, h('h2', { text: c.name + ' · ' + c.bookedHours + '/' + c.maxHours + ' orë' }), h('div', { class: 'pf-scroll', role: 'region', tabindex: '0', 'aria-label': 'Orari i ' + c.name }, h('table', { class: 'pf-table pf-sched' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, h('span', { class: 'sr-only', text: 'Pjesa' })), CFG.days.map(function (x) { return h('th', { scope: 'col', text: x.label.replace('E ', '') }); }))), tb))));
      });
    }).catch(function (e) { note(e.message, 'err'); });
  }
  function tAssignments(b, ov) {
    if (!ov.assignments.length) { b.appendChild(h('p', { text: 'Ende nuk ka ndarje.' })); return; }
    b.appendChild(h('ul', { class: 'pf-list', role: 'list' }, ov.assignments.map(function (a) {
      var acts = [];
      if (a.status === 'accepted') acts.push(h('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Konfirmo', onclick: function () { api('POST', 'admin/assignment/' + a.id, { status: 'confirmed' }).then(agencyHome).catch(function (e) { note(e.message, 'err'); }); } }));
      if (a.status === 'confirmed') acts.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Mbyll', onclick: function () { api('POST', 'admin/assignment/' + a.id, { status: 'ended' }).then(agencyHome); } }));
      acts.push(h('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Fshij', onclick: function () { if (confirm('Të fshihet kjo ndarje?')) api('DELETE', 'admin/assignment/' + a.id).then(agencyHome); } }));
      return h('li', { class: 'pf-item' }, h('div', null, h('strong', { text: (a.clientName || '?') + ' ↔ ' + (a.caregiverName || '?') }), h('span', { class: 'badge b-' + a.status, text: STATUS[a.status] || a.status }), h('p', { class: 'pf-small', text: a.slots.map(slotLabel).join(' · ') })), h('div', { class: 'pf-actions' }, acts));
    })));
  }

  /* ---------- boot & routing ---------- */
  function route() {
    var hash = location.hash || '#/'; var m = hash.match(/^#\/regjistrohu\/(client|caregiver)$/);
    if (ME) { if (ME.profile.role === 'client') clientHome(); else if (ME.profile.role === 'caregiver') caregiverHome(); else agencyHome(); return; }
    if (m) authForm('register', m[1]); else if (hash === '#/hyr') authForm('login'); else landing();
  }
  function boot() {
    return api('GET', 'me').then(function (me) { ME = me; route(); }).catch(function (e) { ME = null; if (e.status && e.status !== 401) { shell('Platforma nuk është gati', e.message, null); return; } route(); });
  }
  window.addEventListener('hashchange', route);
  api('GET', 'config').then(function (c) {
    CFG = c;
    if (!c.configured) { shell('Platforma po përgatitet', 'Lidhja me bazën e të dhënave nuk është konfiguruar ende. Provoni përsëri së shpejti ose na shkruani.', null); return; }
    boot();
  }).catch(function () { shell('Platforma nuk u ngarkua', 'Provoni përsëri pas pak.', null); });
})();
