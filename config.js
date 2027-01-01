// ============================================================================
// CONFIGURARE RAPIDĂ SITE — Editează doar valorile de mai jos!
// ============================================================================
window.SITE_CONFIG = {
  brandName: "Cântecul Tău",
  tagline: "Melodii personalizate pentru oamenii dragi",

  // Poza de fundal din Hero (o poți schimba oricând cu orice poză pusă în folderul "images/")
  heroImage: "images/hero-couple.jpg",

  // Preț (un singur preț simplu, plată unică — fără abonament)
  priceLei: 39,
  oldPriceLei: 129,
  currency: "lei",

  // Cronometru ofertă (în ore)
  offerCountdownHours: 4,

  // Banner sezonier de sus (pune showSeasonalBanner: false când vrei să-l ascunzi)
  showSeasonalBanner: true,
  seasonalBannerText:
    "Ofertă specială (-70%): 39 lei în loc de 129 lei · Livrare automată 24/7 · Expiră în",

  // 1. STRIPE PAYMENT LINK
  // Creează un Payment Link în Stripe Dashboard (ex: https://buy.stripe.com/xxxxxxxx)
  // și pune-l mai jos. Site-ul va atașa automat codul comenzii și emailul clientului.
  stripePaymentLink: "https://buy.stripe.com/aFa00i8mc09h13zfqg3Nm00",

  // 2. WHATSAPP (pentru confirmare și trimitere rapidă a comenzii)
  // Format internațional fără "+" și fără spații (ex: "40712345678")
  whatsappNumber: "40759653377",

  // 3. FORMULAR AUTOMAT PE EMAIL (opțional, dar recomandat — gratuit pe formspree.io)
  // Dacă adaugi link-ul tău Formspree (ex: "https://formspree.io/f/xxxxxxx"),
  // primești automat fiecare comandă pe email în momentul în care clientul apasă "Continuă spre plată".
  formspreeEndpoint: "https://formspree.io/f/mzegogan",

  // Date contact footer (utile și pentru aprobarea reclamelor TikTok Ads)
  contactEmail: "contact.cantecultau@gmail.com",
  companyName: "Cântecul Tău",
  deliveryWindow: "2–4 minute",

  // EXEMPLE AUDIO + POZE
  // 1. Pune pozele tale în folderul "images/" (ex: images/dragoste.jpg) și treci calea la imageSrc.
  // 2. Pune fișierele MP3 în folderul "audio/" (ex: audio/dragoste.mp3) și treci calea la audioSrc.
  // Până adaugi pozele/MP3-urile, cardurile au fundal cald și demo audio integrat.
  samples: [
    {
      id: "dragoste",
      featuredOnly: true,
      tab: "Dragoste",
      title: "O melodie pentru Elena",
      recipient: "Pentru Elena",
      genre: "Acustic · Romantic",
      duration: "1:23",
      imageSrc: "images/dragoste.jpg",
      thumbSrc: "images/cover-elena.jpg",
      fallbackGradient: "linear-gradient(135deg, #4b2320 0%, #8f3d2e 52%, #d48955 100%)",
      handwrittenNote: "Mulțumesc că faci din fiecare zi ceva extraordinar.",
      audioSrc: "audio/dragoste.mp3",
      startAtSec: 10,
      lyricSnippet:
        "„De la cafeaua din ploaie până azi, fiecare zi cu tine are propriul refren...”",
      synthNotes: [220.0, 261.63, 329.63, 392.0, 329.63, 293.66, 261.63, 220.0],
    },
    {
      id: "bunicul",
      tab: "Familie",
      title: "Dragul meu bunic",
      recipient: "Pentru Bunicul",
      genre: "Acustic · Cald & Nostalgic",
      duration: "1:21",
      imageSrc: "images/bunicul.jpg",
      fallbackGradient: "linear-gradient(135deg, #2b211a 0%, #634632 52%, #b58458 100%)",
      handwrittenNote: "Dragul meu bunic. Pentru toate poveștile și serile petrecute împreună.",
      audioSrc: "audio/bunicul.mp3",
      startAtSec: 5,
      lyricSnippet:
        "„Din copilărie și până azi, vocea ta caldă mi-a rămas cel mai drag refugiu...”",
      synthNotes: [220.0, 246.94, 293.66, 329.63, 293.66, 246.94, 220.0, 196.0],
    },
    {
      id: "revelion",
      tab: "Cuplu",
      title: "Un nou început împreună",
      recipient: "Pentru Andrei & Maria",
      genre: "Pop · Cald & Romantic",
      duration: "1:20",
      imageSrc: "images/revelion.jpg",
      fallbackGradient: "linear-gradient(135deg, #1f1b2e 0%, #523142 52%, #b87c4c 100%)",
      handwrittenNote: "Să ne prindă și anul viitor ținându-ne de mână.",
      audioSrc: "audio/revelion.mp3",
      startAtSec: 9,
      lyricSnippet:
        "„Când numărătoarea ajunge la zero, tot ce-mi doresc e să te țin de mână și la anul...”",
      synthNotes: [261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    },
    {
      id: "zi-nastere",
      tab: "Zi de naștere",
      title: "La mulți ani, suflet bun",
      recipient: "Pentru Mama",
      genre: "Pop · Emoționant",
      duration: "1:59",
      imageSrc: "images/zi-nastere.jpg",
      fallbackGradient: "linear-gradient(135deg, #2d241e 0%, #6b4938 52%, #c2956e 100%)",
      handwrittenNote: "Mamei mele. Pentru toate zilele în care ai fost acolo.",
      audioSrc: "audio/zi-nastere.mp3",
      startAtSec: 8,
      lyricSnippet:
        "„Ai pus mereu familia pe primul loc, azi cântăm doar pentru zâmbetul tău...”",
      synthNotes: [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 293.66],
    },
    {
      id: "aniversare",
      tab: "Aniversare",
      title: "Fiecare an cu tine",
      recipient: "Pentru iubitul meu",
      genre: "Baladă · Romantic",
      duration: "1:50",
      imageSrc: "images/aniversare.jpg",
      fallbackGradient: "linear-gradient(135deg, #331c24 0%, #733443 52%, #c47a6c 100%)",
      handwrittenNote: "Pentru cel care îmi face inima să bată la fel ca în prima seară.",
      audioSrc: "audio/aniversare.mp3",
      startAtSec: 5,
      lyricSnippet:
        "„Trec anii peste noi, dar când mă privești, simt aceeași emoție ca în prima seară...”",
      synthNotes: [246.94, 293.66, 369.99, 493.88, 440.0, 369.99, 293.66, 246.94],
    },
  ],
};
