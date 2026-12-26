import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import { useUI } from "../context/UIContext.jsx";

const ManageJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const { toast, confirm } = useUI();

  const fetchJobs = () => {
    setLoading(true);
    api
      .get("/jobs/mine")
      .then((res) => setJobs(res.data.jobs || []))
      .catch((err) => setError(err.response?.data?.message || "Couldn't load your jobs"))
      .finally(() => setLoading(false));
  };

  useEffect(fetchJobs, []);

  // Close a job (stops new applications, hides it from search) or reopen it.
  const toggleActive = async (job) => {
    setBusyId(job._id);
    try {
      const res = await api.put(`/jobs/${job._id}`, { isActive: !job.isActive });
      setJobs((prev) => prev.map((j) => (j._id === job._id ? res.data.job : j)));
      toast.success(job.isActive ? `"${job.title}" is closed to new applications.` : `"${job.title}" is open again.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update this job");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (job) => {
    const ok = await confirm({
      title: `Delete "${job.title}"?`,
      message: "This cannot be undone. Candidates keep a record of their application. Tip: use Close instead if you just want to stop new applications.",
      confirmLabel: "Delete job",
      danger: true,
    });
    if (!ok) return;
    setBusyId(job._id);
    try {
      await api.delete(`/jobs/${job._id}`);
      setJobs((prev) => prev.filter((j) => j._id !== job._id));
      toast.success(`"${job.title}" was deleted.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete this job");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>My Job Postings</h1>
            <p>Manage, edit, or close out the roles you've posted.</p>
          </div>
          <Link to="/recruiter/jobs/new" className="btn btn-gold">+ Post a Job</Link>
        </div>

        <div className="dash-layout">
          <DashSidebar role="recruiter" />

          <div className="card">
            {error && <div className="alert alert-error">{error}</div>}
            {loading ? (
              <Loader />
            ) : jobs.length ? (
              jobs.map((job) => (
                <div className="list-row" key={job._id}>
                  <div>
                    <Link to={`/jobs/${job._id}`}><b>{job.title}</b></Link>
                    <div className="muted" style={{ fontSize: "0.8125rem" }}>
                      {job.location} · {job.jobType} · Posted {new Date(job.createdAt).toLocaleDateString()} · {job.views || 0} views
                    </div>
                  </div>
                  <div className="flex gap-8" style={{ alignItems: "center" }}>
                    <span className={`badge ${job.isActive ? "badge-accepted" : "badge-rejected"}`}>
                      {job.isActive ? "Active" : "Closed"}
                    </span>
                    <div className="row-btns">
                      <Link to={`/recruiter/jobs/${job._id}/edit`} className="btn btn-outline btn-sm">Edit</Link>
                      <button className="btn btn-outline btn-sm" disabled={busyId === job._id} onClick={() => toggleActive(job)}>
                        {job.isActive ? "Close" : "Reopen"}
                      </button>
                      <button className="btn btn-danger btn-sm" disabled={busyId === job._id} onClick={() => handleDelete(job)}>Delete</button>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <h3>No jobs posted yet</h3>
                <Link to="/recruiter/jobs/new" className="btn btn-primary mt-16">Post your first job</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManageJobs;
