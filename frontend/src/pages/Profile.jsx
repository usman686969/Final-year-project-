import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import AvatarUpload from "../components/AvatarUpload.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const Profile = () => {
  const { user, refreshUser } = useAuth();
  const [resume, setResume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [skills, setSkills] = useState([]);
  const [jobMatchEmails, setJobMatchEmails] = useState(true);

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setPhone(user.phone || "");
    setSkills(user.skills || []);
    setJobMatchEmails(user.jobMatchEmails !== false);
  }, [user]);

  useEffect(() => {
    api.get("/resumes/mine")
      .then((res) => setResume(res.data.resume))
      .catch(() => setResume(null))
      .finally(() => setLoading(false));
  }, []);

  const addSkill = (raw) => {
    const value = raw.trim();
    if (!value) return;
    if (skills.some((s) => s.toLowerCase() === value.toLowerCase())) {
      setSkillInput("");
      return;
    }
    setSkills([...skills, value]);
    setSkillInput("");
  };

  const removeSkill = (skill) => setSkills(skills.filter((s) => s !== skill));

  const handleSkillKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkill(skillInput);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      // Include a skill that was typed but not yet confirmed with Enter.
      const pending = skillInput.trim();
      const allSkills = pending && !skills.some((s) => s.toLowerCase() === pending.toLowerCase()) ? [...skills, pending] : skills;
      if (pending) {
        setSkills(allSkills);
        setSkillInput("");
      }
      await api.put("/auth/me", { name: name.trim(), phone: phone.trim(), skills: allSkills, jobMatchEmails });
      await refreshUser();
      setMessage("Profile updated successfully.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save your profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !user) return <Loader />;

  // Profile completeness: five equally-weighted signals a recruiter cares about.
  const checks = [
    { label: "Full name", done: Boolean(name.trim()) },
    { label: "Phone number", done: Boolean(phone.trim()) },
    { label: "Profile photo", done: Boolean(user.profilePicture) },
    { label: "At least one skill", done: skills.length > 0 },
    { label: "CV / resume uploaded", done: Boolean(resume) },
  ];
  const completeness = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>My Profile</h1>
            <p>Keep this up to date — recruiters see it alongside every application.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="jobseeker" />

          <div>
            <div className="card mb-24">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>Profile completeness</h3>
                <b style={{ color: completeness === 100 ? "var(--success)" : "var(--ink)" }}>{completeness}%</b>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${completeness}%` }} />
              </div>
              <div className="mt-16">
                {checks.map((c) => (
                  <span key={c.label} className={`complete-check ${c.done ? "done" : ""}`}>
                    {c.done ? "✓" : "○"} {c.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="card mb-24">
              <div className="flex gap-16 mb-16" style={{ alignItems: "center" }}>
                <AvatarUpload
                  src={user.profilePicture}
                  fallback={user.name?.charAt(0).toUpperCase()}
                  uploadUrl="/auth/me/avatar"
                  fieldName="avatar"
                  size={64}
                  onUploaded={() => refreshUser()}
                />
                <div>
                  <h3 style={{ marginBottom: 2 }}>{user.name}</h3>
                  <p className="muted mb-0" style={{ fontSize: "0.875rem" }}>{user.email} · Click your photo to update it</p>
                </div>
              </div>

              {message && <div className="alert alert-success">{message}</div>}
              {error && <div className="alert alert-error">{error}</div>}

              <form onSubmit={handleSave}>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="name">Full name</label>
                    <input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label htmlFor="phone">Phone number</label>
                    <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92 3xx xxxxxxx" />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="skillInput">Skills</label>
                  <div className="chips mb-8">
                    {skills.map((s) => (
                      <span className="skill-chip" key={s}>
                        {s}
                        <button type="button" onClick={() => removeSkill(s)} aria-label={`Remove ${s}`} style={{ marginLeft: 6, border: "none", background: "none", cursor: "pointer", color: "inherit", fontWeight: 700 }}>×</button>
                      </span>
                    ))}
                  </div>
                  <input
                    id="skillInput"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={handleSkillKeyDown}
                    onBlur={() => addSkill(skillInput)}
                    placeholder="Type a skill and press Enter (e.g. React, Node.js)"
                  />
                  <p className="field-hint">These feed directly into your AI job match score — the more accurate, the better your recommendations.</p>
                </div>

                <div className="field">
                  <label className="pref-toggle" htmlFor="jobMatchEmails">
                    <input
                      id="jobMatchEmails"
                      type="checkbox"
                      checked={jobMatchEmails}
                      onChange={(e) => setJobMatchEmails(e.target.checked)}
                    />
                    <span>Email me when a new job matches my skills</span>
                  </label>
                  <p className="field-hint">
                    Turn this off and matching jobs will still appear in your notification bell — we just won't email you.
                  </p>
                </div>

                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <span className="spinner" /> : "Save profile"}
                </button>
              </form>
            </div>

            <div className="card">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>CV / Resume</h3>
                <Link to="/resume-analyzer" className="btn btn-outline btn-sm">
                  {resume ? "Manage resume" : "Upload resume"}
                </Link>
              </div>
              {resume ? (
                <div className="flex-between" style={{ flexWrap: "wrap" }}>
                  <div>
                    <b>{resume.fileName}</b>
                    <div className="muted" style={{ fontSize: "0.8125rem" }}>
                      Uploaded {new Date(resume.createdAt).toLocaleDateString()} · AI score {resume.score}/100
                    </div>
                  </div>
                  <span className="badge badge-accepted">CV on file</span>
                </div>
              ) : (
                <div className="flex-between" style={{ flexWrap: "wrap" }}>
                  <p className="muted mb-0">No CV uploaded yet — recruiters can't see a resume on your applications.</p>
                  <span className="badge badge-pending">Missing</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
