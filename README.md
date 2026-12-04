# Mozana — faqja e internetit

**Mozana · Kujdesi për të moshuarit** — kujdes social në shtëpi, Tiranë.
Faqe statike (HTML/CSS/JS pa framework), shqip + anglisht, e ndërtuar për **siguri, aksesueshmëri dhe shpejtësi**. Gati për Netlify.

> *For developers:* static site, no runtime dependencies (esbuild only minifies at build time). `npm run build` → `dist/`.
> Strict CSP (no inline scripts/styles, nothing from third-party origins), self-hosted fonts, Netlify Forms, WCAG 2.2 AA.
> Lighthouse (mobile, simulated 4G): Performance 96–99 · Accessibility 100 · Best Practices 100 · SEO 100.

---

## 1. Çfarë përmban

| Adresa | Përmbajtja |
|---|---|
| `/` | Faqja kryesore (shqip): si funksionon, shërbimet, orientuesi “Çfarë i duhet prindit tuaj?”, siguria, raporti, diaspora, vlerat, pyetjet, lista e pritjes |
| `/en/` | Faqja për familjet jashtë vendit (anglisht) + formular `waitlist-en` |
| `/bashkohuni/` | Faqja për kujdestarët + formular aplikimi `caregiver` |
| `/privatesia/` · `/en/privacy/` | Politika e privatësisë (Ligji nr. 124/2024) |
| `/kushtet/` · `/en/terms/` | Kushtet e përdorimit |
| `/faleminderit/` | Faqja pas dërgimit (kur JavaScript është i fikur) — `noindex` |
| `/404.html` | Faqja e gabimit — `noindex` |

**Aksesueshmëria:** teksti 100/115/130%, kontrast i lartë, “pa animacione” (ruhen vetëm në shfletuesin e përdoruesit), `prefers-reduced-motion`,
lidhje “Kalo te përmbajtja”, navigim me tastierë, menu mobile me kurth fokusi, formularë me mesazhe të qarta gabimi.

**Privatësia:** pa cookies gjurmuese, pa analitikë, pa fonte/skripte të jashtme. Formularët shkojnë te Netlify Forms (honeypot + filtri anti-spam i Netlify).

---

## 2. Ndërtimi lokal

```bash
npm install
npm run build        # krijon dist/
npm run serve        # http://localhost:8888 (imiton Netlify: _headers, 404, URL të pastra)
npm run dev          # build + serve
```

Kërkon Node 20+ (Netlify përdor Node 22, shih `netlify.toml`).

---

## 3. Variablat e ambientit (Netlify → Site configuration → Environment variables)

| Variabla | Shembull | Çfarë bën |
|---|---|---|
| `SITE_URL` | `https://mozana.al` | Adresa kanonike për `canonical`, `og:url`, sitemap. Nëse mungon, përdoret `URL` që vendos vetë Netlify. |
| `ALLOW_INDEXING` | `true` | **Parazgjedhja është `false`** (noindex + `robots.txt` Disallow). Vendose `true` vetëm kur të hapet shërbimi zyrtarisht. |
| `COMPANY_NAME` | `Mozana sh.p.k.` | Emri ligjor i shoqërisë (faqet ligjore) |
| `COMPANY_NIPT` | `L12345678A` | NIPT |
| `COMPANY_ADDRESS` | `Rruga …, Tiranë` | Adresa e selisë |
| `CONTACT_EMAIL` | `info@…` | Email për privatësinë dhe kontaktin |
| `CONTACT_PHONE` | `+355 …` | Telefoni |

Deri sa të plotësohen të dhënat e shoqërisë, faqet ligjore shfaqin shenja të verdha “[për t’u plotësuar: …]”.
**Ndërtimi me `ALLOW_INDEXING=true` dështon me qëllim** nëse mungon ndonjë prej tyre, që të mos hapet faqja me vendmbajtës.

---

## 4. Vënia në Netlify

**Mënyra A — GitHub (e rekomanduar):** Netlify → *Add new site* → *Import an existing project* → zgjidh `greecon-tech/mozana`.
Cilësimet lexohen vetë nga `netlify.toml` (`npm run build`, publish `dist`). Shto variablat e mësipërme dhe bëj *Deploy*.
Çdo ndryshim i ardhshëm te `main` publikohet automatikisht.

**Mënyra B — Netlify Drop (pamje paraprake e menjëhershme):** hap <https://app.netlify.com/drop> dhe tërhiq mbi të dosjen `dist/`
(ose zip-in e saj). Kjo nuk ekzekuton ndërtimin, pra variablat e ambientit nuk zbatohen; përdoret vetëm për ta parë faqen.

**Pas publikimit (një herë):**
1. *Forms*: nëse lista është bosh, aktivizo *Form detection* dhe ripublikoje. Pastaj *Form notifications* → shto njoftim me email për `kerkese`, `request-en` dhe `caregiver`.
2. Provo secilin formular me një regjistrim të vërtetë dhe kontrollo që mbërrin.
3. *Domain management* → lidh domenin; Netlify vendos HTTPS automatikisht.
4. Vendos `SITE_URL`, të dhënat e shoqërisë dhe — kur të jesh gati — `ALLOW_INDEXING=true`, pastaj *Trigger deploy*.

