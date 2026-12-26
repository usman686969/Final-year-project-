import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../api/axios.js";
import JobCard from "../components/JobCard.jsx";
import Loader from "../components/Loader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { IoNotificationsOutline } from "react-icons/io5";

const PAGE_SIZE = 9;
const FILTER_KEYS = ["title", "location", "skills", "jobType", "category"];
const JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Remote"];

// The URL is the single source of truth for the search. Reading the filters
// from it (instead of from separate form state) keeps results correct when
// the URL changes on its own - Back/Forward, a category tile on the home
// page, or clicking "Find jobs" in the navbar while already on this page.
const filtersFromParams = (params) =>
  Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || ""]));

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v));

const JobSearch = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [alertMsg, setAlertMsg] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const applied = filtersFromParams(searchParams);
  const [filters, setFilters] = useState(applied);

  const paramsKey = searchParams.toString();

  useEffect(() => {
    const current = filtersFromParams(searchParams);
    setFilters(current);
    setAlertMsg(null);

    let cancelled = false;
    setLoading(true);
    setError("");
    const query = new URLSearchParams({ ...compact(current), page: String(page), limit: String(PAGE_SIZE) });
    api
      .get(`/jobs?${query.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setJobs(res.data.jobs || []);
        setTotal(res.data.total || 0);
        setPages(res.data.pages || 1);
      })
      .catch(() => {
        if (!cancelled) {
          setJobs([]);
          setError("Couldn't load jobs right now. Please check your connection and try again.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    window.scrollTo({ top: 0, behavior: "smooth" });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v.trim()]));
    setSearchParams(compact(trimmed));
  };

  const clearFilters = () => setSearchParams({});

  // Turn the current search into a job alert (job seekers only).
  const createAlert = async () => {
    setAlertMsg(null);
    try {
      await api.post("/alerts", {
        keyword: applied.title || applied.skills || applied.category,
        location: applied.location,
        jobType: applied.jobType,
      });
      setAlertMsg({ type: "success", text: "Alert created — we'll notify you when a matching job is posted. Manage alerts under Saved & Alerts." });
    } catch (err) {
      setAlertMsg({ type: "error", text: err.response?.data?.message || "Couldn't create the alert" });
    }
  };

  const goToPage = (p) => {
    const next = compact(applied);
    if (p > 1) next.page = String(p);
    setSearchParams(next);
  };

  // 1 … 4 5 [6] 7 8 … 20 style page list
  const pageList = () => {
    const set = new Set([1, pages, page - 1, page, page + 1]);
    const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    const out = [];
    nums.forEach((n, i) => {
      if (i && n - nums[i - 1] > 1) out.push("gap" + n);
      out.push(n);
    });
    return out;
  };

  const handleChange = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  const hasFilters = Object.values(applied).some(Boolean);

  return (
    <div className="page">
      <div className="container">
        <div className="section-label">Find Jobs</div>
        <h1>{applied.category ? `${applied.category} jobs` : "Discover your next intelligent career move"}</h1>

        <form className="card job-filter-grid" onSubmit={handleSubmit} style={{ marginBottom: 32 }}>
          <div className="field" style={{ margin: 0 }}>
            <input name="title" aria-label="Job title or keyword" placeholder="Job title or keyword" value={filters.title} onChange={handleChange} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <input name="location" aria-label="City" placeholder="City e.g. Lahore, Karachi" value={filters.location} onChange={handleChange} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <input name="skills" aria-label="Skills" placeholder="Skills (comma separated)" value={filters.skills} onChange={handleChange} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <select name="jobType" aria-label="Job type" value={filters.jobType} onChange={handleChange}>
              <option value="">Any type</option>
              {JOB_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-gold">Search</button>
        </form>

        {hasFilters && (
          <div className="alert-bar">
            <span>
              {applied.category && <b>Category: {applied.category} · </b>}
              <button type="button" className="btn btn-sm btn-outline" onClick={clearFilters}>Clear filters</button>
            </span>
            {user?.role === "jobseeker" && (
              <button type="button" className="btn btn-sm btn-outline" onClick={createAlert}><IoNotificationsOutline className="i-inline" size={15} /> Alert me about new jobs like this</button>
            )}
            {alertMsg && <span className={alertMsg.type === "success" ? "alert-ok" : "alert-bad"}>{alertMsg.text}</span>}
          </div>
        )}

        {loading ? (
          <Loader />
        ) : error ? (
          <div className="alert alert-error">{error}</div>
        ) : jobs.length ? (
          <>
            <p className="muted mb-16">Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + jobs.length} of {total} active opportunities</p>
            <div className="job-grid">
              {jobs.map((job) => <JobCard job={job} key={job._id} />)}
            </div>

            {pages > 1 && (
              <nav className="pagination" aria-label="Job pages">
                <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>← Prev</button>
                {pageList().map((n) =>
                  typeof n === "string" ? (
                    <span key={n} className="page-gap">…</span>
                  ) : (
                    <button
                      type="button"
                      key={n}
                      className={`page-num${n === page ? " active" : ""}`}
                      aria-current={n === page ? "page" : undefined}
                      onClick={() => goToPage(n)}
                    >
                      {n}
                    </button>
                  )
                )}
                <button type="button" className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => goToPage(page + 1)}>Next →</button>
              </nav>
            )}
          </>
        ) : (
          <div className="empty-state">
            <h3>No jobs found</h3>
            <p>Try broadening your search filters.</p>
            {hasFilters && <button type="button" className="btn btn-outline mt-16" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}
      </div>
    </div>
  );
};

export default JobSearch;
