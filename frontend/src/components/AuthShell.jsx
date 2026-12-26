import React from "react";
import { Link } from "react-router-dom";

/**
 * Shared split-screen layout for the sign-in / sign-up pages, so both look
 * the same: a dark brand panel on the left (hidden on phones) and the form
 * on the right.
 *
 * Props:
 *  - heading, lede:  text on the brand panel
 *  - features:       [{ icon: Component, title, desc }]
 *  - foot:           small line at the bottom of the brand panel
 *  - children:       the form side
 */
const AuthShell = ({ heading, lede, features = [], foot = "Free for job seekers · No credit card needed", children }) => (
  <div className="auth-shell">
    <div className="auth-visual">
      <div>
        <Link to="/" className="brand" aria-label="Aurelius AI home">
          <span className="brand-mark">A</span>
          Aurelius <span className="brand-ai">AI</span>
        </Link>
        <h2>{heading}</h2>
        {lede && <p className="lede">{lede}</p>}

        {features.length > 0 && (
          <div className="auth-feature-list">
            {features.map(({ icon: Icon, title, desc }) => (
              <div className="auth-feature" key={title}>
                <span className="ic">{Icon && <Icon size={17} />}</span>
                <div>
                  <b>{title}</b>
                  <span className="desc">{desc}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="auth-visual-foot">{foot}</p>
    </div>

    <div className="auth-form-side">
      <div className="auth-form-inner">
        <Link to="/" className="auth-mobile-brand brand">
          <span className="brand-mark">A</span>
          Aurelius <span className="brand-ai">AI</span>
        </Link>
        {children}
      </div>
    </div>
  </div>
);

export default AuthShell;
