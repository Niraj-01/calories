// Change the model here and every route follows.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

export class GeminiError extends Error {
  constructor(message, status = 502, code = null) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Ask Gemini for JSON that matches `schema`. responseSchema constrains the
 * decoder itself, so there are no markdown fences to strip or braces to hunt.
 */
export async function generateStructured({
  apiKey,
  contents,
  schema,
  systemInstruction,
  temperature = 0.1,
  thinkingBudget = 0,
  timeoutMs = 25_000,
  model = GEMINI_MODEL,
}) {
  // Read per call so tests can point it at a mock server.
  const base = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
  let response;
  try {
    response = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
      method: "POST",
      // The key goes in a header: URLs end up in logs.
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents,
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
        generationConfig: {
          temperature,
          responseMimeType: "application/json",
          responseSchema: schema,
          thinkingConfig: { thinkingBudget },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") throw new GeminiError("Timed out", 504);
    throw new GeminiError("Could not reach Gemini", 502);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new GeminiError(data?.error?.message || `Gemini responded ${response.status}`, response.status);
  }
  const candidate = data?.candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text || "").join("");
  if (!text) {
    const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || "no candidates";
    throw new GeminiError(`Empty response (${reason})`, 502, "empty");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError("Malformed JSON", 502, "empty");
  }
}
