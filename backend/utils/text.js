/**
 * Small text helpers shared across controllers.
 */

// Escapes every RegExp-special character so user input can be used inside a
// `new RegExp(...)` as a literal. Without this, input such as "C++" or "("
// either throws (500 error) or lets a visitor run an expensive regex (ReDoS).
const escapeRegex = (str = "") => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Case-insensitive "contains" regex for user-typed search text.
const containsRegex = (str) => new RegExp(escapeRegex(String(str).trim()), "i");

// Coerces anything to a trimmed string (guards against objects/arrays being
// sent where a string is expected, e.g. { "$gt": "" } NoSQL-injection style
// payloads or plain type mistakes from a client).
const str = (value, max) => {
  if (value === undefined || value === null) return "";
  const s = (typeof value === "string" ? value : String(value)).trim();
  return max ? s.slice(0, max) : s;
};

// Job categories, mirroring the "Browse by category" tiles on the homepage.
// Used by the public job search (?category=) and the AI assistant so both
// classify jobs the same way.
const CATEGORY_PATTERNS = {
  Engineering: /engineer(ing)?|developer|software|backend|front[\s-]?end|full[\s-]?stack|devops/i,
  Design: /\bdesign(er)?\b|ui\s?\/?\s?ux|graphic design/i,
  "Data & AI": /data scientist|data analy|machine learning|\bai\b|artificial intelligence|data engineer/i,
  Product: /product manager|product owner|\bproduct\b/i,
  Marketing: /marketing|\bseo\b|content market|growth market|social media|digital market/i,
  Operations: /operations|supply chain|logistics|\bhr\b|human resources|business operations/i,
};

module.exports = { escapeRegex, containsRegex, str, CATEGORY_PATTERNS };
