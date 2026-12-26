import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import { fmtSlot, fmtShort } from "../utils/dateFormat.js";

const Stat = ({ label, value, hint }) => (
  <div className="card metric-card">
    <div className="value">{value}</div>
    <div className="label">{label}</div>
    {hint && <div className="hint">{hint}</div>}
  </div>
);

const RecruiterAnalytics = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/analytics/recruiter")
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.message || "Couldn't load analytics"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;

  const top = Math.max(1, ...(data?.funnel || []).map((f) => f.value));
  const maxDay = Math.max(1, ...(data?.timeline || []).map((t) => t.count));
  const maxSkill = Math.max(1, ...(data?.topSkills || []).map((s) => s.count));

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Hiring analytics</h1>
            <p>How your jobs are performing and where candidates drop off.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="recruiter" />

          <div style={{ minWidth: 0 }}>
            {error && <div className="alert alert-error">{error}</div>}

            {data && (
              <>
                <div className="metric-grid mb-24">
                  <Stat label="Active jobs" value={data.totals.activeJobs} hint={`${data.totals.jobs} total`} />
                  <Stat label="Job views" value={data.totals.views} />
                  <Stat label="Applicants" value={data.totals.applicants} hint={`${data.totals.pendingReview} to review`} />
                  <Stat label="Hired" value={data.totals.hired} />
                  <Stat label="Avg. resume score" value={data.totals.avgResumeScore ?? "—"} hint={data.totals.avgResumeScore != null ? "out of 100" : "no applicants yet"} />
                </div>

                <div className="an-grid mb-24">
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Hiring funnel</h3>
                    {data.funnel.map((f, i) => {
                      const prev = i ? data.funnel[i - 1].value : null;
                      const rate = prev ? Math.round((f.value / prev) * 100) : null;
                      return (
                        <div className="funnel-row" key={f.stage}>
                          <div className="funnel-label">
                            <span>{f.stage}</span>
                            <b>{f.value}{rate !== null && <em> · {Math.min(rate, 100)}% of previous</em>}</b>
                          </div>
                          <div className="score-bar-track" style={{ height: 12 }}>
                            <div style={{ width: `${Math.min(100, (f.value / top) * 100)}%`, background: `var(--blue)`, opacity: 1 - i * 0.18 }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Applications, last 14 days</h3>
                    <div className="bars" role="img" aria-label="Applications per day">
                      {data.timeline.map((t) => (
                        <div className="bar-col" key={t.date} title={`${fmtShort(t.date)}: ${t.count}`}>
                          <span className="bar-val">{t.count || ""}</span>
                          <div className="bar" style={{ height: `${(t.count / maxDay) * 100}%`, minHeight: t.count ? 4 : 2 }} />
                          <span className="bar-day">{new Date(t.date).getUTCDate()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="card mb-24" style={{ overflowX: "auto" }}>
                  <h3 style={{ marginTop: 0 }}>Performance by job</h3>
                  {data.perJob.length ? (
                    <table className="an-table">
                      <thead>
                        <tr><th>Job</th><th>Views</th><th>Applicants</th><th>Conversion</th><th>Shortlisted</th><th>Hired</th><th>Avg. CV</th></tr>
                      </thead>
                      <tbody>
                        {data.perJob.map((j) => (
                          <tr key={j._id}>
                            <td><b>{j.title}</b>{!j.isActive && <span className="muted"> (closed)</span>}</td>
                            <td>{j.views}</td>
                            <td>{j.applicants}</td>
                            <td>{j.conversion != null ? `${j.conversion}%` : "—"}</td>
                            <td>{j.shortlisted}</td>
                            <td>{j.accepted}</td>
                            <td>{j.avgResumeScore ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="muted">No jobs yet. <Link to="/recruiter/jobs/new">Post your first job</Link>.</p>
                  )}
                  <p className="field-hint" style={{ marginBottom: 0 }}>Conversion = applicants ÷ views. Low conversion on a well-viewed job usually means the description or salary needs work.</p>
                </div>

                <div className="an-grid">
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Upcoming interviews</h3>
                    {data.upcomingInterviews.length ? (
                      data.upcomingInterviews.map((i) => (
                        <div className="list-row" key={i._id}>
                          <div>
                            <b>{i.seeker}</b>
                            <div className="muted" style={{ fontSize: "0.8125rem" }}>{i.job} · {i.mode}</div>
                          </div>
                          <span className="badge badge-accepted">{fmtSlot(i.when)}</span>
                        </div>
                      ))
                    ) : (
                      <p className="muted" style={{ marginBottom: 0 }}>
                        None confirmed yet{data.totals.awaitingConfirmation ? ` · ${data.totals.awaitingConfirmation} invitation(s) awaiting reply` : ""}.
                      </p>
                    )}
                  </div>

                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>What your applicants know</h3>
                    {data.topSkills.length ? (
                      data.topSkills.map((s) => (
                        <div className="skill-row" key={s.skill}>
                          <span>{s.skill}</span>
                          <div className="score-bar-track"><div style={{ width: `${(s.count / maxSkill) * 100}%` }} /></div>
                          <b>{s.count}</b>
                        </div>
                      ))
                    ) : (
                      <p className="muted" style={{ marginBottom: 0 }}>Skills will appear once candidates apply.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecruiterAnalytics;
