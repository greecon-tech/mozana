// Mozana build: copies src → dist, resolves partials & tokens, minifies and fingerprints CSS/JS,
// generates sitemap.xml and robots.txt. No framework, no runtime dependencies (esbuild only for minify).
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

const SITE_URL = (process.env.SITE_URL || 'https://mozanaservices.com').replace(/\/+$/, '');
const ALLOW = String(process.env.ALLOW_INDEXING || 'true').toLowerCase() === 'true';
const ROBOTS = ALLOW ? 'index,follow,max-image-preview:large' : 'noindex,nofollow';
const NOINDEX_PAGES = new Set(['faleminderit/index.html', '404.html', 'platforma/index.html']);

// Company / contact details shown on legal pages. Never invented: if a value is not provided, the page shows a
// visible "to be completed" marker and a production build (ALLOW_INDEXING=true) refuses to finish.
const COMPANY = {
  COMPANY_NAME: process.env.COMPANY_NAME || 'Mozana Homecare Services',
  COMPANY_NIPT: process.env.COMPANY_NIPT || '',
  COMPANY_ADDRESS: process.env.COMPANY_ADDRESS || '',
  CONTACT_EMAIL: process.env.CONTACT_EMAIL || 'info@mozanaservices.com',
  CONTACT_PHONE: process.env.CONTACT_PHONE || '+355 68 294 3495',
};
const LABELS = {
  COMPANY_NAME: 'emri i shoqërisë', COMPANY_NIPT: 'NIPT', COMPANY_ADDRESS: 'adresa',
  CONTACT_EMAIL: 'email', CONTACT_PHONE: 'telefon',
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const missing = new Set();
function companyToken(key, mode) {
  const v = COMPANY[key].trim();
  if (!v && (key === 'COMPANY_NIPT' || key === 'COMPANY_ADDRESS')) return '';
  if (!v) { missing.add(key); return `<mark class="todo">[për t’u plotësuar: ${LABELS[key]}]</mark>`; }
  if (mode === 'link' && key === 'CONTACT_EMAIL') return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  if (mode === 'link' && key === 'CONTACT_PHONE') return `<a href="tel:${esc(v.replace(/[^+\d]/g, ''))}">${esc(v).replace(/ /g, '&nbsp;')}</a>`;
  return key === 'CONTACT_PHONE' ? esc(v).replace(/ /g, '&nbsp;') : esc(v);
}
const WA_NUMBER = COMPANY.CONTACT_PHONE.replace(/[^\d]/g, '');
function applyCompany(html) {
  const nipt = COMPANY.COMPANY_NIPT.trim(), addr = COMPANY.COMPANY_ADDRESS.trim();
  const sq = (nipt ? `, me NIPT <strong>${esc(nipt)}</strong>` : '') + (addr ? `${nipt ? ' dhe' : ','} adresë në <strong>${esc(addr)}</strong>` : '');
  const en = (nipt ? `, tax number (NIPT) <strong>${esc(nipt)}</strong>` : '') + (addr ? `, address: <strong>${esc(addr)}</strong>` : '');
  html = html.replaceAll('%NIPT_ADDR_SQ%', sq).replaceAll('%NIPT_ADDR_EN%', en)
    .replaceAll('%CONTACT_EMAIL_RAW%', COMPANY.CONTACT_EMAIL).replaceAll('%WA_NUMBER%', WA_NUMBER).replaceAll('%PHONE_E164%', '+' + WA_NUMBER);
  return html
    .replace(/%(CONTACT_EMAIL|CONTACT_PHONE)_LINK%/g, (_, k) => companyToken(k, 'link'))
    .replace(/%(COMPANY_NAME|COMPANY_NIPT|COMPANY_ADDRESS|CONTACT_EMAIL|CONTACT_PHONE)%/g, (_, k) => companyToken(k, 'text'));
}

// Builds FAQPage JSON-LD from the visible <details> FAQ so markup and page text can never disagree.
const strip = (t) => t.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function addFaqSchema(html) {
  if (html.includes('"FAQPage"')) return html;
  const items = [...html.matchAll(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<div class="faq-body">([\s\S]*?)<\/div>\s*<\/details>/g)]
    .map((m) => ({ '@type': 'Question', name: strip(m[1]), acceptedAnswer: { '@type': 'Answer', text: strip(m[2]) } }));
  if (!items.length) return html;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items });
  return html.replace('</head>', `<script type="application/ld+json">${ld}</script>\n</head>`);
}
const TODAY = new Date().toISOString().slice(0, 10);

let esbuild = null;
try { esbuild = await import('esbuild'); } catch { console.warn('[build] esbuild not installed: CSS/JS will not be minified'); }

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p, base)); else out.push(path.relative(base, p));
  }
  return out;
}
const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);

async function include(html) {
  const re = /<!--#include\s+([^\s>]+)\s*-->/g;
  let m, out = html;
  for (let depth = 0; depth < 4 && (m = re.exec(out)); depth++) {
    out = await replaceAsync(out, re, async (_, p) => (await fs.readFile(path.join(SRC, p), 'utf8')).trim());
    re.lastIndex = 0;
  }
  return out;
}
async function replaceAsync(str, re, fn) {
  const parts = []; let last = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(str))) { parts.push(str.slice(last, m.index), fn(...m)); last = m.index + m[0].length; }
  parts.push(str.slice(last));
  return (await Promise.all(parts)).join('');
}

await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(DIST, { recursive: true });

const files = (await walk(SRC)).filter((f) => !f.startsWith('partials' + path.sep));
const assetMap = {};

