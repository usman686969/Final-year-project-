import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import JobCard from "../components/JobCard.jsx";
import DashSidebar from "../components/DashSidebar.jsx";
import { useSavedJobs } from "../context/SavedJobsContext.jsx";
import { IoNotificationsOutline } from "react-icons/io5";

const describe = (a) =>
  [a.keyword && `“${a.keyword}”`, a.location && `in ${a.location}`, a.jobType].filter(Boolean).join(" · ") || "Any job";

const SavedJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ keyword: "", location: "", jobType: "" });
  const [msg, setMsg] = useState(null);
  const { isSaved, ready } = useSavedJobs();

  const loadAll = () =>
    Promise.allSettled([api.get("/saved-jobs"), api.get("/alerts")])
      .then(([j, a]) => {
        if (j.status === "fulfilled") setJobs(j.value.data.jobs || []);
        if (a.status === "fulfilled") setAlerts(a.value.data.alerts || []);
        if (j.status === "rejected" || a.status === "rejected") setMsg("Some of your saved data couldn't be loaded. Please refresh the page.");
      })
      .finally(() => setLoading(false));

  useEffect(() => { loadAll(); }, []);

  const addAlert = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post("/alerts", form);
      setAlerts((prev) => [res.data.alert, ...prev]);
      setForm({ keyword: "", location: "", jobType: "" });
    } catch (err) {
      setMsg(err.response?.data?.message || "Couldn't create the alert");
    }
  };

  const toggleAlert = async (id) => {
    setMsg(null);
    try {
      const res = await api.put(`/alerts/${id}/toggle`);
      setAlerts((prev) => prev.map((a) => (a._id === id ? res.data.alert : a)));
    } catch (err) {
      setMsg(err.response?.data?.message || "Couldn't update the alert");
    }
  };

  const removeAlert = async (id) => {
    setMsg(null);
    try {
      await api.delete(`/alerts/${id}`);
      setAlerts((prev) => prev.filter((a) => a._id !== id));
    } catch (err) {
      setMsg(err.response?.data?.message || "Couldn't delete the alert");
    }
  };

  // Jobs un-bookmarked from this page disappear from the grid right away.
  // (Until the bookmark ids have loaded, show everything the server returned
  // instead of flashing "Nothing saved yet".)
  const visibleJobs = ready ? jobs.filter((j) => isSaved(j._id)) : jobs;

  return (
    <div className="page">
      <div className="container">
        <div className="page-header">
          <div>
            <h1>Saved jobs &amp; alerts</h1>
            <p>Keep roles you like for later, and get notified when new ones match.</p>
          </div>
        </div>

        <div className="dash-layout">
          <DashSidebar role="jobseeker" />

          <div style={{ minWidth: 0 }}>
            <div className="card mb-24">
              <h3 style={{ marginTop: 0 }}><IoNotificationsOutline className="i-inline" size={18} /> Job alerts</h3>
              <p className="muted" style={{ marginTop: -4, fontSize: "0.875rem" }}>
                When a recruiter posts a job that matches, you'll get a notification and an email.
              </p>

              <form onSubmit={addAlert} className="alert-form">
                <input placeholder="Keyword (e.g. React)" value={form.keyword} maxLength={60} onChange={(e) => setForm({ ...form, keyword: e.target.value })} />
                <input placeholder="City (e.g. Lahore)" value={form.location} maxLength={60} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                <select value={form.jobType} onChange={(e) => setForm({ ...form, jobType: e.target.value })}>
                  <option value="">Any type</option>
                  <option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option><option>Remote</option>
                </select>
                <button className="btn btn-primary" type="submit" disabled={!form.keyword && !form.location && !form.jobType}>Add alert</button>
              </form>
              {msg && <div className="alert alert-error" style={{ marginTop: 10 }}>{msg}</div>}

              {loading ? null : alerts.length ? (
                <div style={{ marginTop: 12 }}>
                  {alerts.map((a) => (
                    <div className="list-row" key={a._id}>
                      <div style={{ opacity: a.enabled ? 1 : 0.5 }}><b>{describe(a)}</b></div>
                      <div className="flex gap-8">
                        <button className="btn btn-sm btn-outline" onClick={() => toggleAlert(a._id)}>{a.enabled ? "Pause" : "Resume"}</button>
                        <button className="btn btn-sm btn-danger" onClick={() => removeAlert(a._id)}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ marginTop: 12, marginBottom: 0 }}>No alerts yet — add one above (up to 5).</p>
              )}
            </div>

            <h3>Saved jobs {visibleJobs.length > 0 && <span className="muted" style={{ fontWeight: 400 }}>({visibleJobs.length})</span>}</h3>
            {loading ? (
              <Loader />
            ) : visibleJobs.length ? (
              <div className="job-grid">
                {visibleJobs.map((job) => <JobCard job={job} key={job._id} />)}
              </div>
            ) : (
              <div className="card empty-state">
                <h3>Nothing saved yet</h3>
                <p>Tap the bookmark on any job to keep it here.</p>
                <Link to="/jobs" className="btn btn-primary mt-16">Browse jobs</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SavedJobs;
