import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/axios.js";
import JobCard from "../components/JobCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import useReveal from "../hooks/useReveal.js";
import useCountUp from "../hooks/useCountUp.js";
import {
  IoConstructOutline,
  IoColorPaletteOutline,
  IoHardwareChipOutline,
  IoCubeOutline,
  IoMegaphoneOutline,
  IoSettingsOutline,
  IoSparkles,
} from "react-icons/io5";

// Real icons from react-icons (Ionicons 5, outline style) instead of emoji -
// renders identically everywhere instead of depending on the OS's emoji font.
const CATEGORIES = [
  { label: "Engineering", Icon: IoConstructOutline },
  { label: "Design", Icon: IoColorPaletteOutline },
  { label: "Data & AI", Icon: IoHardwareChipOutline },
  { label: "Product", Icon: IoCubeOutline },
  { label: "Marketing", Icon: IoMegaphoneOutline },
  { label: "Operations", Icon: IoSettingsOutline },
];

const STEPS = [
  {
    n: "01",
    title: "Upload your resume",
    body: "Drop in a PDF, DOC, or DOCX. Nothing to reformat — Aurelius AI reads it as-is.",
  },
  {
    n: "02",
    title: "Get scored & matched",
    body: "We extract your skills, score your resume out of 100, and rank open roles by real fit.",
  },
  {
    n: "03",
    title: "Apply with confidence",
    body: "Apply straight from your match list and track every response from one dashboard.",
  },
];

// Small presentational component so each stat can own its own count-up ref
const CountStat = ({ value, suffix = "", label }) => {
  const [ref, count] = useCountUp(value);
  return (
    <div className="stat-item" ref={ref}>
      <div className="num">{count}{suffix}</div>
      <div className="lbl">{label}</div>
    </div>
  );
};

