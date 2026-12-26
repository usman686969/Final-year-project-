import { TOKEN_KEY } from "./axios.js";

/**
 * POSTs to an SSE endpoint and calls onEvent(obj) for every `data:` event as it
 * arrives (axios can't stream in the browser, so this uses fetch).
 * Resolves when the stream ends; rejects on network / HTTP errors.
 */
export const streamPost = async (path, { onEvent, signal } = {}) => {
  const base = import.meta.env.VITE_API_URL || "/api";
  const token = localStorage.getItem(TOKEN_KEY);

  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { Accept: "text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      message = (await res.json()).message || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, "");
      const data = raw
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      if (!data) continue;
      try {
        onEvent?.(JSON.parse(data));
      } catch {
        /* ignore malformed event */
      }
    }
  }
};
