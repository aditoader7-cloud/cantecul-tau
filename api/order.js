import { list } from "@vercel/blob";

export default async function handler(req, res) {
  const id = String(req.query?.id || "").trim();
  if (!id || !/^CT-\d{4,8}$/i.test(id)) {
    return res.status(400).json({ error: "Cod de melodie invalid." });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({ error: "Stocarea comenzilor nu este configurată încă." });
  }

  try {
    const pathname = `orders/${id}.json`;
    const { blobs } = await list({ prefix: pathname, limit: 1 });
    const match = blobs.find((b) => b.pathname === pathname);
    if (!match) {
      return res.status(404).json({ error: "Melodia nu a fost găsită." });
    }

    const r = await fetch(match.url);
    const data = await r.json();

    // Expune doar câmpurile publice ale paginii de cadou (fără telefon/email personal!)
    return res.status(200).json({
      orderCode: data.orderCode,
      status: data.status,
      recipientName: data.recipientName,
      occasion: data.occasion,
      genre: data.genre,
      mood: data.mood,
      audioUrl: data.audioUrl,
      lyrics: data.lyrics,
      giftUrl: data.giftUrl,
    });
  } catch (err) {
    console.error("order lookup error:", err);
    return res.status(500).json({ error: "Nu am putut încărca melodia." });
  }
}
