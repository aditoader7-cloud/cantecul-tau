# Ghid Activare Automatizare 100% (24/7) — Cântecul Tău

Codul automat (`api/create-checkout.js`, `api/generate-song.js`, `api/order.js` și pagina de cadou `melodie.html`) este deja instalat pe site!
Cât timp nu ai pus cheile de mai jos în Vercel, site-ul merge normal pe varianta cu Payment Link. Imediat ce adaugi cele **3 chei obligatorii** în Vercel, site-ul devine **100% automat 24/7**.

---

## Pasul 1 — Activează Vercel Blob (Stocare gratuită pentru MP3-uri)
1. Intră în proiectul tău **`cantecul-tau`** pe [vercel.com](https://vercel.com).
2. Sus în meniu mergi la **Storage** → **Create Database** → alege **Blob** → **Create** → conectează-l la proiectul `cantecul-tau`.
3. Vercel adaugă automat variabila `BLOB_READ_WRITE_TOKEN` (nu trebuie să copiezi nimic manual!).

---

## Pasul 2 — Adaugă cele 2 chei API în Vercel
Mergi în Vercel la **Settings → Environment Variables** și adaugă:

1. **`STRIPE_SECRET_KEY`**
   - O iei din Stripe (contul **Cântecul Tău**) → **Developers → API keys → Secret key** (`sk_live_...`).
2. **`GEMINI_API_KEY`**
   - O iei din [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key** (cu billing activat pe Google Cloud pentru acces la modelul muzical **Lyria**).
   - *(Opțional: poți seta și `LYRIA_MODEL` = `lyria-3.5` sau `lyria-4`, implicit e `lyria-3.5`.)*

---

## Pasul 3 — (Opțional) Email automat & SMS automat pe telefon
Dacă vrei ca pe lângă pagina de cadou `/melodie.html?id=CT-...`, clientul să primească link-ul și pe **Email** + **SMS**:

- **Email automat (gratuit 3.000 emailuri/lună — [resend.com](https://resend.com)):**
  - Adaugă în Vercel: `RESEND_API_KEY` (`re_...`)
- **SMS automat pe telefon ([twilio.com](https://www.twilio.com)):**
  - Adaugă în Vercel: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`

---

## Pasul 4 — Redeploy
După ce salvezi variabilele în Vercel, mergi la **Deployments** → ultimele 3 puncte `...` → **Redeploy** (10 secunde).

Din acel moment, orice client care plătește 59 lei (chiar și la 3 dimineața!) este redirecționat automat pe pagina lui de cadou, melodia se generează singură cu Google Lyria, primește MP3-ul + versurile + buton de trimis cadoul pe WhatsApp!
