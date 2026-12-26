// Single source of truth for "where does this role land after sign-in" so
// Login, Register, Google sign-in, and the Navbar can't drift out of sync.
export const dashboardPathFor = (role) => {
  if (role === "admin") return "/admin/dashboard";
  if (role === "recruiter") return "/recruiter/dashboard";
  return "/dashboard";
};
