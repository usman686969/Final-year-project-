import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/axios.js";

const ResetPassword = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (form.password !== form.confirm) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      await api.put(`/auth/reset-password/${token}`, { password: form.password });
      setDone(true);
      setTimeout(() => navigate("/login"), 2000);
    } catch (err) {
      if (!err.response) {
        setError("Can't reach the server. Make sure the backend is running.");
      } else {
        setError(err.response?.data?.message || "This reset link is invalid or has expired.");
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
          <h2>Set a new password</h2>
          <p className="lede">Choose a strong password you haven't used before.</p>
        </div>
        <p className="auth-visual-foot">Free for job seekers · No credit card needed</p>
      </div>

      <div className="auth-form-side">
        <div className="auth-form-inner">
          <div className="mb-24">
            <h2 style={{ marginBottom: 4 }}>Reset your password</h2>
            <p className="muted">This link expires 30 minutes after it was requested.</p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          {done ? (
            <div className="alert alert-success">
              Password updated successfully. Redirecting you to sign in…
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="password">New password</label>
                <input
                  id="password"
                  type="password"
                  name="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                />
              </div>
              <div className="field">
                <label htmlFor="confirm">Confirm new password</label>
                <input
                  id="confirm"
                  type="password"
                  name="confirm"
                  required
                  minLength={6}
                  value={form.confirm}
                  onChange={handleChange}
                  placeholder="••••••••"
                />
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                {loading ? <span className="spinner" /> : "Set new password"}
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

export default ResetPassword;
