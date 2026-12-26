// User-uploaded images (avatars, company logos) are stored on the backend
// and referenced by a relative path like "/uploads/images/xyz.jpg". This
// resolves that into a URL the <img> tag can actually load, regardless of
// whether the API is reached via the Vite dev proxy (relative path works
// as-is) or a fully-qualified VITE_API_URL (needs the backend's origin
// prefixed). Google account pictures are already full URLs and are
// returned unchanged.
const API_BASE = import.meta.env.VITE_API_URL || "/api";
const BACKEND_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

export const resolveUploadUrl = (value) => {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${BACKEND_ORIGIN}${value}`;
};
