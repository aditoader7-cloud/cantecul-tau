# Ghid Rapid de Lansare — Cântecul Tău

Tot site-ul se configurează dintr-un singur fișier: `config.js`.

## 1. Setează link-ul de plată Stripe (5 minute)
1. Intră în [Stripe Dashboard](https://dashboard.stripe.com/) → **Payment Links** → **+ New**.
2. Creează un produs: `Melodie Personalizată` — preț **59 RON** (One-time / Plată unică).
3. Activează opțiunile: **Collect customers' phone numbers** (opțional) și **Apple Pay / Google Pay** (active automat în Stripe).
4. Copiază link-ul generat (`https://buy.stripe.com/...`) și pune-l în `config.js` la `stripePaymentLink`.
5. Site-ul atașează automat `?client_reference_id=CT-XXXX&prefilled_email=...` la link, ca să știi exact ce comandă a fost plătită.

## 2. Primește comenzile automat pe Email (0 lei — Formspree)
1. Fă cont gratuit pe [formspree.io](https://formspree.io/) (50 comenzi/lună gratuit).
2. Creează un formular nou și copiază URL-ul (`https://formspree.io/f/...`).
3. Pune-l în `config.js` la `formspreeEndpoint`.
4. De fiecare dată când cineva apasă **Continuă spre plată**, primești instant pe email toate detaliile melodiei + codul `CT-XXXX` (în plus față de butonul de WhatsApp).

## 3. Pune 3–4 exemple reale MP3 (din Suno)
1. Generează 4 melodii scurte (30–40 secunde) pentru: **Revelion**, **Dragoste**, **Zi de naștere**, **Prietenie**.
2. Pune fișierele `.mp3` într-un folder `audio/` (lângă `index.html`).
3. Completează `audioSrc: "audio/revelion.mp3"` etc. în `config.js`.

## 4. Publicare GRATUITĂ în 60 de secunde (0 lei)
- **Varianta 1 (cea mai rapidă):** Intră pe [app.netlify.com/drop](https://app.netlify.com/drop) și trage tot folderul `melodia-ta` cu mouse-ul. Primești imediat un link HTTPS gata de pus în TikTok Ads.
- **Varianta 2:** Cloudflare Pages sau Vercel (gratuit + poți lega un domeniu `.ro` cumpărat cu ~40–60 lei/an).

## 5. Sfat important pentru TikTok Ads (după 31 Decembrie)
- Când trece Revelionul, deschide `config.js` și pune `showSeasonalBanner: false` (sau schimbă textul pentru **Valentine's Day / Dragobete** și **1–8 Martie**).
- TikTok Ads cere în footer date de contact reale (`contactEmail` + `companyName`) și politică de confidențialitate / termeni — actualizează-le în `config.js` înainte să pornești reclamele plătite.
