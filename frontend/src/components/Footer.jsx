import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

// Links adapt to who is signed in, so nobody is sent to "Create account"
// when they already have one (e.g. a recruiter clicking "Post a job").
const linksFor = (user) => {
  const role = user?.role;
  const seeker =
    role === "jobseeker"
      ? [
          { to: "/jobs", label: "Browse jobs" },
          { to: "/resume-analyzer", label: "Resume analyzer" },
          { to: "/my-applications", label: "My applications" },
          { to: "/saved-jobs", label: "Saved jobs & alerts" },
        ]
      : [
          { to: "/jobs", label: "Browse jobs" },
          { to: "/resume-analyzer", label: "Resume analyzer" },
          ...(role ? [] : [{ to: "/register", label: "Create a free account" }]),
        ];

  const recruiter =
    role === "recruiter"
      ? [
          { to: "/recruiter/jobs/new", label: "Post a job" },
          { to: "/recruiter/applications", label: "Review applicants" },
          { to: "/recruiter/analytics", label: "Hiring analytics" },
        ]
      : [
          { to: role ? "/companies" : "/register?role=recruiter", label: role ? "Hiring companies" : "Post a job" },
          ...(role ? [] : [{ to: "/login", label: "Recruiter sign in" }]),
        ];

  return { seeker, recruiter };
};

const FooterColumn = ({ title, links }) => (
  <div className="footer-col">
    <h4>{title}</h4>
    <ul>
      {links.map((l) => (
        <li key={l.to + l.label}>
          <Link to={l.to}>{l.label}</Link>
        </li>
      ))}
    </ul>
  </div>
);

const Footer = () => {
  const { user } = useAuth();
  const { seeker, recruiter } = linksFor(user);

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-about">
            <Link to="/" className="brand" style={{ marginBottom: 12 }}>
              <span className="brand-mark">A</span>
              Aurelius <span className="brand-ai">AI</span>
            </Link>
            <p className="footer-tagline">
              An intelligent recruitment platform connecting job seekers and
              recruiters through AI-powered resume analysis and job matching.
            </p>
            <span className="footer-badge">Built for the Pakistan job market</span>
          </div>

          <FooterColumn title="For Job Seekers" links={seeker} />
          <FooterColumn title="For Recruiters" links={recruiter} />
          <FooterColumn
            title="Platform"
            links={[
              { to: "/companies", label: "Companies" },
              { to: "/privacy", label: "Privacy policy" },
              { to: "/terms", label: "Terms of use" },
            ]}
          />
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Aurelius AI. All rights reserved.</span>
          <span>Final Year Project — The Islamia University of Bahawalpur</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
