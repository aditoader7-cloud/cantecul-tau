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
  const r = await fetch(`${match.url}?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) return null;
  return r.json();
}

async function saveOrderBlob(pathname, data) {
  await put(pathname, JSON.stringify(data), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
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

async function generateRomanianLyricsWithGemini(order, geminiKey) {
  if (!geminiKey) return "";
  try {
    const prompt = [
      `Scrie versuri emoționante, naturale, cu rimă curată în limba română (cu diacritice corecte) pentru o melodie personalizată.`,
      `Destinatar: ${order.recipientName} (${order.recipientRelation || "persoană dragă"})`,
      `Ocazie: ${order.occasion}`,
      `Stil muzical: ${order.genre}, atmosferă: ${order.mood}, voce: ${order.voice}`,
      `Amintiri și detalii reale de inclus obligatoriu: ${order.memories}`,
      order.message ? `Mesaj de final de inclus: ${order.message}` : "",
      `Structură: [Verse 1], [Chorus], [Verse 2], [Chorus], [Bridge], [Chorus], [Outro].`,
      `Numele "${order.recipientName}" trebuie să apară clar în refren.`,
      `Returnează DOAR versurile cu tag-urile de structură, fără explicații.`,
    ]
      .filter(Boolean)
      .join("\n");

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": geminiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    if (!r.ok) return "";
    const data = await r.json();
    return (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
  } catch {
    return "";
  }
}

async function startKieSunoTask(order, kieKey, origin, geminiKey) {
  const model = process.env.KIE_SUNO_MODEL || "V4_5";
  const voiceTag = order.voice.toLowerCase().includes("masculin")
    ? "warm emotional male vocal"
    : order.voice.toLowerCase().includes("feminin")
    ? "warm expressive female vocal"
    : "warm expressive vocal";
  const vocalGender = order.voice.toLowerCase().includes("masculin")
    ? "m"
    : order.voice.toLowerCase().includes("feminin")
    ? "f"
    : undefined;

  const customLyrics = await generateRomanianLyricsWithGemini(order, geminiKey);
  const title = `O melodie pentru ${order.recipientName}`.slice(0, 80);
  const style = `Romanian ${order.genre}, ${order.mood}, ${voiceTag}, studio quality, heartfelt`.slice(0, 200);

  let payload;
  if (customLyrics) {
    payload = {
      customMode: true,
      instrumental: false,
      model,
      title,
      style,
      prompt: customLyrics.slice(0, 4800),
      callBackUrl: `${origin}/api/kie-callback`,
      ...(vocalGender ? { vocalGender } : {}),
    };
  } else {
    const simplePrompt = [
      `Melodie emoționantă în limba română, stil ${order.genre}, atmosferă ${order.mood}, ${voiceTag}, pentru ${order.recipientName} (${order.recipientRelation || "persoană dragă"}), ocazie: ${order.occasion}.`,
      `Include aceste detalii: ${order.memories}.`,
      order.message ? `Mesaj: ${order.message}.` : "",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 490);

    payload = {
      customMode: false,
      instrumental: false,
      model,
      prompt: simplePrompt,
      callBackUrl: `${origin}/api/kie-callback`,
    };
  }

  const createRes = await fetch("https://api.kie.ai/api/v1/generate", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${kieKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const createJson = await createRes.json();
  const taskId = createJson?.data?.taskId || createJson?.taskId;
  if (!createRes.ok || createJson?.code !== 200 || !taskId) {
    throw new Error(createJson?.msg || createJson?.message || "Kie.ai nu a putut porni generarea melodiei.");
  }

  return { taskId, customLyrics };
}

async function checkKieSunoTask(taskId, kieKey) {
  const pollRes = await fetch(
    `https://api.kie.ai/api/v1/generate/record-info?taskId=${encodeURIComponent(taskId)}`,
    {
      headers: { Authorization: `Bearer ${kieKey}` },
    }
  );
  const pollJson = await pollRes.json();
  const status = String(pollJson?.data?.status || "PENDING").toUpperCase();
  const sunoList = pollJson?.data?.response?.sunoData || [];
  const readyTrack = sunoList.find((t) => t.audioUrl) || null;

  if (status === "SUCCESS" || (status === "FIRST_SUCCESS" && readyTrack)) {
    return { done: true, status, track: readyTrack };
  }
  if (
    status.includes("FAILED") ||
    status === "SENSITIVE_WORD_ERROR" ||
    status === "CALLBACK_EXCEPTION"
  ) {
    return {
      failed: true,
      status,
      error: pollJson?.data?.errorMessage || `Generarea a eșuat (${status}).`,
    };
  }
  return { done: false, status };
}

