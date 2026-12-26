import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import GoogleAuthButton from "../components/GoogleAuthButton.jsx";
import VerifyEmailNotice from "../components/VerifyEmailNotice.jsx";
import AuthShell from "../components/AuthShell.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import { IoSparkles, IoLocateOutline, IoFlashOutline } from "react-icons/io5";
import { dashboardPathFor } from "../utils/roles.js";

const FEATURES = [
  { icon: IoSparkles, title: "AI resume scoring", desc: "Upload once, get a 0–100 score with real suggestions." },
  { icon: IoLocateOutline, title: "Matched recommendations", desc: "Jobs ranked by genuine overlap with your skills." },
  { icon: IoFlashOutline, title: "Apply in one click", desc: "Your resume travels with every application automatically." },
];

const Login = () => {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const { user: currentUser, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Back to the page that required sign-in (set by ProtectedRoute), otherwise
  // the user's own dashboard.
  const from = location.state?.from;
  const goNext = (user) => {
    const target = from?.pathname && from.pathname !== "/login" ? `${from.pathname}${from.search || ""}` : dashboardPathFor(user.role);
    navigate(target, { replace: true });
  };

  // Already signed in (e.g. pressed Back after logging in).
  if (currentUser && !loading) return <Navigate to={dashboardPathFor(currentUser.role)} replace />;

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setUnverifiedEmail(null);
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      goNext(user);
    } catch (err) {
      if (err.response?.data?.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(form.email.trim());
      } else if (!err.response) {
        setError("Can't reach the server. Make sure the backend is running (npm run dev in the backend folder) and VITE_API_URL is correct.");
      } else {
        setError(err.response?.data?.message || "Invalid credentials");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      heading="Job search, matched by what you can actually do."
      lede="Sign in to pick up where you left off — your applications, resume score, and AI-matched roles are waiting."
      features={FEATURES}
    >
      <div className="auth-head">
        <h2>Welcome back</h2>
        <p className="muted">Sign in to continue to Aurelius AI</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {unverifiedEmail && (
        <VerifyEmailNotice email={unverifiedEmail} message="Your account isn't verified yet. We sent a verification link to" />
      )}

      <GoogleAuthButton onSuccess={goNext} onError={(msg) => setError(msg)} />

      <div className="divider">or sign in with email</div>

      <form onSubmit={handleSubmit} noValidate={false}>
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={handleChange}
            placeholder="you@example.com"
          />
        </div>
        <div className="field">
          <div className="flex-between" style={{ alignItems: "baseline" }}>
            <label htmlFor="password">Password</label>
            <Link to="/forgot-password" className="auth-link-sm">Forgot password?</Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            value={form.password}
            onChange={handleChange}
            placeholder="Your password"
          />
        </div>
        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? <span className="spinner" /> : "Sign in"}
        </button>
      </form>

      <p className="auth-switch">
        Don't have an account? <Link to="/register">Create one free</Link>
      </p>
    </AuthShell>
  );
};

export default Login;
