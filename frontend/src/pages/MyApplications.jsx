import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import { fmtSlot } from "../utils/dateFormat.js";
import { IoCalendarOutline } from "react-icons/io5";

const statusClass = { Pending: "badge-pending", Shortlisted: "badge-shortlisted", Accepted: "badge-accepted", Rejected: "badge-rejected" };

// The seeker's side of an interview: pick a slot, or ask for other times.
const InterviewPanel = ({ interview, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      const res = await fn();
      onChange(res.data.interview);
      setAsking(false);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const where = interview.mode === "Phone"
    ? "Phone call"
    : `${interview.mode}: ${interview.location}`;
  const isLink = /^https?:\/\//i.test(interview.location || "");

  return (
    <div className="iv-panel">
      <div className="iv-title"><IoCalendarOutline className="i-inline" size={15} /> Interview —{interview.status === "Proposed" ? "pick a time" : interview.status}</div>

      {error && <div className="alert alert-error" style={{ margin: "8px 0" }}>{error}</div>}

      {interview.status === "Proposed" && (
        <>
          <div className="iv-slots">
            {interview.slots.map((slot, i) => {
              const past = new Date(slot).getTime() < Date.now();
              return (
                <button key={slot} className="iv-slot" disabled={busy || past} onClick={() => run(() => api.put(`/interviews/${interview._id}/confirm`, { slotIndex: i }))}>
                  {fmtSlot(slot)}
                  <span>{past ? "passed" : "Confirm"}</span>
                </button>
              );
            })}
          </div>
          <p className="field-hint" style={{ margin: "6px 0" }}>Times shown in your local timezone.</p>
        </>
      )}

      {interview.status === "Confirmed" && (
        <p style={{ margin: "6px 0" }}>
          <b>{fmtSlot(interview.selectedSlot)}</b><br />
          {isLink ? <>{interview.mode}: <a href={interview.location} target="_blank" rel="noopener noreferrer">Join meeting</a></> : where}
        </p>
      )}

      {interview.status === "Reschedule requested" && (
        <p className="muted" style={{ margin: "6px 0" }}>You asked for other times. The recruiter will send new options.</p>
      )}

      {interview.note && <p className="muted" style={{ margin: "6px 0", fontSize: "0.85rem" }}>Note from recruiter: {interview.note}</p>}

      {["Proposed", "Confirmed"].includes(interview.status) && (
        asking ? (
          <div className="flex gap-8" style={{ marginTop: 8 }}>
            <input style={{ flex: 1, minWidth: 0 }} placeholder="Optional: when are you free?" maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} />
            <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(() => api.put(`/interviews/${interview._id}/reschedule`, { message }))}>Send</button>
            <button className="btn btn-sm btn-outline" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn btn-sm btn-outline" style={{ marginTop: 8 }} onClick={() => setAsking(true)}>
            {interview.status === "Proposed" ? "None of these work" : "Request a different time"}
          </button>
        )
      )}
    </div>
  );
};

const MyApplications = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [interviews, setInterviews] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/applications/mine")
      .then((res) => setApplications(res.data.applications || []))
      .catch((err) => setError(err.response?.data?.message || "Couldn't load your applications. Please refresh the page."))
      .finally(() => setLoading(false));
    api.get("/interviews/mine").then((res) => setInterviews(res.data.interviews || [])).catch(() => {});
  }, []);

  const interviewFor = (appId) => interviews.find((i) => i.application === appId && i.status !== "Cancelled");
  const updateInterview = (updated) => setInterviews((prev) => prev.map((i) => (i._id === updated._id ? { ...i, ...updated } : i)));

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>My Applications</h1>
            <p>Track the status of every role you've applied to.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="jobseeker" />

          <div className="card">
            {loading ? (
              <Loader />
            ) : error ? (
              <div className="alert alert-error">{error}</div>
            ) : applications.length ? (
              applications.map((app) => {
                const iv = interviewFor(app._id);
                return (
                  <div key={app._id}>
                    <div className="list-row">
                      <div className="row-with-logo">
                        <CompanyLogo
                          name={app.job?.company?.name || app.companyName || app.jobTitle}
                          logo={app.job?.company?.logo}
                          size="sm"
                        />
                        <div style={{ minWidth: 0 }}>
                          {app.job
                            ? <Link to={`/jobs/${app.job._id}`}><b>{app.job.title}</b></Link>
                            : <b>{app.jobTitle || "Job no longer available"}</b>}
                          <div className="muted" style={{ fontSize: "0.8125rem" }}>
                            {app.job?.company?.name || app.companyName || ""}{app.job ? "" : " · job removed by employer"} · Applied {new Date(app.appliedDate).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-8" style={{ alignItems: "center" }}>
                        {["Shortlisted", "Accepted"].includes(app.status) && (
                          <Link className="btn btn-sm btn-outline" to={`/messages?app=${app._id}`}>Message</Link>
                        )}
                        <span className={`badge ${statusClass[app.status]}`}>{app.status}</span>
                      </div>
                    </div>
                    {iv && <InterviewPanel interview={iv} onChange={updateInterview} />}
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <h3>No applications yet</h3>
                <p>Once you apply for jobs, they'll show up here.</p>
                <Link to="/jobs" className="btn btn-primary mt-16">Browse jobs</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MyApplications;