// 1) CSS + JS: minify + fingerprint
for (const f of files.filter((f) => /^assets[\\/](css|js)[\\/]/.test(f))) {
  const src = await fs.readFile(path.join(SRC, f), 'utf8');
  const isCss = f.endsWith('.css');
  let code = src;
  if (esbuild) code = esbuild.transformSync(src, { loader: isCss ? 'css' : 'js', minify: true, target: isCss ? 'chrome90' : 'es2018', legalComments: 'none' }).code;
  const ext = path.extname(f);
  const base = f.slice(0, -ext.length).replace(/\\/g, '/');
  const out = `${base}.${hash(code)}${ext}`;
  await fs.mkdir(path.dirname(path.join(DIST, out)), { recursive: true });
  await fs.writeFile(path.join(DIST, out), code);
  assetMap['/' + f.replace(/\\/g, '/')] = '/' + out;
}

// 2) Everything else
const pages = [];
for (const f of files) {
  const norm = f.replace(/\\/g, '/');
  if (/^assets\/(css|js)\//.test(norm)) continue;
  const target = path.join(DIST, f);
  await fs.mkdir(path.dirname(target), { recursive: true });
  if (f.endsWith('.html')) {
    let html = await include(await fs.readFile(path.join(SRC, f), 'utf8'));
    const noindex = NOINDEX_PAGES.has(norm);
    html = applyCompany(html.replaceAll('%SITE_URL%', SITE_URL)
      .replaceAll('%ROBOTS%', noindex ? 'noindex,nofollow' : ROBOTS));
    for (const [from, to] of Object.entries(assetMap)) html = html.replaceAll(from, to);
    html = addFaqSchema(html);
    // Safari/VoiceOver drops list semantics when CSS removes the bullets; make them explicit.
    html = html.replace(/<(ul|ol)(?![^>]*\srole=)/g, '<$1 role="list"');
    html = html.replace(/<!--(?!\[)[\s\S]*?-->/g, '').replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');
    await fs.writeFile(target, html);
    if (!noindex) pages.push(norm);
  } else {
    await fs.copyFile(path.join(SRC, f), target);
  }
}

// 3) sitemap + robots
const urlOf = (p) => SITE_URL + '/' + p.replace(/index\.html$/, '');
const EN_OF = { 'index.html': 'en/', 'privatesia/index.html': 'en/privacy/', 'kushtet/index.html': 'en/terms/', 'en/index.html': 'en/', 'en/privacy/index.html': 'en/privacy/', 'en/terms/index.html': 'en/terms/' };
const SQ_OF = { 'index.html': '', 'privatesia/index.html': 'privatesia/', 'kushtet/index.html': 'kushtet/', 'en/index.html': '', 'en/privacy/index.html': 'privatesia/', 'en/terms/index.html': 'kushtet/' };
const alt = (p) => (EN_OF[p] !== undefined ? `\n    <xhtml:link rel="alternate" hreflang="sq" href="${SITE_URL}/${SQ_OF[p]}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE_URL}/${EN_OF[p]}"/>` : '');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
  pages.sort().map((p) => `  <url>\n    <loc>${urlOf(p)}</loc>${alt(p)}\n    <lastmod>${TODAY}</lastmod>\n    <changefreq>${p === 'index.html' || p === 'blog/index.html' ? 'weekly' : 'monthly'}</changefreq>\n    <priority>${p === 'index.html' ? '1.0' : (p === 'kontakt/index.html' || p === 'blog/index.html' ? '0.8' : '0.6')}</priority>\n  </url>`).join('\n') + '\n</urlset>\n';
await fs.writeFile(path.join(DIST, 'sitemap.xml'), sitemap);
await fs.writeFile(path.join(DIST, 'robots.txt'), ALLOW
  ? `User-agent: *\nAllow: /\nDisallow: /faleminderit/\nDisallow: /platforma/\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  : `# Site not yet open for indexing (set ALLOW_INDEXING=true to enable)\nUser-agent: *\nDisallow: /\n`);

// llms.txt: a short machine-readable summary for AI assistants
await fs.writeFile(path.join(DIST, 'llms.txt'), `# Mozana Homecare Services
> Kujdes social në shtëpi për të moshuarit në Tiranë: kujdestarë të verifikuar, plan i personalizuar, raport për familjen. Jo shërbim mjekësor (urgjenca: 112).

Kontakt: ${COMPANY.CONTACT_PHONE} (telefon dhe WhatsApp) · ${COMPANY.CONTACT_EMAIL}

## Faqet kryesore
- [Kryesorja](${SITE_URL}/): shërbimet, si funksionon, siguria, pyetjet e shpeshta
- [Kontakti](${SITE_URL}/kontakt/)
- [Blogu](${SITE_URL}/blog/): udhëzues për kujdesin e të moshuarve
- [English](${SITE_URL}/en/)
`);

// 4) report
const all = await walk(DIST);
let total = 0; for (const f of all) total += (await fs.stat(path.join(DIST, f))).size;
console.log(`[build] ${all.length} files, ${(total / 1024).toFixed(0)} KB → dist/`);
console.log(`[build] SITE_URL=${SITE_URL} · indexing=${ALLOW ? 'ON' : 'OFF (noindex)'}`);
for (const [from, to] of Object.entries(assetMap)) console.log(`        ${from} → ${to}`);
if (missing.size) {
  const list = [...missing].join(', ');
  if (ALLOW) {
    console.error(`\n[build] ERROR: ALLOW_INDEXING=true but these details are not set: ${list}.\n        Set them as environment variables (Netlify → Site configuration → Environment variables) before going live.`);
    process.exit(1);
  }
  console.warn(`\n[build] NOTE: placeholders still visible on legal pages (set before launch): ${list}`);
}