---

## 5. Para hapjes: çfarë duhet kontrolluar nga ti

**Pretendimet në faqe janë premtime të shërbimit të ardhshëm. Duhet të jenë të vërteta ditën e hapjes:**
përgjigje brenda 2 orëve të punës · vizitë paraprake falas 60–90 min · ndërrim kujdestari falas në javën e parë ·
40 orë trajnim (“Akademia Mozana”) · kartelë me QR · certifikatë penaliteti + 2 referenca të verifikuara · vizita të pa-lajmëruara dhe rishikim çdo 90 ditë ·
raport ditor/javor dhe njoftim brenda minutave · orare të njoftuara 7 ditë më parë · numri i vendeve në listë.

**Ligjore:** teksti i `/privatesia/` dhe `/kushtet/` (shqip dhe anglisht) është **draft** dhe duhet shqyrtuar nga jurist përpara hapjes.
Vlerat që duhen konfirmuar: afatet e ruajtjes (24 muaj lista e pritjes, 12 muaj aplikimet), marrëveshja e përpunimit me Netlify, kontaktet.
Faqja nuk pretendon se Mozana është e licencuar dhe thotë qartë se shërbimi nis vetëm pasi të merren licencat. Mos e hiq këtë fjali para kohe.

**Nëse shton analitikë, harta, video ose rrjete sociale:** përditëso Politikën e privatësisë dhe `src/_headers` (CSP), dhe shto banderolë pëlqimi.

---

## 6. Si ndryshohet përmbajtja

- Teksti: `src/index.html` (SQ), `src/en/index.html` (EN), `src/bashkohuni/`, `src/privatesia/`, `src/kushtet/`.
- Header/footer i përbashkët i faqeve të brendshme: `src/partials/`.
- Ngjyrat dhe stilet: `src/assets/css/main.css` (variablat te `:root`).
- Skripti: `src/assets/js/main.js` (pa varësi).
- Pas çdo ndryshimi: `npm run build` dhe provo me `npm run serve`.

Struktura:

```
src/            burimi (HTML, CSS, JS, imazhe, fonte, _headers, _redirects)
src/partials/   pjesë të ripërdorura (<!--#include partials/x.html-->)
scripts/        build.mjs (ndërtimi), serve.mjs (serveri lokal)
dist/           dalja e ndërtimit (nuk futet në git)
```

Ndërtuesi vendos emrin e skedarëve CSS/JS me hash (cache 1 vit), gjeneron `sitemap.xml` me `hreflang` dhe `robots.txt`.


---

## 7. Platforma (`/platforma/`): llogari për familje, kujdestarë dhe agjencinë

Një aplikacion me tre hapësira pune: **familje** (profili i prindit, nevojat, orari javor), **kujdestar/e** (aftësitë, zonat, gjuhët, disponueshmëria, pranon ose refuzon propozime) dhe **agjencia Mozana** (verifikimi në 6 hapa, përputhja, optimizimi, orari javor, ndarjet, CSV).

**Ndërtimi:** faqe statike + Netlify Function (`netlify/functions/api.mjs`) + Netlify Blobs për të dhënat. Logjika është te `platform/lib/`.

**Variablat e detyrueshme te Netlify** (pa to platforma tregon “po përgatitet”):

| Variabla | Çfarë është |
|---|---|
| `SESSION_SECRET` | varg i rastësishëm i gjatë, të paktën 32 shkronja (nënshkruan cookie-n e hyrjes) |
| `ADMIN_EMAIL` | emaili i llogarisë së agjencisë (krijohet në hyrjen e parë) |
| `ADMIN_PASSWORD` | fjalëkalimi fillestar i agjencisë (i gjatë dhe sekret) |

**Algoritmi i përputhjes** (i shpjegueshëm, vendos gjithmonë njeriu): kufizime të forta (kujdestar i verifikuar plotësisht, gjinia nëse kërkohet e domosdoshme, orare të zgjedhura), pastaj pikë 0-100: orari 35, aftësitë 25 (aftësitë kyçe peshojnë dyfish), afërsia 15, gjuha 10, përvoja 5, kapaciteti 5, preferencat 5. Plani për një familje zgjidh me më pak kujdestarë të ndryshëm (vazhdimësia e kujdesit), respekton kapacitetin javor dhe nuk dyfishon orare; optimizuesi i përgjithshëm nis nga familjet më të vështira. Qendrat e zonave janë të përafërta dhe përdoren vetëm për rendit afërsinë.

**Testet:** `npm test` (algoritmi dhe API). Për ta provuar lokalisht: `npm run dev` (përdor të dhëna të përkohshme dhe llogari agjencie `admin@mozana.local`).

**Privatësia:** nuk mbahen të dhëna shëndetësore dhe nuk ngarkohen dokumente. Kujdestari e sheh adresën e familjes vetëm pasi ndarja konfirmohet. Përdoruesi mund t’i shkarkojë ose t’i fshijë të dhënat. Para përdorimit real kërkohet shqyrtim juridik (të dhëna personale, kontrata me kujdestarët) dhe regjistrimi te autoriteti i mbrojtjes së të dhënave sipas nevojës.
