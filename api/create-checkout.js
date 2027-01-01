import { put } from "@vercel/blob";

function makeOrderCode() {
  return `CT-${Math.floor(100000 + Math.random() * 900000)}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return res.status(501).json({
      error: "Stripe backend not configured yet",
      fallback: true,
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const {
      recipientName = "",
      recipientRelation = "",
      occasion = "",
      genre = "Pop",
      mood = "Emoționantă",
      voice = "Voce feminină",
      memories = "",
      message = "",
      phone = "",
      email = "",
    } = body;

    if (!recipientName.trim() || !memories.trim() || !phone.trim()) {
      return res.status(400).json({ error: "Completează numele, amintirile și numărul de telefon." });
    }

    const orderCode = makeOrderCode();
    const orderRecord = {
      orderCode,
      status: "pending_payment",
      createdAt: new Date().toISOString(),
      recipientName: recipientName.trim().slice(0, 80),
      recipientRelation: recipientRelation.trim().slice(0, 60),
      occasion: occasion.trim().slice(0, 60),
      genre: genre.trim().slice(0, 60),
      mood: mood.trim().slice(0, 60),
      voice: voice.trim().slice(0, 60),
      memories: memories.trim().slice(0, 1200),
      message: message.trim().slice(0, 800),
      phone: phone.trim().slice(0, 30),
      email: email.trim().slice(0, 120),
    };

    // Salvează povestea completă în Vercel Blob (dacă e configurat BLOB_READ_WRITE_TOKEN)
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      await put(`orders/${orderCode}.json`, JSON.stringify(orderRecord), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    }

    const origin =
      process.env.SITE_URL ||
      (req.headers.origin || `https://${req.headers.host || "cantecul-tau.vercel.app"}`);
    const priceBani = Number(process.env.SONG_PRICE_BANI || 3900);

    // Creează sesiunea Stripe Checkout (39 RON — plată unică)
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("client_reference_id", orderCode);
    params.set("success_url", `${origin}/melodie.html?session_id={CHECKOUT_SESSION_ID}`);
    params.set("cancel_url", `${origin}/#comanda`);
    params.set("line_items[0][quantity]", "1");
    params.set("line_items[0][price_data][currency]", "ron");
    params.set("line_items[0][price_data][unit_amount]", String(priceBani));
    params.set(
      "line_items[0][price_data][product_data][name]",
      `Melodie Personalizată — pentru ${orderRecord.recipientName}`
    );
    params.set(
      "line_items[0][price_data][product_data][description]",
      `${orderRecord.occasion} · ${orderRecord.genre} · Plată unică, fără abonament`
    );
    params.set("allow_promotion_codes", "true");
    if (orderRecord.email) {
      params.set("customer_email", orderRecord.email);
    }

    // Salvează detaliile esențiale și în Stripe metadata (backup sigur)
    params.set("metadata[orderCode]", orderCode);
    params.set("metadata[recipientName]", orderRecord.recipientName.slice(0, 100));
    params.set("metadata[occasion]", orderRecord.occasion.slice(0, 100));
    params.set("metadata[genre]", orderRecord.genre.slice(0, 100));
    params.set("metadata[mood]", orderRecord.mood.slice(0, 100));
    params.set("metadata[voice]", orderRecord.voice.slice(0, 100));
    params.set("metadata[phone]", orderRecord.phone.slice(0, 40));
    params.set("metadata[memories]", orderRecord.memories.slice(0, 490));
    params.set("metadata[message]", orderRecord.message.slice(0, 490));

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const session = await stripeRes.json();
    if (!stripeRes.ok || !session.url) {
      console.error("Stripe error:", session);
      return res.status(502).json({ error: "Nu am putut iniția plata Stripe." });
    }

    return res.status(200).json({ url: session.url, orderCode });
  } catch (err) {
    console.error("create-checkout error:", err);
    return res.status(500).json({ error: "Eroare internă la pregătirea comenzii." });
  }
}
