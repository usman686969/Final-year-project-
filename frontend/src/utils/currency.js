// Aurelius AI is focused on the Pakistan job market, so all salary
// figures are quoted in Pakistani Rupees (monthly, as is standard on
// Pakistani job boards) rather than an annual USD figure.
export const formatPKR = (amount) => {
  const n = Number(amount) || 0;
  return `Rs ${n.toLocaleString("en-PK")}`;
};

export const formatSalaryRange = (min, max) => {
  if (!min && !max) return null;
  if (min && max && min === max) return `${formatPKR(min)}/month`;
  if (!max) return `${formatPKR(min)}+/month`;
  if (!min) return `Up to ${formatPKR(max)}/month`;
  return `${formatPKR(min)} – ${formatPKR(max)}/month`;
};
