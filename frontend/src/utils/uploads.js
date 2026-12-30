// Blob and Google pictures use absolute URLs. Legacy local uploads need the API origin.
const API_BASE = import.meta.env.VITE_API_URL || "/api";
const BACKEND_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

export const resolveUploadUrl = (value) => {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${BACKEND_ORIGIN}${value}`;
};
