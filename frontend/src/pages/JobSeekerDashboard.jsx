import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import AvatarUpload from "../components/AvatarUpload.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import StatCard from "../components/StatCard.jsx";

const statusClass = { Pending: "badge-pending", Shortlisted: "badge-shortlisted", Accepted: "badge-accepted", Rejected: "badge-rejected" };

const JobSeekerDashboard = () => {
  const { user, refreshUser } = useAuth();
  const [resume, setResume] = useState(null);
  const [applications, setApplications] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  // When nothing matches, the server explains why and sends the newest jobs
  // instead — previously this panel wrongly told seekers who already had a CV
  // and skills to "upload a resume or add skills".
  const [recsInfo, setRecsInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // allSettled: if one widget's request fails, the others still show
    // (Promise.all used to blank the whole dashboard on a single failure).
    Promise.allSettled([
      api.get("/resumes/mine"),
      api.get("/applications/mine"),
      api.get("/jobs/recommendations"),
    ])
      .then(([resumeRes, appsRes, recRes]) => {
        if (resumeRes.status === "fulfilled") setResume(resumeRes.value.data.resume);
        if (appsRes.status === "fulfilled") setApplications(appsRes.value.data.applications || []);
        if (recRes.status === "fulfilled") {
          setRecommendations(recRes.value.data.recommendations || []);
          setRecsInfo(recRes.value.data);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;

  return (
    <div className="page">
      <div className="container">
        <div className="dash-hero">
          <div className="flex gap-16" style={{ alignItems: "center" }}>
            <AvatarUpload
              src={user?.profilePicture}
              fallback={user?.name?.charAt(0).toUpperCase()}
              uploadUrl="/auth/me/avatar"
              fieldName="avatar"
              size={60}
              onUploaded={() => refreshUser()}
            />
            <div className="dash-hero-text">
              <div className="dash-hero-eyebrow">Job seeker dashboard</div>
              <h1>Welcome back, {user?.name?.split(" ")[0]}</h1>
              <p>Here's how your job hunt is going — click your photo to update it.</p>
            </div>
          </div>
          <div className="dash-hero-actions">
            <Link to="/jobs" className="btn btn-accent">Browse open roles</Link>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="jobseeker" />

          <div>
            <div className="stat-grid">
              <StatCard accent="success" icon="resume" value={resume ? resume.score : null} suffix="/100" label="Resume Score" />
              <StatCard accent="blue" icon="applications" value={applications.length} label="Applications Sent" />
              <StatCard accent="success" icon="check" value={applications.filter((a) => a.status === "Accepted").length} label="Accepted" />
              <StatCard accent="violet" icon="star" value={recommendations.length} label="AI Matches" />
            </div>

            {!resume && (
              <div className="alert alert-info">
                You haven't uploaded a resume yet. <Link to="/resume-analyzer" style={{ fontWeight: 700 }}>Upload now</Link> to unlock AI job recommendations.
              </div>
            )}

            <div className="card mb-24">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>Recent Applications</h3>
                <Link to="/my-applications" className="muted" style={{ fontSize: "0.875rem" }}>View all</Link>
              </div>
              {applications.length ? (
                applications.slice(0, 5).map((app) => (
                  <div className="list-row" key={app._id}>
                    <div className="row-with-logo">
                      <CompanyLogo
                        name={app.job?.company?.name || app.companyName || app.jobTitle}
                        logo={app.job?.company?.logo}
                        size="sm"
                      />
                      <div>
                        <b>{app.job?.title || app.jobTitle || "Job no longer available"}</b>
                        <div className="muted" style={{ fontSize: "0.8125rem" }}>
                          {app.job?.company?.name || app.companyName || (app.job ? "" : "Removed by the employer")}
                        </div>
                      </div>
                    </div>
                    <span className={`badge ${statusClass[app.status]}`}>{app.status}</span>
                  </div>
                ))
              ) : (
                <p className="muted">No applications yet — <Link to="/jobs">browse jobs</Link> to get started.</p>
              )}
            </div>

            <div className="card">
              <h3>AI Recommended Jobs</h3>
              {recommendations.length ? (
                recommendations.slice(0, 5).map(({ job, matchScore }) => (
                  <Link to={`/jobs/${job._id}`} className="list-row" key={job._id}>
                    <div className="row-with-logo">
                      <CompanyLogo name={job.company?.name || job.title} logo={job.company?.logo} size="sm" />
                      <div>
                        <b>{job.title}</b>
                        <div className="muted" style={{ fontSize: "0.8125rem" }}>{job.company?.name} · {job.location}</div>
                      </div>
                    </div>
                    <span className="match-score">{matchScore}% match</span>
                  </Link>
                ))
              ) : (
                <>
                  <p className="muted">
                    {recsInfo?.message || "Upload a resume or add skills to your profile to get personalized matches."}
                  </p>
                  {recsInfo?.needsProfile ? (
                    <Link to="/resume-analyzer" className="btn btn-primary btn-sm">Upload your CV</Link>
                  ) : (
                    <Link to="/resume-analyzer" className="btn btn-outline btn-sm">See in-demand skills</Link>
                  )}
                  {(recsInfo?.latestJobs || []).slice(0, 3).map((job) => (
                    <Link to={`/jobs/${job._id}`} className="list-row" key={job._id} style={{ marginTop: 8 }}>
                      <div className="row-with-logo">
                        <CompanyLogo name={job.company?.name || job.title} logo={job.company?.logo} size="sm" />
                        <div>
                          <b>{job.title}</b>
                          <div className="muted" style={{ fontSize: "0.8125rem" }}>{job.company?.name} · {job.location}</div>
                        </div>
                      </div>
                      <span className="muted" style={{ fontSize: "0.8125rem" }}>Newest</span>
                    </Link>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default JobSeekerDashboard;
