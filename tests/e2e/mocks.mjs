import http from "node:http";

// Stand-ins for Gemini and the Firebase Auth backend, so the signed-in flow and
// the real API routes can be tested with no keys and no network.

const item = (name, query, grams, k, p, c, f, extra = {}) => ({
  name, query, quantity: 1, unit: "bowl", grams, confidence: "medium", packaged: false,
  per100g: { calories: k, protein: p, carbs: c, fat: f, fiber: 1 }, ...extra,
});

function gemini(body) {
  const parts = body.contents.at(-1).parts;
  if (parts.some((p) => p.inlineData)) {
    return { isFood: true, items: [item("Chicken Biryani", "chicken biryani", 320, 210, 10, 25, 8), item("Raita", "zz unknown raita", 80, 60, 3, 5, 3)] };
  }
  const text = parts[0].text;
  if (/protein/.test(text)) {
    // Echo a number out of the system prompt to prove the day's context arrived.
    const left = body.systemInstruction.parts[0].text.match(/protein: eaten (\d+) of (\d+)/);
    return { kind: "chat", reply: `You've had ${left?.[1]} of ${left?.[2]} g.`, meal: "lunch", items: [] };
  }
  if (/oats/.test(text)) return { kind: "meal", reply: "Got it.", meal: "breakfast", items: [item("Bowl of oats", "oats", 250, 70, 2.5, 12, 1.5)] };
  if (/typo/.test(text)) return { kind: "meal", reply: "Got it.", meal: "lunch", items: [item("Mystery stew", "zz stew", 200, 9, 5, 10, 5)] };
  return { kind: "meal", reply: "Got it.", meal: "lunch", items: [item("Zorblax stew", "zorblax stew", 200, 90, 6, 8, 4)] };
}

http
  .createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const send = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (req.url === "/ok") return send(200, {});
    if (req.url.includes("/v1beta/models/")) {
      if (req.headers["x-goog-api-key"] !== "test-key" || req.url.includes("key=")) return send(403, { error: { message: "bad key" } });
      const body = JSON.parse(raw);
      if (JSON.stringify(body.contents).includes("overload")) return send(429, { error: { message: "Quota exceeded for project secret-123" } });
      return send(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(gemini(body)) }] } }] });
    }
    if (req.url.includes("accounts:lookup")) return send(200, { users: [{ localId: "test-user", validSince: "0" }] });
    send(404, {});
  })
  .listen(3199, "127.0.0.1");
