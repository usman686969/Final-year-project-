import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";
import DashSidebar from "../components/DashSidebar.jsx";
import InterviewModal from "../components/InterviewModal.jsx";
import SafeImg from "../components/SafeImg.jsx";
import Modal from "../components/Modal.jsx";
import ActionMenu from "../components/ActionMenu.jsx";
import { useUI } from "../context/UIContext.jsx";
import { experienceSummary, experienceFacts, fitStatusClass, fitStatusLabel } from "../utils/experience.js";
import {
  IoBriefcaseOutline,
  IoSparkles,
  IoCalendarOutline,
  IoChatbubbleOutline,
  IoDocumentTextOutline,
  IoCheckmarkCircleOutline,
  IoCloseCircleOutline,
  IoRefreshOutline,
} from "react-icons/io5";
import { fmtSlot } from "../utils/dateFormat.js";

const STATUSES = ["Pending", "Shortlisted", "Accepted", "Rejected"];
const statusClass = {
  Pending: "badge-pending",
  Shortlisted: "badge-shortlisted",
  Accepted: "badge-accepted",
  Rejected: "badge-rejected",
};

const SORTS = [
  { value: "best", label: "Best fit (Hire Score)" },
  { value: "skills", label: "Skill match" },
  { value: "experience", label: "Experience" },
  { value: "resume", label: "Resume score" },
  { value: "rating", label: "My rating" },
  { value: "newest", label: "Newest first" },
];

const sortFns = {
  best: (a, b) => (b.hireScore ?? 0) - (a.hireScore ?? 0),
  skills: (a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0),
  // experience fit first, then actual years as the tie-breaker
  experience: (a, b) =>
    (b.experienceFit?.score ?? 0) - (a.experienceFit?.score ?? 0) ||
    (b.resume?.experience?.effectiveYears ?? 0) - (a.resume?.experience?.effectiveYears ?? 0),
  resume: (a, b) => (b.resume?.score ?? 0) - (a.resume?.score ?? 0),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.hireScore ?? 0) - (a.hireScore ?? 0),
  newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
};

// green = strong, amber = decent, red = weak
const scoreClass = (score) => (score >= 70 ? "badge-accepted" : score >= 45 ? "badge-pending" : "badge-rejected");

const Stars = ({ value = 0, onChange }) => (
  <span className="stars" role="group" aria-label="Your rating">
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        type="button"
        key={n}
        className={n <= value ? "on" : ""}
        // clicking the current rating again clears it
        onClick={() => onChange(n === value ? 0 : n)}
        aria-label={`${n} star${n > 1 ? "s" : ""}`}
      >
        ★
      </button>
    ))}
  </span>
);

const Bar = ({ label, value, weight }) => (
  <div className="score-bar">
    <div className="score-bar-label">
      <span>{label}</span>
      <span className="muted">{value}/100 · {weight} of score</span>
    </div>
    <div className="score-bar-track"><div style={{ width: `${Math.min(100, value)}%` }} /></div>
  </div>
);

