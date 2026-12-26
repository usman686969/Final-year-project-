import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import CompanyLogo from "../components/CompanyLogo.jsx";
import { useUI } from "../context/UIContext.jsx";

const AdminJobs = () => {
  const { toast, confirm } = useUI();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const fetchJobs = () => {
    setLoading(true);
    api
      .get("/admin/jobs")
      .then((res) => setJobs(res.data.jobs || []))
      .catch((err) => toast.error(err.response?.data?.message || "Couldn't load jobs"))
      .finally(() => setLoading(false));
  };

  useEffect(fetchJobs, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleStatus = async (job) => {
    try {
      await api.put(`/admin/jobs/${job._id}/status`);
      setJobs((prev) => prev.map((j) => (j._id === job._id ? { ...j, isActive: !j.isActive } : j)));
      toast.success(`"${job.title}" ${job.isActive ? "deactivated" : "activated"}.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update job status");
    }
  };

  const handleDelete = async (job) => {
    const ok = await confirm({
      title: `Delete "${job.title}"?`,
      message: "This cannot be undone. Candidates keep a record of their applications, and open interviews are cancelled.",
      confirmLabel: "Delete job",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/jobs/${job._id}`);
      setJobs((prev) => prev.filter((j) => j._id !== job._id));
      toast.success(`"${job.title}" was deleted.`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not delete job");
    }
  };

  const visible = jobs.filter((j) => {
    const matchesSearch = !search || j.title.toLowerCase().includes(search.toLowerCase()) || j.company?.name?.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === "All" || (filter === "Active" ? j.isActive : !j.isActive);
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Manage Jobs</h1>
            <p>Moderate every job posted across the platform.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="admin" />

          <div>
            <div className="flex gap-12 mb-16" style={{ flexWrap: "wrap" }}>
              <div className="field" style={{ margin: 0, maxWidth: 280 }}>
                <input placeholder="Search by title or company…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="flex gap-8">
                {["All", "Active", "Inactive"].map((f) => (
                  <button key={f} className={`btn btn-sm ${filter === f ? "btn-primary" : "btn-outline"}`} onClick={() => setFilter(f)}>
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              {loading ? (
                <Loader />
              ) : visible.length ? (
                visible.map((job) => (
                  <div className="list-row" key={job._id}>
                    <div className="row-with-logo">
                      <CompanyLogo name={job.company?.name || job.title} logo={job.company?.logo} size="sm" />
                      <div>
                        <Link to={`/jobs/${job._id}`}><b>{job.title}</b></Link>
                        <div className="muted" style={{ fontSize: "0.8125rem" }}>
                          {job.company?.name} · {job.location} · Posted by {job.recruiter?.name || "—"}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-8" style={{ alignItems: "center" }}>
                      <span className={`badge ${job.isActive ? "badge-accepted" : "badge-rejected"}`}>
                        {job.isActive ? "Active" : "Inactive"}
                      </span>
                      <div className="row-btns">
                        <button className="btn btn-outline btn-sm" onClick={() => toggleStatus(job)}>
                          {job.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(job)}>Delete</button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state">
                  <h3>No jobs found</h3>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminJobs;
