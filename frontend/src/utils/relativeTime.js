// Turns a timestamp into a short, friendly "posted X ago" label - more
// scannable in a grid of job cards than a raw date, and it makes genuinely
// fresh postings ("Posted today") stand out at a glance.
export const relativeTime = (dateInput) => {
  const date = new Date(dateInput);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1h ago" : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? "1w ago" : `${weeks}w ago`;
  return date.toLocaleDateString();
};

// A posting is "new" for its first 24 hours only - after that the badge
// disappears on its own (it's computed from the post time on every render).
export const isRecent = (dateInput) => {
  const hours = (Date.now() - new Date(dateInput).getTime()) / (1000 * 60 * 60);
  return hours < 24;
};
