/**
 * Minimal, dependency-free LLM client (Node 18+ fetch) with token streaming.
 *
 * Pick the provider in backend/.env:
 *   AI_PROVIDER = gemini | anthropic | openai     (default: gemini)
 *   AI_API_KEY  = your key
 *   AI_MODEL    = optional, a sensible default is used per provider
 *   AI_BASE_URL = optional, only for "openai" (OpenAI-compatible APIs such as
 *                 Groq https://api.groq.com/openai/v1 or OpenRouter)
 *
 * Everything funnels through streamChat(): pass onToken to get text as it is
 * generated (real-time UI), or ignore it and just await the final string.
 */

const DEFAULTS = {
  gemini: { model: "gemini-2.5-flash" },
  anthropic: { model: "claude-sonnet-5-5" },
  openai: { model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" },
};

const ALIASES = {
  chatgpt: "openai", gpt: "openai", openai: "openai",
  claude: "anthropic", anthropic: "anthropic",
  google: "gemini", gemini: "gemini",
};

// AI_PROVIDER may be a friendly name ("chatgpt", "claude"); if it is missing
// or unknown, guess from the key's prefix so a wrong name can't send a key to
// the wrong company.
const provider = () => {
  const named = ALIASES[String(process.env.AI_PROVIDER || "").trim().toLowerCase()];
  if (named) return named;
  const key = String(process.env.AI_API_KEY || "").trim();
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("sk-")) return "openai";
  return "gemini";
};

const isConfigured = () => Boolean(process.env.AI_API_KEY);

// OpenRouter keys (sk-or-...) speak the OpenAI protocol at a different URL and
// use "vendor/model" names.
const isOpenRouter = () => String(process.env.AI_API_KEY || "").trim().startsWith("sk-or-");
const baseUrl = () =>
  process.env.AI_BASE_URL || (isOpenRouter() ? "https://openrouter.ai/api/v1" : DEFAULTS.openai.baseUrl);
const modelName = () =>
  process.env.AI_MODEL || (provider() === "openai" && isOpenRouter() ? "openai/gpt-4o-mini" : DEFAULTS[provider()].model);

// Reads a Server-Sent-Events body and calls onData(jsonString) per event.
const readSSE = async (res, onData) => {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, "");
      const data = rawEvent
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (data && data !== "[DONE]") onData(data);
    }
  }
};

const buildRequest = ({ system, user, maxTokens, temperature }) => {
  const key = process.env.AI_API_KEY;
  const model = modelName();
  const p = provider();

  if (p === "anthropic") {
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: { model, max_tokens: maxTokens, temperature, system, stream: true, messages: [{ role: "user", content: user }] },
      extract: (evt) => (evt.type === "content_block_delta" ? evt.delta?.text || "" : ""),
    };
  }
  if (p === "openai") {
    const base = baseUrl().replace(/\/+$/, "");
    return {
      url: `${base}/chat/completions`,
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: {
        model,
        max_tokens: maxTokens,
        temperature,
        stream: true,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      },
      extract: (evt) => evt.choices?.[0]?.delta?.content || "",
    };
  }
  // gemini
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: maxTokens, temperature },
    },
    extract: (evt) => (evt.candidates?.[0]?.content?.parts || []).map((part) => part.text || "").join(""),
  };
};

/**
 * @param {object}   opts
 * @param {string}   opts.system
 * @param {string}   opts.user
 * @param {number}   [opts.maxTokens=2000]
 * @param {number}   [opts.temperature=0.2]
 * @param {function} [opts.onToken]  called with each new piece of text
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<string>} the full generated text
 */
const streamChat = async ({ system, user, maxTokens = 2000, temperature = 0.2, onToken, signal, timeoutMs = 90000 }) => {
  if (!isConfigured()) throw new Error("AI is not configured (set AI_API_KEY in backend/.env)");

  const req = buildRequest({ system, user, maxTokens, temperature });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (signal) signal.addEventListener("abort", () => controller.abort(), { once: true });

  try {
    const res = await fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new Error(`AI provider error ${res.status}: ${detail}`);
    }

    let full = "";
    await readSSE(res, (data) => {
      let evt;
      try {
        evt = JSON.parse(data);
      } catch {
        return;
      }
      const piece = req.extract(evt);
      if (piece) {
        full += piece;
        if (onToken) onToken(piece);
      }
    });
    if (!full.trim()) throw new Error("AI provider returned an empty response");
    return full;
  } finally {
    clearTimeout(timer);
  }
};

// Pulls the first JSON object/array out of a model reply (tolerates ``` fences
// and any prose around it).
const extractJSON = (text) => {
  const cleaned = String(text).replace(/```(?:json)?/gi, "");
  const starts = [cleaned.indexOf("{"), cleaned.indexOf("[")].filter((i) => i !== -1);
  if (!starts.length) return null;
  const start = Math.min(...starts);
  const open = cleaned[start];
  const close = open === "{" ? "}" : "]";
  const end = cleaned.lastIndexOf(close);
  if (end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
};

module.exports = { streamChat, extractJSON, isConfigured, provider, modelName };
