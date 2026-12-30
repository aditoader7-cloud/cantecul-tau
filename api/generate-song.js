import { list, put } from "@vercel/blob";

function normalizeRoPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("40") && digits.length >= 11) return `+${digits}`;
  if (digits.startsWith("07") && digits.length === 10) return `+4${digits}`;
  if (digits.length >= 9) return `+${digits}`;
  return "";
}

async function getBlobJson(pathname) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const { blobs } = await list({ prefix: pathname, limit: 1 });
  const match = blobs.find((b) => b.pathname === pathname);
  if (!match) return null;
  const r = await fetch(match.url);
  if (!r.ok) return null;
  return r.json();
}

async function sendResendEmail({ to, subject, html }) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return;
  const from = process.env.RESEND_FROM || "Cântecul Tău <onboarding@resend.dev>";
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html }),
    });
  } catch (e) {
    console.error("Resend email failed:", e);
  }
}

async function sendTwilioSms({ to, body }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from || !to) return;
  try {
    const auth = Buffer.from(`${sid}:${token}`).toString("base64");
    const params = new URLSearchParams({ To: to, From: from, Body: body });
    await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
  } catch (e) {
    console.error("Twilio SMS failed:", e);
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!stripeKey || !geminiKey || !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({
      error: "Serverul automat nu are încă toate cheile configurate (STRIPE_SECRET_KEY, GEMINI_API_KEY, BLOB_READ_WRITE_TOKEN).",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const sessionId = String(body.session_id || "").trim();
    if (!sessionId) {
      return res.status(400).json({ error: "Lipsește session_id." });
    }

    // 1. Verifică oficial plata pe Stripe (anti-fraudă)
    const sRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${stripeKey}` },
    });
    const session = await sRes.json();
    if (!sRes.ok || session.payment_status !== "paid") {
      return res.status(402).json({ error: "Plata nu este confirmată încă pe Stripe." });
    }

    const orderCode = session.client_reference_id || session.metadata?.orderCode || `CT-${sessionId.slice(-6)}`;
    const blobPath = `orders/${orderCode}.json`;

    // 2. Dacă melodia e deja generată (refresh pagină), o returnăm instant
    let order = await getBlobJson(blobPath);
    if (order && order.status === "ready" && order.audioUrl) {
      return res.status(200).json(order);
    }

    if (!order) {
      const m = session.metadata || {};
      order = {
        orderCode,
        status: "generating",
        createdAt: new Date().toISOString(),
        recipientName: m.recipientName || "Persoana ta dragă",
        recipientRelation: m.recipientRelation || "",
        occasion: m.occasion || "Ocazie specială",
        genre: m.genre || "Pop",
        mood: m.mood || "Emoționantă",
        voice: m.voice || "Voce feminină",
        memories: m.memories || "",
        message: m.message || "",
        phone: m.phone || session.customer_details?.phone || "",
        email: session.customer_details?.email || "",
      };
    }

    // 3. Construiește promptul pentru Google Gemini API — Lyria (versuri + audio cu voce în română)
    const voiceHint = order.voice.toLowerCase().includes("masculin")
      ? "warm emotional male lead vocal"
      : order.voice.toLowerCase().includes("feminin")
      ? "warm expressive female lead vocal"
      : "warm expressive lead vocal";

    const lyriaPrompt = [
      `Create a complete, studio-quality personalized song sung in natural, clear Romanian (limba română).`,
      `Style & Genre: ${order.genre}, mood: ${order.mood}, ${voiceHint}, rich acoustic & modern studio instrumentation.`,
      `Dedication: A heartfelt gift song for ${order.recipientName} (${order.recipientRelation || "loved one"}) on the occasion of ${order.occasion}.`,
      `Include these real personal memories and details naturally in the Romanian lyrics: ${order.memories}.`,
      order.message ? `Closing personal message to weave into the chorus/outro: ${order.message}.` : "",
      `Make sure the name "${order.recipientName}" is sung clearly and emotionally in the chorus.`,
      `Also output the complete Romanian lyrics as text.`,
    ]
      .filter(Boolean)
      .join("\n");

    const lyriaModel = process.env.LYRIA_MODEL || "lyria-3.5";
    const lyriaRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(lyriaModel)}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": geminiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: lyriaPrompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO", "TEXT"],
          },
        }),
      }
    );

    const lyriaJson = await lyriaRes.json();
    if (!lyriaRes.ok) {
      console.error("Lyria API error:", JSON.stringify(lyriaJson));
      return res.status(502).json({
        error:
          lyriaJson?.error?.message ||
          "Generarea audio Lyria a întâmpinat o eroare temporară. Încearcă din nou în câteva secunde.",
      });
    }

    const parts = lyriaJson?.candidates?.[0]?.content?.parts || [];
    let audioBase64 = "";
    let audioMime = "audio/mpeg";
    let lyricsText = "";

    for (const part of parts) {
      if (part.text) lyricsText += (lyricsText ? "\n" : "") + part.text;
      const inline = part.inlineData || part.inline_data;
      if (inline && inline.data) {
        audioBase64 = inline.data;
        audioMime = inline.mimeType || inline.mime_type || "audio/mpeg";
      }
    }

    if (!audioBase64) {
      return res.status(502).json({ error: "Modelul audio nu a returnat fișierul MP3. Încearcă din nou." });
    }

    const ext = audioMime.includes("wav") ? "wav" : "mp3";
    const audioBuffer = Buffer.from(audioBase64, "base64");
    const audioBlob = await put(`songs/${orderCode}.${ext}`, audioBuffer, {
      access: "public",
      addRandomSuffix: false,
      contentType: audioMime,
    });

    const origin =
      process.env.SITE_URL ||
      (req.headers.origin || `https://${req.headers.host || "cantecul-tau.vercel.app"}`);
    const giftUrl = `${origin}/melodie.html?id=${encodeURIComponent(orderCode)}`;

    const finalOrder = {
      ...order,
      status: "ready",
      completedAt: new Date().toISOString(),
      audioUrl: audioBlob.url,
      audioMime,
      lyrics: lyricsText.trim(),
      giftUrl,
    };

    await put(blobPath, JSON.stringify(finalOrder), {
      access: "public",
      addRandomSuffix: false,
      contentType: "application/json",
    });

    // 4. Livrare automată pe Email (client + copie admin) & SMS (dacă sunt configurate)
    const recipients = [process.env.ADMIN_EMAIL || "contact.cantecultau@gmail.com"];
    if (finalOrder.email) recipients.push(finalOrder.email);

    await sendResendEmail({
      to: recipients,
      subject: `Melodia pentru ${finalOrder.recipientName} este gata! (#${orderCode})`,
      html: `
        <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#1c1714;background:#faf7f2;padding:28px;border-radius:16px;">
          <h2 style="margin-top:0;">O melodie pentru ${finalOrder.recipientName} este gata!</h2>
          <p style="font-family:sans-serif;color:#5d5148;">Poți asculta, descărca MP3-ul și trimite cadoul pe WhatsApp direct de pe pagina ta privată:</p>
          <p style="margin:24px 0;">
            <a href="${giftUrl}" style="display:inline-block;background:#b8332a;color:#ffffff;padding:14px 24px;border-radius:999px;text-decoration:none;font-family:sans-serif;font-weight:bold;">
              Deschide melodia ta →
            </a>
          </p>
          <p style="font-family:sans-serif;font-size:13px;color:#5d5148;">Cod comandă: #${orderCode} · Cântecul Tău</p>
        </div>
      `,
    });

    const smsTo = normalizeRoPhone(finalOrder.phone);
    if (smsTo) {
      await sendTwilioSms({
        to: smsTo,
        body: `Cantecul Tau: Melodia pentru ${finalOrder.recipientName} este gata! Asculta si descarca aici: ${giftUrl}`,
      });
    }

    return res.status(200).json(finalOrder);
  } catch (err) {
    console.error("generate-song error:", err);
    return res.status(500).json({ error: "Eroare la generarea melodiei. Reîncearcă pagina." });
  }
}
