import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import SafeImg from "./SafeImg.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";
import { dashboardPathFor } from "../utils/roles.js";
import NotificationBell from "./NotificationBell.jsx";

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/");
    setMobileOpen(false);
  };

  const dashboardPath = dashboardPathFor(user?.role);
  // "Find jobs" and "Resume analyzer" are job-seeker features - a logged-out
  // visitor still sees them (so they know what the platform offers), but a
  // signed-in recruiter or admin goes straight to their own dashboard tools
  // instead of being shown seeker-only links that don't apply to them.
  const showSeekerLinks = !user || user.role === "jobseeker";

  // Close the mobile menu automatically whenever the route changes, and
  // lock background scroll while it's open.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  return (
    <>
      <header className="navbar">
        <div className="container navbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">A</span>
            Aurelius <span className="brand-ai">AI</span>
          </Link>

          <nav className="nav-links">
            {showSeekerLinks && <NavLink to="/jobs">Find jobs</NavLink>}
            <NavLink to="/companies">Companies</NavLink>
            {showSeekerLinks && <NavLink to="/resume-analyzer">Resume analyzer</NavLink>}
            {user && <NavLink to={dashboardPath}>{user.role === "admin" ? "Admin Panel" : "Dashboard"}</NavLink>}
          </nav>

          <div className="nav-actions">
            {user ? (
              <>
                <NotificationBell />
                <Link to={user.role === "jobseeker" ? "/profile" : dashboardPath} className="nav-user" style={{ textDecoration: "none", color: "inherit" }}>
                  <span className="avatar">
                    <SafeImg src={user.profilePicture ? resolveUploadUrl(user.profilePicture) : ""} fallback={user.name?.charAt(0).toUpperCase()} />
                  </span>
                  <span>{user.name}</span>
                </Link>
                <button className="btn btn-outline btn-sm" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm">Sign in</Link>
                <Link to="/register" className="btn btn-primary btn-sm">Get started</Link>
              </>
            )}
          </div>

          <button
            className={`mobile-menu-btn ${mobileOpen ? "is-open" : ""}`}
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      {/* Rendered as a sibling of <header>, not inside it: the navbar uses
          backdrop-filter, which (in every major browser) makes that element
          the containing block for any position:fixed descendant. Nesting
          this fixed-position panel inside it would trap it inside the
          navbar's own thin strip instead of covering the viewport. */}
      {mobileOpen && (
        <>
          <div className="mobile-menu-backdrop" onClick={() => setMobileOpen(false)} />
          <div className="mobile-menu">
            {showSeekerLinks && <NavLink to="/jobs" onClick={() => setMobileOpen(false)}>Find jobs</NavLink>}
            <NavLink to="/companies" onClick={() => setMobileOpen(false)}>Companies</NavLink>
            {showSeekerLinks && <NavLink to="/resume-analyzer" onClick={() => setMobileOpen(false)}>Resume analyzer</NavLink>}
            {user && (
              <NavLink to={dashboardPath} onClick={() => setMobileOpen(false)}>
                {user.role === "admin" ? "Admin Panel" : "Dashboard"}
              </NavLink>
            )}

            <hr className="rule" style={{ margin: "14px 0" }} />

            {user ? (
              <>
                <div className="nav-user mb-16">
                  <span className="avatar">
                    <SafeImg src={user.profilePicture ? resolveUploadUrl(user.profilePicture) : ""} fallback={user.name?.charAt(0).toUpperCase()} />
                  </span>
                  <span>{user.name}</span>
                </div>
                <button className="btn btn-outline btn-block" onClick={handleLogout}>Sign out</button>
              </>
            ) : (
              <div className="flex gap-8" style={{ flexDirection: "column" }}>
                <Link to="/login" className="btn btn-outline btn-block" onClick={() => setMobileOpen(false)}>Sign in</Link>
                <Link to="/register" className="btn btn-primary btn-block" onClick={() => setMobileOpen(false)}>Get started</Link>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
};

export default Navbar;