const Home = () => {
  const { user } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [apiError, setApiError] = useState(false);
  const [personalized, setPersonalized] = useState(false);
  const [stats, setStats] = useState({ jobs: 0, companies: 0 });
  const navigate = useNavigate();
  const revealRef = useReveal();

  // Re-run only when the signed-in account (or its role) changes, not every
  // time the user object is refreshed (e.g. after a profile photo upload).
  const userKey = user ? `${user._id}:${user.role}` : "guest";

  useEffect(() => {
    setJobsLoading(true);
    setApiError(false);
    const loadGenericJobs = () =>
      api.get("/jobs?limit=6").then((res) => {
        setJobs(res.data.jobs || []);
        setPersonalized(false);
      });

    // Signed-in job seekers see roles ranked by overlap with their profile
    // skills / resume first; everyone else (and anyone without skills on
    // file yet) sees the usual most-recent listings.
    if (user?.role === "jobseeker") {
      api
        .get("/jobs/recommendations")
        .then((res) => {
          const ranked = res.data.recommendations || [];
          if (!ranked.length) return loadGenericJobs();
          setJobs(ranked.map(({ job, matchScore }) => ({ ...job, matchScore })));
          setPersonalized(true);
          return null;
        })
        .catch(() => loadGenericJobs().catch(() => setApiError(true)))
        .finally(() => setJobsLoading(false));
    } else {
      loadGenericJobs()
        .catch(() => setApiError(true))
        .finally(() => setJobsLoading(false));
    }

    Promise.all([api.get("/jobs?limit=1"), api.get("/companies")])
      .then(([jobsRes, companiesRes]) => {
        setStats({
          jobs: jobsRes.data.total || 0,
          companies: companiesRes.data.count || 0,
        });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userKey]);

  return (
    <div ref={revealRef}>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="section-label">For job seekers &amp; recruiters</div>
            <h1>
              Job search, matched by <span className="accent">what you can actually do.</span>
            </h1>
            <p className="hero-sub">
              Aurelius AI reads your resume, scores it, and lines it up
              against real openings — so job seekers apply with confidence
              and recruiters meet fewer, better candidates.
            </p>

            <div className="hero-cta">
              <button className="btn btn-accent" onClick={() => navigate("/jobs")}>Browse open roles</button>
              <button className="btn btn-outline" onClick={() => navigate("/resume-analyzer")}>Analyze my resume</button>
            </div>
            <p className="hero-fine">Free for job seekers · No credit card needed</p>
          </div>

          <div className="hero-visual">
            <div className="hero-visual-dots" aria-hidden="true" />

            {/* Connector lines drawn from the resume card out to each match */}
            <svg className="match-lines" viewBox="0 0 420 420" preserveAspectRatio="none" aria-hidden="true">
              <path className="l1" d="M225 130 C 300 90, 340 60, 410 40" />
              <path className="l2" d="M225 175 C 300 200, 340 210, 400 220" />
              <path className="l3" d="M225 210 C 300 260, 330 300, 390 340" />
            </svg>

            <div className="profile-card">
              <div className="avatar-lg">
                SC
                <span className="verified-badge">✓</span>
              </div>
              <div className="line-bar w-80" />
              <div className="line-bar w-55" />
              <div className="chips mt-16">
                <span className="chip">React</span>
                <span className="chip">Node.js</span>
                <span className="chip">SQL</span>
              </div>
              <div className="score-pill"><IoSparkles className="i-inline" size={13} /> Resume score 92/100</div>
            </div>

            <div className="match-card mc-1">
              <h4>Frontend Engineer</h4>
              <div className="co">Vantage Softwares</div>
              <div className="pct"><IoSparkles className="i-inline" size={12} /> 94% match</div>
            </div>
            <div className="match-card mc-2">
              <h4>Full Stack Developer</h4>
              <div className="co">Vertex Labs</div>
              <div className="pct"><IoSparkles className="i-inline" size={12} /> 88% match</div>
            </div>
            <div className="match-card mc-3">
              <h4>Backend Engineer</h4>
              <div className="co">NimbusWorks</div>
              <div className="pct"><IoSparkles className="i-inline" size={12} /> 81% match</div>
            </div>
          </div>
        </div>
      </section>

      <section className="stats-bar">
        <div className="container stats-row">
          <CountStat value={stats.companies} suffix="+" label="Companies hiring right now" />
          <CountStat value={stats.jobs} suffix="+" label="Open roles on the platform" />
          <CountStat value={100} label="Resume score, powered by AI" />
          <CountStat value={24} suffix="/7" label="Skill matching, always on" />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <div>
              <div className="section-label">{personalized ? "Matched For You" : "Featured Opportunities"}</div>
              <h2 style={{ marginBottom: 0 }}>{personalized ? "Roles that fit your skills" : "Roles hiring right now"}</h2>
              {personalized && <p className="mb-0">Ranked by overlap with your profile skills and resume.</p>}
            </div>
            <Link to="/jobs" className="btn btn-outline btn-sm">View all jobs</Link>
          </div>

          {jobsLoading ? (
            <div className="job-grid">
              {[1, 2, 3].map((i) => (
                <div className="card job-skeleton" key={i}>
                  <div className="skel-line w-60" />
                  <div className="skel-line w-40" />
                  <div className="skel-line w-80 mt-16" />
                  <div className="skel-line w-50" />
                </div>
              ))}
            </div>
          ) : apiError ? (
            <div className="empty-state">
              <h3>Can't reach the server</h3>
              <p>
                Make sure the backend is running on the expected port and
                that <code>VITE_API_URL</code> in your frontend <code>.env</code> points to it.
              </p>
            </div>
          ) : jobs.length ? (
            <div className="job-grid">
              {jobs.map((job) => <JobCard job={job} matchScore={job.matchScore} key={job._id} />)}
            </div>
          ) : (
            <div className="empty-state">
              <h3>No jobs posted yet</h3>
              <p>Run <code>npm run seed</code> in the backend folder for demo listings, or post the first job as a recruiter.</p>
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head reveal">
            <div>
              <div className="section-label">Browse by category</div>
              <h2 style={{ marginBottom: 0 }}>Explore opportunities by field</h2>
            </div>
          </div>
          <div className="category-grid">
            {CATEGORIES.map((c, i) => (
              // A real link (keyboard + middle-click friendly). It searches by
              // category, not by title: a title search for "Data & AI" or
              // "Engineering" matched almost no jobs.
              <Link
                key={c.label}
                to={`/jobs?category=${encodeURIComponent(c.label)}`}
                className={`card center category-tile reveal reveal-delay-${Math.min(i + 1, 5)}`}
                style={{ padding: 18, cursor: "pointer", display: "block", color: "inherit" }}
              >
                <div className="cat-icon-circle">
                  <c.Icon size={24} className="cat-icon" />
                </div>
                <div style={{ fontSize: "0.875rem", fontWeight: 600 }}>{c.label}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--paper)", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
        <div className="container">
          <div className="section-head reveal">
            <div>
              <div className="section-label">How it works</div>
              <h2 style={{ marginBottom: 0 }}>How Aurelius AI works</h2>
              <p>Three steps between an unread resume and an interview.</p>
            </div>
          </div>
          <div className="steps-grid">
            {STEPS.map((s, i) => (
              <div className={`step-item reveal reveal-delay-${i + 1}`} key={s.n}>
                <div className="n">{s.n}</div>
                <h4>{s.title}</h4>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container feature-split">
          <div className="reveal">
            <div className="section-label">For Job Seekers</div>
            <h2>Let AI make the first pass on your resume</h2>
            <p className="muted">
              Upload a PDF, DOC, or DOCX resume and Aurelius AI extracts your
              skills, scores your resume out of 100, and tells you exactly
              what to fix before a recruiter ever sees it.
            </p>
            <Link to="/resume-analyzer" className="btn btn-primary">Analyze my resume</Link>
          </div>
          <div className="card reveal reveal-delay-2">
            <div className="flex-between mb-16">
              <span style={{ fontWeight: 600 }}>Detected Skills</span>
              <span className="chip">Live preview</span>
            </div>
            <div className="chips">
              {["React", "Node.js", "MongoDB", "Python", "Leadership"].map((s) => (
                <span className="skill-chip" key={s}>{s}</span>
              ))}
            </div>
            <hr className="rule" style={{ margin: "18px 0" }} />
            <div className="flex-between">
              <span className="muted">Resume Score</span>
              <b style={{ color: "var(--ink)", fontFamily: "var(--font-display)", fontSize: "1.4rem" }}>82/100</b>
            </div>
          </div>
        </div>
      </section>

      {!user && (
        <section className="section">
          <div className="container split-cta">
            <div className="split-card dark reveal">
              <h3>Looking for your next role?</h3>
              <p>Create a profile, upload a resume once, and let matching do the searching for you.</p>
              <button className="btn btn-accent" onClick={() => navigate("/register")}>Create job seeker account</button>
            </div>
            <div className="split-card light reveal reveal-delay-2">
              <h3>Hiring for your team?</h3>
              <p>Post roles in minutes and review applicants ranked by how closely they fit the brief.</p>
              <button className="btn btn-primary" onClick={() => navigate("/register?role=recruiter")}>Create recruiter account</button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export default Home;
