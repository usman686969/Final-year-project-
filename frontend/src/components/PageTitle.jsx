import { useLocation } from "react-router-dom";
import usePageTitle from "../hooks/usePageTitle.js";

/**
 * Names the browser tab after the current route.
 *
 * Kept in one place rather than repeated in 28 pages. Routes whose title
 * depends on loaded data (a job, a company) get a sensible placeholder here
 * and then set the real title themselves — this component's effect runs
 * before theirs, so the page always wins.
 */
const TITLES = [
  [/^\/$/, ""], // home keeps the full site title
  [/^\/login$/, "Sign in"],
  [/^\/register$/, "Create an account"],
  [/^\/forgot-password$/, "Reset your password"],
  [/^\/reset-password\//, "Choose a new password"],
  [/^\/verify-email\//, "Verify your email"],
  [/^\/privacy$/, "Privacy policy"],
  [/^\/terms$/, "Terms of use"],
  [/^\/jobs\/[^/]+$/, "Job details"],
  [/^\/jobs$/, "Find jobs"],
  [/^\/companies\/[^/]+$/, "Company"],
  [/^\/companies$/, "Companies"],
  [/^\/resume-analyzer$/, "AI resume analyzer"],
  [/^\/dashboard$/, "Dashboard"],
  [/^\/profile$/, "My profile"],
  [/^\/messages$/, "Messages"],
  [/^\/saved-jobs$/, "Saved jobs & alerts"],
  [/^\/my-applications$/, "My applications"],
  [/^\/recruiter\/dashboard$/, "Recruiter dashboard"],
  [/^\/recruiter\/company$/, "Company profile"],
  [/^\/recruiter\/jobs\/new$/, "Post a job"],
  [/^\/recruiter\/jobs\/[^/]+\/edit$/, "Edit job"],
  [/^\/recruiter\/jobs$/, "My job postings"],
  [/^\/recruiter\/analytics$/, "Hiring analytics"],
  [/^\/recruiter\/applications$/, "Applicants"],
  [/^\/admin\/dashboard$/, "Admin panel"],
  [/^\/admin\/companies$/, "Manage companies"],
  [/^\/admin\/jobs$/, "Manage jobs"],
  [/^\/admin\/users$/, "Manage users"],
];

const PageTitle = () => {
  const { pathname } = useLocation();
  const match = TITLES.find(([pattern]) => pattern.test(pathname));
  usePageTitle(match ? match[1] : "Page not found");
  return null;
};

export default PageTitle;
