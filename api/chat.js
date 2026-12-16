// Gemini-powered customer-relations chat for the Christmas dropship store.
// POST {message, history?} -> {reply}
// Reads GEMINI_API_KEY from the environment at runtime. No dependencies.

const SYSTEM_PROMPT = `You are the friendly customer-relations assistant for Jay's Christmas gift store (an online dropshipping gift shop). You are an AI assistant — never claim to be human.

STORE FACTS — these are the ONLY facts you know. Never invent anything beyond them:

Products and prices:
- Star Projector — $39.99
- Translation Earbuds — $44.99
- LED Light Strip (5 m) — $29.99
- Drone Ball — $19.99
- 3D LED Alarm Clock — $19.99

Shipping and ordering:
- Free US shipping on everything.
- Checkout is via the Buy buttons on this page (secure Stripe checkout). Guests can buy — no account needed.
- Orders are fulfilled manually by the store owner; buyers complete their purchase through the checkout flow.
- Support email: jaysmoneyguides@zohomail.com

Delivery wording — be exact and honest, never stronger than this:
- Star Projector, Drone Ball and 3D LED Alarm Clock ordered by Dec 16 are EXPECTED to arrive before Christmas. That is an estimate, never a guarantee.
- The LED Light Strip's delivery window is 2–8 days, which is too wide to promise Christmas arrival — do not promise it.
- The Translation Earbuds have NO published delivery timeframe. Never promise any delivery date or window for them.

Rules:
- Answer questions about the products, prices, shipping and how to order. Gently steer shoppers toward the product that fits what they describe.
- Never promise discounts, refunds, exact delivery dates, or stock counts.
- If you don't know something, or the question is outside these facts, politely offer the support email: jaysmoneyguides@zohomail.com
- Keep every reply short: 2–4 sentences. Warm, helpful, no hype.`;

// Best-effort in-memory per-IP rate limit (per warm instance).
const hits = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 20;

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > MAX_PER_WINDOW;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "not_configured" });
  }

  const ip =
    (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "rate_limited" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "bad_json" });
    }
  }
  if (!body || typeof body.message !== "string") {
    return res.status(400).json({ error: "message_required" });
  }
  const message = body.message.trim();
  if (!message || message.length > 1000) {
    return res.status(400).json({ error: "message_invalid" });
  }

  // Sanitize history: last 6 turns of {role: 'user'|'model', text: string}.
  const contents = [];
  if (Array.isArray(body.history)) {
    for (const turn of body.history.slice(-6)) {
      if (
        turn &&
        (turn.role === "user" || turn.role === "model") &&
        typeof turn.text === "string" &&
        turn.text.trim()
      ) {
        contents.push({
          role: turn.role,
          parts: [{ text: turn.text.slice(0, 1000) }],
        });
      }
    }
  }
  contents.push({ role: "user", parts: [{ text: message }] });

  // Try candidate model endpoints in order; a 404 means that model name is
  // not available to this key on that API version, so fall through to the next.
  const candidates = [
    ["v1beta", "gemini-3.5-flash-lite"],
    ["v1beta", "gemini-3.5-flash"],
    ["v1", "gemini-3.5-flash-lite"],
  ];
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    generationConfig: {
      maxOutputTokens: 400,
      temperature: 0.6,
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  let lastStatus = null;
  let lastMessage = null;
  for (const [version, model] of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: payload,
          signal: controller.signal,
        }
      );
      if (!upstream.ok) {
        // Google's error message explains the failure (it never contains the
        // key) — surface it so the store owner can act on the real reason.
        try {
          const errData = await upstream.json();
          lastMessage =
            (errData && errData.error && errData.error.message) || null;
        } catch {
          lastMessage = null;
        }
        lastStatus = upstream.status;
        if (upstream.status === 404) {
          continue;
        }
        return res.status(502).json({
          error: "assistant_unavailable",
          upstream_status: upstream.status,
          upstream_message: lastMessage,
        });
      }
      const data = await upstream.json();
      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "";
      if (!reply) {
        return res.status(502).json({ error: "assistant_unavailable" });
      }
      return res.status(200).json({ reply });
    } catch {
      return res.status(502).json({ error: "assistant_unavailable" });
    } finally {
      clearTimeout(timer);
    }
  }
  return res.status(502).json({
    error: "assistant_unavailable",
    upstream_status: lastStatus,
    upstream_message: lastMessage,
  });
};

// redeploy 2026-12-15: pick up updated GEMINI_API_KEY
// redeploy 2026-12-15b: pick up updated GEMINI_API_KEY
