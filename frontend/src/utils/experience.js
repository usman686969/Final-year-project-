// Display helpers for the CV experience analysis (see backend
// utils/experienceAnalyzer.js). Values are estimates, hence the "~".

export const fmtYears = (y) => {
  if (!y) return "0 yrs";
  if (y < 1) return `${Math.max(1, Math.round(y * 12))} mo`;
  return `${Math.round(y * 10) / 10} yr${y >= 2 ? "s" : ""}`;
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "Currently working" / "Last worked Nov 2025"
export const lastWorkedLabel = (exp) => {
  if (!exp) return "";
  if (exp.current) return "Currently working";
  if (!exp.lastWorkedAt) return "";
  const d = new Date(exp.lastWorkedAt);
  return `Last worked ${d.toLocaleDateString(undefined, { month: "short", year: "numeric" })}`;
};

// Short facts list, e.g. ["~2.5 yrs experience", "2 jobs", "1 internship", "4 projects", "Currently working"]
export const experienceFacts = (exp) => {
  if (!exp) return [];
  const facts = [];
  if (exp.years > 0) facts.push(`~${fmtYears(exp.years)} experience${exp.source === "stated" ? " (stated)" : ""}`);
  if (exp.jobs) facts.push(plural(exp.jobs, "job"));
  if (exp.internships) facts.push(plural(exp.internships, "internship"));
  if (exp.projects) facts.push(plural(exp.projects, "project"));
  const last = lastWorkedLabel(exp);
  if (last) facts.push(last);
  return facts;
};

export const experienceSummary = (exp) => {
  const facts = experienceFacts(exp);
  return facts.length ? facts.join(" · ") : "No work experience or projects found on the CV";
};

// badge colour for the experience-fit status
export const fitStatusClass = (status) =>
  status === "meets" ? "badge-accepted" : status === "above" ? "badge-shortlisted" : status === "below" ? "badge-rejected" : "badge-pending";

export const fitStatusLabel = (status) =>
  ({ meets: "Meets level", above: "Above level", below: "Below level", unknown: "Experience unclear" }[status] || "");
