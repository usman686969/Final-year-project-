import React, { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setSent(true);
      // Only present in dev mode (no real SMTP configured) - a link to view
      // the actually-sent email in a free Ethereal test inbox.
      setPreviewUrl(res.data.previewUrl || null);
    } catch (err) {
      if (!err.response) {
        setError("Can't reach the server. Make sure the backend is running.");
      } else {
        setError(err.response?.data?.message || "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-visual">
        <div>
          <div className="brand">
            <span className="brand-mark">A</span>
            Aurelius <span className="brand-ai">AI</span>
          </div>
          <h2>Forgot your password?</h2>
          <p className="lede">
            No problem — enter the email on your account and we'll send you
            a link to set a new one.
          </p>
        </div>
        <p className="auth-visual-foot">Free for job seekers · No credit card needed</p>
      </div>

      <div className="auth-form-side">
        <div className="auth-form-inner">
          <div className="mb-24">
            <h2 style={{ marginBottom: 4 }}>Reset your password</h2>
            <p className="muted">We'll email you a secure link.</p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          {sent ? (
            <div className="alert alert-success">
              <p style={{ margin: 0 }}>
                If an account exists for <b>{email}</b>, a password reset
                link is on its way. It expires in 30 minutes.
              </p>
              {previewUrl && (
                <p style={{ margin: "10px 0 0" }}>
                  Dev mode (no real email server configured) — view the sent
                  email here:{" "}
                  <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                    Open preview
                  </a>
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                {loading ? <span className="spinner" /> : "Send reset link"}
              </button>
            </form>
          )}

          <p className="center mt-24 muted" style={{ fontSize: "0.875rem" }}>
            <Link to="/login" style={{ color: "var(--blue)", fontWeight: 700 }}>Back to sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
