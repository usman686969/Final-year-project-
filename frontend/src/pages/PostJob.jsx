import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { registerPostingForm } from "../utils/postingBridge.js";

const emptyForm = {
  title: "", description: "", location: "", skillsRequired: "",
  jobType: "Full-time", experienceLevel: "Entry Level", salaryMin: "", salaryMax: "", isActive: true,
};

// Only the editable fields are kept from a loaded job (not _id, company,
// recruiter, views...), so nothing unexpected is sent back on save.
const formFromJob = (job) => ({
  title: job.title || "",
  description: job.description || "",
  location: job.location || "",
  skillsRequired: (job.skillsRequired || []).join(", "),
  jobType: job.jobType || "Full-time",
  experienceLevel: job.experienceLevel || "Entry Level",
  salaryMin: job.salaryMin ? String(job.salaryMin) : "",
  salaryMax: job.salaryMax ? String(job.salaryMax) : "",
  isActive: job.isActive !== false,
});

const PostJob = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  // Expose the form to the recruiter assistant widget (read current values,
  // apply its suggestions).
  const formRef = useRef(form);
  formRef.current = form;
  useEffect(
    () =>
      registerPostingForm({
        getForm: () => formRef.current,
        apply: (patch) => setForm((f) => ({ ...f, ...patch })),
      }),
    []
  );

  useEffect(() => {
    setError("");
    setLoadError("");
    if (!isEdit) return undefined;
    let cancelled = false;
    setLoading(true);
    api
      .get(`/jobs/${id}`)
      .then((res) => !cancelled && setForm(formFromJob(res.data.job)))
      .catch((err) => !cancelled && setLoadError(err.response?.data?.message || "Couldn't load this job"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const skillsRequired = String(form.skillsRequired)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const salaryMin = Number(form.salaryMin) || 0;
    const salaryMax = Number(form.salaryMax) || 0;

    if (!skillsRequired.length) return setError("Add at least one required skill.");
    if (salaryMin < 0 || salaryMax < 0) return setError("Salary can't be negative.");
    if (salaryMin && salaryMax && salaryMin > salaryMax) return setError("Minimum salary can't be higher than the maximum salary.");

    setSaving(true);
    const payload = { ...form, skillsRequired, salaryMin, salaryMax };
    if (!isEdit) delete payload.isActive;
    try {
      if (isEdit) {
        await api.put(`/jobs/${id}`, payload);
      } else {
        await api.post("/jobs", payload);
      }
      navigate("/recruiter/jobs");
    } catch (err) {
      setError(err.response?.data?.message || "Could not save job");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader />;
  if (loadError) {
    return (
      <div className="page container empty-state">
        <h3>{loadError}</h3>
        <Link to="/recruiter/jobs" className="btn btn-outline mt-16">Back to my jobs</Link>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 680 }}>
        <h1>{isEdit ? "Edit Job" : "Post a New Job"}</h1>
        <div className="card mt-24">
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="title">Job title</label>
              <input id="title" name="title" required maxLength={120} value={form.title} onChange={handleChange} placeholder="Senior Frontend Engineer" />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="location">Location</label>
                <input id="location" name="location" required maxLength={120} value={form.location} onChange={handleChange} placeholder="Remote / Lahore, Karachi, Islamabad…" />
              </div>
              <div className="field">
                <label htmlFor="jobType">Job type</label>
                <select id="jobType" name="jobType" value={form.jobType} onChange={handleChange}>
                  <option>Full-time</option>
                  <option>Part-time</option>
                  <option>Contract</option>
                  <option>Internship</option>
                  <option>Remote</option>
                </select>
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="experienceLevel">Experience level</label>
                <select id="experienceLevel" name="experienceLevel" value={form.experienceLevel} onChange={handleChange}>
                  <option>Entry Level</option>
                  <option>Mid-Senior</option>
                  <option>Director/VP</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="salaryMin">Salary min (PKR / month)</label>
                <input id="salaryMin" name="salaryMin" type="number" min="0" step="1000" value={form.salaryMin} onChange={handleChange} placeholder="60000" />
              </div>
              <div className="field">
                <label htmlFor="salaryMax">Salary max (PKR / month)</label>
                <input id="salaryMax" name="salaryMax" type="number" min="0" step="1000" value={form.salaryMax} onChange={handleChange} placeholder="120000" />
              </div>
            </div>

            <div className="field">
              <label htmlFor="skillsRequired">Required skills (comma separated)</label>
              <input id="skillsRequired" name="skillsRequired" required value={form.skillsRequired} onChange={handleChange} placeholder="react, node.js, mongodb" />
            </div>

            <div className="field">
              <label htmlFor="description">Job description</label>
              <textarea id="description" name="description" required rows={6} maxLength={8000} value={form.description} onChange={handleChange} placeholder="Describe responsibilities, requirements, and benefits..." />
            </div>

            {isEdit && (
              <div className="field">
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    style={{ width: "auto" }}
                  />
                  Accepting applications (uncheck to close this job)
                </label>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
              {saving ? <span className="spinner" /> : isEdit ? "Save changes" : "Post job"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default PostJob;
