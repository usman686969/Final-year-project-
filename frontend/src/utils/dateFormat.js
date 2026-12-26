// Dates are stored as UTC instants; show them in the viewer's own timezone.
export const fmtSlot = (date, timeZone) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", ...(timeZone ? { timeZone } : {}),
  }).format(new Date(date));

export const fmtShort = (date) =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(date));

// value for <input type="datetime-local" min=...>, in local time
export const localInputValue = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const userTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
