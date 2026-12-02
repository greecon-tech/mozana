/* Mozana — site behaviour. Vanilla JS, no dependencies, CSP-safe (no inline code). */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var lang = (root.getAttribute('lang') || 'sq').slice(0, 2);
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var reduceMotion = function () {
    return root.getAttribute('data-motion') === 'reduce' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  var T = {
    sq: {
      required: 'Ky fushë është e detyrueshme.',
      name: 'Shkruani emrin tuaj (të paktën 2 shkronja).',
      phone: 'Shkruani një numër telefoni të vlefshëm (p.sh. +355 69 000 0000).',
      email: 'Shkruani një email të vlefshëm ose lëreni bosh.',
      emailReq: 'Shkruani një email të vlefshëm.',
      consent: 'Ju lutemi pranoni përpunimin e të dhënave për t’ju kontaktuar.',
      sending: 'Po dërgohet…',
      error: 'Dërgimi nuk u krye. Ju lutemi provoni përsëri pas pak.',
      nothing: 'Zgjidhni çfarë ju shqetëson dhe do t’ju tregojmë nga të filloni.',
      hours: 'Orët e rekomanduara (orientuese)',
      cta: 'Kërkoni vizitën falas me këtë zgjedhje',
      disc: 'Ky është një orientim, jo vlerësim mjekësor. Vizita paraprake e konfirmon nevojën reale.',
      yourPick: 'Sipas zgjedhjes suaj, rekomandojmë:',
      waHello: 'Përshëndetje Mozana! Sapo plotësova formularin në faqe:',
      waFallback: 'Na shkruani direkt në WhatsApp.',
      sizeLabel: 'Madhësia e tekstit'
    },
    en: {
      required: 'This field is required.',
      name: 'Please enter your name (at least 2 letters).',
      phone: 'Please enter a valid phone number (e.g. +355 69 000 0000).',
      email: 'Please enter a valid email or leave it empty.',
      emailReq: 'Please enter a valid email address.',
      consent: 'Please agree to the processing of your data so we can contact you.',
      sending: 'Sending…',
      error: 'We could not send your request. Please try again in a moment.',
      waHello: 'Hello Mozana! I just filled in the form on your website:',
      waFallback: 'Message us directly on WhatsApp.',
      sizeLabel: 'Text size'
    }
  }[lang] || {};

  /* ---------- Footer year ---------- */
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- Header scroll state ---------- */
  var header = $('.site-header');
  function onScroll() { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mobile menu (accessible, focus-trapped) ---------- */
  var menu = $('#mobile-menu');
  var menuBtn = $('#menu-btn');
  var lastFocus = null;
  function focusables(c) {
    return $$('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])', c).filter(function (e) { return e.offsetParent !== null; });
  }
  function openMenu() {
    if (!menu) return;
    lastFocus = doc.activeElement;
    menu.classList.add('is-open');
    doc.body.classList.add('menu-open');
    menuBtn.setAttribute('aria-expanded', 'true');
    var f = focusables(menu); if (f[0]) f[0].focus();
  }
  function closeMenu() {
    if (!menu) return;
    menu.classList.remove('is-open');
    doc.body.classList.remove('menu-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    if (lastFocus) lastFocus.focus();
  }
  if (menu && menuBtn) {
    menuBtn.addEventListener('click', openMenu);
    $$('[data-menu-close]', menu).forEach(function (b) { b.addEventListener('click', closeMenu); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { if (a.getAttribute('href').charAt(0) === '#' || a.getAttribute('href').indexOf('#') > -1) closeMenu(); }); });
    doc.addEventListener('keydown', function (e) {
      if (!menu.classList.contains('is-open')) return;
      if (e.key === 'Escape') { closeMenu(); return; }
      if (e.key === 'Tab') {
        var f = focusables(menu); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------- Header fit: switch to the menu button whenever the links would not fit (large text, narrow window) ---------- */
  var headerBar = $('.site-header .container');
  var fitQueued = false;
  function fitNav() {
    fitQueued = false;
    if (!headerBar) return;
    root.classList.remove('nav-collapsed');
    if (headerBar.scrollWidth > headerBar.clientWidth + 1) root.classList.add('nav-collapsed');
    if (menu && menuBtn && menuBtn.offsetParent === null && menu.classList.contains('is-open')) closeMenu();
  }
  function queueFit() { if (!fitQueued) { fitQueued = true; window.requestAnimationFrame(fitNav); } }
  fitNav();
  window.addEventListener('resize', queueFit);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(queueFit);

  /* ---------- In-page anchors: move focus for keyboard & screen-reader users ---------- */
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function () {
      var id = a.getAttribute('href').slice(1);
      var t = id && doc.getElementById(id);
      if (!t) return;
      if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
      window.setTimeout(function () { t.focus({ preventScroll: true }); }, reduceMotion() ? 0 : 450);
    });
  });

  /* ---------- Active nav link ---------- */
  var navLinks = $$('.nav-links a[href^="#"]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var map = {};
    navLinks.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && map[en.target.id]) {
          navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
          map[en.target.id].setAttribute('aria-current', 'true');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = doc.getElementById(id); if (s) navIO.observe(s); });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealEls = $$('.reveal, .timeline, .verify-list');
  $$('[data-stagger]').forEach(function (grid) {
    $$(':scope > *', grid).forEach(function (c, i) { c.classList.add('reveal'); c.style.setProperty('--d', (i * 90) + 'ms'); revealEls.push(c); });
  });
  if ('IntersectionObserver' in window && !reduceMotion()) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); } });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Sticky mobile CTA ---------- */
  var sticky = $('.sticky-cta');
  var form = $('#waitlist-form');
  var hero = $('.hero');
  if (sticky && 'IntersectionObserver' in window) {
    var heroGone = false, formVisible = false;
    var upd = function () { sticky.classList.toggle('is-on', heroGone && !formVisible); };
    if (hero) new IntersectionObserver(function (e) { heroGone = !e[0].isIntersecting; upd(); }).observe(hero);
    var wl = $('#lista') || $('#waitlist');
    if (wl) new IntersectionObserver(function (e) { formVisible = e[0].isIntersecting; upd(); }, { threshold: 0.2 }).observe(wl);
  }

  /* ---------- Accessibility panel ---------- */
  var a11yBtn = $('#a11y-toggle'), a11yPanel = $('#a11y-panel');
  var prefs = { size: 0, contrast: false, motion: false };
  try { var saved = JSON.parse(localStorage.getItem('mozana-a11y') || '{}'); prefs.size = saved.size || 0; prefs.contrast = !!saved.contrast; prefs.motion = !!saved.motion; } catch (e) { /* ignore */ }
  function applyPrefs(save) {
    root.style.setProperty('--text-scale', [1, 1.15, 1.3][prefs.size] || 1);
    if (prefs.contrast) root.setAttribute('data-contrast', 'high'); else root.removeAttribute('data-contrast');
    if (prefs.motion) root.setAttribute('data-motion', 'reduce'); else root.removeAttribute('data-motion');
    $$('[data-size]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-size')) === prefs.size)); });
    $$('[data-switch="contrast"]').forEach(function (b) { b.setAttribute('aria-pressed', String(prefs.contrast)); b.textContent = prefs.contrast ? (lang === 'sq' ? 'Aktiv' : 'On') : (lang === 'sq' ? 'Joaktiv' : 'Off'); });
    $$('[data-switch="motion"]').forEach(function (b) { b.setAttribute('aria-pressed', String(prefs.motion)); b.textContent = prefs.motion ? (lang === 'sq' ? 'Aktiv' : 'On') : (lang === 'sq' ? 'Joaktiv' : 'Off'); });
    if (save) { try { localStorage.setItem('mozana-a11y', JSON.stringify(prefs)); } catch (e) { /* ignore */ } }
    queueFit();
  }
  if (a11yBtn && a11yPanel) {
    applyPrefs(false);
    var toggleA11y = function (open) {
      var isOpen = open === undefined ? !a11yPanel.classList.contains('is-open') : open;
      a11yPanel.classList.toggle('is-open', isOpen);
      a11yBtn.setAttribute('aria-expanded', String(isOpen));
    };
    a11yBtn.addEventListener('click', function () { toggleA11y(); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && a11yPanel.classList.contains('is-open')) { toggleA11y(false); a11yBtn.focus(); } });
    doc.addEventListener('click', function (e) { if (!e.target.closest('.a11y')) toggleA11y(false); });
    $$('[data-size]').forEach(function (b) { b.addEventListener('click', function () { prefs.size = Number(b.getAttribute('data-size')); applyPrefs(true); }); });
    $$('[data-switch]').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-switch'); prefs[k] = !prefs[k]; applyPrefs(true); }); });
    var reset = $('#a11y-reset');
    if (reset) reset.addEventListener('click', function () { prefs = { size: 0, contrast: false, motion: false }; applyPrefs(true); });
  }

  /* ---------- Care-needs finder (Albanian page) ---------- */
  var finder = $('#finder');
  if (finder && lang === 'sq') {
    var MODS = {
      shoqerim: { t: 'Shoqërim', icon: 'i-heart', why: 'Prani, bisedë, shëtitje dhe mbikëqyrje e lehtë.', h: '2–4 orë në ditë' },
      baze: { t: 'Kujdes Bazë', icon: 'i-home', why: 'Ndihmë në higjienë, ushqim dhe lëvizje, me respekt për privatësinë.', h: '4–8 orë në ditë' },
      plus: { t: 'Kujdes Plus', icon: 'i-shield', why: 'Mbështetje më e thellë për lëvizje të kufizuar ose rrezik rënieje.', h: '6–10 orë në ditë' },
      memorie: { t: 'Kujdes Memorie', icon: 'i-memory', why: 'Rutinë, siguri dhe komunikim i qetë për harresë ose demencë.', h: '6–12 orë në ditë, me turne' },
      pas: { t: 'Pas spitalit / Pushim', icon: 'i-calendar', why: 'Mbështetje afatshkurtër (2–8 javë) me plan kthimi në shtëpi.', h: 'orë intensive në javët e para' },
      prania: { t: 'Prania (diaspora)', icon: 'i-globe', why: 'Raport, koordinim dhe prani kur jeni jashtë vendit.', h: 'raport javor ose ditor' }
    };
    var RULES = {
      n_shoqerim: ['shoqerim'], n_higjiena: ['baze'], n_ushqim: ['baze'], n_levizje: ['baze'],
      n_renie: ['plus'], n_harresa: ['memorie'], n_spital: ['pas'], n_pushim: ['pas'], n_jashte: ['prania'], n_ilace: ['shoqerim']
    };
    var resBox = $('#finder-result');
    var order = ['shoqerim', 'baze', 'plus', 'memorie', 'pas', 'prania'];
    var render = function () {
      var picked = $$('input[name="need"]:checked', finder).map(function (i) { return i.value; });
      if (!picked.length) {
        resBox.innerHTML = '<h3>' + T.yourPick.replace(':', '') + '</h3><p class="res-empty">' + T.nothing + '</p>';
        return;
      }
      var set = {};
      picked.forEach(function (p) { (RULES[p] || []).forEach(function (m) { set[m] = true; }); });
      // If a deeper level is present, drop the lighter ones that it already includes.
      if (set.plus) { delete set.shoqerim; }
      if (set.memorie) { delete set.shoqerim; }
      var mods = order.filter(function (m) { return set[m]; });
      var flags = [];
      if (picked.indexOf('n_renie') > -1 || picked.indexOf('n_harresa') > -1) flags.push('Për rrezik rënieje ose harresë, vizita paraprake bëhet me koordinator me përvojë shëndetësore.');
      if (picked.indexOf('n_ilace') > -1) flags.push('Kujdestari kujton terapitë sipas listës së mjekut; nuk i përgatit dhe nuk i jep ilaçet.');
      var html = '<h3>' + T.yourPick.replace(':', '') + '</h3><ul class="res-list">';
      mods.forEach(function (m) {
        html += '<li><svg class="icon" aria-hidden="true"><use href="#' + MODS[m].icon + '"/></svg><div><strong>' + MODS[m].t + '</strong><small>' + MODS[m].why + '</small></div></li>';
      });
      html += '</ul>';
      var lead = mods.filter(function (m) { return m !== 'prania' && m !== 'pas'; });
      var main = lead.length ? MODS[lead[lead.length - 1]] : MODS[mods[0]];
      html += '<p class="res-hours">' + T.hours + ': <b>' + main.h + '</b></p>';
      flags.forEach(function (f) { html += '<p class="disclaimer">• ' + f + '</p>'; });
      html += '<p class="disclaimer">' + T.disc + '</p>';
      html += '<a class="btn btn-sky" href="#lista" data-apply-finder>' + T.cta + '<svg class="icon icon-arrow" aria-hidden="true"><use href="#i-arrow"/></svg></a>';
      resBox.innerHTML = html;
      resBox.setAttribute('data-mods', mods.join(','));
    };
    finder.addEventListener('change', render);
    render();
    resBox.addEventListener('click', function (e) {
      var a = e.target.closest('[data-apply-finder]');
      if (!a) return;
      var mods = (resBox.getAttribute('data-mods') || '').split(',');
      $$('input[name="ndihma"]').forEach(function (c) { c.checked = mods.indexOf(c.getAttribute('data-mod')) > -1; });
    });
  }

  /* ---------- Forms (Netlify Forms, progressive enhancement) ---------- */
  function fieldWrap(el) { return el.closest('.field') || el.closest('.consent'); }
  function setErr(el, msg) {
    var w = fieldWrap(el); if (!w) return;
    w.classList.add('has-error');
    var err = $('.err', w);
    if (err) { var s = $('span', err); if (s) s.textContent = msg; }
    el.setAttribute('aria-invalid', 'true');
  }
  function clearErr(el) {
    var w = fieldWrap(el); if (!w) return;
    w.classList.remove('has-error');
    el.removeAttribute('aria-invalid');
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PHONE_RE = /^[+0-9][0-9 ()\-./]{6,}$/;
  function validate(f) {
    var ok = true, first = null;
    var fail = function (el, msg) { setErr(el, msg); ok = false; if (!first) first = el; };
    $$('[data-v]', f).forEach(function (el) {
      clearErr(el);
      var v = (el.type === 'checkbox') ? el.checked : (el.value || '').trim();
      var rule = el.getAttribute('data-v');
      // Rules: name · phone (required) · phone? (optional) · email (optional) · email! (required) · required · consent
      if (rule === 'name' && (!v || v.length < 2)) fail(el, T.name);
      else if (rule === 'phone' && (!v || !PHONE_RE.test(v))) fail(el, T.phone);
      else if (rule === 'phone?' && v && !PHONE_RE.test(v)) fail(el, T.phone);
      else if (rule === 'email' && v && !EMAIL_RE.test(v)) fail(el, T.email);
      else if (rule === 'email!' && (!v || !EMAIL_RE.test(v))) fail(el, T.emailReq);
      else if (rule === 'required' && !v) fail(el, T.required);
      else if (rule === 'consent' && !v) fail(el, T.consent);
    });
    if (first) first.focus();
    return ok;
  }
  function encode(f) {
    var p = new URLSearchParams();
    $$('input,select,textarea', f).forEach(function (el) {
      if (!el.name) return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      p.append(el.name, el.value);
    });
    return p.toString();
  }
  /* WhatsApp handoff: the filled-in form becomes a ready-to-send message */
  function labelOf(el) {
    var l = el.id && $('label[for="' + el.id + '"]', doc);
    if (!l) { var fs = el.closest('fieldset'); l = fs && $('legend', fs); }
    if (!l) return el.name;
    var c = l.cloneNode(true);
    $$('.opt,.hint', c).forEach(function (n) { n.textContent = ''; });
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  function waLink(f) {
    var num = f.getAttribute('data-wa') || '355682943495';
    var skip = { 'form-name': 1, 'page': 1, 'bot-field': 1 };
    var groups = {}, order = [];
    $$('input,select,textarea', f).forEach(function (el) {
      if (!el.name || skip[el.name] || el.getAttribute('data-v') === 'consent') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      var v = (el.value || '').trim(); if (!v) return;
      var k = labelOf(el);
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(v.slice(0, 400));
    });
    var lines = [T.waHello];
    order.forEach(function (k) { lines.push(k + ': ' + groups[k].join(', ')); });
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(lines.join('\n'));
  }
  $$('form[data-netlify-ajax]').forEach(function (f) {
    $$('input,select,textarea', f).forEach(function (el) {
      el.addEventListener('input', function () { clearErr(el); });
      el.addEventListener('change', function () { clearErr(el); });
    });
    var pg = $('input[name="page"]', f); if (pg) pg.value = location.pathname;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var status = $('.form-status', f.parentNode);
      if (status) { status.classList.remove('is-error'); status.textContent = ''; }
      if (!validate(f)) return;
      var btn = $('button[type="submit"]', f);
      var label = btn.innerHTML;
      btn.disabled = true; btn.textContent = T.sending;
      var waUrl = waLink(f);
      var done = function (ok) {
        var card = f.closest('.form-card');
        if (ok) {
          card.classList.add('is-done');
          var h = $('.form-success h3', card);
          if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
          $$('.wa-link', card).forEach(function (a) { a.setAttribute('href', waUrl); });
          if (f.getAttribute('data-wa')) window.setTimeout(function () { window.location.href = waUrl; }, 900);
        } else {
          btn.disabled = false; btn.innerHTML = label;
          if (status) {
            status.classList.add('is-error');
            status.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg><span>' + T.error + (f.getAttribute('data-wa') ? ' <a href="' + waUrl + '">' + T.waFallback + '</a>' : '') + '</span>';
          }
        }
      };
      fetch(f.getAttribute('data-post') || '/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: encode(f) })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); done(true); })
        .catch(function () { done(false); });
    });
  });
})();
