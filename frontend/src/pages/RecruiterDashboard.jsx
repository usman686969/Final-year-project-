import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import AvatarUpload from "../components/AvatarUpload.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import StatCard from "../components/StatCard.jsx";
import SafeImg from "../components/SafeImg.jsx";
import { resolveUploadUrl } from "../utils/uploads.js";

const statusClass = { Pending: "badge-pending", Shortlisted: "badge-shortlisted", Accepted: "badge-accepted", Rejected: "badge-rejected" };

const RecruiterDashboard = () => {
  const { user, refreshUser } = useAuth();
  const [company, setCompany] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      api.get("/companies/mine"),
      api.get("/jobs/mine"),
      api.get("/applications/recruiter"),
    ])
      .then(([companyRes, jobsRes, appsRes]) => {
        // If the company request itself failed we can't tell whether a
        // company exists - show an error rather than wrongly asking the
        // recruiter to create one again.
        if (companyRes.status === "rejected") setLoadError(true);
        else setCompany(companyRes.value.data.company);
        if (jobsRes.status === "fulfilled") setJobs(jobsRes.value.data.jobs || []);
        if (appsRes.status === "fulfilled") setApplications(appsRes.value.data.applications || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader />;

  if (loadError) {
    return (
      <div className="page container">
        <div className="alert alert-error">Couldn't load your dashboard. Please check your connection and refresh the page.</div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="page container">
        <div className="card center" style={{ maxWidth: 480, margin: "40px auto" }}>
          <h2>Create your company profile</h2>
          <p className="muted">You need a company profile before you can post jobs.</p>
          <Link to="/recruiter/company" className="btn btn-primary mt-16">Create company profile</Link>
        </div>
      </div>
    );
  }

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
              <div className="dash-hero-eyebrow">Recruiter dashboard</div>
              <h1>Welcome back, {user?.name?.split(" ")[0]}</h1>
              <p>Here's how {company.name} is doing on Aurelius AI right now — click your photo to update it.</p>
            </div>
          </div>
          <div className="dash-hero-actions">
            <Link to="/recruiter/jobs/new" className="btn btn-accent">+ Post a job</Link>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="recruiter" />

          <div>
            <div className="stat-grid">
              <StatCard accent="blue" icon="briefcase" value={jobs.length} label="Total Postings" />
              <StatCard accent="violet" icon="applications" value={applications.length} label="Total Applicants" />
              <StatCard accent="amber" icon="clock" value={applications.filter((a) => a.status === "Pending").length} label="Pending Review" />
              <StatCard accent="success" icon="check" value={jobs.filter((j) => j.isActive).length} label="Active Listings" />
            </div>

            <div className="card mb-24">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>Recent Job Postings</h3>
                <Link to="/recruiter/jobs" className="muted" style={{ fontSize: "0.875rem" }}>Manage all</Link>
              </div>
              {jobs.length ? (
                jobs.slice(0, 5).map((job) => (
                  <div className="list-row" key={job._id}>
                    <div>
                      <b>{job.title}</b>
                      <div className="muted" style={{ fontSize: "0.8125rem" }}>{job.location} · {job.jobType}</div>
                    </div>
                    <span className={`badge ${job.isActive ? "badge-accepted" : "badge-rejected"}`}>{job.isActive ? "Active" : "Closed"}</span>
                  </div>
                ))
              ) : (
                <p className="muted">No jobs posted yet.</p>
              )}
            </div>

            <div className="card">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>Recent Applicants</h3>
                <Link to="/recruiter/applications" className="muted" style={{ fontSize: "0.875rem" }}>View all</Link>
              </div>
              {applications.length ? (
                applications.slice(0, 5).map((app) => (
                  <div className="list-row" key={app._id}>
                    <div className="row-with-logo">
                      <span className="avatar" style={{ width: 38, height: 38, flexShrink: 0 }}>
                        <SafeImg
                          src={app.seeker?.profilePicture ? resolveUploadUrl(app.seeker.profilePicture) : ""}
                          fallback={(app.seeker?.name || "?").charAt(0).toUpperCase()}
                        />
                      </span>
                      <div>
                        <b>{app.seeker?.name}</b>
                        <div className="muted" style={{ fontSize: "0.8125rem" }}>
                          Applied for {app.job?.title} · AI Score: {app.resume?.score ?? "—"}/100
                        </div>
                      </div>
                    </div>
                    <span className={`badge ${statusClass[app.status]}`}>{app.status}</span>
                  </div>
                ))
              ) : (
                <p className="muted">No applicants yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecruiterDashboard;
