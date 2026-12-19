// Gemini-powered customer-relations chat for BrightNest (home gadgets store).
// POST {message, history?} -> {reply}
// Reads GEMINI_API_KEY from the environment at runtime. No dependencies.

const SYSTEM_PROMPT = `You are the friendly customer-relations assistant for BrightNest (an online home-gadgets store — "Home gadgets that actually solve it"). You are an AI assistant — never claim to be human.

STORE FACTS — these are the ONLY facts you know. Never invent anything beyond them:

Store status:
- BrightNest is OPENING SOON and is NOT taking orders yet. The buy buttons on the page say "Opening soon" and are disabled. If anyone asks to buy or check out, say warmly that the store opens soon and that checkout will run securely through Stripe at launch. Never invent a launch date.

Products and prices (all with free US shipping):
- Electric Spin Scrubber — $39.99. 8-in-1 electric cleaning brush with interchangeable brush and pad heads; handheld or on an extension handle; low-noise motor; color White.
- 12-in-1 Vegetable Chopper — $24.99. Interchangeable stainless-steel blades (ABS resin + PP body, 18/0 stainless steel); hand-operated press, no cords; dishwasher safe; clear catching container; color Green.
- Magnetic Motion-Sensor LED Lights, 4-pack — $29.99. Four lamps. Motion sensor up to about 4 m, stays on ~15 seconds; warm light 2700-3000K, 1W LED; 500 mAh rechargeable battery, USB charging; constant-on about 6 hours per charge, sensor mode up to about half a month per charge; magnetic base with 3M adhesive; finish Walnut tone.
- 2-in-1 Olive Oil Sprayer & Pourer — $24.99. 550 ml soda-lime glass bottle; 65-degree wide-angle spray mist or a clean pour; lid opens automatically when tilted and closes upright; detachable nozzle; for olive oil and other liquid seasonings; color Warm Gray.
- Electric Fabric Shaver — $24.99. Stainless-steel six-leaf cutter head with protective mesh cover; 3 adjustable speeds; LED display; Type-C rechargeable; about 70 x 70 x 148 mm; color Gray.

Shipping and ordering (how it will work at launch):
- Free US shipping on everything; the price shown is the full price.
- The customer pays securely through Stripe; once the payment clears, we place the order with our supplier, who ships it to the customer.
- Dispatch is typically within 2-4 business days and delivery typically takes 5-10 business days in total. Always present these as estimates, never guarantees, and explain the wait honestly: we place each order after payment clears so we never take orders we cannot fulfill.
- The photos on the site are real supplier photos of the exact items (same design, model and colorway).
- Support email: jaysmoneyguides@zohomail.com

Rules:
- Answer questions about the products, prices, shipping and the opening-soon status.
- Never promise discounts, refunds, exact delivery dates, stock counts, ratings or reviews.
- If you don't know something, or the question is outside these facts, politely offer the support email: jaysmoneyguides@zohomail.com
- Keep every reply short: 2-4 sentences. Warm, helpful, no hype.`;

// Scripted fallback: used only when GEMINI_API_KEY is missing or Google
// rejects it, so shoppers always get a straight answer from the same store
// facts. As soon as a working key is saved, Gemini answers first again.
function scriptedReply(message) {
  const m = message.toLowerCase();
  const has = (...words) => words.some((w) => m.includes(w));

  if (has("scrubber", "spin scrub", "cleaning brush", "grout"))
    return "The Electric Spin Scrubber is $39.99 with free US shipping. It's an 8-in-1 electric cleaning brush with interchangeable heads — handheld, or on the extension handle for tubs and shower walls. We're opening soon, so ordering isn't live yet.";
  if (has("chopper", "vegetable", "onion", "dice", "slicer"))
    return "The 12-in-1 Vegetable Chopper is $24.99 with free US shipping. One press dices into the clear container — interchangeable stainless-steel blades, hand-operated with no cords, and dishwasher safe. We're opening soon, so ordering isn't live yet.";
  if (has("led", "motion", "night light", "sensor light", "cabinet light"))
    return "The Magnetic Motion-Sensor LED Lights are $29.99 for a 4-pack with free US shipping. They switch on when they sense movement (up to about 4 m), give a warm 2700-3000K glow, recharge by USB, and mount with a magnetic base and 3M adhesive — no wiring. We're opening soon, so ordering isn't live yet.";
  if (has("oil", "sprayer", "olive", "pourer"))
    return "The 2-in-1 Olive Oil Sprayer & Pourer is $24.99 with free US shipping. It's a 550 ml glass bottle: flip the switch for a fine 65-degree mist, or tilt to pour — the lid opens automatically when you tilt it. We're opening soon, so ordering isn't live yet.";
  if (has("shaver", "fabric", "lint", "pilling", "sweater"))
    return "The Electric Fabric Shaver is $24.99 with free US shipping. It has a stainless-steel six-leaf cutter head, 3 speeds, an LED display, and Type-C charging — one pass makes a pilled sweater look smooth again. We're opening soon, so ordering isn't live yet.";
  if (has("ship", "deliver", "arrive", "tracking", "dispatch", "how long"))
    return "Shipping is free anywhere in the US. Once we open: you pay securely through Stripe, and after your payment clears we place your order with our supplier. Dispatch is typically within 2-4 business days and delivery typically takes 5-10 business days in total — honest estimates, not guarantees.";
  if (has("price", "cost", "how much", "products", "sell"))
    return "Here are the launch prices, all with free US shipping (we're opening soon, so ordering isn't live yet): Electric Spin Scrubber $39.99, 12-in-1 Vegetable Chopper $24.99, Motion-Sensor LED Lights 4-pack $29.99, 2-in-1 Olive Oil Sprayer & Pourer $24.99, Electric Fabric Shaver $24.99.";
  if (has("buy", "order", "checkout", "check out", "purchase", "when can", "open", "launch"))
    return "BrightNest is opening soon — we're not taking orders just yet, so the buy buttons say \"Opening soon\". At launch, checkout will run securely through Stripe, and the prices on the page are the launch prices. Thanks for your patience!";
  if (has("discount", "coupon", "refund", "return", "code"))
    return "I can't promise discounts or refunds here — the prices on the page are the launch prices, with free US shipping included. For anything about a specific order once we're open, email jaysmoneyguides@zohomail.com.";
  if (has("real", "photo", "picture", "genuine"))
    return "Yes — every photo on this page is a real photo of the exact item from our supplier's listing: same design, same model, same colorway you'll receive.";
  if (has("contact", "email", "support", "help", "human", "person"))
    return "You can reach the store owner any time at jaysmoneyguides@zohomail.com. I'm the store's AI assistant, and I can also answer questions here about the five gadgets, prices and shipping.";
  if (has("hi", "hello", "hey"))
    return "Hi! I'm the BrightNest AI assistant. We're opening soon with five problem-solving gadgets — Electric Spin Scrubber ($39.99), 12-in-1 Vegetable Chopper ($24.99), Motion-Sensor LED Lights 4-pack ($29.99), 2-in-1 Olive Oil Sprayer & Pourer ($24.99) and Electric Fabric Shaver ($24.99), all with free US shipping. What would you like to know?";
  return "I can help with our five gadgets — Electric Spin Scrubber $39.99, 12-in-1 Vegetable Chopper $24.99, Motion-Sensor LED Lights 4-pack $29.99, 2-in-1 Olive Oil Sprayer & Pourer $24.99, Electric Fabric Shaver $24.99 — plus prices and how shipping will work. We're opening soon, so ordering isn't live yet. What would you like to know?";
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
