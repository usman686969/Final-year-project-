import React, { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import GoogleAuthButton from "../components/GoogleAuthButton.jsx";
import VerifyEmailNotice from "../components/VerifyEmailNotice.jsx";
import AuthShell from "../components/AuthShell.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import { dashboardPathFor } from "../utils/roles.js";
import {
  IoPersonOutline,
  IoBriefcaseOutline,
  IoSparkles,
  IoLocateOutline,
  IoChatbubblesOutline,
  IoPeopleOutline,
  IoBarChartOutline,
  IoCheckmarkCircle,
} from "react-icons/io5";

// A new recruiter must create a company profile before posting jobs; anyone
// else (including an existing account signing in with Google from this
// page, e.g. an admin) goes to their own dashboard.
const afterSignUpPath = (user) =>
  user.role === "recruiter" && !user.company ? "/recruiter/company" : dashboardPathFor(user.role);

// The brand panel speaks to whichever role is selected.
const PANEL = {
  jobseeker: {
    heading: "Your next role, matched to your real skills.",
    lede: "Create a free profile, upload your CV once, and let Aurelius AI rank every opening by how well you fit.",
    features: [
      { icon: IoSparkles, title: "Instant resume score", desc: "A 0–100 score with clear, practical suggestions." },
      { icon: IoLocateOutline, title: "Jobs ranked for you", desc: "Recommendations based on the skills on your CV." },
      { icon: IoChatbubblesOutline, title: "Talk to recruiters", desc: "Chat and schedule interviews once you're shortlisted." },
    ],
    foot: "Free for job seekers · No credit card needed",
  },
  recruiter: {
    heading: "Hire faster with candidates ranked for you.",
    lede: "Post a role in minutes and review applicants sorted by a Hire Score that combines skills, CV quality and effort.",
    features: [
      { icon: IoPeopleOutline, title: "AI-ranked applicants", desc: "See the best fits first, with the reasons why." },
      { icon: IoSparkles, title: "Posting assistant", desc: "Get skills, salary range and a full description drafted." },
      { icon: IoBarChartOutline, title: "Hiring analytics", desc: "Views, funnel and conversion for every job." },
    ],
    foot: "Free to post · Pakistan-focused job market",
  },
};

const ROLES = [
  { value: "jobseeker", label: "Job Seeker", hint: "I'm looking for a job", icon: IoPersonOutline },
  { value: "recruiter", label: "Recruiter", hint: "I'm hiring", icon: IoBriefcaseOutline },
];

const Register = () => {
  // "/register?role=recruiter" (e.g. the footer's "Post a job") preselects Recruiter.
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState(searchParams.get("role") === "recruiter" ? "recruiter" : "jobseeker");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(null); // { email, previewUrl }
  const { user: currentUser, register } = useAuth();
  const navigate = useNavigate();

  if (currentUser && !loading) return <Navigate to={dashboardPathFor(currentUser.role)} replace />;

  const panel = PANEL[role];
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const passwordOk = form.password.length >= 6;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!passwordOk) {
      setError("Password must be at least 6 characters long");
      return;
    }

    setLoading(true);
    try {
      const data = await register(form.name.trim(), form.email.trim(), form.password, role);
      if (data.requiresVerification) {
        setPendingVerification({ email: data.email, previewUrl: data.previewUrl });
      } else if (data.user) {
        navigate(afterSignUpPath(data.user), { replace: true });
      }
    } catch (err) {
      if (!err.response) {
        setError("Can't reach the server. Make sure the backend is running (npm run dev in the backend folder) and VITE_API_URL is correct.");
      } else {
        setError(err.response?.data?.message || "Registration failed");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell heading={panel.heading} lede={panel.lede} features={panel.features} foot={panel.foot}>
      {pendingVerification ? (
        <>
          <div className="auth-head">
            <h2>Almost there!</h2>
            <p className="muted">One last step to activate your account.</p>
          </div>
          <VerifyEmailNotice email={pendingVerification.email} previewUrl={pendingVerification.previewUrl} />
          <p className="auth-switch">
            Already verified? <Link to="/login">Sign in</Link>
          </p>
        </>
      ) : (
        <>
          <div className="auth-head">
            <h2>Create your account</h2>
            <p className="muted">Join Aurelius AI — it takes less than a minute.</p>
          </div>

          <div className="role-cards" role="radiogroup" aria-label="Account type">
            {ROLES.map(({ value, label, hint, icon: Icon }) => (
              <button
                type="button"
                key={value}
                role="radio"
                aria-checked={role === value}
                className={`role-card${role === value ? " active" : ""}`}
                onClick={() => setRole(value)}
              >
                <span className="role-card-icon"><Icon size={18} /></span>
                <span className="role-card-text">
                  <b>{label}</b>
                  <span>{hint}</span>
                </span>
                {role === value && <IoCheckmarkCircle className="role-card-check" size={18} aria-hidden="true" />}
              </button>
            ))}
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <GoogleAuthButton
            role={role}
            onSuccess={(user) => navigate(afterSignUpPath(user), { replace: true })}
            onError={(msg) => setError(msg)}
          />

          <div className="divider">or sign up with email</div>

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="name">Full name</label>
              <input id="name" name="name" autoComplete="name" required maxLength={80} value={form.name} onChange={handleChange} placeholder="e.g. Ali Ahmed" />
            </div>
            <div className="field">
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" name="email" autoComplete="email" required value={form.email} onChange={handleChange} placeholder="you@example.com" />
              <p className="field-hint">We'll send a link to verify this address.</p>
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                required
                value={form.password}
                onChange={handleChange}
                placeholder="At least 6 characters"
              />
              {form.password && (
                <p className={`field-hint ${passwordOk ? "hint-ok" : ""}`}>
                  {passwordOk ? "✓ Looks good" : `${6 - form.password.length} more character${6 - form.password.length === 1 ? "" : "s"} needed`}
                </p>
              )}
            </div>
            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
              {loading ? <span className="spinner" /> : `Create ${role === "recruiter" ? "recruiter" : "job seeker"} account`}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
};

export default Register;
