import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios.js";
import Loader from "../components/Loader.jsx";
import Icon from "../components/Icon.jsx";
import { fmtYears, lastWorkedLabel } from "../utils/experience.js";
import { streamPost } from "../api/stream.js";

// Tiny markdown renderer for the AI's review: **bold**, "- " bullets, paragraphs.
const inline = (text) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : part
  );

const AiReview = ({ text, streaming }) => {
  const lines = text.split("\n");
  return (
    <div className="ai-review" style={{ fontSize: "0.9375rem", lineHeight: 1.6 }}>
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return null;
        const bullet = /^[-*•]\s+/.test(t);
        const last = i === lines.length - 1;
        return (
          <p key={i} style={{ margin: "0 0 8px", paddingLeft: bullet ? 16 : 0, textIndent: bullet ? -12 : 0 }}>
            {bullet ? "• " : ""}
            {inline(bullet ? t.replace(/^[-*•]\s+/, "") : t)}
            {streaming && last && <span className="ai-caret">▍</span>}
          </p>
        );
      })}
    </div>
  );
};

const ResumeAnalyzer = () => {
  const [resume, setResume] = useState(null);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [aiNotice, setAiNotice] = useState("");
  const abortRef = useRef(null);
  const [recommendations, setRecommendations] = useState([]);
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsAi, setRecsAi] = useState(false);
  // Shown instead of an empty panel when nothing matches: why, what's new,
  // and which skills employers are actually asking for.
  const [noMatch, setNoMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  // Which of the current suggestions the seeker has already acted on. This
  // is purely a local "to-do" checklist - a checkbox can't change the
  // resume's actual content, so the real score only updates once they
  // re-upload the revised file. Keyed by index, and reset below whenever a
  // new resume (and therefore a new suggestions list) comes in.
  const [checkedSuggestions, setCheckedSuggestions] = useState(new Set());
  const fileInputRef = useRef(null);

  useEffect(() => {
    setCheckedSuggestions(new Set());
  }, [resume?._id, resume?.score]);

  const toggleSuggestion = (i) => {
    setCheckedSuggestions((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  const fetchRecommendations = (refresh = false) => {
    setRecsLoading(true);
    api.get(`/jobs/recommendations${refresh ? "?refresh=1" : ""}`)
      .then((res) => {
        const recs = res.data.recommendations || [];
        setRecommendations(recs);
        setRecsAi(!!res.data.aiPowered);
        setNoMatch(
          recs.length
            ? null
            : {
                message: res.data.message,
                latestJobs: res.data.latestJobs || [],
                inDemandSkills: res.data.inDemandSkills || [],
              }
        );
      })
      .catch(() => {})
      .finally(() => setRecsLoading(false));
  };

  useEffect(() => {
    api.get("/resumes/mine")
      .then((res) => {
        setResume(res.data.resume);
        setAiAvailable(!!res.data.aiAvailable);
        if (res.data.resume) fetchRecommendations();
      })
      .catch(() => setError("Couldn't load your resume. Please refresh the page."))
      .finally(() => setLoading(false));
    return () => abortRef.current?.abort();
  }, []);

  // Live AI analysis: the review types itself out as the model writes it,
  // then the score / skills / suggestions / recommendations fill in.
  const runLiveAnalysis = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setLiveText("");
    setAiNotice("");
    setError("");
    try {
      await streamPost("/resumes/analyze/stream", {
        signal: controller.signal,
        onEvent: (evt) => {
          if (evt.type === "token") setLiveText((t) => t + evt.text);
          else if (evt.type === "done") {
            setResume(evt.resume);
            if (!evt.aiUsed) setAiNotice(evt.reason || "AI analysis is unavailable right now.");
          } else if (evt.type === "error") setError(evt.message || "AI analysis failed.");
        },
      });
      fetchRecommendations(true);
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message || "AI analysis failed. Please try again.");
    } finally {
      setStreaming(false);
      setLiveText("");
    }
  };

  const uploadFile = async (file) => {
    if (!file) return;
    const allowed = [".pdf", ".doc", ".docx"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!allowed.includes(ext)) {
      setError("Unsupported file format. Please upload a PDF, DOC, or DOCX file.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("File is too large. The maximum size is 4MB.");
      return;
    }
    if (uploading) return;
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("resume", file);
      const res = await api.post("/resumes/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResume(res.data.resume);
      setAiAvailable(!!res.data.aiAvailable);
      setUploading(false);
      if (res.data.aiAvailable) runLiveAnalysis();
      else fetchRecommendations();
    } catch (err) {
      setError(err.response?.data?.message || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    uploadFile(e.dataTransfer.files[0]);
  };

  if (loading) return <Loader />;

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: 960 }}>
        <div className="section-label">AI Resume Analyzer</div>
        <h1>Intelligence that unlocks your career potential</h1>
        <p className="muted mb-24" style={{ maxWidth: "60ch" }}>
          Upload a real PDF, DOC, or DOCX resume — Aurelius AI extracts the
          text, detects your skills and experience, scores it out of 100,
          gives you concrete suggestions, and recommends open roles ranked
          by how closely they match what's actually on your resume.
        </p>

        <div className="analyzer-grid" style={{ gridTemplateColumns: resume ? "1fr 1.2fr" : "1fr" }}>
          <div
            className="dropzone"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            style={dragOver ? { borderColor: "var(--blue)", background: "var(--blue-pale)" } : {}}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              hidden
              onChange={(e) => {
                uploadFile(e.target.files[0]);
                // Reset so choosing the same (edited) file again still triggers an upload.
                e.target.value = "";
              }}
            />
            {uploading ? (
              <>
                <div className="spinner spinner-dark" style={{ margin: "0 auto 14px" }} />
                <p>Reading your resume and scoring it…</p>
              </>
            ) : (
              <>
                <div className="dropzone-icon"><Icon name="upload" size={26} strokeWidth={1.6} /></div>
                <h3>Upload Resume</h3>
                <p className="muted">Drag and drop your PDF, DOC, or DOCX here, or click to browse.</p>
                <button type="button" className="btn btn-primary mt-16">Select File</button>
                <p className="field-hint">Max size 4MB · Analyzed on our server, never shared</p>
              </>
            )}
          </div>

          {resume && (
            <div className="card">
              <div className="flex-between mb-16">
                <h3 style={{ marginBottom: 0 }}>{resume.fileName}</h3>
                <div style={{ display: "flex", gap: 8 }}>
                  {aiAvailable && (
                    <button className="btn btn-primary btn-sm" disabled={uploading || streaming} onClick={runLiveAnalysis}>
                      {resume.aiAnalysis ? "Re-analyze with AI" : "Analyze with AI"}
                    </button>
                  )}
                  <button className="btn btn-outline btn-sm" disabled={uploading || streaming} onClick={() => fileInputRef.current?.click()}>
                    Re-upload
                  </button>
                </div>
              </div>

              <div className="center" style={{ padding: "6px 0 16px" }}>
                <div className="score-ring-wrap">
                  <div className="score-ring-inner">
                    {streaming ? (
                      <div className="spinner spinner-dark" />
                    ) : (
                      <>
                        <span className="num">{resume.score}</span>
                        <small>{resume.aiAnalysis ? "AI SCORE / 100" : "SCORE / 100"}</small>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {aiNotice && <div className="alert alert-error mb-16">{aiNotice}</div>}

              {(streaming || resume.aiAnalysis?.review) && (
                <div className="exp-panel mb-16">
                  <h4 style={{ marginBottom: 8 }}>
                    {streaming ? "AI is reading your CV…" : "AI review"}
                  </h4>
                  {streaming && !liveText ? (
                    <p className="muted mb-0">Thinking…</p>
                  ) : (
                    <AiReview text={streaming ? liveText : resume.aiAnalysis.review} streaming={streaming} />
                  )}
                  {!streaming && resume.aiAnalysis?.targetRoles?.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <span className="muted" style={{ fontSize: "0.8125rem" }}>Best-fit roles: </span>
                      {resume.aiAnalysis.targetRoles.map((r) => <span className="skill-chip" key={r}>{r}</span>)}
                    </div>
                  )}
                </div>
              )}

              <hr className="rule" style={{ margin: "12px 0 20px" }} />

              <h4>Detected Skills</h4>
              <div className="chips mb-16">
                {resume.extractedSkills?.length
                  ? resume.extractedSkills.map((s) => <span className="skill-chip" key={s}>{s}</span>)
                  : <p className="muted">No recognizable skills detected yet — try adding a dedicated Skills section.</p>}
              </div>

              {resume.experience && (
                <div className="exp-panel mb-16">
                  <h4 style={{ marginBottom: 8 }}>Experience detected</h4>
                  <div className="exp-stats">
                    <div><b>{resume.experience.years > 0 ? `~${fmtYears(resume.experience.years)}` : "—"}</b><span>Work experience</span></div>
                    <div><b>{resume.experience.jobs || 0}</b><span>Jobs</span></div>
                    <div><b>{resume.experience.internships || 0}</b><span>Internships</span></div>
                    <div><b>{resume.experience.projects || 0}</b><span>Projects</span></div>
                  </div>
                  <p className="muted" style={{ fontSize: "0.8125rem", margin: "8px 0 0" }}>
                    {lastWorkedLabel(resume.experience) || "No dated roles found"} · Fits{" "}
                    <b>{resume.experience.level}</b> roles. Recruiters see this when you apply.
                  </p>
                </div>
              )}

              <div className="flex-between" style={{ marginBottom: 4 }}>
                <h4 style={{ marginBottom: 0 }}>Improvement Suggestions</h4>
                {resume.suggestions?.length > 0 && (
                  <span className="muted" style={{ fontSize: "0.8125rem" }}>
                    {checkedSuggestions.size} of {resume.suggestions.length} done
                  </span>
                )}
              </div>
              <div>
                {(resume.suggestions || []).map((s, i) => {
                  const done = checkedSuggestions.has(i);
                  return (
                    <label className={`suggest-item suggest-checkable${done ? " is-done" : ""}`} key={i}>
                      <input type="checkbox" checked={done} onChange={() => toggleSuggestion(i)} />
                      <span className="check-box">{done && <Icon name="check" size={13} />}</span>
                      <span>{s}</span>
                    </label>
                  );
                })}
              </div>

              {checkedSuggestions.size > 0 && (
                <div className="reanalyze-prompt">
                  <div>
                    <b>Nice progress!</b>
                    <p className="mb-0 muted" style={{ fontSize: "0.8125rem" }}>
                      Checking a box doesn't change your score by itself — once you've
                      actually updated your resume file, re-upload it to get a fresh
                      AI score and suggestions.
                    </p>
                  </div>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => fileInputRef.current?.click()}>
                    Re-upload &amp; re-analyze
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {error && <div className="alert alert-error mt-24">{error}</div>}

        {resume && (
          <div className="card mt-24">
            <div className="flex-between mb-16">
              <div>
                <h3 style={{ marginBottom: 2 }}>Recommended for you</h3>
                <p className="muted mb-0" style={{ fontSize: "0.875rem" }}>
                  {recsAi ? "Picked by AI after reading your whole CV" : "Ranked by overlap with your detected skills"}
                </p>
              </div>
              <Link to="/jobs" className="btn btn-outline btn-sm">Browse all jobs</Link>
            </div>

            {streaming || recsLoading ? (
              <p className="muted"><span className="spinner spinner-dark" style={{ marginRight: 8 }} />Finding the best jobs for you…</p>
            ) : recommendations.length ? (
              recommendations.map(({ job, matchScore, reason }) => (
                <Link to={`/jobs/${job._id}`} className="list-row" key={job._id}>
                  <div>
                    <b>{job.title}</b>
                    <div className="muted" style={{ fontSize: "0.8125rem" }}>{job.company?.name} · {job.location}</div>
                    {reason && <div style={{ fontSize: "0.8125rem", marginTop: 2 }}>{reason}</div>}
                  </div>
                  <span className="match-score">{matchScore}% match</span>
                </Link>
              ))
            ) : noMatch ? (
              <div className="no-match">
                <p className="muted" style={{ marginTop: 0 }}>{noMatch.message}</p>

                {noMatch.inDemandSkills.length > 0 && (
                  <>
                    <h4 style={{ marginBottom: 6 }}>Skills employers are asking for</h4>
                    <p className="field-hint" style={{ margin: "0 0 8px" }}>
                      These appear on open jobs but not on your CV or profile. Tap one to see those jobs.
                    </p>
                    <div className="chips mb-16">
                      {noMatch.inDemandSkills.map(({ skill, jobs }) => (
                        <Link className="skill-chip skill-chip-link" key={skill} to={`/jobs?skills=${encodeURIComponent(skill)}`}>
                          {skill} <span className="muted">· {jobs} job{jobs === 1 ? "" : "s"}</span>
                        </Link>
                      ))}
                    </div>
                  </>
                )}

                {noMatch.latestJobs.length > 0 && (
                  <>
                    <h4 style={{ marginBottom: 6 }}>Latest on Aurelius AI</h4>
                    {noMatch.latestJobs.map((job) => (
                      <Link to={`/jobs/${job._id}`} className="list-row" key={job._id}>
                        <div>
                          <b>{job.title}</b>
                          <div className="muted" style={{ fontSize: "0.8125rem" }}>{job.company?.name} · {job.location}</div>
                        </div>
                        <span className="muted" style={{ fontSize: "0.8125rem" }}>View →</span>
                      </Link>
                    ))}
                  </>
                )}
              </div>
            ) : (
              <p className="muted">
                No strong matches yet — as more jobs are posted with skills
                like yours, they'll show up here automatically.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ResumeAnalyzer;
