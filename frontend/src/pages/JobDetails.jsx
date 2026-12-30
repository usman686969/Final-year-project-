import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { formatSalaryRange } from "../utils/currency.js";
import { relativeTime } from "../utils/relativeTime.js";
import SaveButton from "../components/SaveButton.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import usePageTitle from "../hooks/usePageTitle.js";
import { useUI } from "../context/UIContext.jsx";
import {
  IoSparkles,
  IoLocationOutline,
  IoBriefcaseOutline,
  IoTrendingUpOutline,
  IoCashOutline,
  IoTimeOutline,
  IoShareSocialOutline,
  IoCheckmarkCircle,
  IoArrowBack,
  IoBusinessOutline,
  IoChevronForward,
} from "react-icons/io5";

const JobDetails = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [applyState, setApplyState] = useState({ status: "idle", message: "" });
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [cvFile, setCvFile] = useState(null);
  const [suggest, setSuggest] = useState({ loading: false, error: "", data: null, active: 0 });
  const [myResume, setMyResume] = useState(null);
  const [similar, setSimilar] = useState([]);
  const isSubmittingRef = useRef(false);
  const applyRef = useRef(null);
  const { toast, confirm } = useUI();

  // Name the tab after the job once it has loaded (PageTitle shows a generic
  // placeholder until then). `undefined` leaves the title untouched.
  usePageTitle(job ? `${job.title}${job.company?.name ? ` at ${job.company.name}` : ""}` : undefined);

  const isSeeker = user?.role === "jobseeker";

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    // Reset everything left over from a previously viewed job — since this
    // route only changes the :id param, React Router re-renders this same
    // component instance instead of remounting it, so a stale "already
    // applied" message, open form, cover letter or attached CV would
    // otherwise carry over to the new job's page.
    setJob(null);
    setSimilar([]);
    setApplyState({ status: "idle", message: "" });
    setShowApplyForm(false);
    setCoverLetter("");
    setCvFile(null);
    setSuggest({ loading: false, error: "", data: null, active: 0 });

    api
      .get(`/jobs/${id}`)
      .then((res) => {
        if (cancelled) return;
        const loaded = res.data.job;
        setJob(loaded);
        // "Similar jobs": other open roles sharing any of this job's main skills.
        const skills = (loaded.skillsRequired || []).slice(0, 3).join(",");
        if (skills) {
          api
            .get(`/jobs?skills=${encodeURIComponent(skills)}&limit=6`)
            .then((r) => !cancelled && setSimilar((r.data.jobs || []).filter((j) => j._id !== loaded._id).slice(0, 4)))
            .catch(() => {});
        }
      })
      .catch(() => !cancelled && setJob(null))
      .finally(() => !cancelled && setLoading(false));

    // If a job seeker has already applied to this specific job (in this or
    // a past session), reflect that immediately instead of waiting for
    // them to click Apply and get an error back.
    if (isSeeker) {
      api.get(`/applications/status/${id}`)
        .then((res) => {
          if (!cancelled && res.data.applied) {
            setApplyState({ status: "success", message: `You've already applied to this job (status: ${res.data.status}).` });
          }
        })
        .catch(() => {});
      api.get("/resumes/mine").then((res) => !cancelled && setMyResume(res.data.resume)).catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [id, isSeeker]);

  // For a signed-in seeker: which of the required skills they already have
  // (profile skills + skills detected on their CV).
  const skillMatch = useMemo(() => {
    if (!isSeeker || !job) return null;
    const mine = new Set([...(user?.skills || []), ...(myResume?.extractedSkills || [])].map((s) => s.toLowerCase()));
    const required = job.skillsRequired || [];
    const have = required.filter((s) => mine.has(s.toLowerCase()));
    return { have: new Set(have.map((s) => s.toLowerCase())), count: have.length, total: required.length };
  }, [isSeeker, job, user?.skills, myResume]);

  const openApplyForm = () => {
    // Come straight back to this job after signing in.
    if (!user) return navigate("/login", { state: { from: { pathname: `/jobs/${id}` } } });
    if (user.role !== "jobseeker") {
      setApplyState({ status: "error", message: "Only job seekers can apply for jobs." });
      return;
    }
    setShowApplyForm(true);
    setTimeout(() => applyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const shareJob = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: job.title, text: `${job.title} at ${job.company?.name || ""}`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied to clipboard.");
      }
    } catch {
      // user cancelled the share sheet - nothing to do
    }
  };

  const getSuggestions = async () => {
    setSuggest((s) => ({ ...s, loading: true, error: "" }));
    try {
      const res = await api.post("/applications/cover-letter-suggestions", { jobId: id });
      setSuggest({ loading: false, error: "", data: res.data, active: 0 });
    } catch (err) {
      setSuggest((s) => ({ ...s, loading: false, error: err.response?.data?.message || "Couldn't generate suggestions right now." }));
    }
  };

  // (Not named use…: that prefix is reserved for React hooks.)
  const applySuggestion = async (text) => {
    if (coverLetter.trim()) {
      const ok = await confirm({
        title: "Replace your cover letter?",
        message: "What you've written so far will be replaced with this suggestion.",
        confirmLabel: "Replace",
      });
      if (!ok) return;
    }
    setCoverLetter(text.slice(0, 4000));
  };

  const handleApply = async (e) => {
    e.preventDefault();
    // Synchronous guard: React state updates are async, so a very fast
    // double-click could otherwise fire two POST requests before the
    // "loading" state (and disabled button) actually renders.
    if (isSubmittingRef.current) return;

    if (!myResume && !cvFile) {
      setApplyState({ status: "error", message: "Attach a CV, or upload one to your profile first." });
      return;
    }
    if (cvFile && cvFile.size > 4 * 1024 * 1024) {
      setApplyState({ status: "error", message: "Your CV must be 4MB or smaller." });
      return;
    }

    isSubmittingRef.current = true;
    setApplyState({ status: "loading", message: "" });
    try {
      const formData = new FormData();
      formData.append("jobId", id);
      formData.append("coverLetter", coverLetter);
      if (cvFile) formData.append("resume", cvFile);
      await api.post("/applications", formData, { headers: { "Content-Type": "multipart/form-data" } });
      setApplyState({ status: "success", message: "Application submitted successfully!" });
      toast.success(`Applied to ${job.title}. Track it under My Applications.`);
      setShowApplyForm(false);
      // A CV attached here becomes the profile resume - keep it in sync.
      if (cvFile) api.get("/resumes/mine").then((res) => setMyResume(res.data.resume)).catch(() => {});
      setCvFile(null);
    } catch (err) {
      setApplyState({ status: "error", message: err.response?.data?.message || "Could not submit application" });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  if (loading) return <Loader />;
  if (!job) return (
    <div className="page container empty-state">
      <h3>Job not found</h3>
      <Link to="/jobs" className="btn btn-outline mt-16">Browse jobs</Link>
    </div>
  );

  const salary = formatSalaryRange(job.salaryMin, job.salaryMax) || "Not disclosed";
  const canApply = job.isActive && user?.role !== "recruiter" && user?.role !== "admin";

  return (
    <div className="page">
      <div className="container">
        <Link to="/jobs" className="jd-back"><IoArrowBack size={15} /> Back to jobs</Link>

        <div className="jd-layout">
          {/* ---------------- Main column ---------------- */}
          <div className="jd-main">
            <div className="card jd-header">
              <div className="jd-title-row">
                <CompanyLogo name={job.company?.name} logo={job.company?.logo} size="lg" />
                <div className="jd-title-text">
                  <h1>{job.title}</h1>
                  {job.company?._id ? (
                    <Link to={`/companies/${job.company._id}`} className="jd-company">{job.company.name}</Link>
                  ) : (
                    <span className="jd-company">{job.company?.name}</span>
                  )}
                </div>
                {!job.isActive && <span className="badge badge-rejected">Closed</span>}
              </div>

              <div className="jd-pills">
                <span><IoLocationOutline size={15} />{job.location}</span>
                <span><IoBriefcaseOutline size={15} />{job.jobType}</span>
                <span><IoTrendingUpOutline size={15} />{job.experienceLevel}</span>
                <span><IoTimeOutline size={15} />Posted {relativeTime(job.createdAt).toLowerCase()}</span>
              </div>

              <div className="jd-salary">
                <IoCashOutline size={18} />
                <span>{salary}</span>
              </div>

              {applyState.status === "success" && <div className="alert alert-success">{applyState.message}</div>}
              {applyState.status === "error" && <div className="alert alert-error">{applyState.message}</div>}
              {!job.isActive && applyState.status !== "success" && (
                <div className="alert alert-error">This job is closed and no longer accepting applications.</div>
              )}

              <div className="jd-actions">
                {canApply && applyState.status !== "success" && !showApplyForm && (
                  <button className="btn btn-accent btn-lg" onClick={openApplyForm}>
                    {user ? "Apply for this job" : "Sign in to apply"}
                  </button>
                )}
                <SaveButton jobId={job._id} withLabel />
                <button type="button" className="btn btn-outline" onClick={shareJob}>
                  <IoShareSocialOutline size={16} /> Share
                </button>
              </div>
            </div>

            {showApplyForm && applyState.status !== "success" && (
              <form ref={applyRef} className="card jd-apply" onSubmit={handleApply}>
                <h3>Apply for {job.title}</h3>

                <div className="field">
                  <div className="flex-between" style={{ marginBottom: 6 }}>
                    <label htmlFor="coverLetter" style={{ margin: 0 }}>Cover letter (optional)</label>
                    <button type="button" className="btn btn-sm btn-outline" onClick={getSuggestions} disabled={suggest.loading}>
                      {suggest.loading ? <span className="spinner spinner-dark" /> : <><IoSparkles className="i-inline" size={14} /> Suggest with AI</>}
                    </button>
                  </div>
                  {suggest.error && <div className="alert alert-error">{suggest.error}</div>}
                  {suggest.data && (
                    <div className="cl-suggest">
                      <div className="cl-tabs">
                        {suggest.data.suggestions.map((sg, i) => (
                          <button
                            type="button"
                            key={sg.label}
                            className={i === suggest.active ? "active" : ""}
                            onClick={() => setSuggest((s) => ({ ...s, active: i }))}
                          >
                            {sg.label}
                          </button>
                        ))}
                      </div>
                      <pre className="cl-preview">{suggest.data.suggestions[suggest.active].text}</pre>
                      <div className="flex gap-8" style={{ alignItems: "center" }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => applySuggestion(suggest.data.suggestions[suggest.active].text)}>
                          Use this
                        </button>
                        <span className="muted" style={{ fontSize: "0.78rem" }}>You can edit it after.</span>
                      </div>
                      <ul className="cl-tips">
                        {suggest.data.tips.map((t) => <li key={t}>{t}</li>)}
                      </ul>
                    </div>
                  )}
                  <textarea
                    id="coverLetter"
                    rows={6}
                    placeholder="Tell the recruiter why you're a great fit for this role…"
                    value={coverLetter}
                    maxLength={4000}
                    onChange={(e) => setCoverLetter(e.target.value)}
                  />
                  <p className="field-hint">{coverLetter.length}/4000</p>
                </div>

                <div className="field">
                  <label>CV / Resume</label>
                  {myResume && !cvFile && (
                    <p className="muted" style={{ fontSize: "0.875rem", marginBottom: 10 }}>
                      Using your profile resume: <b>{myResume.fileName}</b> (score {myResume.score}/100).
                    </p>
                  )}
                  <div className="flex gap-12" style={{ alignItems: "center", flexWrap: "wrap" }}>
                    <label className="btn btn-outline btn-sm" style={{ cursor: "pointer", margin: 0 }}>
                      {cvFile ? "Change file" : myResume ? "Attach a different CV" : "Attach CV"}
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx"
                        hidden
                        onChange={(e) => {
                          setCvFile(e.target.files[0] || null);
                          e.target.value = ""; // allow re-selecting the same file
                        }}
                      />
                    </label>
                    {cvFile && <span className="muted" style={{ fontSize: "0.8125rem" }}>{cvFile.name}</span>}
                  </div>
                  <p className="field-hint">
                    PDF, DOC, or DOCX, max 4MB. {myResume ? "Attaching a new CV here also updates your profile resume." : "Required since you don't have a resume on file yet."}
                  </p>
                </div>

                <div className="flex gap-8">
                  <button type="submit" className="btn btn-primary" disabled={applyState.status === "loading"}>
                    {applyState.status === "loading" ? <span className="spinner" /> : "Submit application"}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setShowApplyForm(false)}>Cancel</button>
                </div>
              </form>
            )}

            <div className="card jd-section">
              <div className="jd-section-head">
                <h3>Skills required</h3>
                {skillMatch && skillMatch.total > 0 && (
                  <span className={`jd-match ${skillMatch.count / skillMatch.total >= 0.6 ? "good" : ""}`}>
                    You have {skillMatch.count} of {skillMatch.total}
                  </span>
                )}
              </div>
              <div className="chips">
                {(job.skillsRequired || []).map((s) => {
                  const has = skillMatch?.have.has(s.toLowerCase());
                  return (
                    <span className={`jd-skill${has ? " has" : ""}`} key={s}>
                      {has && <IoCheckmarkCircle size={14} aria-label="You have this skill" />}
                      {s}
                    </span>
                  );
                })}
              </div>
              {skillMatch && skillMatch.count < skillMatch.total && (
                <p className="field-hint" style={{ marginTop: 12 }}>
                  Skills you have are highlighted. <Link to="/profile">Update your skills</Link> or{" "}
                  <Link to="/resume-analyzer">upload a newer CV</Link> if something's missing.
                </p>
              )}
            </div>

            <div className="card jd-section">
              <h3>About the role</h3>
              <div className="jd-description">{job.description}</div>
            </div>
          </div>

          {/* ---------------- Sidebar ---------------- */}
          <aside className="jd-aside">
            <div className="card jd-overview">
              <h4>Job overview</h4>
              <dl>
                <div><dt><IoCashOutline size={16} />Salary</dt><dd>{salary}</dd></div>
                <div><dt><IoBriefcaseOutline size={16} />Job type</dt><dd>{job.jobType}</dd></div>
                <div><dt><IoTrendingUpOutline size={16} />Experience</dt><dd>{job.experienceLevel}</dd></div>
                <div><dt><IoLocationOutline size={16} />Location</dt><dd>{job.location}</dd></div>
                <div><dt><IoTimeOutline size={16} />Posted</dt><dd>{new Date(job.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</dd></div>
              </dl>
              {canApply && applyState.status !== "success" && !showApplyForm && (
                <button className="btn btn-accent btn-block" onClick={openApplyForm}>
                  {user ? "Apply now" : "Sign in to apply"}
                </button>
              )}
            </div>

            {job.company && (
              <div className="card jd-company-card">
                <div className="jd-company-head">
                  <CompanyLogo name={job.company?.name} logo={job.company?.logo} size="md" />
                  <div style={{ minWidth: 0 }}>
                    <b>{job.company.name}</b>
                    {job.company.location && <span className="muted"><IoLocationOutline size={13} /> {job.company.location}</span>}
                  </div>
                </div>
                {job.company.description && (
                  <p className="jd-company-desc">
                    {job.company.description.length > 180 ? `${job.company.description.slice(0, 180)}…` : job.company.description}
                  </p>
                )}
                {job.company._id && (
                  <Link to={`/companies/${job.company._id}`} className="btn btn-outline btn-sm btn-block">
                    <IoBusinessOutline size={15} /> View company profile
                  </Link>
                )}
              </div>
            )}

            {similar.length > 0 && (
              <div className="card jd-similar">
                <h4>Similar jobs</h4>
                {similar.map((s) => (
                  <Link to={`/jobs/${s._id}`} className="jd-similar-item" key={s._id}>
                    <CompanyLogo name={s.company?.name} logo={s.company?.logo} size="xs" />
                    <span className="jd-similar-text">
                      <b>{s.title}</b>
                      <span>{s.company?.name} · {s.location}</span>
                    </span>
                    <IoChevronForward size={16} className="jd-similar-arrow" />
                  </Link>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

export default JobDetails;
