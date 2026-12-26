import React from "react";

// A small, consistent outline icon set used across the dashboards and
// sidebars. Kept as plain SVG primitives (no external icon library) so the
// bundle stays light and every icon shares the same stroke weight.
const PATHS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" />
    </>
  ),
  users: (
    <>
      <circle cx="8.5" cy="8" r="3" />
      <path d="M2.5 19c1.1-3 3.3-4.6 6-4.6s4.9 1.6 6 4.6" />
      <circle cx="17" cy="8.5" r="2.4" />
      <path d="M15.3 14.7c2 .2 3.5 1.6 4.3 3.9" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2" />
      <path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5" />
      <path d="M3 12.5h18" />
    </>
  ),
  company: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M9 21v-4h6v4" />
      <path d="M8 7.5h1.5M8 11h1.5M8 14.5h1.5M14.5 7.5h1.5M14.5 11h1.5" />
    </>
  ),
  applications: (
    <>
      <path d="M7 3.5h7l4 4V20a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 20V4.7A1.2 1.2 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4" />
      <path d="M8.5 12.5h7M8.5 16h7" />
    </>
  ),
  resume: (
    <>
      <path d="M7 3.5h7l4 4V20a1.2 1.2 0 0 1-1.2 1.2H7A1.2 1.2 0 0 1 5.8 20V4.7A1.2 1.2 0 0 1 7 3.5Z" />
      <path d="M14 3.5V8h4" />
      <path d="M8.5 13.2 10 14.7l3.5-3.9" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.3 12.3 11 15l5-6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V10M11 20V4M18 20v-7" />
      <path d="M3 20h18" />
    </>
  ),
  star: (
    <path d="M12 3.5l2.6 5.5 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8Z" />
  ),
  building: (
    <>
      <rect x="4" y="3" width="10" height="18" rx="1.2" />
      <rect x="16" y="9" width="4" height="12" rx="1" />
      <path d="M7 7h1.5M7 11h1.5M7 15h1.5" />
    </>
  ),
  arrowUp: <path d="M12 19V6M6 11l6-6 6 6" />,
  pin: (
    <>
      <path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.4" />
    </>
  ),
  money: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M6 10v4M18 10v4" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  chat: (
    <>
      <path d="M4 5.5h16a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H9l-4.5 4V16H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  tools: (
    <>
      <path d="M14.5 6.5 17.5 3.5a4 4 0 0 1 3 5l-3.2 3.2" />
      <path d="M4 20 13 11" />
      <path d="M7 20.5 3.5 17l1.9-1.9a3 3 0 0 1 4.2 0l.3.3a3 3 0 0 1 0 4.2Z" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.4-1.9-.2-.5-.1-1.1.3-1.5.4-.4 1-.5 1.5-.3 1.6.6 3.3-.5 3.3-2.3C18.5 10 15.8 3 12 3Z" />
      <circle cx="7.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9" cy="8" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  cpu: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <rect x="3.5" y="10" width="2" height="4" />
      <rect x="18.5" y="10" width="2" height="4" />
      <rect x="10" y="3.5" width="4" height="2" />
      <rect x="10" y="18.5" width="4" height="2" />
    </>
  ),
  box: (
    <>
      <path d="M3.5 7.5 12 3l8.5 4.5V16.5L12 21l-8.5-4.5Z" />
      <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
    </>
  ),
  megaphone: (
    <>
      <path d="M3 10v4a1 1 0 0 0 1 1h2l1.5 5h2l-1-5h3l7 4V5l-7 4H4a1 1 0 0 0-1 1Z" />
      <path d="M19 9.5a4 4 0 0 1 0 5" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15.5V4M8 8l4-4 4 4" />
      <path d="M4.5 15.5V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2M12 18.5v2M20.5 12h-2M5.5 12h-2M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4M17.7 17.7l-1.4-1.4M7.7 7.7 6.3 6.3" />
    </>
  ),
};

const Icon = ({ name, size = 18, strokeWidth = 1.7, className = "", ...rest }) => {
  const content = PATHS[name];
  if (!content) return null;
  return (
    <svg
      className={`icon icon-${name} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      {...rest}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {content}
    </svg>
  );
};

export default Icon;