const ManageApplications = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [jobFilter, setJobFilter] = useState("all");
  const [sortBy, setSortBy] = useState("best");
  const [search, setSearch] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [viewingId, setViewingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savingNote, setSavingNote] = useState(null);
  const [interviews, setInterviews] = useState([]);
  const [schedulingFor, setSchedulingFor] = useState(null);

  const [actionError, setActionError] = useState(""); // page-level load error
  const { toast, confirm } = useUI();

  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiBusyId, setAiBusyId] = useState(null);

  const fetchApplications = () => {
    setLoading(true);
    api
      .get("/applications/recruiter")
      .then((res) => {
        setApplications(res.data.applications || []);
        setAiEnabled(!!res.data.aiEnabled);
      })
      .catch((err) => setActionError(err.response?.data?.message || "Couldn't load applications. Please refresh the page."))
      .finally(() => setLoading(false));
  };

  // AI scores are produced in the background; quietly pick them up as they land.
  const pendingAi = aiEnabled && applications.some((a) => a.aiScore == null);
  useEffect(() => {
    if (!pendingAi) return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      api
        .get("/applications/recruiter")
        .then((res) => setApplications(res.data.applications || []))
        .catch(() => {});
      if (tries >= 6) clearInterval(timer);
    }, 7000);
    return () => clearInterval(timer);
  }, [pendingAi]);

  const rescoreAi = async (app) => {
    setAiBusyId(app._id);
    try {
      const res = await api.post(`/applications/${app._id}/ai-score`);
      fetchApplicationsSilently();
      toast.success(`AI score updated: ${res.data.aiMatch.score}/100`);
    } catch (err) {
      showError(err, "Couldn't run the AI score");
    } finally {
      setAiBusyId(null);
    }
  };

  const fetchApplicationsSilently = () =>
    api
      .get("/applications/recruiter")
      .then((res) => setApplications(res.data.applications || []))
      .catch(() => {});

  const fetchInterviews = () => api.get("/interviews/mine").then((res) => setInterviews(res.data.interviews || [])).catch(() => {});

  useEffect(() => {
    fetchApplications();
    fetchInterviews();
  }, []);

  const showError = (err, fallback) => toast.error(err?.response?.data?.message || fallback);

  // latest non-cancelled interview per application
  const interviewFor = (appId) =>
    interviews.find((i) => i.application === appId && i.status !== "Cancelled");

  const cancelInterview = async (id) => {
    const ok = await confirm({
      title: "Cancel this interview?",
      message: "The candidate will be notified by email and in the app.",
      confirmLabel: "Cancel interview",
      cancelLabel: "Keep it",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.put(`/interviews/${id}/cancel`);
      fetchInterviews();
      toast.success("Interview cancelled — the candidate has been notified.");
    } catch (err) {
      showError(err, "Couldn't cancel the interview");
    }
  };

  const patch = (ids, changes) =>
    setApplications((prev) => prev.map((a) => (ids.includes(a._id) ? { ...a, ...changes } : a)));

  const STATUS_TOAST = {
    Shortlisted: "shortlisted — they've been notified",
    Accepted: "accepted — they've been notified",
    Rejected: "rejected",
    Pending: "moved back to Pending",
  };

  const handleStatus = async (app, status) => {
    // Final decisions email the candidate, so confirm them first.
    if (status === "Rejected" || status === "Accepted") {
      const ok = await confirm({
        title: status === "Accepted" ? `Accept ${app.seeker?.name || "this candidate"}?` : `Reject ${app.seeker?.name || "this candidate"}?`,
        message:
          status === "Accepted"
            ? "They'll get an email and a notification that their application was accepted."
            : "They'll be notified that you're not moving forward, and any open interview will be cancelled.",
        confirmLabel: status === "Accepted" ? "Accept" : "Reject",
        danger: status === "Rejected",
      });
      if (!ok) return;
    }
    try {
      await api.put(`/applications/${app._id}/status`, { status });
      patch([app._id], { status });
      toast.success(`${app.seeker?.name || "Application"} ${STATUS_TOAST[status]}.`);
      // Rejecting cancels any open interview on the server.
      if (status === "Rejected") fetchInterviews();
    } catch (err) {
      showError(err, "Couldn't update the application status");
    }
  };

  const handleRating = async (appId, rating) => {
    patch([appId], { rating });
    try {
      await api.put(`/applications/${appId}/review`, { rating });
    } catch (err) {
      fetchApplications();
    }
  };

  const saveNote = async (app) => {
    const note = noteDrafts[app._id] ?? app.recruiterNote ?? "";
    setSavingNote(app._id);
    try {
      await api.put(`/applications/${app._id}/review`, { note });
      patch([app._id], { recruiterNote: note.trim() });
      setNoteDrafts((d) => {
        const { [app._id]: _removed, ...rest } = d;
        return rest;
      });
      toast.success("Note saved.");
    } catch (err) {
      showError(err, "Couldn't save the note");
    } finally {
      setSavingNote(null);
    }
  };

  const toggleSelected = (appId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(appId) ? next.delete(appId) : next.add(appId);
      return next;
    });
  };

  const handleBulkStatus = async (status, ids = [...selected]) => {
    if (!ids.length) return;
    if (status === "Rejected" || status === "Accepted") {
      const ok = await confirm({
        title: `${status === "Accepted" ? "Accept" : "Reject"} ${ids.length} candidate${ids.length > 1 ? "s" : ""}?`,
        message: "Each candidate will be notified by email and in the app.",
        confirmLabel: status === "Accepted" ? "Accept all" : "Reject all",
        danger: status === "Rejected",
      });
      if (!ok) return;
    }
    setBulkBusy(true);
    try {
      // allSettled: one failure must not hide the ones that did succeed.
      const results = await Promise.allSettled(ids.map((id) => api.put(`/applications/${id}/status`, { status })));
      const done = ids.filter((_, i) => results[i].status === "fulfilled");
      patch(done, { status });
      setSelected(new Set());
      if (done.length) toast.success(`${done.length} application${done.length > 1 ? "s" : ""} ${STATUS_TOAST[status]}.`);
      if (done.length < ids.length) {
        toast.error(`${ids.length - done.length} of ${ids.length} applications couldn't be updated. Please try again.`);
      }
      if (status === "Rejected") fetchInterviews();
    } finally {
      setBulkBusy(false);
    }
  };

  const viewResume = async (appId) => {
    setViewingId(appId);
    try {
      const res = await api.get(`/applications/${appId}/resume`, { responseType: "blob" });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, "_blank", "noopener,noreferrer");
      // Release the blob URL once the new tab has had a chance to load it.
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error("Could not open this resume. The file may be missing on the server.");
    } finally {
      setViewingId(null);
    }
  };

  // Jobs that actually have applicants, for the job dropdown.
  const jobs = useMemo(() => {
    const map = new Map();
    applications.forEach((a) => {
      if (a.job?._id) map.set(a.job._id, a.job.title);
    });
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [applications]);

  // Everything except the status tab, so tab counts reflect the other filters.
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications
      .filter((a) => jobFilter === "all" || a.job?._id === jobFilter)
      .filter((a) => (a.hireScore ?? 0) >= minScore)
      .filter(
        (a) =>
          !q ||
          a.seeker?.name?.toLowerCase().includes(q) ||
          a.seeker?.email?.toLowerCase().includes(q) ||
          (a.seeker?.skills || []).some((s) => s.toLowerCase().includes(q)) ||
          (a.matchedSkills || []).some((s) => s.toLowerCase().includes(q))
      );
  }, [applications, jobFilter, minScore, search]);

  const counts = useMemo(() => {
    const c = { All: scoped.length };
    STATUSES.forEach((s) => (c[s] = scoped.filter((a) => a.status === s).length));
    return c;
  }, [scoped]);

  const visible = useMemo(
    () => scoped.filter((a) => filter === "All" || a.status === filter).sort(sortFns[sortBy]),
    [scoped, filter, sortBy]
  );

  // "Top picks": best three still-open candidates for the chosen job.
  const topPicks = useMemo(() => {
    if (jobFilter === "all") return [];
    return applications
      .filter((a) => a.job?._id === jobFilter && a.status === "Pending" && (a.hireScore ?? 0) >= 45)
      .sort(sortFns.best)
      .slice(0, 3);
  }, [applications, jobFilter]);

  const compareList = applications.filter((a) => selected.has(a._id));
  const canCompare = selected.size >= 2 && selected.size <= 3;

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Applications</h1>
            <p>Ranked by Hire Score — skills, experience, resume quality and cover letter combined. Shortlist, compare and decide.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="recruiter" />

          <div>
            {actionError && (
              <div className="alert alert-error flex-between" role="alert">
                <span>{actionError}</span>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setActionError("")}>Dismiss</button>
              </div>
            )}
            <div className="card mb-16 app-toolbar">
              <input
                className="app-search"
                placeholder="Search name, email or skill…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select value={jobFilter} onChange={(e) => { setJobFilter(e.target.value); setSelected(new Set()); }} aria-label="Filter by job">
                <option value="all">All jobs ({applications.length})</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>{j.title}</option>
                ))}
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort applicants">
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>Sort: {s.label}</option>
                ))}
              </select>
            </div>

            <div className="flex-between mb-16" style={{ gap: 10 }}>
              <div className="flex gap-8">
                {["All", ...STATUSES].map((f) => (
                  <button
                    key={f}
                    className={`btn btn-sm ${filter === f ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setFilter(f)}
                  >
                    {f} <span className="tab-count">{counts[f]}</span>
                  </button>
                ))}
              </div>

              <div className="flex gap-8" style={{ alignItems: "center" }}>
                <span className="muted" style={{ fontSize: "0.8125rem" }}>Hire Score:</span>
                {[0, 45, 70].map((m) => (
                  <button
                    key={m}
                    className={`btn btn-sm ${minScore === m ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setMinScore(m)}
                  >
                    {m === 0 ? "All" : `${m}+`}
                  </button>
                ))}
              </div>
            </div>

            {topPicks.length > 0 && (
              <div className="card mb-16 top-picks">
                <div className="flex-between">
                  <div>
                    <b><IoSparkles className="i-inline" size={14} style={{ color: "var(--amber)" }} /> AI top picks for this job</b>
                    <div className="muted" style={{ fontSize: "0.8125rem" }}>
                      {topPicks.map((a, i) => `${i + 1}. ${a.seeker?.name} (${a.hireScore})`).join("   ")}
                    </div>
                  </div>
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={bulkBusy}
                    onClick={() => handleBulkStatus("Shortlisted", topPicks.map((a) => a._id))}
                  >
                    Shortlist top {topPicks.length}
                  </button>
                </div>
              </div>
            )}

            {selected.size > 0 && (
              <div className="card mb-16 bulk-bar">
                <b style={{ fontSize: "0.875rem" }}>{selected.size} selected</b>
                <button className="btn btn-sm btn-outline" disabled={!canCompare} onClick={() => setComparing(true)} title="Select 2 or 3 candidates to compare">
                  Compare{canCompare ? "" : " (pick 2–3)"}
                </button>
                <button className="btn btn-sm btn-outline" disabled={bulkBusy} onClick={() => handleBulkStatus("Shortlisted")}>Shortlist</button>
                <button className="btn btn-sm btn-primary" disabled={bulkBusy} onClick={() => handleBulkStatus("Accepted")}>Accept</button>
                <button className="btn btn-sm btn-danger" disabled={bulkBusy} onClick={() => handleBulkStatus("Rejected")}>Reject</button>
                <button className="btn btn-sm btn-outline" disabled={bulkBusy} onClick={() => setSelected(new Set())}>Clear</button>
              </div>
            )}

            <div className="card">
              {loading ? (
                <Loader />
              ) : visible.length ? (
                visible.map((app) => {
                  const draft = noteDrafts[app._id];
                  const noteValue = draft ?? app.recruiterNote ?? "";
                  const noteDirty = draft !== undefined && draft.trim() !== (app.recruiterNote || "");
                  return (
                    <div key={app._id}>
                      <div className="list-row">
                        <div className="flex gap-12" style={{ alignItems: "center", flexWrap: "nowrap" }}>
                          <input
                            type="checkbox"
                            checked={selected.has(app._id)}
                            onChange={() => toggleSelected(app._id)}
                            aria-label="Select applicant"
                          />
                          <span className="avatar" style={{ width: 38, height: 38, flexShrink: 0 }}>
                            <SafeImg
                              src={app.seeker?.profilePicture ? resolveUploadUrl(app.seeker.profilePicture) : ""}
                              fallback={(app.seeker?.name || "?").charAt(0).toUpperCase()}
                            />
                          </span>
                          <div>
                            <b>{app.seeker?.name || "Deleted account"}</b>
                            {app.jobRank <= 3 && app.jobApplicants > 1 && (
                              <span className="rank-chip" title="Rank among all applicants for this job">#{app.jobRank} of {app.jobApplicants}</span>
                            )}
                            <div className="muted" style={{ fontSize: "0.8125rem" }}>
                              {app.seeker?.email} · Applied for <strong>{app.job?.title}</strong> · Resume score: {app.resume?.score ?? "—"}/100
                              {app.resumeIsCurrent && (
                                <span title="The CV sent with this application is no longer available, so the candidate's current CV is shown."> (current CV)</span>
                              )}
                            </div>
                            {app.resume?.experience && (
                              <div className="exp-line">
                                <IoBriefcaseOutline className="i-inline" size={13} />
                                <span>{experienceSummary(app.resume.experience)}</span>
                                {app.experienceFit && (
                                  <span className={`badge badge-xs ${fitStatusClass(app.experienceFit.status)}`} title={app.experienceFit.summary}>
                                    {fitStatusLabel(app.experienceFit.status)}
                                  </span>
                                )}
                              </div>
                            )}
                            <Stars value={app.rating || 0} onChange={(n) => handleRating(app._id, n)} />
                            {(() => {
                              const iv = interviewFor(app._id);
                              if (!iv) return null;
                              const label = {
                                Proposed: "Interview offered — awaiting reply",
                                Confirmed: `Interview: ${iv.selectedSlot ? fmtSlot(iv.selectedSlot) : ""}`,
                                "Reschedule requested": "Candidate asked to reschedule",
                              }[iv.status];
                              return (
                                <div className={`iv-chip iv-${iv.status.split(" ")[0].toLowerCase()}`}>
                                  <IoCalendarOutline className="i-inline" size={13} /> {label}
                                  {iv.status === "Reschedule requested" && iv.rescheduleMessage ? ` — “${iv.rescheduleMessage}”` : ""}
                                  <button type="button" onClick={() => cancelInterview(iv._id)}>Cancel</button>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                        <div className="app-actions">
                          <span className={`badge ${scoreClass(app.hireScore ?? 0)}`} title={`Hire Score: 50% ${app.aiScore != null ? "AI fit" : "skills"}, 20% experience, 20% resume, 10% cover letter`}>
                            <IoSparkles className="i-inline" size={12} /> {app.hireScore ?? 0} · {app.fitLabel}
                          </span>
                          <span className={`badge ${statusClass[app.status]}`}>{app.status}</span>

                          {/* One clear next step per status; everything else lives in the ⋯ menu. */}
                          {app.status === "Pending" && (
                            <button className="btn btn-sm btn-primary" onClick={() => handleStatus(app, "Shortlisted")}>Shortlist</button>
                          )}
                          {app.status === "Shortlisted" && (
                            <button className="btn btn-sm btn-primary" onClick={() => handleStatus(app, "Accepted")}>Accept</button>
                          )}
                          {app.status === "Accepted" && (
                            <Link className="btn btn-sm btn-primary" to={`/messages?app=${app._id}`}>Message</Link>
                          )}
                          <button
                            className="btn btn-sm btn-outline"
                            onClick={() => viewResume(app._id)}
                            disabled={viewingId === app._id}
                          >
                            {viewingId === app._id ? <span className="spinner spinner-dark" /> : "View CV"}
                          </button>

                          <ActionMenu
                            label={`More actions for ${app.seeker?.name || "this applicant"}`}
                            items={[
                              {
                                label: expandedId === app._id ? "Hide details" : "Score & cover letter",
                                icon: IoDocumentTextOutline,
                                onClick: () => setExpandedId(expandedId === app._id ? null : app._id),
                              },
                              app.status === "Shortlisted" && { label: "Message", icon: IoChatbubbleOutline, to: `/messages?app=${app._id}` },
                              app.status !== "Rejected" && {
                                label: interviewFor(app._id) ? "Propose new interview times" : "Schedule interview",
                                icon: IoCalendarOutline,
                                onClick: () => setSchedulingFor(app),
                              },
                              app.status === "Pending" && { label: "Accept", icon: IoCheckmarkCircleOutline, onClick: () => handleStatus(app, "Accepted") },
                              "separator",
                              (app.status === "Accepted" || app.status === "Rejected") && {
                                label: "Reopen (back to Pending)",
                                icon: IoRefreshOutline,
                                onClick: () => handleStatus(app, "Pending"),
                              },
                              (app.status === "Pending" || app.status === "Shortlisted") && {
                                label: "Reject",
                                icon: IoCloseCircleOutline,
                                danger: true,
                                onClick: () => handleStatus(app, "Rejected"),
                              },
                            ]}
                          />
                        </div>
                      </div>

                      {expandedId === app._id && (
                        <div className="app-details">
                          <div className="app-details-grid">
                            <div>
                              <b style={{ fontSize: "0.875rem" }}>Why this Hire Score ({app.hireScore})</b>
                              {app.scoreWeights?.skills > 0 && (
                                <Bar label={app.aiScore != null ? "AI fit for this job" : "Skill match"} value={app.scoreBreakdown?.skills ?? 0} weight={`${app.scoreWeights.skills}%`} />
                              )}
                              {aiEnabled && (
                                <div className="exp-box" style={{ marginTop: 10 }}>
                                  <b><IoSparkles className="i-inline" size={12} /> AI assessment</b>
                                  {app.aiMatch?.summary ? (
                                    <>
                                      <span>{app.aiMatch.summary}</span>
                                      {app.aiMatch.strengths?.length > 0 && (
                                        <div style={{ fontSize: "0.8125rem", marginTop: 6 }}>
                                          <span style={{ color: "var(--success)" }}>✓</span> {app.aiMatch.strengths.join(" · ")}
                                        </div>
                                      )}
                                      {app.aiMatch.gaps?.length > 0 && (
                                        <div className="muted" style={{ fontSize: "0.8125rem" }}>✕ {app.aiMatch.gaps.join(" · ")}</div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="muted">{aiBusyId === app._id ? "Scoring…" : "Scoring this candidate with AI…"}</span>
                                  )}
                                  <div style={{ marginTop: 6 }}>
                                    <button type="button" className="btn btn-sm btn-outline" disabled={aiBusyId === app._id} onClick={() => rescoreAi(app)}>
                                      {aiBusyId === app._id ? <span className="spinner spinner-dark" /> : app.aiMatch?.summary ? "Re-run AI score" : "Run AI score now"}
                                    </button>
                                  </div>
                                </div>
                              )}
                              <Bar
                                label={`Experience fit (${app.experienceFit?.requiredLevel || "Entry Level"})`}
                                value={app.scoreBreakdown?.experience ?? 0}
                                weight={`${app.scoreWeights?.experience ?? 20}%`}
                              />
                              <Bar label="Resume quality" value={app.scoreBreakdown?.resume ?? 0} weight={`${app.scoreWeights?.resume ?? 20}%`} />
                              <Bar label="Cover letter" value={app.scoreBreakdown?.coverLetter ?? 0} weight={`${app.scoreWeights?.coverLetter ?? 10}%`} />
                              {app.relevanceFactor != null && app.relevanceFactor < 100 && (
                                <p className="muted" style={{ fontSize: "0.8125rem", margin: "6px 0 0" }}>
                                  Experience, resume and cover letter count at {app.relevanceFactor}% here — they measure
                                  how much experience and effort the candidate has, not whether it suits this role, so a
                                  low fit holds them back.
                                </p>
                              )}
                              {app.experienceFit?.summary && (
                                <div className="exp-box">
                                  <b>Experience check</b>
                                  <span>{app.experienceFit.summary}</span>
                                  {experienceFacts(app.resume?.experience).length > 0 && (
                                    <div className="exp-chips">
                                      {experienceFacts(app.resume.experience).map((f) => <span key={f}>{f}</span>)}
                                    </div>
                                  )}
                                  <em>Estimated from the dates and sections on the CV.</em>
                                </div>
                              )}
                              {(app.matchedSkills?.length > 0 || app.missingSkills?.length > 0) && (
                                <div style={{ fontSize: "0.8125rem", marginTop: 10 }}>
                                  {app.matchedSkills?.length > 0 && (
                                    <div style={{ marginBottom: 4 }}>
                                      <span style={{ color: "var(--success)" }}>✓ Has:</span> {app.matchedSkills.join(", ")}
                                    </div>
                                  )}
                                  {app.missingSkills?.length > 0 && (
                                    <div className="muted">✕ Missing: {app.missingSkills.join(", ")}</div>
                                  )}
                                </div>
                              )}
                              <div className="muted" style={{ fontSize: "0.8125rem", marginTop: 8 }}>
                                Phone: {app.seeker?.phone || "Not provided"}
                              </div>
                            </div>

                            <div>
                              <b style={{ fontSize: "0.875rem" }}>Cover letter</b>
                              <p style={{ whiteSpace: "pre-line", margin: "4px 0 14px" }}>
                                {app.coverLetter?.trim() ? app.coverLetter : <span className="muted">No cover letter was submitted.</span>}
                              </p>
                              <b style={{ fontSize: "0.875rem" }}>Private notes <span className="muted" style={{ fontWeight: 400 }}>(only you can see these)</span></b>
                              <textarea
                                className="note-box"
                                rows={3}
                                maxLength={1000}
                                placeholder="e.g. Strong React portfolio, ask about notice period…"
                                value={noteValue}
                                onChange={(e) => setNoteDrafts((d) => ({ ...d, [app._id]: e.target.value }))}
                              />
                              <button className="btn btn-sm btn-outline" disabled={!noteDirty || savingNote === app._id} onClick={() => saveNote(app)}>
                                {savingNote === app._id ? "Saving…" : "Save note"}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="empty-state">
                  <h3>No applications here</h3>
                  <p>Try a different status tab, job or search.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {schedulingFor && (
        <InterviewModal
          application={schedulingFor}
          existing={interviewFor(schedulingFor._id)}
          onClose={() => setSchedulingFor(null)}
          onSaved={() => {
            // inviting implies "Shortlisted" if it was still Pending (server does this too)
            if (schedulingFor.status === "Pending") patch([schedulingFor._id], { status: "Shortlisted" });
            setSchedulingFor(null);
            fetchInterviews();
          }}
        />
      )}

      {comparing && (
        <Modal onClose={() => setComparing(false)} label="Compare candidates">
            <div className="flex-between mb-16">
              <h3 style={{ margin: 0 }}>Compare candidates</h3>
              <button className="btn btn-sm btn-outline" onClick={() => setComparing(false)}>Close</button>
            </div>
            <div className="compare-scroll">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th />
                    {compareList.map((a) => (
                      <th key={a._id}>{a.seeker?.name}<div className="muted" style={{ fontWeight: 400, fontSize: "0.75rem" }}>{a.job?.title}</div></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Hire Score", (a) => `${a.hireScore} · ${a.fitLabel}`],
                    ["Skill match", (a) => `${a.scoreBreakdown?.skills ?? 0}%`],
                    ["Experience", (a) => (a.resume?.experience ? experienceSummary(a.resume.experience) : "—")],
                    ["Experience fit", (a) => (a.experienceFit ? `${a.experienceFit.score}/100 · ${fitStatusLabel(a.experienceFit.status)}` : "—")],
                    ["Resume score", (a) => `${a.scoreBreakdown?.resume ?? 0}/100`],
                    ["Cover letter", (a) => (a.coverLetter?.trim() ? `${a.coverLetter.trim().length} chars` : "None")],
                    ["Has skills", (a) => (a.matchedSkills?.join(", ") || "—")],
                    ["Missing skills", (a) => (a.missingSkills?.join(", ") || "None")],
                    ["Your rating", (a) => (a.rating ? "★".repeat(a.rating) : "—")],
                    ["Applied", (a) => new Date(a.createdAt).toLocaleDateString()],
                    ["Status", (a) => a.status],
                  ].map(([label, get]) => {
                    const best = label === "Hire Score" ? Math.max(...compareList.map((a) => a.hireScore ?? 0)) : null;
                    return (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        {compareList.map((a) => (
                          <td key={a._id} className={best !== null && (a.hireScore ?? 0) === best ? "best-cell" : ""}>{get(a)}</td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr>
                    <th scope="row">Decide</th>
                    {compareList.map((a) => (
                      <td key={a._id}>
                        <div className="flex gap-8">
                          <button className="btn btn-sm btn-primary" disabled={a.status === "Accepted"} onClick={() => handleStatus(a, "Accepted")}>Accept</button>
                          <button className="btn btn-sm btn-outline" disabled={a.status !== "Pending"} onClick={() => handleStatus(a, "Shortlisted")}>Shortlist</button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
        </Modal>
      )}
    </div>
  );
};

export default ManageApplications;
