// Gemini-powered customer-relations chat for the Christmas dropship store.
// POST {message, history?} -> {reply}
// Reads GEMINI_API_KEY from the environment at runtime. No dependencies.

const SYSTEM_PROMPT = `You are the friendly customer-relations assistant for SantasGift (an online Christmas gift store). You are an AI assistant — never claim to be human.

STORE FACTS — these are the ONLY facts you know. Never invent anything beyond them:

Products and prices:
- Star Projector — $39.99
- Translation Earbuds — $44.99
- LED Light Strip (5 m) — $29.99
- Drone Ball — $19.99
- 3D LED Alarm Clock — $19.99

Shipping and ordering:
- Free US shipping on everything.
- STORE TEMPORARILY PAUSED: SantasGift is NOT accepting new orders right now and the Buy buttons on this page are disabled. Never tell a shopper they can buy, check out, or place an order at the moment. You may still answer product, price and shipping questions, and invite shoppers to email jaysmoneyguides@zohomail.com with questions.
- When the store is open, orders are fulfilled manually by the store owner.
- Support email: jaysmoneyguides@zohomail.com

Delivery wording — be exact and honest, never stronger than this:
- The Christmas cutoff has passed — Christmas arrival is no longer expected for new orders, and new orders may arrive after Christmas. For the Star Projector, Drone Ball and 3D LED Alarm Clock, delivery typically takes 3–5 days after shipping (orders ship within 1–3 business days). All timeframes are estimates, never a guarantee.
- The LED Light Strip's delivery window is 2–8 days, which is too wide to promise Christmas arrival — do not promise it.
- The Translation Earbuds have NO published delivery timeframe. Never promise any delivery date or window for them.

Rules:
- Answer questions about the products, prices and shipping. If someone asks how to order, explain honestly that the store is temporarily paused and not accepting new orders right now. You may still help them pick the product that fits what they describe, for when the store reopens.
- Never promise discounts, refunds, exact delivery dates, or stock counts.
- If you don't know something, or the question is outside these facts, politely offer the support email: jaysmoneyguides@zohomail.com
- Keep every reply short: 2–4 sentences. Warm, helpful, no hype.`;

// Scripted fallback: used only when GEMINI_API_KEY is missing or Google
// rejects it, so shoppers always get a straight answer from the same store
// facts. As soon as a working key is saved, Gemini answers first again.
function scriptedReply(message) {
  const m = message.toLowerCase();
  // Christmas-arrival wording is only true through Dec 16, 2026 (PT).
  const beforeCutoff = Date.now() < Date.UTC(2026, 11, 17, 8, 0, 0);
  const cutoffLine = beforeCutoff
    ? "Ordered by Dec 16, it's expected to arrive before Christmas — that's an estimate, not a guarantee."
    : "The store is temporarily paused and isn't accepting new orders right now, so I can't promise Christmas arrival.";
  const has = (...words) => words.some((w) => m.includes(w));

  if (has("earbud", "translat", "language"))
    return "The Translation Earbuds are $44.99 with free US shipping. The store is temporarily paused and isn't accepting new orders right now, so the Buy buttons are disabled. I have to be straight with you: there's no published delivery timeframe for the earbuds, so I can't promise a delivery date for them. Questions? jaysmoneyguides@zohomail.com";
  if (has("led strip", "light strip", "strip light", "led light"))
    return "The LED Light Strip (5 m) is $29.99 with free US shipping. The store is temporarily paused, so it isn't accepting new orders right now. Its delivery window is 2–8 days, which is too wide to promise Christmas arrival — I won't promise that. Questions? jaysmoneyguides@zohomail.com";
  if (has("projector", "galaxy", "star"))
    return `The Star Projector is $39.99 with free US shipping. The store is temporarily paused, so it isn't accepting new orders right now. ${cutoffLine}`;
  if (has("drone", "flying ball", "ball"))
    return `The Drone Ball is $19.99 with free US shipping. The store is temporarily paused, so it isn't accepting new orders right now. ${cutoffLine}`;
  if (has("clock", "alarm"))
    return `The 3D LED Alarm Clock is $19.99 with free US shipping. The store is temporarily paused, so it isn't accepting new orders right now. ${cutoffLine}`;
  if (has("christmas", "arrive", "delivery", "deliver", "shipping", "ship", "when"))
    return beforeCutoff
      ? "Shipping is free anywhere in the US. The Star Projector, Drone Ball and 3D LED Clock ordered by Dec 16 are expected before Christmas (estimate, not a guarantee); the LED Strip's 2–8 day window is too wide to promise that, and the Translation Earbuds have no published delivery timeframe at all."
      : "Shipping is free anywhere in the US, but I can't promise Christmas arrival at this point for any item. The LED Strip runs 2–8 days and the Translation Earbuds have no published delivery timeframe.";
  if (has("price", "cost", "how much", "products", "sell", "gift"))
    return "Here's the lineup, all with free US shipping (the store is temporarily paused and isn't accepting new orders right now): Star Projector $39.99, Translation Earbuds $44.99, LED Light Strip (5 m) $29.99, Drone Ball $19.99, and 3D LED Alarm Clock $19.99. Tell me who it's for and I'll point you to the best fit.";
  if (has("discount", "coupon", "refund", "return", "code"))
    return "I can't promise discounts or refunds here — the prices on the page are the prices, with free US shipping included. For anything about a specific order, email jaysmoneyguides@zohomail.com and the owner will help you directly.";
  if (has("order", "checkout", "account", "guest", "pay"))
    return "The store is temporarily paused and isn't accepting new orders right now, so checkout is turned off at the moment. I'm happy to answer questions about any product, and you can also email jaysmoneyguides@zohomail.com.";
  if (has("contact", "email", "support", "help", "human", "person"))
    return "You can reach the store owner any time at jaysmoneyguides@zohomail.com. I'm the store's AI assistant, and I can also answer questions here about the products, prices and delivery.";
  if (has("hi", "hello", "hey"))
    return "Hi! I'm the store's AI assistant. I can help with the five gifts here — Star Projector ($39.99), Translation Earbuds ($44.99), LED Light Strip ($29.99), Drone Ball ($19.99) and 3D LED Clock ($19.99), all with free US shipping. The store is temporarily paused right now, but I can still help you pick the right gift. Who are you shopping for?";
  return "I can help with our five gifts — Star Projector $39.99, Translation Earbuds $44.99, LED Light Strip $29.99, Drone Ball $19.99, 3D LED Clock $19.99 — all with free US shipping. The store is temporarily paused and isn't accepting new orders right now, but I'm glad to answer questions about any of them, or email jaysmoneyguides@zohomail.com for anything else.";
}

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

  if (!apiKey) {
    return res.status(200).json({ reply: scriptedReply(message), fallback: true });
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
    generationConfig: { maxOutputTokens: 400, temperature: 0.6 },
  });

  let lastStatus = null;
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
      if (upstream.status === 404) {
        lastStatus = 404;
        continue;
      }
      if (!upstream.ok) {
        return res.status(200).json({ reply: scriptedReply(message), fallback: true });
      }
      const data = await upstream.json();
      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim() || "";
      if (!reply) {
        return res.status(200).json({ reply: scriptedReply(message), fallback: true });
      }
      return res.status(200).json({ reply });
    } catch {
      return res.status(200).json({ reply: scriptedReply(message), fallback: true });
    } finally {
      clearTimeout(timer);
    }
  }
  return res.status(200).json({ reply: scriptedReply(message), fallback: true });
};