function publicOrderView(order) {
  return {
    orderCode: order.orderCode,
    status: order.status,
    stage: order.stage || "",
    recipientName: order.recipientName,
    occasion: order.occasion,
    genre: order.genre,
    mood: order.mood,
    audioUrl: order.audioUrl || "",
    lyrics: order.lyrics || "",
    giftUrl: order.giftUrl || "",
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const kieKey = process.env.KIE_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!stripeKey || !kieKey || !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(500).json({
      error: "Serverul automat nu are încă toate cheile configurate (STRIPE_SECRET_KEY, KIE_API_KEY, BLOB_READ_WRITE_TOKEN).",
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

    // 2. Citește comanda din Vercel Blob (sau reconstruiește din Stripe metadata)
    let order = await getBlobJson(blobPath);
    if (order && order.status === "ready" && order.audioUrl) {
      return res.status(200).json(publicOrderView(order));
    }

    if (!order) {
      const m = session.metadata || {};
      order = {
        orderCode,
        status: "pending_payment",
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

    const origin =
      process.env.SITE_URL ||
      (req.headers.origin || `https://${req.headers.host || "cantecul-tau.vercel.app"}`);

    // 3A. Dacă nu am pornit încă generarea pe Kie.ai, o pornim acum (1 singură dată, anti dublă-taxare!)
    if (!order.kieTaskId) {
      const { taskId, customLyrics } = await startKieSunoTask(order, kieKey, origin, geminiKey);
      order = {
        ...order,
        status: "generating",
        stage: "PENDING",
        kieTaskId: taskId,
        customLyrics: customLyrics || "",
        startedAt: new Date().toISOString(),
      };
      await saveOrderBlob(blobPath, order);
      return res.status(200).json(publicOrderView(order));
    }

    // 3B. Generarea e deja pornită — verificăm statusul pe Kie.ai (~300ms, nu blochează serverul!)
    const check = await checkKieSunoTask(order.kieTaskId, kieKey);

    if (check.failed) {
      // Resetăm kieTaskId ca butonul „Încearcă din nou” să poată regenera curat
      order = { ...order, status: "failed", kieTaskId: "", lastError: check.error };
      await saveOrderBlob(blobPath, order);
      return res.status(502).json({ error: check.error });
    }

    if (!check.done || !check.track?.audioUrl) {
      return res.status(200).json({
        ...publicOrderView(order),
        status: "generating",
        stage: check.status,
      });
    }

    // 4. Melodia este gata! O descărcăm și o salvăm permanent în Vercel Blob
    const audioResp = await fetch(check.track.audioUrl);
    if (!audioResp.ok) {
      return res.status(200).json({ ...publicOrderView(order), status: "generating", stage: "FINALIZING" });
    }
    const audioBuffer = Buffer.from(await audioResp.arrayBuffer());

    const audioBlob = await put(`songs/${orderCode}.mp3`, audioBuffer, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "audio/mpeg",
    });

    const giftUrl = `${origin}/melodie.html?id=${encodeURIComponent(orderCode)}`;
    const finalOrder = {
      ...order,
      status: "ready",
      stage: "READY",
      completedAt: new Date().toISOString(),
      audioUrl: audioBlob.url,
      audioMime: "audio/mpeg",
      lyrics: (order.customLyrics || check.track.prompt || "").trim(),
      giftUrl,
    };

    await saveOrderBlob(blobPath, finalOrder);

    // 5. Livrare opțională pe Email & SMS (dacă sunt configurate)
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

    return res.status(200).json(publicOrderView(finalOrder));
  } catch (err) {
    console.error("generate-song error:", err);
    return res.status(502).json({ error: err.message || "Eroare la generarea melodiei. Reîncearcă pagina." });
  }
}
