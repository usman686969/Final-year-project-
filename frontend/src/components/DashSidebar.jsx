import React from "react";
import { NavLink } from "react-router-dom";
import Icon from "./Icon.jsx";

// Single source of truth for every dashboard's side navigation, so the
// job-seeker, recruiter, and admin areas all share the same look and the
// active-link logic never drifts out of sync across pages.
const LINKS = {
  jobseeker: [
    { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
    { to: "/profile", label: "My Profile", icon: "profile" },
    { to: "/my-applications", label: "Applications", icon: "applications" },
    { to: "/resume-analyzer", label: "My Resume", icon: "resume" },
    { to: "/messages", label: "Messages", icon: "chat" },
    { to: "/saved-jobs", label: "Saved & Alerts", icon: "star" },
    { to: "/jobs", label: "Browse Jobs", icon: "briefcase" },
  ],
  recruiter: [
    { to: "/recruiter/dashboard", label: "Dashboard", icon: "dashboard" },
    { to: "/recruiter/jobs", label: "My Jobs", icon: "briefcase" },
    { to: "/recruiter/applications", label: "Applications", icon: "applications" },
    { to: "/messages", label: "Messages", icon: "chat" },
    { to: "/recruiter/analytics", label: "Analytics", icon: "chart" },
    { to: "/recruiter/company", label: "Company Profile", icon: "company" },
  ],
  admin: [
    { to: "/admin/dashboard", label: "Dashboard", icon: "dashboard" },
    { to: "/admin/companies", label: "Companies", icon: "company" },
    { to: "/admin/jobs", label: "Jobs", icon: "briefcase" },
    { to: "/admin/users", label: "Users", icon: "users" },
  ],
};

const DashSidebar = ({ role }) => (
  <aside className="dash-sidebar">
    {(LINKS[role] || []).map((link) => (
      <NavLink
        key={link.to}
        to={link.to}
        className={({ isActive }) => `side-link${isActive ? " active" : ""}`}
      >
        <Icon name={link.icon} size={17} />
        <span>{link.label}</span>
      </NavLink>
    ))}
  </aside>
);

export default DashSidebar;
